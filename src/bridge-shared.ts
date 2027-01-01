// Helpers and types shared by the bridge (claude-bridge.ts) and the Claude process host (session-host.ts).
import type {
  LanguageModelV3CallOptions,
  LanguageModelV3Prompt,
  LanguageModelV3StreamPart,
  LanguageModelV3Usage,
  SharedV3ProviderMetadata,
} from "@ai-sdk/provider"
import type { ChildProcess } from "node:child_process"
import { lstatSync, writeFileSync } from "node:fs"
import { rename, rm, writeFile } from "node:fs/promises"
import { createHash, randomUUID } from "node:crypto"
import { basename, dirname, extname, join } from "node:path"
import type { ClaudeApprovalMode, ClaudeProfileInfo } from "./rpc.js"
import { formatDuration, type MainCallUsage, type SubagentActivity } from "./stream-translator.js"
import { createPrivateDir } from "./private-fs.js"
import type { McpCallToolResult } from "./mcp-relay.js"

/** Relayed tool results that reached OpenCode after Claude's turn had ended, as prompt text. */
export function formatLateRelayResults(
  prompt: LanguageModelV3Prompt,
  results: ReadonlyMap<string, { readonly text: string; readonly isError: boolean }>,
): string {
  const names = new Map<string, string>()
  for (const msg of prompt as any[]) {
    if (!Array.isArray(msg?.content)) continue
    for (const part of msg.content) {
      if ((part?.type === "tool-call" || part?.type === "tool-result") && results.has(part.toolCallId)) {
        names.set(part.toolCallId, String(part.toolName ?? "tool"))
      }
    }
  }
  return [...results]
    .map(([id, r]) => `[Result of the OpenCode tool \`${names.get(id) ?? "tool"}\` you called before your previous turn ended${r.isError ? " (error)" : ""}]:\n${r.text}`)
    .join("\n\n")
}

export interface ManagedSession {
  readonly sessionID: string
  profile: ClaudeProfileInfo
  mode: ClaudeApprovalMode
  modeExplicit: boolean
  /** When true, `--chrome` is passed to `claude -p` (Claude in Chrome). Survives resetSession. */
  chrome: boolean
  /** Code Mode: OpenCode's tools relayed to Claude over MCP. On by default; survives resetSession. */
  codeMode: boolean
  /** Bumped by every explicit Chrome switch: a browser request answered after one doesn't count. */
  chromeEpoch?: number
  /** Claude Code loaded its browser tools on its own (the profile's "Enabled by default"). */
  chromeByDefault?: boolean
  /**
   * A new chat that hasn't run a turn or had a setting picked yet: it shows (and follows) the
   * current chat defaults, and stores them only when it is first used.
   */
  defaultsPending?: boolean
  lastError: string | null
  activeProc?: ChildProcess
  starting?: AbortController
  /**
   * The parked process the user chose to keep when a settings change would have restarted it:
   * later requests go to it with the settings it has, until it ends.
   */
  keptProcess?: object
  attemptedCheckpoint?: string
  /**
   * Claude Code compacted by itself and OpenCode is asked to compact too: its next checkpoint needs no
   * `/compact`. "admitted" once OpenCode took the request: a new turn without a checkpoint then ends it.
   * An object per request, so that one's late answer doesn't change another's. `path`: an admitted one
   * is also kept in that file, for a restart before the checkpoint comes.
   */
  followingCompaction?: { state: "asked" | "admitted" | "failed"; readonly path?: string }
  /** That file was looked for (once: this process knows the state from then on). */
  followingRead?: boolean
  compactWrite?: Promise<void>
  /** Inbox IDs already sent to Claude, including the last turn if it completed before delivery. */
  steeredMessages?: Set<string>
  /** User messages (OpenCode IDs) given to Claude Code as a turn's input, newest last; bounded. */
  deliveredUsers?: Set<string>
  /** Messages OpenCode delivered into a turn that ended before Claude Code got them, by ID: the next turn has them. */
  unsentMessages?: Map<string, any>
  /**
   * Side questions (/btw) sent with "send now", by inbox ID: answered by the live process at
   * once; shown in the running reply, or else when OpenCode delivers the message.
   */
  sideAnswers?: Map<string, { readonly question: string; readonly answer: Promise<string>; shown: boolean }>
  /** Bumped by resetSession: a turn that started before a reset must not resume the old session. */
  generation: number
}

