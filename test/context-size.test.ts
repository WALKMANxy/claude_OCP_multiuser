import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { EventEmitter } from "node:events"
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { PassThrough } from "node:stream"
import { BACKGROUND_WAKE_TEXT, buildTurnUsage, checkpointIdentity, restoreMessageTags, withClaudeSummary, withMessageTagMarker } from "../src/bridge-shared.js"
import { CLAUDE_COMPACTION_METADATA_KEY, COMPACTION_NOTE, ClaudeBridgeManager, annotateForeignCheckpoint, buildClaudeSpawnEnv, buildCompactionSummary, buildHandoffHistory, claudeSummaryText } from "../src/claude-bridge.js"
import { endedToolMessage } from "../src/code-mode.js"

// The context size OpenCode is told, and compactions: OpenCode's, Claude Code's own, and who follows whom.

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
  root = mkdtempSync(join(tmpdir(), "claude-context-size-"))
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


const sent = (proc: any) => proc.written.join("").split("\n").filter(Boolean).map((l: string) => JSON.parse(l)).filter((m: any) => m.type === "user").map((m: any) => m.message.content)
/** One API call of Claude's with this much context, its output counted apart. */
const call = (proc: any, context: number, output = 0) => {
  line(proc, { type: "stream_event", parent_tool_use_id: null, event: { type: "message_start", message: { usage: { input_tokens: 2, cache_read_input_tokens: context - 2, cache_creation_input_tokens: 0, output_tokens: 0 } } } })
  line(proc, { type: "stream_event", parent_tool_use_id: null, event: { type: "message_delta", usage: { output_tokens: output } } })
}
/** What OpenCode compares with its trigger. */
const sizeOf = (parts: any[]) => {
  const { inputTokens, outputTokens } = parts.findLast((p) => p.type === "finish").usage
  return (inputTokens.total ?? 0) + (outputTokens.total ?? 0)
}
const init = { type: "system", subtype: "init", session_id: "cs-size" }
const ownBoundary = { type: "system", subtype: "compact_boundary", compact_metadata: { trigger: "auto", post_tokens: 20_000 } }
const checkpoint = (bridge: ClaudeBridgeManager, id: string, rest: any[] = []) => {
  const prompt: any[] = [
    ...userPrompt(`<conversation-checkpoint>\nThe following is a summary and serialized record of earlier conversation.\n<summary>digest ${id}</summary>\n</conversation-checkpoint>`),
    ...rest,
  ]
  Object.assign(prompt[0], { id, metadata: { [CLAUDE_COMPACTION_METADATA_KEY]: { profileId: "claude1", claudeSessionId: "cs-size" } } })
  bridge.annotateOwnedCheckpoint("claude1", SID, prompt)
  return prompt
}
const toolStep = (toolCallId: string) => [
  { role: "assistant", content: [{ type: "tool-call", toolCallId, toolName: "subagent", input: { prompt: "x" } }] },
  { role: "tool", content: [{ type: "tool-result", toolCallId, toolName: "subagent", output: { type: "text", value: "done" } }] },
]
const WINDOW = 400_000
const TRIGGER = 340_000

describe("context size", () => {
  test("a step's whole output is added once, not on top of the calls that already read it", () => {
    const usage = buildTurnUsage({ inputTokens: 2, cacheReadTokens: 322_528, cacheWriteTokens: 981, outputTokens: 500 }, 73_997, undefined, true)
    expect(usage.outputTokens.total).toBe(73_997)
    expect(usage.inputTokens.total! + usage.outputTokens.total!).toBe(323_511 + 500)
    expect(usage.inputTokens.noCache! + usage.inputTokens.cacheRead! + usage.inputTokens.cacheWrite!).toBe(usage.inputTokens.total!)
  })

  test("an output larger than the context left after a compaction keeps the counts sane", () => {
    const usage = buildTurnUsage({ inputTokens: 16_000, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0 }, 50_000, undefined, true)
    expect(usage.inputTokens).toMatchObject({ total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 })
  })

  test("Claude Code compacts just before OpenCode, whatever the window", () => {
    for (const window of [100_000, 200_000, WINDOW, 1_000_000]) {
      const at = Number(buildClaudeSpawnEnv({ configDir: root, autoCompactWindow: window }, {}).CLAUDE_CODE_AUTO_COMPACT_WINDOW) - 33_000
      const trigger = window - Math.max(16_000, Math.floor(window * 0.15))
      expect(trigger - at).toBeCloseTo(window * 0.03, 0)
    }
  })
})

