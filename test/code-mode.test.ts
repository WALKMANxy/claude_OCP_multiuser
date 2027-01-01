import { capturePrompt } from "./fake-stdin.js"
import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test"
import * as fs from "node:fs"
import { EventEmitter } from "node:events"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { PassThrough } from "node:stream"
import { CLAUDE_COMPACTION_METADATA_KEY, ClaudeBridgeManager, buildClaudePrompt, codeModeNote, type ClaudeBridgeManagerOptions } from "../src/claude-bridge.js"
import { buildRelayToolSnapshot, endedToolMessage, extractSteerAfterResults, extractToolResultsFromPrompt, isRelayedTool, buildFollowUpPrompt, steerMessagesAfterResults, writeClaudeSettings } from "../src/code-mode.js"
import { QUIET_TEXT } from "../src/bridge-shared.js"
import { spawnResolvedClaude } from "../src/claude-binary.js"
import { ClaudeStreamTranslator } from "../src/stream-translator.js"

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

const line = (proc: any, obj: unknown) => proc.stdout.write(`${JSON.stringify(obj)}\n`)
const exit = (proc: any, code = 0) => {
  proc.stdout.end()
  proc.stderr.end()
  proc.exitCode = code
  proc.emit("close", code)
}
const text = (proc: any, t: string, index = 0) => {
  line(proc, { type: "stream_event", event: { type: "content_block_start", index, content_block: { type: "text", text: "" } } })
  line(proc, { type: "stream_event", event: { type: "content_block_delta", index, delta: { type: "text_delta", text: t } } })
  line(proc, { type: "stream_event", event: { type: "content_block_stop", index } })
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

const TOOLS = {
  subagent: { description: "Run an OpenCode subagent.", input: { type: "object", properties: { prompt: { type: "string" } } } },
  question: { description: "Ask the user.", input: { type: "object", properties: {} } },
  read: { description: "Read a file.", input: { type: "object", properties: {} } },
  bash: { description: "Run a command.", input: { type: "object", properties: {} } },
}

let root: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "claude-codemode-"))
  mkdirSync(join(root, ".claude1"))
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

function makeBridge(options?: Partial<ClaudeBridgeManagerOptions>) {
  const procs: any[] = []
  const spawns: string[][] = []
  const bridge = new ClaudeBridgeManager({
    ...options,
    homeDir: root,
    cwd: root,
    platform: "linux",
    execFileFn: (() => {}) as any,
    spawnFn: ((_cmd: string, args: string[]) => {
      const proc = capturePrompt(makeFakeProc(), args)
      procs.push(proc)
      spawns.push(args)
      return proc
    }) as any,
  })
  return { bridge, procs, spawns }
}

const user = (t: string) => ({ role: "user", content: [{ type: "text", text: t }] })
const taggedUser = (id: string, text: string) => ({ ...user(text), providerOptions: { claudeMultiuser: { messageId: id } } })
const tick = (ms = 10) => new Promise((r) => setTimeout(r, ms))

function captureNextInputs(proc: any): string[] {
  const writes: string[] = []
  proc.stdin.write = (data: string) => writes.push(JSON.parse(data).message.content)
  return writes
}

