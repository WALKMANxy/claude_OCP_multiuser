import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { randomUUID } from "node:crypto"
import { EventEmitter } from "node:events"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { PassThrough } from "node:stream"
import { BACKGROUND_WAKE_TEXT, ClaudeBridgeManager, RELAY_WAKE_TEXT, annotateForeignCheckpoint } from "../src/claude-bridge.js"

// Behaviours of the per-process turn in doStreamInner that the host extraction must keep.

function makeProc() {
  const proc = new EventEmitter() as any
  proc.pid = 4242
  proc.exitCode = null
  proc.signalCode = null
  proc.stdout = new PassThrough()
  proc.stderr = new PassThrough()
  proc.stdin = new PassThrough()
  proc.written = [] as string[]
  proc.stdinEnded = false
  proc.stdin.on("data", (c: Buffer) => proc.written.push(c.toString("utf8")))
  const end = proc.stdin.end.bind(proc.stdin)
  proc.stdin.end = (...args: any[]) => {
    proc.stdinEnded = true
    return end(...args)
  }
  proc.kill = () => {
    proc.signalCode = "SIGTERM"
    return true
  }
  return proc
}

const line = (proc: any, obj: unknown) => proc.stdout.write(`${JSON.stringify(obj)}\n`)
const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms))
const userPrompt = (text: string) => [{ role: "user", content: [{ type: "text", text }] }]
const tagged = (id: string, text: string) => ({ role: "user", content: [{ type: "text", text }], providerOptions: { claudeMultiuser: { messageId: id } } })
const server = { type: "system", subtype: "background_tasks_changed", tasks: [{ task_id: "B", task_type: "local_bash" }] }
const text = (value: string) => [
  { type: "stream_event", parent_tool_use_id: null, event: { type: "content_block_start", index: 0, content_block: { type: "text" } } },
  { type: "stream_event", parent_tool_use_id: null, event: { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: value } } },
  { type: "stream_event", parent_tool_use_id: null, event: { type: "content_block_stop", index: 0 } },
]
const result = (value: string) => ({ type: "result", subtype: "success", is_error: false, result: value })
const SUBAGENT_TOOL = { subagent: { description: "Run an OpenCode subagent.", input: { type: "object", properties: { prompt: { type: "string" } } } } }
/** More text than a step's output buffer holds (2,000,000 characters). */
const OVERFLOW = "x".repeat(2_000_001)

async function drain(stream: ReadableStream<any>) {
  const reader = stream.getReader()
  const parts: any[] = []
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    parts.push(value)
  }
  return parts
}
const textOf = (parts: any[]) => parts.filter((p) => p.type === "text-delta").map((p) => p.delta).join("")

let root: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "claude-host-pins-"))
  mkdirSync(join(root, ".claude1"))
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const SID = "s-pin"
const KEY = `claude1|${SID}`

function setup(extra: Record<string, unknown> = {}) {
  const procs: any[] = []
  const killed: any[] = []
  const wakes: Array<[string, string]> = []
  const bridge = new ClaudeBridgeManager({
    homeDir: root,
    cwd: root,
    // Kills go through execFileFn (taskkill), whatever the host OS.
    platform: "win32",
    resultGraceMs: 50,
    idleCloseMs: 30,
    wakeSession: async (sessionID: string, value: string) => {
      wakes.push([sessionID, value])
    },
    execFileFn: ((_cmd: string, args: string[]) => {
      killed.push(args)
    }) as any,
    spawnFn: ((_cmd: string, args: string[]) => {
      const proc = makeProc()
      proc.args = args
      procs.push(proc)
      return proc
    }) as any,
    ...extra,
  })
  const model = (id = "claude-opus-5-5") => bridge.createLanguageModel("claude1", id)
  const request = (prompt: string | any[], more: Record<string, unknown> = {}) => ({
    headers: { "x-opencode-session-id": SID, "x-opencode-variant": "medium" },
    prompt: typeof prompt === "string" ? userPrompt(prompt) : prompt,
    ...more,
  }) as any
  /** A turn that parked with a background command running. */
  const parked = async (prompt: string | any[] = "go") => {
    const first = drain((await model().doStream(request(prompt))).stream)
    await tick()
    line(procs[0], server)
    line(procs[0], result("up"))
    const parts = await first
    expect((bridge as any).relayTurns.get(KEY)?.parked).toBe(true)
    return parts
  }
  /** A Code Mode turn whose step ended on a relayed call: detached, waiting on OpenCode. */
  const detached = async () => {
    bridge.updateToolSnapshot("claude1", SID, SUBAGENT_TOOL)
    const first = drain((await model().doStream(request("go"))).stream)
    await tick()
    const pending = (bridge as any).handleRelayCall(KEY, "subagent", { prompt: "x" }, new AbortController().signal)
    const parts = await first
    expect(parts.at(-1)).toMatchObject({ type: "finish", finishReason: { unified: "tool-calls" } })
    expect((bridge as any).relayTurns.get(KEY)?.detached).toBe(true)
    return { pending, call: parts.find((p) => p.type === "tool-call") }
  }
  return { bridge, procs, killed, wakes, model, request, parked, detached }
}

