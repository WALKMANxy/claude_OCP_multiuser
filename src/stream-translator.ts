import type { LanguageModelV3StreamPart, SharedV3ProviderMetadata } from "@ai-sdk/provider"

/** Max characters kept from a single tool result forwarded to OpenCode. */
export const MAX_TOOL_RESULT_CHARS = 30_000
/** Max characters of a subagent text or tool summary shown in a progress line. */
const MAX_PROGRESS_SNIPPET = 160
/** Max characters of a subagent's latest action in the live status. */
const MAX_ACTIVITY_ACTION = 120
/** How long an entry Claude Code hasn't reported as a task may be missing from its task list. */
const UNLISTED_GRACE_MS = 10_000
/** Running now's latest action of a subagent waiting on its own background commands. */
const WAITING_ACTION = "Waiting for its own background work"

const AGENT_TOOL_NAMES = new Set(["Agent", "Task"])
const TOOL_USE_BLOCK_TYPES = new Set(["tool_use", "server_tool_use", "mcp_tool_use"])

interface PendingToolInput {
  readonly id: string
  readonly name: string
  json: string
  finalInput?: unknown
}

export interface MainCallUsage {
  inputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
  outputTokens: number
}

interface EmittedToolCall {
  readonly name: string
  resolved: boolean
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim()
}

/** True for `task_*` events about a subagent (as opposed to e.g. a background shell command). */
function isAgentTask(msg: any): boolean {
  if (typeof msg?.subagent_type === "string" && msg.subagent_type) return true
  return msg?.task_type === undefined || msg?.task_type === "local_agent" || msg?.task_type === "remote_agent"
}

function stringifyInput(input: unknown): string {
  if (input === undefined || input === null) return "{}"
  try {
    return JSON.stringify(input)
  } catch {
    return "{}"
  }
}

/** Flattens a Claude `tool_result` content payload to plain text. */
export function toolResultToText(content: unknown): string {
  if (typeof content === "string") return content
  if (!Array.isArray(content)) {
    if (content === undefined || content === null) return ""
    try {
      return JSON.stringify(content)
    } catch {
      return String(content)
    }
  }
  const chunks: string[] = []
  for (const block of content) {
    if (!block || typeof block !== "object") continue
    if (block.type === "text" && typeof block.text === "string") chunks.push(block.text)
    else if (block.type === "image") chunks.push("[image]")
    else if (block.type === "document") chunks.push("[document]")
    else if (typeof block.type === "string") chunks.push(`[${block.type}]`)
  }
  return chunks.join("\n")
}

/** Short human summary of a tool input, e.g. the command of a Bash call. */
export function summarizeToolInput(name: string, input: unknown): string {
  if (!input || typeof input !== "object") return ""
  const i = input as Record<string, unknown>
  const pick = (...keys: string[]) => {
    for (const key of keys) {
      const value = i[key]
      if (typeof value === "string" && value.trim()) return value
    }
    return ""
  }
  let summary: string
  switch (name) {
    case "Bash":
    case "PowerShell":
      summary = pick("command", "description")
      break
    case "Read":
    case "Edit":
    case "Write":
    case "MultiEdit":
    case "NotebookEdit":
      summary = pick("file_path", "notebook_path", "path")
      break
    case "Grep":
    case "Glob":
      summary = [pick("pattern"), pick("path")].filter(Boolean).join(" in ")
      break
    case "WebFetch":
      summary = pick("url")
      break
    case "WebSearch":
      summary = pick("query")
      break
    case "Agent":
    case "Task":
      summary = pick("description", "prompt")
      break
    default:
      summary = pick("description", "command", "file_path", "path", "pattern", "query", "url", "prompt")
  }
  return truncate(oneLine(summary), MAX_PROGRESS_SNIPPET)
}

/**
 * Translates Claude Code `stream-json` lines (with `--verbose --include-partial-messages`)
 * into AI SDK `LanguageModelV3StreamPart`s:
 * - main-thread text and thinking deltas -> text / reasoning parts
 * - main-thread tool calls -> provider-executed `tool-input-*`, `tool-call`, `tool-result`
 * - subagent activity (`parent_tool_use_id` messages, `task_*` system events) -> short
 *   reasoning progress lines, emitted between main-thread blocks so streamed text is never split
 */
export class ClaudeStreamTranslator {
  private openTextId: string | null = null
  private openReasoningId: string | null = null
  private blockCounter = 0
  private anyText = false
  private runText = false
  /** Tool-use blocks currently streaming, keyed by content block index. */
  private readonly pendingByIndex = new Map<number, PendingToolInput>()
  private readonly pendingById = new Map<string, PendingToolInput>()
  private readonly emittedCalls = new Map<string, EmittedToolCall>()
  /** Agent tool_use id -> display label (subagent type or description). */
  private readonly agentLabels = new Map<string, string>()
  /** Agent tool_use ids for which subagent messages were seen (so task_progress is redundant). */
  private readonly agentsWithMessages = new Set<string>()
  private readonly lastProgressTool = new Map<string, string>()
  /** tool_use id of a background task -> "Subagent" or "Background task". */
  private readonly taskKinds = new Map<string, string>()
  private progressQueue: string[] = []
  /** Subagents and background tasks running now, by their tool_use id (live status only). */
  private readonly running = new Map<string, SubagentActivity>()
  /** Recently finished entries (a task_notification may follow a foreground agent's result). */
  private readonly finished = new Map<string, SubagentActivity>()
  /** task_id -> tool_use id, for task events that carry only the task id. */
  private readonly taskIds = new Map<string, string>()
  /** Agents a workflow started (Claude Code reports them only in its progress), by workflow and index. */
  private readonly workflowAgents = new Map<string, Map<number, SubagentActivity>>()
  /** Background commands a subagent started: part of that subagent, never shown on their own. */
  private readonly ownedTasks = new Set<string>()
  /** A task's raw id -> the raw id of the subagent that started it. */
  private readonly taskParents = new Map<string, string>()
  /**
   * Subagents that ended their turn to wait for their own background commands (Claude Code
   * reports them completed, and resumes them when those end): still in Running now. By entry id,
   * with the agent's raw task id and when its commands were last seen gone.
   */
  private readonly waiting = new Map<string, { taskId: string; orphanedAt?: number }>()
  private waitingNotice = false
  /** Entries Claude Code reported as tasks (so its background task list speaks for them). */
  private readonly knownTasks = new Set<string>()
  /** Entries made from a subagent's messages without seeing it start (e.g. a resumed agent). */
  private readonly unverified = new Set<string>()
  /** Agent calls seen (main thread or nested): whether each runs in the background. */
  private readonly agentCalls = new Map<string, boolean>()
  /** Latest status Claude Code reported for a task's current run (task_updated). */
  private readonly taskStatus = new Map<string, string>()
  /** Each task's current run, and runs already closed: a late notice for them changes nothing. */
  private readonly currentRun = new Map<string, string>()
  private readonly closedRuns = new Set<string>()
  /** Runs whose start (or resume) line was written. */
  private readonly announcedRuns = new Set<string>()
  /** Claude Code's latest background task list (raw task ids), and a recheck when a grace ends. */
  private lastListed?: Set<string>
  /** Whether every task in that list is a standalone command (no agent, nothing a subagent owns). */
  private graceTimer?: ReturnType<typeof setTimeout>
  /** The turn was finalized: no more lines or rechecks. */
  private done = false
  /** A thinking block started but nothing to show yet (empty thinking is never emitted). */
  private reasoningPending = false
  private lastCall: MainCallUsage | null = null
  private outputTokensTotal = 0
  private callOutputCounted = 0
  private compacting = false

