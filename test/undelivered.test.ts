// Messages Claude Code was never given must not be lost: several that arrive together, ones the
// plugin answered locally (a usage limit), and ones a compaction summarized while this process
// lost its records (a restart). Reproduces a real chat where four finished subagents' results
// never reached Claude, so it reported them as still running for an hour.
import { capturePrompt } from "./fake-stdin.js"
import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { EventEmitter } from "node:events"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { PassThrough } from "node:stream"
import {
  BACKGROUND_WAKE_TEXT,
  CLAUDE_COMPACTION_METADATA_KEY,
  CLAUDE_UNDELIVERED_METADATA_KEY,
  ClaudeBridgeManager,
  buildCompactionSummary,
  undeliveredForClaude,
  undeliveredRecord,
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

let root: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "claude-undelivered-"))
  mkdirSync(join(root, ".claude1"))
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

function makeBridge(extra: Record<string, unknown> = {}) {
  const spawns: string[][] = []
  const procs: any[] = []
  const bridge = new ClaudeBridgeManager({
    homeDir: root,
    cwd: root,
    platform: "linux",
    execFileFn: (() => {}) as any,
    spawnFn: ((_cmd: string, args: string[]) => {
      const proc = capturePrompt(makeFakeProc(), args)
      spawns.push(args)
      procs.push(proc)
      return proc
    }) as any,
    ...extra,
  })
  return { bridge, spawns, procs }
}

/** A user message as OpenCode's context hook tags it (its message ID). */
const user = (id: string, text: string) => ({
  id,
  role: "user",
  content: [{ type: "text", text }],
  providerOptions: { claudeMultiuser: { messageId: id } },
})
const reply = (text: string) => ({ role: "assistant", content: [{ type: "text", text, providerMetadata: { claude1: { claudeMultiuser: true } } }] })
/** The plugin's own usage-limit reply: a local notice, not something Claude said. */
const limitNotice = () => ({
  role: "assistant",
  content: [{ type: "text", text: "claude1: 5-hour limit reached, resets 12am (in 30m). Switch to another Claude profile to continue." }],
})
const otherModel = (text: string) => ({ role: "assistant", content: [{ type: "text", text, providerMetadata: { openai: {} } }] })
const result = (id: string, what: string) => `<background-result kind="subagent" sessionID="${id}" state="completed" description="${what}">done</background-result>`
const promptOf = (args: string[]) => args[args.indexOf("-p") + 1]

/** A first turn, so the chat has a Claude session ("cs-1") to resume. */
async function firstTurn(bridge: ClaudeBridgeManager, procs: any[], sessionID: string) {
  const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
  const headers = { "x-opencode-session-id": sessionID }
  const first = await lm.doStream({ headers, prompt: [user("u0", "start the waves")] } as any)
  line(procs[0], { type: "system", subtype: "init", session_id: "cs-1" })
  line(procs[0], { type: "result", result: "started" })
  exit(procs[0])
  await readAll(first.stream)
  return { lm, headers }
}

async function turn(lm: any, headers: any, procs: any[], prompt: any[]) {
  const response = await lm.doStream({ headers, prompt } as any)
  const proc = procs.at(-1)
  line(proc, { type: "result", result: "ok" })
  exit(proc)
  return readAll(response.stream)
}

describe("what Claude Code hasn't been given", () => {
  test("since Claude's last real reply; a local notice is not one; given, wake-ups and plugin commands are left out", () => {
    const messages = [
      user("u0", "start"), reply("started"),
      user("u1", result("ses_a", "A")), limitNotice(),
      user("u2", result("ses_b", "B")), user("w", BACKGROUND_WAKE_TEXT), user("c", "/chrome on"),
      user("u3", "status?"),
    ]
    const given = new Set(["u2"])
    expect(undeliveredForClaude(messages, "claude1", (id) => given.has(id)).map((m) => m.id)).toEqual(["u1", "u3"])
  })

  test("nothing when another model answered since (that turn hands off instead)", () => {
    const messages = [user("u0", "start"), reply("started"), user("u1", "a"), otherModel("from GPT"), user("u2", "b")]
    expect(undeliveredForClaude(messages, "claude1", () => false)).toEqual([])
  })
})