/** A Claude turn that can span several OpenCode steps (one per relayed OpenCode tool round). */
export interface RelayTurnHandle {
  readonly profileId: string
  /** The OpenCode agent the turn runs under (its permission rules apply to approvals). */
  readonly agent: string
  /** Relayed calls sent to OpenCode in the step that just ended, awaiting their results. */
  readonly dispatched: ReadonlySet<string>
  readonly capturedResults: Map<string, { text: string; isError: boolean }>
  isContinuation(options: LanguageModelV3CallOptions): boolean
  steer(id: string, text: string): boolean
  /** Ends the step soon for a message only OpenCode can hand over (it has files): Claude gets it in the next one. */
  requestDelivery(id: string): void
  cancelSteerBoundary(id: string, unwrittenOnly?: boolean): void
  /** Takes over messages that wait for its run to end, and the IDs of those the reply's earlier turns had. */
  inherit(messages: readonly any[], known: ReadonlySet<string>): void
  /** Asks the live process a side question (Claude Code's side_question): its run and work go on untouched. */
  sideQuestion(question: string): Promise<string>
  /** A relayed tool call from Claude Code (through the MCP relay). */
  call(toolName: string, args: unknown, signal: AbortSignal): Promise<McpCallToolResult>
  /** True between steps: the turn is waiting for OpenCode to run its relayed calls. */
  readonly detached: boolean
  /** The step was handed over for a steered message Claude took that OpenCode hasn't delivered yet. */
  readonly awaitingSteer: boolean
  /** The Claude process has finished (it may have, while OpenCode ran the tools). */
  readonly ended: boolean
  /**
   * The reply is done and the Claude process stays alive for background work (a dev server, a subagent):
   * the chat is idle, and the next request can talk to the same process.
   */
  readonly parked: boolean
  /** Claude Code lists background tasks still running (commands, subagents). */
  readonly backgroundRunning: boolean
  /** The spawn arguments (minus the session to resume) the parked process was started with. */
  readonly spawnKey: string
  /** The user stopped the request: interrupts Claude's run and keeps the process (and its background work) when background work is running. */
  interrupt(): boolean
  /** Stops one background task (an entry of Running now) without touching the rest. */
  stopTask(entryId: string): boolean
  /** Moves one foreground command or subagent to the background (Claude Code's Ctrl+B for it): Claude is free again. */
  backgroundTask(entryId: string): boolean
  /** Whether the process can switch to this permission mode while running (bypass needs a bypass start). */
  acceptsMode(mode: string): boolean
  /** Claude Code has reacted on its own while parked: there is output to show. */
  readonly wakePending: boolean
  /**
   * The next request of a parked chat: writes `userText` to the same process (none when the
   * request is only the wake-up for output Claude Code already produced) and streams on. With
   * `compact`, OpenCode compacted the chat: `/compact` goes first (when `first`), then `userText`.
   */
  resumeParked(
    userText: string | undefined,
    abortSignal: AbortSignal | undefined,
    options: LanguageModelV3CallOptions,
    settings?: { readonly model: string; readonly mode?: string },
    compact?: { readonly checkpoint: string; readonly path: string; readonly first: boolean },
    /** The OpenCode IDs of the user messages in `userText`: recorded as given once it is written. */
    givenIds?: readonly string[],
  ): ReadableStream<LanguageModelV3StreamPart>

  /**
   * The next step: hands OpenCode's results to the waiting MCP calls and streams on.
   * `steers` (messages the user sent while the tools ran) are written to the running Claude at once
   * (never inside tool results, whose instructions it treats as untrusted). What it can't take now
   * (a slash command, or the turn just ended) runs as a follow-up turn streamed into the same reply;
   * `options` are this request's, which that follow-up reuses with its combined prompt.
   * `toolsAllowed` is false when OpenCode's step limit is reached (toolChoice none): further
   * relayed calls then fail at once.
   */
  continueWith(
    results: ReadonlyMap<string, { readonly text: string; readonly isError: boolean }>,
    abortSignal: AbortSignal | undefined,
    steers: readonly any[],
    options: LanguageModelV3CallOptions,
    toolsAllowed: boolean,
  ): ReadableStream<LanguageModelV3StreamPart>
  /** Another request superseded this turn: cancel pending calls and stop it. */
  abandon(reason: string, disposition?: "interrupted" | "disposed"): void
  /**
   * A turn woken only to run background work's OpenCode tools, waiting on OpenCode: its calls
   * fail and the process parks again (keeping its background work). False when this isn't one.
   */
  releaseRelayWake(): boolean
  /** False once OpenCode's step limit is reached (toolChoice none). */
  readonly toolsAllowed: boolean
}