describe("Send now", () => {
  test("cuts the step only after a native result, then attaches to the same turn for several steers", async () => {
    const { bridge, procs } = makeBridge()
    try {
      const headers = { "x-opencode-session-id": "steer-native" }
      const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
      const first = await lm.doStream({ headers, prompt: [taggedUser("original", "go")] } as any)
      const proc = procs[0]
      const writes = captureNextInputs(proc)
      const firstParts = readAll(first.stream)
      line(proc, { type: "assistant", message: { content: [{ type: "tool_use", id: "toolu_native", name: "Bash", input: {} }] } })
      expect(bridge.steerSession("steer-native", "msg-1", "one")).toBe(true)
      expect(bridge.steerSession("steer-native", "msg-2", "two")).toBe(true)
      expect(bridge.steerSession("steer-native", "msg-2", "two")).toBe(true)
      expect(writes).toEqual(["one", "two"])
      line(proc, { type: "user", message: { content: [{ type: "tool_result", tool_use_id: "toolu_native", content: "native answer" }] } })
      const parts = await firstParts
      expect(parts.filter((p) => p.type === "tool-call" || p.type === "tool-result").map((p) => p.type)).toEqual(["tool-call", "tool-result"])
      // The step showed a tool call: a normal "stop" (its footer shows).
      expect(parts.at(-1)).toMatchObject({ type: "finish", finishReason: { unified: "stop", raw: "steer" } })
      // The Claude process can finish before OpenCode's request gets back.
      text(proc, "both received")
      line(proc, { type: "result", result: "both received" })
      exit(proc)
      const next = await lm.doStream({ headers, prompt: [taggedUser("original", "go"), taggedUser("msg-1", "one"), taggedUser("msg-2", "two")] } as any)
      expect((await readAll(next.stream)).find((p) => p.type === "text-delta")?.delta).toBe("both received")
      expect(procs).toHaveLength(1)
      expect(writes).toEqual(["one", "two"])
    } finally {
      bridge.disposeAll()
    }
  })

  test("a step attached after the hand-over that holds only the turn's end shows nothing, and OpenCode isn't left with an empty step", async () => {
    const { bridge, procs } = makeBridge()
    try {
      const headers = { "x-opencode-session-id": "steer-empty-end" }
      const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
      const first = await lm.doStream({ headers, prompt: [taggedUser("original", "go")] } as any)
      const proc = procs[0]
      const firstParts = readAll(first.stream)
      text(proc, "on it")
      await tick()
      expect(bridge.steerSession("steer-empty-end", "msg", "and this")).toBe(true)
      expect((await firstParts).at(-1)).toMatchObject({ type: "finish", finishReason: { unified: "stop", raw: "steer" } })
      // Claude ends its turn with nothing more to say before OpenCode attaches.
      line(proc, { type: "result", subtype: "success", result: "on it" })
      exit(proc)
      const next = await readAll((await lm.doStream({ headers, prompt: [taggedUser("original", "go"), taggedUser("msg", "and this")] } as any)).stream)
      expect(next.filter((p) => p.type === "text-delta").map((p) => p.delta)).toEqual([QUIET_TEXT])
      expect(next.at(-1)).toMatchObject({ type: "finish", finishReason: { unified: "stop", raw: "success" } })
    } finally {
      bridge.disposeAll()
    }
  })

  test("writes during the relay wait and returns the tool result without replaying the steer", async () => {
    const { bridge, procs } = makeBridge()
    try {
      const headers = { "x-opencode-session-id": "steer-relay" }
      const original = taggedUser("original", "go")
      bridge.updateToolSnapshot("claude1", "steer-relay", TOOLS)
      const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
      const first = await lm.doStream({ headers, prompt: [original] } as any)
      const writes = captureNextInputs(procs[0])
      const pending = (bridge as any).handleRelayCall("claude1|steer-relay", "subagent", {}, new AbortController().signal)
      const call = (await readAll(first.stream)).find((p) => p.type === "tool-call")
      expect(bridge.steerSession("steer-relay", "msg", "in flight")).toBe(true)
      const next = await lm.doStream({ headers, prompt: [
        original, { role: "tool", content: [{ type: "tool-result", toolCallId: call.toolCallId, output: { type: "text", value: "answer" } }] },
        taggedUser("msg", "in flight"),
      ] } as any)
      expect(await pending).toMatchObject({ isError: false, content: [{ text: "answer" }] })
      expect(writes).toEqual(["in flight"])
      exit(procs[0])
      await readAll(next.stream)
      expect(procs).toHaveLength(1)
    } finally {
      bridge.disposeAll()
    }
  })

  test("a /btw sent during the relay wait is answered beside the turn, and its delivery continues the turn", async () => {
    const { bridge, procs } = makeBridge()
    try {
      const headers = { "x-opencode-session-id": "btw-relay" }
      const original = taggedUser("original", "go")
      bridge.updateToolSnapshot("claude1", "btw-relay", TOOLS)
      const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
      const first = await lm.doStream({ headers, prompt: [original] } as any)
      const raw: string[] = []
      const write = procs[0].stdin.write.bind(procs[0].stdin)
      procs[0].stdin.write = (data: string, ...rest: any[]) => {
        raw.push(String(data))
        return write(data, ...rest)
      }
      const pending = (bridge as any).handleRelayCall("claude1|btw-relay", "subagent", {}, new AbortController().signal)
      const call = (await readAll(first.stream)).find((p) => p.type === "tool-call")
      // Between steps: OpenCode is running the relayed tool.
      expect(bridge.steerSession("btw-relay", "btw-1", "/btw how far along are you?")).toBe(true)
      const ask = raw.map((l) => JSON.parse(l)).find((m) => m.request?.subtype === "side_question")
      expect(ask.request.question).toBe("how far along are you?")
      line(procs[0], { type: "control_response", response: { subtype: "success", request_id: ask.request_id, response: { response: "Waiting on the subagent tool." } } })
      await tick()
      // OpenCode delivers the /btw at the step boundary, after the tool result.
      const next = await lm.doStream({ headers, prompt: [
        original, { role: "tool", content: [{ type: "tool-result", toolCallId: call.toolCallId, output: { type: "text", value: "answer" } }] },
        taggedUser("btw-1", "/btw how far along are you?"),
      ] } as any)
      expect(await pending).toMatchObject({ isError: false, content: [{ text: "answer" }] })
      text(procs[0], "All done.")
      line(procs[0], { type: "result", result: "All done." })
      exit(procs[0])
      const parts = await readAll(next.stream)
      const shown = parts.filter((p) => p.type === "text-delta").map((p) => p.delta).join("")
      expect(shown).toContain("Waiting on the subagent tool.")
      expect(shown).toContain("All done.")
      expect(raw.some((l) => l.includes('"type":"user"'))).toBe(false)
      expect(procs).toHaveLength(1)
    } finally {
      bridge.disposeAll()
    }
  })

  for (const end of ["interrupt", "timeout", "attaches"] as const) {
    test(`a steer handover ${end} without leaking or replaying the turn`, async () => {
      const { bridge, procs } = makeBridge({ steerAttachMs: 30 })
      try {
        const headers = { "x-opencode-session-id": "steer-handoff" }
        const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
        const first = await lm.doStream({ headers, prompt: [taggedUser("original", "go")] } as any)
        const writes = captureNextInputs(procs[0])
        text(procs[0], "on it")
        await tick()
        expect(bridge.steerSession("steer-handoff", "msg", "now")).toBe(true)
        expect((await readAll(first.stream)).at(-1)?.finishReason.raw).toBe("steer")
        if (end === "interrupt") bridge.interruptSession("steer-handoff")
        if (end === "timeout") await tick(50)
        if (end === "attaches") {
          const next = await lm.doStream({ headers, prompt: [taggedUser("msg", "now")] } as any)
          expect(procs[0].signalCode).toBeNull()
          await next.stream.cancel()
        }
        expect(procs[0].signalCode).toBe("SIGTERM")
        expect(writes).toEqual(["now"])
        expect(procs).toHaveLength(1)
        expect((bridge as any).relayTurns.size).toBe(0)
      } finally {
        bridge.disposeAll()
      }
    })
  }

  for (const change of ["queued", "cancelled"] as const) {
    test(`a steer ${change} after the hand-over ${change === "queued" ? "keeps the Claude turn for its later delivery" : "lets the run's end stop the turn"}`, async () => {
      const { bridge, procs } = makeBridge()
      try {
        const headers = { "x-opencode-session-id": `steer-${change}` }
        const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
        const first = await lm.doStream({ headers, prompt: [taggedUser("original", "go")] } as any)
        const writes = captureNextInputs(procs[0])
        text(procs[0], "on it")
        await tick()
        expect(bridge.steerSession(`steer-${change}`, "msg", "now")).toBe(true)
        expect((await readAll(first.stream)).at(-1)?.finishReason.raw).toBe("steer")
        // "queue" is not forwarded to the bridge (Claude already has the message); a cancel is.
        if (change === "cancelled") bridge.cancelSteerBoundary(`steer-${change}`, "msg")
        // OpenCode's run ends: the step had no tool call and the item is no longer a steer.
        bridge.endWaitingRelayTurns(`steer-${change}`)
        if (change === "cancelled") {
          expect(procs[0].signalCode).toBe("SIGTERM")
          return
        }
        expect(procs[0].signalCode).toBeNull()
        text(procs[0], "answered now")
        line(procs[0], { type: "result", result: "answered now" })
        exit(procs[0])
        // OpenCode delivers the queued item in a new run; it continues the same turn.
        const next = await lm.doStream({ headers, prompt: [taggedUser("original", "go"), taggedUser("msg", "now")] } as any)
        expect((await readAll(next.stream)).find((p) => p.type === "text-delta")?.delta).toBe("answered now")
        expect(writes).toEqual(["now"])
        expect(procs).toHaveLength(1)
      } finally {
        bridge.disposeAll()
      }
    })
  }

  test("a turn waiting on relayed results is still stopped at the run's end, even with a steer pending", async () => {
    const { bridge, procs } = makeBridge()
    try {
      const headers = { "x-opencode-session-id": "steer-relay-end" }
      bridge.updateToolSnapshot("claude1", "steer-relay-end", TOOLS)
      const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
      const first = await lm.doStream({ headers, prompt: [taggedUser("original", "go")] } as any)
      void (bridge as any).handleRelayCall("claude1|steer-relay-end", "subagent", {}, new AbortController().signal)
      expect((await readAll(first.stream)).at(-1)).toMatchObject({ finishReason: { unified: "tool-calls" } })
      // Detached for the relayed call (bounded only by the long tool timeout), then a steer.
      expect(bridge.steerSession("steer-relay-end", "msg", "meanwhile")).toBe(true)
      bridge.endWaitingRelayTurns("steer-relay-end")
      expect(procs[0].signalCode).toBe("SIGTERM")
      expect((bridge as any).relayTurns.size).toBe(0)
    } finally {
      bridge.disposeAll()
    }
  })

  test("steers arriving after Claude's result become one regular resumed follow-up", async () => {
    const { bridge, procs, spawns } = makeBridge()
    try {
      const headers = { "x-opencode-session-id": "steer-finished" }
      const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
      const first = await lm.doStream({ headers, prompt: [taggedUser("original", "go")] } as any)
      line(procs[0], { type: "result", session_id: "cs-follow-up", result: "finished" })
      const writes = captureNextInputs(procs[0])
      expect(bridge.steerSession("steer-finished", "msg", "follow-up")).toBe(false)
      expect(bridge.steerSession("steer-finished", "msg-two", "also this")).toBe(false)
      expect(writes).toEqual([])
      exit(procs[0])
      await readAll(first.stream)
      const next = await lm.doStream({ headers, prompt: [taggedUser("msg", "follow-up"), taggedUser("msg-two", "also this")] } as any)
      expect(spawns[1][spawns[1].indexOf("--resume") + 1]).toBe("cs-follow-up")
      expect(spawns[1][spawns[1].indexOf("-p") + 1]).toBe("follow-up\nalso this")
      exit(procs[1])
      await readAll(next.stream)
    } finally {
      bridge.disposeAll()
    }
  })

  test("a relayed call made during a long native tool reaches OpenCode at once, and its result reaches Claude", async () => {
    const { bridge, procs } = makeBridge()
    try {
      const headers = { "x-opencode-session-id": "native-parallel" }
      bridge.updateToolSnapshot("claude1", "native-parallel", TOOLS)
      const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
      const original = user("go")
      const first = await lm.doStream({ headers, prompt: [original] } as any)
      const proc = procs[0]
      const reader = first.stream.getReader()
      const parts: any[] = []
      const pump = (async () => {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          parts.push(value)
        }
      })()
      line(proc, { type: "assistant", message: { content: [{ type: "tool_use", id: "toolu_long", name: "Bash", input: {} }] } })
      const pending = (bridge as any).handleRelayCall("claude1|native-parallel", "subagent", { prompt: "x" }, new AbortController().signal)
      await tick(150)
      // The relayed call is in the stream while Claude's own command is still running.
      const call = parts.find((p) => p.type === "tool-call" && p.toolName === "subagent")
      expect(call).toBeDefined()
      expect(parts.some((p) => p.type === "finish")).toBe(false)
      line(proc, { type: "user", message: { content: [{ type: "tool_result", tool_use_id: "toolu_long", content: "native done" }] } })
      await pump
      expect(parts.filter((p) => p.type === "tool-result").map((p) => p.result)).toEqual(["native done"])
      expect(parts.at(-1)).toMatchObject({ type: "finish", finishReason: { unified: "tool-calls" } })
      const next = await lm.doStream({ headers, prompt: [
        original,
        { role: "assistant", content: [{ type: "tool-call", toolCallId: call.toolCallId, toolName: "subagent", input: {} }] },
        { role: "tool", content: [{ type: "tool-result", toolCallId: call.toolCallId, output: { type: "text", value: "subagent answer" } }] },
      ] } as any)
      expect(await pending).toMatchObject({ isError: false, content: [{ text: "subagent answer" }] })
      exit(proc)
      await readAll(next.stream)
    } finally {
      bridge.disposeAll()
    }
  })

  test("a native tool outlasting the relay wait gets a settled card in the same step; the relayed result still reaches Claude", async () => {
    const { bridge, procs } = makeBridge({ relayNativeWaitMs: 1 })
    try {
      const headers = { "x-opencode-session-id": "native-deadline" }
      bridge.updateToolSnapshot("claude1", "native-deadline", TOOLS)
      const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
      const original = user("go")
      const first = await lm.doStream({ headers, prompt: [original] } as any)
      const proc = procs[0]
      line(proc, { type: "assistant", message: { content: [{ type: "tool_use", id: "toolu_pending", name: "Bash", input: {} }] } })
      const pending = (bridge as any).handleRelayCall("claude1|native-deadline", "subagent", {}, new AbortController().signal)
      const parts = await readAll(first.stream)
      const call = parts.find((p) => p.type === "tool-call" && p.toolName === "subagent")
      expect(call).toBeDefined()
      // The native card is closed in the same step as its call; it is not split across steps.
      expect(parts.filter((p) => p.type === "tool-result")).toMatchObject([{ toolCallId: "toolu_pending", result: expect.stringContaining("Still running") }])
      expect(parts.at(-1)).toMatchObject({ type: "finish", finishReason: { unified: "tool-calls" } })
      const next = await lm.doStream({ headers, prompt: [
        original,
        { role: "assistant", content: [{ type: "tool-call", toolCallId: call.toolCallId, toolName: "subagent", input: {} }] },
        { role: "tool", content: [{ type: "tool-result", toolCallId: call.toolCallId, output: { type: "text", value: "subagent answer" } }] },
      ] } as any)
      expect(await pending).toMatchObject({ isError: false, content: [{ text: "subagent answer" }] })
      line(proc, { type: "user", message: { content: [{ type: "tool_result", tool_use_id: "toolu_pending", content: "real native result" }] } })
      exit(proc)
      await readAll(next.stream)
    } finally {
      bridge.disposeAll()
    }
  })

  test("a native tool outlasting the old steer wait still hands over right after its result, so the message shows in place", async () => {
    const { bridge, procs } = makeBridge({ steerWaitMs: 1 })
    try {
      const headers = { "x-opencode-session-id": "steer-native-timeout" }
      const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
      const first = await lm.doStream({ headers, prompt: [taggedUser("original", "go")] } as any)
      const proc = procs[0]
      const writes = captureNextInputs(proc)
      line(proc, { type: "assistant", message: { content: [{ type: "tool_use", id: "toolu_native", name: "Bash", input: {} }] } })
      expect(bridge.steerSession("steer-native-timeout", "msg", "in flight")).toBe(true)
      // Longer than the 45 s command in the live test outlasting the old 30 s wait.
      await tick(30)
      line(proc, { type: "user", message: { content: [{ type: "tool_result", tool_use_id: "toolu_native", content: "real native result" }] } })
      const parts = await readAll(first.stream)
      expect(parts.filter((p) => p.type === "tool-result")).toMatchObject([{ result: "real native result" }])
      expect(parts.at(-1)?.finishReason.raw).toBe("steer")
      // Claude answers the steered message after the hand-over: that goes to the next step.
      text(proc, "done, in flight too")
      line(proc, { type: "result", result: "done, in flight too" })
      exit(proc)
      const next = await lm.doStream({ headers, prompt: [taggedUser("original", "go"), taggedUser("msg", "in flight")] } as any)
      expect((await readAll(next.stream)).find((p) => p.type === "text-delta")?.delta).toBe("done, in flight too")
      expect(writes).toEqual(["in flight"])
      expect(procs).toHaveLength(1)
    } finally {
      bridge.disposeAll()
    }
  })
})

