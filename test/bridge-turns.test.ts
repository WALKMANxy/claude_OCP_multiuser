import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { EventEmitter } from "node:events"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { PassThrough } from "node:stream"
import {
  COMPACTION_DIGEST_HEADER,
  ClaudeBridgeManager,
  ORCHESTRATOR_PREFIX,
  attachmentBytes,
  buildTurnUsage,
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
      const proc = makeFakeProc()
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
    expect(finish.usage.inputTokens).toEqual({ total: 10_703, noCache: 3, cacheRead: 10_500, cacheWrite: 200 })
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
  test("compaction is answered locally with a digest and never spawns Claude", async () => {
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
    expect(text.startsWith(COMPACTION_DIGEST_HEADER)).toBe(true)
    expect(text).toContain("[Historical user]: Fix the parser")
    expect(text).toContain("[Historical assistant]: Fixed it.")
    expect(text).not.toContain("Summarize the conversation")
    expect(parts.find((p) => p.type === "text-start").providerMetadata).toEqual({
      claude1: { claudeMultiuser: true, compactionDigest: true },
    })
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
    rmSync(dir, { recursive: true, force: true })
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

describe("compaction history", () => {
  test("a compaction part does not count as another model's reply", () => {
    const messages: any[] = [
      { role: "assistant", content: [{ type: "compaction", provider: "x", text: "summary" }] },
      { role: "user", content: [{ type: "text", text: "next" }] },
    ]
    expect(hasUnseenForeignAssistantHistory(messages, "claude1")).toBe(true)
    sanitizeForClaudeModel(messages, "claude1")
    expect(hasUnseenForeignAssistantHistory(messages, "claude1")).toBe(false)
  })
})