export const COMPACTION_FAILED_NOTICE = "Claude Code could not confirm compaction. Continuing with your message."

export const COMPACTION_TIMEOUT_NOTICE = "Claude Code compaction timed out. Your message is queued in Claude Code."

export const MAX_STEER_IDS = 64

export interface PendingRelayCall {
  readonly id: string
  readonly toolName: string
  readonly args: unknown
  readonly since: number
  readonly argsKey: string
  emitted: boolean
  resolved: boolean
  /** An MCP request is waiting for this call (false once Claude cancelled it). */
  waiting: boolean
  resolve: (result: McpCallToolResult) => void
  cleanup?: () => void
}

/** Canonical arguments (keys sorted at every level), so a retry matches its original. */
export const argsKeyOf = (args: unknown): string => {
  const canonical = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(canonical)
    if (v && typeof v === "object") {
      return Object.fromEntries(
        Object.keys(v as Record<string, unknown>)
          .sort()
          .map((k) => [k, canonical((v as Record<string, unknown>)[k])]),
      )
    }
    return v
  }
  try {
    return JSON.stringify(canonical(args ?? {}))
  } catch {
    return String(args)
  }
}

/** Whether OpenCode counts this part as visible output of its step (reasoning doesn't). */
export function isVisiblePart(part: LanguageModelV3StreamPart): boolean {
  return (part.type === "text-delta" && part.delta.trim().length > 0) ||
    part.type === "tool-input-start" || part.type === "tool-call"
}

/** Text that shows as nothing, though OpenCode counts it as visible output (see {@link stepEnd}). */
export const QUIET_TEXT = "\u200B"

/**
 * The end of a step the plugin closes itself (a hand-over, a park, an interrupt). OpenCode answers a
 * step that showed nothing with "Your previous response had no visible output" and asks the model
 * again (a duplicate reply); 2.7 does so for "tool-calls" without calls too, and fails the run at the
 * third in a row. So a step with nothing to show gets an invisible text first, marked as the
 * plugin's own (`localMeta`): never part of the conversation.
 */
export function stepEnd(
  shown: boolean,
  raw: string,
  rest: { usage: LanguageModelV3Usage; providerMetadata: SharedV3ProviderMetadata },
  localMeta: SharedV3ProviderMetadata,
): LanguageModelV3StreamPart[] {
  const finish: LanguageModelV3StreamPart = { type: "finish", finishReason: { unified: "stop", raw }, ...rest }
  if (shown) return [finish]
  const id = `text-quiet-${randomUUID()}`
  return [
    { type: "text-start", id, providerMetadata: localMeta },
    { type: "text-delta", id, delta: QUIET_TEXT, providerMetadata: localMeta },
    { type: "text-end", id, providerMetadata: localMeta },
    finish,
  ]
}

/** OpenCode's own message after a step that showed nothing (see {@link stepEnd}). Only its exact words: a user may quote them. */
const EMPTY_STEP_NUDGE = "Your previous response had no visible output. Continue and produce a visible response."

export function isEmptyStepNudge(message: any): boolean {
  return plainMessageText(message) === EMPTY_STEP_NUDGE && !(Array.isArray(message?.content) && message.content.some((part: any) => part?.type === "file"))
}

/** The wake-up text of 0.4.5, still in older chats' history. */
const LEGACY_WAKE_TEXTS: ReadonlySet<string> = new Set([
  "A background command Claude Code started has finished. Its follow-up is below.",
])

/** The synthetic message that wakes an idle chat (never Claude's input as such). */
export function isWakeText(text: string): boolean {
  return text === BACKGROUND_WAKE_TEXT || text === WAITING_WAKE_TEXT || text === RELAY_WAKE_TEXT || LEGACY_WAKE_TEXTS.has(text)
}

/**
 * True when the request looks like a Claude Code slash command or skill (`/name args`).
 * Paths such as `/usr/bin/foo` don't match because the name must be followed by
 * whitespace or the end of the text.
 */
export function isCliSlashCommand(text: string): boolean {
  return /^\/[A-Za-z][\w:.-]*(?:\s|$)/.test(text.trim())
}

export const relayError = (text: string): McpCallToolResult => ({ content: [{ type: "text", text }], isError: true })

export function taggedUserId(message: LanguageModelV3Prompt[number]): string | undefined {
  const id = message.role === "user" ? message.providerOptions?.claudeMultiuser?.messageId : undefined
  return typeof id === "string" ? id : undefined
}