describe("Code Mode relay snapshot", () => {
  test("relays OpenCode-only tools, sorted, with enriched descriptions", () => {
    const snap = buildRelayToolSnapshot(TOOLS)
    expect(snap.descriptors.map((d) => d.name)).toEqual(["question", "subagent"])
    expect(snap.descriptors[1].description).toContain("real OpenCode subagent")
    expect(isRelayedTool("Read")).toBe(false)
    expect(buildRelayToolSnapshot({ ...TOOLS }).signature).toBe(snap.signature)
  })

  test("the prefix tells Claude which relayed tools to use", () => {
    const prompt = buildClaudePrompt([user("hi")] as any, { relayedTools: ["question", "subagent"] })
    expect(prompt).toContain("mcp__oc__subagent")
    expect(prompt).toContain("mcp__oc__question")
    expect(buildClaudePrompt([user("hi")] as any, {})).not.toContain("mcp__oc__")
  })

  test("tool results are matched by call ID", () => {
    const results = extractToolResultsFromPrompt(
      [
        { role: "assistant", content: [{ type: "tool-call", toolCallId: "a", toolName: "subagent", input: {} }] },
        { role: "tool", content: [{ type: "tool-result", toolCallId: "a", toolName: "subagent", output: { type: "text", value: "done" } }] },
      ] as any,
      new Set(["a", "b"]),
    )
    expect(results.get("a")).toEqual({ text: "done", isError: false })
    expect(results.has("b")).toBe(false)
  })

  test("recovered transcript tool errors stay errors and retain the original text", () => {
    const results = extractToolResultsFromPrompt([{
      role: "assistant", content: [
        { type: "tool-result", id: "failed", result: { type: "error", value: "Tool failed" } },
        { type: "tool-result", id: "incomplete", result: { type: "pending" } },
        { type: "tool-result", id: "files", result: { type: "content", value: [{ type: "file", uri: "file:///result" }] } },
      ],
    }], new Set(["failed", "incomplete", "files"]))
    expect(results.get("failed")).toEqual({ text: "Tool failed", isError: true })
    expect(results.has("incomplete")).toBe(false)
    expect(results.get("files")).toEqual({ text: "[Attachment URL: file:///result]", isError: false })
  })
})

describe("translator", () => {
  test("relayed MCP tool_use blocks are not shown as Claude tool cards", () => {
    const parts: any[] = []
    const t = new ClaudeStreamTranslator((p) => parts.push(p), { claude1: {} }, { suppressTool: (n) => n.startsWith("mcp__oc__") })
    t.handle({ type: "stream_event", event: { type: "content_block_start", index: 0, content_block: { type: "tool_use", id: "toolu_1", name: "mcp__oc__subagent" } } })
    t.handle({ type: "stream_event", event: { type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: "{}" } } })
    t.handle({ type: "stream_event", event: { type: "content_block_stop", index: 0 } })
    t.handle({ type: "assistant", message: { content: [{ type: "tool_use", id: "toolu_1", name: "mcp__oc__subagent", input: {} }] } })
    t.handle({ type: "user", message: { content: [{ type: "tool_result", tool_use_id: "toolu_1", content: "x" }] } })
    expect(parts.filter((p) => String(p.type).startsWith("tool"))).toEqual([])
    expect(t.hasOpenToolCalls).toBe(false)
  })
})

describe("reset during relay startup", () => {
  test("a turn that chose its --resume before a reset doesn't run", async () => {
    const { bridge, spawns } = makeBridge()
    ;(bridge as any).setStoredClaudeSessionId((bridge as any).profiles.get("claude1"), "rr", "old-session")
    bridge.updateToolSnapshot("claude1", "rr", TOOLS)
    const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
    const pending = lm.doStream({ headers: { "x-opencode-session-id": "rr" }, prompt: [user("go")] } as any)
    bridge.resetSession("rr", "claude1")
    const parts = await readAll((await pending).stream)
    expect(spawns).toHaveLength(0)
    expect(JSON.stringify(parts)).toContain("was reset")
    bridge.disposeAll()
  })

  test("also when another plugin instance resets the thread meanwhile", async () => {
    const { bridge, spawns } = makeBridge()
    const other = new ClaudeBridgeManager({ homeDir: root, cwd: root })
    ;(bridge as any).setStoredClaudeSessionId((bridge as any).profiles.get("claude1"), "rr2", "old-session")
    bridge.updateToolSnapshot("claude1", "rr2", TOOLS)
    const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
    const pending = lm.doStream({ headers: { "x-opencode-session-id": "rr2" }, prompt: [user("go")] } as any)
    other.resetSession("rr2", "claude1")
    const parts = await readAll((await pending).stream)
    expect(spawns).toHaveLength(0)
    expect(JSON.stringify(parts)).toContain("was reset")
    bridge.disposeAll()
    other.disposeAll()
  })
})