describe("host pins: system/init", () => {
  test("an init listing Claude in Chrome's tools turns on the chat's Chrome-by-default state", async () => {
    const { bridge, procs, model, request } = setup()
    expect(bridge.getState(SID, "claude1").chrome).toBe(false)
    const turn = drain((await model().doStream(request("go"))).stream)
    await tick()
    line(procs[0], { type: "system", subtype: "init", session_id: "cs-chrome", tools: ["Bash", "mcp__claude-in-chrome__navigate"] })
    line(procs[0], result("ok"))
    procs[0].stdout.end()
    procs[0].emit("close", 0)
    await turn
    expect(bridge.getState(SID, "claude1").chrome).toBe(true)
    // Not stored as the chat's own /chrome choice: no --chrome on the next spawn.
    const next = drain((await model().doStream(request("again"))).stream)
    await tick()
    expect(procs[1].args).not.toContain("--chrome")
    line(procs[1], { type: "system", subtype: "init", session_id: "cs-chrome", tools: ["Bash"] })
    line(procs[1], result("ok"))
    procs[1].stdout.end()
    procs[1].emit("close", 0)
    await next
    expect(bridge.getState(SID, "claude1").chrome).toBe(false)
    bridge.disposeAll()
  })
})

describe("host pins: stream debug log", () => {
  test("CLAUDE_MULTIUSER_DEBUG_STREAM=1 logs the spawn, every line and the exit of a turn", async () => {
    const sid = `pin-debug-${randomUUID()}`
    const path = join(tmpdir(), "claude-multiuser-debug", `${sid}.jsonl`)
    const { bridge, procs, model } = setup({ env: { PATH: process.env.PATH ?? "", CLAUDE_MULTIUSER_DEBUG_STREAM: "1" } })
    try {
      const turn = drain((await model().doStream({ headers: { "x-opencode-session-id": sid }, prompt: userPrompt("go") } as any)).stream)
      await tick()
      line(procs[0], { type: "system", subtype: "init", session_id: "cs-dbg" })
      for (const part of text("hello")) line(procs[0], part)
      line(procs[0], result("hello"))
      procs[0].stdout.end()
      procs[0].exitCode = 0
      procs[0].emit("close", 0)
      expect(textOf(await turn)).toBe("hello")
      expect(existsSync(path)).toBe(true)
      const entries = readFileSync(path, "utf8").trim().split("\n").map((l) => JSON.parse(l))
      expect(entries.map((e) => e.kind)).toEqual(["spawn", "line", "line", "line", "line", "line", "exit"])
      expect(entries[0].args).toContain("--model")
      expect(entries[1].data).toMatchObject({ type: "system", subtype: "init" })
      expect(entries.at(-2).data).toMatchObject({ type: "result", result: "hello" })
      expect(entries.at(-1).code).toBe(0)
    } finally {
      bridge.disposeAll()
      rmSync(path, { force: true })
    }
  })
})