/**
 * The IDs of the messages a follow-up was made of (see buildFollowUpPrompt), for its user message;
 * undefined for any other: a request OpenCode made itself.
 */
export function followUpIds(message: LanguageModelV3Prompt[number] | undefined): string[] | undefined {
  const ids = message?.role === "user" ? message.providerOptions?.claudeMultiuser?.messageIds : undefined
  return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : undefined
}

/**
 * OpenCode 2.6 passes only a user message's text and files on to the model (no metadata), so the
 * context hook carries each message's `claudeMultiuser` tag (its ID, and a checkpoint's undelivered
 * record) in a last text part of its own, and doStream takes it back out (restoreMessageTags) first.
 */
const MESSAGE_TAG_MARKER = /^\u2063claude-multiuser-tag:([A-Za-z0-9_-]+)\u2063$/

/** A user message from the context hook, with its tag carried in a marker text part. */
export function withMessageTagMarker<T extends { content?: unknown }>(message: T, tag: Record<string, unknown>): T {
  const marker = { type: "text", text: `\u2063claude-multiuser-tag:${Buffer.from(JSON.stringify(tag)).toString("base64url")}\u2063` }
  const content = typeof message.content === "string"
    ? [{ type: "text", text: message.content }, marker]
    : Array.isArray(message.content) ? [...message.content, marker] : undefined
  return content ? { ...message, content } : message
}

function markerTag(part: any): Record<string, unknown> | undefined {
  if (part?.type !== "text" || typeof part.text !== "string") return undefined
  const found = MESSAGE_TAG_MARKER.exec(part.text)
  if (!found) return undefined
  try {
    const tag = JSON.parse(Buffer.from(found[1], "base64url").toString("utf8"))
    return tag && typeof tag === "object" && !Array.isArray(tag) ? tag : {}
  } catch {
    return {}
  }
}

/** The prompt with each message's marker part (the last one: earlier ones are text the user pasted) removed and its tag put on the message (as before OpenCode 2.6). */
export function restoreMessageTags(prompt: LanguageModelV3Prompt): LanguageModelV3Prompt {
  if (!prompt.some((m) => m.role === "user" && m.content.some((part) => markerTag(part) !== undefined))) return prompt
  return prompt.map((m) => {
    if (m.role !== "user") return m
    const at = m.content.findLastIndex((part) => markerTag(part) !== undefined)
    if (at < 0) return m
    const tag = markerTag(m.content[at])
    const content = m.content.filter((_, i) => i !== at)
    const own = (m.providerOptions as any)?.claudeMultiuser
    return { ...m, content, providerOptions: { ...m.providerOptions, claudeMultiuser: { ...own, ...tag } } } as typeof m
  })
}

export function latestUserId(options: LanguageModelV3CallOptions): string | undefined {
  const message = options.prompt.findLast((part) => part.role === "user")
  return (message && taggedUserId(message)) ?? options.headers?.["x-opencode-user-message-id"]
}

export function readWithin<T>(read: () => Promise<T>, ms: number, signal?: AbortSignal): Promise<T | undefined> {
  if (signal?.aborted) return Promise.resolve(undefined)
  return new Promise((resolve) => {
    const finish = (value?: T) => {
      clearTimeout(timer)
      signal?.removeEventListener("abort", onAbort)
      resolve(value)
    }
    const onAbort = () => finish()
    const timer = setTimeout(onAbort, ms)
    signal?.addEventListener("abort", onAbort, { once: true })
    void Promise.resolve().then(read).then(finish, onAbort)
  })
}

/** Permission modes Claude Code can switch between while running (the others change what it is started with). */
export const LIVE_PERMISSION_MODES = new Set(["bypassPermissions", "plan"])

/** A control request line for Claude Code (interrupt, stop a task, switch model or mode). */
export function controlLine(request: Record<string, unknown>, id = `oc-${randomUUID()}`): string {
  return `${JSON.stringify({ type: "control_request", request_id: id, request })}\n`
}

/** The message that wakes an idle chat when background work finishes and Claude Code reacts. */
export const BACKGROUND_WAKE_TEXT = "Background work Claude Code started has finished. Its follow-up is below."

/** The message that wakes an idle chat when Claude Code reacts to a subagent pausing for its own commands. */
export const WAITING_WAKE_TEXT = "A subagent Claude Code started is waiting on its own background work. Claude Code's note on it is below."

