import { capturePrompt } from "./fake-stdin.js"
import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { EventEmitter } from "node:events"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { PassThrough } from "node:stream"
import {
  ClaudeBridgeManager,
  ORCHESTRATOR_PREFIX,
  TEXT_ONLY_HANDOFF_HEADER,
  buildClaudePrompt,
  flattenClaudeToolPartsForForeignModel,
  discoverClaudeProfiles,
  hasUnseenForeignAssistantHistory,
  isCliSlashCommand,
  mapApprovalModeToCliFlag,
} from "../src/claude-bridge.js"
import plugin from "../src/index.js"
import { ClaudeMultiuserRpc } from "../src/rpc.js"

interface SpawnRecord {
  readonly cmd: string
  readonly args: string[]
  readonly opts: any
  readonly proc: any
}

function makeFakeProc(pid = 4321) {
  const proc = new EventEmitter() as any
  proc.pid = pid
  proc.exitCode = null
  proc.signalCode = null
  proc.killed = false
  proc.stdout = new PassThrough()
  proc.stderr = new PassThrough()
  proc.kill = () => {
    proc.killed = true
    proc.signalCode = "SIGTERM"
    return true
  }
  return proc
}

async function readAllParts(stream: ReadableStream<any>) {
  const reader = stream.getReader()
  const parts: any[] = []
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    parts.push(value)
  }
  return parts
}

let tempRoot: string
let prevApiKey: string | undefined

beforeEach(() => {
  tempRoot = mkdtempSync(join(tmpdir(), "claude-multiuser-test-"))
  prevApiKey = process.env.ANTHROPIC_API_KEY
  process.env.ANTHROPIC_API_KEY = "sk-ant-should-never-leak"
})

afterEach(() => {
  if (prevApiKey === undefined) delete process.env.ANTHROPIC_API_KEY
  else process.env.ANTHROPIC_API_KEY = prevApiKey
  rmSync(tempRoot, { recursive: true, force: true })
})

describe("mapApprovalModeToCliFlag", () => {
  test("maps every ClaudeApprovalMode to the expected CLI permission flag", () => {
    expect(mapApprovalModeToCliFlag("auto")).toBe("bypassPermissions")
    expect(mapApprovalModeToCliFlag("accept-edits")).toBe("acceptEdits")
    expect(mapApprovalModeToCliFlag("default")).toBe("manual")
    expect(mapApprovalModeToCliFlag("plan")).toBe("plan")
  })
})

describe("discoverClaudeProfiles", () => {
  test("always includes default claude1 even when ~/.claude1 does not exist", () => {
    const profiles = discoverClaudeProfiles({ homeDir: tempRoot })
    expect(profiles).toEqual([
      {
        id: "claude1",
        name: "Claude 1",
        configDir: join(tempRoot, ".claude1"),
        autoCompactWindow: 400_000,
      },
    ])
  })

  test("auto-discovers ~/.claudeN directories sorted numerically and ignores ~/.claude", () => {
    mkdirSync(join(tempRoot, ".claude"))
    mkdirSync(join(tempRoot, ".claude2"))
    mkdirSync(join(tempRoot, ".claude10"))
    mkdirSync(join(tempRoot, ".claude-backup"))
    writeFileSync(join(tempRoot, ".claude3"), "not-a-directory", "utf8")

    const profiles = discoverClaudeProfiles({ homeDir: tempRoot })
    expect(profiles.map((p) => p.id)).toEqual(["claude1", "claude2", "claude10"])
    expect(profiles.map((p) => p.name)).toEqual(["Claude 1", "Claude 2", "Claude 10"])
    expect(profiles.map((p) => p.configDir)).toEqual([
      join(tempRoot, ".claude1"),
      join(tempRoot, ".claude2"),
      join(tempRoot, ".claude10"),
    ])
  })

  test("accepts explicit profiles from options and expands tilde paths", () => {
    const profiles = discoverClaudeProfiles({
      homeDir: tempRoot,
      profiles: [
        { id: "work", name: "Work Claude", configDir: "~/.claude-work", autoCompactWindow: 250_000 },
        { id: "personal", configDir: join(tempRoot, "custom-personal") },
      ],
    })

    expect(profiles).toEqual([
      {
        id: "work",
        name: "Work Claude",
        configDir: join(tempRoot, ".claude-work"),
        autoCompactWindow: 250_000,
      },
      {
        id: "personal",
        name: "personal",
        configDir: join(tempRoot, "custom-personal"),
        autoCompactWindow: 400_000,
      },
    ])
  })
})