describe("OpenCode compacts in the middle of Claude's run", () => {
  /** A run past the trigger whose step ended on a relayed call; then OpenCode compacts. */
  const pastTrigger = async (extra: Record<string, unknown> = {}) => {
    const it = setup(extra)
    it.bridge.updateToolSnapshot("claude1", SID, SUBAGENT_TOOL)
    const first = drain((await it.model().doStream(it.request("go"))).stream)
    await tick()
    line(it.procs[0], init)
    call(it.procs[0], 342_000, 100)
    await tick()
    void (it.bridge as any).handleRelayCall(KEY, "subagent", { prompt: "a" }, new AbortController().signal)
    expect(sizeOf(await first)).toBe(342_100)
    return it
  }
  /** The next step of the run, which ends on another relayed call. */
  const step = async (it: ReturnType<typeof setup>, prompt: any[], during: () => void = () => {}) => {
    // OpenCode's request: the relayed call it ran, with its result.
    const turn = (it.bridge as any).relayTurns.get(KEY)
    const calls = [...turn.dispatched].flatMap(toolStep)
    const next = drain((await it.model().doStream(it.request([...prompt, ...calls]))).stream)
    await tick()
    during()
    await tick()
    void (it.bridge as any).handleRelayCall(KEY, "subagent", { prompt: "b" }, new AbortController().signal)
    return sizeOf(await next)
  }

  test("the size that set it off doesn't set off another one after every step", async () => {
    const it = await pastTrigger()
    // No new API call: the old size. Then a call that still has the whole context.
    const same = await step(it, checkpoint(it.bridge, "cp1"))
    const grown = await step(it, checkpoint(it.bridge, "cp1"), () => call(it.procs[0], 350_000, 200))
    for (const size of [same, grown]) {
      // Room for what OpenCode adds to it: tool results and subagents' answers.
      expect(size).toBeLessThan(TRIGGER - 40_000)
      expect(size).toBeGreaterThan(WINDOW / 2)
    }
    expect(it.procs).toHaveLength(1)
    expect(it.killed).toHaveLength(0)
    it.bridge.disposeAll()
  })

  test("once Claude Code compacted itself the real size counts again, and isn't compacted a second time", async () => {
    const it = await pastTrigger()
    expect(await step(it, checkpoint(it.bridge, "cp1"), () => {
      line(it.procs[0], ownBoundary)
      call(it.procs[0], 30_000, 50)
    })).toBe(30_050)
    expect(await step(it, checkpoint(it.bridge, "cp1"), () => call(it.procs[0], 345_000))).toBe(345_000)
    // The run ends, with a background command going on, and the next message comes.
    const [id] = (it.bridge as any).relayTurns.get(KEY).dispatched
    const last = drain((await it.model().doStream(it.request(checkpoint(it.bridge, "cp1", toolStep(id))))).stream)
    await tick()
    line(it.procs[0], server)
    line(it.procs[0], result("done"))
    await last
    const next = drain((await it.model().doStream(it.request(checkpoint(it.bridge, "cp1", userPrompt("and now?"))))).stream)
    await tick()
    expect(sent(it.procs[0]).at(-1)).toBe("and now?")
    expect(sent(it.procs[0])).not.toContain("/compact")
    line(it.procs[0], result("ok"))
    await next
    it.bridge.disposeAll()
  })

  test("after its own compaction a run that grows past the trigger again is handled like the first time", async () => {
    const it = await pastTrigger()
    await step(it, checkpoint(it.bridge, "cp1"), () => {
      line(it.procs[0], ownBoundary)
      call(it.procs[0], 341_000)
    })
    expect(await step(it, checkpoint(it.bridge, "cp2"), () => call(it.procs[0], 342_000))).toBeLessThan(TRIGGER - 40_000)
    const [id] = (it.bridge as any).relayTurns.get(KEY).dispatched
    const last = drain((await it.model().doStream(it.request(checkpoint(it.bridge, "cp2", toolStep(id))))).stream)
    await tick()
    line(it.procs[0], server)
    line(it.procs[0], result("done"))
    await last
    const next = drain((await it.model().doStream(it.request(checkpoint(it.bridge, "cp2", userPrompt("and now?"))))).stream)
    await tick()
    expect(sent(it.procs[0]).at(-1)).toBe("/compact")
    it.bridge.disposeAll()
    await next
  })

  test("OpenCode isn't asked to compact again when Claude Code follows it", async () => {
    const asked: string[] = []
    const it = await pastTrigger({ compactSession: async (sessionID: string) => void asked.push(sessionID) })
    await step(it, checkpoint(it.bridge, "cp1"), () => line(it.procs[0], ownBoundary))
    expect(asked).toEqual([])
    // Its next one is its own again.
    await step(it, checkpoint(it.bridge, "cp1"), () => line(it.procs[0], ownBoundary))
    expect(asked).toEqual([SID])
    it.bridge.disposeAll()
  })

  test("a run that ended without compacting itself compacts before the next message", async () => {
    const it = await pastTrigger()
    const [id] = (it.bridge as any).relayTurns.get(KEY).dispatched
    const last = drain((await it.model().doStream(it.request(checkpoint(it.bridge, "cp1", toolStep(id))))).stream)
    await tick()
    line(it.procs[0], server)
    line(it.procs[0], result("done"))
    await last
    const next = drain((await it.model().doStream(it.request(checkpoint(it.bridge, "cp1", userPrompt("and now?"))))).stream)
    await tick()
    expect(sent(it.procs[0]).at(-1)).toBe("/compact")
    it.bridge.disposeAll()
    await next
  })
})

test("a compaction set off by a size from before Claude Code compacted asks for no other", async () => {
  const it = setup()
  const first = drain((await it.model().doStream(it.request("go"))).stream)
  await tick()
  line(it.procs[0], init)
  call(it.procs[0], 345_000)
  line(it.procs[0], server)
  line(it.procs[0], result("up"))
  expect(sizeOf(await first)).toBe(345_000)
  // Parked: Claude reacts to its background work and compacts on the way, which OpenCode can't know yet.
  line(it.procs[0], init)
  line(it.procs[0], ownBoundary)
  call(it.procs[0], 25_000)
  await tick()
  const next = drain((await it.model().doStream(it.request(checkpoint(it.bridge, "cp1", userPrompt("status?"))))).stream)
  await tick()
  expect(sent(it.procs[0]).at(-1)).toBe("status?")
  expect(sent(it.procs[0])).not.toContain("/compact")
  line(it.procs[0], result("fine"))
  line(it.procs[0], result("fine"))
  expect(sizeOf(await next)).toBe(25_000)
  it.bridge.disposeAll()
})

const claudeSummary = (value: string) => ({
  type: "user", isSynthetic: true, parent_tool_use_id: null,
  message: { role: "user", content: `This session is being continued from a previous conversation that ran out of context. The summary below covers the earlier portion of the conversation.\n\nSummary:\n${value}\n\nIf you need specific details from before compaction, read the full transcript at: C:\\x.jsonl\nContinue the conversation from where it left off.` },
})