  constructor(
    private readonly emit: (part: LanguageModelV3StreamPart) => void,
    private readonly meta: SharedV3ProviderMetadata,
    private readonly options?: {
      /**
       * Tools whose Claude Code `tool_use` blocks are not shown: OpenCode tools relayed over
       * MCP, which the bridge emits as OpenCode's own tool calls instead.
       */
      readonly suppressTool?: (name: string) => boolean
      /** Called whenever the running subagents change (see `activity`). */
      readonly onActivity?: () => void
      readonly now?: () => number
    },
  ) {}

  private now(): number {
    return this.options?.now?.() ?? Date.now()
  }

  get emittedAnyText(): boolean {
    return this.anyText
  }

  /** As emittedAnyText, since the last newAnswer. */
  get emittedRunText(): boolean {
    return this.runText
  }

  /** The same process goes on with another request: its answer may come only as its result's text. */
  newAnswer(): void {
    this.runText = false
  }

  /** Claude Code tool calls still streaming their input or waiting for their result. */
  get hasOpenToolCalls(): boolean {
    if (this.pendingById.size > 0) return true
    for (const call of this.emittedCalls.values()) if (!call.resolved) return true
    return false
  }

  /**
   * Usage of the last main-thread API call: its input is the real context size. Claude Code's
   * `result.usage` instead sums every call of the turn (each tool round re-reads the context),
   * which makes the context look many times larger than it is.
   */
  get lastCallUsage(): MainCallUsage | null {
    return this.lastCall
  }

  /** Output tokens of all main-thread API calls of the turn. */
  get totalOutputTokens(): number {
    return this.outputTokensTotal
  }

