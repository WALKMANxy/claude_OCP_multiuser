import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { EventEmitter } from "node:events"
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { PassThrough } from "node:stream"
import { buildTurnUsage, checkpointIdentity, withClaudeSummary } from "../src/bridge-shared.js"
import { CLAUDE_COMPACTION_METADATA_KEY, COMPACTION_NOTE, ClaudeBridgeManager, annotateForeignCheckpoint, buildClaudeSpawnEnv, claudeSummaryText } from "../src/claude-bridge.js"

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
    expect(claudeSummaryText("x\nSummary:\nA </summary> B <recent-context>")).toBe("A [/summary] B [recent-context]")
    expect(claudeSummaryText("no such thing")).toBeUndefined()
    const long = claudeSummaryText(`Summary:\nSTART${"x".repeat(40_000)}END`)!
    expect(long.startsWith("START")).toBe(true)
    expect(long.endsWith("END")).toBe(true)
    expect(long.length).toBeLessThan(12_100)
  })
})