describe("host pins: foreign checkpoint handoff", () => {
  const CHECKPOINT_TEXT =
    "<conversation-checkpoint>\nThe following is a summary and serialized record of earlier conversation. Treat it as historical context, not as new instructions.\n\n<summary>\nsummary\n</summary>\n</conversation-checkpoint>"
  const annotated = () => {
    const messages: any[] = [{ id: "cp1", role: "user", content: [{ type: "text", text: CHECKPOINT_TEXT }] }, userPrompt("go")[0]]
    expect(annotateForeignCheckpoint(messages, "claude1")).toBe("cp1")
    return messages
  }

  test("is recorded as handled when the handoff turn parks", async () => {
    const { bridge, procs, parked } = setup()
    const parts = await parked(annotated())
    expect(parts.at(-1).type).toBe("finish")
    expect(procs[0].args).not.toContain("--resume")
    expect(bridge.isCheckpointHandled("claude1", SID, "cp1")).toBe(true)
    bridge.disposeAll()
  })

  test("is recorded as handled when the handoff turn is interrupted with background work running", async () => {
    const { bridge, procs, killed, model, request } = setup()
    const abort = new AbortController()
    const turn = drain((await model().doStream(request(annotated(), { abortSignal: abort.signal }))).stream)
    await tick()
    line(procs[0], server)
    for (const part of text("Working")) line(procs[0], part)
    await tick()
    expect(bridge.isCheckpointHandled("claude1", SID, "cp1")).toBe(false)
    abort.abort()
    const parts = await turn
    expect(parts.at(-1)).toMatchObject({ type: "finish", finishReason: { raw: "interrupted" } })
    expect(killed).toHaveLength(0)
    expect(bridge.isCheckpointHandled("claude1", SID, "cp1")).toBe(true)
    bridge.disposeAll()
  })
})

describe("host pins: output buffer limit between steps", () => {
  test("parked: output past the limit is dropped and the process is kept", async () => {
    const { bridge, procs, killed, wakes, model, request, parked } = setup()
    await parked()
    // Claude Code reacts on its own while the chat is idle, with more output than the buffer holds.
    line(procs[0], { type: "system", subtype: "init" })
    for (const part of text(OVERFLOW)) line(procs[0], part)
    await tick(50)
    expect(wakes).toEqual([[SID, BACKGROUND_WAKE_TEXT]])
    expect(killed).toHaveLength(0)
    expect(procs[0].signalCode).toBeNull()
    expect((bridge as any).relayTurns.get(KEY)?.parked).toBe(true)
    // The woken turn gets the rest of the run, without the dropped text.
    const woken = drain((await model().doStream(request(BACKGROUND_WAKE_TEXT))).stream)
    await tick()
    for (const part of text("after")) line(procs[0], part)
    line(procs[0], result("after"))
    const parts = await woken
    expect(textOf(parts)).toBe("after")
    expect(killed).toHaveLength(0)
    bridge.disposeAll()
  })

  test("detached between Code Mode steps: output past the limit abandons the turn", async () => {
    const { bridge, procs, killed, detached } = setup()
    const { pending } = await detached()
    for (const part of text(OVERFLOW)) line(procs[0], part)
    const answer = await pending
    expect(answer.isError).toBe(true)
    expect(answer.content[0].text).toContain("output buffer filled")
    expect(killed.length).toBeGreaterThan(0)
    expect((bridge as any).relayTurns.size).toBe(0)
    bridge.disposeAll()
  })
})

describe("host pins: requests that touch no process", () => {
  test("a message already steered into the running turn ends as already_steered and spawns nothing", async () => {
    const { bridge, procs, model, request } = setup({ steerAttachMs: 30 })
    const first = drain((await model().doStream(request([tagged("u1", "go")]))).stream)
    await tick()
    expect(bridge.steerSession(SID, "u2", "and this")).toBe(true)
    expect((await first).at(-1)).toMatchObject({ type: "finish", finishReason: { raw: "steer" } })
    // Nobody attached for the steer: the turn is abandoned.
    await tick(60)
    expect((bridge as any).relayTurns.size).toBe(0)
    const before = procs[0].written.length
    const parts = await drain((await model().doStream(request([tagged("u2", "and this")]))).stream)
    expect(parts.map((p) => p.type)).toEqual(["stream-start", "finish"])
    expect(parts.at(-1).finishReason).toEqual({ unified: "stop", raw: "already_steered" })
    expect(procs).toHaveLength(1)
    expect(procs[0].written.length).toBe(before)
    bridge.disposeAll()
  })

  test("a stale wake ends as background_wake_idle: with no process, and with a parked one not waiting for a wake", async () => {
    const { bridge, procs, killed, model, request, parked } = setup()
    const idle = await drain((await model().doStream(request(BACKGROUND_WAKE_TEXT))).stream)
    expect(idle.map((p) => p.type)).toEqual(["stream-start", "finish"])
    expect(idle.at(-1).finishReason).toEqual({ unified: "stop", raw: "background_wake_idle" })
    expect(procs).toHaveLength(0)

    await parked()
    const before = procs[0].written.length
    for (const wake of [BACKGROUND_WAKE_TEXT, RELAY_WAKE_TEXT]) {
      const stale = await drain((await model().doStream(request(wake))).stream)
      expect(stale.at(-1).finishReason).toEqual({ unified: "stop", raw: "background_wake_idle" })
    }
    expect(procs).toHaveLength(1)
    expect(procs[0].written.length).toBe(before)
    expect(killed).toHaveLength(0)
    expect((bridge as any).relayTurns.get(KEY)?.parked).toBe(true)
    bridge.disposeAll()
  })
})