  private recordUsage(usage: any, phase: "start" | "delta"): void {
    if (!usage || typeof usage !== "object") return
    const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined)
    if (phase === "start") {
      this.callOutputCounted = 0
      this.lastCall = {
        inputTokens: num(usage.input_tokens) ?? 0,
        cacheReadTokens: num(usage.cache_read_input_tokens) ?? 0,
        cacheWriteTokens: num(usage.cache_creation_input_tokens) ?? 0,
        outputTokens: num(usage.output_tokens) ?? 0,
      }
    } else if (this.lastCall) {
      // message_delta carries cumulative counts for the current call.
      const input = num(usage.input_tokens)
      const read = num(usage.cache_read_input_tokens)
      const write = num(usage.cache_creation_input_tokens)
      if (input !== undefined) this.lastCall.inputTokens = input
      if (read !== undefined) this.lastCall.cacheReadTokens = read
      if (write !== undefined) this.lastCall.cacheWriteTokens = write
    }
    const out = num(usage.output_tokens)
    if (out !== undefined && this.lastCall) {
      this.lastCall.outputTokens = out
      if (out > this.callOutputCounted) {
        this.outputTokensTotal += out - this.callOutputCounted
        this.callOutputCounted = out
      }
    }
  }

  /** Handles one parsed stream-json line. Returns true if the line was consumed. */
  handle(msg: any): boolean {
    if (!msg || typeof msg !== "object") return false
    switch (msg.type) {
      case "stream_event":
        if (msg.parent_tool_use_id) {
          // Partial events from inside a subagent: never mix into the main reply.
          return true
        }
        if (msg.event) this.handleStreamEvent(msg.event)
        return true
      case "assistant":
        this.handleAssistant(msg)
        return true
      case "user":
        this.handleUser(msg)
        return true
      case "system":
        this.handleSystem(msg)
        return true
      default:
        return false
    }
  }

  /** Closes any open text/reasoning block and flushes queued subagent progress. */
  closeOpenBlocks(): void {
    this.closeTextAndReasoning()
    this.flushProgress()
  }

  /**
   * Closes Claude Code's open tool calls in the current OpenCode step with `note` as their
   * result (the step is about to end); results that arrive later are dropped from the stream
   * (Claude still gets them).
   */
  settleOpenToolCalls(note: string): void {
    this.closeOpenBlocks()
    for (const pending of [...this.pendingById.values()]) this.emitToolCall(pending)
    this.pendingByIndex.clear()
    this.pendingById.clear()
    for (const [id, call] of this.emittedCalls) {
      if (call.resolved) continue
      call.resolved = true
      this.emit({
        type: "tool-result",
        toolCallId: id,
        toolName: call.name,
        result: note,
        providerExecuted: true,
        dynamic: true,
        providerMetadata: this.meta,
      } as LanguageModelV3StreamPart)
    }
  }

  /**
   * Ends the turn: closes blocks, ends dangling tool inputs and resolves tool calls that
   * never got a result so OpenCode does not show them as running forever.
   */
  /**
   * Claude Code reports no background task running (its latest list is empty, or it never
   * listed one): nothing it would still wake an agent for.
   */
  get backgroundIdle(): boolean {
    return !this.lastListed || this.lastListed.size === 0
  }

  /** The latest agent notice said a subagent is waiting on its own background work, not done. */
  get lastNoticeWaiting(): boolean {
    return this.waitingNotice
  }

  /** Claude Code still lists a background command the subagent with this raw task id started. */
  private ownCommandsRunning(agentTaskId: string): boolean {
    if (!this.lastListed) return false
    for (const id of this.lastListed) if (this.taskParents.get(id) === agentTaskId) return true
    return false
  }

  /** Claude Code's own id of a task shown in Running now (the entry id is the tool call's). */
  rawTaskId(entryId: string): string | undefined {
    // Only what is still running: a foreground subagent is never in the background task list.
    if (!this.running.has(entryId)) return undefined
    for (const [raw, key] of this.taskIds) if (key === entryId) return raw
    return this.lastListed?.has(entryId) ? entryId : undefined
  }

  /** No more rechecks or activity updates (the process is gone, whichever way it ended). */
  stop(): void {
    this.done = true
    if (this.graceTimer) clearTimeout(this.graceTimer)
    this.graceTimer = undefined
  }

  finalize(reason: "completed" | "interrupted" | "failed"): void {
    this.stop()
    this.closeOpenBlocks()
    for (const pending of this.pendingById.values()) {
      this.emitToolCall(pending)
    }
    if (this.running.size > 0) {
      // The process is done: nothing it started is running any more.
      this.running.clear()
      this.workflowAgents.clear()
      this.activityChanged()
    }
    this.pendingByIndex.clear()
    this.pendingById.clear()
    for (const [id, call] of this.emittedCalls) {
      if (call.resolved) continue
      call.resolved = true
      this.emit({
        type: "tool-result",
        toolCallId: id,
        toolName: call.name,
        result:
          reason === "completed"
            ? "(no result reported by Claude Code)"
            : reason === "interrupted"
              ? "Interrupted"
              : "Failed",
        isError: reason !== "completed",
        providerExecuted: true,
        dynamic: true,
        providerMetadata: this.meta,
      } as LanguageModelV3StreamPart)
    }
  }

  private closeTextAndReasoning(): void {
    this.reasoningPending = false
    if (this.openTextId) {
      this.emit({ type: "text-end", id: this.openTextId, providerMetadata: this.meta })
      this.openTextId = null
    }
    if (this.openReasoningId) {
      this.emit({ type: "reasoning-end", id: this.openReasoningId, providerMetadata: this.meta })
      this.openReasoningId = null
    }
  }

  private ensureText(): string {
    if (!this.openTextId) {
      this.closeOpenBlocks()
      this.openTextId = `text-${++this.blockCounter}`
      this.emit({ type: "text-start", id: this.openTextId, providerMetadata: this.meta })
    }
    return this.openTextId
  }

  private ensureReasoning(): string {
    if (!this.openReasoningId) {
      this.closeOpenBlocks()
      this.openReasoningId = `reasoning-${++this.blockCounter}`
      this.emit({ type: "reasoning-start", id: this.openReasoningId, providerMetadata: this.meta })
    }
    return this.openReasoningId
  }

  private handleStreamEvent(ev: any): void {
    switch (ev.type) {
      case "message_delta":
        this.recordUsage(ev.usage, "delta")
        return
      case "message_start":
        this.recordUsage(ev.message?.usage, "start")
        // A new message (or a retry of an interrupted one): tool inputs still streaming from
        // the previous message never completed, so end them without emitting a call.
        this.discardPendingInputs()
        return
      case "content_block_start": {
        const block = ev.content_block ?? {}
        if (block.type === "text") {
          this.closeOpenBlocks()
          this.ensureText()
        } else if (block.type === "thinking") {
          this.closeOpenBlocks()
          // Opened on the first non-empty thinking text: a thinking block with no visible text
          // (only a signature) would otherwise leave an empty reasoning part in the chat.
          this.reasoningPending = true
        } else if (TOOL_USE_BLOCK_TYPES.has(block.type) && typeof block.id === "string") {
          this.startToolInput(ev.index, block.id, String(block.name ?? "tool"))
        } else if (typeof block.tool_use_id === "string") {
          // Server tool results (e.g. web_search_tool_result) arrive as content blocks.
          this.emitToolResult(block.tool_use_id, block.content, Boolean(block.is_error))
        }
        return
      }
      case "content_block_delta": {
        const delta = ev.delta
        if (!delta) return
        if (delta.type === "text_delta" && typeof delta.text === "string") {
          const id = this.ensureText()
          this.anyText = true
          this.runText = true
          this.emit({ type: "text-delta", id, delta: delta.text, providerMetadata: this.meta })
        } else if (delta.type === "thinking_delta" && typeof delta.thinking === "string") {
          if (!delta.thinking) return
          if (!this.openReasoningId && !this.reasoningPending) return
          this.reasoningPending = false
          const id = this.ensureReasoning()
          this.emit({ type: "reasoning-delta", id, delta: delta.thinking, providerMetadata: this.meta })
        } else if (delta.type === "input_json_delta" && typeof delta.partial_json === "string") {
          const pending = this.pendingByIndex.get(ev.index)
          if (!pending || !delta.partial_json) return
          pending.json += delta.partial_json
          this.emit({
            type: "tool-input-delta",
            id: pending.id,
            delta: delta.partial_json,
            providerMetadata: this.meta,
          })
        }
        return
      }
      case "content_block_stop": {
        const pending = typeof ev.index === "number" ? this.pendingByIndex.get(ev.index) : undefined
        if (pending) {
          this.emitToolCall(pending)
        } else {
          this.closeOpenBlocks()
        }
        return
      }
      case "message_stop":
        this.closeOpenBlocks()
        return
    }
  }

  private startToolInput(index: unknown, id: string, name: string): void {
    if (this.emittedCalls.has(id) || this.pendingById.has(id)) return
    if (this.options?.suppressTool?.(name)) {
      // Relayed tool: its input deltas, stop and result find no pending entry and are dropped.
      this.closeOpenBlocks()
      return
    }
    this.closeOpenBlocks()
    const pending: PendingToolInput = { id, name, json: "" }
    if (typeof index === "number") this.pendingByIndex.set(index, pending)
    this.pendingById.set(id, pending)
    this.emit({
      type: "tool-input-start",
      id,
      toolName: name,
      providerExecuted: true,
      dynamic: true,
      title: name,
      providerMetadata: this.meta,
    })
  }

  private discardPendingInputs(): void {
    for (const pending of this.pendingById.values()) {
      this.emit({ type: "tool-input-end", id: pending.id, providerMetadata: this.meta })
    }
    this.pendingById.clear()
    this.pendingByIndex.clear()
  }

  private emitToolCall(pending: PendingToolInput): void {
    this.pendingById.delete(pending.id)
    for (const [index, entry] of this.pendingByIndex) {
      if (entry === pending) this.pendingByIndex.delete(index)
    }
    if (this.emittedCalls.has(pending.id)) return
    let input: string
    if (pending.finalInput !== undefined) {
      input = stringifyInput(pending.finalInput)
    } else {
      try {
        input = pending.json ? JSON.stringify(JSON.parse(pending.json)) : "{}"
      } catch {
        // Interrupted mid-input: keep what Claude had produced so the card is not empty.
        input = JSON.stringify({ partialInput: pending.json })
      }
    }
    if (AGENT_TOOL_NAMES.has(pending.name)) {
      let parsed: any
      try {
        parsed = JSON.parse(input)
        this.registerAgent(pending.id, parsed)
      } catch {}
      this.trackAgentCall(pending.id, Boolean(parsed?.run_in_background))
    }
    this.emit({ type: "tool-input-end", id: pending.id, providerMetadata: this.meta })
    this.emittedCalls.set(pending.id, { name: pending.name, resolved: false })
    this.emit({
      type: "tool-call",
      toolCallId: pending.id,
      toolName: pending.name,
      input,
      providerExecuted: true,
      dynamic: true,
      providerMetadata: this.meta,
    })
  }

  private emitToolResult(toolUseId: string, content: unknown, isError: boolean): void {
    const call = this.emittedCalls.get(toolUseId)
    if (!call || call.resolved) return
    call.resolved = true
    this.closeOpenBlocks()
    const text = toolResultToText(content)
    this.emit({
      type: "tool-result",
      toolCallId: toolUseId,
      toolName: call.name,
      result: truncate(text, MAX_TOOL_RESULT_CHARS) || (isError ? "Error" : "(empty)"),
      isError,
      providerExecuted: true,
      dynamic: true,
      providerMetadata: this.meta,
    } as LanguageModelV3StreamPart)
  }

  private registerAgent(id: string, input: any): void {
    const label =
      (typeof input?.subagent_type === "string" && input.subagent_type) ||
      (typeof input?.description === "string" && input.description) ||
      "subagent"
    if (!this.agentLabels.has(id)) this.agentLabels.set(id, label)
  }

  private labelFor(parentId: string): string {
    return this.agentLabels.get(parentId) ?? "subagent"
  }

  /** Subagents and background tasks running now (for the GUI's live status, not the chat). */
  get activity(): SubagentActivity[] {
    return [...this.running.values()].flatMap((a) => [
      this.rawTaskId(a.id) ? { ...a, stoppable: true, ...(a.background ? {} : { backgroundable: true }) } : { ...a },
      ...[...(this.workflowAgents.get(a.id)?.entries() ?? [])].map(([index, agent]) => ({ ...agent, id: `${a.id}:${index}` })),
    ])
  }

  /**
   * The agents of a workflow, from its progress: `workflow_progress` describes them (queued ones
   * have no start yet), `workflow_agent_tool_calls` only updates their tool counts. Progress can
   * come before the workflow's own start: its agents are kept until it is listed.
   */
  private noteWorkflowAgents(key: string, msg: any): void {
    if (!this.running.has(key) && this.finished.has(key)) return
    const agents = this.workflowAgents.get(key) ?? new Map<number, SubagentActivity>()
    let changed = false
    for (const item of Array.isArray(msg.workflow_progress) ? msg.workflow_progress : []) {
      if (item?.type !== "workflow_agent" || typeof item.index !== "number") continue
      const live = (item.state === "start" || item.state === "progress") && typeof item.startedAt === "number"
      if (!live) {
        changed = agents.delete(item.index) || changed
        continue
      }
      const prev = agents.get(item.index)
      const tool = typeof item.lastToolName === "string" ? item.lastToolName : ""
      const detail = typeof item.lastToolSummary === "string" ? item.lastToolSummary : ""
      const action = tool ? truncate(oneLine(detail ? `${tool}: ${detail}` : tool), MAX_ACTIVITY_ACTION) : prev?.lastAction
      agents.set(item.index, {
        id: `${key}:${item.index}`,
        kind: "subagent",
        label: truncate(oneLine(typeof item.label === "string" ? item.label : "") || "subagent", MAX_ACTIVITY_ACTION),
        startedAt: prev?.startedAt ?? this.now(),
        tools: Math.max(prev?.tools ?? 0, typeof item.toolCalls === "number" ? item.toolCalls : 0),
        ...(action ? { lastAction: action } : {}),
        background: true,
      })
      changed = true
    }
    for (const item of Array.isArray(msg.workflow_agent_tool_calls) ? msg.workflow_agent_tool_calls : []) {
      const agent = agents.get(item?.index)
      if (!agent || typeof item.toolCalls !== "number" || item.toolCalls <= agent.tools) continue
      agent.tools = item.toolCalls
      changed = true
    }
    if (!changed) return
    this.workflowAgents.set(key, agents)
    if (!this.running.has(key)) {
      const early = [...this.workflowAgents.keys()].filter((id) => !this.running.has(id))
      if (early.length > 20) this.workflowAgents.delete(early[0])
      return
    }
    this.activityChanged()
  }

  /** A main-thread Agent call: tracked until its result (or, if backgrounded, its notification). */
  private trackAgentCall(id: string, background: boolean): void {
    this.agentCalls.set(id, background)
    if (this.running.has(id) || this.finished.has(id)) return
    this.running.set(id, {
      id,
      kind: "subagent",
      label: this.labelFor(id),
      startedAt: this.now(),
      tools: 0,
      ...(background ? { background: true } : {}),
    })
    this.activityChanged()
  }

  /**
   * The tracking key of a task event: its tool_use id, else its task id. An agent woken with
   * SendMessage reports that call's id from then on: it keeps the entry of its first call.
   */
  private taskKey(msg: any): string | null {
    if (typeof msg.tool_use_id === "string" && msg.tool_use_id) {
      if (typeof msg.task_id === "string" && msg.task_id) {
        const known = this.taskIds.get(msg.task_id)
        if (known) return known
        this.taskIds.set(msg.task_id, msg.tool_use_id)
        const early = this.workflowAgents.get(msg.task_id)
        if (early && this.workflowAgents.delete(msg.task_id)) this.workflowAgents.set(msg.tool_use_id, early)
      }
      return msg.tool_use_id
    }
    if (typeof msg.task_id === "string" && msg.task_id) return this.taskIds.get(msg.task_id) ?? msg.task_id
    return null
  }

  /**
   * The entry a subagent's message belongs to. Its messages always name the call that first
   * started it, which this process may not have seen (an agent of an earlier one, woken again).
   */
  private agentKey(msg: any): string | null {
    if (typeof msg.parent_tool_use_id !== "string") return null
    return (typeof msg.agent_id === "string" && this.taskIds.get(msg.agent_id)) || msg.parent_tool_use_id
  }

  private finishActivity(id: string): SubagentActivity | undefined {
    this.waiting.delete(id)
    const entry = this.running.get(id)
    if (!entry) return this.finished.get(id)
    this.running.delete(id)
    this.workflowAgents.delete(id)
    // Kept briefly: a task_notification can follow a foreground agent's result.
    this.finished.set(id, entry)
    if (this.finished.size > 50) this.finished.delete(this.finished.keys().next().value as string)
    this.activityChanged()
    return entry
  }

  private activityChanged(): void {
    if (this.done && this.running.size > 0) return
    try {
      this.options?.onActivity?.()
    } catch {}
  }

  private noteAction(parent: string, action: string, countsAsTool: boolean, notify = true): void {
    if (this.finished.has(parent)) return
    let entry = this.running.get(parent)
    if (!entry) {
      // Activity of an agent whose start we didn't see (e.g. a resumed process).
      const background = this.agentCalls.get(parent)
      entry = { id: parent, kind: "subagent", label: this.labelFor(parent), startedAt: this.now(), tools: 0, ...(background ? { background: true } : {}) }
      this.running.set(parent, entry)
      if (background === undefined) this.unverified.add(parent)
    }
    if (countsAsTool) entry.tools += 1
    entry.lastAction = truncate(oneLine(action), MAX_ACTIVITY_ACTION)
    if (notify) this.activityChanged()
  }

  private handleAssistant(msg: any): void {
    const content = Array.isArray(msg.message?.content) ? msg.message.content : []
    const parent = this.agentKey(msg)

    if (!parent) {
      // Main thread: text/thinking already streamed via partial events. Use complete
      // tool_use blocks to fill in final inputs, or emit calls whose partials were missed.
      for (const block of content) {
        if (!block || !TOOL_USE_BLOCK_TYPES.has(block.type) || typeof block.id !== "string") continue
        if (this.options?.suppressTool?.(String(block.name ?? ""))) continue
        const pending = this.pendingById.get(block.id)
        if (pending) {
          // The complete message arrives before content_block_stop, and the tool result can
          // follow before the stop too: emit the call now so that result is not dropped.
          pending.finalInput = block.input
          this.emitToolCall(pending)
        } else if (!this.emittedCalls.has(block.id)) {
          this.startToolInput(undefined, block.id, String(block.name ?? "tool"))
          const started = this.pendingById.get(block.id)
          if (started) {
            started.finalInput = block.input
            this.emitToolCall(started)
          }
        }
      }
      return
    }

    // Inside a subagent: live status only (the chat gets start and finish lines), one update
    // per message.
    this.agentsWithMessages.add(parent)
    let changed = false
    for (const block of content) {
      if (!block || typeof block !== "object") continue
      if (block.type === "tool_use" && typeof block.name === "string") {
        if (AGENT_TOOL_NAMES.has(block.name) && typeof block.id === "string") {
          this.registerAgent(block.id, block.input)
          this.agentCalls.set(block.id, block.input?.run_in_background === true)
        }
        const summary = summarizeToolInput(block.name, block.input)
        this.noteAction(parent, `${block.name}${summary ? `: ${summary}` : ""}`, true, false)
        changed = true
      } else if (block.type === "text" && typeof block.text === "string" && block.text.trim()) {
        this.noteAction(parent, block.text, false, false)
        changed = true
      }
    }
    if (changed) this.activityChanged()
  }

  private handleUser(msg: any): void {
    const content = Array.isArray(msg.message?.content) ? msg.message.content : []
    const parent = typeof msg.parent_tool_use_id === "string" ? msg.parent_tool_use_id : null
    if (parent) {
      // A nested foreground subagent ends with its result inside its parent subagent.
      for (const block of content) {
        if (block?.type !== "tool_result" || typeof block.tool_use_id !== "string") continue
        const entry = this.running.get(block.tool_use_id)
        if (entry && !entry.background) this.finishActivity(block.tool_use_id)
      }
      return
    }
    for (const block of content) {
      if (block?.type === "tool_result" && typeof block.tool_use_id === "string") {
        // A foreground Agent call ends with its result; a backgrounded one ends with its
        // task_notification (its result only says it was launched).
        if (this.running.has(block.tool_use_id) && !this.running.get(block.tool_use_id)!.background) {
          this.finishActivity(block.tool_use_id)
        }
        this.emitToolResult(block.tool_use_id, block.content, Boolean(block.is_error))
      }
    }
  }

  /**
   * A background command a subagent started is part of that subagent (its tool count and latest
   * action already show it): no chat lines, no entry of its own. Known by task id and tool use id,
   * since later events may carry either; nested agents are never hidden this way.
   */
  private isOwnedCommand(msg: any, key: string | null): boolean {
    const taskId = typeof msg.task_id === "string" ? msg.task_id : ""
    if ((taskId && this.ownedTasks.has(taskId)) || (key && this.ownedTasks.has(key))) {
      if (taskId) this.ownedTasks.add(taskId)
      if (key) this.ownedTasks.add(key)
      return true
    }
    // Named as an agent (or a workflow of them) by the event or by a call we saw: never hidden.
    const agent =
      msg.task_type === "local_agent" || msg.task_type === "local_workflow" || msg.task_type === "remote_agent" ||
      (typeof msg.subagent_type === "string" && msg.subagent_type.length > 0) || (key !== null && this.agentCalls.has(key))
    if (agent) return false
    // Explicitly the subagent's; or a child task that is positively a command.
    const command = typeof msg.task_type === "string" && msg.task_type.length > 0
    const flagged = msg.owned_by_subagent === true || (command && typeof msg.parent_task_id === "string" && msg.parent_task_id.length > 0)
    if (!flagged) return false
    if (taskId) this.ownedTasks.add(taskId)
    if (key) this.ownedTasks.add(key)
    return true
  }

  private handleSystem(msg: any): void {
    if (msg.subtype === "status") {
      if (msg.status === "compacting" && !this.compacting) this.queueProgress("Compacting context…")
      this.compacting = msg.status === "compacting"
      return
    }
    if (msg.subtype === "compact_boundary") {
      this.compacting = false
      const tokens = msg.compact_metadata?.post_tokens
      if (typeof tokens === "number" && Number.isFinite(tokens) && tokens > 0) {
        this.lastCall = { inputTokens: tokens, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0 }
      }
      this.queueProgress("Context compacted")
      return
    }
    if (msg.subtype === "background_tasks_changed") {
      this.reconcileTasks(msg.tasks)
      return
    }
    const toolUseId = this.taskKey(msg)
    if (typeof msg.task_id === "string" && msg.task_id && typeof msg.parent_task_id === "string" && msg.parent_task_id) {
      this.taskParents.set(msg.task_id, msg.parent_task_id)
    }
    if (this.isOwnedCommand(msg, toolUseId)) return
    const runId = typeof msg.run_id === "string" && msg.run_id ? msg.run_id : undefined
    switch (msg.subtype) {
      case "task_started": {
        // The late start of a run that ended, or that a newer one replaced.
        if (runId && this.closedRuns.has(runId) && !(toolUseId && this.waiting.has(toolUseId) && this.currentRun.get(toolUseId) === runId)) return
        const isAgent = isAgentTask(msg)
        // A background agent woken again after it finished (Claude Code starts a new run of it).
        const wasWaiting = Boolean(toolUseId && this.waiting.delete(toolUseId))
        const resumed = isAgent && (wasWaiting || Boolean(toolUseId && this.finished.has(toolUseId)))
        if (toolUseId) {
          this.finished.delete(toolUseId)
          this.unverified.delete(toolUseId)
          this.knownTasks.add(toolUseId)
          this.taskStatus.delete(toolUseId)
          if (runId) this.startRun(toolUseId, runId)
          this.registerAgent(toolUseId, { subagent_type: msg.subagent_type, description: msg.description })
          this.taskKinds.set(toolUseId, isAgent ? "Subagent" : "Background task")
        }
        const desc = typeof msg.description === "string" ? oneLine(msg.description) : ""
        // A workflow doesn't say so itself, but Claude Code only lists background tasks.
        const background = msg.is_backgrounded === undefined
          ? msg.task_type === "local_workflow" || Boolean(typeof msg.task_id === "string" && this.lastListed?.has(msg.task_id))
          : Boolean(msg.is_backgrounded)
        const mode = background ? " in background" : ""
        const label = isAgent ? (toolUseId ? this.labelFor(toolUseId) : String(msg.subagent_type ?? "subagent")) : desc || "Background task"
        if (toolUseId) {
          const prev = this.running.get(toolUseId)
          this.running.set(toolUseId, {
            id: toolUseId,
            kind: isAgent ? "subagent" : "task",
            label: isAgent ? label : msg.task_type === "local_workflow" ? "Workflow" : "Background task",
            ...(desc ? { description: truncate(desc, MAX_ACTIVITY_ACTION) } : {}),
            startedAt: prev?.startedAt ?? this.now(),
            tools: prev?.tools ?? 0,
            ...(prev?.lastAction && !wasWaiting ? { lastAction: prev.lastAction } : {}),
            ...(background || prev?.background ? { background: true } : {}),
          })
          this.activityChanged()
        }
        if (isAgent && !(runId && this.announcedRuns.has(runId))) {
          if (runId) this.announcedRuns.add(runId)
          const detail = desc && desc !== label ? `: ${truncate(desc, MAX_PROGRESS_SNIPPET)}` : ""
          this.queueProgress(`▸ Subagent ${label} ${resumed ? "resumed" : "started"}${mode}${detail}`)
        }
        // A background command's start is its own Bash call in the chat: only its end gets a line.
        return
      }
      case "task_updated": {
        const status = msg.patch?.status
        if (toolUseId && typeof status === "string" && (!runId || this.currentRun.get(toolUseId) === runId)) this.taskStatus.set(toolUseId, status)
        // Moved to the background (Ctrl+B, or our Background button).
        const entry = toolUseId ? this.running.get(toolUseId) : undefined
        if (entry && msg.patch?.is_backgrounded === true && !entry.background) {
          this.running.set(toolUseId!, { ...entry, background: true })
          this.activityChanged()
        }
        return
      }
      case "task_progress": {
        if (!toolUseId) return
        // Late progress of a run that ended, or that a newer one replaced.
        if (runId && this.closedRuns.has(runId)) return
        this.knownTasks.add(toolUseId)
        if (runId) this.advanceRun(toolUseId, runId, true)
        // An agent seen without its start gets its name here (now or for its later entry).
        if (typeof msg.subagent_type === "string" && msg.subagent_type) {
          this.registerAgent(toolUseId, { subagent_type: msg.subagent_type, description: msg.description })
          const named = this.running.get(toolUseId)
          if (named?.label === "subagent") {
            named.label = this.labelFor(toolUseId)
            this.activityChanged()
          }
        }
        this.noteWorkflowAgents(toolUseId, msg)
        // Not started yet: its tools aren't a subagent's of the chat's.
        if (!this.running.has(toolUseId) && (msg.task_type === "local_workflow" || Array.isArray(msg.workflow_progress) || Array.isArray(msg.workflow_agent_tool_calls))) return
        if (this.agentsWithMessages.has(toolUseId)) return
        const tool = typeof msg.last_tool_name === "string" ? msg.last_tool_name : ""
        const reported = typeof msg.usage?.tool_uses === "number" ? msg.usage.tool_uses : undefined
        const newTool = Boolean(tool) && this.lastProgressTool.get(toolUseId) !== tool
        if (newTool) {
          this.lastProgressTool.set(toolUseId, tool)
          this.noteAction(toolUseId, tool, reported === undefined, false)
        }
        const entry = this.running.get(toolUseId)
        let raised = false
        if (entry && reported !== undefined && reported > entry.tools) {
          entry.tools = reported
          raised = true
        }
        if (newTool || raised) this.activityChanged()
        return
      }
      case "task_notification": {
        // A late notice for a run already closed (by the task list) or replaced by a newer run.
        if (runId && (this.closedRuns.has(runId) || (toolUseId && this.currentRun.has(toolUseId) && this.currentRun.get(toolUseId) !== runId))) return
        if (runId) this.closedRuns.add(runId)
        const kind = (toolUseId && this.taskKinds.get(toolUseId)) || (isAgentTask(msg) ? "Subagent" : "Background task")
        const status = typeof msg.status === "string" ? msg.status : "finished"
        // A subagent that ended its turn to wait for its own background commands is reported
        // completed, with its interim text as the summary: Claude Code resumes it when they end.
        const taskId = typeof msg.task_id === "string" ? msg.task_id : ""
        if (kind === "Subagent" && status === "completed" && msg.summary_is_report !== true && toolUseId && taskId && this.ownCommandsRunning(taskId)) {
          this.waitingNotice = true
          const prev = this.running.get(toolUseId) ?? this.finished.get(toolUseId)
          this.finished.delete(toolUseId)
          const reported = typeof msg.usage?.tool_uses === "number" ? msg.usage.tool_uses : 0
          this.running.set(toolUseId, {
            ...(prev ?? { id: toolUseId, kind: "subagent" as const, label: this.labelFor(toolUseId), startedAt: this.now(), tools: 0 }),
            ...(reported > (prev?.tools ?? 0) ? { tools: reported } : {}),
            lastAction: WAITING_ACTION,
            background: true,
          })
          this.waiting.set(toolUseId, { taskId })
          const note = typeof msg.summary === "string" && msg.summary.trim() ? `: ${truncate(oneLine(msg.summary), MAX_PROGRESS_SNIPPET)}` : ""
          this.queueProgress(`… Subagent ${this.labelFor(toolUseId)} is waiting on its own background work${note}`)
          this.activityChanged()
          return
        }
        this.waitingNotice = false
        const entry = toolUseId ? this.finishActivity(toolUseId) : undefined
        const durationMs =
          typeof msg.usage?.duration_ms === "number" ? msg.usage.duration_ms : entry ? this.now() - entry.startedAt : undefined
        const tools = typeof msg.usage?.tool_uses === "number" ? msg.usage.tool_uses : entry?.tools
        // A background command has no start line: without a summary its description says which.
        const text = typeof msg.summary === "string" && msg.summary.trim() ? msg.summary : kind === "Background task" ? entry?.description : undefined
        this.finishLine(kind, toolUseId, status, durationMs, tools, text)
        return
      }
    }
  }

  /** A task's current run. One it replaces is over, and so are that run's workflow agents. */
  private startRun(key: string, runId: string): void {
    const current = this.currentRun.get(key)
    this.currentRun.set(key, runId)
    if (!current || current === runId) return
    this.closedRuns.add(current)
    if (this.workflowAgents.delete(key)) this.activityChanged()
  }

  /**
   * A run of a task seen through progress or the task list. The first one known becomes its
   * current run; a newer run of a finished agent means it was woken again (its own task_started
   * may come later, or never): it is back in Running now with one resume line.
   */
  private advanceRun(key: string, runId: string, isAgent: boolean): void {
    const current = this.currentRun.get(key)
    if (current === runId || this.closedRuns.has(runId)) return
    this.startRun(key, runId)
    if (!current) return
    this.taskStatus.delete(key)
    // A waiting subagent resumed: it never left Running now.
    const waited = this.running.get(key)
    if (this.waiting.delete(key) && waited) {
      waited.lastAction = undefined
      if (!this.announcedRuns.has(runId)) {
        this.announcedRuns.add(runId)
        this.queueProgress(`▸ Subagent ${this.labelFor(key)} resumed in background`)
      }
      this.activityChanged()
      return
    }
    const prev = this.finished.get(key)
    if (!isAgent || !prev || this.running.has(key) || this.announcedRuns.has(runId)) return
    this.finished.delete(key)
    this.running.set(key, { ...prev, startedAt: this.now(), tools: 0, lastAction: undefined, background: true })
    this.announcedRuns.add(runId)
    this.queueProgress(`▸ Subagent ${this.labelFor(key)} resumed in background`)
    this.activityChanged()
  }

  private finishLine(kind: string, id: string | null, status: string, durationMs: number | undefined, tools: number | undefined, text: string | undefined): void {
    const label = kind === "Subagent" ? ` ${id ? this.labelFor(id) : "subagent"}` : ""
    const stats = [
      durationMs !== undefined && durationMs >= 1000 ? `in ${formatDuration(durationMs)}` : "",
      tools ? `· ${tools} ${tools === 1 ? "tool" : "tools"}` : "",
    ]
      .filter(Boolean)
      .join(" ")
    const summary = text ? `: ${truncate(oneLine(text), MAX_PROGRESS_SNIPPET)}` : ""
    const mark = status === "completed" ? "✓" : status === "ended" ? "•" : "✗"
    this.queueProgress(`${mark} ${kind}${label} ${status}${stats ? ` ${stats}` : ""}${summary}`)
  }

  /**
   * Claude Code's own list of background tasks running now: a background entry it no longer lists
   * has ended (whether or not its notification reached us). Entries it hasn't reported as tasks
   * yet get a moment (the list can arrive just before their task_started), then are checked again.
   */
  private reconcileTasks(tasks: unknown): void {
    if (!Array.isArray(tasks)) return
    const listed = new Set<string>()
    for (const task of tasks) {
      const id = typeof task?.task_id === "string" ? task.task_id : ""
      if (!id) continue
      // A subagent's own command, as the list describes it.
      if (typeof task.parent_task_id === "string" && task.parent_task_id) this.taskParents.set(id, task.parent_task_id)
      if (typeof task.parent_task_id === "string" && task.parent_task_id && typeof task.task_type === "string" && task.task_type !== "local_workflow" && !isAgentTask(task)) {
        this.ownedTasks.add(id)
      }
      listed.add(id)
      const key = this.taskIds.get(id) ?? id
      if (typeof task.run_id === "string" && task.run_id && !this.ownedTasks.has(id)) this.advanceRun(key, task.run_id, isAgentTask(task))
    }
    this.lastListed = listed
    this.pruneUnlisted()
  }

  private pruneUnlisted(): void {
    if (!this.lastListed || this.done) return
    // Resolved now: a task id may have been mapped to its tool use id since the list came.
    const listed = new Set([...this.lastListed].map((id) => this.taskIds.get(id) ?? id))
    const now = this.now()
    let wait = 0
    let changed = false
    for (const entry of [...this.running.values()]) {
      if (listed.has(entry.id)) continue
      const waiting = this.waiting.get(entry.id)
      if (waiting) {
        // Waiting while its own commands run; once they are gone, Claude Code resumes it (its
        // new run is listed a moment later), or it has ended.
        if (this.ownCommandsRunning(waiting.taskId)) {
          waiting.orphanedAt = undefined
          continue
        }
        waiting.orphanedAt ??= now
        const left = UNLISTED_GRACE_MS - (now - waiting.orphanedAt)
        if (left > 0) {
          wait = wait ? Math.min(wait, left) : left
          continue
        }
        this.waiting.delete(entry.id)
      }
      if (!entry.background && entry.kind !== "task" && !this.unverified.has(entry.id)) continue
      if (!this.knownTasks.has(entry.id)) {
        const left = UNLISTED_GRACE_MS - (now - entry.startedAt)
        if (left > 0) {
          wait = wait ? Math.min(wait, left) : left
          continue
        }
      }
      // It ended without a notice reaching us: its end line, with Claude Code's last status.
      this.running.delete(entry.id)
      this.workflowAgents.delete(entry.id)
      this.finished.set(entry.id, entry)
      this.unverified.delete(entry.id)
      const run = this.currentRun.get(entry.id)
      if (run) this.closedRuns.add(run)
      const kind = entry.kind === "task" ? "Background task" : "Subagent"
      this.finishLine(kind, entry.id, this.taskStatus.get(entry.id) ?? "ended", now - entry.startedAt, entry.tools, kind === "Background task" ? entry.description : undefined)
      changed = true
    }
    if (this.finished.size > 50) for (const id of [...this.finished.keys()].slice(0, this.finished.size - 50)) this.finished.delete(id)
    if (changed) this.activityChanged()
    if (wait && !this.graceTimer && !this.done) {
      this.graceTimer = setTimeout(() => {
        this.graceTimer = undefined
        if (!this.done) this.pruneUnlisted()
      }, wait)
      this.graceTimer.unref?.()
    }
  }

  private queueProgress(line: string): void {
    this.progressQueue.push(line)
    // Only flush immediately when no main-thread text/reasoning block is streaming;
    // otherwise wait for it to close so the reply is not split mid-sentence.
    if (!this.openTextId && !this.openReasoningId) this.flushProgress()
  }

  private flushProgress(): void {
    if (this.progressQueue.length === 0) return
    const lines = this.progressQueue
    this.progressQueue = []
    const id = `subagent-${++this.blockCounter}`
    this.emit({ type: "reasoning-start", id, providerMetadata: this.meta })
    this.emit({ type: "reasoning-delta", id, delta: `${lines.join("\n")}\n`, providerMetadata: this.meta })
    this.emit({ type: "reasoning-end", id, providerMetadata: this.meta })
  }
}

/** A subagent or background task running now, for the GUI's live status. */
export interface SubagentActivity {
  readonly id: string
  readonly kind: "subagent" | "task"
  label: string
  readonly description?: string
  readonly startedAt: number
  tools: number
  lastAction?: string
  readonly background?: boolean
  /** Claude Code can stop it by itself (the Stop button of Running now). */
  readonly stoppable?: boolean
  /** A foreground command or subagent Claude Code can move to the background (its Ctrl+B). */
  readonly backgroundable?: boolean
}

/** `45s`, `4m 12s`, `1h 3m`. */
export function formatDuration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ${s % 60}s`
  return `${Math.floor(m / 60)}h ${m % 60}m`
}