describe("Claude Code compacts first", () => {
  /** A turn in which Claude Code compacts by itself; it ends with background work going on. */
  const ownCompaction = async (compactSession: (sessionID: string) => Promise<void>) => {
    const it = setup({ compactSession })
    const first = drain((await it.model().doStream(it.request("go"))).stream)
    await tick()
    line(it.procs[0], init)
    call(it.procs[0], 329_000)
    line(it.procs[0], ownBoundary)
    line(it.procs[0], claudeSummary("1. The request: ship it."))
    call(it.procs[0], 25_000)
    line(it.procs[0], server)
    line(it.procs[0], result("up"))
    expect(sizeOf(await first)).toBe(25_000)
    return it
  }
  const ask = async (it: ReturnType<typeof setup>, prompt: any[]) => {
    const next = drain((await it.model().doStream(it.request(prompt))).stream)
    await tick()
    const last = sent(it.procs[0]).at(-1)
    if (last === "/compact") it.bridge.disposeAll()
    else line(it.procs[0], result("ok"))
    await next
    return last
  }

  test("OpenCode is asked once to compact too, and Claude Code isn't made to follow that", async () => {
    const asked: string[] = []
    const it = await ownCompaction(async (sessionID) => void asked.push(sessionID))
    expect(asked).toEqual([SID])
    expect(await ask(it, checkpoint(it.bridge, "cp1", userPrompt("and now?")))).toBe("and now?")
    expect(asked).toEqual([SID])
    // A later compaction by OpenCode alone is followed as ever.
    expect(await ask(it, checkpoint(it.bridge, "cp2", userPrompt("later")))).toBe("/compact")
  })

  test("in the middle of a run: the real size goes on counting, and the next turn doesn't compact", async () => {
    const asked: string[] = []
    const it = setup({ compactSession: async (sessionID: string) => void asked.push(sessionID) })
    it.bridge.updateToolSnapshot("claude1", SID, SUBAGENT_TOOL)
    const relay = () => void (it.bridge as any).handleRelayCall(KEY, "subagent", { prompt: "a" }, new AbortController().signal)
    const calls = () => [...(it.bridge as any).relayTurns.get(KEY).dispatched].flatMap(toolStep)
    const first = drain((await it.model().doStream(it.request("go"))).stream)
    await tick()
    line(it.procs[0], init)
    line(it.procs[0], ownBoundary)
    call(it.procs[0], 25_000)
    await tick()
    relay()
    expect(sizeOf(await first)).toBe(25_000)
    // OpenCode followed: the next step has its checkpoint.
    const second = drain((await it.model().doStream(it.request([...checkpoint(it.bridge, "cp1"), ...calls()]))).stream)
    await tick()
    call(it.procs[0], 60_000)
    await tick()
    relay()
    expect(sizeOf(await second)).toBe(60_000)
    const last = drain((await it.model().doStream(it.request(checkpoint(it.bridge, "cp1", calls())))).stream)
    await tick()
    line(it.procs[0], server)
    line(it.procs[0], result("done"))
    await last
    expect(await ask(it, checkpoint(it.bridge, "cp1", userPrompt("and now?")))).toBe("and now?")
    expect(asked).toEqual([SID])
    it.bridge.disposeAll()
  })

  test("its summary turning up in a checkpoint the run already had isn't a new compaction", async () => {
    const it = setup()
    it.bridge.updateToolSnapshot("claude1", SID, SUBAGENT_TOOL)
    const foreign = (summary?: string) => userPrompt(((value: string) => summary ? withClaudeSummary(value, summary) : value)(
      "<conversation-checkpoint>\nThe following is a summary and serialized record of earlier conversation.\n<summary>\ndigest\n</summary>\n</conversation-checkpoint>")) as any[]
    const calls = () => [...(it.bridge as any).relayTurns.get(KEY).dispatched].flatMap(toolStep)
    const step = async (prompt: any[], size: number, compacts = false) => {
      const parts = drain((await it.model().doStream(it.request(prompt))).stream)
      await tick()
      if (compacts) line(it.procs[0], ownBoundary)
      call(it.procs[0], size)
      await tick()
      void (it.bridge as any).handleRelayCall(KEY, "subagent", { prompt: "a" }, new AbortController().signal)
      return sizeOf(await parts)
    }
    expect(await step([...foreign(), ...userPrompt("go")], 50_000)).toBe(50_000)
    expect(await step([...foreign(), ...userPrompt("go"), ...calls()], 30_000, true)).toBe(30_000)
    expect(await step([...foreign("one"), ...userPrompt("go"), ...calls()], 60_000)).toBe(60_000)
    expect(await step([...foreign("one"), ...userPrompt("go"), ...calls()], 30_000, true)).toBe(30_000)
    expect(await step([...foreign("two"), ...userPrompt("go"), ...calls()], 60_000)).toBe(60_000)
    it.bridge.disposeAll()
  })

  test("another model's checkpoint counts as handed over once Claude worked on it, before the turn ends", async () => {
    const it = setup()
    it.bridge.updateToolSnapshot("claude1", SID, SUBAGENT_TOOL)
    const prompt: any[] = [...userPrompt("<conversation-checkpoint>\nThe following is a summary and serialized record of earlier conversation.\n<summary>by codex</summary>\n</conversation-checkpoint>"), ...userPrompt("go")]
    prompt[0].id = "cpX"
    annotateForeignCheckpoint(prompt, "claude1")
    const first = drain((await it.model().doStream(it.request(prompt))).stream)
    await tick()
    line(it.procs[0], init)
    expect(it.bridge.isCheckpointHandled("claude1", SID, "cpX")).toBe(false)
    void (it.bridge as any).handleRelayCall(KEY, "subagent", { prompt: "a" }, new AbortController().signal)
    await first
    expect(it.bridge.isCheckpointHandled("claude1", SID, "cpX")).toBe(true)
    it.bridge.disposeAll()
  })

  test("so it does when the step ends for a message of yours", async () => {
    const it = setup()
    const prompt: any[] = [...userPrompt("<conversation-checkpoint>\nThe following is a summary and serialized record of earlier conversation.\n<summary>by codex</summary>\n</conversation-checkpoint>"), ...userPrompt("go")]
    prompt[0].id = "cpX"
    annotateForeignCheckpoint(prompt, "claude1")
    const first = drain((await it.model().doStream(it.request(prompt))).stream)
    await tick()
    line(it.procs[0], init)
    it.bridge.requestDelivery(SID, "u2")
    for (const part of text("On it.")) line(it.procs[0], part)
    expect((await first).at(-1)).toMatchObject({ finishReason: { raw: "steer" } })
    expect(it.bridge.isCheckpointHandled("claude1", SID, "cpX")).toBe(true)
    it.bridge.disposeAll()
  })

  test("with its process gone since, a new one isn't made to follow it either", async () => {
    const it = await ownCompaction(async () => {})
    it.bridge.interruptSession(SID, "claude1")
    await tick()
    const next = drain((await it.model().doStream(it.request(checkpoint(it.bridge, "cp1", userPrompt("and now?"))))).stream)
    await tick()
    expect(it.procs).toHaveLength(2)
    expect(sent(it.procs[1])).toEqual(["and now?"])
    expect(it.procs.flatMap(sent)).not.toContain("/compact")
    it.bridge.disposeAll()
    await next
  })

  test("a title request in between doesn't make Claude Code follow it after all", async () => {
    const it = await ownCompaction(async () => {})
    it.bridge.interruptSession(SID, "claude1")
    await tick()
    const title = drain((await it.model().doStream({ ...it.request("title this"), headers: { "x-opencode-session-id": SID, "x-opencode-request-kind": "title" } })).stream)
    await tick()
    line(it.procs[1], result("Title"))
    it.procs[1].stdout.end()
    it.procs[1].exitCode = 0
    it.procs[1].emit("close", 0)
    await title
    const next = drain((await it.model().doStream(it.request(checkpoint(it.bridge, "cp1", userPrompt("and now?"))))).stream)
    await tick()
    expect(sent(it.procs[2])).toEqual(["and now?"])
    it.bridge.disposeAll()
    await next
  })

  for (const [what, compactSession] of [
    ["couldn't", async () => { throw new Error("no") }],
    ["didn't", async () => {}],
  ] as const) {
    test(`when OpenCode ${what} compact, its next compaction is followed as ever`, async () => {
      const it = await ownCompaction(compactSession)
      expect(await ask(it, userPrompt("no checkpoint"))).toBe("no checkpoint")
      // Claude reported its size since: nothing is left of its own compaction.
      const mid = drain((await it.model().doStream(it.request("more"))).stream)
      await tick()
      call(it.procs[0], 341_000)
      line(it.procs[0], result("ok"))
      await mid
      expect(await ask(it, checkpoint(it.bridge, "cp1", userPrompt("and now?")))).toBe("/compact")
    })
  }
})

