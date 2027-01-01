import { capturePrompt } from "./fake-stdin.js"
import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { EventEmitter } from "node:events"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { PassThrough } from "node:stream"
import {
  COMPACTION_NOTE,
  CLAUDE_COMPACTION_METADATA_KEY,
  annotateForeignCheckpoint,
  buildHandoffHistory,
  PLUGIN_RELOAD_NOTICE,
  findForeignCheckpoint,
  flattenClaudeToolPartsForForeignModel,
  lastTurnIsOwnReply,
  summarySeenByClaude,
  summaryTailForClaude,
  checkpointSummaryText,
  BACKGROUND_WAKE_TEXT,
  ClaudeBridgeManager,
  ORCHESTRATOR_PREFIX,
  EPHEMERAL_SYSTEM_PROMPT,
  attachmentBytes,
  attachmentDirFor,
  buildTurnUsage,
  buildClaudeSpawnEnv,
  hasUnseenForeignAssistantHistory,
  sanitizeForClaudeModel,
} from "../src/claude-bridge.js"

function makeFakeProc() {
  const proc = new EventEmitter() as any
  proc.pid = 4242
  proc.exitCode = null
  proc.signalCode = null
  proc.stdout = new PassThrough()
  proc.stderr = new PassThrough()
  proc.kill = () => {
    proc.signalCode = "SIGTERM"
    return true
  }
  return proc
}

async function readAll(stream: ReadableStream<any>) {
  const reader = stream.getReader()
  const parts: any[] = []
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    parts.push(value)
  }
  return parts
}

const line = (proc: any, obj: unknown) => proc.stdout.write(`${JSON.stringify(obj)}\n`)
const exit = (proc: any, code = 0) => {
  proc.stdout.end()
  proc.stderr.end()
  proc.exitCode = code
  proc.emit("close", code)
}
const se = (event: any) => ({ type: "stream_event", parent_tool_use_id: null, event })
const userPrompt = (text: string, extra: any[] = []) => [{ role: "user", content: [{ type: "text", text }, ...extra] }]

let root: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "claude-bridge-turns-"))
  mkdirSync(join(root, ".claude1"))
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

function makeBridge(script: (proc: any, args: string[]) => void, extra: Record<string, unknown> = {}) {
  const spawns: string[][] = []
  const procs: any[] = []
  const bridge = new ClaudeBridgeManager({
    homeDir: root,
    cwd: root,
    execFileFn: (() => {}) as any,
    spawnFn: ((_cmd: string, args: string[]) => {
      const proc = capturePrompt(makeFakeProc(), args)
      spawns.push(args)
      procs.push(proc)
      queueMicrotask(() => script(proc, args))
      return proc
    }) as any,
    ...extra,
  })
  return { bridge, spawns, procs }
}

describe("turn usage", () => {
  test("keeps the configured meter with Claude's trigger just below the OpenCode ceiling", () => {
    const env = buildClaudeSpawnEnv({ configDir: root, autoCompactWindow: 100_000 }, {})
    expect(Number(env.CLAUDE_CODE_AUTO_COMPACT_WINDOW) - 33_000).toBe(81_000)
  })

  test("shows automatic compaction and uses the post-boundary context even with a zero-usage result", async () => {
    const { bridge } = makeBridge((proc) => {
      line(proc, se({ type: "message_start", message: { usage: { input_tokens: 300_000, output_tokens: 5 } } }))
      line(proc, { type: "system", subtype: "status", status: "compacting" })
      line(proc, { type: "system", subtype: "compact_boundary", compact_metadata: { trigger: "auto", post_tokens: 13_037 } })
      line(proc, { type: "result", usage: { input_tokens: 0, output_tokens: 0 } })
      exit(proc)
    })
    const result = await bridge.createLanguageModel("claude1", "claude-opus-5-5").doStream({ prompt: userPrompt("go") } as any)
    const parts = await readAll(result.stream)
    expect(parts.filter((p) => p.type === "reasoning-delta").map((p) => p.delta.trim())).toEqual(["Compacting context…", "Context compacted"])
    expect(parts.at(-1).usage.inputTokens.total).toBe(13_032) // 13,037 in all, with the 5 tokens of output
  })
  test("reports the last main-thread call's context, not the sum of all calls", async () => {
    const { bridge } = makeBridge((proc) => {
      line(proc, { type: "system", subtype: "init", session_id: "cs1" })
      line(proc, se({ type: "message_start", message: { usage: { input_tokens: 2, cache_read_input_tokens: 10_000, cache_creation_input_tokens: 500, output_tokens: 1 } } }))
      line(proc, se({ type: "message_delta", usage: { output_tokens: 40 } }))
      line(proc, se({ type: "message_start", message: { usage: { input_tokens: 3, cache_read_input_tokens: 10_500, cache_creation_input_tokens: 200, output_tokens: 1 } } }))
      line(proc, se({ type: "content_block_start", index: 0, content_block: { type: "text" } }))
      line(proc, se({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "hi" } }))
      line(proc, se({ type: "content_block_stop", index: 0 }))
      line(proc, se({ type: "message_delta", usage: { output_tokens: 7 } }))
      // Claude Code's aggregate: both calls summed.
      line(proc, { type: "result", subtype: "success", is_error: false, usage: { input_tokens: 5, cache_read_input_tokens: 20_500, cache_creation_input_tokens: 700, output_tokens: 47 } })
      exit(proc)
    })
    const { stream } = await bridge.createLanguageModel("claude1", "claude-opus-5-5").doStream({
      headers: { "x-opencode-session-id": "s-usage" },
      prompt: userPrompt("go"),
    } as any)
    const finish = (await readAll(stream)).find((p) => p.type === "finish")
    // The first call's output is in the last call's input: with the whole output added, the sum is its real size.
    expect(finish.usage.inputTokens).toEqual({ total: 10_663, noCache: 3, cacheRead: 10_460, cacheWrite: 200 })
    expect(finish.usage.outputTokens.total).toBe(47)
  })

  test("falls back to result usage without stream usage", () => {
    expect(buildTurnUsage(null, 0, { input_tokens: 1, cache_read_input_tokens: 2, output_tokens: 3 }).inputTokens.total).toBe(3)
    expect(buildTurnUsage(null, 0, undefined).inputTokens.total).toBeUndefined()
  })
})

