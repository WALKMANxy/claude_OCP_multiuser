import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { EventEmitter } from "node:events"
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { PassThrough } from "node:stream"
import { QUIET_TEXT } from "../src/bridge-shared.js"
import { BACKGROUND_WAKE_TEXT, CLAUDE_COMPACTION_METADATA_KEY, ClaudeBridgeManager, checkpointUndelivered } from "../src/claude-bridge.js"

// Messages sent while Claude works reach it: with files, behind background work, around a compaction.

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

const settled = (promise: Promise<unknown>) => {
  const state = { done: false }
  void promise.then(() => (state.done = true))
  return state
}
const exit = (proc: any) => {
  proc.stdout.end()
  proc.exitCode = 0
  proc.emit("close", 0)
}
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
const withImage = (id: string, value: string) => {
  const message: any = tagged(id, value)
  message.content.push({ type: "file", data: PNG, mediaType: "image/png", filename: "filter.png" })
  return message
}
const reply = (id: string, value: string) => ({ role: "assistant", content: [{ type: "text", text: value, providerOptions: { claude1: { claudeMultiuser: true } } }], providerOptions: { claude1: { claudeMultiuser: true } } })
const NUDGE = "Your previous response had no visible output. Continue and produce a visible response."
const say = (proc: any, value: string) => { for (const part of text(value)) line(proc, part) }
const users = (proc: any): string[] => proc.written.join("").split("\n").filter(Boolean).map((l: string) => JSON.parse(l))
  .filter((m: any) => m.type === "user").map((m: any) => String(m.message.content).replace(/^Do the work directly[\s\S]*User request:\n/, ""))
const idleWork = { type: "system", subtype: "background_tasks_changed", tasks: [] }
const compacting = { type: "system", subtype: "status", status: "compacting" }
const boundary = { type: "system", subtype: "compact_boundary", compact_metadata: { trigger: "manual", post_tokens: 900 } }
const compacted = { type: "result", subtype: "success", is_error: false, num_turns: 0, result: "" }
const answer = (value: string) => ({ type: "assistant", message: { model: "claude-opus-5-6", content: [{ type: "text", text: value }] } })