describe("Claude Code's own summary for other models", () => {
  const digestText = `## Important Context\n- ${COMPACTION_NOTE}\n\n[User]: newest`
  const digest = (rest = "") => [
    { role: "user", content: [{ type: "text", text: `<conversation-checkpoint>\nThe following is a summary and serialized record of earlier conversation.\n<summary>\n## Important Context\n- ${COMPACTION_NOTE}\n\n[User]: newest\n</summary>${rest}\n</conversation-checkpoint>` }] },
    ...userPrompt("go on"),
  ] as any[]
  const read = async (bridge: ClaudeBridgeManager, readerId: string, messages = digest()) => {
    await bridge.addClaudeSummary(SID, messages, readerId)
    return messages[0].content[0].text as string
  }
  const compacted = async (value = "1. The request: ship it.") => {
    const it = setup()
    const first = drain((await it.model().doStream(it.request("go"))).stream)
    await tick()
    line(it.procs[0], init)
    line(it.procs[0], ownBoundary)
    line(it.procs[0], claudeSummary(value))
    line(it.procs[0], claudeSummary("not one: nothing was compacted"))
    line(it.procs[0], result("done"))
    await first
    // The compaction hook's record: whose the digest is.
    it.bridge.rememberOwnedSummary("claude1", SID, digestText, "cs-size")
    return it
  }

  test("goes in front of the digest, which stays, without Claude Code's notes to itself", async () => {
    const { bridge } = await compacted()
    const text = await read(bridge, "codex")
    expect(text).toContain("1. The request: ship it.")
    expect(text.indexOf("ship it.")).toBeLessThan(text.indexOf(COMPACTION_NOTE))
    expect(text).toContain("[User]: newest\n</summary>")
    expect(checkpointIdentity({ content: text })).toBe(checkpointIdentity(digest()[0]))
    expect(text).not.toContain("transcript at")
    expect(text).not.toContain("nothing was compacted")
    // The same each time: another model's plugin knows a checkpoint by its text.
    expect(await read(bridge, "codex")).toBe(text)
    // A restart since.
    expect(await read(setup().bridge, "codex")).toBe(text)
    bridge.disposeAll()
  })

  test("isn't added to Claude's own checkpoint, or to one another model wrote", async () => {
    const { bridge } = await compacted()
    const own = digest()
    own[0].metadata = { [CLAUDE_COMPACTION_METADATA_KEY]: { profileId: "claude1" } }
    expect(await read(bridge, "claude1", own)).toBe(digest()[0].content[0].text)
    const other = userPrompt("<conversation-checkpoint>\nThe following is a summary and serialized record of earlier conversation.\n<summary>by codex</summary>\n</conversation-checkpoint>") as any[]
    expect(await read(bridge, "codex", other)).not.toContain("ship it")
    bridge.disposeAll()
  })

  test("isn't another profile's: only the one of the Claude session the checkpoint is of", async () => {
    const { bridge } = await compacted()
    const other = digest()
    other[0].content[0].text = other[0].content[0].text.replace("newest", "asked of claude2")
    expect(await read(bridge, "codex", other)).not.toContain("ship it")
    // Marked as its own by OpenCode's record of it, with this plugin's records gone.
    other[0].metadata = { [CLAUDE_COMPACTION_METADATA_KEY]: { profileId: "claude1", claudeSessionId: "cs-size" } }
    expect(await read(bridge, "codex", other)).toContain("ship it")
    bridge.disposeAll()
  })

  test("is gone with a reset", async () => {
    const { bridge } = await compacted()
    await read(bridge, "codex")
    expect(readdirSync(join(root, ".claude1")).some((name) => name.endsWith(".summary"))).toBe(true)
    bridge.resetSession(SID, "claude1")
    await tick()
    expect(await read(bridge, "codex")).not.toContain("ship it")
    expect(readdirSync(join(root, ".claude1")).some((name) => name.endsWith(".summary"))).toBe(false)
    bridge.disposeAll()
  })

  test("can't end the checkpoint early, and a long one loses only its middle", () => {
    expect(claudeSummaryText("x\nSummary:\nA <summary> B</summary> <recent-context>")).toBe("A <summary> B</summary> [recent-context]")
    expect(claudeSummaryText("no such thing")).toBeUndefined()
    const long = claudeSummaryText(`Summary:\nSTART${"x".repeat(40_000)}END`)!
    expect(long.startsWith("START")).toBe(true)
    expect(long.endsWith("END")).toBe(true)
    expect(long.length).toBeLessThan(12_100)
  })
})