/** The message that wakes an idle chat when Claude Code's background work calls an OpenCode tool. */
export const RELAY_WAKE_TEXT = "Claude Code's background work is using an OpenCode tool. It runs below."

/** Shown in a reply the kept process answered instead of a new one. */
export const KEPT_PROCESS_NOTICE =
  "Answered by the Claude Code that is running your background work, with its current settings. " +
  "Your new effort, approval mode or tools apply once that work has finished (or after Reset session)."

/**
 * Turn usage for OpenCode. Input is the last main-thread API call's input (the real context
 * size); `result.usage` from Claude Code sums every call of the turn, which inflates the
 * context several-fold on tool-heavy turns and makes OpenCode compact far too early.
 *
 * OpenCode takes input + output as the context size. The output reported is the whole step's, and
 * all but the last call's is in that call's input already: it is taken off the cached input (and what
 * an earlier step reported of the last call's is added to it), so the sum stays the real size. `maxContext` bounds that sum (see SessionHost.sizeCap).
 */
export function buildTurnUsage(
  lastCall: MainCallUsage | null,
  totalOutputTokens: number,
  resultUsage: any,
  /** The output count is exact (a later step of a relayed turn): no fallback for 0. */
  exactOutput = false,
  maxContext = Infinity,
): LanguageModelV3Usage {
  if (lastCall) {
    const full = lastCall.inputTokens + lastCall.cacheReadTokens + lastCall.cacheWriteTokens
    const output = exactOutput ? totalOutputTokens : totalOutputTokens || lastCall.outputTokens
    const total = full && Math.max(1, Math.min(full + lastCall.outputTokens, maxContext) - output)
    const added = Math.max(0, total - full)
    let over = full + added - total
    const less = (tokens: number) => {
      const taken = Math.min(tokens, over)
      over -= taken
      return tokens - taken
    }
    const cacheRead = less(lastCall.cacheReadTokens + added)
    const cacheWrite = less(lastCall.cacheWriteTokens)
    return {
      inputTokens: {
        total: total || undefined,
        noCache: less(lastCall.inputTokens),
        cacheRead,
        cacheWrite,
      },
      outputTokens: { total: output, text: output, reasoning: undefined },
    }
  }
  const u = resultUsage ?? {}
  if (!resultUsage) return emptyUsage()
  const inputTotal = (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0)
  return {
    inputTokens: {
      total: inputTotal || undefined,
      noCache: u.input_tokens,
      cacheRead: u.cache_read_input_tokens,
      cacheWrite: u.cache_creation_input_tokens,
    },
    outputTokens: { total: u.output_tokens, text: u.output_tokens, reasoning: undefined },
  }
}

/**
 * The usage of a follow-up that finishes a reply, with the reply's output not reported before it.
 * The follow-up's context holds that output already, so it comes off the input: the sum stays the size.
 */
export function withCarriedOutput(usage: LanguageModelV3Usage, carried: number): LanguageModelV3Usage {
  const output = (usage.outputTokens.total ?? 0) + carried
  const input = usage.inputTokens
  let over = input.total ? Math.min(carried, input.total - 1) : 0
  const total = input.total && input.total - over
  const less = (tokens: number | undefined) => {
    const taken = Math.min(tokens ?? 0, over)
    over -= taken
    return tokens === undefined ? undefined : tokens - taken
  }
  const cacheRead = less(input.cacheRead)
  const cacheWrite = less(input.cacheWrite)
  return {
    ...usage,
    inputTokens: { total, cacheRead, cacheWrite, noCache: less(input.noCache) },
    outputTokens: { ...usage.outputTokens, total: output, text: output },
  }
}

export const CHECKPOINT_PREFIX = "<conversation-checkpoint>"

export const CHECKPOINT_SUFFIX = "</conversation-checkpoint>"

export const CHECKPOINT_PREAMBLE = "The following is a summary and serialized record of earlier conversation."

/** The plugin's per-request checkpoint annotation, always its own text part with exactly this shape. */
export const ANNOTATION_PART_RE = /^\n<!-- claude-(foreign|own)-checkpoint:([A-Za-z0-9_.-]+) -->$/

export function annotationId(part: any): string | undefined {
  if (part?.type !== "text" || typeof part.text !== "string") return undefined
  return ANNOTATION_PART_RE.exec(part.text)?.[2]
}

/**
 * Plain text of a message in OpenCode's or the AI SDK's shape, without the plugin's
 * annotation part or (in assistant messages) its local notices.
 */