describe("a resumed turn gives Claude every message it hasn't had", () => {
  test("results answered by local notices (usage limit) all reach Claude with the next message, in order", async () => {
    const { bridge, spawns, procs } = makeBridge()
    const sessionID = "s-limit"
    try {
      const { lm, headers } = await firstTurn(bridge, procs, sessionID)
      // As in the real chat: while the profile was at its limit, results woke the chat and each
      // wake was answered with the limit notice; five arrived in the same second.
      const prompt = [
        user("u0", "start the waves"), reply("started"),
        user("u1", result("ses_fiat", "Fix Fiat")), limitNotice(),
        user("u2", result("ses_legacy", "Re-check legacy-live")),
        user("u3", result("ses_volvo", "Review Volvo")),
        user("u4", result("ses_bmw", "Review BMW")), limitNotice(),
        user("u5", "Status?"),
      ]
      await turn(lm, headers, procs, prompt)
      const sent = promptOf(spawns[1])
      expect(spawns[1][spawns[1].indexOf("--resume") + 1]).toBe("cs-1")
      for (const text of ["Fix Fiat", "Re-check legacy-live", "Review Volvo", "Review BMW", "Status?"]) expect(sent).toContain(text)
      expect(sent.indexOf("Fix Fiat")).toBeLessThan(sent.indexOf("Review BMW"))
      expect(sent.indexOf("Review BMW")).toBeLessThan(sent.indexOf("Status?"))
    } finally {
      bridge.disposeAll()
    }
  })

  test("nothing is given twice, also after a restart (the record is kept on disk)", async () => {
    const { bridge, spawns, procs } = makeBridge()
    const sessionID = "s-once"
    const base = [user("u0", "start the waves"), reply("started"), user("u1", result("ses_a", "Wave A")), limitNotice(), user("u2", "Status?")]
    try {
      const { lm, headers } = await firstTurn(bridge, procs, sessionID)
      await turn(lm, headers, procs, base)
      expect(promptOf(spawns[1])).toContain("Wave A")
    } finally {
      bridge.disposeAll()
    }
    expect(existsSync(join(root, ".claude1", "opencode-delivered.json"))).toBe(true)
    expect(JSON.parse(readFileSync(join(root, ".claude1", "opencode-delivered.json"), "utf8"))[sessionID]).toEqual(expect.arrayContaining(["u1", "u2"]))
    // A new plugin instance (a service restart): the next turn sends only the new message.
    const after = makeBridge()
    try {
      const lm = after.bridge.createLanguageModel("claude1", "claude-opus-5-5")
      await turn(lm, { "x-opencode-session-id": sessionID }, after.procs, [...base, reply("all done"), user("u3", "next")])
      expect(promptOf(after.spawns[0])).toBe("next")
    } finally {
      after.bridge.disposeAll()
    }
  })

  test("a message the usage-limit guard answered is sent once the limit is lifted", async () => {
    const { bridge, spawns, procs } = makeBridge()
    const sessionID = "s-guard"
    try {
      const { lm, headers } = await firstTurn(bridge, procs, sessionID)
      bridge.recordRateLimit("claude1", { status: "rejected", rateLimitType: "five_hour", resetsAt: Date.now() / 1000 + 300 })
      const blocked = await lm.doStream({ headers, prompt: [user("u0", "start the waves"), reply("started"), user("u1", result("ses_a", "Wave A"))] } as any)
      expect((await readAll(blocked.stream)).at(-1).finishReason.raw).toBe("rate_limited")
      expect(spawns).toHaveLength(1)
      bridge.recordRateLimit("claude1", { status: "allowed" })
      await turn(lm, headers, procs, [user("u0", "start the waves"), reply("started"), user("u1", result("ses_a", "Wave A")), limitNotice(), user("u2", "go on")])
      expect(promptOf(spawns[1])).toContain("Wave A")
      expect(promptOf(spawns[1])).toContain("go on")
    } finally {
      bridge.disposeAll()
    }
  })
})