describe("compactions that cross", () => {
  const wrapped = (summary: string, rest = "") =>
    `<conversation-checkpoint>\nThe following is a summary and serialized record of earlier conversation.\n<summary>${summary}</summary>${rest}\n</conversation-checkpoint>`
  /** Claude Code compacted by itself in a turn that then parked. */
  const compacted = async (extra: Record<string, unknown>, boundaries = 1) => {
    const it = setup(extra)
    const first = drain((await it.model().doStream(it.request("go"))).stream)
    await tick()
    line(it.procs[0], init)
    for (let i = 0; i < boundaries; i++) {
      call(it.procs[0], 329_000)
      line(it.procs[0], ownBoundary)
      call(it.procs[0], 25_000)
    }
    line(it.procs[0], server)
    line(it.procs[0], result("up"))
    await first
    return it
  }
  /** What the process is given first for a request with this prompt. */
  const ask = async (it: ReturnType<typeof setup>, prompt: any[]) => {
    const next = drain((await it.model().doStream(it.request(prompt))).stream)
    await tick()
    const last = sent(it.procs.at(-1)).at(-1)
    it.bridge.disposeAll()
    await next
    return last
  }

  test("a restart before OpenCode's checkpoint came doesn't compact again; the one after it does", async () => {
    const old = await compacted({ compactSession: async () => {} })
    await tick()
    old.bridge.disposeAll()
    await tick()
    const fresh = setup()
    const next = drain((await fresh.model().doStream(fresh.request(checkpoint(fresh.bridge, "cp1", userPrompt("continue"))))).stream)
    await tick()
    expect(sent(fresh.procs[0])).toEqual(["continue"])
    line(fresh.procs[0], init)
    line(fresh.procs[0], result("ok"))
    line(fresh.procs[0], server)
    await tick(60)
    expect(readdirSync(join(root, ".claude1")).filter((name) => name.endsWith(".following"))).toEqual([])
    fresh.bridge.disposeAll()
    await next
    const later = setup()
    expect(await ask(later, checkpoint(later.bridge, "cp2", userPrompt("more")))).toBe("/compact")
  })

  test("a request OpenCode never answers stops counting", async () => {
    const it = await compacted({ compactSession: () => new Promise(() => {}), followAskMs: 30 })
    await tick(50)
    expect(await ask(it, checkpoint(it.bridge, "later", userPrompt("continue")))).toBe("/compact")
  })

  test("of two requests, the first one failing late leaves the second", async () => {
    let fail!: (error: Error) => void
    let asked = 0
    const it = await compacted({ compactSession: () => ++asked === 1 ? new Promise<void>((_, reject) => { fail = reject }) : Promise.resolve() }, 2)
    expect(asked).toBe(2)
    fail(new Error("no"))
    await tick()
    expect(await ask(it, checkpoint(it.bridge, "second", userPrompt("continue")))).toBe("continue")
  })

  test("of two requests, the second one failing leaves the first", async () => {
    let asked = 0
    const it = await compacted({ compactSession: async () => { if (++asked === 2) throw new Error("already compacting") } }, 2)
    expect(await ask(it, checkpoint(it.bridge, "first", userPrompt("continue")))).toBe("continue")
  })

  test("a reset chat's request says nothing about the new conversation", async () => {
    let admit!: () => void
    const it = await compacted({ compactSession: () => new Promise<void>((resolve) => { admit = resolve }) })
    it.bridge.resetSession(SID, "claude1")
    const first = drain((await it.model().doStream(it.request("new work"))).stream)
    await tick()
    line(it.procs.at(-1), { ...init, session_id: "cs-new" })
    admit()
    line(it.procs.at(-1), server)
    line(it.procs.at(-1), result("done"))
    await first
    const prompt = userPrompt(wrapped("digest"))
    Object.assign(prompt[0], { id: "new", metadata: { [CLAUDE_COMPACTION_METADATA_KEY]: { profileId: "claude1", claudeSessionId: "cs-new" } } })
    it.bridge.annotateOwnedCheckpoint("claude1", SID, prompt)
    expect(await ask(it, [...prompt, ...userPrompt("continue")])).toBe("/compact")
  })

  test("a turn of only tool calls keeps its answers, though its checkpoints read the same", async () => {
    const it = setup()
    it.bridge.updateToolSnapshot("claude1", SID, SUBAGENT_TOOL)
    let stream = drain((await it.model().doStream(it.request([tagged("u1", "work")]))).stream)
    await tick()
    line(it.procs[0], init)
    for (const i of [1, 2, 3]) {
      const pending = (it.bridge as any).handleRelayCall(KEY, "subagent", { prompt: `work ${i}` }, new AbortController().signal)
      const id = (await stream).find((part) => part.type === "tool-call").toolCallId
      it.bridge.captureToolResults(SID, [endedToolMessage({ id, status: "completed", result: { content: [{ type: "text", text: `answer ${i}` }] } })])
      stream = drain((await it.model().doStream(it.request([tagged(`cp${i}`, wrapped("same digest"))]))).stream)
      expect((await pending).content[0].text).toBe(`answer ${i}`)
    }
    it.bridge.disposeAll()
    await stream
  })

  for (const last of ["/chrome on", BACKGROUND_WAKE_TEXT]) {
    test(`tool answers that come with "${last.slice(0, 16)}" reach Claude`, async () => {
      const it = setup()
      const { pending, call: tool } = await it.detached()
      const next = drain((await it.model().doStream(it.request([...userPrompt("go"), ...toolStep(tool.toolCallId), tagged("u2", last)]))).stream)
      await tick()
      it.bridge.endWaitingRelayTurns(SID)
      expect((await pending).content[0].text).toBe("done")
      line(it.procs[0], init)
      line(it.procs[0], server)
      line(it.procs[0], result("ok"))
      const shown = textOf(await next)
      expect(shown.includes("Claude in Chrome is now on")).toBe(last === "/chrome on")
      expect(sent(it.procs[0])).toHaveLength(1)
      it.bridge.disposeAll()
    })
  }

  test("slash commands that came with a tool answer run one by one, and count no output twice", async () => {
    const it = setup()
    const { pending, call: tool } = await it.detached()
    const proc = it.procs[0]
    line(proc, init)
    const [asked, answered] = toolStep(tool.toolCallId)
    const own = { ...asked, providerOptions: { claude1: { claudeMultiuser: true } } }
    const next = drain((await it.model().doStream(it.request([...userPrompt("go"), own, answered, tagged("u2", "/context"), tagged("u3", "/usage")]))).stream)
    await pending
    line(proc, server)
    call(proc, 298_000, 10_000)
    call(proc, 310_000, 10_000)
    call(proc, 323_000, 2_000)
    line(proc, result("ok"))
    await tick(150)
    expect(sent(proc).slice(1)).toEqual(["/context"])
    line(proc, result("Context: 81%"))
    await tick(150)
    expect(sent(proc).slice(1)).toEqual(["/context", "/usage"])
    line(proc, result("Usage: 5%"))
    const parts = await next
    expect(textOf(parts)).toContain("Usage: 5%")
    // The last call's own context (its 2k answer may be left out), not that and all the output again.
    expect(sizeOf(parts)).toBeGreaterThanOrEqual(323_000)
    expect(sizeOf(parts)).toBeLessThanOrEqual(325_000)
    it.bridge.disposeAll()
  })

  test("a message that only starts like OpenCode's own note reaches Claude, with its file", async () => {
    const it = setup()
    const first = drain((await it.model().doStream(it.request([tagged("u1", "go")]))).stream)
    await tick()
    const proc = it.procs[0]
    line(proc, init)
    it.bridge.requestDelivery(SID, "u2")
    for (const part of text("Working.")) line(proc, part)
    await first
    const message: any = tagged("u2", "Your previous response had no visible output. Please debug the attached screenshot.")
    message.content.push({ type: "file", data: "aGk=", mediaType: "text/plain", filename: "blank.txt" })
    const reply = { role: "assistant", content: [{ type: "text", text: "Working." }], providerOptions: { claude1: { claudeMultiuser: true } } }
    const next = drain((await it.model().doStream(it.request([tagged("u1", "go"), reply, message]))).stream)
    await tick()
    expect(sent(proc).join("\n")).toContain("blank.txt")
    line(proc, server)
    line(proc, result("done"))
    await next
    it.bridge.disposeAll()
  })

  test("the profile a checkpoint names is the one whose summary another model gets", async () => {
    mkdirSync(join(root, ".claude2"))
    const it = setup()
    const first = drain((await it.model().doStream(it.request("go"))).stream)
    await tick()
    line(it.procs[0], init)
    line(it.procs[0], ownBoundary)
    line(it.procs[0], claudeSummary("ship it"))
    line(it.procs[0], result("ok"))
    line(it.procs[0], server)
    await first
    const digest = buildCompactionSummary(userPrompt("newest"))
    it.bridge.rememberOwnedSummary("claude1", SID, digest, "cs-size")
    it.bridge.rememberOwnedSummary("claude2", SID, digest, "cs-other")
    const read = async (metadata?: any) => {
      const messages: any[] = userPrompt(wrapped(digest))
      if (metadata) messages[0].metadata = { [CLAUDE_COMPACTION_METADATA_KEY]: metadata }
      await it.bridge.addClaudeSummary(SID, messages, "codex")
      return messages[0].content[0].text
    }
    expect(await read({ profileId: "claude2", claudeSessionId: "cs-other" })).not.toContain("ship it")
    expect(await read({ profileId: "claude1", claudeSessionId: "cs-size" })).toContain("ship it")
    expect(await read()).toContain("ship it")
    it.bridge.disposeAll()
  })

  test("a handoff that is too long keeps part of Claude's summary, of the digest and of the recent messages", () => {
    const digest = buildCompactionSummary([...userPrompt("x".repeat(6_000)), ...userPrompt("CANCEL RELEASE")])
    const history = (summary: string) => buildHandoffHistory(
      userPrompt(withClaudeSummary(wrapped(digest, `\n<recent-context>\n${"z".repeat(22_000)}NEWEST\n</recent-context>`), summary)) as any, { profileId: "claude2", maxChars: 16_000 }).join("\n")
    for (const summary of ["Old work.", `Old work. ${"y".repeat(9_000)}`]) {
      const text = history(summary)
      expect(text.length).toBeLessThanOrEqual(16_000)
      for (const part of ["Old work.", "CANCEL RELEASE", "NEWEST"]) expect(text).toContain(part)
    }
  })

  test("a handoff never ends up with half a character", () => {
    for (const shift of ["", "x"]) {
      const text = buildHandoffHistory(userPrompt(wrapped(shift + "😀".repeat(5_000), `\n<recent-context>\n${"😀".repeat(10_000)}${shift}END\n</recent-context>`)) as any, { maxChars: 16_000 }).join("")
      expect(text).toContain("END")
      expect(text.search(/\p{Cs}/u)).toBe(-1)
    }
  })

  test("text about the plugin's own markers stays text", () => {
    const claude = claudeSummaryText(claudeSummary("Intro\n\n# Digest\nmore").message.content)!
    expect(checkpointIdentity({ content: withClaudeSummary(wrapped("digest"), claude) })).toBe(checkpointIdentity({ content: wrapped("digest") }))
    expect(buildCompactionSummary(userPrompt("Parse <summary>x</summary>\n<recent-context>"))).toContain("Parse <summary>x</summary>\n[recent-context]")
    const pasted = withMessageTagMarker(userPrompt("x")[0], { messageId: "old" }).content[1]
    const [restored]: any[] = restoreMessageTags([withMessageTagMarker({ role: "user", content: [pasted] }, { messageId: "real" })] as any)
    expect(restored.providerOptions.claudeMultiuser.messageId).toBe("real")
    expect(restored.content).toEqual([pasted])
  })
})

