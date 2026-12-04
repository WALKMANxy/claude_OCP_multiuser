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

function makeTranslator() {
  const parts: any[] = []
  const translator = new ClaudeStreamTranslator((p) => parts.push(p), META)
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

  test("surfaces subagent activity as reasoning progress lines without splitting streamed text", () => {
    const { parts, translator, feed } = makeTranslator()
    feed(...backgroundSubagentRun())
    translator.finalize("completed")
    assertWellFormed(parts)

    // Main reply text is intact and never includes subagent partial deltas.
    const texts = parts.filter((p) => p.type === "text-delta").map((p) => p.delta)
    expect(texts).toEqual(["Runn", "ing", "Done"])
    expect(translator.emittedAnyText).toBe(true)

    const progress = parts
      .filter((p) => p.type === "reasoning-delta" && String(p.id).startsWith("subagent-"))
      .map((p) => p.delta)
      .join("")
    expect(progress).toContain("▸ Subagent general-purpose started in background: Run echo hi")
    expect(progress).toContain("[general-purpose] Bash: echo hi")
    expect(progress).toContain("[general-purpose] The command `echo hi` returned exactly `hi`.")
    expect(progress).toContain("✓ Subagent general-purpose completed: The command `echo hi` returned exactly `hi`.")
    // task_progress is redundant once subagent messages are visible.
    expect(progress.match(/Bash/g)).toHaveLength(1)

    // The Bash progress line arrived while "Runn|ing" was streaming: it is emitted after that text block ends.
    const textEnd = parts.findIndex((p) => p.type === "text-end")
    const bashLine = parts.findIndex((p) => p.type === "reasoning-delta" && String(p.delta).includes("Bash: echo hi"))
    expect(bashLine).toBeGreaterThan(textEnd)
    // Subagent tool calls are not emitted as top-level tool parts.
    expect(parts.some((p) => p.type === "tool-call" && p.toolCallId === BASH_IN_AGENT)).toBe(false)
  })

  test("falls back to task_progress when no subagent messages are reported", () => {
    const { parts, feed } = makeTranslator()
    feed(
      { type: "system", subtype: "task_started", tool_use_id: "a1", subagent_type: "Explore", description: "Find X" },
      { type: "system", subtype: "task_progress", tool_use_id: "a1", last_tool_name: "Grep" },
      { type: "system", subtype: "task_progress", tool_use_id: "a1", last_tool_name: "Grep" },
      { type: "system", subtype: "task_progress", tool_use_id: "a1", last_tool_name: "Read" },
      { type: "system", subtype: "task_notification", tool_use_id: "a1", status: "failed" },
    )
    assertWellFormed(parts)
    const progress = parts.filter((p) => p.type === "reasoning-delta").map((p) => p.delta).join("")
    expect(progress).toBe(
      "▸ Subagent Explore started: Find X\n[Explore] Grep\n[Explore] Read\n✗ Subagent Explore failed\n",
    )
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

  test("labels non-agent background tasks as background tasks", () => {
    const { parts, feed } = makeTranslator()
    feed(
      { type: "system", subtype: "task_started", tool_use_id: "b1", task_type: "local_bash", description: "npm run dev", is_backgrounded: true },
      { type: "system", subtype: "task_notification", tool_use_id: "b1", status: "completed" },
    )
    const progress = parts.filter((p) => p.type === "reasoning-delta").map((p) => p.delta).join("")
    expect(progress).toBe("▸ Background task started: npm run dev\n✓ Background task completed\n")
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