describe("profile removal", () => {
  test("revokes the profile's relay tokens, ends its relayed turns and removes its config files", async () => {
    const { bridge, procs, spawns } = makeBridge()
    bridge.updateToolSnapshot("claude1", "p1", TOOLS)
    const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
    const reading = readAll((await lm.doStream({ headers: { "x-opencode-session-id": "p1" }, prompt: [user("go")] } as any)).stream)
    await tick()
    const configPath = spawns[0][spawns[0].indexOf("--mcp-config") + 1]
    expect(existsSync(configPath)).toBe(true)
    expect((bridge as any).relay.tokens.has("claude1|p1")).toBe(true)
    bridge.replaceProfiles([])
    expect((bridge as any).relay.tokens.has("claude1|p1")).toBe(false)
    expect((bridge as any).toolSnapshots.has("claude1|p1")).toBe(false)
    expect(existsSync(configPath)).toBe(false)
    procs[0].stdout.end()
    procs[0].stderr.end()
    procs[0].emit("close", 0)
    await reading
    bridge.disposeAll()
  })
})

test("an ended tool call is read in every shape a tool can answer with", () => {
  const read = (event: any) => extractToolResultsFromPrompt([endedToolMessage({ id: "c1", ...event })], new Set(["c1"])).get("c1")
  expect(read({ status: "completed", result: { content: "plain" } })).toEqual({ text: "plain", isError: false })
  expect(read({ status: "completed", result: { output: { a: 1 } } })).toEqual({ text: '{"a":1}', isError: false })
  expect(read({ status: "completed", result: {} })).toEqual({ text: "", isError: false })
  expect(read({ status: "error", error: { message: "boom" } })).toEqual({ text: "boom", isError: true })
})