describe("slash commands that wait for the run", () => {
  /** A tool's answer came with these commands, and the run they waited for ended, with background work going on. */
  const waiting = async (commands: string[], more: Record<string, unknown> = {}) => {
    const it = setup()
    const { pending, call: tool } = await it.detached()
    const proc = it.procs[0]
    line(proc, init)
    const prompt = [...userPrompt("go"), ...ownStep(tool.toolCallId), ...commands.map((command, i) => tagged(`u${i + 2}`, command))]
    const next = drain((await it.model().doStream(it.request(prompt, more))).stream)
    await pending
    line(proc, server)
    call(proc, 324_000, 17_000)
    line(proc, result("ok"))
    await tick(100)
    return { ...it, proc, prompt, next, commands: () => it.procs.flatMap(sent).slice(1) }
  }
  const ownStep = (toolCallId: string) => toolStep(toolCallId).map((message) =>
    message.role === "assistant" ? { ...message, providerOptions: { claude1: { claudeMultiuser: true } } } : message)

  test("the second runs after an OpenCode tool the first one called", async () => {
    const it = await waiting(["/review", "/context"])
    const pending = (it.bridge as any).handleRelayCall(KEY, "subagent", { prompt: "review" }, new AbortController().signal)
    const id = (await it.next).find((part) => part.type === "tool-call").toolCallId
    const final = drain((await it.model().doStream(it.request([...it.prompt, ...ownStep(id)]))).stream)
    expect((await pending).content[0].text).toBe("done")
    line(it.proc, result("reviewed"))
    await tick(120)
    expect(it.commands()).toEqual(["/review", "/context"])
    it.bridge.disposeAll()
    await final
  })

  test("the same when Claude Code had ended and a new one runs them", async () => {
    const it = setup()
    const { pending, call: tool } = await it.detached()
    const exit = (proc: any) => { proc.stdout.end(); proc.exitCode = 0; proc.emit("close", 0) }
    line(it.procs[0], init)
    const prompt = [...userPrompt("go"), ...ownStep(tool.toolCallId), tagged("u2", "/review"), tagged("u3", "/context")]
    const next = drain((await it.model().doStream(it.request(prompt))).stream)
    await pending
    line(it.procs[0], result("ok"))
    exit(it.procs[0])
    await tick(70)
    line(it.procs[1], init)
    const task = (it.bridge as any).handleRelayCall(KEY, "subagent", { prompt: "review" }, new AbortController().signal)
    const id = (await next).find((part) => part.type === "tool-call").toolCallId
    const final = drain((await it.model().doStream(it.request([...prompt, ...ownStep(id)]))).stream)
    await task
    line(it.procs[1], result("reviewed"))
    exit(it.procs[1])
    await tick(100)
    expect(it.procs.flatMap(sent).slice(1)).toEqual(["/review", "/context"])
    it.bridge.disposeAll()
    await final
  })

  test("a message sent during the first one still gets its step", async () => {
    const it = await waiting(["/review", "/context"])
    it.bridge.requestDelivery(SID, "image")
    for (const part of text("Reviewing")) line(it.proc, part)
    expect((await it.next).at(-1).finishReason.raw).toBe("steer")
    expect(it.commands()).toEqual(["/review"])
    it.bridge.disposeAll()
  })

  test("Stop during the first one stops the second too", async () => {
    const it = await waiting(["/review", "/compact"])
    it.bridge.stopSession(SID)
    await it.next
    await tick(60)
    expect(it.commands()).toEqual(["/review"])
    it.bridge.disposeAll()
  })

  test("each one's answer shows, also when it comes only with the result", async () => {
    const it = await waiting(["/review", "/context"])
    for (const part of text("Review complete.")) line(it.proc, part)
    line(it.proc, result("Review complete."))
    await tick(100)
    line(it.proc, result("Context: 12%"))
    const shown = textOf(await it.next)
    expect(shown).toContain("Review complete.")
    expect(shown).toContain("Context: 12%")
    it.bridge.disposeAll()
  })

  test("/chrome is answered by the plugin: the next one runs, and the context size stays", async () => {
    const alone = await waiting(["/chrome on"])
    expect(sizeOf(await alone.next)).toBe(341_000)
    alone.bridge.disposeAll()
    const it = await waiting(["/chrome on", "/context"])
    expect(it.commands().at(-1)).toBe("/context")
    it.bridge.disposeAll()
    await it.next
  })

  /** `/review` is over but for its step, which ended for a message; then its Claude Code exited. */
  const exited = async (message: any, send: (it: Awaited<ReturnType<typeof waiting>>) => void) => {
    const it = await waiting(["/review", "/context"])
    const proc = it.procs[0]
    line(proc, { ...server, tasks: [] })
    for (const frame of text("Review done.")) line(proc, frame)
    await tick()
    send(it)
    expect((await it.next).at(-1).finishReason.raw).toBe("steer")
    line(proc, result("Review done."))
    await tick(40)
    proc.stdout.end()
    proc.exitCode = 0
    proc.emit("close", 0)
    await tick()
    const prompt = [...it.prompt, { role: "assistant", providerOptions: { claude1: { claudeMultiuser: true } }, content: [{ type: "text", text: "Review done." }] }, message]
    const headers = { "x-opencode-session-id": SID, "x-opencode-user-message-id": "u9", "x-opencode-variant": "medium" }
    const last = drain((await it.model().doStream(it.request(prompt, { headers }))).stream)
    await tick(70)
    return { ...it, prompt, last }
  }

  test("a message that ended the step, then Claude Code's exit: no turn nobody asked for", async () => {
    const it = await exited(tagged("u9", "thanks"), ({ bridge }) => expect(bridge.steerSession(SID, "u9", "thanks")).toBe(true))
    expect(it.procs.flatMap(sent).slice(1)).toEqual(["/review", "thanks", "/context"])
    it.bridge.disposeAll()
    await it.last
  })

  test("a file that came in between reaches Claude once, in that turn and not again in the next", async () => {
    const message: any = tagged("u9", "see the report")
    message.content.push({ type: "file", data: "aGk=", mediaType: "text/plain", filename: "report.txt" })
    const it = await exited(message, ({ bridge }) => bridge.requestDelivery(SID, "u9"))
    for (let i = 1; i < 3; i++) {
      line(it.procs[i], init)
      line(it.procs[i], result("ok"))
      it.procs[i].stdout.end()
      it.procs[i].exitCode = 0
      it.procs[i].emit("close", 0)
      await tick(70)
    }
    const answer = textOf(await it.last)
    const next = drain((await it.model().doStream(it.request([...it.prompt, { role: "assistant", providerOptions: { claude1: { claudeMultiuser: true } }, content: [{ type: "text", text: answer }] }, tagged("u10", "later")]))).stream)
    await tick(70)
    const given = it.procs.flatMap(sent).slice(1)
    expect(given.map((value: string) => value.match(/see the report|Attached file: report\.txt/g) ?? value)).toEqual(["/review", "/context", ["see the report", "Attached file: report.txt"], "later"])
    it.bridge.disposeAll()
    await next
  })

  test("a reset before that file could be handed over: the new conversation never gets it", async () => {
    const it = setup()
    const own = (value: string) => ({ role: "assistant", providerOptions: { claude1: { claudeMultiuser: true } }, content: [{ type: "text", text: value }] })
    const first = drain((await it.model().doStream(it.request([tagged("u1", "review")]))).stream)
    line(it.procs[0], init)
    for (const frame of text("Review done.")) line(it.procs[0], frame)
    await tick()
    it.bridge.requestDelivery(SID, "u4")
    expect((await first).at(-1).finishReason.raw).toBe("steer")
    line(it.procs[0], result("Review done."))
    await tick(40)
    it.procs[0].stdout.end()
    it.procs[0].exitCode = 0
    it.procs[0].emit("close", 0)
    await tick()
    const message: any = tagged("u4", "see the report")
    message.content.push({ type: "file", data: "aGk=", mediaType: "text/plain", filename: "report.txt" })
    const waits = drain((await it.model().doStream(it.request(checkpoint(it.bridge, "cp1", [message])))).stream)
    await tick(70)
    expect(sent(it.procs[1])).toEqual(["/compact"])
    it.bridge.resetSession(SID, "claude1")
    await waits
    const fresh = drain((await it.model().doStream(it.request([tagged("u5", "fresh")]))).stream)
    const proc = it.procs.at(-1)
    line(proc, { ...init, session_id: "cs-new" })
    line(proc, server)
    line(proc, result("fresh reply"))
    await fresh
    const next = drain((await it.model().doStream(it.request([tagged("u5", "fresh"), own("fresh reply"), tagged("u6", "later")]))).stream)
    await tick()
    expect(sent(proc).at(-1)).toBe("later")
    it.bridge.disposeAll()
    await next
  })

  test("one that needs no model call leaves the context size as it was", async () => {
    const it = await waiting(["/context"])
    line(it.procs[0], result("Context: 85%"))
    expect(sizeOf(await it.next)).toBe(341_000)
    it.bridge.disposeAll()
  })

  test("its answer shows too when background work reported just before it", async () => {
    const it = setup()
    await it.parked()
    line(it.procs[0], init)
    for (const frame of text("Build passed.")) line(it.procs[0], frame)
    line(it.procs[0], result("Build passed."))
    await tick()
    const next = drain((await it.model().doStream(it.request("/context"))).stream)
    await tick()
    line(it.procs[0], result("Context: 12%"))
    const shown = textOf(await next)
    expect(shown.match(/Build passed\./g)).toHaveLength(1)
    expect(shown).toContain("Context: 12%")
    it.bridge.disposeAll()
  })

  test("one that runs before OpenCode's compaction comes doesn't make Claude Code follow it after all", async () => {
    const it = setup({ compactSession: async () => {} })
    const { pending, call: tool } = await it.detached()
    const proc = it.procs[0]
    line(proc, init)
    const next = drain((await it.model().doStream(it.request([...userPrompt("go"), ...ownStep(tool.toolCallId), tagged("u2", "/context")]))).stream)
    await pending
    line(proc, server)
    call(proc, 329_000)
    line(proc, ownBoundary)
    call(proc, 25_000)
    line(proc, result("ok"))
    await tick(100)
    expect(sent(proc).at(-1)).toBe("/context")
    line(proc, result("Context: 6%"))
    await next
    const after = drain((await it.model().doStream(it.request(checkpoint(it.bridge, "cp1", userPrompt("continue"))))).stream)
    await tick()
    expect(sent(proc).at(-1)).toBe("continue")
    it.bridge.disposeAll()
    await after
  })
})