describe("a message with files, sent while Claude works", () => {
  test("ends the step once something was shown, and reaches the same Claude at once, its files by path", async () => {
    const { bridge, procs, model, request } = setup()
    const first = drain((await model().doStream(request([tagged("u1", "go")]))).stream)
    await tick()
    bridge.requestDelivery(SID, "u2")
    say(procs[0], "Working.")
    expect((await first).at(-1)).toMatchObject({ finishReason: { unified: "stop", raw: "steer" } })
    const second = drain((await model().doStream(request([tagged("u1", "go"), reply("a1", "Working."), withImage("u2", "redesign the filter")]))).stream)
    await tick()
    expect(users(procs[0])).toHaveLength(2)
    expect(users(procs[0])[1]).toContain("redesign the filter")
    const saved = /[^\s"']+filter\.png/.exec(users(procs[0])[1])?.[0]
    expect(saved && readFileSync(saved).length).toBeGreaterThan(0)
    say(procs[0], "Filter done.")
    line(procs[0], result("Filter done."))
    await tick(60)
    exit(procs[0])
    expect(textOf(await second)).toBe("Filter done.")
    expect(procs).toHaveLength(1)
    bridge.disposeAll()
  })

  test("doesn't wait for background work (the chat goes idle, with the message answered)", async () => {
    const { bridge, procs, killed, model, request } = setup()
    const first = drain((await model().doStream(request([tagged("u1", "go")]))).stream)
    await tick()
    line(procs[0], server)
    say(procs[0], "Working.")
    await tick()
    expect(bridge.steerSession(SID, "u2", "quick one")).toBe(true)
    await first
    const second = drain((await model().doStream(request([tagged("u1", "go"), withImage("u0", "FILTER"), tagged("u2", "quick one")]))).stream)
    await tick()
    expect(users(procs[0]).slice(1).map((m) => m.includes("FILTER"))).toEqual([false, true])
    say(procs[0], "Both done.")
    line(procs[0], result("Both done."))
    expect(textOf(await second)).toBe("Both done.")
    expect((bridge as any).relayTurns.get(KEY)?.parked).toBe(true)
    expect(killed).toHaveLength(0)
    expect(procs).toHaveLength(1)
    bridge.disposeAll()
  })

  test("asks for no boundary when the chat is idle, or when OpenCode delivered it already", async () => {
    const { bridge, procs, model, request, parked } = setup()
    await parked([tagged("u1", "go")])
    bridge.requestDelivery(SID, "u2")
    const second = settled(drain((await model().doStream(request([tagged("u1", "go"), withImage("u2", "look")]))).stream))
    await tick()
    bridge.requestDelivery(SID, "u2")
    say(procs[0], "Looking.")
    await tick()
    expect(second.done).toBe(false)
    bridge.disposeAll()
  })

  test("switched to the queue before its boundary: the step goes on", async () => {
    const { bridge, procs, model, request } = setup()
    const first = settled(drain((await model().doStream(request([tagged("u1", "go")]))).stream))
    await tick()
    bridge.requestDelivery(SID, "u2")
    bridge.cancelSteerBoundary(SID, "u2", true)
    say(procs[0], "Working.")
    await tick()
    expect(first.done).toBe(false)
    bridge.disposeAll()
  })

  test("reaches a subagent's chat that only waits for its background work", async () => {
    const { bridge, procs, model, request } = setup({ isSubagentSession: async () => true, lookupSubagentSession: async () => true })
    const key = KEY
    const first = settled(drain((await model().doStream(request([tagged("u1", "go")]))).stream))
    await tick()
    ;(bridge as any).relayTurns.get(key).ctx.subagent = true
    line(procs[0], server)
    say(procs[0], "Waiting for the build.")
    line(procs[0], result("Waiting for the build."))
    await tick(60)
    expect(first.done).toBe(false)
    expect(bridge.steerSession(SID, "u2", "never mind the build")).toBe(true)
    expect(users(procs[0]).at(-1)).toBe("never mind the build")
    await tick()
    expect(first.done).toBe(true)
    bridge.disposeAll()
  })
})

describe("what OpenCode asks while the turn is handed over", () => {
  test("its \"no visible output\" message neither stops the running Claude nor reaches it", async () => {
    const { bridge, procs, killed, model, request } = setup()
    const first = drain((await model().doStream(request([tagged("u1", "go")]))).stream)
    await tick()
    say(procs[0], "Working.")
    await tick()
    expect(bridge.steerSession(SID, "u2", "and this")).toBe(true)
    await first
    const nudged = drain((await model().doStream(request([tagged("u1", "go"), reply("a1", "Working."), tagged("n1", NUDGE)]))).stream)
    await tick()
    expect(killed).toHaveLength(0)
    expect(procs).toHaveLength(1)
    expect(users(procs[0])).toEqual(["go", "and this"])
    say(procs[0], "More.")
    expect(textOf(await nudged)).toBe("More.")
    bridge.disposeAll()
  })

  test("a message that came while parked leaves no boundary behind for the next turn", async () => {
    const { bridge, procs, killed, model, request } = setup({ steerAttachMs: 40 })
    const first = drain((await model().doStream(request([tagged("u1", "go")]))).stream)
    await tick()
    line(procs[0], server)
    await tick()
    // Nothing shown yet: the step can't end for it before Claude's result does.
    expect(bridge.steerSession(SID, "u2", "and this")).toBe(true)
    line(procs[0], result("up"))
    await first
    const next = settled(drain((await model().doStream(request([tagged("u1", "go"), tagged("u2", "and this"), reply("a1", "up"), tagged("u3", "next")]))).stream))
    await tick()
    say(procs[0], "On it.")
    await tick(100)
    expect(next.done).toBe(false)
    expect(killed).toHaveLength(0)
    bridge.disposeAll()
  })
})

describe("messages a turn couldn't pass on", () => {
  test("a slash command waits for the run, not for the background work: it runs on the same process, in the same reply", async () => {
    const { bridge, procs, killed, model, request, detached } = setup()
    const { pending, call } = await detached()
    const step = drain((await model().doStream(request([
      ...userPrompt("go"),
      { role: "assistant", content: [{ type: "tool-call", toolCallId: call.toolCallId, toolName: "subagent", input: {} }], providerOptions: { claude1: { claudeMultiuser: true } } },
      { role: "tool", content: [{ type: "tool-result", toolCallId: call.toolCallId, toolName: "subagent", output: { type: "text", value: "r" } }] },
      tagged("u2", "/context"),
    ]))).stream)
    await pending
    line(procs[0], { type: "system", subtype: "init", session_id: "cs-1" })
    line(procs[0], server)
    say(procs[0], "Done.")
    await tick()
    expect(users(procs[0])).toEqual(["go"])
    line(procs[0], result("Done."))
    await tick(80)
    expect(users(procs[0])).toEqual(["go", "/context"])
    say(procs[0], "Context: 10%")
    line(procs[0], result("Context: 10%"))
    const parts = await step
    expect(textOf(parts)).toBe("Done.Context: 10%")
    expect(parts.filter((p) => p.type === "finish")).toHaveLength(1)
    expect(procs).toHaveLength(1)
    expect(killed).toHaveLength(0)
    bridge.disposeAll()
  })

  test("one held by a compaction when the turn is stopped goes with the next turn, files and all, once", async () => {
    const { bridge, procs, model, request } = setup()
    const first = drain((await model().doStream(request([tagged("u1", "go")]))).stream)
    await tick()
    line(procs[0], { type: "system", subtype: "init", session_id: "cs-1" })
    await tick()
    const turn = (bridge as any).relayTurns.get(KEY)
    turn.steerMessages.push(withImage("u2", "FILTER"))
    bridge.interruptSession(SID)
    await first
    const history = [tagged("u1", "go"), withImage("u2", "FILTER"), reply("a1", "earlier answer"), tagged("u3", "did you miss it?")]
    const second = drain((await model().doStream(request(history))).stream)
    await tick()
    expect(procs).toHaveLength(2)
    expect(users(procs[1])).toHaveLength(1)
    expect(users(procs[1])[0]).toMatch(/FILTER[\s\S]*filter\.png[\s\S]*did you miss it\?/)
    say(procs[1], "Sorry, on it.")
    line(procs[1], result("Sorry, on it."))
    await tick(60)
    exit(procs[1])
    await second
    void drain((await model().doStream(request([...history, reply("a2", "Sorry, on it."), tagged("u4", "thanks")]))).stream)
    await tick()
    expect(users(procs[2])).toEqual(["thanks"])
    bridge.disposeAll()
  })
})

test("a message kept whole goes with its files, though a checkpoint has its text", async () => {
  const { bridge, procs, model, request } = setup()
  const first = drain((await model().doStream(request([tagged("u1", "go")]))).stream)
  await tick()
  line(procs[0], { type: "system", subtype: "init", session_id: "cs-1" })
  await tick()
  ;(bridge as any).relayTurns.get(KEY).steerMessages.push(withImage("u2", "FILTER"))
  bridge.interruptSession(SID)
  await first
  const folded: any = tagged("cp", "<conversation-checkpoint>\nThe following is a summary and serialized record of earlier conversation.\n<summary>digest</summary>\n</conversation-checkpoint>")
  folded.providerOptions.claudeMultiuser.undelivered = { profileId: "claude1", claudeSessionId: "cs-1", messages: [{ id: "u2", text: "FILTER\n[1 attached file(s) not available after the compaction]" }] }
  expect(checkpointUndelivered(folded, "claude1", "cs-1")).toHaveLength(1)
  void drain((await model().doStream(request([folded, tagged("u3", "did you miss it?")]))).stream)
  await tick()
  const given = users(procs[1]).at(-1)!
  expect(given).toMatch(/FILTER[\s\S]*filter\.png[\s\S]*did you miss it\?/)
  expect(given).not.toContain("not available after the compaction")
  bridge.disposeAll()
})

test("a run that ended between two steps still lets the chat go idle", async () => {
  const { bridge, procs, model, request } = setup()
  const first = drain((await model().doStream(request([tagged("u1", "go")]))).stream)
  await tick()
  line(procs[0], server)
  say(procs[0], "Working.")
  await tick()
  expect(bridge.steerSession(SID, "u2", "quick one")).toBe(true)
  await first
  // Claude Code answers before OpenCode's next request comes.
  line(procs[0], result("Both done."))
  await tick(60)
  const second = settled(drain((await model().doStream(request([tagged("u1", "go"), reply("a1", "Working."), tagged("u2", "quick one")]))).stream))
  await tick(120)
  expect(second.done).toBe(true)
  expect((bridge as any).relayTurns.get(KEY)?.parked).toBe(true)
  bridge.disposeAll()
})

describe("/compact sent while Claude Code is in a run of its own", () => {
  async function ownRunThenCompact(extra: Record<string, unknown> = {}, start = true) {
    const env = setup({ compactWaitMs: 60, ...extra })
    const { bridge, procs, model, request } = env
    const first = drain((await model().doStream(request([tagged("u1", "go")]))).stream)
    await tick()
    line(procs[0], { type: "system", subtype: "init", session_id: "cs-1" })
    line(procs[0], server)
    line(procs[0], result("up"))
    await first
    if (start) {
      line(procs[0], { type: "system", subtype: "init", session_id: "cs-1" })
      say(procs[0], "The build finished.")
      await tick()
    }
    const checkpoint: any = { ...tagged("cp1", "<conversation-checkpoint>\nThe following is a summary and serialized record of earlier conversation.\n<summary>digest</summary>\n</conversation-checkpoint>"), id: "cp1", metadata: { [CLAUDE_COMPACTION_METADATA_KEY]: { profileId: "claude1", claudeSessionId: "cs-1" } } }
    const base = [checkpoint, tagged("u2", "next")]
    bridge.annotateOwnedCheckpoint("claude1", SID, base as any)
    const turn = drain((await model().doStream(request(base))).stream)
    await tick()
    expect(users(procs[0]).slice(1)).toEqual(["/compact"])
    return { ...env, turn }
  }

  test("that run's result isn't taken for /compact's, nor its length for a timeout", async () => {
    const { bridge, procs, turn } = await ownRunThenCompact()
    await tick(90)
    line(procs[0], answer("All green."))
    line(procs[0], result("All green."))
    await tick()
    expect(users(procs[0])).toHaveLength(2)
    for (const message of [compacting, boundary, compacted]) line(procs[0], message)
    await tick()
    expect(users(procs[0]).slice(1)).toEqual(["/compact", "next"])
    say(procs[0], "Next done.")
    line(procs[0], result("Next done."))
    const shown = textOf(await turn)
    expect(shown).toContain("Next done.")
    expect(shown).not.toContain("compaction")
    bridge.disposeAll()
  })

  test("nor one that began just before /compact got in", async () => {
    const { bridge, procs, turn } = await ownRunThenCompact({}, false)
    line(procs[0], { type: "system", subtype: "init", session_id: "cs-1" })
    line(procs[0], answer("The build finished."))
    line(procs[0], result("The build finished."))
    await tick()
    expect(users(procs[0])).toHaveLength(2)
    for (const message of [compacting, boundary, compacted]) line(procs[0], message)
    await tick()
    expect(users(procs[0]).at(-1)).toBe("next")
    say(procs[0], "Next done.")
    line(procs[0], result("Next done."))
    expect(textOf(await turn)).not.toContain("compaction")
    bridge.disposeAll()
  })

  test("a compaction that fails is still noticed, and one that never comes still times out", async () => {
    const failed = await ownRunThenCompact()
    line(failed.procs[0], result("The build finished."))
    line(failed.procs[0], compacting)
    line(failed.procs[0], { ...compacted, is_error: true })
    await tick()
    expect(users(failed.procs[0]).at(-1)).toBe("next")
    failed.bridge.disposeAll()
    expect(textOf(await failed.turn)).toContain("could not confirm compaction")
  })

  test("a run whose result never came doesn't hide that /compact failed", async () => {
    const { bridge, procs, turn } = await ownRunThenCompact()
    line(procs[0], compacting)
    line(procs[0], { ...compacted, is_error: true })
    await tick()
    expect(users(procs[0]).at(-1)).toBe("next")
    bridge.disposeAll()
    expect(textOf(await turn)).toContain("could not confirm compaction")
  })

  test("after the run, the wait for /compact is bounded again", async () => {
    const { bridge, procs, turn } = await ownRunThenCompact()
    line(procs[0], result("The build finished."))
    await tick(100)
    expect(users(procs[0]).at(-1)).toBe("next")
    bridge.disposeAll()
    expect(textOf(await turn)).toContain("timed out")
  })

  test("a message sent meanwhile is refused, then delivered and passed on after the compaction", async () => {
    const { bridge, procs, turn, model, request } = await ownRunThenCompact({ compactWaitMs: 5_000 })
    expect(bridge.steerSession(SID, "u3", "D, with B's button")).toBe(false)
    // More of that run: the step can't end for the message before /compact's own message is in.
    say(procs[0], " All green.")
    await tick()
    expect((bridge as any).relayTurns.get(KEY)?.detached).toBe(false)
    line(procs[0], result("The build finished."))
    for (const message of [compacting, boundary, compacted]) line(procs[0], message)
    await tick()
    say(procs[0], "First this.")
    expect((await turn).at(-1)).toMatchObject({ finishReason: { raw: "steer" } })
    const after = drain((await model().doStream(request([tagged("u2", "next"), reply("a1", "The build finished."), tagged("u3", "D, with B's button")]))).stream)
    await tick()
    expect(users(procs[0]).slice(-2)).toEqual(["next", "D, with B's button"])
    say(procs[0], "D it is.")
    line(procs[0], result("D it is."))
    expect(textOf(await after)).toBe("First this.D it is.")
    bridge.disposeAll()
  })
})