describe("ClaudeBridgeManager", () => {
  test("enforces per-profile CLAUDE_CONFIG_DIR isolation, windowsHide: true, and strips ANTHROPIC_API_KEY", async () => {
    mkdirSync(join(tempRoot, ".claude1"))
    mkdirSync(join(tempRoot, ".claude2"))

    const spawns: SpawnRecord[] = []
    const bridge = new ClaudeBridgeManager({
      homeDir: tempRoot,
      cwd: tempRoot,
      spawnFn: ((cmd: string, args: string[], opts: any) => {
        const proc = capturePrompt(makeFakeProc(), args)
        spawns.push({ cmd, args, opts, proc })
        queueMicrotask(() => {
          proc.stdout.write(
            `${JSON.stringify({ type: "system", subtype: "init", session_id: `cs-${spawns.length}` })}\n`,
          )
          proc.stdout.write(
            `${JSON.stringify({
              type: "stream_event",
              event: { type: "content_block_start", content_block: { type: "text" } },
            })}\n`,
          )
          proc.stdout.write(
            `${JSON.stringify({
              type: "stream_event",
              event: {
                type: "content_block_delta",
                delta: { type: "text_delta", text: "Hello from profile!" },
              },
            })}\n`,
          )
          proc.stdout.write(
            `${JSON.stringify({
              type: "stream_event",
              event: { type: "content_block_stop" },
            })}\n`,
          )
          proc.stdout.write(
            `${JSON.stringify({
              type: "result",
              subtype: "success",
              is_error: false,
              session_id: `cs-${spawns.length}`,
              usage: {
                input_tokens: 10,
                cache_read_input_tokens: 40,
                cache_creation_input_tokens: 5,
                output_tokens: 7,
              },
            })}\n`,
          )
          proc.stdout.end()
          proc.stderr.end()
          proc.exitCode = 0
          proc.emit("close", 0)
        })
        return proc
      }) as any,
    })

    const lm1 = bridge.createLanguageModel("claude1", "claude-opus-5-5")
    const lm2 = bridge.createLanguageModel("claude2", "claude-sonnet-5-5")

    const res1 = await lm1.doStream({
      headers: {
        "x-opencode-session-id": "ses-1",
        "x-opencode-variant": "high",
        "x-opencode-agent": "build",
      },
      prompt: [{ role: "user", content: [{ type: "text", text: "Check profile 1" }] }],
    } as any)
    const parts1 = await readAllParts(res1.stream)

    const res2 = await lm2.doStream({
      headers: {
        "x-opencode-session-id": "ses-1",
        "x-opencode-variant": "low",
        "x-opencode-agent": "plan",
      },
      prompt: [{ role: "user", content: [{ type: "text", text: "Check profile 2" }] }],
    } as any)
    await readAllParts(res2.stream)

    expect(spawns).toHaveLength(2)

    // Profile 1 spawn verification
    const s1 = spawns[0]!
    expect(s1.cmd).toBe("claude")
    expect(s1.opts.windowsHide).toBe(true)
    expect(s1.opts.stdio).toEqual(["pipe", "pipe", "pipe"])
    expect(s1.opts.env.CLAUDE_CONFIG_DIR).toBe(join(tempRoot, ".claude1"))
    expect(s1.opts.env.CLAUDE_CODE_AUTO_COMPACT_WINDOW).toBe("400000")
    expect(s1.opts.env.DISABLE_TELEMETRY).toBe("1")
    expect(s1.opts.env.DISABLE_ERROR_REPORTING).toBe("1")
    expect("ANTHROPIC_API_KEY" in s1.opts.env).toBe(false)
    expect(s1.args).toContain("--model")
    expect(s1.args[s1.args.indexOf("--model") + 1]).toBe("claude-opus-5-5")
    expect(s1.args[s1.args.indexOf("--effort") + 1]).toBe("high")
    expect(s1.args[s1.args.indexOf("--permission-mode") + 1]).toBe("bypassPermissions")
    expect(s1.args).not.toContain("--resume")

    // Profile 2 spawn verification (default agent=plan -> plan mode, isolated configDir)
    const s2 = spawns[1]!
    expect(s2.opts.windowsHide).toBe(true)
    expect(s2.opts.env.CLAUDE_CONFIG_DIR).toBe(join(tempRoot, ".claude2"))
    expect("ANTHROPIC_API_KEY" in s2.opts.env).toBe(false)
    expect(s2.args[s2.args.indexOf("--permission-mode") + 1]).toBe("plan")

    // Streamed V3 parts include profile providerMetadata
    const deltas = parts1.filter((p) => p.type === "text-delta")
    expect(deltas.map((d) => d.delta).join("")).toBe("Hello from profile!")
    expect(deltas[0]?.providerMetadata).toEqual({ claude1: { claudeMultiuser: true } })
    const finish = parts1.at(-1)
    expect(finish?.type).toBe("finish")
    expect(finish?.usage.inputTokens.total).toBe(55)
    expect(finish?.usage.outputTokens.total).toBe(7)

    // Session maps are persisted separately per profile
    const map1 = JSON.parse(readFileSync(join(tempRoot, ".claude1", "opencode-sessions.json"), "utf8"))
    const map2 = JSON.parse(readFileSync(join(tempRoot, ".claude2", "opencode-sessions.json"), "utf8"))
    expect(map1).toEqual({ "ses-1": "cs-1" })
    expect(map2).toEqual({ "ses-1": "cs-2" })

    bridge.disposeAll()
  })

  test("persists sessionID -> claudeSessionId across manager restarts and clears on resetSession", async () => {
    mkdirSync(join(tempRoot, ".claude1"))
    mkdirSync(join(tempRoot, ".claude2"))

    const spawnedArgs: string[][] = []
    const makeSpawn = () =>
      ((_cmd: string, args: string[]) => {
        spawnedArgs.push(args)
        const proc = capturePrompt(makeFakeProc(), args)
        queueMicrotask(() => {
          proc.stdout.write(
            `${JSON.stringify({
              type: "result",
              subtype: "success",
              is_error: false,
              session_id: `claude-sid-${spawnedArgs.length}`,
              result: `Reply #${spawnedArgs.length}`,
            })}\n`,
          )
          proc.stdout.end()
          proc.stderr.end()
          proc.exitCode = 0
          proc.emit("close", 0)
        })
        return proc
      }) as any

    const bridgeA = new ClaudeBridgeManager({ homeDir: tempRoot, cwd: tempRoot, spawnFn: makeSpawn() })
    const gen1 = await bridgeA.createLanguageModel("claude1", "claude-opus-5-5").doGenerate({
      headers: { "x-opencode-session-id": "thread-42" },
      prompt: [{ role: "user", content: [{ type: "text", text: "Turn 1" }] }],
    } as any)
    expect(gen1.content).toEqual([{ type: "text", text: "Reply #1" }])
    expect(spawnedArgs[0]).not.toContain("--resume")
    expect(spawnedArgs[0]?.[spawnedArgs[0].indexOf("-p") + 1]).toContain(ORCHESTRATOR_PREFIX)

    // Also record a session in claude2 to verify resetSession on claude1 doesn't affect claude2
    await bridgeA.createLanguageModel("claude2", "claude-opus-5-5").doGenerate({
      headers: { "x-opencode-session-id": "thread-42" },
      prompt: [{ role: "user", content: [{ type: "text", text: "Profile 2 turn" }] }],
    } as any)

    // New bridge instance loads persisted opencode-sessions.json
    const bridgeB = new ClaudeBridgeManager({ homeDir: tempRoot, cwd: tempRoot, spawnFn: makeSpawn() })
    expect(bridgeB.getState("thread-42", "claude1")).toMatchObject({
      connected: true,
      claudeSessionId: "claude-sid-1",
      mode: "auto",
    })

    // Follow-up turn on claude1 resumes stored claude-sid-1
    await bridgeB.createLanguageModel("claude1", "claude-opus-5-5").doGenerate({
      headers: { "x-opencode-session-id": "thread-42" },
      prompt: [
        { role: "user", content: [{ type: "text", text: "Turn 1" }] },
        {
          role: "assistant",
          content: [{ type: "text", text: "Reply #1" }],
          providerOptions: { claude1: { claudeMultiuser: true } },
        },
        { role: "user", content: [{ type: "text", text: "Turn 2" }] },
      ] as any,
    } as any)
    expect(spawnedArgs[2]).toContain("--resume")
    expect(spawnedArgs[2]?.[spawnedArgs[2].indexOf("--resume") + 1]).toBe("claude-sid-1")
    expect(spawnedArgs[2]?.[spawnedArgs[2].indexOf("-p") + 1]).toBe("Turn 2")

    // Reset claude1 session
    const afterReset = bridgeB.resetSession("thread-42", "claude1")
    expect(afterReset.claudeSessionId).toBeNull()
    expect(afterReset.connected).toBe(false)

    const map1 = JSON.parse(readFileSync(join(tempRoot, ".claude1", "opencode-sessions.json"), "utf8"))
    const map2 = JSON.parse(readFileSync(join(tempRoot, ".claude2", "opencode-sessions.json"), "utf8"))
    expect(map1).toEqual({})
    expect(map2).toEqual({ "thread-42": "claude-sid-2" })

    // Turn after reset starts fresh without --resume
    await bridgeB.createLanguageModel("claude1", "claude-opus-5-5").doGenerate({
      headers: { "x-opencode-session-id": "thread-42" },
      prompt: [{ role: "user", content: [{ type: "text", text: "Fresh start" }] }],
    } as any)
    expect(spawnedArgs[3]).not.toContain("--resume")

    bridgeA.disposeAll()
    bridgeB.disposeAll()
  })

  test("explicit setMode overrides agent=plan default and persists across turns", async () => {
    mkdirSync(join(tempRoot, ".claude1"))
    const capturedFlags: string[] = []

    const bridge = new ClaudeBridgeManager({
      homeDir: tempRoot,
      cwd: tempRoot,
      spawnFn: ((_cmd: string, args: string[]) => {
        capturedFlags.push(args[args.indexOf("--permission-mode") + 1]!)
        const proc = capturePrompt(makeFakeProc(), args)
        queueMicrotask(() => {
          proc.stdout.end(`${JSON.stringify({ type: "result", is_error: false, result: "ok" })}\n`)
          proc.stderr.end()
          proc.exitCode = 0
          proc.emit("close", 0)
        })
        return proc
      }) as any,
    })

    const updated = bridge.setMode("ses-mode", "claude1", "auto")
    expect(updated.mode).toBe("auto")

    await bridge.createLanguageModel("claude1", "claude-opus-5-5").doGenerate({
      headers: { "x-opencode-session-id": "ses-mode", "x-opencode-agent": "plan" },
      prompt: [{ role: "user", content: [{ type: "text", text: "Go" }] }],
    } as any)

    expect(capturedFlags).toEqual(["bypassPermissions"])
    bridge.disposeAll()
  })

  test("passes --chrome only when Claude in Chrome is enabled and keeps it across resetSession", async () => {
    mkdirSync(join(tempRoot, ".claude1"))
    const spawnedArgs: string[][] = []
    const bridge = new ClaudeBridgeManager({
      homeDir: tempRoot,
      cwd: tempRoot,
      spawnFn: ((_cmd: string, args: string[]) => {
        spawnedArgs.push(args)
        const proc = capturePrompt(makeFakeProc(), args)
        queueMicrotask(() => {
          proc.stdout.end(`${JSON.stringify({ type: "result", is_error: false, result: "ok" })}
`)
          proc.stderr.end()
          proc.exitCode = 0
          proc.emit("close", 0)
        })
        return proc
      }) as any,
    })
    const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
    const run = () =>
      lm.doGenerate({
        headers: { "x-opencode-session-id": "ses-chrome" },
        prompt: [{ role: "user", content: [{ type: "text", text: "Go" }] }],
      } as any)

    expect(bridge.getState("ses-chrome", "claude1").chrome).toBe(false)
    await run()
    expect(spawnedArgs[0]).not.toContain("--chrome")

    expect(bridge.setChrome("ses-chrome", "claude1", true).chrome).toBe(true)
    await run()
    expect(spawnedArgs[1]).toContain("--chrome")

    expect(bridge.resetSession("ses-chrome", "claude1").chrome).toBe(true)
    await run()
    expect(spawnedArgs[2]).toContain("--chrome")

    bridge.setChrome("ses-chrome", "claude1", false)
    await run()
    expect(spawnedArgs[3]).not.toContain("--chrome")
    expect(spawnedArgs[3]).not.toContain("--no-chrome")
    bridge.disposeAll()
  })

  test("handles /chrome, /chrome on and /chrome off locally without spawning Claude", async () => {
    mkdirSync(join(tempRoot, ".claude1"))
    let spawns = 0
    const bridge = new ClaudeBridgeManager({
      homeDir: tempRoot,
      cwd: tempRoot,
      spawnFn: (() => {
        spawns++
        throw new Error("should not spawn")
      }) as any,
    })
    const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
    const send = async (text: string) => {
      const { stream } = await lm.doStream({
        headers: { "x-opencode-session-id": "ses-cmd" },
        prompt: [{ role: "user", content: [{ type: "text", text }] }],
      } as any)
      return readAllParts(stream)
    }

    const onParts = await send("  /Chrome ON ")
    expect(bridge.getState("ses-cmd", "claude1").chrome).toBe(true)
    expect(onParts.map((p) => p.type)).toEqual(["stream-start", "text-start", "text-delta", "text-end", "finish"])
    expect(onParts[2].delta).toContain("Claude in Chrome is now on")
    for (const part of onParts.slice(1)) {
      expect(part.providerMetadata).toEqual({ claude1: { localStatus: true } })
    }

    const toggled = await send("/chrome")
    expect(bridge.getState("ses-cmd", "claude1").chrome).toBe(false)
    expect(toggled[2].delta).toContain("now off")

    await send("/chrome")
    expect(bridge.getState("ses-cmd", "claude1").chrome).toBe(true)
    await send("/chrome off")
    expect(bridge.getState("ses-cmd", "claude1").chrome).toBe(false)

    expect(spawns).toBe(0)
    bridge.disposeAll()
  })

  test("excludes /chrome commands and their local replies from handoff history", () => {
    const built = buildClaudePrompt(
      [
        { role: "user", content: [{ type: "text", text: "/chrome on" }] },
        {
          role: "assistant",
          content: [{ type: "text", text: "Claude in Chrome is now on for this session." }],
          providerOptions: { claude1: { localStatus: true } },
        },
        { role: "user", content: [{ type: "text", text: "Earlier question" }] },
        { role: "assistant", content: [{ type: "text", text: "Earlier answer" }] },
        { role: "user", content: [{ type: "text", text: "Now test the login page" }] },
      ] as any,
      { isResuming: false, profileId: "claude1" },
    )
    expect(built).toContain("[Historical user]: Earlier question")
    expect(built).not.toContain("/chrome")
    expect(built).not.toContain("Claude in Chrome is now on")
  })

  test("sends CLI slash commands raw for new and resumed sessions", async () => {
    mkdirSync(join(tempRoot, ".claude1"))
    const spawnedArgs: string[][] = []
    const bridge = new ClaudeBridgeManager({
      homeDir: tempRoot,
      cwd: tempRoot,
      spawnFn: ((_cmd: string, args: string[]) => {
        spawnedArgs.push(args)
        const proc = capturePrompt(makeFakeProc(), args)
        queueMicrotask(() => {
          proc.stdout.end(
            `${JSON.stringify({ type: "result", is_error: false, session_id: "sid-slash", result: "ok" })}
`,
          )
          proc.stderr.end()
          proc.exitCode = 0
          proc.emit("close", 0)
        })
        return proc
      }) as any,
    })
    const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
    const promptOf = (args: string[] | undefined) => args?.[args.indexOf("-p") + 1]

    // New session with prior foreign history: the history must reach Claude, so the command
    // goes along as plain text after the handoff (raw would silently drop the history).
    await lm.doGenerate({
      headers: { "x-opencode-session-id": "ses-slash" },
      prompt: [
        { role: "user", content: [{ type: "text", text: "Earlier" }] },
        { role: "assistant", content: [{ type: "text", text: "Foreign reply" }] },
        { role: "user", content: [{ type: "text", text: "  /review src/index.ts " }] },
      ],
    } as any)
    expect(spawnedArgs[0]).not.toContain("--resume")
    expect(promptOf(spawnedArgs[0])).toContain("[Historical assistant]: Foreign reply")
    expect(promptOf(spawnedArgs[0])).toContain("User request:\n/review src/index.ts")

    // New session with nothing to hand off: raw
    await lm.doGenerate({
      headers: { "x-opencode-session-id": "ses-slash-fresh" },
      prompt: [{ role: "user", content: [{ type: "text", text: "/review src/index.ts" }] }],
    } as any)
    expect(promptOf(spawnedArgs[spawnedArgs.length - 1])).toBe("/review src/index.ts")

    // Resumed session
    await lm.doGenerate({
      headers: { "x-opencode-session-id": "ses-slash" },
      prompt: [
        { role: "user", content: [{ type: "text", text: "/review src/index.ts" }] },
        { role: "assistant", content: [{ type: "text", text: "ok" }], providerOptions: { claude1: { claudeMultiuser: true } } },
        { role: "user", content: [{ type: "text", text: "/my-plugin:skill do it" }] },
      ],
    } as any)
    expect(spawnedArgs[2]).toContain("--resume")
    expect(promptOf(spawnedArgs[2])).toBe("/my-plugin:skill do it")
    bridge.disposeAll()
  })

  test("only treats leading /name tokens as CLI slash commands", () => {
    const build = (text: string) =>
      buildClaudePrompt([{ role: "user", content: [{ type: "text", text }] }] as any, { isResuming: false })
    expect(build("/compact")).toBe("/compact")
    expect(build("/usr/bin/foo is broken")).toContain(ORCHESTRATOR_PREFIX)
    expect(build("please run /review")).toContain(ORCHESTRATOR_PREFIX)
    expect(isCliSlashCommand("/simplify focus on src")).toBe(true)
    expect(isCliSlashCommand("/ leading slash")).toBe(false)
  })

  test("performs plain-text cross-model handoff when switching back after foreign turns", async () => {
    mkdirSync(join(tempRoot, ".claude1"))

    const foreignPrompt = [
      { role: "user", content: [{ type: "text", text: "First question" }] },
      {
        role: "assistant",
        content: [{ type: "text", text: "Claude 1 answer" }],
        providerOptions: { claude1: { claudeMultiuser: true } },
      },
      { role: "user", content: [{ type: "text", text: "Ask GPT" }] },
      {
        role: "assistant",
        content: [
          { type: "reasoning", text: "hidden reasoning" },
          { type: "tool-call", toolCallId: "t1", toolName: "bash", input: { cmd: "ls" } },
          { type: "text", text: "Foreign model answer" },
        ],
      },
      { role: "user", content: [{ type: "text", text: "Back to Claude 1" }] },
    ] as any

    expect(hasUnseenForeignAssistantHistory(foreignPrompt, "claude1")).toBe(true)

    const built = buildClaudePrompt(foreignPrompt, { isResuming: false, profileId: "claude1" })
    expect(built).toContain(ORCHESTRATOR_PREFIX)
    expect(built).toContain(TEXT_ONLY_HANDOFF_HEADER)
    expect(built).toContain("[Historical user]: First question")
    expect(built).toContain("[Historical assistant]: Claude 1 answer")
    expect(built).toContain("[Historical assistant]: Foreign model answer")
    expect(built).not.toContain("hidden reasoning")
    expect(built).not.toContain("tool-call")
    expect(built).toContain("User request:\nBack to Claude 1")

    // Verify stored --resume ID is cleared on handoff so stale session is not resumed
    writeFileSync(
      join(tempRoot, ".claude1", "opencode-sessions.json"),
      JSON.stringify({ "ses-handoff": "stale-claude-id" }),
      "utf8",
    )

    const spawnedArgs: string[][] = []
    const bridge = new ClaudeBridgeManager({
      homeDir: tempRoot,
      cwd: tempRoot,
      spawnFn: ((_cmd: string, args: string[]) => {
        spawnedArgs.push(args)
        const proc = capturePrompt(makeFakeProc(), args)
        queueMicrotask(() => {
          proc.stdout.end(
            `${JSON.stringify({
              type: "result",
              is_error: false,
              session_id: "fresh-claude-id",
              result: "Resumed context cleanly",
            })}\n`,
          )
          proc.stderr.end()
          proc.exitCode = 0
          proc.emit("close", 0)
        })
        return proc
      }) as any,
    })

    await bridge.createLanguageModel("claude1", "claude-opus-5-5").doGenerate({
      headers: { "x-opencode-session-id": "ses-handoff" },
      prompt: foreignPrompt,
    } as any)

    expect(spawnedArgs[0]).not.toContain("--resume")
    expect(spawnedArgs[0]?.[spawnedArgs[0].indexOf("-p") + 1]).toContain(TEXT_ONLY_HANDOFF_HEADER)
    expect(bridge.getState("ses-handoff", "claude1").claudeSessionId).toBe("fresh-claude-id")
    bridge.disposeAll()
  })

  test("interrupts active child safely (windowsHide taskkill on win32) on abort", async () => {
    mkdirSync(join(tempRoot, ".claude1"))
    const execCalls: Array<{ file: string; args: readonly string[]; opts: any }> = []
    let killCount = 0

    const bridge = new ClaudeBridgeManager({
      homeDir: tempRoot,
      cwd: tempRoot,
      spawnFn: (() => {
        const proc = capturePrompt(makeFakeProc(9876))
        const origKill = proc.kill.bind(proc)
        proc.kill = () => {
          killCount += 1
          return origKill()
        }
        return proc
      }) as any,
      execFileFn: ((file: string, args: readonly string[], opts: any) => {
        execCalls.push({ file, args, opts })
      }) as any,
    })

    const ac = new AbortController()
    const { stream } = await bridge.createLanguageModel("claude1", "claude-opus-5-5").doStream({
      headers: { "x-opencode-session-id": "ses-abort" },
      abortSignal: ac.signal,
      prompt: [{ role: "user", content: [{ type: "text", text: "Long task" }] }],
    } as any)

    const reader = stream.getReader()
    const first = await reader.read()
    expect(first.value?.type).toBe("stream-start")
    expect(bridge.getState("ses-abort", "claude1").busy).toBe(true)

    ac.abort()
    const tail = await reader.read()
    expect(tail.done).toBe(true)
    expect(bridge.getState("ses-abort", "claude1").busy).toBe(false)

    if (process.platform === "win32") {
      expect(execCalls).toHaveLength(1)
      expect(execCalls[0]?.file).toBe("taskkill")
      expect(execCalls[0]?.args).toEqual(["/PID", "9876", "/T", "/F"])
      expect(execCalls[0]?.opts.windowsHide).toBe(true)
    } else {
      expect(killCount).toBe(1)
    }

    bridge.disposeAll()
  })
})

describe("OpenCode 2.4+ Promise API entrypoint", () => {
  test("registers all discovered profiles, hooks, and RPC handlers cleanly", async () => {
    mkdirSync(join(tempRoot, ".claude1"))
    mkdirSync(join(tempRoot, ".claude2"))

    const addedProviders: any[] = []
    const aisdkHooks: Array<{ name: string; providerID?: string; fn: (input: any) => void }> = []
    const sessionHooks: Array<{ name: string; providerID?: string; fn: (input: any) => void }> = []
    let registeredRpc: { def: any; handlers: Record<string, (input: any, ctx: any) => Promise<any>> } | undefined

    const editor = {
      list: () => [],
      get: (id: string) => addedProviders.find((p) => p.info.id === id),
      add: (entry: any) => addedProviders.push(entry),
      update: () => {},
      remove: (id: string) => {
        const idx = addedProviders.findIndex((p) => p.info.id === id)
        if (idx >= 0) addedProviders.splice(idx, 1)
      },
      models: { set: () => {}, update: () => {}, remove: () => {} },
    }

    const mockCtx: any = {
      location: { directory: tempRoot },
      options: { homeDir: tempRoot },
      provider: {
        transform: async (cb: (e: any) => void) => {
          cb(editor)
          return { dispose: async () => {} }
        },
        reload: async () => {},
      },
      aisdk: {
        hook: async (name: string, fn: (input: any) => void, opts?: { providerID?: string }) => {
          aisdkHooks.push({ name, providerID: opts?.providerID, fn })
          return { dispose: async () => {} }
        },
      },
      session: {
        hook: async (name: string, fn: (input: any) => void, opts?: { providerID?: string }) => {
          sessionHooks.push({ name, providerID: opts?.providerID, fn })
          return { dispose: async () => {} }
        },
      },
      rpc: {
        register: async (def: any, handlers: any) => {
          registeredRpc = { def, handlers }
          return { dispose: async () => {}, events: { emit: async () => {} } }
        },
      },
      event: {
        subscribe: async function* () {},
      },
    }

    expect(plugin.id).toBe("claude-multiuser")
    const cleanup = await plugin.setup(mockCtx)

    // Registered both profiles with both models & 5 variants
    expect(addedProviders.map((p) => p.info.id)).toEqual(["claude1", "claude2"])
    for (const p of addedProviders) {
      expect(p.info.package).toBe("aisdk:claude-multiuser")
      expect(p.models.map((m: any) => m.id)).toEqual(["claude-opus-5-5", "claude-sonnet-5-5"])
      expect(p.models[0].variants.map((v: any) => v.id)).toEqual([
        "medium",
        "low",
        "high",
        "xhigh",
        "max",
      ])
      expect(typeof p.models[0].settings.claudeMultiuserBridgeGeneration).toBe("string")
    }

    // AISDK hooks are registered once, unscoped, so dynamically added profiles resolve too
    expect(aisdkHooks.filter((h) => h.name === "sdk").map((h) => h.providerID)).toEqual([undefined])
    expect(aisdkHooks.filter((h) => h.name === "language").map((h) => h.providerID)).toEqual([
      undefined,
    ])

    // Session context hook clears system/tools for our profiles only
    const contextHook = sessionHooks.find((h) => h.name === "context")!
    const claudeCtxInput: any = {
      sessionID: "s1",
      model: { providerID: "claude2", id: "claude-opus-5-5" },
      system: [{ role: "system", content: "strip me" }],
      messages: [{ role: "user", content: [{ type: "effort", value: "high" }, { type: "text", text: "hi" }] }],
      tools: { bash: { description: "run", input: {} } },
    }
    contextHook.fn(claudeCtxInput)
    expect(claudeCtxInput.system).toEqual([])
    expect(claudeCtxInput.tools).toEqual({})
    expect(claudeCtxInput.messages[0].content).toEqual([{ type: "text", text: "hi" }])

    // Code Mode switched in another OpenCode location (only the profile's file knows): the
    // hook's tool filter follows the file before the request goes out.
    const settingsFile = join(tempRoot, ".claude2", "opencode-session-settings.json")
    const hookTools = () => ({ subagent: { description: "delegate", input: {} }, bash: { description: "run", input: {} } })
    const firstTurn: any = { sessionID: "s-cm", model: { providerID: "claude2", id: "claude-opus-5-5" }, system: [], messages: [], tools: hookTools() }
    contextHook.fn(firstTurn)
    expect(Object.keys(firstTurn.tools)).toEqual(["subagent"])
    writeFileSync(settingsFile, JSON.stringify({ "s-cm": { codeMode: false } }))
    const offTurn: any = { sessionID: "s-cm", model: { providerID: "claude2", id: "claude-opus-5-5" }, system: [], messages: [], tools: hookTools() }
    contextHook.fn(offTurn)
    expect(offTurn.tools).toEqual({})
    writeFileSync(settingsFile, JSON.stringify({}))
    const onTurn: any = { sessionID: "s-cm", model: { providerID: "claude2", id: "claude-opus-5-5" }, system: [], messages: [], tools: hookTools() }
    contextHook.fn(onTurn)
    expect(Object.keys(onTurn.tools)).toEqual(["subagent"])

    const otherCtxInput: any = {
      sessionID: "s1",
      model: { providerID: "openai", id: "gpt-5" },
      system: [{ role: "system", content: "keep me" }],
      messages: [],
      tools: { bash: { description: "run", input: {} } },
    }
    contextHook.fn(otherCtxInput)
    expect(otherCtxInput.system).toHaveLength(1)
    expect(Object.keys(otherCtxInput.tools)).toEqual(["bash"])

    // Model request & title hooks
    const reqHook = sessionHooks.find((h) => h.name === "model.request")!
    const reqInput: any = {
      sessionID: "ses-99",
      kind: "primary",
      agent: "build",
      model: { providerID: "claude1", variant: "xhigh" },
      headers: {},
    }
    reqHook.fn(reqInput)
    expect(reqInput.headers).toEqual({
      "x-opencode-session-id": "ses-99",
      "x-opencode-request-kind": "primary",
      "x-opencode-agent": "build",
      "x-opencode-variant": "xhigh",
    })

    const titleHook = sessionHooks.find((h) => h.name === "title")!
    const titleInput: any = {
      model: { providerID: "claude1" },
      messages: [{ role: "user", content: [{ type: "text", text: "Fix multi-profile session caching" }] }],
      result: undefined,
    }
    titleHook.fn(titleInput)
    expect(titleInput.result).toBe("Fix multi-profile session caching")

    // RPC registration & round-trips
    expect(registeredRpc?.def).toBe(ClaudeMultiuserRpc)
    const profilesOut = await registeredRpc!.handlers.listProfiles({}, {} as any)
    expect(profilesOut.profiles.map((p: any) => p.id)).toEqual(["claude1", "claude2"])

    const state1 = await registeredRpc!.handlers.getState(
      { sessionID: "s1", profileId: "claude2" },
      {} as any,
    )
    expect(state1).toMatchObject({
      sessionID: "s1",
      profileId: "claude2",
      profileName: "Claude 2",
      mode: "auto",
      autoCompactWindow: 400_000,
    })

    const updatedMode = await registeredRpc!.handlers.setMode(
      { sessionID: "s1", profileId: "claude2", mode: "plan" },
      {} as any,
    )
    expect(updatedMode.mode).toBe("plan")
    expect(updatedMode.chrome).toBe(false)

    const updatedChrome = await registeredRpc!.handlers.setChrome(
      { sessionID: "s1", profileId: "claude2", enabled: true },
      {} as any,
    )
    expect(updatedChrome).toMatchObject({ chrome: true, mode: "plan" })

    const resetOut = await registeredRpc!.handlers.resetSession(
      { sessionID: "s1", profileId: "claude2" },
      {} as any,
    )
    expect(resetOut.claudeSessionId).toBeNull()

    expect(existsSync(join(tempRoot, ".claude1"))).toBe(true)
    if (typeof cleanup === "function") await cleanup()
  })
})

describe("ClaudeBridgeManager tool and subagent visibility", () => {
  test("streams provider-executed tool parts and subagent progress through doStream", async () => {
    const bridge = new ClaudeBridgeManager({
      homeDir: tempRoot,
      cwd: tempRoot,
      spawnFn: ((_cmd: string, _args: string[], _opts: any) => {
        const proc = capturePrompt(makeFakeProc())
        const lines = [
          { type: "system", subtype: "init", session_id: "cs-tools" },
          {
            type: "stream_event",
            parent_tool_use_id: null,
            event: { type: "content_block_start", index: 0, content_block: { type: "tool_use", id: "toolu_a", name: "Agent", input: {} } },
          },
          {
            type: "stream_event",
            parent_tool_use_id: null,
            event: { type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: '{"subagent_type":"Explore","description":"Look"}' } },
          },
          { type: "stream_event", parent_tool_use_id: null, event: { type: "content_block_stop", index: 0 } },
          { type: "system", subtype: "task_started", tool_use_id: "toolu_a", subagent_type: "Explore", description: "Look" },
          {
            type: "assistant",
            parent_tool_use_id: "toolu_a",
            message: { content: [{ type: "tool_use", id: "toolu_g", name: "Grep", input: { pattern: "needle" } }] },
          },
          {
            type: "user",
            parent_tool_use_id: null,
            message: { content: [{ type: "tool_result", tool_use_id: "toolu_a", content: [{ type: "text", text: "found it" }] }] },
          },
          { type: "result", subtype: "success", is_error: false, result: "found it", session_id: "cs-tools", usage: {} },
        ]
        queueMicrotask(() => {
          for (const line of lines) proc.stdout.write(`${JSON.stringify(line)}\n`)
          proc.stdout.end()
          proc.stderr.end()
          proc.exitCode = 0
          proc.emit("close", 0)
        })
        return proc
      }) as any,
    })

    const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
    const { stream } = await lm.doStream({
      headers: { "x-opencode-session-id": "ses-tools" },
      prompt: [{ role: "user", content: [{ type: "text", text: "go" }] }],
    } as any)
    const parts = await readAllParts(stream)
    const types = parts.map((p) => p.type)

    expect(types).toContain("tool-input-start")
    const call = parts.find((p) => p.type === "tool-call")
    expect(call).toMatchObject({ toolCallId: "toolu_a", toolName: "Agent", providerExecuted: true })
    expect(parts.find((p) => p.type === "tool-result")).toMatchObject({ toolCallId: "toolu_a", result: "found it" })
    const progress = parts.filter((p) => p.type === "reasoning-delta").map((p) => p.delta).join("")
    expect(progress).toContain("▸ Subagent Explore started: Look")
    expect(progress).toContain("[Explore] Grep: needle")
    // No streamed text: the final result text is still emitted once as the reply.
    expect(parts.filter((p) => p.type === "text-delta").map((p) => p.delta)).toEqual(["found it"])
    expect(types.at(-1)).toBe("finish")
    bridge.disposeAll()
  })
})

describe("flattenClaudeToolPartsForForeignModel", () => {
  const ids = new Set(["claude1"])
  const meta = { claude1: { claudeMultiuser: true } }

  test("rewrites Claude provider-executed tool parts as text and leaves other parts alone", () => {
    const messages: any[] = [
      { role: "user", content: [{ type: "text", text: "go" }] },
      {
        role: "assistant",
        content: [
          { type: "text", text: "Checking.", providerMetadata: meta },
          { type: "tool-call", id: "c1", name: "Bash", input: { command: "ls" }, providerExecuted: true, providerMetadata: meta },
          { type: "tool-result", id: "c1", name: "Bash", result: { type: "text", value: "a.ts" }, providerExecuted: true },
          { type: "text", text: "Done.", providerMetadata: meta },
        ],
      },
      { role: "tool", content: [{ type: "tool-result", id: "c1", name: "Bash", result: { type: "json", value: { ok: 1 } }, providerExecuted: true }] },
      {
        role: "assistant",
        content: [
          { type: "tool-call", id: "ws", name: "web_search", input: {}, providerExecuted: true, providerMetadata: { anthropic: {} } },
        ],
      },
    ]
    flattenClaudeToolPartsForForeignModel(messages, ids)

    expect(messages[1].content.map((p: any) => p.type)).toEqual(["text", "text", "text"])
    expect(messages[1].content[1].text).toBe('[Claude Code ran Bash] {"command":"ls"}\n[Bash result] a.ts')
    expect(messages[2]).toEqual({ role: "assistant", content: [{ type: "text", text: '[Bash result] {"ok":1}' }] })
    // Another provider's own server tool is untouched.
    expect(messages[3].content[0].type).toBe("tool-call")
  })

  test("is a no-op without Claude tool parts", () => {
    const messages: any[] = [{ role: "assistant", content: [{ type: "text", text: "hi", providerMetadata: meta }] }]
    const before = JSON.stringify(messages)
    flattenClaudeToolPartsForForeignModel(messages, ids)
    expect(JSON.stringify(messages)).toBe(before)
  })
})