describe("OpenCode's compaction on its way while the plugin restarts", () => {
  const marker = () => readdirSync(join(root, ".claude1")).filter((name) => name.endsWith(".following"))
  const compacted = async (compactSession: () => Promise<void>, boundaries = 1) => {
    const it = setup({ compactSession })
    const first = drain((await it.model().doStream(it.request("go"))).stream)
    await tick()
    line(it.procs[0], init)
    for (let i = 0; i < boundaries; i++) line(it.procs[0], ownBoundary)
    line(it.procs[0], server)
    line(it.procs[0], result("up"))
    await first
    return it
  }

  test("Stop while the plugin looks for it: the next message still knows", async () => {
    const old = await compacted(async () => {})
    await tick()
    old.bridge.disposeAll()
    const it = setup()
    const prompt = checkpoint(it.bridge, "cp1", userPrompt("retry"))
    const first = it.model().doStream(it.request(prompt))
    for (let i = 0; i < 50 && ![...(it.bridge as any).sessions.values()][0]?.starting; i++) await Promise.resolve()
    it.bridge.stopSession(SID)
    expect((await drain((await first).stream)).at(-1).finishReason.raw).toBe("startup_interrupted")
    const next = drain((await it.model().doStream(it.request(prompt))).stream)
    await tick()
    expect(sent(it.procs[0])).toEqual(["retry"])
    it.bridge.disposeAll()
    await next
  })

  test("the first of two requests, left when the second fails, is kept too", async () => {
    let admit!: () => void
    let fail!: () => void
    let asked = 0
    const it = await compacted(() => new Promise<void>((resolve, reject) => { if (++asked === 1) admit = resolve; else fail = () => reject(new Error("busy")) }), 2)
    admit()
    await tick()
    expect(marker()).toEqual([])
    fail()
    await tick()
    expect(marker()).toHaveLength(1)
    it.bridge.disposeAll()
  })

  for (const end of ["deleteSession", "disposeAll"] as const) {
    test(`an answer that comes after ${end} leaves no file`, async () => {
      let admit!: () => void
      const it = await compacted(() => new Promise<void>((resolve) => { admit = resolve }))
      it.bridge[end](SID)
      await tick()
      admit()
      await tick()
      expect(marker()).toEqual([])
      it.bridge.disposeAll()
    })
  }
})
