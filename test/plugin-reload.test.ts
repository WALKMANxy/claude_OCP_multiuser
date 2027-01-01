import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test"
import { EventEmitter } from "node:events"
import * as fs from "node:fs"
import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { PassThrough } from "node:stream"
import { BACKGROUND_WAKE_TEXT, CLAUDE_COMPACTION_METADATA_KEY, CLAUDE_UNDELIVERED_METADATA_KEY, ClaudeBridgeManager } from "../src/claude-bridge.js"
import plugin from "../src/index.js"
import { restoreMessageTags } from "../src/bridge-shared.js"
import { resolveRegistryPath, writeRegistryAtomic } from "../src/registry.js"
import { ClaudeMultiuserRpc } from "../src/rpc.js"
import { createClaudeUsageFetcher } from "../src/usage.js"

/** A message from the context hook as doStream reads it: its tag marker back on the message. */
const untagged = (message: any): any => restoreMessageTags([message] as any)[0]

function makeFakeProc(pid = 6100) {
  const proc = new EventEmitter() as any
  proc.pid = pid
  proc.exitCode = null
  proc.signalCode = null
  proc.killed = false
  proc.stdinChunks = [] as string[]
  proc.stdin = new PassThrough()
  proc.stdin.on("data", (chunk: Buffer | string) => {
    proc.stdinChunks.push(typeof chunk === "string" ? chunk : chunk.toString("utf8"))
  })
  proc.stdout = new PassThrough()
  proc.stderr = new PassThrough()
  proc.kill = (sig = "SIGTERM") => {
    proc.killed = true
    proc.signalCode = sig
    return true
  }
  return proc
}

function createHarness(options: {
  readonly homeDir: string
  readonly extraOptions?: Record<string, unknown>
  readonly omitRpcEvents?: boolean
}) {
  const timeline: string[] = []
  const providers = new Map<string, any>()
  const transforms: Array<(editor: any) => void> = []
  const emittedEvents: Array<{ name: string; data: any }> = []
  const activeHooks = new Map<
    string,
    { kind: string; name: string; providerID?: string; fn: (input: any) => any }
  >()
  let reloadCount = 0
  let hookSeq = 0
  let registeredHandlers: Record<string, (input: any, ctx?: any) => Promise<any>> = {}

  const editor = {
    list: () =>
      [...providers.values()].map((entry) => ({
        provider: entry.info,
        models: new Map(entry.models.map((m: any) => [m.id, m])),
      })),
    get: (id: string) => {
      const entry = providers.get(id)
      if (!entry) return undefined
      return {
        provider: entry.info,
        models: new Map(entry.models.map((m: any) => [m.id, m])),
      }
    },
    add: (entry: any) => {
      providers.set(entry.info.id, entry)
    },
    update: () => {},
    remove: (id: string) => {
      providers.delete(id)
    },
    models: { set: () => {}, update: () => {}, remove: () => {} },
  }

  const mockCtx: any = {
    location: { directory: options.homeDir },
    options: {
      homeDir: options.homeDir,
      // Never a real Claude Code: the model list is the fallback unless a test gives one.
      modelCatalogRunner: async () => undefined,
      ...(options.extraOptions ?? {}),
    },
    provider: {
      transform: async (cb: (e: any) => void) => {
        transforms.push(cb)
        cb(editor)
        return { dispose: async () => {} }
      },
      reload: async () => {
        reloadCount += 1
        timeline.push("provider.reload")
        providers.clear()
        for (const cb of transforms) {
          cb(editor)
        }
      },
    },
    aisdk: {
      hook: async (name: string, fn: any, opts?: { providerID?: string }) => {
        const key = `aisdk:${++hookSeq}:${name}:${opts?.providerID ?? "*"}`
        activeHooks.set(key, { kind: "aisdk", name, providerID: opts?.providerID, fn })
        timeline.push(`aisdk.hook:add:${name}:${opts?.providerID ?? "*"}`)
        return {
          dispose: async () => {
            activeHooks.delete(key)
            timeline.push(`aisdk.hook:dispose:${name}:${opts?.providerID ?? "*"}`)
          },
        }
      },
    },
    session: {
      hook: async (name: string, fn: any, opts?: { providerID?: string }) => {
        const key = `session:${++hookSeq}:${name}:${opts?.providerID ?? "*"}`
        activeHooks.set(key, { kind: "session", name, providerID: opts?.providerID, fn })
        timeline.push(`session.hook:add:${name}:${opts?.providerID ?? "*"}`)
        return {
          dispose: async () => {
            activeHooks.delete(key)
            timeline.push(`session.hook:dispose:${name}:${opts?.providerID ?? "*"}`)
          },
        }
      },
    },
    rpc: {
      register: async (def: any, handlers: any) => {
        expect(def).toBe(ClaudeMultiuserRpc)
        registeredHandlers = handlers
        if (options.omitRpcEvents) {
          return { dispose: async () => {} }
        }
        return {
          dispose: async () => {},
          events: {
            emit: async (name: string, data: any) => {
              emittedEvents.push({ name, data })
              if (name === "profilesChanged") {
                timeline.push(`event:profilesChanged:${data.reason}:${data.profileId}`)
              } else {
                timeline.push(`event:${name}:${data.profileId}`)
              }
            },
          },
        }
      },
    },
    event: {
      subscribe: async function* () {},
    },
  }

  return {
    mockCtx,
    timeline,
    providers,
    emittedEvents,
    activeHooks,
    getReloadCount: () => reloadCount,
    getHandlers: () => registeredHandlers,
  }
}

let tempRoot: string

beforeEach(() => {
  tempRoot = mkdtempSync(join(tmpdir(), "claude-multiuser-reload-"))
})

afterEach(() => {
  rmSync(tempRoot, { recursive: true, force: true })
})