describe("Code Mode turns", () => {
  for (const source of ["compaction", "ended", "context", "timeout"] as const) {
    test(`a checkpoint continuation handles missing tool results via ${source}`, async () => {
      let contextReads = 0
      let history: any[] = []
      const { bridge, procs } = makeBridge({
        historyReadMs: 20,
        readSessionContext: async () => {
          contextReads++
          if (source === "timeout") return new Promise(() => {})
          return history
        },
      })
      try {
        const headers = { "x-opencode-session-id": "compacted-relay" }
        bridge.updateToolSnapshot("claude1", "compacted-relay", TOOLS)
        const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
        const first = await lm.doStream({ headers, prompt: [user("go")] } as any)
        const pending = (bridge as any).handleRelayCall("claude1|compacted-relay", "subagent", {}, new AbortController().signal)
        const call = (await readAll(first.stream)).find((p) => p.type === "tool-call")
        if (source === "compaction") {
          bridge.captureToolResults("compacted-relay", [{
            role: "assistant", content: [{ type: "tool-result", id: call.toolCallId, name: "subagent", result: { type: "text", value: "captured" } }],
          }])
        } else if (source === "ended") {
          // A summary OpenCode had ready before the call ended: no compaction hook has the result.
          bridge.captureToolResults("compacted-relay", [endedToolMessage({ id: call.toolCallId, status: "completed", result: { content: [{ type: "text", text: "ended" }] } })])
        } else if (source === "context") {
          history = [{ content: [{ type: "tool", id: call.toolCallId, state: { status: "completed", content: [{ type: "text", text: "stored" }] } }] }]
        }
        const next = await lm.doStream({
          headers,
          prompt: [user("<conversation-checkpoint>\nThe following is a summary and serialized record of earlier conversation.\n<summary>digest</summary>\n</conversation-checkpoint>")],
        } as any)
        expect(procs).toHaveLength(1)
        if (source === "timeout") {
          expect(await pending).toMatchObject({ isError: true, content: [{ text: expect.stringContaining("may already have run") }] })
        } else {
          expect(await pending).toEqual({ isError: false, content: [{ type: "text", text: { compaction: "captured", ended: "ended", context: "stored" }[source] }] })
        }
        expect(contextReads).toBe(source === "compaction" || source === "ended" ? 0 : 1)
        exit(procs[0])
        await readAll(next.stream)
      } finally {
        bridge.disposeAll()
      }
    })
  }

  for (const failure of ["settings", "relay"] as const) {
    test(`without the SendMessage check (${failure} unavailable) it is off, and outside messages are still refused`, async () => {
      const { bridge, spawns } = makeBridge()
      // A folder where the settings file goes makes the write fail.
      if (failure === "settings") mkdirSync(join(root, ".claude1", "opencode-mcp", "s1.settings.json"), { recursive: true })
      else (bridge as any).relay.start = async () => { throw new Error("no port") }
      try {
        const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
        const step = await lm.doStream({ headers: { "x-opencode-session-id": "s1" }, prompt: [user("go")] } as any)
        void readAll(step.stream).catch(() => {})
        await tick()
        const args = spawns[0]
        // A file, not JSON: a .cmd launcher refuses arguments with quotes.
        expect(args.filter((arg) => arg.includes('"'))).toEqual([])
        expect(JSON.parse(readFileSync(args[args.indexOf("--settings") + 1], "utf8"))).toEqual({ crossSessionInbound: "refuse" })
        expect(args[args.indexOf("--disallowedTools") + 1].split(",")).toContain("SendMessage")
      } finally {
        bridge.disposeAll()
      }
    })
  }

  test("a chat with the session tools can start through a .cmd launcher, its arguments unchanged", async () => {
    const { bridge, spawns } = makeBridge()
    bridge.updateToolSnapshot("claude1", "s1", { ...TOOLS, session_spawn: { description: "Start a session.", input: { type: "object", properties: {} } } })
    try {
      const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
      const step = await lm.doStream({ headers: { "x-opencode-session-id": "s1" }, prompt: [user("go")] } as any)
      void readAll(step.stream).catch(() => {})
      await tick()
      // Without the prompt, which really goes over stdin: the fake process puts it after -p.
      const args = spawns[0].filter((_, i, all) => all[i - 1] !== "-p")
      expect(args).toContain("--append-system-prompt")
      expect(args.filter((arg) => /[\r\n\0"%!]/.test(arg))).toEqual([])
      if (process.platform !== "win32") return
      // Through a real .cmd file, as cmd.exe really splits them.
      const script = join(root, "args.cjs")
      const launcher = join(root, "claude.cmd")
      writeFileSync(script, "process.stdout.write(JSON.stringify(process.argv.slice(2)))")
      writeFileSync(launcher, `@echo off\r\n"${process.execPath}" "${script}" %*\r\n`)
      const proc = spawnResolvedClaude(
        { command: process.env.ComSpec ?? "cmd.exe", prefixArgs: ["/d", "/s", "/c", launcher], kind: "cmd-shell", resolvedPath: launcher },
        args,
        { stdio: ["ignore", "pipe", "pipe"] },
      )
      let out = ""
      proc.stdout!.on("data", (chunk) => (out += chunk))
      await new Promise((resolve) => proc.once("close", resolve))
      expect(JSON.parse(out)).toEqual(args)
    } finally {
      bridge.disposeAll()
    }
  })

  test("without any settings file Claude Code isn't started, and the error says why", async () => {
    const { bridge, spawns } = makeBridge()
    for (const name of ["s1.settings.json", "inbound-refused.json"]) mkdirSync(join(root, ".claude1", "opencode-mcp", name), { recursive: true })
    try {
      const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
      const run = async () => {
        const parts = await readAll((await lm.doStream({ headers: { "x-opencode-session-id": "s1" }, prompt: [user("go")] } as any)).stream)
        throw parts.find((part) => part.type === "error")?.error ?? new Error("no error")
      }
      await expect(run()).rejects.toThrow("inbound-refused.json couldn't be written")
      expect(spawns).toHaveLength(0)
    } finally {
      bridge.disposeAll()
    }
  })

  test("a settings write that fails leaves the running process's file as it was", () => {
    const configDir = join(root, ".claude1")
    const path = writeClaudeSettings("s1", configDir, { url: "http://a", authorization: "one" })
    const before = readFileSync(path, "utf8")
    const rename = spyOn(fs, "renameSync").mockImplementation(() => { throw new Error("disk") })
    try {
      // The same settings need no write at all.
      expect(writeClaudeSettings("s1", configDir, { url: "http://a", authorization: "one" })).toBe(path)
      expect(() => writeClaudeSettings("s1", configDir, { url: "http://a", authorization: "two" })).toThrow("disk")
    } finally {
      rename.mockRestore()
    }
    expect(readFileSync(path, "utf8")).toBe(before)
  })

  test("a relayed call ends the step as an OpenCode tool call; the next step returns the result to the same turn", async () => {
    const { bridge, procs, spawns } = makeBridge()
    bridge.updateToolSnapshot("claude1", "s1", TOOLS)
    const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")

    const step1 = await lm.doStream({ headers: { "x-opencode-session-id": "s1" }, prompt: [user("go")] } as any)
    const reading1 = readAll(step1.stream)
    await tick()
    const proc = procs[0]
    // The spawn carries the relay config.
    const args = spawns[0]
    const configPath = args[args.indexOf("--mcp-config") + 1]
    const config = JSON.parse(readFileSync(configPath, "utf8"))
    expect(config.mcpServers.oc.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/mcp\/claude1%7Cs1$/)
    expect(config.mcpServers.oc.timeout).toBe(6 * 60 * 60 * 1000)
    expect(configPath.startsWith(join(root, ".claude1"))).toBe(true)
    expect(config.mcpServers.oc.headers.Authorization).toMatch(/^Bearer /)
    expect(args).toContain("--allowedTools")
    expect(args[args.indexOf("--disallowedTools") + 1]).toBe("CronCreate,CronDelete,CronList,ScheduleWakeup,ListAgents,AskUserQuestion")
    // Outside Claude Code sessions can't message the chat; SendMessage is checked by the relay.
    const settings = JSON.parse(readFileSync(args[args.indexOf("--settings") + 1], "utf8"))
    expect(settings.crossSessionInbound).toBe("refuse")
    const hook = settings.hooks.PreToolUse[0]
    expect(hook.matcher).toBe("SendMessage")
    expect(hook.hooks[0].url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/hook\/claude1%7Cs1$/)
    expect(hook.hooks[0].headers.Authorization).toBe(config.mcpServers.oc.headers.Authorization)

    line(proc, { type: "system", subtype: "init", session_id: "cs-1" })
    text(proc, "Delegating.")
    // Claude Code calls the relayed tool (through the MCP relay).
    const relayed = (bridge as any).handleRelayCall("claude1|s1", "subagent", { prompt: "look" }, new AbortController().signal)
    const parts1 = await reading1
    const call = parts1.find((p) => p.type === "tool-call")
    expect(call).toMatchObject({ toolName: "subagent", input: JSON.stringify({ prompt: "look" }) })
    expect(call.providerExecuted).toBeUndefined()
    expect(parts1.at(-1)).toMatchObject({ type: "finish", finishReason: { unified: "tool-calls" } })
    expect(proc.signalCode).toBeNull()

    // OpenCode ran the tool and calls the model again with its result.
    const step2 = await lm.doStream({
      headers: { "x-opencode-session-id": "s1" },
      prompt: [
        user("go"),
        { role: "assistant", content: [{ type: "tool-call", toolCallId: call.toolCallId, toolName: "subagent", input: {} }] },
        { role: "tool", content: [{ type: "tool-result", toolCallId: call.toolCallId, toolName: "subagent", output: { type: "text", value: "child found it" } }] },
      ],
    } as any)
    const reading2 = readAll(step2.stream)
    expect(await relayed).toEqual({ content: [{ type: "text", text: "child found it" }], isError: false })
    text(proc, "Done: it was found.", 1)
    line(proc, { type: "result", subtype: "success", is_error: false, result: "Done" })
    exit(proc)
    const parts2 = await reading2
    expect(spawns).toHaveLength(1)
    expect(parts2[0]).toEqual({ type: "stream-start", warnings: [] })
    expect(parts2.filter((p) => p.type === "text-delta").map((p) => p.delta).join("")).toBe("Done: it was found.")
    expect(parts2.at(-1)).toMatchObject({ type: "finish", finishReason: { unified: "stop" } })
    expect((bridge as any).relayTurns.size).toBe(0)
    bridge.disposeAll()
  })

  test("a new message while a relayed call waits cancels it and starts a new turn", async () => {
    const { bridge, procs, spawns } = makeBridge()
    bridge.updateToolSnapshot("claude1", "s2", TOOLS)
    const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
    const reading1 = readAll((await lm.doStream({ headers: { "x-opencode-session-id": "s2" }, prompt: [user("go")] } as any)).stream)
    await tick()
    const relayed = (bridge as any).handleRelayCall("claude1|s2", "subagent", {}, new AbortController().signal)
    await reading1

    const reading2 = readAll((await lm.doStream({ headers: { "x-opencode-session-id": "s2" }, prompt: [user("never mind")] } as any)).stream)
    const result = await relayed
    expect(result.isError).toBe(true)
    expect(procs[0].signalCode).toBe("SIGTERM")
    expect(spawns).toHaveLength(2)
    line(procs[1], { type: "result", subtype: "success", is_error: false, result: "ok" })
    exit(procs[1])
    await reading2
    bridge.disposeAll()
  })

  test("Code Mode off, and throwaway runs, get no relay", async () => {
    const { bridge, procs, spawns } = makeBridge()
    bridge.updateToolSnapshot("claude1", "s3", TOOLS)
    bridge.setCodeMode("s3", "claude1", false)
    expect(bridge.getState("s3", "claude1")).toMatchObject({ codeModeEnabled: false, relayedToolCount: 0 })
    expect(bridge.isCodeModeEnabled("claude1", "s3")).toBe(false)
    const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
    const r1 = readAll((await lm.doStream({ headers: { "x-opencode-session-id": "s3" }, prompt: [user("go")] } as any)).stream)
    await tick()
    exit(procs[0])
    await r1
    expect(spawns[0]).not.toContain("--mcp-config")

    bridge.updateToolSnapshot("claude1", "s4", TOOLS)
    expect(bridge.getState("s4", "claude1")).toMatchObject({ codeModeEnabled: true, relayedToolCount: 2 })
    const r2 = readAll(
      (await lm.doStream({ headers: { "x-opencode-session-id": "s4", "x-opencode-request-kind": "title" }, prompt: [user("go")] } as any)).stream,
    )
    await tick()
    exit(procs[1])
    await r2
    expect(spawns[1]).not.toContain("--mcp-config")
    bridge.disposeAll()
  })

  test("the Code Mode setting persists per session", () => {
    const first = makeBridge()
    first.bridge.setCodeMode("s5", "claude1", false)
    first.bridge.disposeAll()
    const second = makeBridge()
    expect(second.bridge.getState("s5", "claude1").codeModeEnabled).toBe(false)
    second.bridge.setCodeMode("s5", "claude1", true)
    expect(makeBridge().bridge.getState("s5", "claude1").codeModeEnabled).toBe(true)
  })
})

describe("Code Mode review fixes", () => {
  const callFor = (bridge: any, sid: string, name = "subagent") => bridge.handleRelayCall(`claude1|${sid}`, name, {}, new AbortController().signal)
  const resultPrompt = (callId: string, extra: any[] = []) => [
    user("go"),
    { role: "assistant", content: [{ type: "tool-call", toolCallId: callId, toolName: "subagent", input: {} }] },
    { role: "tool", content: [{ type: "tool-result", toolCallId: callId, toolName: "subagent", output: { type: "text", value: "res" } }] },
    ...extra,
  ]

  test("internal OpenCode session tools are never relayed", () => {
    expect(isRelayedTool("opencode_session_move")).toBe(false)
    expect(isRelayedTool("session_move")).toBe(false)
    expect(isRelayedTool("subagent")).toBe(true)
  })

  test("a message the user sent while the tool ran reaches Claude with the result", async () => {
    expect(extractSteerAfterResults(resultPrompt("a", [user("also check tests")]) as any, new Set(["a"]))).toBe("also check tests")
    expect(extractSteerAfterResults(resultPrompt("a") as any, new Set(["a"]))).toBeUndefined()

    const { bridge, procs, spawns } = makeBridge()
    bridge.updateToolSnapshot("claude1", "s6", TOOLS)
    const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
    const r1 = readAll((await lm.doStream({ headers: { "x-opencode-session-id": "s6" }, prompt: [user("go")] } as any)).stream)
    await tick()
    const writes = captureNextInputs(procs[0])
    const relayed = callFor(bridge, "s6")
    const call = (await r1).find((p) => p.type === "tool-call")
    const r2 = readAll(
      (await lm.doStream({ headers: { "x-opencode-session-id": "s6" }, prompt: resultPrompt(call.toolCallId, [user("also check tests")]).map((m: any) => (m.role === "assistant" ? { ...m, providerOptions: { claude1: { claudeMultiuser: true } } } : m)) } as any)).stream,
    )
    // The result goes back unchanged (Claude distrusts instructions inside tool results)...
    expect(await relayed).toEqual({ content: [{ type: "text", text: "res" }], isError: false })
    // ...and the user's message goes to the running Claude as a message of its own, at once.
    expect(writes).toEqual(["also check tests"])
    line(procs[0], { type: "system", subtype: "init", session_id: "cs-s6" })
    text(procs[0], "Here is the result.")
    text(procs[0], "Tests checked.")
    line(procs[0], { type: "result", subtype: "success", is_error: false, result: "y" })
    exit(procs[0])
    const parts = await r2
    expect(parts.filter((p) => p.type === "text-delta").map((p) => p.delta).join("")).toBe("Here is the result.Tests checked.")
    expect(spawns).toHaveLength(1)
    expect(parts.filter((p) => p.type === "finish")).toHaveLength(1)
    expect(parts.filter((p) => p.type === "stream-start")).toHaveLength(1)
    bridge.disposeAll()
  })

  test("subagent results that come with a relayed tool while Claude compacts reach it after", async () => {
    const { bridge, procs, spawns } = makeBridge({ compactWaitMs: 5_000 })
    const sid = "s-compacting"
    try {
      bridge.updateToolSnapshot("claude1", sid, TOOLS)
      const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
      const headers = { "x-opencode-session-id": sid }
      const zero = await lm.doStream({ headers, prompt: [taggedUser("u0", "go")] } as any)
      line(procs[0], { type: "system", subtype: "init", session_id: "cs-c" })
      line(procs[0], { type: "result", subtype: "success", is_error: false, result: "x" })
      exit(procs[0])
      await readAll(zero.stream)
      const checkpoint: any = { ...taggedUser("cp1", "<conversation-checkpoint>\nThe following is a summary and serialized record of earlier conversation.\n<summary>digest</summary>\n</conversation-checkpoint>"), id: "cp1", metadata: { [CLAUDE_COMPACTION_METADATA_KEY]: { profileId: "claude1", claudeSessionId: "cs-c" } } }
      const base = [checkpoint, taggedUser("u1", "next")]
      bridge.annotateOwnedCheckpoint("claude1", sid, base)
      const r1 = readAll((await lm.doStream({ headers, prompt: base } as any)).stream)
      await tick()
      expect(spawns[1][spawns[1].indexOf("-p") + 1]).toBe("/compact")
      const writes: string[] = []
      procs[1].stdin.write = (data: string) => writes.push(JSON.parse(data).message.content)
      // A background subagent calls an OpenCode tool while Claude Code still compacts.
      const relayed = callFor(bridge, sid)
      const call = (await r1).find((p) => p.type === "tool-call")
      const [assistant, toolResult] = resultPrompt(call.toolCallId).slice(-2)
      const r2 = readAll((await lm.doStream({ headers, prompt: [...base, { ...(assistant as any), providerOptions: { claude1: { claudeMultiuser: true } } }, toolResult, taggedUser("r1", "<result 1>"), taggedUser("r2", "<result 2>")] } as any)).stream)
      await relayed
      line(procs[1], { type: "system", subtype: "compact_boundary", compact_metadata: { trigger: "manual", post_tokens: 900 } })
      line(procs[1], { type: "result", usage: { input_tokens: 0 } })
      // The held results follow the message that came with the compaction.
      expect(writes).toEqual(["next", "<result 1>\n\n<result 2>"])
      text(procs[1], "Done.")
      line(procs[1], { type: "result", subtype: "success", is_error: false, result: "y" })
      exit(procs[1])
      await r2
      expect(spawns).toHaveLength(2)
    } finally {
      bridge.disposeAll()
    }
  })

  test("at OpenCode's step limit, relayed calls fail at once", async () => {
    const { bridge, procs } = makeBridge()
    bridge.updateToolSnapshot("claude1", "s7", TOOLS)
    const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
    const r1 = readAll(
      (await lm.doStream({ headers: { "x-opencode-session-id": "s7" }, prompt: [user("go")], toolChoice: { type: "none" } } as any)).stream,
    )
    await tick()
    const result = await callFor(bridge, "s7")
    expect(result.isError).toBe(true)
    expect(result.content[0].text).toContain("step limit")
    exit(procs[0])
    const parts = await r1
    expect(parts.some((p) => p.type === "tool-call")).toBe(false)
    bridge.disposeAll()
  })

  test("a turn still waiting when OpenCode's run ends is stopped", async () => {
    const { bridge, procs } = makeBridge()
    bridge.updateToolSnapshot("claude1", "s8", TOOLS)
    const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
    const r1 = readAll((await lm.doStream({ headers: { "x-opencode-session-id": "s8" }, prompt: [user("go")] } as any)).stream)
    await tick()
    const relayed = callFor(bridge, "s8")
    await r1
    bridge.endWaitingRelayTurns("s8")
    expect((await relayed).isError).toBe(true)
    expect(procs[0].signalCode).toBe("SIGTERM")
    expect((bridge as any).relayTurns.size).toBe(0)
    bridge.disposeAll()
  })

  test("Claude's still-running calls are closed in the step when it must split", () => {
    const parts: any[] = []
    const t = new ClaudeStreamTranslator((p) => parts.push(p), { claude1: {} })
    t.handle({ type: "assistant", message: { content: [{ type: "tool_use", id: "toolu_b", name: "Bash", input: { command: "sleep 999" } }] } })
    expect(t.hasOpenToolCalls).toBe(true)
    t.settleOpenToolCalls("still running")
    expect(t.hasOpenToolCalls).toBe(false)
    expect(parts.find((p) => p.type === "tool-result")).toMatchObject({ toolCallId: "toolu_b", result: "still running" })
    // The real result later is not emitted again in another step.
    t.handle({ type: "user", message: { content: [{ type: "tool_result", tool_use_id: "toolu_b", content: "done" }] } })
    expect(parts.filter((p) => p.type === "tool-result")).toHaveLength(1)
  })

  test("a reload while the relay starts spawns nothing", async () => {
    const { bridge, spawns } = makeBridge()
    bridge.updateToolSnapshot("claude1", "s9", TOOLS)
    const relay = (bridge as any).relay
    const start = relay.start.bind(relay)
    relay.start = async () => {
      bridge.disposeAll()
      await start()
    }
    const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
    const parts = await readAll((await lm.doStream({ headers: { "x-opencode-session-id": "s9" }, prompt: [user("go")] } as any)).stream)
    expect(spawns).toHaveLength(0)
    expect(parts.at(-1)).toMatchObject({ type: "finish", finishReason: { raw: "plugin_disposed" } })
    await relay.stop()
  })
})

describe("Code Mode second review fixes", () => {
  const call = (bridge: any, sid: string, signal = new AbortController().signal, args: unknown = {}) =>
    bridge.handleRelayCall(`claude1|${sid}`, "subagent", args, signal)
  const withResult = (callId: string, extra: any[] = []) => [
    user("go"),
    {
      role: "assistant",
      content: [{ type: "tool-call", toolCallId: callId, toolName: "subagent", input: {}, providerOptions: { claude1: { claudeMultiuser: true } } }],
    },
    { role: "tool", content: [{ type: "tool-result", toolCallId: callId, toolName: "subagent", output: { type: "text", value: "res" } }] },
    ...extra,
  ]

  test("if Claude already finished, a message sent meanwhile starts a new resumed turn", async () => {
    const { bridge, procs, spawns } = makeBridge()
    bridge.updateToolSnapshot("claude1", "t1", TOOLS)
    const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
    const r1 = readAll((await lm.doStream({ headers: { "x-opencode-session-id": "t1" }, prompt: [user("go")] } as any)).stream)
    await tick()
    line(procs[0], { type: "system", subtype: "init", session_id: "cs-t1" })
    const relayed = call(bridge, "t1")
    const toolCall = (await r1).find((p) => p.type === "tool-call")
    exit(procs[0])
    expect((await relayed).isError).toBe(true)
    const r2 = readAll((await lm.doStream({ headers: { "x-opencode-session-id": "t1" }, prompt: withResult(toolCall.toolCallId, [user("and the tests?")]) } as any)).stream)
    await tick()
    expect(spawns).toHaveLength(2)
    expect(spawns[1]).toContain("--resume")
    const resumedPrompt = spawns[1][spawns[1].indexOf("-p") + 1]
    expect(resumedPrompt).toContain("[Result of the OpenCode tool `subagent` you called before your previous turn ended]:\nres")
    expect(resumedPrompt.endsWith("and the tests?")).toBe(true)
    exit(procs[1])
    await r2
    bridge.disposeAll()
  })

  test("a thread deleted while the relay starts spawns nothing", async () => {
    const { bridge, spawns } = makeBridge()
    bridge.updateToolSnapshot("claude1", "t2", TOOLS)
    const relay = (bridge as any).relay
    const start = relay.start.bind(relay)
    relay.start = async () => {
      bridge.deleteSession("t2")
      await start()
    }
    const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
    const parts = await readAll((await lm.doStream({ headers: { "x-opencode-session-id": "t2" }, prompt: [user("go")] } as any)).stream)
    expect(spawns).toHaveLength(0)
    expect(parts.at(-1)).toMatchObject({ type: "finish", finishReason: { raw: "session_closed" } })
    bridge.disposeAll()
  })

  test("a retry of a cancelled call reuses the running OpenCode call", async () => {
    const { bridge, procs } = makeBridge()
    bridge.updateToolSnapshot("claude1", "t3", TOOLS)
    const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
    const r1 = readAll((await lm.doStream({ headers: { "x-opencode-session-id": "t3" }, prompt: [user("go")] } as any)).stream)
    await tick()
    const ac = new AbortController()
    const first = call(bridge, "t3", ac.signal, { prompt: "x", opts: { a: 1, b: 2 } })
    const emitted = (await r1).find((p) => p.type === "tool-call")
    ac.abort()
    expect((await first).isError).toBe(true)
    // Same arguments, different key order.
    const retry = call(bridge, "t3", new AbortController().signal, { opts: { b: 2, a: 1 }, prompt: "x" })
    const r2 = readAll((await lm.doStream({ headers: { "x-opencode-session-id": "t3" }, prompt: withResult(emitted.toolCallId) } as any)).stream)
    expect(await retry).toEqual({ content: [{ type: "text", text: "res" }], isError: false })
    exit(procs[0])
    const parts2 = await r2
    expect(parts2.some((p) => p.type === "tool-call")).toBe(false)
    bridge.disposeAll()
  })

  test("each profile has its own relayed tool set for a thread", () => {
    const { bridge } = makeBridge()
    mkdirSync(join(root, ".claude2"))
    const two = new ClaudeBridgeManager({ homeDir: root, cwd: root, platform: "linux", execFileFn: (() => {}) as any })
    two.updateToolSnapshot("claude1", "t4", TOOLS)
    two.updateToolSnapshot("claude2", "t4", { subagent: TOOLS.subagent })
    expect(two.getState("t4", "claude1").relayedToolCount).toBe(2)
    expect(two.getState("t4", "claude2").relayedToolCount).toBe(1)
    bridge.disposeAll()
    two.disposeAll()
  })
})

describe("follow-up turn fixes", () => {
  const marked = (callId: string, extra: any[]) => [
    user("go"),
    { role: "assistant", content: [{ type: "tool-call", toolCallId: callId, toolName: "subagent", input: {} }], providerOptions: { claude1: { claudeMultiuser: true } } },
    { role: "tool", content: [{ type: "tool-result", toolCallId: callId, toolName: "subagent", output: { type: "text", value: "res" } }] },
    ...extra,
  ]

  test("every message sent while the tools ran goes into the follow-up, files included", () => {
    const file = { type: "file", data: "aGk=", mediaType: "text/plain", filename: "a.txt" }
    const round1 = steerMessagesAfterResults(marked("a", [user("first")]) as any, new Set(["a"]))
    const withFile = { role: "user", content: [{ type: "text", text: "second" }, file] }
    const latest = [...marked("a", [user("first")]), { role: "assistant", content: [{ type: "tool-call", toolCallId: "b", toolName: "subagent", input: {} }] }, { role: "tool", content: [{ type: "tool-result", toolCallId: "b", toolName: "subagent", output: { type: "text", value: "r2" } }] }, withFile]
    const round2 = steerMessagesAfterResults(latest as any, new Set(["b"]))
    const combined = buildFollowUpPrompt(latest as any, [...round1, ...round2])
    expect(combined.filter((m: any) => m.role === "user")).toHaveLength(2)
    const last = combined.at(-1) as any
    expect(last.content.filter((p: any) => p.type === "text").map((p: any) => p.text)).toEqual(["first", "second"])
    expect(last.content).toContainEqual(file)
  })

  // Slash commands: what still waits for the end of the run (anything else is written at once).
  async function relayWithSteer(endOriginal: (proc: any) => void) {
    const { bridge, procs, spawns } = makeBridge()
    bridge.updateToolSnapshot("claude1", "f1", TOOLS)
    const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
    const r1 = readAll((await lm.doStream({ headers: { "x-opencode-session-id": "f1" }, prompt: [user("go")] } as any)).stream)
    await tick()
    line(procs[0], { type: "system", subtype: "init", session_id: "cs-f1" })
    const relayed = (bridge as any).handleRelayCall("claude1|f1", "subagent", {}, new AbortController().signal)
    const call = (await r1).find((p) => p.type === "tool-call")
    const r2 = readAll((await lm.doStream({ headers: { "x-opencode-session-id": "f1" }, prompt: marked(call.toolCallId, [user("/context one"), user("/compact two")]) } as any)).stream)
    await relayed
    endOriginal(procs[0])
    await tick(30)
    return { bridge, procs, spawns, r2 }
  }

  test("two slash commands each run on their own, in one reply whose usage includes every turn's output", async () => {
    const { bridge, procs, spawns, r2 } = await relayWithSteer((proc) => {
      line(proc, { type: "stream_event", event: { type: "message_start", message: { usage: { input_tokens: 1, output_tokens: 0 } } } })
      line(proc, { type: "stream_event", event: { type: "message_delta", usage: { output_tokens: 7 } } })
      line(proc, { type: "result", subtype: "success", is_error: false, result: "x" })
      exit(proc)
    })
    expect(spawns[1][spawns[1].indexOf("-p") + 1]).toBe("/context one")
    line(procs[1], { type: "stream_event", event: { type: "message_start", message: { usage: { input_tokens: 1, output_tokens: 0 } } } })
    line(procs[1], { type: "stream_event", event: { type: "message_delta", usage: { output_tokens: 3 } } })
    line(procs[1], { type: "result", subtype: "success", is_error: false, result: "y" })
    exit(procs[1])
    await tick(30)
    expect(spawns[2][spawns[2].indexOf("-p") + 1]).toBe("/compact two")
    line(procs[2], { type: "stream_event", event: { type: "message_start", message: { usage: { input_tokens: 90, output_tokens: 0 } } } })
    line(procs[2], { type: "stream_event", event: { type: "message_delta", usage: { output_tokens: 4 } } })
    line(procs[2], { type: "result", subtype: "success", is_error: false, result: "z" })
    exit(procs[2])
    const parts = await r2
    const finishes = parts.filter((p) => p.type === "finish")
    expect(finishes).toHaveLength(1)
    expect(finishes[0].usage.outputTokens.total).toBe(14)
    // The earlier output is in the last call's context already: counted once.
    expect(finishes[0].usage.inputTokens.total + 14).toBe(94)
    const starts = parts.filter((p) => p.type === "text-start").map((p) => p.id)
    expect(new Set(starts).size).toBe(starts.length)
    bridge.disposeAll()
  })

  test("a process killed by a signal does not launch the follow-up", async () => {
    const { bridge, spawns, r2 } = await relayWithSteer((proc) => {
      proc.stdout.end()
      proc.stderr.end()
      proc.signalCode = "SIGTERM"
      proc.emit("close", null, "SIGTERM")
    })
    await r2
    expect(spawns).toHaveLength(1)
    bridge.disposeAll()
  })
  test("no follow-up when the process is killed after its result", async () => {
    const { bridge, spawns, r2 } = await relayWithSteer((proc) => {
      line(proc, { type: "result", subtype: "success", is_error: false, result: "x" })
      proc.stdout.end()
      proc.stderr.end()
      proc.signalCode = "SIGTERM"
      proc.emit("close", null, "SIGTERM")
    })
    await r2
    expect(spawns).toHaveLength(1)
    bridge.disposeAll()
  })
  test("after Claude exited, a file-only message still starts the resumed turn, without one Claude had in an earlier round", async () => {
    const file = { type: "file", data: "aGk=", mediaType: "text/plain", filename: "notes.txt" }
    const { bridge, procs, spawns } = makeBridge()
    bridge.updateToolSnapshot("claude1", "f2", TOOLS)
    const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
    // Round 1: a relayed call; the user sends a text message while it runs.
    const r1 = readAll((await lm.doStream({ headers: { "x-opencode-session-id": "f2" }, prompt: [user("go")] } as any)).stream)
    await tick()
    const writes = captureNextInputs(procs[0])
    line(procs[0], { type: "system", subtype: "init", session_id: "cs-f2" })
    const c1 = (bridge as any).handleRelayCall("claude1|f2", "subagent", { n: 1 }, new AbortController().signal)
    const call1 = (await r1).find((p) => p.type === "tool-call")
    const p2 = marked(call1.toolCallId, [user("round one note")])
    const r2 = readAll((await lm.doStream({ headers: { "x-opencode-session-id": "f2" }, prompt: p2 } as any)).stream)
    await c1
    // Round 2: another relayed call, then Claude exits while OpenCode runs it.
    const c2 = (bridge as any).handleRelayCall("claude1|f2", "subagent", { n: 2 }, new AbortController().signal)
    const call2 = (await r2).find((p) => p.type === "tool-call")
    line(procs[0], { type: "stream_event", event: { type: "message_start", message: { usage: { input_tokens: 1, output_tokens: 0 } } } })
    line(procs[0], { type: "stream_event", event: { type: "message_delta", usage: { output_tokens: 7 } } })
    exit(procs[0])
    await c2
    const p3 = [
      ...p2,
      { role: "assistant", content: [{ type: "tool-call", toolCallId: call2.toolCallId, toolName: "subagent", input: {} }], providerOptions: { claude1: { claudeMultiuser: true } } },
      { role: "tool", content: [{ type: "tool-result", toolCallId: call2.toolCallId, toolName: "subagent", output: { type: "text", value: "r2" } }] },
      { role: "user", content: [file] },
    ]
    const r3 = readAll((await lm.doStream({ headers: { "x-opencode-session-id": "f2" }, prompt: p3 } as any)).stream)
    await tick(20)
    expect(spawns).toHaveLength(2)
    const prompt = spawns[1][spawns[1].indexOf("-p") + 1]
    expect(spawns[1]).toContain("--resume")
    expect(prompt).toContain("[Result of the OpenCode tool `subagent`")
    expect(writes).toEqual(["round one note"])
    expect(prompt).not.toContain("round one note")
    expect(prompt).toContain("notes.txt")
    line(procs[1], { type: "stream_event", event: { type: "message_start", message: { usage: { input_tokens: 1, output_tokens: 0 } } } })
    line(procs[1], { type: "stream_event", event: { type: "message_delta", usage: { output_tokens: 3 } } })
    exit(procs[1])
    const finishes = (await r3).filter((p) => p.type === "finish")
    expect(finishes).toHaveLength(1)
    expect(finishes[0].usage.outputTokens.total).toBe(10)
    bridge.disposeAll()
  })
  test("a turn that failed while the tools ran shows its error and starts no follow-up", async () => {
    const { bridge, procs, spawns } = makeBridge()
    bridge.updateToolSnapshot("claude1", "f3", TOOLS)
    const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
    const r1 = readAll((await lm.doStream({ headers: { "x-opencode-session-id": "f3" }, prompt: [user("go")] } as any)).stream)
    await tick()
    const c1 = (bridge as any).handleRelayCall("claude1|f3", "subagent", { n: 1 }, new AbortController().signal)
    const call1 = (await r1).find((p) => p.type === "tool-call")
    const p2 = marked(call1.toolCallId, [user("round one note")])
    const r2 = readAll((await lm.doStream({ headers: { "x-opencode-session-id": "f3" }, prompt: p2 } as any)).stream)
    await c1
    const c2 = (bridge as any).handleRelayCall("claude1|f3", "subagent", { n: 2 }, new AbortController().signal)
    const call2 = (await r2).find((p) => p.type === "tool-call")
    line(procs[0], { type: "result", subtype: "error_during_execution", is_error: true, result: "boom" })
    await c2
    const p3 = [
      ...p2,
      { role: "assistant", content: [{ type: "tool-call", toolCallId: call2.toolCallId, toolName: "subagent", input: {} }], providerOptions: { claude1: { claudeMultiuser: true } } },
      { role: "tool", content: [{ type: "tool-result", toolCallId: call2.toolCallId, toolName: "subagent", output: { type: "text", value: "r2" } }] },
    ]
    const parts = await readAll((await lm.doStream({ headers: { "x-opencode-session-id": "f3" }, prompt: p3 } as any)).stream)
    await tick(20)
    expect(spawns).toHaveLength(1)
    expect(parts.find((p) => p.type === "error")?.error.message).toBe("boom")
    bridge.disposeAll()
  })
})

describe("a tool result for a turn that has ended", () => {
  /** A turn whose relayed call went to OpenCode; returns the call and OpenCode's continuation. */
  async function relayedTurn(sid: string) {
    const made = makeBridge()
    made.bridge.updateToolSnapshot("claude1", sid, TOOLS)
    const lm = made.bridge.createLanguageModel("claude1", "claude-opus-5-5")
    const headers = { "x-opencode-session-id": sid }
    const first = await lm.doStream({ headers, prompt: [taggedUser("original", "go")] } as any)
    const reading = readAll(first.stream)
    await tick()
    line(made.procs[0], { type: "system", subtype: "init", session_id: `cs-${sid}` })
    void (made.bridge as any).handleRelayCall(`claude1|${sid}`, "subagent", {}, new AbortController().signal)
    const parts = await reading
    const call = parts.find((p) => p.type === "tool-call")
    expect(parts.at(-1)).toMatchObject({ finishReason: { unified: "tool-calls" } })
    // OpenCode echoes the call back with the plugin's metadata as providerOptions.
    const continuation = (after: any[] = []) => [
      taggedUser("original", "go"),
      { role: "assistant", content: [{ type: "tool-call", toolCallId: call.toolCallId, toolName: "subagent", input: {}, providerOptions: call.providerMetadata }] },
      { role: "tool", content: [{ type: "tool-result", toolCallId: call.toolCallId, toolName: "subagent", output: { type: "text", value: "found" } }] },
      ...after,
    ]
    return { ...made, lm, headers, continuation }
  }

  test("after the turn ended, the result ends locally and Claude doesn't get the old message again", async () => {
    const { bridge, procs, spawns, lm, headers, continuation } = await relayedTurn("late-ended")
    try {
      bridge.endWaitingRelayTurns("late-ended")
      expect((bridge as any).relayTurns.size).toBe(0)
      const late = await lm.doStream({ headers, prompt: continuation() } as any)
      const parts = await readAll(late.stream)
      expect(spawns).toHaveLength(1)
      expect(parts.at(-1)).toMatchObject({ finishReason: { raw: "dead_turn_continuation" } })
      expect(parts.filter((p) => p.type === "text-delta").map((p) => p.delta).join("")).toContain("Send a message to continue")
      expect(procs).toHaveLength(1)
    } finally {
      bridge.disposeAll()
    }
  })

  test("a message sent after the result still goes to Claude", async () => {
    const { bridge, spawns, procs, lm, headers, continuation } = await relayedTurn("late-then-message")
    try {
      bridge.endWaitingRelayTurns("late-then-message")
      const next = await lm.doStream({ headers, prompt: continuation([taggedUser("again", "try again")]) } as any)
      const reading = readAll(next.stream)
      await tick()
      expect(spawns).toHaveLength(2)
      expect(spawns[1][spawns[1].indexOf("-p") + 1]).toBe("try again")
      exit(procs[1])
      expect((await reading).at(-1)?.finishReason?.raw).not.toBe("dead_turn_continuation")
    } finally {
      bridge.disposeAll()
    }
  })
})

describe("scheduling goes through OpenCode, not Claude Code's own timers", () => {
  test("Claude Code's cron and wake-up tools are disallowed, with or without OpenCode's tools", async () => {
    for (const withTools of [false, true]) {
      const { bridge, procs, spawns } = makeBridge()
      try {
        if (withTools) bridge.updateToolSnapshot("claude1", "s-timer", TOOLS)
        const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
        const step = await lm.doStream({ headers: { "x-opencode-session-id": "s-timer" }, prompt: [user("remind me at 7")] } as any)
        const reading = readAll(step.stream)
        await tick()
        const args = spawns[0]
        const disallowed = args[args.indexOf("--disallowedTools") + 1].split(",")
        expect(disallowed).toEqual(expect.arrayContaining(["CronCreate", "CronDelete", "CronList", "ScheduleWakeup"]))
        exit(procs[0])
        await reading
      } finally {
        bridge.disposeAll()
      }
    }
  })

  test("with Code Mode, Claude is told to use OpenCode's automations for anything later", () => {
    expect(codeModeNote(["execute"])).toContain("search({ query: \"automation\" })")
    expect(codeModeNote(["execute"])).toContain("CronCreate and ScheduleWakeup are unavailable")
    expect(codeModeNote(["subagent"])).not.toContain("automation")
  })
})