describe("turn lifecycle", () => {
  test("keeps streaming a second run after the first result and finishes once at exit", async () => {
    const { bridge } = makeBridge((proc) => {
      line(proc, { type: "system", subtype: "init", session_id: "cs2" })
      line(proc, se({ type: "content_block_start", index: 0, content_block: { type: "text" } }))
      line(proc, se({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Running" } }))
      line(proc, se({ type: "content_block_stop", index: 0 }))
      line(proc, { type: "result", subtype: "success", is_error: false, result: "Running" })
      line(proc, { type: "system", subtype: "init", session_id: "cs2" })
      line(proc, se({ type: "content_block_start", index: 0, content_block: { type: "text" } }))
      line(proc, se({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Done" } }))
      line(proc, se({ type: "content_block_stop", index: 0 }))
      line(proc, { type: "result", subtype: "success", is_error: false, result: "Done" })
      exit(proc)
    })
    const { stream } = await bridge.createLanguageModel("claude1", "claude-opus-5-5").doStream({
      headers: { "x-opencode-session-id": "s-two-runs" },
      prompt: userPrompt("go"),
    } as any)
    const parts = await readAll(stream)
    expect(parts.filter((p) => p.type === "text-delta").map((p) => p.delta)).toEqual(["Running", "Done"])
    expect(parts.filter((p) => p.type === "finish")).toHaveLength(1)
    expect(parts.at(-1).type).toBe("finish")
  })

  test("ends the turn after the grace period when the process stays alive", async () => {
    const { bridge, procs } = makeBridge(
      (proc) => {
        line(proc, { type: "result", subtype: "success", is_error: false, result: "ok" })
      },
      // POSIX kill path, so the fake process records the signal (Windows uses taskkill).
      { resultGraceMs: 20, platform: "linux" },
    )
    const { stream } = await bridge.createLanguageModel("claude1", "claude-opus-5-5").doStream({
      headers: { "x-opencode-session-id": "s-hang" },
      prompt: userPrompt("go"),
    } as any)
    const parts = await readAll(stream)
    expect(parts.at(-1)).toMatchObject({ type: "finish", finishReason: { raw: "success" } })
    expect(parts.filter((p) => p.type === "text-delta").map((p) => p.delta)).toEqual(["ok"])
    expect(procs[0].signalCode).toBe("SIGTERM")
  })
})

describe("OpenCode request kinds", () => {
  test("compaction (fallback path) is answered locally with a template summary and never spawns Claude", async () => {
    const { bridge, spawns } = makeBridge(() => {})
    const { stream } = await bridge.createLanguageModel("claude1", "claude-opus-5-5").doStream({
      headers: { "x-opencode-session-id": "s-compact", "x-opencode-request-kind": "compaction" },
      prompt: [
        { role: "user", content: [{ type: "text", text: "Fix the parser" }] },
        { role: "assistant", content: [{ type: "text", text: "Fixed it." }] },
        { role: "user", content: [{ type: "text", text: "Summarize the conversation so far." }] },
      ],
    } as any)
    const parts = await readAll(stream)
    expect(spawns).toHaveLength(0)
    const text = parts.filter((p) => p.type === "text-delta").map((p) => p.delta).join("")
    expect(text.startsWith("## Objective\n- Fix the parser")).toBe(true)
    expect(text).toContain(COMPACTION_NOTE)
    expect(text).toContain("[User]: Fix the parser")
    expect(text).toContain("[Assistant]: Fixed it.")
    expect(text).not.toContain("Summarize the conversation")
    expect(parts.find((p) => p.type === "text-start").providerMetadata).toEqual({
      claude1: { claudeMultiuser: true, compactionDigest: true },
    })
  })

  test("a title run gets OpenCode's instructions instead of Claude Code's agent prompt, tools and MCP servers", async () => {
    const { bridge, spawns } = makeBridge((proc) => {
      line(proc, { type: "result", subtype: "success", is_error: false, result: "Git worktrees" })
      exit(proc)
    })
    const res = await bridge.createLanguageModel("claude1", "claude-opus-5-5").doStream({
      headers: { "x-opencode-session-id": "s-title", "x-opencode-request-kind": "title" },
      prompt: [
        { role: "system", content: "You are a title generator. Output only the title." },
        { role: "user", content: [{ type: "text", text: "Here is the first message of the conversation: <message>What is a git worktree?</message>" }] },
      ],
    } as any)
    const parts = await readAll(res.stream)
    expect(parts.filter((p) => p.type === "text-delta").map((p) => p.delta).join("")).toBe("Git worktrees")
    const args = spawns[0]
    const prompt = args[args.indexOf("-p") + 1]
    expect(prompt).toContain("You are a title generator. Output only the title.")
    expect(prompt).toContain("What is a git worktree?")
    expect(args[args.indexOf("--system-prompt") + 1]).toBe(EPHEMERAL_SYSTEM_PROMPT)
    expect(args[args.indexOf("--tools") + 1]).toBe("")
    expect(args).toContain("--strict-mcp-config")
    expect(args).toContain("--disable-slash-commands")
    bridge.disposeAll()
  })
  test("title and generate requests run ephemerally without touching the resumable session", async () => {
    let release: (() => void) | undefined
    const { bridge, spawns, procs } = makeBridge((proc, args) => {
      if (args.includes("--no-session-persistence")) {
        line(proc, { type: "system", subtype: "init", session_id: "ephemeral-sid" })
        line(proc, { type: "result", subtype: "success", is_error: false, result: "A title", session_id: "ephemeral-sid" })
        exit(proc)
        return
      }
      line(proc, { type: "system", subtype: "init", session_id: "main-sid" })
      release = () => {
        line(proc, { type: "result", subtype: "success", is_error: false, result: "main done" })
        exit(proc)
      }
    })
    const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
    const main = await lm.doStream({ headers: { "x-opencode-session-id": "s-kind" }, prompt: userPrompt("work") } as any)
    const mainParts = readAll(main.stream)
    await new Promise((r) => setTimeout(r, 10))

    for (const kind of ["title", "generate"]) {
      const res = await lm.doStream({
        headers: { "x-opencode-session-id": "s-kind", "x-opencode-request-kind": kind },
        prompt: userPrompt("Generate a title"),
      } as any)
      const parts = await readAll(res.stream)
      expect(parts.filter((p) => p.type === "text-delta").map((p) => p.delta).join("")).toBe("A title")
    }

    const [, titleArgs, generateArgs] = spawns
    expect(titleArgs).toContain("--no-session-persistence")
    expect(titleArgs[titleArgs.indexOf("--model") + 1]).toBe("haiku")
    expect(generateArgs[generateArgs.indexOf("--model") + 1]).toBe("claude-opus-5-5")
    expect(titleArgs).not.toContain("--resume")
    expect(titleArgs[titleArgs.indexOf("-p") + 1]).not.toContain(ORCHESTRATOR_PREFIX)
    // The main turn was not interrupted and the stored session id is the main one.
    expect(procs[0].signalCode).toBeNull()
    release!()
    expect((await mainParts).at(-1).type).toBe("finish")
    expect(bridge.getState("s-kind", "claude1").claudeSessionId).toBe("main-sid")
  })
})

const tick = (ms = 10) => new Promise((r) => setTimeout(r, ms))

describe("live subagent status", () => {
  test("throttled updates while subagents run, an immediate empty one when the process ends; never in the chat", async () => {
    const events: { sid: string; items: any[] }[] = []
    const { bridge, procs } = makeBridge(() => {}, {
      onActivity: (_pid: string, sid: string, items: any[]) => events.push({ sid, items: [...items] }),
    })
    const reading = readAll((await bridge.createLanguageModel("claude1", "claude-opus-5-5").doStream({ headers: { "x-opencode-session-id": "act" }, prompt: userPrompt("go") } as any)).stream)
    await tick()
    const proc = procs[0]
    line(proc, { type: "system", subtype: "task_started", tool_use_id: "ag", subagent_type: "Explore", description: "Look", is_backgrounded: true })
    for (let i = 0; i < 20; i++) {
      line(proc, { type: "assistant", parent_tool_use_id: "ag", message: { content: [{ type: "tool_use", id: `t${i}`, name: "Grep", input: { pattern: `p${i}` } }] } })
    }
    await tick(30)
    // 21 changes, but only the first went out at once; the rest wait for the 1 s window.
    expect(events).toHaveLength(1)
    expect(bridge.getActivity("act", "claude1")).toMatchObject([{ id: "ag", label: "Explore", tools: 20, lastAction: "Grep: p19" }])
    line(proc, { type: "result", subtype: "success", is_error: false, result: "ok" })
    exit(proc)
    const parts = await reading
    expect(events.at(-1)).toEqual({ sid: "act", items: [] })
    expect(bridge.getActivity("act", "claude1")).toEqual([])
    // The chat got one start line, no per-tool lines.
    const reasoning = parts.filter((p: any) => p.type === "reasoning-delta").map((p: any) => p.delta).join("")
    expect(reasoning).toBe("▸ Subagent Explore started in background: Look\n")
    bridge.disposeAll()
  })
})

describe("binary resolution", () => {
  test("resolved once per configured path, again after a launch error", async () => {
    let resolves = 0
    const procs: any[] = []
    const bridge = new ClaudeBridgeManager({
      homeDir: root,
      cwd: root,
      resolveBinaryFn: () => {
        resolves += 1
        return { command: "/bin/claude", prefixArgs: [], kind: "posix-bin", resolvedPath: "/bin/claude" } as any
      },
      spawnFn: ((_cmd: string, args: string[]) => {
        const proc = capturePrompt(makeFakeProc(), args)
        procs.push(proc)
        queueMicrotask(() => {
          line(proc, { type: "result", subtype: "success", is_error: false, result: "ok" })
          exit(proc)
        })
        return proc
      }) as any,
    })
    const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
    for (const sid of ["b1", "b2"]) await readAll((await lm.doStream({ headers: { "x-opencode-session-id": sid }, prompt: userPrompt("hi") } as any)).stream)
    expect(resolves).toBe(1)
    procs[1].emit("error", Object.assign(new Error("spawn ENOENT"), { code: "ENOENT" }))
    await readAll((await lm.doStream({ headers: { "x-opencode-session-id": "b3" }, prompt: userPrompt("hi") } as any)).stream)
    expect(resolves).toBe(2)
    bridge.disposeAll()
  })
})

describe("chat defaults", () => {
  test("new chats start from the defaults; chats this profile already has keep their own settings", () => {
    const a = new ClaudeBridgeManager({ homeDir: root, cwd: root })
    const profile = (a as any).profiles.get("claude1")
    // An older chat (a Claude session exists, nothing stored): OpenCode tools stay on.
    ;(a as any).setStoredClaudeSessionId(profile, "old", "cs-old")
    a.setChatDefaults({ codeMode: false, mode: "accept-edits" })
    expect(a.getState("old", "claude1")).toMatchObject({ codeModeEnabled: true, mode: "auto" })
    // A new chat shows the defaults, and follows them until it is first used.
    expect(a.getState("new", "claude1")).toMatchObject({ codeModeEnabled: false, mode: "accept-edits" })
    a.setChatDefaults({ codeMode: true, mode: "default" })
    expect(a.getState("new", "claude1")).toMatchObject({ codeModeEnabled: true, mode: "default" })
    // First use (here a picked setting) stores them; later default changes leave it alone.
    a.setCodeMode("new", "claude1", false)
    a.setChatDefaults({ codeMode: true, mode: "auto" })
    expect(a.getState("new", "claude1")).toMatchObject({ codeModeEnabled: false, mode: "default" })
    const b = new ClaudeBridgeManager({ homeDir: root, cwd: root })
    b.setChatDefaults({ codeMode: true, mode: "auto" })
    // A fresh instance (plugin reload) reads the stored choice, mode included: no fallback to Auto.
    expect(b.getState("new", "claude1")).toMatchObject({ codeModeEnabled: false, mode: "default" })
    a.disposeAll()
    b.disposeAll()
  })
})

describe("session map persistence", () => {
  test("two plugin instances sharing a profile keep each other's mappings", () => {
    const a = new ClaudeBridgeManager({ homeDir: root, cwd: root })
    const b = new ClaudeBridgeManager({ homeDir: root, cwd: root })
    const profile = (m: any) => m.profiles.get("claude1")
    ;(a as any).setStoredClaudeSessionId(profile(a), "thread-a", "cs-a")
    ;(b as any).setStoredClaudeSessionId(profile(b), "thread-b", "cs-b")
    ;(a as any).setStoredClaudeSessionId(profile(a), "thread-a2", "cs-a2")
    const file = JSON.parse(readFileSync(join(root, ".claude1", "opencode-sessions.json"), "utf8"))
    expect(file).toEqual({ "thread-a": "cs-a", "thread-b": "cs-b", "thread-a2": "cs-a2" })
    ;(b as any).clearStoredClaudeSessionId(profile(b), "thread-b")
    expect(JSON.parse(readFileSync(join(root, ".claude1", "opencode-sessions.json"), "utf8"))).toEqual({ "thread-a": "cs-a", "thread-a2": "cs-a2" })
    a.disposeAll()
    b.disposeAll()
  })

  test("reads follow another instance's handoff and reset; an unreadable file is never replaced", () => {
    const file = join(root, ".claude1", "opencode-sessions.json")
    const a = new ClaudeBridgeManager({ homeDir: root, cwd: root })
    const b = new ClaudeBridgeManager({ homeDir: root, cwd: root })
    const profile = (m: any) => m.profiles.get("claude1")
    ;(a as any).setStoredClaudeSessionId(profile(a), "t", "S1")
    expect((a as any).getStoredClaudeSessionId("claude1", "t")).toBe("S1")
    // The thread moves to B, which hands off to a new Claude session; back in A, A sees it.
    ;(b as any).setStoredClaudeSessionId(profile(b), "t", "S2")
    expect((a as any).getStoredClaudeSessionId("claude1", "t")).toBe("S2")
    // A fresh instance that never loaded the entry still deletes it on reset.
    const c = new ClaudeBridgeManager({ homeDir: root, cwd: root })
    ;(c as any).sessionMaps.set("claude1", {})
    c.resetSession("t", "claude1")
    expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({})
    // A corrupt file is left as is (it may hold others' entries).
    writeFileSync(file, "{not json")
    ;(a as any).setStoredClaudeSessionId(profile(a), "t2", "S3")
    expect(readFileSync(file, "utf8")).toBe("{not json")
    for (const m of [a, b, c]) m.disposeAll()
  })

  test("a file a crash left blank or zeroed is written afresh, so chats resume and settings save again", () => {
    const sessions = join(root, ".claude1", "opencode-sessions.json")
    const settings = join(root, ".claude1", "opencode-session-settings.json")
    const a = new ClaudeBridgeManager({ homeDir: root, cwd: root })
    const profile = (a as any).profiles.get("claude1")
    // Its size kept, its data never written: what Windows leaves after a power cut.
    writeFileSync(sessions, Buffer.alloc(5550))
    writeFileSync(settings, Buffer.alloc(128))
    expect((a as any).getStoredClaudeSessionId("claude1", "t")).toBeNull()
    ;(a as any).setStoredClaudeSessionId(profile, "t", "S1")
    expect(JSON.parse(readFileSync(sessions, "utf8"))).toEqual({ t: "S1" })
    expect((a as any).getStoredClaudeSessionId("claude1", "t")).toBe("S1")
    a.setMode("t", "claude1", "default")
    expect(JSON.parse(readFileSync(settings, "utf8")).t?.mode).toBe("default")
    // Whitespace only counts as empty too.
    writeFileSync(sessions, " \n")
    ;(a as any).setStoredClaudeSessionId(profile, "t2", "S2")
    expect(JSON.parse(readFileSync(sessions, "utf8"))).toEqual({ t2: "S2" })
    a.disposeAll()
  })

  test("conflicting writes to the same setting from two loaded instances; turns pick up the other's change", () => {
    const a = new ClaudeBridgeManager({ homeDir: root, cwd: root })
    const b = new ClaudeBridgeManager({ homeDir: root, cwd: root })
    expect(a.getState("t", "claude1").chrome).toBe(false)
    expect(b.getState("t", "claude1").chrome).toBe(false)
    a.setChrome("t", "claude1", true)
    // B still believes it's off, but its explicit "off" must reach the disk.
    b.setChrome("t", "claude1", false)
    expect(JSON.parse(readFileSync(join(root, ".claude1", "opencode-session-settings.json"), "utf8")).t?.chrome).toBeUndefined()
    b.setCodeMode("t", "claude1", false)
    ;(a as any).refreshSessionSettings((a as any).sessions.get((a as any).sessionKey("claude1", "t")))
    expect(a.getState("t", "claude1")).toMatchObject({ chrome: false, codeModeEnabled: false })
    a.disposeAll()
    b.disposeAll()
  })

  test("a picked setting that can't be saved fails and changes nothing", () => {
    const a = new ClaudeBridgeManager({ homeDir: root, cwd: root })
    a.setMode("t", "claude1", "default")
    writeFileSync(join(root, ".claude1", "opencode-session-settings.json"), "{not json")
    expect(() => a.setMode("t", "claude1", "auto")).toThrow(/Couldn't save/)
    expect(a.getState("t", "claude1").mode).toBe("default")
    a.disposeAll()
  })

  test("a reset whose deletion can't be written says so", () => {
    const file = join(root, ".claude1", "opencode-sessions.json")
    const a = new ClaudeBridgeManager({ homeDir: root, cwd: root })
    ;(a as any).setStoredClaudeSessionId((a as any).profiles.get("claude1"), "t", "S1")
    writeFileSync(file, "{not json")
    expect(() => a.resetSession("t", "claude1")).toThrow(/Couldn't reset/)
    a.disposeAll()
  })

  test("settings merge per field across instances", () => {
    const a = new ClaudeBridgeManager({ homeDir: root, cwd: root })
    const b = new ClaudeBridgeManager({ homeDir: root, cwd: root })
    const profile = (m: any) => m.profiles.get("claude1")
    a.storeChrome(profile(a), "t", true)
    b.storeCodeMode(profile(b), "t", false)
    ;(a as any).markCheckpointHandled(profile(a), "t", "cp1")
    const onDisk = JSON.parse(readFileSync(join(root, ".claude1", "opencode-session-settings.json"), "utf8"))
    expect(onDisk.t).toEqual({ chrome: true, codeMode: false, handledCheckpoints: ["cp1"] })
    expect(b.isCheckpointHandled("claude1", "t", "cp1")).toBe(true)
    a.deleteSession("t")
    expect(JSON.parse(readFileSync(join(root, ".claude1", "opencode-session-settings.json"), "utf8"))).toEqual({})
    a.disposeAll()
    b.disposeAll()
  })
})

describe("prompt transport", () => {
  test("the prompt goes over stdin, never into the spawn arguments", async () => {
    const seen: { args: string[]; stdin: string; stdio: unknown }[] = []
    const bridge = new ClaudeBridgeManager({
      homeDir: root,
      cwd: root,
      spawnFn: ((_cmd: string, args: string[], opts: any) => {
        const proc = makeFakeProc()
        const rec = { args: [...args], stdin: "", stdio: opts.stdio }
        seen.push(rec)
        proc.stdin = new PassThrough()
        proc.stdin.on("data", (c: Buffer) => (rec.stdin += c.toString("utf8")))
        queueMicrotask(() => {
          line(proc, { type: "result", subtype: "success", is_error: false, result: "ok" })
          exit(proc)
        })
        return proc
      }) as any,
    })
    const secret = 'top secret " & calc & %PATH% '.repeat(3000)
    await readAll(
      (await bridge.createLanguageModel("claude1", "claude-opus-5-5").doStream({
        headers: { "x-opencode-session-id": "s-stdin" },
        prompt: userPrompt(secret),
      } as any)).stream,
    )
    expect(seen).toHaveLength(1)
    expect(seen[0].stdio).toEqual(["pipe", "pipe", "pipe"])
    expect(seen[0].args.join(" ")).not.toContain("top secret")
    expect(seen[0].args.slice(seen[0].args.indexOf("-p") + 1, seen[0].args.indexOf("-p") + 3)).toEqual(["--input-format", "stream-json"])
    // One streamed user message carrying the prompt.
    const first = JSON.parse(seen[0].stdin.split("\n")[0])
    expect(first).toMatchObject({ type: "user", message: { role: "user" } })
    expect(first.message.content).toContain(secret.trim())
    bridge.disposeAll()
  })

  describe("the turn ends when Claude Code's background work is done", () => {
    const run = async (steps: (proc: any, ended: () => boolean) => Promise<void>, extra: Record<string, unknown> = {}) => {
      let stdinEnded = false
      let script: Promise<void> = Promise.resolve()
      const bridge = new ClaudeBridgeManager({
        homeDir: root,
        cwd: root,
        resultGraceMs: 50,
        idleCloseMs: 40,
        ...extra,
        spawnFn: ((_cmd: string, _args: string[]) => {
          const proc = makeFakeProc()
          proc.stdin = new PassThrough()
          const end = proc.stdin.end.bind(proc.stdin)
          proc.stdin.end = (...args: any[]) => {
            stdinEnded = true
            return end(...args)
          }
          script = steps(proc, () => stdinEnded)
          return proc
        }) as any,
      })
      const parts = await readAll(
        (await bridge.createLanguageModel("claude1", "claude-opus-5-5").doStream({
          headers: { "x-opencode-session-id": "s-bg" },
          prompt: userPrompt("go"),
        } as any)).stream,
      )
      await script
      bridge.disposeAll()
      return { parts, ended: () => stdinEnded }
    }
    const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms))

    test("input stays open while a background task is listed; the parked process closes it once the list stays empty", async () => {
      const order: string[] = []
      const { parts } = await run(async (proc, ended) => {
        await tick()
        line(proc, { type: "system", subtype: "background_tasks_changed", tasks: [{ task_id: "S", task_type: "local_bash", parent_task_id: "A" }] })
        line(proc, { type: "result", subtype: "success", is_error: false, result: "waiting" })
        await tick(120)
        order.push(`after result: ${ended() ? "closed" : "open"}`)
        // The subagent's command finishes; Claude Code wakes it, then reports nothing running.
        line(proc, { type: "assistant", parent_tool_use_id: "ag", message: { content: [{ type: "text", text: "sub-done" }] } })
        line(proc, { type: "system", subtype: "background_tasks_changed", tasks: [] })
        await tick(100)
        order.push(`after empty list: ${ended() ? "closed" : "open"}`)
        exit(proc)
      }, { parkedSettleMs: 30 })
      expect(order).toEqual(["after result: open", "after empty list: closed"])
      expect(parts.some((p: any) => p.type === "finish")).toBe(true)
    })

    test("with nothing listed, input closes shortly after the result", async () => {
      let closedAtResult = false
      await run(async (proc, ended) => {
        await tick()
        line(proc, { type: "result", subtype: "success", is_error: false, result: "ok" })
        await tick(100)
        closedAtResult = ended()
        exit(proc)
      })
      expect(closedAtResult).toBe(true)
    })

    test("a parked process whose list is empty only for a moment keeps its input open", async () => {
      const order: string[] = []
      await run(async (proc, ended) => {
        await tick()
        line(proc, { type: "system", subtype: "background_tasks_changed", tasks: [{ task_id: "A", task_type: "local_agent" }] })
        line(proc, { type: "result", subtype: "success", is_error: false, result: "waiting" })
        await tick()
        line(proc, { type: "system", subtype: "background_tasks_changed", tasks: [] })
        // Listed again within the settle time.
        await tick(10)
        line(proc, { type: "system", subtype: "background_tasks_changed", tasks: [{ task_id: "A", task_type: "local_agent", run_id: "r2" }] })
        await tick(100)
        order.push(ended() ? "closed" : "open")
        line(proc, { type: "system", subtype: "background_tasks_changed", tasks: [] })
        await tick(100)
        order.push(ended() ? "closed" : "open")
        exit(proc)
      }, { parkedSettleMs: 30 })
      expect(order).toEqual(["open", "closed"])
    })

    test("a main-agent rerun cancels a pending close", async () => {
      let state = ""
      await run(async (proc, ended) => {
        await tick()
        line(proc, { type: "result", subtype: "success", is_error: false, result: "first" })
        line(proc, { type: "system", subtype: "init" })
        await tick(100)
        state = ended() ? "closed" : "open"
        line(proc, { type: "result", subtype: "success", is_error: false, result: "second" })
        await tick(100)
        exit(proc)
      })
      expect(state).toBe("open")
    })

    test("a run after input closed still ends by the exit grace after its result", async () => {
      const started = Date.now()
      const { parts } = await run(async (proc, ended) => {
        await tick()
        line(proc, { type: "result", subtype: "success", is_error: false, result: "first" })
        await tick(60)
        expect(ended()).toBe(true)
        // Claude Code runs again after input closed, answers, and never exits.
        line(proc, { type: "system", subtype: "init" })
        line(proc, { type: "result", subtype: "success", is_error: false, result: "second" })
      }, { execFileFn: () => {} })
      expect(parts.some((p: any) => p.type === "finish")).toBe(true)
      expect(Date.now() - started).toBeLessThan(5_000)
    })

    test("a long silence gets a notice naming what runs, and the turn goes on", async () => {
      const { parts } = await run(async (proc) => {
        await tick()
        line(proc, { type: "system", subtype: "task_started", task_id: "b1", tool_use_id: "T1", task_type: "local_bash", is_backgrounded: false, description: "Run the test suite" })
        // Far longer than the notice limit, well within the stop limit.
        await tick(200)
        line(proc, { type: "user", parent_tool_use_id: null, message: { content: [{ type: "tool_result", tool_use_id: "T1", content: "ok" }] } })
        line(proc, { type: "result", subtype: "success", is_error: false, result: "tests pass" })
        exit(proc)
      }, { backgroundSilenceMs: 60, silenceStopMs: 60_000, execFileFn: () => {} })
      const notices = parts.filter((p: any) => p.type === "text-delta" && /^No output from Claude Code/.test(p.delta))
      // Once per silent stretch, not every period.
      expect(notices.length).toBe(1)
      expect(notices[0].delta).toContain("Run the test suite")
      expect(notices[0].delta).toContain("Background")
      expect(notices[0].providerMetadata?.claude1?.localStatus).toBe(true)
      expect(parts.some((p: any) => p.type === "error")).toBe(false)
      expect(parts.some((p: any) => p.type === "finish")).toBe(true)
    })

    test("a Claude Code silent past the stop limit with nothing in the background ends with an error", async () => {
      const { parts } = await run(async () => {}, { backgroundSilenceMs: 40, silenceStopMs: 120, execFileFn: () => {} })
      expect(parts.some((p: any) => p.type === "text-delta" && /^No output from Claude Code/.test(p.delta))).toBe(true)
      expect(parts.some((p: any) => p.type === "error" && /no output/.test(String(p.error?.message)))).toBe(true)
    })

    test("a Claude Code silent past the stop limit is interrupted, sparing background work", async () => {
      let written = ""
      const { parts } = await run(async (proc) => {
        proc.stdin.on("data", (chunk: Buffer) => (written += chunk.toString("utf8")))
        await tick()
        // A background subagent from earlier: the stop must not take it down.
        line(proc, { type: "system", subtype: "background_tasks_changed", tasks: [{ task_id: "A1", task_type: "local_agent" }] })
        await tick(400)
        exit(proc)
      }, { backgroundSilenceMs: 40, silenceStopMs: 120, execFileFn: () => {} })
      expect(parts.some((p: any) => p.type === "text-delta" && /so this answer was stopped/.test(p.delta))).toBe(true)
      expect(parts.some((p: any) => p.type === "finish")).toBe(true)
      const interrupt = written.split("\n").filter(Boolean).map((l) => JSON.parse(l)).find((m: any) => m.request?.subtype === "interrupt")
      expect(interrupt?.request?.spare_background_tasks).toBe(true)
    })

    test("background work that goes silent ends the turn after the silence limit", async () => {
      const started = Date.now()
      const { parts } = await run(async (proc) => {
        await tick()
        line(proc, { type: "system", subtype: "background_tasks_changed", tasks: [{ task_id: "B", task_type: "local_bash" }] })
        line(proc, { type: "result", subtype: "success", is_error: false, result: "waiting" })
      }, { backgroundSilenceMs: 80, silenceStopMs: 80, execFileFn: () => {} })
      // Ended by the silence limit (the fake never exits by itself).
      expect(parts.some((p: any) => p.type === "finish")).toBe(true)
      expect(Date.now() - started).toBeLessThan(5_000)
    })
  })
})

describe("attachments", () => {
  test("saves file parts to disk, references them by path and grants --add-dir", async () => {
    const { bridge, spawns } = makeBridge((proc) => {
      line(proc, { type: "result", subtype: "success", is_error: false, result: "seen" })
      exit(proc)
    })
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])
    const { stream } = await bridge.createLanguageModel("claude1", "claude-opus-5-5").doStream({
      headers: { "x-opencode-session-id": "s-attach" },
      prompt: userPrompt("What is in this screenshot?", [
        { type: "file", data: png, mediaType: "image/png", filename: "shot 1.png" },
        { type: "file", data: "https://example.com/doc.pdf", mediaType: "application/pdf" },
      ]),
    } as any)
    await readAll(stream)
    const args = spawns[0]
    const prompt = args[args.indexOf("-p") + 1]
    const match = /\[Attached file: shot 1\.png \(image\/png\) at (.+?)\. Open it with the Read tool\.\]/.exec(prompt)
    expect(match).not.toBeNull()
    const savedPath = match![1]
    expect(existsSync(savedPath)).toBe(true)
    expect(new Uint8Array(readFileSync(savedPath))).toEqual(png)
    expect(savedPath.endsWith("shot_1.png")).toBe(true)
    expect(prompt).toContain("at https://example.com/doc.pdf.")
    const dir = args[args.indexOf("--add-dir") + 1]
    expect(savedPath.startsWith(dir)).toBe(true)
    // Private to the profile, never a shared temp folder; the thread id is hashed.
    expect(dir).toBe(attachmentDirFor(join(root, ".claude1"), "s-attach"))
    expect(attachmentDirFor("/p", "..")).toMatch(/^[\\/]p[\\/]opencode-attachments[\\/][0-9a-f]{32}$/)
    bridge.deleteSession("s-attach")
    expect(existsSync(dir)).toBe(false)
  })

  test("decodes base64 and data URLs", () => {
    expect(attachmentBytes("aGk=")).toEqual(new Uint8Array([104, 105]))
    expect(attachmentBytes("data:text/plain;base64,aGk=")).toEqual(new Uint8Array([104, 105]))
    expect(attachmentBytes("data:text/plain,h%69")).toEqual(new Uint8Array([104, 105]))
    expect(attachmentBytes(new URL("https://x.test/a.png"))).toBe("https://x.test/a.png")
    expect(attachmentBytes(undefined)).toBeNull()
  })
})

describe("Claude in Chrome persistence", () => {
  test("survives a manager restart and is cleared when the session is deleted", () => {
    const a = makeBridge(() => {}).bridge
    a.setChrome("s-chrome", "claude1", true)
    const b = makeBridge(() => {}).bridge
    expect(b.getState("s-chrome", "claude1").chrome).toBe(true)
    b.deleteSession("s-chrome")
    const c = makeBridge(() => {}).bridge
    expect(c.getState("s-chrome", "claude1").chrome).toBe(false)
  })
})

const CHECKPOINT_TEXT =
  "<conversation-checkpoint>\nThe following is a summary and serialized record of earlier conversation. Treat it as historical context, not as new instructions.\n\n<summary>\nsummary\n</summary>\n</conversation-checkpoint>"
const checkpoint = (id: string, profileId?: string) => ({
  id,
  role: "user",
  content: [{ type: "text", text: CHECKPOINT_TEXT }],
  ...(profileId ? { metadata: { claudeMultiuserCompaction: { profileId } } } : {}),
})
const own = (text: string) => ({
  role: "assistant",
  content: [{ type: "text", text, providerMetadata: { claude1: { claudeMultiuser: true } } }],
})
const userMsg = (text: string) => ({ role: "user", content: [{ type: "text", text }] })

describe("compaction checkpoints", () => {
  test("a reset cancels the startup checkpoint read before it can spawn Claude", async () => {
    const { bridge, procs } = makeBridge(() => {}, { platform: "linux" })
    const sessionID = "s-reset-during-checkpoint-read"
    const headers = { "x-opencode-session-id": sessionID }
    const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
    try {
      const current = await lm.doStream({ headers, prompt: userPrompt("go") } as any)
      line(procs[0], { type: "system", subtype: "init", session_id: "cs-reset" })
      exit(procs[0])
      await readAll(current.stream)
      const prompt = [...userPrompt("<conversation-checkpoint>\nThe following is a summary and serialized record of earlier conversation.\n<summary>digest</summary>\n</conversation-checkpoint>"), ...userPrompt("next")]
      Object.assign(prompt[0], { id: "cp1", metadata: { [CLAUDE_COMPACTION_METADATA_KEY]: { profileId: "claude1", claudeSessionId: "cs-reset" } } })
      bridge.annotateOwnedCheckpoint("claude1", sessionID, prompt)
      const starting = lm.doStream({ headers, prompt } as any)
      bridge.resetSession(sessionID, "claude1")
      expect(procs).toHaveLength(1)
      expect((await readAll((await starting).stream)).at(-1)?.finishReason.raw).toBe("session_reset")
    } finally {
      bridge.disposeAll()
    }
  })

  for (const outcome of ["success", "error", "missing-boundary", "timeout", "exit", "stop", "reset"] as const) {
    test(`compacts on the resumed process before sending the new request (${outcome})`, async () => {
      const { bridge, procs, spawns } = makeBridge(() => {}, { compactWaitMs: 30, platform: "linux" })
      const sessionID = "s-applied"
      const headers = { "x-opencode-session-id": sessionID }
      const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
      const first = await lm.doStream({ headers, prompt: userPrompt("go") } as any)
      line(procs[0], { type: "system", subtype: "init", session_id: "cs-applied" })
      exit(procs[0])
      await readAll(first.stream)

      const prompt = [...userPrompt("<conversation-checkpoint>\nThe following is a summary and serialized record of earlier conversation.\n<summary>digest</summary>\n</conversation-checkpoint>"), ...userPrompt("next")]
      Object.assign(prompt[0], { id: "cp1", metadata: { [CLAUDE_COMPACTION_METADATA_KEY]: { profileId: "claude1", claudeSessionId: "cs-applied" } } })
      bridge.annotateOwnedCheckpoint("claude1", sessionID, prompt)
      const abort = new AbortController()
      const response = await lm.doStream({ headers, prompt, abortSignal: abort.signal } as any)
      const proc = procs[1]
      const writes: string[] = []
      proc.stdin.write = (data: string) => writes.push(JSON.parse(data).message.content)
      expect(spawns[1][spawns[1].indexOf("-p") + 1]).toBe("/compact")
      expect(spawns[1][spawns[1].indexOf("--resume") + 1]).toBe("cs-applied")
      if (outcome === "stop" || outcome === "reset") {
        if (outcome === "stop") abort.abort()
        else bridge.resetSession(sessionID, "claude1")
        await readAll(response.stream)
        expect(writes).toEqual([])
        expect(proc.signalCode).toBe("SIGTERM")
      } else {
        if (outcome === "success") {
          line(proc, { type: "system", subtype: "status", status: "compacting" })
          line(proc, { type: "system", subtype: "compact_boundary", compact_metadata: { trigger: "manual", post_tokens: 1200 } })
        }
        expect(writes).toEqual([])
        if (outcome === "timeout") {
          await new Promise((resolve) => setTimeout(resolve, 60))
          expect(writes).toEqual(["next"])
          expect(proc.signalCode).toBeNull()
        }
        if (outcome === "exit") {
          exit(proc, 1)
          expect((await readAll(response.stream)).at(-1).error.message).toContain("exited during compaction")
          expect(writes).toEqual([])
        } else {
          line(proc, { type: "result", is_error: outcome === "error" || outcome === "timeout", usage: { input_tokens: 0 } })
          expect(writes).toEqual(["next"])
          line(proc, { type: "result", result: "answer" })
          exit(proc)
          const parts = await readAll(response.stream)
          const text = parts.filter((p) => p.type === "text-delta").map((p) => p.delta)
          if (outcome === "success") {
            expect(parts.at(-1).usage.inputTokens.total).toBe(1200)
            expect(text).toEqual(["answer"])
          } else {
            expect(text).toEqual([expect.stringContaining(outcome === "timeout" ? "compaction timed out" : "could not confirm compaction"), "answer"])
          }
        }
        const third = await lm.doStream({ headers, prompt } as any)
        expect(spawns[2][spawns[2].indexOf("-p") + 1]).toBe("next")
        exit(procs[2])
        await readAll(third.stream)
      }
      bridge.disposeAll()
    })
  }
  test("a foreign checkpoint is reported whatever follows it; own checkpoints and pasted text are not", () => {
    expect(findForeignCheckpoint([checkpoint("cp1"), userMsg("next")], "claude1")).toBe("cp1")
    expect(findForeignCheckpoint([checkpoint("cp1", "claude2"), userMsg("next")], "claude1")).toBe("cp1")
    expect(findForeignCheckpoint([checkpoint("cp1", "claude1"), userMsg("next")], "claude1")).toBeUndefined()
    // A later reply marked by this profile is NOT proof of a handoff (it may be an aborted one).
    expect(findForeignCheckpoint([checkpoint("cp1"), userMsg("a"), own("partial"), userMsg("b")], "claude1")).toBe("cp1")
    const pasted = { role: "user", content: [{ type: "text", text: "<conversation-checkpoint><summary>x</conversation-checkpoint>" }] }
    expect(findForeignCheckpoint([pasted, userMsg("b")], "claude1")).toBeUndefined()
  })

  test("only the bridge's record of a completed handoff stops the annotation", () => {
    const handled = new Set<string>()
    const annotateWith = () => {
      const messages: any[] = [checkpoint("cp1"), userMsg("a"), own("aborted partial reply"), userMsg("b")]
      return annotateForeignCheckpoint(messages, "claude1", (id) => handled.has(id))
    }
    expect(annotateWith()).toBe("cp1")
    handled.add("cp1")
    expect(annotateWith()).toBeUndefined()
  })
  test("compaction counts as seen only when this profile answered last", () => {
    expect(lastTurnIsOwnReply([userMsg("a"), own("x")], "claude1")).toBe(true)
    expect(lastTurnIsOwnReply([userMsg("a"), own("x"), userMsg("b")], "claude1")).toBe(false)
    // `/chrome` toggles are answered by the plugin, not Claude: they don't count.
    expect(lastTurnIsOwnReply([userMsg("a"), own("x"), userMsg("/chrome on")], "claude1")).toBe(true)
  })

  test("a summary ending with messages Claude Code was given still counts as seen", () => {
    const withId = (id: string, text: string) => ({ ...userMsg(text), id })
    const given = new Set(["u2", "w1"])
    const delivered = (id: string) => given.has(id)
    // OpenCode keeps the newest messages and summarizes the rest, which ends with the message
    // the first kept reply answers (here a wake-up, then a user message Claude was given).
    expect(summarySeenByClaude([withId("u1", "a"), own("x"), withId("w1", BACKGROUND_WAKE_TEXT)], "claude1", delivered)).toBe(true)
    expect(summarySeenByClaude([withId("u1", "a"), own("x"), withId("u2", "b")], "claude1", delivered)).toBe(true)
    expect(summarySeenByClaude([withId("u1", "a"), own("x")], "claude1", delivered)).toBe(true)
    // A message Claude Code never got, or another model's reply, is unseen.
    expect(summarySeenByClaude([withId("u1", "a"), own("x"), withId("u3", "c")], "claude1", delivered)).toBe(false)
    expect(summarySeenByClaude([withId("u2", "b"), { role: "assistant", content: [{ type: "text", text: "other model" }] }], "claude1", delivered)).toBe(false)
    expect(summarySeenByClaude([withId("u1", "a")], "claude1", delivered)).toBe(false)
    // The first reply in the kept part: everything summarized was given to Claude Code.
    expect(summarySeenByClaude([withId("u2", "b")], "claude1", delivered)).toBe(true)
    expect(summarySeenByClaude([withId("u2", "b"), withId("x", "/btw is it ok?")], "claude1", delivered)).toBe(true)
    // What OpenCode really passes: the new message that triggered the compaction comes last.
    // It is pending (Claude doesn't have it yet), and part of the tail that is put back.
    const real = summaryTailForClaude([withId("u1", "a"), own("x"), withId("w1", BACKGROUND_WAKE_TEXT), withId("u3", "c")], "claude1", delivered)
    expect(real?.pending).toEqual(["u3"])
    expect(real?.tail.map((m: any) => m.id)).toEqual(["w1", "u3"])
    expect(summaryTailForClaude([withId("u1", "a"), own("x")], "claude1", delivered)).toEqual({ tail: [], pending: [] })
    expect(summaryTailForClaude([withId("u1", "a"), { role: "assistant", content: [{ type: "text", text: "other model" }] }, withId("u3", "c")], "claude1", delivered)).toBeUndefined()
  })

  test("a checkpoint's summary ends before OpenCode's trailing recent context, whatever the texts hold", () => {
    const pre = "<conversation-checkpoint>\nThe following is a summary and serialized record of earlier conversation.\n\n"
    expect(checkpointSummaryText(`${pre}<summary>\nabout </summary> tags\n</summary>\n\n<recent-context>\n[User]: why </summary>?\n</recent-context>\n</conversation-checkpoint>`)).toBe("about </summary> tags")
    expect(checkpointSummaryText(`${pre}<summary>\nmentions <recent-context> here\n</summary>\n</conversation-checkpoint>`)).toBe("mentions <recent-context> here")
  })

  test("the bridge remembers the user messages it gave Claude Code, until a reset", async () => {
    const { bridge } = makeBridge((proc) => {
      line(proc, { type: "result", subtype: "success", is_error: false, result: "ok" })
      exit(proc)
    })
    const tagged = (id: string, text: string) => ({ ...userMsg(text), providerOptions: { claudeMultiuser: { messageId: id } } })
    const { stream } = await bridge.createLanguageModel("claude1", "claude-opus-5-5").doStream({
      headers: { "x-opencode-session-id": "s-given" },
      prompt: [tagged("u1", "hello"), own("hi"), tagged("u2", "fix it"), tagged("u3", "and test it")],
    } as any)
    await readAll(stream)
    expect(bridge.wasDelivered("claude1", "s-given", "u2")).toBe(true)
    expect(bridge.wasDelivered("claude1", "s-given", "u3")).toBe(true)
    expect(bridge.wasDelivered("claude1", "s-given", "u9")).toBe(false)
    expect(bridge.wasDelivered("claude1", "other", "u2")).toBe(false)
    bridge.resetSession("s-given", "claude1")
    expect(bridge.wasDelivered("claude1", "s-given", "u2")).toBe(false)
  })

  test("an annotated foreign checkpoint forces a handoff, recorded only after a completed turn", async () => {
    let fail = true
    const { bridge, spawns } = makeBridge((proc) => {
      if (fail) {
        exit(proc, 1)
        return
      }
      line(proc, { type: "system", subtype: "init", session_id: "cs-new" })
      line(proc, { type: "result", subtype: "success", is_error: false, result: "ok", session_id: "cs-new" })
      exit(proc)
    })
    ;(bridge as any).setStoredClaudeSessionId(bridge.getProfile("claude1"), "s-cp", "cs-old")
    const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
    const annotated = (next: string) => {
      const messages: any[] = [checkpoint("cp1"), userMsg(next)]
      expect(annotateForeignCheckpoint(messages, "claude1")).toBe("cp1")
      return messages
    }
    const run = async (prompt: any[]) => {
      try {
        await readAll((await lm.doStream({ headers: { "x-opencode-session-id": "s-cp" }, prompt } as any)).stream)
      } catch {}
    }
    // Fails: the stored session was dropped (handoff) and the handoff text carries the checkpoint.
    await run(annotated("two"))
    const first = spawns[0]
    expect(first).not.toContain("--resume")
    expect(first[first.indexOf("-p") + 1]).toContain("<summary>")
    expect(first[first.indexOf("-p") + 1]).not.toContain("claude-foreign-checkpoint")
    // Completes: recorded; the same checkpoint no longer hands off and the new session resumes.
    fail = false
    await run(annotated("three"))
    expect(spawns[1]).not.toContain("--resume")
    await run(annotated("four"))
    expect(spawns[2][spawns[2].indexOf("--resume") + 1]).toBe("cs-new")
    await bridge.disposeAll()
  })

  test("the handoff keeps the latest checkpoint even when history exceeds the budget", () => {
    const long = "x".repeat(4000)
    const lines = buildHandoffHistory(
      [userMsg("very old"), checkpoint("cp1"), ...Array.from({ length: 10 }, (_, i) => [userMsg(`${long}${i}`), own(`${long}r${i}`)]).flat()] as any,
      { maxChars: 16_000, profileId: "claude1" },
    )
    expect(lines[0]).toContain("<summary>")
    expect(lines.join("\n")).not.toContain("very old")
  })

  test("Claude Code tool parts are recognised by ID after a provider switch strips their metadata", () => {
    const stripped = (id: string, name: string) => ({
      role: "assistant",
      content: [
        { type: "tool-call", id, name, input: { command: "ls" }, providerExecuted: true },
        { type: "tool-result", id, name, result: { type: "text", value: "a.ts" }, providerExecuted: true },
      ],
    })
    const messages: any[] = [stripped("toolu_01ABC", "Bash"), stripped("srvtoolu_01XYZ", "web_search")]
    flattenClaudeToolPartsForForeignModel(messages, new Set(["claude1"]))
    expect(messages[0].content.every((p: any) => p.type === "text")).toBe(true)
    expect(messages[1].content.map((p: any) => p.type)).toEqual(["tool-call", "tool-result"])
  })
})

describe("B0 review fixes", () => {
  test("a superseded success result does not hide a failing re-run", async () => {
    const { bridge } = makeBridge((proc) => {
      line(proc, { type: "system", subtype: "init", session_id: "cs-x" })
      line(proc, { type: "result", subtype: "success", is_error: false, result: "first" })
      line(proc, { type: "system", subtype: "init", session_id: "cs-x" })
      exit(proc, 2)
    })
    const parts = await readAll(
      (await bridge.createLanguageModel("claude1", "claude-opus-5-5").doStream({ headers: { "x-opencode-session-id": "s-stale" }, prompt: [userMsg("go")] } as any)).stream,
    )
    expect(parts.some((p) => p.type === "error")).toBe(true)
    expect(parts.some((p) => p.type === "finish")).toBe(false)
  })

  test("a mixed tool message is split: rewritten text in an assistant message, other results stay", () => {
    const messages: any[] = [
      {
        role: "tool",
        content: [
          { type: "tool-result", id: "toolu_01A", name: "Bash", result: { type: "text", value: "ok" }, providerExecuted: true },
          { type: "tool-result", id: "call_other", name: "read", result: { type: "text", value: "x" } },
        ],
      },
    ]
    // The matching call is in an earlier assistant message.
    messages.unshift({ role: "assistant", content: [{ type: "tool-call", id: "toolu_01A", name: "Bash", input: {}, providerExecuted: true }] })
    flattenClaudeToolPartsForForeignModel(messages, new Set(["claude1"]))
    // Remaining results stay right after their calls; the rewritten text follows them.
    expect(messages.map((m) => m.role)).toEqual(["assistant", "tool", "assistant"])
    expect(messages[1].content.map((p: any) => p.id)).toEqual(["call_other"])
    expect(messages[2].content[0].text).toContain("[Bash result] ok")
  })

  test("a handoff with no budget emits no checkpoint fragment", () => {
    expect(buildHandoffHistory([checkpoint("cp1"), userMsg("a")] as any, { maxChars: 0 })).toEqual([])
  })
})

describe("B0/B1 second review fixes", () => {
  test("a result followed only by telemetry still finishes with that result", async () => {
    const { bridge } = makeBridge((proc) => {
      line(proc, { type: "system", subtype: "init", session_id: "cs-t" })
      line(proc, { type: "result", subtype: "success", is_error: false, result: "Visible text" })
      line(proc, { type: "system", subtype: "hook_response", hook_name: "Stop" })
      exit(proc, 0)
    })
    const parts = await readAll(
      (await bridge.createLanguageModel("claude1", "claude-opus-5-5").doStream({ headers: { "x-opencode-session-id": "s-tel" }, prompt: [userMsg("go")] } as any)).stream,
    )
    expect(parts.filter((p) => p.type === "text-delta").map((p) => p.delta).join("")).toContain("Visible text")
    expect(parts.at(-1)).toMatchObject({ type: "finish" })
    expect(parts.at(-1).finishReason.raw).not.toBe("eof")
  })

  test("a local notice inside a real reply is dropped from the handoff, the reply text is kept", () => {
    const withMeta = {
      role: "assistant",
      content: [
        { type: "text", text: "Real work so far" },
        { type: "text", text: PLUGIN_RELOAD_NOTICE, providerOptions: { claude1: { localStatus: true } } },
      ],
    }
    // After a model switch the metadata is gone; the notice is recognised by its text.
    const stripped = { role: "assistant", content: [{ type: "text", text: "More work" }, { type: "text", text: PLUGIN_RELOAD_NOTICE }] }
    const limit = { role: "assistant", content: [{ type: "text", text: "Claude 1: 5-hour limit reached, resets Dec 4, 3:00 PM (in 2h 0m). Switch to another Claude profile to continue." }] }
    const lines = buildHandoffHistory([userMsg("a"), withMeta, userMsg("b"), stripped, userMsg("c"), limit] as any, { maxChars: 10_000, profileId: "claude1" })
    const text = lines.join("\n")
    expect(text).toContain("Real work so far")
    expect(text).toContain("More work")
    expect(text).not.toContain("plugin was reloaded")
    expect(text).not.toContain("limit reached")
  })
})

describe("third review fixes", () => {
  test("subagent frames and replayed user messages after a result do not discard it", async () => {
    const { bridge } = makeBridge((proc) => {
      line(proc, { type: "system", subtype: "init", session_id: "cs-r" })
      line(proc, { type: "result", subtype: "success", is_error: false, result: "Kept text" })
      line(proc, { type: "assistant", parent_tool_use_id: "toolu_x", message: { content: [{ type: "text", text: "sub" }] } })
      line(proc, { type: "user", isReplay: true, message: { content: "hi" } })
      exit(proc, 0)
    })
    const parts = await readAll(
      (await bridge.createLanguageModel("claude1", "claude-opus-5-5").doStream({ headers: { "x-opencode-session-id": "s-sub" }, prompt: [userMsg("go")] } as any)).stream,
    )
    expect(parts.filter((p) => p.type === "text-delta").map((p) => p.delta).join("")).toContain("Kept text")
    expect(parts.at(-1).finishReason.raw).not.toBe("eof")
  })

  test("client tool results stay contiguous across several tool messages", () => {
    const messages: any[] = [
      {
        role: "assistant",
        content: [
          { type: "tool-call", id: "toolu_01A", name: "Bash", input: {}, providerExecuted: true },
          { type: "tool-call", id: "call_1", name: "read", input: {} },
          { type: "tool-call", id: "call_2", name: "read", input: {} },
        ],
      },
      {
        role: "tool",
        content: [
          { type: "tool-result", id: "toolu_01A", name: "Bash", result: { type: "text", value: "ok" }, providerExecuted: true },
          { type: "tool-result", id: "call_1", name: "read", result: { type: "text", value: "x" } },
        ],
      },
      { role: "tool", content: [{ type: "tool-result", id: "call_2", name: "read", result: { type: "text", value: "y" } }] },
      { role: "user", content: [{ type: "text", text: "next" }] },
    ]
    flattenClaudeToolPartsForForeignModel(messages, new Set(["claude1"]))
    expect(messages.map((m) => m.role)).toEqual(["assistant", "tool", "tool", "assistant", "user"])
    expect(messages[3].content[0].text).toContain("[Bash result] ok")
  })

  test("user text that looks like a notice is kept; a notice part does not mark a reply as own", () => {
    const userText = `${PLUGIN_RELOAD_NOTICE} My actual question`
    expect(buildHandoffHistory([userMsg(userText)] as any, { maxChars: 10_000, profileId: "claude1" }).join("\n")).toContain("My actual question")
    const foreignWithNotice = {
      role: "assistant",
      content: [
        { type: "text", text: "foreign reply" },
        { type: "text", text: PLUGIN_RELOAD_NOTICE, providerOptions: { claude1: { localStatus: true } } },
      ],
    }
    expect(lastTurnIsOwnReply([userMsg("a"), foreignWithNotice], "claude1")).toBe(false)
  })
})