export function plainMessageText(msg: any): string {
  if (typeof msg?.content === "string") return msg.content.trim()
  if (!Array.isArray(msg?.content)) return ""
  const assistant = msg.role === "assistant"
  return msg.content
    .filter(
      (p: any) =>
        p?.type === "text" &&
        typeof p.text === "string" &&
        p.text.trim() &&
        annotationId(p) === undefined &&
        !(assistant && isLocalNoticePart(p)),
    )
    .map((p: any) => p.text.trim())
    .join("\n")
    .trim()
}

/** OpenCode's replayed checkpoint wrapper (user message), not just text that mentions the tag. */
export function isCheckpointText(text: string): boolean {
  const body = text.trim()
  return (
    body.startsWith(CHECKPOINT_PREFIX) &&
    body.endsWith(CHECKPOINT_SUFFIX) &&
    body.includes(CHECKPOINT_PREAMBLE) &&
    body.includes("<summary>") &&
    body.includes("</summary>")
  )
}

export function isCheckpointMessage(msg: any): boolean {
  return msg?.role === "user" && isCheckpointText(plainMessageText(msg))
}

export const PLUGIN_RELOAD_NOTICE =
  "Interrupted: the Claude multiuser plugin was reloaded (for example after a file change or an update). Your Claude session is kept; send a message to continue."

/**
 * The notice a reply gets when Claude Code has been silent for long: what is running and how
 * to get Claude back without killing it.
 */
export function silenceNotice(activity: readonly SubagentActivity[], silentMs: number, now = Date.now()): string {
  const running = activity
    .filter((item) => !item.background)
    .slice(0, 3)
    .map((item) => `${oneLine(item.description || item.label, 80)} (running ${formatDuration(now - item.startedAt)})`)
  const what = running.length > 0 ? ` Still running: ${running.join(", ")}.` : ""
  return (
    `No output from Claude Code for ${formatDuration(silentMs)}.${what} It is not stopped. ` +
    "To free Claude and keep the work, use Background in Running now; to ask what is happening, " +
    "send /btw with your question; to end this answer, press Stop."
  )
}

export const SILENCE_NOTICE_RE =
  /^(?:No output from Claude Code for [^\n]{1,20}\.[\s\S]{0,600}press Stop\.|Claude Code produced no output for [^\n]{1,20}, so this answer was stopped\.)$/

/** Notices the bridge appends to a reply; recognised by text when a model switch stripped their metadata. */
export const LIMIT_NOTICE_RE =
  /^[^\n]{1,200}: (?:5-hour limit|weekly limit|usage limit) reached(?:, resets [^\n]{1,80})?\. Switch to another Claude profile to continue\.$/

export function hasLocalStatusMeta(holder: any, profileId?: string): boolean {
  if (!holder || typeof holder !== "object") return false
  for (const key of ["providerMetadata", "providerOptions"]) {
    const byProvider = holder[key]
    if (!byProvider || typeof byProvider !== "object") continue
    const metas = profileId ? [byProvider[profileId]] : Object.values(byProvider)
    for (const meta of metas) {
      if (meta && typeof meta === "object" && (meta as any).localStatus === true) return true
    }
  }
  return false
}

/**
 * A part of an assistant message the plugin produced itself (status text), never
 * conversation. Text is matched exactly too, for when a model switch stripped the metadata;
 * user text is never matched.
 */
export function isLocalNoticePart(part: any, profileId?: string): boolean {
  if (hasLocalStatusMeta(part, profileId)) return true
  if (part?.type !== "text" || typeof part.text !== "string") return false
  const text = part.text.trim()
  return text === PLUGIN_RELOAD_NOTICE || text === COMPACTION_FAILED_NOTICE ||
    text === COMPACTION_TIMEOUT_NOTICE || LIMIT_NOTICE_RE.test(text) || SILENCE_NOTICE_RE.test(text) ||
    text === KEPT_PROCESS_NOTICE
}

/** Text put inside a checkpoint's summary: OpenCode's recent context starts at the first such pair of tags, not at one the text talks about. */
export function withoutRecentStart(text: string): string {
  return text.replace(/(<\/summary>\s*)<recent-context>/g, "$1[recent-context]")
}

/** Text without halves of a character (an emoji cut in two), which make a request invalid. */
export function wellFormed(text: string): string {
  return text.replace(/\p{Cs}/gu, "")
}

const CLAUDE_SUMMARY_START =
  "<summary>\n# Claude Code's own summary\nWritten when it last compacted this conversation. The digest and messages after it may be newer.\n\n"
