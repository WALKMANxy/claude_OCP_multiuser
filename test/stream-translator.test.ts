import { describe, expect, test } from "bun:test"
import {
  ClaudeStreamTranslator,
  MAX_TOOL_RESULT_CHARS,
  summarizeToolInput,
  toolResultToText,
} from "../src/stream-translator.js"

const META = { claude1: { claudeMultiuser: true } }
const AGENT_ID = "toolu_agent_1"
const BASH_IN_AGENT = "toolu_bash_sub"

function makeTranslator(options?: ConstructorParameters<typeof ClaudeStreamTranslator>[2]) {
  const parts: any[] = []
  const translator = new ClaudeStreamTranslator((p) => parts.push(p), META, options)
  const feed = (...msgs: any[]) => {
    for (const msg of msgs) translator.handle(msg)
  }
  return { parts, translator, feed }
}

const se = (event: any, parent: string | null = null) => ({
  type: "stream_event",
  event,
  parent_tool_use_id: parent,
  session_id: "s1",
})

/** Asserts block well-formedness: deltas only inside open blocks, every start ended, no text split by other blocks. */
function assertWellFormed(parts: any[]) {
  const open = new Map<string, string>()
  for (const p of parts) {
    const kind = p.type.startsWith("text") ? "text" : p.type.startsWith("reasoning") ? "reasoning" : p.type.startsWith("tool-input") ? "tool" : null
    if (!kind) continue
    if (p.type.endsWith("-start")) {
      expect(open.has(p.id)).toBe(false)
      open.set(p.id, kind)
    } else if (p.type.endsWith("-delta")) {
      expect(open.get(p.id)).toBe(kind)
    } else if (p.type.endsWith("-end")) {
      expect(open.get(p.id)).toBe(kind)
      open.delete(p.id)
    }
  }
  expect([...open.keys()]).toEqual([])
}