describe("plugin hot-reload & RPC lifecycle", () => {
  test("OpenCode compacts its copy between two steps when Claude Code did, and other models get Claude's summary", async () => {
    const added = spyOn(ClaudeBridgeManager.prototype, "addClaudeSummary").mockImplementation(async (_sessionID, messages) => {
      messages[0] = { ...messages[0], content: [{ type: "text", text: "with Claude's summary" }] }
    })
    const harness = createHarness({ homeDir: tempRoot })
    const compacts: any[] = []
    harness.mockCtx.session.compact = async (input: any) => void compacts.push(input)
    let bridge: any
    const follow = spyOn(ClaudeBridgeManager.prototype, "getProfiles").mockImplementation(function (this: any) { bridge = this; return this.profileList })
    const cleanup = await plugin.setup(harness.mockCtx)
    try {
      const hook = [...harness.activeHooks.values()].find((item) => item.name === "context")!.fn
      const input = { sessionID: "chat", model: { providerID: "openai", id: "gpt" }, tools: {}, messages: [{ id: "m", role: "user", content: [{ type: "text", text: "checkpoint" }] }] }
      await hook(input)
      expect(added.mock.calls[0]?.[2]).toBe("openai")
      expect(input.messages[0].content[0].text).toBe("with Claude's summary")
      bridge.followCompaction({ id: "claude1", configDir: tempRoot }, "chat", {})
      expect(compacts).toEqual([{ sessionID: "chat", delivery: "steer" }])
    } finally {
      added.mockRestore()
      follow.mockRestore()
      await cleanup?.()
    }
  })

  test("a tool's answer is kept when it ends: a compaction can hide it from the next request", async () => {
    const kept = spyOn(ClaudeBridgeManager.prototype, "captureToolResults")
    const harness = createHarness({ homeDir: tempRoot })
    const hooks = new Map<string, any>()
    harness.mockCtx.tool = {
      transform: async () => ({ dispose: async () => {} }),
      hook: async (name: string, fn: any) => { hooks.set(name, fn); return { dispose: async () => { hooks.delete(name) } } },
    }
    const cleanup = await plugin.setup(harness.mockCtx)
    try {
      hooks.get("execute.after")({ tool: "question", sessionID: "chat", id: "call-1", status: "completed", result: { output: "yes" } })
      expect(kept.mock.calls).toEqual([["chat", [{ content: [{ type: "tool", id: "call-1", state: { status: "completed", content: [{ type: "text", text: "yes" }] } }] }]]] as any)
    } finally {
      kept.mockRestore()
      await cleanup?.()
    }
    expect(hooks.size).toBe(0)
  })

  test("recovers a matching applied checkpoint's ownership when the context wrapper omits it", async () => {
    const harness = createHarness({ homeDir: tempRoot })
    let storedSummary = "speculative digest"
    harness.mockCtx.session.context = async () => [{
      type: "compaction", id: "stored-checkpoint", status: "completed", summary: storedSummary,
      metadata: { [CLAUDE_COMPACTION_METADATA_KEY]: { profileId: "claude1", claudeSessionId: "cs-1" } },
    }]
    const cleanup = await plugin.setup(harness.mockCtx)
    try {
      const hook = [...harness.activeHooks.values()].find((item) => item.name === "context")!.fn
      const prompt = () => ({
        sessionID: "test-checkpoint", model: harness.providers.get("claude1").models[0], tools: {}, messages: [{
          id: "request-wrapper", role: "user", content: [{
            type: "text", text: "<conversation-checkpoint>\nThe following is a summary and serialized record of earlier conversation.\n<summary>applied digest</summary>\n</conversation-checkpoint>",
          }],
        }],
      })
      const mismatch = prompt()
      await hook(mismatch)
      expect(untagged(mismatch.messages[0]).content.at(-1)?.text).toContain("claude-foreign-checkpoint:")
      storedSummary = "applied digest"
      const match = prompt()
      await hook(match)
      expect(untagged(match.messages[0]).content.at(-1)?.text).toContain("claude-own-checkpoint:")
    } finally {
      await cleanup?.()
    }
  })

  test("OpenCode keeps only its keepID as metadata: the plugin's own record makes the checkpoint its own", async () => {
    const owner = spyOn(ClaudeBridgeManager.prototype, "checkpointOwner").mockReturnValue({ profileId: "claude1", claudeSessionId: "cs-1" })
    // The profile's folder, where the plugin keeps its per-chat records.
    mkdirSync(join(tempRoot, ".claude1"), { recursive: true })
    const harness = createHarness({ homeDir: tempRoot })
    // The stored compaction event, as OpenCode keeps it: its own keepID, not the hook's metadata.
    let stored: any[] = []
    harness.mockCtx.session.context = async () => stored
    const cleanup = await plugin.setup(harness.mockCtx)
    // As OpenCode 2 sends it (checked live): the kept messages are folded into the checkpoint as
    // recent context, and no message follows the checkpoint.
    const wrapperText = (text: string) =>
      `<conversation-checkpoint>\nThe following is a summary and serialized record of earlier conversation. Treat it as historical context, not as new instructions.\n\n<summary>\n${text}\n</summary>\n\n<recent-context>\n[User]: what is the code word?\n</recent-context>\n</conversation-checkpoint>`
    try {
      const hook = (name: string) => [...harness.activeHooks.values()].find((item) => item.name === name)!.fn
      const model = harness.providers.get("claude1").models[0]
      const reply = { id: "a1", role: "assistant", content: [{ type: "text", text: "ready", providerMetadata: { claude1: { claudeMultiuser: true } } }] }
      const pendingMessage = { id: "msg_u2", role: "user", content: [{ type: "text", text: "what is the code word?" }] }
      // The hook gets the new message that triggered the compaction too (OpenCode's keepID).
      const compaction: any = { sessionID: "kept-tail", model, messages: [{ id: "u1", role: "user", content: [{ type: "text", text: "remember OTTER" }] }, reply, pendingMessage] }
      await hook("compaction")(compaction)
      const summary = compaction.result.summary
      stored = [{ type: "compaction", id: "msg_cp", status: "completed", summary, metadata: { keepID: "msg_u2" } }]
      const wrapper = (text: string) => ({ id: "msg_cp", role: "user", metadata: { keepID: "msg_u2", recent: "[User]: what is the code word?" }, content: [{ type: "text", text: wrapperText(text) }] })
      const context: any = { sessionID: "kept-tail", model, tools: {}, messages: [wrapper(summary)] }
      await hook("context")(context)
      expect(untagged(context.messages[0]).content.at(-1)?.text).toContain("claude-own-checkpoint:")
      // The new message is put back after the checkpoint, so Claude gets it as the turn's input.
      expect(context.messages.map((m: any) => m.id)).toEqual(["msg_cp", "msg_u2"])
      expect(context.messages[1].content[0].text).toBe("what is the code word?")
      // A summary the plugin never made as its own stays foreign.
      const other: any = { sessionID: "kept-tail", model, tools: {}, messages: [wrapper("another model's summary")] }
      await hook("context")(other)
      expect(untagged(other.messages[0]).content.at(-1)?.text).toContain("claude-foreign-checkpoint:")
      expect(other.messages).toHaveLength(1)
    } finally {
      owner.mockRestore()
      await cleanup?.()
    }
  })

  test("a restart between the compaction and the next request keeps the checkpoint Claude's own (no handoff)", async () => {
    // Real case: the service restarted, OpenCode compacted when a subagent's result came in, and the
    // next turn started a new Claude session from the digest: the orchestrator lost its context.
    mkdirSync(join(tempRoot, ".claude1"), { recursive: true })
    fs.writeFileSync(join(tempRoot, ".claude1", "opencode-sessions.json"), JSON.stringify({ "restart-chat": "cs-1" }))
    const mine = { providerMetadata: { claude1: { claudeMultiuser: true } } }
    const compaction: any = {
      sessionID: "restart-chat", messages: [
        { id: "u1", role: "user", content: [{ type: "text", text: "run the waves" }] },
        { id: "a1", role: "assistant", content: [{ type: "text", text: "12 agents started", ...mine }] },
        { id: "u2", role: "user", content: [{ type: "text", text: "<background-result kind=\"subagent\" sessionID=\"ses_x\" state=\"completed\" description=\"Review BMW\">HOLD</background-result>" }] },
      ],
    }
    {
      const harness = createHarness({ homeDir: tempRoot })
      harness.mockCtx.session.context = async () => []
      const cleanup = await plugin.setup(harness.mockCtx)
      try {
        compaction.model = harness.providers.get("claude1").models[0]
        await [...harness.activeHooks.values()].find((item) => item.name === "compaction")!.fn(compaction)
      } finally {
        await cleanup?.()
      }
    }
    const record = compaction.result.metadata?.[CLAUDE_UNDELIVERED_METADATA_KEY]
    expect(record).toEqual({ profileId: "claude1", claudeSessionId: "cs-1", messages: [{ id: "u2", text: expect.stringContaining("Review BMW") }] })
    // A new plugin instance: none of the previous one's in-memory records.
    const harness = createHarness({ homeDir: tempRoot })
    harness.mockCtx.session.context = async () => []
    const cleanup = await plugin.setup(harness.mockCtx)
    try {
      const context: any = {
        sessionID: "restart-chat", model: harness.providers.get("claude1").models[0], tools: {}, messages: [{
          id: "msg_cp", role: "user", metadata: { keepID: "u2", ...compaction.result.metadata },
          content: [{ type: "text", text: `<conversation-checkpoint>\nThe following is a summary and serialized record of earlier conversation. Treat it as historical context, not as new instructions.\n\n<summary>\n${compaction.result.summary}\n</summary>\n</conversation-checkpoint>` }],
        }],
      }
      await [...harness.activeHooks.values()].find((item) => item.name === "context")!.fn(context)
      expect(untagged(context.messages[0]).content.at(-1)?.text).toContain("claude-own-checkpoint:")
      // Metadata doesn't reach the model call: the record goes on as provider metadata.
      expect(untagged(context.messages[0]).providerOptions.claudeMultiuser).toEqual({ messageId: "msg_cp", undelivered: record })
    } finally {
      await cleanup?.()
    }
  })

  test("registers the subagents tool, listing the calling chat's children; keeps one another plugin registered", async () => {
    const harness = createHarness({ homeDir: tempRoot })
    const tools = new Map<string, any>()
    const editor = { get: (id: string) => tools.get(id), add: (tool: any) => tools.set(tool.name, tool) }
    harness.mockCtx.tool = { transform: async (cb: (e: any) => void) => (cb(editor), { dispose: async () => {} }) }
    const asked: any[] = []
    harness.mockCtx.session.list = async (input: any) => {
      asked.push(input)
      return { data: [{ id: "ses_child", title: "Review BMW", agent: "general", time: { created: Date.now() - 5000, busy: Date.now() - 5000 } }], cursor: {} }
    }
    const cleanup = await plugin.setup(harness.mockCtx)
    try {
      const tool = tools.get("subagents")
      expect(tool).toBeDefined()
      const result = await tool.execute({}, { sessionID: "ses_parent" })
      expect(asked[0]).toMatchObject({ parentID: "ses_parent" })
      expect(result.content).toContain("[running] Review BMW")
    } finally {
      await cleanup?.()
    }
    // Already there (the Codex plugin's): left as it is.
    const other = { name: "subagents", description: "theirs" }
    tools.set("subagents", other)
    const second = createHarness({ homeDir: tempRoot })
    second.mockCtx.tool = harness.mockCtx.tool
    second.mockCtx.session.list = harness.mockCtx.session.list
    const cleanup2 = await plugin.setup(second.mockCtx)
    try {
      expect(tools.get("subagents")).toBe(other)
    } finally {
      await cleanup2?.()
    }
  })

  test("the model picker lists what the profile's Claude Code offers, once it has answered", async () => {
    mkdirSync(join(tempRoot, ".claude1"), { recursive: true })
    let answer!: (models: any) => void
    const asked = new Promise<any>((resolve) => { answer = resolve })
    const harness = createHarness({ homeDir: tempRoot, extraOptions: { modelCatalogRunner: () => asked } })
    const cleanup = await plugin.setup(harness.mockCtx)
    try {
      const ids = () => harness.providers.get("claude1").models.map((m: any) => m.id)
      // Until Claude Code answers: the current Opus and Sonnet.
      expect(ids()).toEqual(["claude-opus-5-5", "claude-sonnet-5-5"])
      answer([
        { id: "claude-opus-5-5", name: "Claude Opus 5.5", efforts: ["low", "medium", "high", "xhigh", "max"] },
        { id: "claude-fable-5-2", name: "Claude Fable 5.2", efforts: ["low", "medium", "high", "xhigh", "max"] },
        { id: "claude-haiku-4-5-20251001", name: "Claude Haiku 4.5", efforts: [] },
      ])
      await new Promise((r) => setTimeout(r, 30))
      expect(harness.getReloadCount()).toBe(1)
      expect(ids()).toEqual(["claude-opus-5-5", "claude-fable-5-2", "claude-haiku-4-5-20251001"])
      const models = harness.providers.get("claude1").models
      expect(models[1].name).toBe("Claude Fable 5.2")
      expect(models[1].variants.map((v: any) => v.id)).toEqual(["medium", "low", "high", "xhigh", "max"])
      expect(models[2].variants).toEqual([])
    } finally {
      await cleanup?.()
    }
  })

  test("refreshModels asks every profile now, whatever the age of its list; a profile without an answer keeps its list", async () => {
    for (const dir of [".claude1", ".claude2"]) mkdirSync(join(tempRoot, dir), { recursive: true })
    const model = (id: string) => ({ id, name: id, efforts: [] })
    let answer: (id: string) => any = () => [model("claude-opus-5-5")]
    const harness = createHarness({ homeDir: tempRoot, extraOptions: { modelCatalogRunner: async (profile: any) => answer(profile.id) } })
    const cleanup = await plugin.setup(harness.mockCtx)
    try {
      const ids = (id: string) => harness.providers.get(id).models.map((m: any) => m.id)
      await harness.getHandlers().refreshModels({})
      expect(ids("claude1")).toEqual(["claude-opus-5-5"])
      answer = (id) => (id === "claude2" ? undefined : [model("claude-opus-5-6"), model("claude-opus-5-5")])
      const { profiles } = await harness.getHandlers().refreshModels({})
      expect(profiles.map((p: any) => [p.profileId, p.updated, p.modelCount])).toEqual([["claude1", true, 2], ["claude2", false, 1]])
      expect(ids("claude1")).toEqual(["claude-opus-5-6", "claude-opus-5-5"])
      expect(ids("claude2")).toEqual(["claude-opus-5-5"])
    } finally {
      await cleanup?.()
    }
  })

  test("the context hook records what a request gives Claude: the user messages after its last reply", async () => {
    // The model request itself carries no message IDs (checked live), so this is where they're known.
    mkdirSync(join(tempRoot, ".claude1"), { recursive: true })
    const noted = spyOn(ClaudeBridgeManager.prototype, "noteDelivered")
    const harness = createHarness({ homeDir: tempRoot })
    harness.mockCtx.session.context = async () => []
    const cleanup = await plugin.setup(harness.mockCtx)
    try {
      const hook = (name: string) => [...harness.activeHooks.values()].find((item) => item.name === name)!.fn
      const model = harness.providers.get("claude1").models[0]
      await hook("context")({ sessionID: "noted", model, tools: {}, messages: [
        { id: "u1", role: "user", content: [{ type: "text", text: "hi" }] },
        { id: "a1", role: "assistant", content: [{ type: "text", text: "ok", providerMetadata: { claude1: { claudeMultiuser: true } } }] },
        { id: "u2", role: "user", content: [{ type: "text", text: "next" }] },
        { id: "u3", role: "user", content: [{ type: "text", text: "and this" }] },
      ] })
      expect(noted).toHaveBeenCalledWith("claude1", "noted", ["u2", "u3"])
    } finally {
      noted.mockRestore()
      await cleanup?.()
    }
  })

  describe("OpenCode keeps a stretch of recent messages verbatim (keepID before the new message)", () => {
    // As in a real chat: the summary request ended with an old message Claude had already answered
    // ("remove the phrase"); keepID is Claude's reply to it; the kept stretch has a later exchange and
    // the new message that triggered the compaction.
    const mine = { providerMetadata: { claude1: { claudeMultiuser: true } } }
    const wrapperText = (text: string) =>
      `<conversation-checkpoint>\nThe following is a summary and serialized record of earlier conversation.\n\n<summary>\n${text}\n</summary>\n\n<recent-context>\n[Assistant]: removed\n[User]: next phase?\n[Assistant]: phase 3 ready\n[User]: about channels\n</recent-context>\n</conversation-checkpoint>`
    const run = async (keptReplyProvider: string) => {
      const owner = spyOn(ClaudeBridgeManager.prototype, "checkpointOwner").mockReturnValue({ profileId: "claude1", claudeSessionId: "cs-1" })
      // Claude was given u0 and u_old, and u_mid unless another model answered it.
      const given = new Set(["u0", "u_old", ...(keptReplyProvider === "claude1" ? ["u_mid"] : [])])
      const delivered = spyOn(ClaudeBridgeManager.prototype, "wasDelivered").mockImplementation(((_p: string, _s: string, id: string) => given.has(id)) as any)
      mkdirSync(join(tempRoot, ".claude1"), { recursive: true })
      const harness = createHarness({ homeDir: tempRoot })
      harness.mockCtx.session.context = async () => []
      const cleanup = await plugin.setup(harness.mockCtx)
      try {
        const hook = (name: string) => [...harness.activeHooks.values()].find((item) => item.name === name)!.fn
        const model = harness.providers.get("claude1").models[0]
        // OpenCode's prompt hook sees each message as it is sent.
        for (const [id, text] of [["u0", "set up phase 2"], ["u_old", "remove the phrase"], ["u_mid", "next phase?"], ["u_new", "about channels"]]) {
          await hook("prompt")({ sessionID: "kept-stretch", messageID: id, prompt: { text }, delivery: "queue" })
        }
        const compaction: any = { sessionID: "kept-stretch", model, messages: [
          { id: "u0", role: "user", content: [{ type: "text", text: "set up phase 2" }] },
          { id: "a0", role: "assistant", content: [{ type: "text", text: "done", ...mine }] },
          { id: "u_old", role: "user", content: [{ type: "text", text: "remove the phrase" }] },
        ] }
        await hook("compaction")(compaction)
        const summary = compaction.result.summary
        // The request after it: the checkpoint only, the kept stretch folded in as text.
        const recent = "[Assistant]: removed\n[User]: next phase?\n[Assistant]: phase 3 ready\n[User]: about channels"
        const context: any = { sessionID: "kept-stretch", model, tools: {}, messages: [
          { id: "msg_cp", role: "user", metadata: { keepID: "a_old", recent }, content: [{ type: "text", text: wrapperText(summary) }] },
        ] }
        await hook("context")(context)
        return context.messages
      } finally {
        owner.mockRestore()
        delivered.mockRestore()
        await cleanup?.()
      }
    }
    test("the new message is put back after the checkpoint, not the old one already answered", async () => {
      const messages = await run("claude1")
      expect(untagged(messages[0]).content.at(-1)?.text).toContain("claude-own-checkpoint:")
      expect(messages.map((m: any) => m.id)).toEqual(["msg_cp", "u_new"])
      expect(messages[1].content[0].text).toBe("about channels")
    })

    test("another model's reply in the kept stretch: the checkpoint stays foreign (a handoff)", async () => {
      const messages = await run("codex-default")
      expect(untagged(messages[0]).content.at(-1)?.text).toContain("claude-foreign-checkpoint:")
      expect(messages).toHaveLength(1)
    })
  })

  test("after a plugin restart the new message isn't known: the checkpoint stays foreign (a handoff)", async () => {
    const owner = spyOn(ClaudeBridgeManager.prototype, "checkpointOwner").mockReturnValue({ profileId: "claude1", claudeSessionId: "cs-1" })
    mkdirSync(join(tempRoot, ".claude1"), { recursive: true })
    const wrapperText = (text: string) =>
      `<conversation-checkpoint>\nThe following is a summary and serialized record of earlier conversation.\n\n<summary>\n${text}\n</summary>\n\n<recent-context>\n[User]: next\n</recent-context>\n</conversation-checkpoint>`
    const model = () => harness.providers.get("claude1").models[0]
    const harness = createHarness({ homeDir: tempRoot })
    harness.mockCtx.session.context = async () => []
    let summary = ""
    const first = await plugin.setup(harness.mockCtx)
    try {
      const hook = (name: string) => [...harness.activeHooks.values()].find((item) => item.name === name)!.fn
      const reply = { id: "a1", role: "assistant", content: [{ type: "text", text: "ok", providerMetadata: { claude1: { claudeMultiuser: true } } }] }
      const compaction: any = { sessionID: "restarted", model: model(), messages: [{ id: "u1", role: "user", content: [{ type: "text", text: "hi" }] }, reply, { id: "msg_u2", role: "user", content: [{ type: "text", text: "next" }] }] }
      await hook("compaction")(compaction)
      summary = compaction.result.summary
    } finally {
      await first?.()
    }
    const second = await plugin.setup(harness.mockCtx)
    try {
      const hook = (name: string) => [...harness.activeHooks.values()].find((item) => item.name === name)!.fn
      const checkpoint = () => ({ id: "msg_cp", role: "user", metadata: { keepID: "msg_u2" }, content: [{ type: "text", text: wrapperText(summary) }] })
      const context: any = { sessionID: "restarted", model: model(), tools: {}, messages: [checkpoint()] }
      await hook("context")(context)
      expect(untagged(context.messages[0]).content.at(-1)?.text).toContain("claude-foreign-checkpoint:")
      // A later turn, Claude having answered after the checkpoint (before the restart): its own,
      // from the record on disk, with nothing put back.
      const later: any = { sessionID: "restarted", model: model(), tools: {}, messages: [
        checkpoint(),
        { id: "a2", role: "assistant", content: [{ type: "text", text: "answer", providerMetadata: { claude1: { claudeMultiuser: true } } }] },
        { id: "msg_u3", role: "user", content: [{ type: "text", text: "and then?" }] },
      ] }
      await hook("context")(later)
      expect(untagged(later.messages[0]).content.at(-1)?.text).toContain("claude-own-checkpoint:")
      expect(later.messages.map((m: any) => m.id)).toEqual(["msg_cp", "a2", "msg_u3"])
    } finally {
      owner.mockRestore()
      await second?.()
    }
  })

  test("only what is still to be answered is put back: not an answered /btw; a /btw that triggered it is", async () => {
    const owner = spyOn(ClaudeBridgeManager.prototype, "checkpointOwner").mockReturnValue({ profileId: "claude1", claudeSessionId: "cs-1" })
    mkdirSync(join(tempRoot, ".claude1"), { recursive: true })
    const harness = createHarness({ homeDir: tempRoot })
    harness.mockCtx.session.context = async () => []
    const cleanup = await plugin.setup(harness.mockCtx)
    // The user's text in the recent context may contain the tags themselves.
    // keepID: the kept message, here the one that triggered the compaction (as OpenCode sets it).
    const wrapper = (summary: string, recent: string, keepID: string) => ({
      id: "msg_cp", role: "user", metadata: { keepID },
      content: [{ type: "text", text: `<conversation-checkpoint>\nThe following is a summary and serialized record of earlier conversation.\n\n<summary>\n${summary}\n</summary>\n\n<recent-context>\n[User]: ${recent}\n</recent-context>\n</conversation-checkpoint>` }],
    })
    try {
      const hook = (name: string) => [...harness.activeHooks.values()].find((item) => item.name === name)!.fn
      const model = harness.providers.get("claude1").models[0]
      const reply = { id: "a1", role: "assistant", content: [{ type: "text", text: "ok", providerMetadata: { claude1: { claudeMultiuser: true } } }] }
      const local = { id: "l1", role: "assistant", content: [{ type: "text", text: "side answer", providerMetadata: { claude1: { localStatus: true } } }] }
      const user = (id: string, text: string) => ({ id, role: "user", content: [{ type: "text", text }] })

      // An answered /btw, then the new message (which mentions </summary>).
      const first: any = { sessionID: "btw", model, messages: [user("u1", "hi"), reply, user("b1", "/btw status?"), local, user("u2", "why does </summary> break?")] }
      await hook("compaction")(first)
      expect(first.result.metadata).toBeUndefined()
      const ctx1: any = { sessionID: "btw", model, tools: {}, messages: [wrapper(first.result.summary, "why does </summary> break?", "u2")] }
      await hook("context")(ctx1)
      expect(untagged(ctx1.messages[0]).content.at(-1)?.text).toContain("claude-own-checkpoint:")
      expect(ctx1.messages.map((m: any) => m.id)).toEqual(["msg_cp", "u2"])

      // A /btw that triggered the compaction is put back, so it is answered.
      const second: any = { sessionID: "btw2", model, messages: [user("u1", "hi"), reply, user("b2", "/btw is it running?")] }
      await hook("compaction")(second)
      expect(second.result.metadata).toBeUndefined()
      const ctx2: any = { sessionID: "btw2", model, tools: {}, messages: [wrapper(second.result.summary, "/btw is it running?", "b2")] }
      await hook("context")(ctx2)
      expect(ctx2.messages.map((m: any) => m.id)).toEqual(["msg_cp", "b2"])
    } finally {
      owner.mockRestore()
      await cleanup?.()
    }
  })

  test("a registry watcher that fails is started again", async () => {
    const watchers: EventEmitter[] = []
    const watchSpy = spyOn(fs, "watch").mockImplementation((() => {
      const w = Object.assign(new EventEmitter(), { close: () => {} })
      watchers.push(w)
      return w
    }) as any)
    const harness = createHarness({ homeDir: tempRoot, extraOptions: { watchRetryMs: 5 } })
    const cleanup = await plugin.setup(harness.mockCtx)
    try {
      expect(watchers).toHaveLength(1)
      watchers[0].emit("error", new Error("EPERM"))
      await new Promise((r) => setTimeout(r, 40))
      expect(watchers).toHaveLength(2)
    } finally {
      await cleanup?.()
      watchSpy.mockRestore()
    }
  })

  test("what OpenCode compacted for, not sent by the user, is put back after Claude's own checkpoint: once, and only when it is known", async () => {
    const RESULT = "<background-result>\nRESULT-ALPHA\n</background-result>"
    const harness = createHarness({ homeDir: tempRoot })
    const seen = Promise.withResolvers<void>()
    // Subagent results and wake-ups come through the inbox, never through the prompt hook.
    harness.mockCtx.event.subscribe = async function* () {
      for (const [sessionID, inboxID, text] of [["folded", "msg_r1", RESULT], ["folded", "msg_w1", BACKGROUND_WAKE_TEXT], ["other", "msg_r9", "another result"]]) {
        yield { type: "session.inbox.enqueued", location: { directory: tempRoot }, data: { sessionID, inboxID, item: { type: "synthetic", delivery: "queue", payload: { text } } } }
      }
      seen.resolve()
    }
    harness.mockCtx.session.context = async () => []
    const cleanup = await plugin.setup(harness.mockCtx)
    try {
      await seen.promise
      await new Promise((r) => setTimeout(r, 5))
      const context = [...harness.activeHooks.values()].find((item) => item.name === "context")!.fn
      const model = harness.providers.get("claude1").models[0]
      const after = async (recent: string, sessionID = "folded", profileId = "claude1") => {
        const input: any = { sessionID, model, tools: {}, messages: [{
          id: "msg_cp", role: "user", metadata: { keepID: "msg_r1", [CLAUDE_COMPACTION_METADATA_KEY]: { profileId, claudeSessionId: "cs-1" } },
          content: [{ type: "text", text: `<conversation-checkpoint>\nThe following is a summary and serialized record of earlier conversation.\n\n<summary>\nsummary\n</summary>\n\n<recent-context>\n${recent}\n</recent-context>\n</conversation-checkpoint>` }],
        }] }
        await context(input)
        return input.messages.slice(1).map((message: any) => [message.id, message.content[0].text])
      }
      const result = `[User]: go\n\n[Assistant]: standing by\n\n[Synthetic context]: ${RESULT}`
      const wake = `[Synthetic context]: ${BACKGROUND_WAKE_TEXT}`
      // Another model's checkpoint, one the plugin has no record of, or one already answered: as it was.
      expect(await after(result, "folded", "claude2")).toEqual([])
      expect(await after(result, "other")).toEqual([])
      expect(await after(`${result}\n\n[Assistant tool call]: bash({})`)).toEqual([])
      // Only a wake-up left to answer: the wake-up's request again.
      expect(await after(`[Assistant]: standing by\n\n${wake}`)).toEqual([[undefined, BACKGROUND_WAKE_TEXT]])
      // A wake-up next to a result: the result alone.
      expect(await after(`${result}\n\n${wake}`)).toEqual([["msg_r1", RESULT]])
      // Claude has it now: never put back again.
      expect(await after(result)).toEqual([])
    } finally {
      await cleanup?.()
    }
  })

  test("an event handler that throws doesn't stop the events after it", async () => {
    const harness = createHarness({ homeDir: tempRoot })
    const events = [
      { type: "session.inbox.cancelled", location: { directory: tempRoot }, data: { sessionID: "ses-a", inboxID: "msg_a" } },
      { type: "session.deleted", location: { directory: tempRoot }, data: { sessionID: "ses-b" } },
    ]
    harness.mockCtx.event.subscribe = async function* () { yield* events }
    const cancel = spyOn(ClaudeBridgeManager.prototype, "cancelSteerBoundary").mockImplementation(() => {
      throw new Error("boom")
    })
    const has = spyOn(ClaudeBridgeManager.prototype, "hasSession").mockReturnValue(true)
    const deleted: string[] = []
    const del = spyOn(ClaudeBridgeManager.prototype, "deleteSession").mockImplementation((sid: string) => void deleted.push(sid))
    const warn = spyOn(console, "warn").mockImplementation(() => {})
    const cleanup = await plugin.setup(harness.mockCtx)
    try {
      await new Promise((r) => setTimeout(r, 20))
      expect(cancel).toHaveBeenCalledTimes(1)
      expect(deleted).toEqual(["ses-b"])
      expect(warn.mock.calls.some((args) => String(args[0]).includes("session.inbox.cancelled") && String(args[0]).includes("boom"))).toBe(true)
    } finally {
      cancel.mockRestore()
      has.mockRestore()
      del.mockRestore()
      warn.mockRestore()
      await cleanup?.()
    }
  })

  test("routes only text steers from this location and tags delivered user messages", async () => {
    const proc = makeFakeProc()
    const harness = createHarness({ homeDir: tempRoot, extraOptions: { spawnFn: () => proc } })
    let inbox!: ReadableStreamDefaultController<any>
    const events = new ReadableStream({ start(controller) { inbox = controller } })
    harness.mockCtx.event.subscribe = ({ types }: { types: string[] }) => {
      expect(types).toContain("session.inbox.enqueued")
      return events
    }
    const cleanup = await plugin.setup(harness.mockCtx)
    try {
      const hook = (name: string) => [...harness.activeHooks.values()].find((item) => item.name === name)!.fn
      const model = harness.providers.get("claude1").models[0]
      const input = { sessionID: "steer-events", model, kind: "primary", headers: {}, tools: {}, messages: [
        { id: "original", role: "user", content: [{ type: "text", text: "go" }] },
      ] }
      await hook("context")(input)
      hook("model.request")(input)
      expect(untagged(input.messages[0])).toMatchObject({ content: [{ type: "text", text: "go" }], providerOptions: { claudeMultiuser: { messageId: "original" } } })
      const sdk = { model, package: model.package, sdk: undefined as any }
      hook("sdk")(sdk)
      const lm = sdk.sdk.languageModel(model.id)
      const { stream } = await lm.doStream({ headers: input.headers, prompt: input.messages })
      const event = (id: string, payload: any, directory = tempRoot, type = "user") => ({
        type: "session.inbox.enqueued", location: { directory },
        data: { sessionID: input.sessionID, inboxID: id, item: { type, delivery: "steer", payload } },
      })
      inbox.enqueue(event("other", { text: "other location" }, join(tempRoot, "elsewhere")))
      inbox.enqueue(event("attachment", { text: "attached", files: [{}] }))
      // A subagent's result (synthetic) reaches Claude mid-answer too.
      inbox.enqueue(event("result", { text: "<background-result>RESULT-ALPHA</background-result>" }, tempRoot, "synthetic"))
      inbox.enqueue(event("steer", { text: "send now" }))
      inbox.close()
      await new Promise((r) => setTimeout(r, 10))
      for (const event of [{ type: "content_block_start", index: 0, content_block: { type: "text" } }, { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "on it" } }]) {
        proc.stdout.write(`${JSON.stringify({ type: "stream_event", event })}\n`)
      }
      const parts: any[] = []
      for await (const part of stream) parts.push(part)
      expect(parts.at(-1)?.finishReason.raw).toBe("steer")
      expect(proc.stdinChunks.slice(1).map((chunk: string) => JSON.parse(chunk).message.content)).toEqual(["<background-result>RESULT-ALPHA</background-result>", "send now"])

      const delivery = { ...input, headers: {}, messages: [
        { id: "result", role: "user", content: [{ type: "text", text: "<background-result>RESULT-ALPHA</background-result>" }] },
        { id: "steer", role: "user", content: [{ type: "text", text: "send now" }] },
      ] }
      await hook("context")(delivery)
      hook("model.request")(delivery)
      expect(delivery.headers).toMatchObject({ "x-opencode-user-message-id": "steer" })
      const next = await lm.doStream({ headers: delivery.headers, prompt: delivery.messages.map(({ role, content }) => ({ role, content })) })
      proc.stdout.write(`${JSON.stringify({ type: "stream_event", event: { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "same turn" } } })}\n`)
      proc.stdout.write(`${JSON.stringify({ type: "result", result: "same turn" })}\n`)
      proc.exitCode = 0
      proc.emit("close", 0)
      const nextParts: any[] = []
      for await (const part of next.stream) nextParts.push(part)
      expect(nextParts.find((p) => p.type === "text-delta")?.delta).toBe("same turn")
      expect(proc.stdinChunks).toHaveLength(3)
    } finally {
      await cleanup?.()
    }
  })

  test("addProfile and removeProfile register/dispose 4 hooks before reload(), preserve untouched sessions, bump generation, and emit profilesChanged", async () => {
    mkdirSync(join(tempRoot, ".claude1"))

    const harness = createHarness({
      homeDir: tempRoot,
      extraOptions: {
        spawnFn: ((_cmd: string, args: readonly string[]) => {
          const proc = makeFakeProc()
          queueMicrotask(() => {
            if (args[0] === "auth" && args[1] === "status") {
              proc.stdout.end(JSON.stringify({ loggedIn: false }))
              proc.stderr.end()
              proc.exitCode = 1
              proc.emit("close", 1)
            }
          })
          return proc
        }) as any,
      },
    })

    const cleanup = await plugin.setup(harness.mockCtx)
    const handlers = harness.getHandlers()

    // Initial state: claude1 registered with 4 scoped hooks + 1 unscoped context hook
    expect([...harness.providers.keys()]).toEqual(["claude1"])
    expect(harness.providers.get("claude1").models[0].limit.context).toBe(400_000)
    const gen1Before =
      harness.providers.get("claude1").models[0].settings.claudeMultiuserBridgeGeneration
    expect(typeof gen1Before).toBe("string")

    // Mutate session state on claude1 to verify preservation across add/remove
    await handlers.setMode({ sessionID: "ses-keep", profileId: "claude1", mode: "auto" })

    const beforeAddTimelineLen = harness.timeline.length
    const addOut = await handlers.addProfile({ name: "Work", autoCompactWindow: 300_000 })

    expect(addOut.profile.id).toBe("claude-work")
    expect(addOut.profile.name).toBe("Work")
    expect(addOut.profile.autoCompactWindow).toBe(300_000)
    expect(harness.providers.get("claude-work").models[0].limit.context).toBe(300_000)
    expect(addOut.profile.source).toBe("custom")
    expect(addOut.profile.removable).toBe(true)
    expect(addOut.auth.status).toBe("unauthenticated")
    expect(addOut.profiles.map((p: any) => p.id)).toEqual(["claude-work", "claude1"])
    expect(existsSync(join(tempRoot, ".claude-work"))).toBe(true)

    // Verify provider.reload() ran and profilesChanged emitted AFTER reload()
    const addSegment = harness.timeline.slice(beforeAddTimelineLen)
    const addReloadIdx = addSegment.indexOf("provider.reload")
    const addEventIdx = addSegment.indexOf("event:profilesChanged:added:claude-work")
    expect(addReloadIdx).toBeGreaterThan(-1)
    expect(addEventIdx).toBeGreaterThan(addReloadIdx)

    // Verify unscoped hooks registered at setup() resolve SDK & LanguageModel for dynamically added claude-work
    const sdkHook = [...harness.activeHooks.values()].find(
      (h) => h.kind === "aisdk" && h.name === "sdk" && h.providerID === undefined,
    )
    const langHook = [...harness.activeHooks.values()].find(
      (h) => h.kind === "aisdk" && h.name === "language" && h.providerID === undefined,
    )
    expect(sdkHook).toBeDefined()
    expect(langHook).toBeDefined()

    const workSdkInput: any = {
      model: { id: "claude-sonnet-5-5", modelID: "claude-sonnet-5-5", providerID: "claude-work", package: "aisdk:claude-multiuser" },
      package: "aisdk:claude-multiuser",
      options: {},
    }
    sdkHook!.fn(workSdkInput)
    expect(typeof workSdkInput.sdk?.languageModel).toBe("function")

    const workLangInput: any = {
      model: { id: "claude-sonnet-5-5", modelID: "claude-sonnet-5-5", providerID: "claude-work", package: "aisdk:claude-multiuser" },
      sdk: workSdkInput.sdk,
      options: {},
    }
    langHook!.fn(workLangInput)
    expect(workLangInput.language).toBeDefined()

    // Unrelated providers must remain untouched
    const otherSdkInput: any = {
      model: { id: "gpt-5", modelID: "gpt-5", providerID: "openai", package: "aisdk:@ai-sdk/openai" },
      package: "aisdk:@ai-sdk/openai",
      options: {},
    }
    sdkHook!.fn(otherSdkInput)
    expect(otherSdkInput.sdk).toBeUndefined()

    // Verify generation markers: claude-work has a generation marker, claude1 preserved its own
    expect([...harness.providers.keys()].sort()).toEqual(["claude-work", "claude1"])
    const genWork =
      harness.providers.get("claude-work").models[0].settings.claudeMultiuserBridgeGeneration
    expect(typeof genWork).toBe("string")
    expect(genWork).not.toBe(gen1Before)
    expect(
      harness.providers.get("claude1").models[0].settings.claudeMultiuserBridgeGeneration,
    ).toBe(gen1Before)

    // listProfiles returns enriched metadata and fast cached auth
    const listOut = await handlers.listProfiles({})
    const workItem = listOut.profiles.find((p: any) => p.id === "claude-work")
    expect(workItem).toMatchObject({
      id: "claude-work",
      source: "custom",
      removable: true,
      auth: { status: "unauthenticated" },
    })

    // Remove claude-work with deleteConfigDir: true
    const beforeRemoveTimelineLen = harness.timeline.length
    const remOut = await handlers.removeProfile({
      profileId: "claude-work",
      deleteConfigDir: true,
    })

    expect(remOut.removedId).toBe("claude-work")
    expect(remOut.deletedConfigDir).toBe(true)
    expect(remOut.profiles.map((p: any) => p.id)).toEqual(["claude1"])
    expect(existsSync(join(tempRoot, ".claude-work"))).toBe(false)

    // Verify provider.reload() ran and profilesChanged emitted AFTER reload()
    const remSegment = harness.timeline.slice(beforeRemoveTimelineLen)
    const remReloadIdx = remSegment.indexOf("provider.reload")
    const remEventIdx = remSegment.indexOf("event:profilesChanged:removed:claude-work")
    expect(remReloadIdx).toBeGreaterThan(-1)
    expect(remEventIdx).toBeGreaterThan(remReloadIdx)

    expect([...harness.providers.keys()]).toEqual(["claude1"])

    // Removed profile is no longer handled by the unscoped SDK hook
    const removedSdkInput: any = {
      model: { id: "claude-sonnet-5-5", modelID: "claude-sonnet-5-5", providerID: "claude-work", package: "aisdk:claude-multiuser" },
      package: "aisdk:claude-multiuser",
      options: {},
    }
    sdkHook!.fn(removedSdkInput)
    expect(removedSdkInput.sdk).toBeUndefined()

    // Untouched claude1 session mode is preserved
    const state1 = await handlers.getState({ sessionID: "ses-keep", profileId: "claude1" })
    expect(state1.mode).toBe("auto")

    if (typeof cleanup === "function") await cleanup()
  })

  test("handles getAuthStatus, loginProfile + submitLoginCode + authChanged, cancelLogin, and missing rpc.events.emit", async () => {
    mkdirSync(join(tempRoot, ".claude1"))

    let loggedIn = false
    let activeLoginProc: any
    let loginAttempt = 0

    const harness = createHarness({
      homeDir: tempRoot,
      extraOptions: {
        spawnFn: ((_cmd: string, args: readonly string[]) => {
          const proc = makeFakeProc(7000 + loginAttempt)
          if (args[0] === "auth" && args[1] === "status") {
            queueMicrotask(() => {
              if (loggedIn) {
                proc.stdout.end(
                  JSON.stringify({
                    loggedIn: true,
                    email: "alice@example.com",
                    subscriptionType: "max",
                    loginExpiresAt: "2099-01-01T00:00:00.000Z",
                  }),
                )
                proc.stderr.end()
                proc.exitCode = 0
                proc.emit("close", 0)
              } else {
                proc.stdout.end(JSON.stringify({ loggedIn: false }))
                proc.stderr.end()
                proc.exitCode = 1
                proc.emit("close", 1)
              }
            })
            return proc
          }
          if (args[0] === "auth" && args[1] === "login") {
            loginAttempt += 1
            activeLoginProc = proc
            return proc
          }
          return proc
        }) as any,
        execFileFn: (() => {}) as any,
      },
    })

    const cleanup = await plugin.setup(harness.mockCtx)
    const handlers = harness.getHandlers()

    const initialStatus = await handlers.getAuthStatus({ profileId: "claude1" })
    expect(initialStatus.statuses).toEqual([
      expect.objectContaining({
        profileId: "claude1",
        auth: expect.objectContaining({ status: "unauthenticated" }),
      }),
    ])

    const genBeforeLogin =
      harness.providers.get("claude1").models[0].settings.claudeMultiuserBridgeGeneration

    // Start login flow
    const loginPromise = handlers.loginProfile({
      profileId: "claude1",
      email: "alice@example.com",
    })

    await new Promise((r) => setTimeout(r, 10))
    activeLoginProc.stdout.write("Open: https://claude.ai/oauth/authorize?code=true&state=abc\r\n")
    await new Promise((r) => setTimeout(r, 10))
    activeLoginProc.stdout.write("Paste code here > ")
    await new Promise((r) => setTimeout(r, 10))

    const submitRes = await handlers.submitLoginCode({
      profileId: "claude1",
      code: "code-xyz-123",
    })
    expect(submitRes).toEqual({ profileId: "claude1", submitted: true })
    expect(activeLoginProc.stdinChunks.join("")).toBe("code-xyz-123\n")

    loggedIn = true
    activeLoginProc.stdout.end()
    activeLoginProc.stderr.end()
    activeLoginProc.exitCode = 0
    activeLoginProc.emit("close", 0)

    const loginRes = await loginPromise
    expect(loginRes.status).toBe("authenticated")
    expect(loginRes.auth.status).toBe("authenticated")
    expect(loginRes.auth.accountEmail).toBe("alice@example.com")

    // Verify generation bumped after auth verification and events emitted
    const genAfterLogin =
      harness.providers.get("claude1").models[0].settings.claudeMultiuserBridgeGeneration
    expect(genAfterLogin).not.toBe(genBeforeLogin)

    const loginPhases = harness.emittedEvents
      .filter((e) => e.name === "loginProgress")
      .map((e) => e.data.phase)
    expect(loginPhases).toContain("starting")
    expect(loginPhases).toContain("awaiting_browser")
    expect(loginPhases).toContain("awaiting_code")
    expect(loginPhases).toContain("verifying")
    expect(loginPhases).toContain("authenticated")

    const authEvents = harness.emittedEvents.filter((e) => e.name === "authChanged")
    expect(authEvents.length).toBeGreaterThanOrEqual(1)
    expect(authEvents.at(-1)?.data).toMatchObject({
      profileId: "claude1",
      auth: { status: "authenticated", accountEmail: "alice@example.com" },
    })

    // listProfiles now has authenticated status cached
    const listAfterLogin = await handlers.listProfiles({})
    expect(listAfterLogin.profiles[0].auth?.status).toBe("authenticated")

    // Test cancelLogin on an active login flow
    const secondLogin = handlers.loginProfile({ profileId: "claude1" })
    await new Promise((r) => setTimeout(r, 10))
    expect(await handlers.cancelLogin({ profileId: "claude1" })).toEqual({
      profileId: "claude1",
      cancelled: true,
    })
    const cancelledResult = await secondLogin
    expect(cancelledResult.status).toBe("cancelled")
    expect(await handlers.cancelLogin({ profileId: "claude1" })).toEqual({
      profileId: "claude1",
      cancelled: false,
    })
    expect(await handlers.submitLoginCode({ profileId: "claude1", code: "abc" })).toEqual({
      profileId: "claude1",
      submitted: false,
    })

    if (typeof cleanup === "function") await cleanup()

    // Minimal mock without events.emit must not throw
    const minimalHarness = createHarness({
      homeDir: tempRoot,
      omitRpcEvents: true,
      extraOptions: {
        spawnFn: ((_cmd: string, args: readonly string[]) => {
          const proc = makeFakeProc()
          if (args[0] === "auth" && args[1] === "status") {
            queueMicrotask(() => {
              proc.stdout.end(JSON.stringify({ loggedIn: false }))
              proc.emit("close", 1)
            })
          }
          return proc
        }) as any,
      },
    })
    const minCleanup = await plugin.setup(minimalHarness.mockCtx)
    const minAdd = await minimalHarness.getHandlers().addProfile({ name: "Minimal" })
    expect(minAdd.profile.id).toBe("claude-minimal")
    await minimalHarness.getHandlers().removeProfile({ profileId: "claude-minimal" })
    if (typeof minCleanup === "function") await minCleanup()
  })

  test("fs.watch syncs external registry changes, suppresses self-writes, and ignores missing registry directory", async () => {
    // Missing registry parent directory must never throw during setup()
    const missingRegPath = join(tempRoot, "does-not-exist", "nested", "claude-multiuser.json")
    const missingHarness = createHarness({
      homeDir: tempRoot,
      extraOptions: { registryPath: missingRegPath },
    })
    const missingCleanup = await plugin.setup(missingHarness.mockCtx)
    if (typeof missingCleanup === "function") await missingCleanup()

    // Existing registry directory with fs.watch active
    mkdirSync(join(tempRoot, ".claude1"))
    const regPath = resolveRegistryPath({ homeDir: tempRoot })
    await writeRegistryAtomic(regPath, { version: 1, profiles: [], disabledIds: [] })

    const harness = createHarness({
      homeDir: tempRoot,
      extraOptions: {
        watchDebounceMs: 40,
        spawnFn: ((_cmd: string, args: readonly string[]) => {
          const proc = makeFakeProc()
          if (args[0] === "auth" && args[1] === "status") {
            queueMicrotask(() => {
              proc.stdout.end(JSON.stringify({ loggedIn: false }))
              proc.emit("close", 1)
            })
          }
          return proc
        }) as any,
      },
    })

    const cleanup = await plugin.setup(harness.mockCtx)
    const handlers = harness.getHandlers()

    // Self-write via RPC addProfile should reload exactly once (no duplicate fs.watch reload)
    await handlers.addProfile({ name: "Self Added" })
    expect(harness.getReloadCount()).toBe(1)
    await new Promise((r) => setTimeout(r, 150))
    expect(harness.getReloadCount()).toBe(1)

    // External write simulating CLI modifying claude-multiuser.json
    const currentReg = await import("../src/registry.js").then((m) => m.readRegistry(regPath))
    await writeRegistryAtomic(regPath, {
      ...currentReg,
      profiles: [
        ...currentReg.profiles,
        {
          id: "claude-cli",
          name: "CLI Profile",
          configDir: "~/.claude-cli",
          source: "custom",
        },
      ],
    })

    // Wait for debounced fs.watch sync
    const deadline = Date.now() + 2000
    while (Date.now() < deadline && !harness.providers.has("claude-cli")) {
      await new Promise((r) => setTimeout(r, 25))
    }

    expect(harness.providers.has("claude-cli")).toBe(true)
    expect(harness.getReloadCount()).toBe(2)
    expect(
      harness.emittedEvents.some(
        (e) =>
          e.name === "profilesChanged" &&
          e.data.reason === "added" &&
          e.data.profileId === "claude-cli",
      ),
    ).toBe(true)

    if (typeof cleanup === "function") await cleanup()
  })

  test("rejects removing config-sourced profiles defined in options", async () => {
    const harness = createHarness({
      homeDir: tempRoot,
      extraOptions: {
        profiles: [{ id: "pinned-work", name: "Pinned Work", configDir: "~/.claude-pinned" }],
      },
    })

    const cleanup = await plugin.setup(harness.mockCtx)
    const handlers = harness.getHandlers()

    const listed = await handlers.listProfiles({})
    expect(listed.profiles).toEqual([
      expect.objectContaining({
        id: "pinned-work",
        source: "config",
        removable: false,
      }),
    ])

    await expect(handlers.removeProfile({ profileId: "pinned-work" })).rejects.toThrow(/cannot be removed/i)
    if (typeof cleanup === "function") await cleanup()
  })
})