const CLAUDE_SUMMARY_END = "\n\n# Digest\n"

/** A checkpoint's text with Claude Code's own summary in front of its digest. */
export function withClaudeSummary(text: string, summary: string): string {
  // A heading of its own like the one that ends it here would end it early.
  const own = summary.replace(/^# Digest$/gm, "## Digest")
  return text.replace(/<summary>\n?/, () => `${CLAUDE_SUMMARY_START}${own}${CLAUDE_SUMMARY_END}`)
}

/**
 * The part of a checkpoint up to the end of its summary, cut to `room` characters (plus the marker).
 * With Claude Code's own summary in it, each of the two gets at least half: that one keeps its start
 * (the request), the digest its end (the newest part).
 */
export function clipSummary(text: string, room: number, marker: string): string {
  const at = text.includes(CLAUDE_SUMMARY_START) ? text.indexOf(CLAUDE_SUMMARY_END) : -1
  const body = room - CLAUDE_SUMMARY_END.length
  if (text.length <= room || at < 0 || body <= 0) return `${text.slice(0, room)}${marker}`
  const digest = text.slice(at + CLAUDE_SUMMARY_END.length)
  const forDigest = Math.min(digest.length, Math.max(body - at, Math.floor(body / 2)))
  return `${text.slice(0, body - forDigest)}${marker}${CLAUDE_SUMMARY_END}${digest.slice(digest.length - forDigest)}`
}

/** Whether two messages are the same checkpoint. Its ID tells: two in a row can have the same text (a turn of only tool calls). */
export function sameCheckpoint(a: LanguageModelV3Prompt[number], b: LanguageModelV3Prompt[number]): boolean {
  const [x, y] = [taggedUserId(a), taggedUserId(b)]
  return x && y ? x === y : checkpointIdentity(a) === checkpointIdentity(b)
}

/** A checkpoint's text, without the summary of Claude Code's that may be added to it. */
export function checkpointIdentity(message: unknown): string {
  const text = plainMessageText(message)
  const start = text.indexOf(CLAUDE_SUMMARY_START)
  const end = text.indexOf(CLAUDE_SUMMARY_END, start)
  return start < 0 || end < 0 ? text.replace(/<summary>\n?/, "<summary>") : `${text.slice(0, start)}<summary>${text.slice(end + CLAUDE_SUMMARY_END.length)}`
}

export async function saveCompactedCheckpoint(path: string, checkpoint: string): Promise<void> {
  const temp = `${path}.${randomUUID()}.tmp`
  try {
    await writeFile(temp, checkpoint, { mode: 0o600, flag: "wx" })
    await rename(temp, path)
  } catch {
    await rm(temp, { force: true }).catch(() => {})
  }
}

export function oneLine(text: string, max: number): string {
  const flat = text.replace(/\s+/g, " ").trim()
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat
}

export function emptyUsage(): LanguageModelV3Usage {
  return {
    inputTokens: {
      total: undefined,
      noCache: undefined,
      cacheRead: undefined,
      cacheWrite: undefined,
    },
    outputTokens: {
      total: undefined,
      text: undefined,
      reasoning: undefined,
    },
  }
}

export function extractCurrentUserPromptText(content: unknown, saveAttachment?: SaveAttachment): string {
  if (typeof content === "string") return content.trim()
  if (!Array.isArray(content)) return ""
  const chunks: string[] = []
  for (const part of content) {
    if (!part || typeof part !== "object") continue
    if (part.type === "text" && typeof part.text === "string") {
      if (part.text.length > 0 && annotationId(part) === undefined) chunks.push(part.text)
    } else if (part.type === "file") {
      const label = part.filename ? String(part.filename) : "file"
      const mediaType = typeof part.mediaType === "string" ? part.mediaType : "application/octet-stream"
      let location: string | null = null
      try {
        location = saveAttachment?.({ data: part.data, mediaType, filename: part.filename }) ?? null
      } catch {
        location = null
      }
      chunks.push(
        location
          ? `[Attached file: ${label} (${mediaType}) at ${location}. Open it with the Read tool.]`
          : `[Attached file: ${label} (${mediaType}); its content could not be passed to Claude Code]`,
      )
    }
  }
  return chunks.join("\n").trim()
}

export const EXTENSION_BY_MEDIA_TYPE: Readonly<Record<string, string>> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/gif": ".gif",
  "image/webp": ".webp",
  "image/svg+xml": ".svg",
  "application/pdf": ".pdf",
  "application/json": ".json",
  "text/plain": ".txt",
  "text/markdown": ".md",
  "text/csv": ".csv",
}