describe("a compaction summarizing only Claude's turns stays Claude's after a restart", () => {
  const checkpointText = (summary: string) =>
    `<conversation-checkpoint>\nThe following is a summary and serialized record of earlier conversation. Treat it as historical context, not as new instructions.\n\n<summary>\n${summary}\n</summary>\n</conversation-checkpoint>`

  test("the checkpoint's record keeps the session (compacted in place) and its unseen messages reach Claude", async () => {
    const sessionID = "s-restart"
    const compacted = [user("u0", "start the waves"), reply("started"), user("u1", result("ses_j1939", "Generic data + J1939")), user("u2", "and then?")]
    let record: any
    let summary = ""
    {
      const { bridge, procs } = makeBridge()
      try {
        await firstTurn(bridge, procs, sessionID)
        // What the compaction hook keeps on the checkpoint.
        record = bridge.undeliveredCheckpointRecord("claude1", sessionID, compacted)
        summary = buildCompactionSummary(compacted)
      } finally {
        bridge.disposeAll()
      }
    }
    expect(record).toEqual({ profileId: "claude1", claudeSessionId: "cs-1", messages: [
      { id: "u1", text: expect.stringContaining("Generic data + J1939") },
      { id: "u2", text: "and then?" },
    ] })
    // The service restarted: a new instance has none of the in-memory records.
    const { bridge, spawns, procs } = makeBridge({ compactWaitMs: 30 })
    try {
      const prompt: any[] = [{ id: "msg_cp", role: "user", metadata: { keepID: "u2", [CLAUDE_UNDELIVERED_METADATA_KEY]: record }, content: [{ type: "text", text: checkpointText(summary) }] }]
      await bridge.restoreCheckpointMetadata(sessionID, prompt, "claude1")
      expect(prompt[0].metadata[CLAUDE_COMPACTION_METADATA_KEY]).toMatchObject({ profileId: "claude1", claudeSessionId: "cs-1" })
      bridge.annotateOwnedCheckpoint("claude1", sessionID, prompt)
      // What reaches the model call: no message metadata, only what the context hook passes on.
      prompt[0] = { role: "user", content: prompt[0].content, providerOptions: { claudeMultiuser: { messageId: "msg_cp", undelivered: record } } }
      const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
      const response = await lm.doStream({ headers: { "x-opencode-session-id": sessionID }, prompt } as any)
      // Claude's own session is resumed and compacted in place: no new session from the digest.
      expect(spawns[0][spawns[0].indexOf("--resume") + 1]).toBe("cs-1")
      expect(promptOf(spawns[0])).toBe("/compact")
      const writes: string[] = []
      procs[0].stdin.write = (data: string) => writes.push(JSON.parse(data).message.content)
      line(procs[0], { type: "system", subtype: "compact_boundary", compact_metadata: { trigger: "manual", post_tokens: 1000 } })
      line(procs[0], { type: "result", usage: { input_tokens: 0 } })
      expect(writes).toHaveLength(1)
      // The messages themselves, in order, and not the digest: Claude has its own conversation.
      expect(writes[0]).toContain("Generic data + J1939")
      expect(writes[0].indexOf("Generic data + J1939")).toBeLessThan(writes[0].indexOf("and then?"))
      expect(writes[0]).not.toContain("<conversation-checkpoint>")
      line(procs[0], { type: "result", result: "ok" })
      exit(procs[0])
      await readAll(response.stream)
    } finally {
      bridge.disposeAll()
    }
  })

  test("not after a reset (another Claude session), and never when another model's turn was summarized", async () => {
    const sessionID = "s-reset"
    const { bridge, procs } = makeBridge()
    try {
      await firstTurn(bridge, procs, sessionID)
      expect(bridge.undeliveredCheckpointRecord("claude1", sessionID, [user("u0", "a"), reply("b"), user("u1", "c"), otherModel("d")])).toBeUndefined()
      const record = { profileId: "claude1", claudeSessionId: "cs-old", messages: [] }
      const prompt: any[] = [{ id: "msg_cp", role: "user", metadata: { [CLAUDE_UNDELIVERED_METADATA_KEY]: record }, content: [{ type: "text", text: checkpointText("digest") }] }]
      await bridge.restoreCheckpointMetadata(sessionID, prompt, "claude1")
      expect(prompt[0].metadata[CLAUDE_COMPACTION_METADATA_KEY]).toBeUndefined()
    } finally {
      bridge.disposeAll()
    }
  })
})