/** Recorded shape of Claude Code 2.1.332 running one background general-purpose subagent. */
function backgroundSubagentRun() {
  return [
    { type: "system", subtype: "init", session_id: "s1" },
    se({ type: "message_start", message: { id: "m1" } }),
    se({
      type: "content_block_start",
      index: 0,
      content_block: { type: "tool_use", id: AGENT_ID, name: "Agent", input: {} },
    }),
    se({ type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: '{"description":"Run echo hi",' } }),
    se({
      type: "content_block_delta",
      index: 0,
      delta: { type: "input_json_delta", partial_json: '"subagent_type":"general-purpose","prompt":"Run echo hi"}' },
    }),
    {
      type: "assistant",
      parent_tool_use_id: null,
      message: {
        content: [
          {
            type: "tool_use",
            id: AGENT_ID,
            name: "Agent",
            input: { description: "Run echo hi", subagent_type: "general-purpose", prompt: "Run echo hi" },
          },
        ],
      },
    },
    se({ type: "content_block_stop", index: 0 }),
    { type: "system", subtype: "background_tasks_changed", tasks: [{ task_id: "t1" }] },
    {
      type: "system",
      subtype: "task_started",
      task_id: "t1",
      tool_use_id: AGENT_ID,
      description: "Run echo hi",
      subagent_type: "general-purpose",
      is_backgrounded: true,
    },
    {
      type: "user",
      parent_tool_use_id: null,
      message: {
        role: "user",
        content: [
          { tool_use_id: AGENT_ID, type: "tool_result", content: [{ type: "text", text: "Async agent launched successfully." }] },
        ],
      },
    },
    se({ type: "message_delta", delta: { stop_reason: "tool_use" } }),
    se({ type: "message_stop" }),
    se({ type: "message_start", message: { id: "m2" } }),
    se({ type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }),
    se({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Runn" } }),
    // Subagent activity interleaves with the main thread's streaming text.
    {
      type: "assistant",
      parent_tool_use_id: AGENT_ID,
      agent_id: "t1",
      message: {
        content: [{ type: "tool_use", id: BASH_IN_AGENT, name: "Bash", input: { command: "echo hi", description: "Run echo hi" } }],
      },
    },
    se({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "ing" } }, AGENT_ID),
    { type: "system", subtype: "task_progress", tool_use_id: AGENT_ID, last_tool_name: "Bash" },
    se({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "ing" } }),
    {
      type: "user",
      parent_tool_use_id: AGENT_ID,
      message: { content: [{ tool_use_id: BASH_IN_AGENT, type: "tool_result", content: "hi", is_error: false }] },
    },
    se({ type: "content_block_stop", index: 0 }),
    se({ type: "message_stop" }),
    {
      type: "assistant",
      parent_tool_use_id: AGENT_ID,
      message: { content: [{ type: "text", text: "The command `echo hi` returned exactly `hi`." }] },
    },
    { type: "system", subtype: "task_updated", task_id: "t1", patch: { status: "completed" } },
    {
      type: "system",
      subtype: "task_notification",
      tool_use_id: AGENT_ID,
      status: "completed",
      summary: "The command `echo hi` returned exactly `hi`.",
    },
    { type: "system", subtype: "init", session_id: "s1" },
    se({ type: "message_start", message: { id: "m3" } }),
    se({ type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }),
    se({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Done" } }),
    se({ type: "content_block_stop", index: 0 }),
    se({ type: "message_stop" }),
  ]
}

describe("ClaudeStreamTranslator", () => {
  test("emits main-thread tool calls as provider-executed tool parts with the final input", () => {
    const { parts, translator, feed } = makeTranslator()
    feed(...backgroundSubagentRun())
    translator.finalize("completed")
    assertWellFormed(parts)

    const start = parts.find((p) => p.type === "tool-input-start")
    expect(start).toMatchObject({ id: AGENT_ID, toolName: "Agent", providerExecuted: true, providerMetadata: META })

    const deltas = parts.filter((p) => p.type === "tool-input-delta").map((p) => p.delta).join("")
    expect(JSON.parse(deltas)).toEqual({ description: "Run echo hi", subagent_type: "general-purpose", prompt: "Run echo hi" })

    const calls = parts.filter((p) => p.type === "tool-call")
    expect(calls).toHaveLength(1)
    expect(calls[0]).toMatchObject({ toolCallId: AGENT_ID, toolName: "Agent", providerExecuted: true, providerMetadata: META })
    expect(JSON.parse(calls[0].input)).toEqual({
      description: "Run echo hi",
      subagent_type: "general-purpose",
      prompt: "Run echo hi",
    })

    const results = parts.filter((p) => p.type === "tool-result")
    expect(results).toHaveLength(1)
    expect(results[0]).toMatchObject({
      toolCallId: AGENT_ID,
      toolName: "Agent",
      result: "Async agent launched successfully.",
      isError: false,
      providerMetadata: META,
    })
    // The call comes before its result.
    expect(parts.indexOf(calls[0])).toBeLessThan(parts.indexOf(results[0]))
  })

  test("the chat gets only start and finish lines; per-action activity goes to the live status", () => {
    let clock = 1_000
    const snapshots: any[][] = []
    const { parts, translator, feed } = makeTranslator({
      now: () => clock,
      onActivity: () => snapshots.push(translator.activity),
    })
    const run = backgroundSubagentRun()
    const bash = run.findIndex((m: any) => m.type === "assistant" && m.parent_tool_use_id === AGENT_ID)
    feed(...run.slice(0, bash + 1))
    // While the subagent runs: one entry, with its tool count and latest action.
    expect(translator.activity).toMatchObject([
      { id: AGENT_ID, kind: "subagent", label: "general-purpose", background: true, tools: 1, lastAction: "Bash: echo hi" },
    ])
    clock += 252_000
    feed(...run.slice(bash + 1))
    translator.finalize("completed")
    assertWellFormed(parts)
    expect(translator.activity).toEqual([])
    expect(snapshots.at(-1)).toEqual([])

    // Main reply text is intact and never includes subagent partial deltas.
    const texts = parts.filter((p) => p.type === "text-delta").map((p) => p.delta)
    expect(texts).toEqual(["Runn", "ing", "Done"])
    expect(translator.emittedAnyText).toBe(true)

    const progress = parts
      .filter((p) => p.type === "reasoning-delta" && String(p.id).startsWith("subagent-"))
      .map((p) => p.delta)
      .join("")
    expect(progress).toBe(
      "▸ Subagent general-purpose started in background: Run echo hi\n" +
        "✓ Subagent general-purpose completed in 4m 12s · 1 tool: The command `echo hi` returned exactly `hi`.\n",
    )
    // No per-action lines, and only two reasoning parts for the whole subagent.
    expect(parts.filter((p) => p.type === "reasoning-start")).toHaveLength(2)
    // Subagent tool calls are not emitted as top-level tool parts.
    expect(parts.some((p) => p.type === "tool-call" && p.toolCallId === BASH_IN_AGENT)).toBe(false)
  })

  test("task_progress only feeds the live status; usage stats from the notification win", () => {
    const { parts, translator, feed } = makeTranslator({ now: () => 0 })
    feed(
      { type: "system", subtype: "task_started", tool_use_id: "a1", subagent_type: "Explore", description: "Find X" },
      { type: "system", subtype: "task_progress", tool_use_id: "a1", last_tool_name: "Grep" },
      { type: "system", subtype: "task_progress", tool_use_id: "a1", last_tool_name: "Grep" },
      { type: "system", subtype: "task_progress", tool_use_id: "a1", last_tool_name: "Read" },
    )
    expect(translator.activity).toMatchObject([{ id: "a1", label: "Explore", tools: 2, lastAction: "Read" }])
    feed({ type: "system", subtype: "task_notification", tool_use_id: "a1", status: "failed", usage: { tool_uses: 9, duration_ms: 75_000 } })
    assertWellFormed(parts)
    const progress = parts.filter((p) => p.type === "reasoning-delta").map((p) => p.delta).join("")
    expect(progress).toBe("▸ Subagent Explore started: Find X\n✗ Subagent Explore failed in 1m 15s · 9 tools\n")
    expect(translator.activity).toEqual([])
  })

  test("a foreground Agent call is live until its result; no chat lines without task events", () => {
    const { parts, translator, feed } = makeTranslator()
    feed(
      { type: "assistant", parent_tool_use_id: null, message: { content: [{ type: "tool_use", id: "fg", name: "Agent", input: { subagent_type: "Explore", prompt: "x" } }] } },
      { type: "assistant", parent_tool_use_id: "fg", message: { content: [{ type: "tool_use", id: "g1", name: "Grep", input: { pattern: "needle" } }] } },
    )
    expect(translator.activity).toMatchObject([{ id: "fg", label: "Explore", tools: 1, lastAction: "Grep: needle" }])
    feed({ type: "user", parent_tool_use_id: null, message: { content: [{ type: "tool_result", tool_use_id: "fg", content: "found" }] } })
    expect(translator.activity).toEqual([])
    expect(parts.some((p) => p.type.startsWith("reasoning"))).toBe(false)
  })

  test("live status edge cases: nested agents, task_id-only events, early background result, interrupted input", () => {
    const { translator, feed } = makeTranslator({ now: () => 0 })
    // Agent A (foreground) starts nested agent B; B's result arrives inside A.
    feed(
      { type: "assistant", parent_tool_use_id: null, message: { content: [{ type: "tool_use", id: "A", name: "Agent", input: { subagent_type: "planner" } }] } },
      { type: "assistant", parent_tool_use_id: "A", message: { content: [{ type: "tool_use", id: "B", name: "Agent", input: { subagent_type: "Explore" } }] } },
      { type: "assistant", parent_tool_use_id: "B", message: { content: [{ type: "tool_use", id: "g", name: "Grep", input: { pattern: "x" } }] } },
    )
    expect(translator.activity.map((a) => a.id).sort()).toEqual(["A", "B"])
    feed({ type: "user", parent_tool_use_id: "A", message: { content: [{ type: "tool_result", tool_use_id: "B", content: "found" }] } })
    expect(translator.activity.map((a) => a.id)).toEqual(["A"])
    // A late message of the finished B doesn't bring it back.
    feed({ type: "assistant", parent_tool_use_id: "B", message: { content: [{ type: "text", text: "late" }] } })
    expect(translator.activity.map((a) => a.id)).toEqual(["A"])
    feed({ type: "user", parent_tool_use_id: null, message: { content: [{ type: "tool_result", tool_use_id: "A", content: "done" }] } })
    expect(translator.activity).toEqual([])

    // Background agent whose "launched" result arrives before task_started; task events with only task_id.
    feed(
      { type: "assistant", parent_tool_use_id: null, message: { content: [{ type: "tool_use", id: "C", name: "Agent", input: { subagent_type: "general-purpose", run_in_background: true } }] } },
      { type: "user", parent_tool_use_id: null, message: { content: [{ type: "tool_result", tool_use_id: "C", content: "Async agent launched" }] } },
    )
    expect(translator.activity.map((a) => a.id)).toEqual(["C"])
    feed(
      { type: "system", subtype: "task_started", tool_use_id: "C", task_id: "t9", subagent_type: "general-purpose", is_backgrounded: true },
      { type: "system", subtype: "task_notification", task_id: "t9", status: "completed" },
    )
    expect(translator.activity).toEqual([])
    feed({ type: "system", subtype: "task_started", task_id: "solo", description: "npm run dev" })
    expect(translator.activity.map((a) => a.id)).toEqual(["solo"])
    feed({ type: "system", subtype: "task_notification", task_id: "solo", status: "completed" })
    expect(translator.activity).toEqual([])

    // An Agent call interrupted mid-input is not left running after finalize.
    feed(
      se({ type: "content_block_start", index: 0, content_block: { type: "tool_use", id: "D", name: "Agent" } }),
      se({ type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: '{"subagent_type":"x"' } }),
    )
    translator.finalize("interrupted")
    expect(translator.activity).toEqual([])
  })

  test("a thinking block with no visible text leaves no reasoning part", () => {
    const { parts, feed } = makeTranslator()
    feed(
      se({ type: "content_block_start", index: 0, content_block: { type: "thinking", thinking: "" } }),
      se({ type: "content_block_delta", index: 0, delta: { type: "signature_delta", signature: "sig" } }),
      se({ type: "content_block_stop", index: 0 }),
      se({ type: "content_block_start", index: 1, content_block: { type: "thinking", thinking: "" } }),
      se({ type: "content_block_delta", index: 1, delta: { type: "thinking_delta", thinking: "" } }),
      se({ type: "content_block_delta", index: 1, delta: { type: "thinking_delta", thinking: "Hmm" } }),
      se({ type: "content_block_stop", index: 1 }),
    )
    assertWellFormed(parts)
    expect(parts.filter((p) => p.type === "reasoning-start")).toHaveLength(1)
    expect(parts.filter((p) => p.type === "reasoning-delta").map((p) => p.delta)).toEqual(["Hmm"])
  })
  test("emits a complete tool call from an assistant message when partial events were missed", () => {
    const { parts, feed } = makeTranslator()
    feed(
      {
        type: "assistant",
        parent_tool_use_id: null,
        message: { content: [{ type: "tool_use", id: "t-read", name: "Read", input: { file_path: "a.ts" } }] },
      },
      {
        type: "user",
        parent_tool_use_id: null,
        message: { content: [{ type: "tool_result", tool_use_id: "t-read", content: "boom", is_error: true }] },
      },
      // Results for unknown calls are dropped instead of producing orphan parts.
      {
        type: "user",
        parent_tool_use_id: null,
        message: { content: [{ type: "tool_result", tool_use_id: "unknown", content: "x" }] },
      },
    )
    assertWellFormed(parts)
    expect(parts.map((p) => p.type)).toEqual(["tool-input-start", "tool-input-end", "tool-call", "tool-result"])
    expect(JSON.parse(parts[2].input)).toEqual({ file_path: "a.ts" })
    expect(parts[3]).toMatchObject({ toolCallId: "t-read", toolName: "Read", result: "boom", isError: true })
  })

  test("finalize ends dangling tool inputs and resolves unanswered calls", () => {
    const { parts, translator, feed } = makeTranslator()
    feed(
      se({ type: "content_block_start", index: 0, content_block: { type: "tool_use", id: "t-bash", name: "Bash" } }),
      se({ type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: '{"command":"sl' } }),
      se({ type: "content_block_start", index: 1, content_block: { type: "thinking" } }),
    )
    translator.finalize("interrupted")
    assertWellFormed(parts)
    const call = parts.find((p) => p.type === "tool-call")
    expect(call).toMatchObject({ toolCallId: "t-bash" })
    // Interrupted mid-input: the partial JSON is kept so the tool card is not empty.
    expect(JSON.parse(call!.input)).toEqual({ partialInput: '{"command":"sl' })
    expect(parts.at(-1)).toMatchObject({ type: "tool-result", toolCallId: "t-bash", result: "Interrupted", isError: true })
    // finalize is idempotent.
    const count = parts.length
    translator.finalize("completed")
    expect(parts.length).toBe(count)
  })

  test("keeps a tool result that arrives before content_block_stop", () => {
    const { parts, translator, feed } = makeTranslator()
    feed(
      se({ type: "message_start", message: { id: "m1" } }),
      se({ type: "content_block_start", index: 0, content_block: { type: "tool_use", id: "t1", name: "Bash" } }),
      { type: "assistant", parent_tool_use_id: null, message: { content: [{ type: "tool_use", id: "t1", name: "Bash", input: { command: "ls" } }] } },
      { type: "user", parent_tool_use_id: null, message: { content: [{ type: "tool_result", tool_use_id: "t1", content: "ok" }] } },
      se({ type: "content_block_stop", index: 0 }),
    )
    translator.finalize("completed")
    assertWellFormed(parts)
    expect(parts.filter((p) => p.type === "tool-call")).toHaveLength(1)
    const results = parts.filter((p) => p.type === "tool-result")
    expect(results).toHaveLength(1)
    expect(results[0]).toMatchObject({ toolCallId: "t1", result: "ok", isError: false })
  })

  test("drops a tool input abandoned by a restarted message", () => {
    const { parts, translator, feed } = makeTranslator()
    feed(
      se({ type: "message_start", message: { id: "m1" } }),
      se({ type: "content_block_start", index: 0, content_block: { type: "tool_use", id: "t1", name: "Bash" } }),
      se({ type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: '{"comm' } }),
      se({ type: "message_start", message: { id: "m1-retry" } }),
      se({ type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }),
      se({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "hi" } }),
      se({ type: "content_block_stop", index: 0 }),
    )
    translator.finalize("completed")
    assertWellFormed(parts)
    expect(parts.some((p) => p.type === "tool-call" || p.type === "tool-result")).toBe(false)
  })

  test("a background command gets only its end line, naming it", () => {
    const { parts, feed } = makeTranslator()
    feed(
      { type: "system", subtype: "task_started", tool_use_id: "b1", task_id: "t1", task_type: "local_bash", description: "npm run dev", is_backgrounded: true },
      { type: "system", subtype: "task_notification", tool_use_id: "b1", task_id: "t1", status: "completed" },
    )
    const progress = parts.filter((p) => p.type === "reasoning-delta").map((p) => p.delta).join("")
    expect(progress).toBe("✓ Background task completed: npm run dev\n")
  })

  describe("background tasks, as Claude Code reports them", () => {
    const lines = (parts: any[]) => parts.filter((p) => p.type === "reasoning-delta").map((p) => p.delta).join("")
    const setup = () => {
      let clock = 0
      const made = makeTranslator({ now: () => clock })
      return { ...made, tick: (ms: number) => (clock += ms) }
    }

    test("a workflow stays in Running now after its launch result, with each of its running agents", () => {
      const { feed, translator } = setup()
      const shown = () => translator.activity.map((a) => `${a.kind}:${a.kind === "task" ? a.label : a.label + ":" + a.tools}`)
      const agent = (index: number, state: string, extra = {}) => ({ type: "workflow_agent", index, label: `w-${index}`, state, startedAt: 1, ...extra })
      feed(
        { type: "assistant", message: { content: [{ type: "tool_use", id: "wf", name: "Workflow", input: { script: "x" } }] } },
        { type: "system", subtype: "background_tasks_changed", tasks: [{ task_id: "W", run_id: "r1", task_type: "local_workflow", description: "probe" }] },
        { type: "system", subtype: "task_started", tool_use_id: "wf", task_id: "W", run_id: "r1", task_type: "local_workflow", description: "probe" },
        { type: "user", message: { content: [{ type: "tool_result", tool_use_id: "wf", content: "Workflow launched in background." }] } },
      )
      expect(shown()).toEqual(["task:Workflow"])
      feed({ type: "system", subtype: "task_progress", tool_use_id: "wf", task_id: "W", run_id: "r1", workflow_progress: [agent(1, "start"), agent(2, "start", { startedAt: undefined })] })
      expect(shown()).toEqual(["task:Workflow", "subagent:w-1:0"])
      feed(
        { type: "system", subtype: "task_progress", tool_use_id: "wf", task_id: "W", run_id: "r1", workflow_progress: [agent(1, "progress"), agent(2, "start")] },
        { type: "system", subtype: "task_progress", tool_use_id: "wf", task_id: "W", run_id: "r1", workflow_agent_tool_calls: [{ index: 2, toolCalls: 3 }] },
      )
      expect(shown()).toEqual(["task:Workflow", "subagent:w-1:0", "subagent:w-2:3"])
      // Only the workflow can be stopped, not one of its agents.
      expect(translator.activity.map((a) => Boolean(a.stoppable))).toEqual([true, false, false])
      feed({ type: "system", subtype: "task_progress", tool_use_id: "wf", task_id: "W", run_id: "r1", workflow_progress: [agent(1, "done"), agent(2, "progress")] })
      expect(shown()).toEqual(["task:Workflow", "subagent:w-2:3"])
      feed({ type: "system", subtype: "task_notification", tool_use_id: "wf", task_id: "W", run_id: "r1", status: "completed" })
      expect(shown()).toEqual([])
    })

    test("a workflow's agents reported before its start are listed with it, also in a subagent's workflow", () => {
      const { feed, translator } = setup()
      const owner = { parent_task_id: "A", owned_by_subagent: true }
      feed(
        { type: "system", subtype: "background_tasks_changed", tasks: [{ task_id: "W", run_id: "r1", task_type: "local_workflow", description: "probe", parent_task_id: "A" }] },
        { type: "system", subtype: "task_progress", task_id: "W", run_id: "r1", task_type: "local_workflow", ...owner, last_tool_name: "Read", workflow_progress: [{ type: "workflow_agent", index: 1, label: "w-1", state: "start", startedAt: 1 }] },
        { type: "system", subtype: "task_started", tool_use_id: "wf", task_id: "W", run_id: "r1", task_type: "local_workflow", description: "probe", ...owner },
      )
      expect(translator.activity.map((a) => a.id)).toEqual(["wf", "wf:1"])
      feed({ type: "system", subtype: "task_progress", tool_use_id: "wf", task_id: "W", run_id: "r1", workflow_agent_tool_calls: [{ index: 1, toolCalls: 4 }] })
      expect(translator.activity[1].tools).toBe(4)
    })

    test("late progress of a finished run doesn't take over the run that replaced it", () => {
      const { feed, translator } = setup()
      const event = (subtype: string, run: string, extra = {}) => ({ type: "system", subtype, tool_use_id: "ag", task_id: "A", run_id: run, task_type: "local_agent", subagent_type: "general-purpose", is_backgrounded: true, ...extra })
      feed(event("task_started", "r1"), event("task_notification", "r1", { status: "completed" }), event("task_started", "r2"), event("task_progress", "r1", { last_tool_name: "Old" }), event("task_started", "r1"))
      expect(translator.activity.map((a) => a.lastAction)).toEqual([undefined])
      feed(event("task_notification", "r2", { status: "completed" }))
      expect(translator.activity).toEqual([])
    })

    test("an agent woken with SendMessage keeps its one entry", () => {
      const { feed, translator } = setup()
      const started = (id: string, run: string) => ({ type: "system", subtype: "task_started", tool_use_id: id, task_id: "A", run_id: run, task_type: "local_agent", subagent_type: "general-purpose", description: "quick", is_backgrounded: true })
      const bash = { type: "assistant", parent_tool_use_id: "ag", agent_id: "A", message: { content: [{ type: "tool_use", id: "b", name: "Bash", input: { command: "sleep 1" } }] } }
      const listed = { type: "system", subtype: "background_tasks_changed", tasks: [{ task_id: "A", run_id: "r2", task_type: "local_agent", subagent_type: "general-purpose" }] }
      feed(
        { type: "assistant", message: { content: [{ type: "tool_use", id: "ag", name: "Agent", input: { subagent_type: "general-purpose", description: "quick" } }] } },
        started("ag", "r1"),
        { type: "system", subtype: "task_notification", tool_use_id: "ag", task_id: "A", run_id: "r1", status: "completed" },
        listed, started("send", "r2"), bash,
      )
      expect(translator.activity.map((a) => [a.id, a.tools])).toEqual([["ag", 1]])
      feed({ type: "system", subtype: "task_notification", tool_use_id: "send", task_id: "A", run_id: "r2", status: "completed" })
      expect(translator.activity).toEqual([])
      // An agent of an earlier process: only the SendMessage call is known here.
      const later = setup()
      later.feed(listed, started("send", "r2"), bash)
      expect(later.translator.activity.map((a) => [a.id, a.tools])).toEqual([["send", 1]])
    })

    test("a subagent's own background command is part of it: no lines, no entry", () => {
      const { parts, feed, translator } = setup()
      feed(
        { type: "assistant", message: { content: [{ type: "tool_use", id: "ag", name: "Agent", input: { subagent_type: "general-purpose", description: "Count", run_in_background: true } }] } },
        { type: "system", subtype: "task_started", tool_use_id: "ag", task_id: "A", task_type: "local_agent", subagent_type: "general-purpose", description: "Count", is_backgrounded: true },
        { type: "assistant", parent_tool_use_id: "ag", message: { content: [{ type: "tool_use", id: "sb", name: "Bash", input: { command: "sleep 3", run_in_background: true } }] } },
        { type: "system", subtype: "task_started", tool_use_id: "sb", task_id: "S", task_type: "local_bash", owned_by_subagent: true, parent_task_id: "A", description: "sleep", is_backgrounded: true },
        { type: "system", subtype: "task_notification", tool_use_id: "sb", task_id: "S", owned_by_subagent: true, status: "completed", summary: "Background command done" },
      )
      expect(translator.activity.map((a) => a.id)).toEqual(["ag"])
      expect(translator.activity[0].tools).toBe(1)
      expect(lines(parts)).toBe("▸ Subagent general-purpose started in background: Count\n")
    })

    // The events Claude Code 2.1.332 sent for a background agent that started its own background
    // command and ended its turn to wait for it (probe W, claude1).
    const waitingAgent = () => [
      { type: "assistant", message: { content: [{ type: "tool_use", id: "ag", name: "Agent", input: { subagent_type: "general-purpose", description: "Run tests", run_in_background: true } }] } },
      { type: "system", subtype: "background_tasks_changed", tasks: [{ task_id: "A", run_id: "r1", task_type: "local_agent", subagent_type: "general-purpose" }] },
      { type: "system", subtype: "task_started", task_id: "A", run_id: "r1", tool_use_id: "ag", subagent_type: "general-purpose", description: "Run tests", is_backgrounded: true, task_type: "local_agent" },
      { type: "assistant", parent_tool_use_id: "ag", message: { content: [{ type: "tool_use", id: "sb", name: "Bash", input: { command: "npm test", run_in_background: true } }] } },
      { type: "system", subtype: "background_tasks_changed", tasks: [{ task_id: "A", run_id: "r1", task_type: "local_agent" }, { task_id: "S", run_id: "s1", task_type: "local_bash", parent_task_id: "A" }] },
      { type: "system", subtype: "task_started", task_id: "S", run_id: "s1", owned_by_subagent: true, tool_use_id: "sb", is_backgrounded: true, parent_task_id: "A", task_type: "local_bash" },
      { type: "system", subtype: "task_updated", task_id: "A", run_id: "r1", patch: { status: "completed" } },
      { type: "system", subtype: "task_notification", task_id: "A", run_id: "r1", tool_use_id: "ag", status: "completed", summary: "WAITING", usage: { tool_uses: 1 } },
      { type: "system", subtype: "background_tasks_changed", tasks: [{ task_id: "S", run_id: "s1", task_type: "local_bash", parent_task_id: "A" }] },
    ]

    test("a subagent waiting on its own background command stays in Running now until it resumes and ends", () => {
      const { parts, feed, translator, tick } = setup()
      feed(...waitingAgent())
      expect(translator.activity.map((a) => [a.id, a.lastAction])).toEqual([["ag", "Waiting for its own background work"]])
      expect(translator.lastNoticeWaiting).toBe(true)
      expect(translator.backgroundIdle).toBe(false)
      // Minutes of silence while its command runs: still there.
      tick(600_000)
      feed({ type: "system", subtype: "background_tasks_changed", tasks: [{ task_id: "S", run_id: "s1", task_type: "local_bash", parent_task_id: "A" }] })
      expect(translator.activity.map((a) => a.id)).toEqual(["ag"])
      // Its command ends; Claude Code resumes it in a new run.
      feed(
        { type: "system", subtype: "task_notification", task_id: "S", run_id: "s1", owned_by_subagent: true, tool_use_id: "sb", status: "completed", summary: "done" },
        { type: "system", subtype: "background_tasks_changed", tasks: [] },
        { type: "system", subtype: "background_tasks_changed", tasks: [{ task_id: "A", run_id: "r2", task_type: "local_agent" }] },
        { type: "system", subtype: "task_started", task_id: "A", run_id: "r2", tool_use_id: "ag", subagent_type: "general-purpose", description: "Run tests", is_backgrounded: true, task_type: "local_agent" },
      )
      expect(translator.activity.map((a) => [a.id, a.lastAction])).toEqual([["ag", undefined]])
      feed(
        { type: "system", subtype: "task_notification", task_id: "A", run_id: "r2", tool_use_id: "ag", status: "completed", summary: "RESULT 42", summary_is_report: true, usage: { tool_uses: 2 } },
        { type: "system", subtype: "background_tasks_changed", tasks: [] },
      )
      expect(translator.activity).toEqual([])
      expect(translator.lastNoticeWaiting).toBe(false)
      const text = lines(parts)
      expect(text).toContain("▸ Subagent general-purpose started in background: Run tests\n")
      expect(text).toContain("… Subagent general-purpose is waiting on its own background work: WAITING\n")
      expect(text.match(/resumed/g)?.length).toBe(1)
      expect(text).toContain("✓ Subagent general-purpose completed")
      expect(text).toContain(": RESULT 42\n")
      expect(text.match(/✓/g)?.length).toBe(1)
    })

    test("a waiting subagent whose commands are gone and that never resumes ends after the grace", () => {
      const { feed, translator, tick } = setup()
      feed(...waitingAgent(), { type: "system", subtype: "background_tasks_changed", tasks: [] })
      expect(translator.activity.map((a) => a.id)).toEqual(["ag"])
      tick(9_000)
      feed({ type: "system", subtype: "background_tasks_changed", tasks: [] })
      expect(translator.activity.map((a) => a.id)).toEqual(["ag"])
      tick(1_001)
      feed({ type: "system", subtype: "background_tasks_changed", tasks: [] })
      expect(translator.activity).toEqual([])
    })

    test("Claude Code's task list ends entries whose notification never came", () => {
      const { feed, translator, tick } = setup()
      feed(
        { type: "system", subtype: "task_started", tool_use_id: "ag", task_id: "A", task_type: "local_agent", subagent_type: "general-purpose", is_backgrounded: true },
        { type: "system", subtype: "task_started", tool_use_id: "b1", task_id: "B", task_type: "local_bash", description: "until grep -q done log", is_backgrounded: true },
        // Messages of an agent whose start this process didn't see: named by its progress.
        { type: "assistant", parent_tool_use_id: "old", message: { content: [{ type: "text", text: "I finished the pass" }] } },
        { type: "system", subtype: "task_progress", tool_use_id: "old", task_id: "O", subagent_type: "Explore", description: "Reading" },
        // A just-launched background Agent call, not yet reported as a task, isn't ended by the list.
        { type: "assistant", message: { content: [{ type: "tool_use", id: "new", name: "Agent", input: { subagent_type: "general-purpose", run_in_background: true } }] } },
      )
      expect(translator.activity.find((a) => a.id === "old")?.label).toBe("Explore")
      feed({ type: "system", subtype: "background_tasks_changed", tasks: [{ task_id: "A", task_type: "local_agent" }] })
      expect(translator.activity.map((a) => a.id).sort()).toEqual(["ag", "new"])
      tick(11_000)
      feed({ type: "system", subtype: "background_tasks_changed", tasks: [] })
      expect(translator.activity).toEqual([])
    })

    test("a subagent's command known only by task id stays hidden when a later notice has both ids", () => {
      const { parts, feed, translator } = setup()
      feed(
        { type: "system", subtype: "task_started", task_id: "S", task_type: "local_bash", owned_by_subagent: true, parent_task_id: "A", description: "sleep" },
        { type: "system", subtype: "task_notification", task_id: "S", tool_use_id: "sb", status: "completed", summary: "done" },
        // Also from the task list alone: a command with a parent task is the subagent's.
        { type: "system", subtype: "background_tasks_changed", tasks: [{ task_id: "S2", task_type: "local_bash", parent_task_id: "A" }] },
        { type: "system", subtype: "task_notification", task_id: "S2", tool_use_id: "sb2", status: "completed" },
        // A nested agent with a parent task is still an agent.
        { type: "system", subtype: "task_started", task_id: "N", tool_use_id: "nest", task_type: "local_agent", subagent_type: "Explore", parent_task_id: "A", is_backgrounded: true },
      )
      expect(lines(parts)).toBe("▸ Subagent Explore started in background\n")
      expect(translator.activity.map((a) => a.id)).toEqual(["nest"])
    })

    test("entries given a grace period are checked again when it ends; nested foreground agents stay", async () => {
      const { feed, translator, tick } = setup()
      feed(
        // A nested foreground agent (its call seen inside a subagent).
        { type: "assistant", parent_tool_use_id: "top", message: { content: [{ type: "tool_use", id: "fg", name: "Agent", input: { subagent_type: "Explore" } }] } },
        { type: "assistant", parent_tool_use_id: "fg", message: { content: [{ type: "tool_use", id: "r", name: "Read", input: { file_path: "x" } }] } },
        // An agent known only from its messages.
        { type: "assistant", parent_tool_use_id: "ghost", message: { content: [{ type: "text", text: "still here?" }] } },
      )
      tick(9_990)
      feed({ type: "system", subtype: "background_tasks_changed", tasks: [] })
      expect(translator.activity.map((a) => a.id).sort()).toEqual(["fg", "ghost", "top"])
      tick(20)
      await new Promise((r) => setTimeout(r, 40))
      // "top" and "ghost" were seen only through messages; "fg"'s foreground call was seen.
      expect(translator.activity.map((a) => a.id)).toEqual(["fg"])
    })

    test("a missing end notice still gets an end line, and a late one changes nothing", () => {
      const { parts, feed, translator, tick } = setup()
      feed(
        { type: "system", subtype: "task_started", tool_use_id: "ag", task_id: "A", run_id: "r1", task_type: "local_agent", subagent_type: "general-purpose", is_backgrounded: true },
        { type: "system", subtype: "task_started", tool_use_id: "b1", task_id: "B", run_id: "rb", task_type: "local_bash", description: "npm test", is_backgrounded: true },
      )
      tick(5_000)
      feed(
        { type: "system", subtype: "task_updated", task_id: "A", run_id: "r1", patch: { status: "completed" } },
        { type: "system", subtype: "task_updated", task_id: "B", run_id: "rb", patch: { status: "failed" } },
        { type: "system", subtype: "background_tasks_changed", tasks: [] },
        // The agent resumes (new run); the first run's late notice must not close it.
        { type: "system", subtype: "task_started", tool_use_id: "ag", task_id: "A", run_id: "r2", task_type: "local_agent", subagent_type: "general-purpose", is_backgrounded: true },
        { type: "system", subtype: "task_notification", tool_use_id: "ag", task_id: "A", run_id: "r1", status: "completed", summary: "late" },
      )
      expect(lines(parts)).toBe(
        "▸ Subagent general-purpose started in background\n" +
        "✓ Subagent general-purpose completed in 5s\n✗ Background task failed in 5s: npm test\n" +
        "▸ Subagent general-purpose resumed in background\n",
      )
      expect(translator.activity.map((a) => a.id)).toEqual(["ag"])
    })

    test("a task listed before its start maps later, and a grace recheck doesn't end it", async () => {
      const { parts, feed, translator, tick } = setup()
      feed(
        { type: "assistant", parent_tool_use_id: "ghost", message: { content: [{ type: "text", text: "hm" }] } },
        { type: "assistant", message: { content: [{ type: "tool_use", id: "agent", name: "Agent", input: { subagent_type: "general-purpose", run_in_background: true } }] } },
      )
      tick(9_990)
      // The list names task A before task_started maps A to "agent".
      feed(
        { type: "system", subtype: "background_tasks_changed", tasks: [{ task_id: "A", task_type: "local_agent" }] },
        { type: "system", subtype: "task_started", tool_use_id: "agent", task_id: "A", task_type: "local_agent", subagent_type: "general-purpose", is_backgrounded: true },
      )
      tick(20)
      await new Promise((r) => setTimeout(r, 40))
      expect(translator.activity.map((a) => a.id)).toEqual(["agent"])
      feed({ type: "system", subtype: "task_notification", tool_use_id: "agent", task_id: "A", status: "completed", summary: "ok" })
      expect(lines(parts)).toContain("✓ Subagent general-purpose completed")
    })

    test("a run first seen through progress gets one end line", () => {
      const { parts, feed } = setup()
      feed(
        { type: "system", subtype: "task_progress", tool_use_id: "old", task_id: "O", run_id: "r9", subagent_type: "Explore", description: "Reading" },
        { type: "assistant", parent_tool_use_id: "old", message: { content: [{ type: "text", text: "working" }] } },
        { type: "system", subtype: "task_updated", task_id: "O", run_id: "r9", patch: { status: "completed" } },
        { type: "system", subtype: "background_tasks_changed", tasks: [] },
        { type: "system", subtype: "task_notification", tool_use_id: "old", task_id: "O", run_id: "r9", status: "completed", summary: "late" },
      )
      expect(lines(parts)).toBe("✓ Subagent Explore completed\n")
    })

    test("an explicit ownership flag counts even without a task type; a bare parent task id doesn't", () => {
      const { parts, feed, translator } = setup()
      feed(
        { type: "system", subtype: "task_notification", tool_use_id: "sb", task_id: "S", owned_by_subagent: true, status: "completed", summary: "Background command done" },
        { type: "system", subtype: "task_started", tool_use_id: "x", task_id: "X", parent_task_id: "A", subagent_type: "Explore", is_backgrounded: true },
      )
      expect(lines(parts)).toBe("▸ Subagent Explore started in background\n")
      expect(translator.activity.map((a) => a.id)).toEqual(["x"])
    })

    test("a stopped translator publishes nothing more", async () => {
      let published = 0
      let clock = 0
      const { feed, translator } = makeTranslator({ now: () => clock, onActivity: () => published++ })
      feed({ type: "assistant", parent_tool_use_id: "a", message: { content: [{ type: "text", text: "x" }] } })
      feed({ type: "assistant", parent_tool_use_id: "b", message: { content: [{ type: "text", text: "y" }] } })
      clock = 9_995
      feed({ type: "system", subtype: "background_tasks_changed", tasks: [] })
      translator.stop()
      const before = published
      clock = 20_000
      await new Promise((r) => setTimeout(r, 30))
      expect(published).toBe(before)
    })

    test("a resume seen only through the task list and progress still shows, with one line", () => {
      for (const lateStart of [false, true]) {
        const { parts, feed, translator } = setup()
        feed(
          { type: "system", subtype: "task_started", tool_use_id: "ag", task_id: "A", run_id: "r1", task_type: "local_agent", subagent_type: "general-purpose", is_backgrounded: true },
          { type: "system", subtype: "task_notification", tool_use_id: "ag", task_id: "A", run_id: "r1", status: "completed", summary: "first" },
          { type: "system", subtype: "background_tasks_changed", tasks: [{ task_id: "A", run_id: "r2", task_type: "local_agent", subagent_type: "general-purpose" }] },
        )
        if (lateStart) feed({ type: "system", subtype: "task_started", tool_use_id: "ag", task_id: "A", run_id: "r2", task_type: "local_agent", subagent_type: "general-purpose", is_backgrounded: true })
        feed({ type: "system", subtype: "task_progress", tool_use_id: "ag", task_id: "A", run_id: "r2", subagent_type: "general-purpose", last_tool_name: "Read", usage: { tool_uses: 1 } })
        expect(translator.activity.map((a) => a.id)).toEqual(["ag"])
        feed({ type: "system", subtype: "task_notification", tool_use_id: "ag", task_id: "A", run_id: "r2", status: "completed", summary: "second" })
        expect(lines(parts)).toBe(
          "▸ Subagent general-purpose started in background\n✓ Subagent general-purpose completed: first\n" +
          "▸ Subagent general-purpose resumed in background\n✓ Subagent general-purpose completed · 1 tool: second\n",
        )
        expect(translator.activity).toEqual([])
      }
    })

    test("an agent woken again after it finished says resumed", () => {
      const { parts, feed, translator } = setup()
      feed(
        { type: "system", subtype: "task_started", tool_use_id: "ag", task_id: "A", task_type: "local_agent", subagent_type: "general-purpose", is_backgrounded: true },
        { type: "system", subtype: "task_notification", tool_use_id: "ag", task_id: "A", status: "completed", summary: "first" },
        { type: "system", subtype: "task_started", tool_use_id: "ag", task_id: "A", task_type: "local_agent", subagent_type: "general-purpose", is_backgrounded: true },
        { type: "assistant", parent_tool_use_id: "ag", message: { content: [{ type: "tool_use", id: "r", name: "Read", input: { file_path: "x" } }] } },
      )
      expect(lines(parts)).toBe(
        "▸ Subagent general-purpose started in background\n✓ Subagent general-purpose completed: first\n▸ Subagent general-purpose resumed in background\n",
      )
      expect(translator.activity).toMatchObject([{ id: "ag", tools: 1 }])
    })
  })

  test("caps large tool results", () => {
    const { parts, feed } = makeTranslator()
    feed(
      { type: "assistant", message: { content: [{ type: "tool_use", id: "t1", name: "Bash", input: {} }] } },
      { type: "user", message: { content: [{ type: "tool_result", tool_use_id: "t1", content: "x".repeat(MAX_TOOL_RESULT_CHARS + 50) }] } },
    )
    const result = parts.find((p) => p.type === "tool-result")
    expect(result.result.length).toBe(MAX_TOOL_RESULT_CHARS)
  })
})

describe("stream-translator helpers", () => {
  test("toolResultToText flattens content blocks", () => {
    expect(toolResultToText("plain")).toBe("plain")
    expect(toolResultToText([{ type: "text", text: "a" }, { type: "image" }, { type: "text", text: "b" }])).toBe("a\n[image]\nb")
    expect(toolResultToText(undefined)).toBe("")
  })

  test("summarizeToolInput picks the most useful field per tool", () => {
    expect(summarizeToolInput("Bash", { command: "npm test", description: "Run tests" })).toBe("npm test")
    expect(summarizeToolInput("Edit", { file_path: "src/a.ts", old_string: "x" })).toBe("src/a.ts")
    expect(summarizeToolInput("Grep", { pattern: "foo", path: "src" })).toBe("foo in src")
    expect(summarizeToolInput("Custom", { query: "q" })).toBe("q")
    expect(summarizeToolInput("Bash", null)).toBe("")
  })
})