/** Decodes an AI SDK file part payload; returns a URL string for remote http(s) files. */
export function attachmentBytes(data: unknown): Uint8Array | string | null {
  if (data instanceof Uint8Array) return data
  if (data instanceof ArrayBuffer) return new Uint8Array(data)
  if (data instanceof URL) {
    if (data.protocol === "data:") return attachmentBytes(data.href)
    return data.protocol === "http:" || data.protocol === "https:" ? data.href : null
  }
  if (typeof data !== "string" || !data) return null
  if (/^https?:\/\//i.test(data)) return data
  const dataUrl = /^data:([^,]*?),(.*)$/s.exec(data)
  if (dataUrl) {
    const isBase64 = /;base64$/i.test(dataUrl[1])
    return isBase64
      ? new Uint8Array(Buffer.from(dataUrl[2], "base64"))
      : new Uint8Array(Buffer.from(decodeURIComponent(dataUrl[2]), "utf8"))
  }
  return new Uint8Array(Buffer.from(data, "base64"))
}

/** Creates a chat's private attachments folder (and its parent), refusing symlinked folders. */
export function ensureAttachmentDir(dir: string): void {
  createPrivateDir(dirname(dir))
  if (lstatSync(dirname(dir)).isSymbolicLink()) throw new Error("Refusing to save attachments through a symlinked folder")
  createPrivateDir(dir)
  if (lstatSync(dir).isSymbolicLink()) throw new Error("Refusing to save attachments through a symlinked folder")
}

/** Writes attachments under `dir` (content-addressed, so re-sent files are not duplicated). */
export function createAttachmentSaver(dir: string, onSaved?: () => void): SaveAttachment {
  return ({ data, mediaType, filename }) => {
    const payload = attachmentBytes(data)
    if (payload === null) return null
    if (typeof payload === "string") return payload
    const hash = createHash("sha256").update(payload).digest("hex").slice(0, 12)
    const ext = EXTENSION_BY_MEDIA_TYPE[mediaType.toLowerCase()] ?? ""
    const rawName = (filename && basename(String(filename))) || `attachment${ext}`
    const safeName = rawName.replace(/[^\w.-]+/g, "_").slice(-80) || `attachment${ext}`
    const name = extname(safeName) || !ext ? safeName : `${safeName}${ext}`
    const filePath = join(dir, `${hash}-${name}`)
    ensureAttachmentDir(dir)
    try {
      // "wx": never follow or overwrite whatever is already there (same name = same content).
      writeFileSync(filePath, payload, { flag: "wx", mode: 0o600 })
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err
    }
    onSaved?.()
    return filePath
  }
}

/** Blank line between paragraphs of plugin text. */
export const PARA = String.fromCharCode(10, 10)

/** How long a side question (/btw) may take before the chat stops waiting for it. */
export const SIDE_QUESTION_MS = 180_000

/**
 * The question of a `/btw <question>` message (empty for a bare `/btw`), else null. Like Claude
 * Code's own /btw, it is answered beside the conversation and never becomes part of it.
 */
export function parseSideQuestion(text: string): string | null {
  const match = /^\/btw(?:\s+([\s\S]*))?$/i.exec(text.trim())
  return match ? (match[1] ?? "").trim() : null
}

/** A side question's answer as shown in the chat (with the question when it can't sit right below it). */
export function sideAnswerText(question: string, answer: string, quote: boolean): string {
  return quote ? `/btw ${oneLine(question, 200)}\n\n${answer}` : answer
}

export function userInputLine(text: string): string {
  return `${JSON.stringify({ type: "user", message: { role: "user", content: text } })}\n`
}

/** Saves an attachment and returns a file path or URL Claude can open, or null to skip it. */
export type SaveAttachment = (part: {
  readonly data: unknown
  readonly mediaType: string
  readonly filename?: string
}) => string | null

/**
 * The provider's name in OpenCode's model picker: the profile's name with the family in front
 * ("Claude · work"), so profiles of different plugins with the same name stay apart. A name that
 * already says the family ("claude1", "Work Claude") is shown as it is.
 */
export function providerDisplayName(family: string, profileName: string): string {
  const name = profileName.trim()
  if (!name) return family
  return new RegExp(`\\b${family}`, "i").test(name) ? name : `${family} · ${name}`
}