describe("recorded as given only once Claude Code has it", () => {
  test("a turn that fails before its message is written leaves it for the next turn", async () => {
    let fail = false
    const spawns: string[][] = []
    const procs: any[] = []
    const bridge = new ClaudeBridgeManager({
      homeDir: root, cwd: root, platform: "linux", execFileFn: (() => {}) as any,
      spawnFn: ((_cmd: string, args: string[]) => {
        if (fail) throw new Error("spawn EPERM")
        const proc = capturePrompt(makeFakeProc(), args)
        spawns.push(args)
        procs.push(proc)
        return proc
      }) as any,
    })
    const sessionID = "s-fail"
    try {
      const { lm, headers } = await firstTurn(bridge, procs, sessionID)
      fail = true
      const failed = await lm.doStream({ headers, prompt: [user("u0", "start the waves"), reply("started"), user("u1", result("ses_a", "Wave A"))] } as any)
      expect((await readAll(failed.stream)).some((part) => part.type === "error")).toBe(true)
      expect(bridge.givenToClaude("claude1", sessionID).has("u1")).toBe(false)
      fail = false
      await turn(lm, headers, procs, [user("u0", "start the waves"), reply("started"), user("u1", result("ses_a", "Wave A")), user("u2", "go on")])
      expect(promptOf(spawns[1])).toContain("Wave A")
      expect(promptOf(spawns[1])).toContain("go on")
      expect(bridge.givenToClaude("claude1", sessionID).has("u1")).toBe(true)
    } finally {
      bridge.disposeAll()
    }
  })

  test("a message Claude Code already had isn't sent again with the next one (after a restart too)", async () => {
    const sessionID = "s-tail"
    {
      const { bridge, procs } = makeBridge()
      try {
        const { lm, headers } = await firstTurn(bridge, procs, sessionID)
        await turn(lm, headers, procs, [user("u0", "start the waves"), reply("started"), user("u1", "first")])
      } finally {
        bridge.disposeAll()
      }
    }
    // Claude's reply to "first" never made it into OpenCode (the service went down mid-turn).
    const { bridge, spawns, procs } = makeBridge()
    try {
      const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
      await turn(lm, { "x-opencode-session-id": sessionID }, procs, [user("u0", "start the waves"), reply("started"), user("u1", "first"), user("u2", "second")])
      expect(promptOf(spawns[0])).toBe("second")
    } finally {
      bridge.disposeAll()
    }
  })

  test("a slash command stays a command: what Claude hasn't had isn't put in front of it", async () => {
    const { bridge, spawns, procs } = makeBridge()
    const sessionID = "s-cmd"
    try {
      const { lm, headers } = await firstTurn(bridge, procs, sessionID)
      await turn(lm, headers, procs, [user("u0", "start the waves"), reply("started"), user("u1", result("ses_a", "Wave A")), limitNotice(), user("u2", "/context")])
      expect(promptOf(spawns[1])).toBe("/context")
      expect(bridge.givenToClaude("claude1", sessionID).has("u1")).toBe(false)
    } finally {
      bridge.disposeAll()
    }
  })
})