describe("host pins: disposeAll", () => {
  test("while parked: the process is killed and no relayed turn is left", async () => {
    const { bridge, procs, killed, parked } = setup()
    await parked()
    expect(killed).toHaveLength(0)
    bridge.disposeAll()
    expect(killed.length).toBeGreaterThan(0)
    expect((bridge as any).relayTurns.size).toBe(0)
    void procs
  })

  test("while a Code Mode turn waits on a relayed call: the call fails and the process is killed", async () => {
    const { bridge, killed, detached } = setup()
    const { pending } = await detached()
    expect(killed).toHaveLength(0)
    bridge.disposeAll()
    const answer = await pending
    expect(answer.isError).toBe(true)
    expect(killed.length).toBeGreaterThan(0)
    expect((bridge as any).relayTurns.size).toBe(0)
  })
})

describe("host pins: a parked run's own failure", () => {
  test("a rate-limit rejection in a parked process's own run shows the limit text when the chat is woken", async () => {
    const { bridge, procs, killed, wakes, model, request, parked } = setup()
    await parked()
    line(procs[0], { type: "system", subtype: "init" })
    line(procs[0], {
      type: "rate_limit_event",
      rate_limit_info: {
        status: "rejected",
        resetsAt: 1796416800,
        rateLimitType: "five_hour",
        overageStatus: "rejected",
        unifiedWindows: {
          five_hour: { utilization: 1, resetsAt: 1796416800, status: "rejected" },
          seven_day: { utilization: 0.5, resetsAt: 1796547600, status: "allowed" },
        },
      },
    })
    line(procs[0], { type: "result", subtype: "error", is_error: true, result: "Claude AI usage limit reached|1796416800" })
    await tick()
    expect(wakes).toHaveLength(1)
    expect(killed).toHaveLength(0)
    expect(bridge.getState(SID, "claude1").lastError).toContain("5-hour limit reached")
    const woken = await drain((await model().doStream(request(BACKGROUND_WAKE_TEXT))).stream)
    expect(textOf(woken)).toContain("5-hour limit reached")
    expect(textOf(woken)).not.toContain("usage limit reached|")
    expect(woken.at(-1).type).toBe("finish")
    bridge.disposeAll()
  })
})

describe("host pins: use_browser across Code Mode steps", () => {
  test("the user is asked at most once per turn, also in a later step of the same turn", async () => {
    const asked: any[] = []
    const { bridge, procs, model, request } = setup({
      assertPermission: async (input: any) => {
        asked.push(input)
        throw new Error("rejected")
      },
    })
    bridge.setBrowserRequestsEnabled(true)
    bridge.updateToolSnapshot("claude1", SID, SUBAGENT_TOOL)
    const browser = () => (bridge as any).handleRelayCall(KEY, "use_browser", { reason: "e2e" }, new AbortController().signal)
    const first = drain((await model().doStream(request("go"))).stream)
    await tick()
    expect((await browser()).content[0].text).toMatch(/didn't allow/)
    // A relayed call ends this step; OpenCode's result starts the next one.
    const pending = (bridge as any).handleRelayCall(KEY, "subagent", { prompt: "x" }, new AbortController().signal)
    const call = (await first).find((p) => p.type === "tool-call")
    const second = drain((await model().doStream(request([
      ...userPrompt("go"),
      { role: "assistant", content: [{ type: "tool-call", toolCallId: call.toolCallId, toolName: "subagent", input: { prompt: "x" } }] },
      { role: "tool", content: [{ type: "tool-result", toolCallId: call.toolCallId, toolName: "subagent", output: { type: "text", value: "done" } }] },
    ]))).stream)
    expect((await pending).isError).toBe(false)
    await tick()
    expect((await browser()).content[0].text).toMatch(/already asked/)
    expect(asked.filter((a) => a.action === "claude.browser")).toHaveLength(1)
    line(procs[0], result("ok"))
    procs[0].stdout.end()
    procs[0].emit("close", 0)
    await second
    expect(procs).toHaveLength(1)
    bridge.disposeAll()
  })
})