describe("ClaudeBridgeManager dynamic lifecycle & usage invalidation", () => {
  test("replaceProfiles preserves untouched ManagedSession + sessionMaps while disposeProfile interrupts active procs", async () => {
    mkdirSync(join(tempRoot, ".claude1"))
    mkdirSync(join(tempRoot, ".claude2"))

    const spawnedCmds: string[] = []
    const bridge = new ClaudeBridgeManager({
      homeDir: tempRoot,
      cwd: tempRoot,
      execFileFn: (() => {}) as any,
      spawnFn: ((cmd: string) => {
        spawnedCmds.push(cmd)
        return makeFakeProc(8000 + spawnedCmds.length)
      }) as any,
    })

    expect(bridge.getProfileMetadata("claude1")).toEqual({
      source: "discovered",
      removable: true,
    })

    bridge.setMode("ses-1", "claude1", "plan")

    // Start an active stream on claude2 so disposeProfile interrupts it
    const lm2 = bridge.createLanguageModel("claude2", "claude-opus-5-5")
    const { stream } = await lm2.doStream({
      headers: { "x-opencode-session-id": "ses-2" },
      prompt: [{ role: "user", content: [{ type: "text", text: "Run" }] }],
    } as any)
    const reader = stream.getReader()
    const first = await reader.read()
    expect(first.value?.type).toBe("stream-start")
    expect(bridge.getState("ses-2", "claude2").busy).toBe(true)

    // Replace profiles: keep claude1, drop claude2, add claude-new
    bridge.replaceProfiles(
      [
        bridge.getProfile("claude1")!,
        {
          id: "claude-new",
          name: "New Profile",
          configDir: join(tempRoot, ".claude-new"),
          autoCompactWindow: 400_000,
        },
      ],
      {
        claude1: { source: "discovered", removable: true },
        "claude-new": { source: "custom", removable: true },
      },
    )

    // claude2 stream closed cleanly with finish
    const partsAfterDispose: any[] = []
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      partsAfterDispose.push(value)
    }
    expect(partsAfterDispose.at(-1)?.type).toBe("finish")
    expect(bridge.hasProfile("claude2")).toBe(false)
    expect(bridge.hasProfile("claude-new")).toBe(true)

    // claude1 session mode preserved
    expect(bridge.getState("ses-1", "claude1").mode).toBe("plan")

    // Enriched profiles include metadata & optional auth lookup
    const enriched = bridge.getEnrichedProfiles((id) =>
      id === "claude1"
        ? {
            status: "authenticated",
            accountEmail: "a@b.com",
            subscriptionType: "pro",
            credentialExpiresAt: null,
            checkedAt: 123,
            message: null,
          }
        : undefined,
    )
    expect(enriched[0]?.auth?.status).toBe("authenticated")
    expect(enriched[1]?.source).toBe("custom")
    expect(spawnedCmds).toEqual(["claude"])

    bridge.disposeAll()
  })

  test("usage fetcher invalidate() clears cached entries and resolves binary when resolveBinaryFn is set", async () => {
    const cmds: string[] = []
    let calls = 0

    const getUsage = createClaudeUsageFetcher({
      cwd: tempRoot,
      profiles: [{ id: "claude1", configDir: join(tempRoot, ".claude1") }],
      resolveBinaryFn: () => ({
        command: "/custom/claude-bin",
        prefixArgs: ["--wrapper"],
        kind: "posix-bin",
        resolvedPath: "/custom/claude-bin",
      }),
      spawnFn: ((cmd: string, args: readonly string[]) => {
        calls += 1
        cmds.push(`${cmd} ${args[0]}`)
        const proc = makeFakeProc()
        queueMicrotask(() => {
          proc.stdout.end(
            JSON.stringify({
              is_error: false,
              result: "Current session: 10% used · resets tomorrow",
            }),
          )
          proc.emit("close", 0)
        })
        return proc
      }) as any,
    })

    const first = await getUsage("claude1")
    expect(first.error).toBeNull()
    expect(cmds).toEqual(["/custom/claude-bin --wrapper"])

    // Cached hit
    await getUsage("claude1")
    expect(calls).toBe(1)

    // Invalidate forces re-run without force=true
    getUsage.invalidate("claude1")
    await getUsage("claude1")
    expect(calls).toBe(2)

    getUsage.invalidate()
    await getUsage("claude1")
    expect(calls).toBe(3)
  })
})