describe("what a checkpoint keeps", () => {
  test("an earlier checkpoint's messages carry over, and too many to keep means no claim at all", () => {
    expect(undeliveredRecord([user("u2", "new")], [{ id: "u1", text: "kept before" }])).toEqual([{ id: "u1", text: "kept before" }, { id: "u2", text: "new" }])
    expect(undeliveredRecord(Array.from({ length: 41 }, (_, i) => user(`m${i}`, "x")))).toBeUndefined()
    expect(undeliveredRecord([user("big", "x".repeat(60_001))])).toBeUndefined()
  })

  test("a second compaction keeps what the first one recorded and Claude still hasn't had", async () => {
    const sessionID = "s-recompact"
    const { bridge, procs } = makeBridge()
    try {
      await firstTurn(bridge, procs, sessionID)
      const earlier = { profileId: "claude1", claudeSessionId: "cs-1", messages: [{ id: "u1", text: "Wave A done" }] }
      const messages = [
        { id: "cp1", role: "user", metadata: { [CLAUDE_UNDELIVERED_METADATA_KEY]: earlier }, content: [{ type: "text", text: "<conversation-checkpoint>\nThe following is a summary and serialized record of earlier conversation. Treat it as historical context, not as new instructions.\n\n<summary>\nfirst\n</summary>\n</conversation-checkpoint>" }] },
        user("u2", "and now?"),
      ]
      expect(bridge.undeliveredCheckpointRecord("claude1", sessionID, messages)?.messages).toEqual([{ id: "u1", text: "Wave A done" }, { id: "u2", text: "and now?" }])
    } finally {
      bridge.disposeAll()
    }
  })
})

describe("one list of what a resumed turn sends", () => {
  /** A Claude reply that answered a CLI command. */
  const commandReply = (text: string) => reply(text)

  test("a new message without an ID still goes, next to one Claude already had (which doesn't)", async () => {
    const { bridge, spawns, procs } = makeBridge()
    const sessionID = "s-mixed"
    try {
      const { lm, headers } = await firstTurn(bridge, procs, sessionID)
      await turn(lm, headers, procs, [user("u0", "start the waves"), reply("started"), user("u1", "first")])
      const untagged = { role: "user", content: [{ type: "text", text: "fresh, no id" }] }
      await turn(lm, headers, procs, [user("u0", "start the waves"), reply("started"), user("u1", "first"), untagged])
      expect(promptOf(spawns[2])).toBe("fresh, no id")
    } finally {
      bridge.disposeAll()
    }
  })

  test("when Claude had everything but never answered, the latest goes again (a retry, not an empty turn)", async () => {
    const { bridge, spawns, procs } = makeBridge()
    const sessionID = "s-retry"
    try {
      const { lm, headers } = await firstTurn(bridge, procs, sessionID)
      const prompt = [user("u0", "start the waves"), reply("started"), user("u1", "first")]
      await turn(lm, headers, procs, prompt)
      await turn(lm, headers, procs, prompt)
      expect(promptOf(spawns[2])).toBe("first")
    } finally {
      bridge.disposeAll()
    }
  })

  test("what waited behind a command is sent after Claude answers the command", async () => {
    const { bridge, spawns, procs } = makeBridge()
    const sessionID = "s-after-cmd"
    try {
      const { lm, headers } = await firstTurn(bridge, procs, sessionID)
      const before = [user("u0", "start the waves"), reply("started"), user("u1", result("ses_a", "Wave A")), limitNotice(), user("u2", "/context")]
      await turn(lm, headers, procs, before)
      expect(promptOf(spawns[1])).toBe("/context")
      await turn(lm, headers, procs, [...before, commandReply("Context: 40% used"), user("u3", "go on")])
      expect(promptOf(spawns[2])).toContain("Wave A")
      expect(promptOf(spawns[2])).toContain("go on")
    } finally {
      bridge.disposeAll()
    }
  })

  test("however many commands Claude answers in between", () => {
    const messages: any[] = [user("u0", "start"), reply("started"), user("u1", result("ses_a", "Wave A")), limitNotice()]
    for (let i = 0; i < 8; i++) messages.push(user(`c${i}`, "/context"), commandReply("Context: 40% used"))
    messages.push(user("u9", "go on"))
    const given = new Set(Array.from({ length: 8 }, (_, i) => `c${i}`))
    expect(undeliveredForClaude(messages, "claude1", (id) => given.has(id)).map((m) => m.id ?? m.providerOptions?.claudeMultiuser?.messageId)).toEqual(["u1", "u9"])
  })

  test("a command after a message in the same request runs alone; the message goes next turn", async () => {
    const { bridge, spawns, procs } = makeBridge()
    const sessionID = "s-batch-cmd"
    try {
      const { lm, headers } = await firstTurn(bridge, procs, sessionID)
      const prompt = [user("u0", "start the waves"), reply("started"), user("u1", "ordinary message"), user("u2", "/context")]
      await turn(lm, headers, procs, prompt)
      expect(promptOf(spawns[1])).toBe("/context")
      await turn(lm, headers, procs, [...prompt, commandReply("Context: 40% used"), user("u3", "thanks")])
      expect(promptOf(spawns[2])).toContain("ordinary message")
      expect(promptOf(spawns[2])).toContain("thanks")
    } finally {
      bridge.disposeAll()
    }
  })

  test("a message starting with a path is not a command", async () => {
    const { bridge, spawns, procs } = makeBridge()
    const sessionID = "s-path"
    try {
      const { lm, headers } = await firstTurn(bridge, procs, sessionID)
      await turn(lm, headers, procs, [user("u0", "start the waves"), reply("started"), user("u1", "/tmp/report.txt has the results"), limitNotice(), user("u2", "read it")])
      expect(promptOf(spawns[1])).toContain("/tmp/report.txt has the results")
      expect(promptOf(spawns[1])).toContain("read it")
    } finally {
      bridge.disposeAll()
    }
  })
})

describe("a message sent into a running turn", () => {
  test("whose write fails after all is sent by the next request, not taken as delivered", async () => {
    const { bridge, spawns, procs } = makeBridge()
    const sessionID = "s-steer-fail"
    const headers = { "x-opencode-session-id": sessionID }
    try {
      const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
      const first = await lm.doStream({ headers, prompt: [user("u0", "start the waves")] } as any)
      const proc = procs[0]
      const parts = readAll(first.stream)
      line(proc, { type: "system", subtype: "init", session_id: "cs-1" })
      line(proc, { type: "assistant", message: { content: [{ type: "tool_use", id: "toolu_1", name: "Bash", input: {} }] } })
      // The pipe takes the write, then reports it failed (the process is going away).
      proc.stdin.write = (_data: string, _enc: string, done?: (err?: Error | null) => void) => {
        queueMicrotask(() => done?.(Object.assign(new Error("write EPIPE"), { code: "EPIPE" })))
        return true
      }
      expect(bridge.steerSession(sessionID, "u1", "the steered result")).toBe(true)
      await new Promise((resolve) => setTimeout(resolve, 5))
      expect(bridge.givenToClaude("claude1", sessionID).has("u1")).toBe(false)
      exit(proc, 1)
      await parts
      await turn(lm, headers, procs, [user("u0", "start the waves"), user("u1", "the steered result")])
      expect(spawns).toHaveLength(2)
      expect(promptOf(spawns[1])).toBe("the steered result")
    } finally {
      bridge.disposeAll()
    }
  })
})
