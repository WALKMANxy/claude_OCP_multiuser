import type {
  LanguageModelV3,
  LanguageModelV3CallOptions,
  LanguageModelV3Content,
  LanguageModelV3FinishReason,
  LanguageModelV3Prompt,
  LanguageModelV3StreamPart,
  LanguageModelV3Usage,
  SharedV3ProviderMetadata,
} from "@ai-sdk/provider"
import * as childProcess from "node:child_process"
import type { ChildProcess } from "node:child_process"
import { existsSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs"
import { readFile, rm } from "node:fs/promises"
import { createHash, randomUUID } from "node:crypto"
import { homedir } from "node:os"
import { join, resolve } from "node:path"
import { createInterface } from "node:readline"
import {
  deleteEnvCaseInsensitive,
  scrubForeignAuthEnv,
  resolveClaudeBinary,
  spawnResolvedClaude,
  type ResolveClaudeBinaryOptions,
  type ResolvedClaudeBinary,
} from "./claude-binary.js"
import {
  resolveEffectiveProfiles,
  type ClaudeProfileMetadata,
} from "./registry.js"
import type {
  ClaudeApprovalMode,
  ClaudeProfileAuthInfo,
  ClaudeProfileInfo,
  ClaudeSessionState,
} from "./rpc.js"
import { formatDuration, type SubagentActivity } from "./stream-translator.js"
import { openStreamDebugLog, redactSecrets } from "./debug-stream.js"
import { createPrivateDir, isBlankFileText, writePrivateFileAtomic } from "./private-fs.js"
import { McpRelayServer, type McpCallToolResult, type McpToolDescriptor } from "./mcp-relay.js"
import {
  APPROVE_DESCRIPTOR,
  APPROVE_TOOL,
  BROWSER_DESCRIPTOR,
  BROWSER_TOOL,
  APPROVE_TOOL_FULL_NAME,
  permissionAnswer,
  permissionRequestsFor,
  buildRelayToolSnapshot,
  steerMessagesAfterResults,
  extractToolResultsFromPrompt,
  relayKey,
  relayKeySessionID,
  removeAllRelayMcpConfigs,
  removeRelayMcpConfig,
  writeRelayMcpConfig,
  writeClaudeSettings,
  writeInboundRefusedSettings,
  RELAY_TOOL_PREFIX,
  type RelayToolInfo,
  type RelayToolSnapshot,
} from "./code-mode.js"
import { SEND_MESSAGE_TOOL, readTranscript, sendMessageVerdict } from "./send-message-guard.js"
import { SESSION_SPAWN_TOOL, sessionLinkNote } from "./session-link.js"
import { formatResetTime, parseRateLimitInfo, type ClaudeRateLimitSnapshot } from "./usage.js"
import {
  type ManagedSession,
  type RelayTurnHandle,
  followUpIds,
  taggedUserId,
  clipSummary,
  wellFormed,
  withoutRecentStart,
  restoreMessageTags,
  stepEnd,
  isWakeText,
  isCliSlashCommand,
  latestUserId,
  readWithin,
  LIVE_PERMISSION_MODES,
  BACKGROUND_WAKE_TEXT,
  RELAY_WAKE_TEXT,
  WAITING_WAKE_TEXT,
  KEPT_PROCESS_NOTICE,
  ANNOTATION_PART_RE,
  annotationId,
  plainMessageText,
  isCheckpointText,
  isCheckpointMessage,
  hasLocalStatusMeta,
  isLocalNoticePart,
  oneLine,
  emptyUsage,
  extractCurrentUserPromptText,
  createAttachmentSaver,
  ensureAttachmentDir,
  PARA,
  SIDE_QUESTION_MS,
  parseSideQuestion,
  sideAnswerText,
  userInputLine,
  saveCompactedCheckpoint,
  withClaudeSummary,
  type SaveAttachment,
} from "./bridge-shared.js"
import { ClaudeSessionHost } from "./session-host.js"

export {
  isCliSlashCommand,
  formatLateRelayResults,
  BACKGROUND_WAKE_TEXT,
  RELAY_WAKE_TEXT,
  WAITING_WAKE_TEXT,
  KEPT_PROCESS_NOTICE,
  buildTurnUsage,
  PLUGIN_RELOAD_NOTICE,
  silenceNotice,
  attachmentBytes,
  createAttachmentSaver,
  SIDE_QUESTION_MS,
  parseSideQuestion,
} from "./bridge-shared.js"
export type { SaveAttachment } from "./bridge-shared.js"

export const DEFAULT_AUTO_COMPACT_WINDOW = 400_000
export const DEFAULT_HANDOFF_MAX_CHARS = 16_000

export const ORCHESTRATOR_PREFIX = [
  "Do the work directly by default.",
  "Use subagents only for large work that splits into independent parts you can run in parallel",
  "(for example broad research across many areas, or edits in several unrelated places).",
  "Each subagent starts with a fresh context and costs extra usage, so don't use them for small or sequential tasks.",
  "When you do use them, synthesize their results concisely for the user.",
  "Run tests, builds, installs and servers that may take long or hang in the background and check their output,",
  "so the user can keep talking to you while they run.",
].join("\n")

/** Orchestrator note for Code Mode: which OpenCode tools to use for what. */
export function codeModeNote(relayedTools: readonly string[]): string {
  const has = (name: string) => relayedTools.includes(name)
  const lines = ["OpenCode's own tools are available as `mcp__oc__<tool>`."]
  if (has("subagent")) {
    lines.push("For subagents, prefer `mcp__oc__subagent`: it runs a real OpenCode subagent, on any model.")
  }
  if (has("question")) lines.push("To ask the user something, use `mcp__oc__question`.")
  if (has("execute")) {
    lines.push(
      "To do something later or on a schedule (a reminder, a wake-up to check on work, a recurring job), use OpenCode's " +
      "automation tools: in `mcp__oc__execute`, search({ query: \"automation\" }). OpenCode runs them and wakes this chat " +
      "even when Claude Code isn't running. Claude Code's own CronCreate and ScheduleWakeup are unavailable here.",
    )
  }
  return lines.join("\n")
}

/** Claude Code's own timer tools: they only fire inside a running Claude Code (see the spawn arguments). */
export const CLAUDE_TIMER_TOOLS = ["CronCreate", "CronDelete", "CronList", "ScheduleWakeup"] as const

/** Claude Code's list of other Claude Code sessions on the machine: off in OpenCode chats. */
export const CLAUDE_LIST_AGENTS_TOOL = "ListAgents"

/** What Claude Code's own SendMessage is for in an OpenCode chat (see send-message-guard.ts). */
export const CLAUDE_SESSION_LINK_NOTE =
  "Claude Code's SendMessage only continues your own Claude Code subagents; it doesn't reach OpenCode sessions."

export const TEXT_ONLY_HANDOFF_HEADER =
  "Historical conversation context (plain text only; not a new request; native tool/reasoning state is not replayed):"

const HANDOFF_TRUNCATION_MARKER = "\n... [truncated]"
const SESSION_STORE_FILENAME = "opencode-sessions.json"

export interface ClaudeProfileOption {
  readonly id?: string
  readonly name?: string
  readonly configDir: string
  readonly autoCompactWindow?: number
}

export interface DiscoverClaudeProfilesOptions {
  readonly homeDir?: string
  readonly profiles?: readonly ClaudeProfileOption[]
  readonly autoCompactWindow?: number
}

export interface ClaudeBridgeManagerOptions extends DiscoverClaudeProfilesOptions {
  readonly cwd?: string
  readonly registryPath?: string
  readonly claudePath?: string
  readonly env?: NodeJS.ProcessEnv
  readonly platform?: NodeJS.Platform
  readonly maxHandoffChars?: number
  /** Grace period after a successful `result` line before the turn is ended anyway. */
  readonly resultGraceMs?: number
  /** How long a turn waiting on Claude Code's background work may go without output (tests). */
  readonly backgroundSilenceMs?: number
  /** How long a silent turn may go in all before it is stopped (tests). */
  readonly silenceStopMs?: number
  /** How long the background task list must stay empty before input closes (tests). */
  readonly idleCloseMs?: number
  /** How long a Claude Code left running for background work waits for the chat before it is stopped. */
  readonly parkedIdleMs?: number
  /** How long a parked Claude Code with nothing left running waits for a reaction before it exits (tests). */
  readonly parkedSettleMs?: number
  /**
   * Wakes an idle chat: Claude Code reacted on its own (background work finished) and the
   * chat has to run a turn to show it.
   */
  readonly wakeSession?: (sessionID: string, text: string) => Promise<void>
  /** Has OpenCode compact its copy of a chat (answered by the plugin's own digest: no model call). */
  readonly compactSession?: (sessionID: string) => Promise<void>
  /** How long that request may go unanswered (see FOLLOW_ASK_MS). */
  readonly followAskMs?: number
  /** The chat's parent session, if it is a subagent's (OpenCode's `parentID`). */
  readonly parentOf?: (sessionID: string) => Promise<string | undefined>
  readonly spawnFn?: typeof childProcess.spawn
  readonly execFileFn?: typeof childProcess.execFile
  readonly resolveBinaryFn?: (options?: ResolveClaudeBinaryOptions) => ResolvedClaudeBinary
  /**
   * Shows OpenCode's permission prompt (the plugin API's `permission.assert`): resolves when
   * allowed, rejects when denied. Used for Claude Code's approval requests in Ask and Accept
   * edits modes.
   */
  readonly assertPermission?: (input: {
    readonly sessionID: string
    readonly agent?: string
    readonly action: string
    readonly resources: string[]
    readonly save?: string[]
    readonly metadata?: Record<string, unknown>
    readonly source?: { readonly type: "tool"; readonly messageID: string; readonly id: string }
  }) => Promise<void>
  /**
   * Withdraws a pending OpenCode permission prompt (an approval request Claude Code cancelled):
   * the request carries `metadata.claudeApprovalId`.
   */
  readonly cancelPermission?: (sessionID: string, approvalId: string) => Promise<void>
  /** Called when a turn reports new rate-limit data for a profile (live quota card). */
  readonly onRateLimit?: (profileId: string, snapshot: ClaudeRateLimitSnapshot) => void
  /** Running subagents of a chat changed (throttled; an empty list when they're all done). */
  readonly onActivity?: (profileId: string, sessionID: string, items: readonly SubagentActivity[]) => void
  readonly readSessionContext?: (sessionID: string) => Promise<readonly unknown[]>
  readonly historyReadMs?: number
  readonly compactWaitMs?: number
  readonly steerWaitMs?: number
  readonly steerAttachMs?: number
  readonly relayNativeWaitMs?: number
}

export type ProfileAuthLookup =
  | ((profileId: string) => ClaudeProfileAuthInfo | undefined)
  | ReadonlyMap<string, ClaudeProfileAuthInfo>
  | Readonly<Record<string, ClaudeProfileAuthInfo | undefined>>

/** A relayed call waits for Claude's own parallel tools to finish, at most this long. */
const RELAY_NATIVE_WAIT_MS = 120_000
const HISTORY_READ_MS = 2_000
const COMPACTION_WAIT_MS = 5 * 60_000
const STEER_NATIVE_WAIT_MS = 30_000
const STEER_ATTACH_MS = 15_000

function normalizeCompactWindow(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.round(value)
    : fallback
}

function expandHomeDir(rawPath: string, home: string): string {
  const trimmed = rawPath.trim()
  if (trimmed === "~") return resolve(home)
  if (trimmed.startsWith("~/") || trimmed.startsWith("~\\")) {
    return resolve(home, trimmed.slice(2))
  }
  return resolve(trimmed)
}

function formatDefaultProfileName(id: string): string {
  const match = /^claude(\d+)$/i.exec(id)
  if (match) return `Claude ${match[1]}`
  return id
}

function isDirectoryEntry(parentDir: string, entryName: string, isDir: boolean, isSymlink: boolean): boolean {
  if (isDir) return true
  if (!isSymlink) return false
  try {
    return statSync(join(parentDir, entryName)).isDirectory()
  } catch {
    return false
  }
}

/**
 * Discovers `~/.claude1`, `~/.claude2`, ... directories under `homeDir`
 * (always including `claude1` at `~/.claude1`), or normalizes explicit `profiles`.
 */
export function discoverClaudeProfiles(options?: DiscoverClaudeProfilesOptions): ClaudeProfileInfo[] {
  const home = options?.homeDir ? resolve(options.homeDir) : homedir()
  const defaultWindow = normalizeCompactWindow(options?.autoCompactWindow, DEFAULT_AUTO_COMPACT_WINDOW)

  if (Array.isArray(options?.profiles) && options.profiles.length > 0) {
    const out: ClaudeProfileInfo[] = []
    const seen = new Set<string>()
    for (let i = 0; i < options.profiles.length; i++) {
      const opt = options.profiles[i]
      if (!opt || typeof opt.configDir !== "string" || !opt.configDir.trim()) continue
      const id = (typeof opt.id === "string" && opt.id.trim()) || `claude${i + 1}`
      if (seen.has(id)) continue
      seen.add(id)
      const name = (typeof opt.name === "string" && opt.name.trim()) || formatDefaultProfileName(id)
      out.push({
        id,
        name,
        configDir: expandHomeDir(opt.configDir, home),
        autoCompactWindow: normalizeCompactWindow(opt.autoCompactWindow, defaultWindow),
      })
    }
    if (out.length > 0) return out
  }

  const indices = new Set<number>([1])
  try {
    const entries = readdirSync(home, { withFileTypes: true })
    for (const entry of entries) {
      const match = /^\.claude([1-9]\d*)$/.exec(entry.name)
      if (!match) continue
      if (!isDirectoryEntry(home, entry.name, entry.isDirectory(), entry.isSymbolicLink())) continue
      indices.add(Number(match[1]))
    }
  } catch {
    // Fallback cleanly to default claude1 if homeDir is unreadable
  }

  return [...indices]
    .sort((a, b) => a - b)
    .map((n) => ({
      id: `claude${n}`,
      name: `Claude ${n}`,
      configDir: join(home, `.claude${n}`),
      autoCompactWindow: defaultWindow,
    }))
}

/** Maps OpenCode approval modes to official Claude Code CLI `--permission-mode` flags. */
export function mapApprovalModeToCliFlag(mode: ClaudeApprovalMode): string {
  switch (mode) {
    case "auto":
      return "bypassPermissions"
    case "accept-edits":
      return "acceptEdits"
    case "default":
      return "manual"
    case "plan":
      return "plan"
  }
}

/** Builds an isolated per-profile child environment with subscription auth enforced. */
export function buildClaudeSpawnEnv(
  profile: Pick<ClaudeProfileInfo, "configDir" | "autoCompactWindow">,
  baseEnv: NodeJS.ProcessEnv = process.env,
): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...baseEnv }
  scrubForeignAuthEnv(env)
  deleteEnvCaseInsensitive(env, "CLAUDE_CONFIG_DIR")
  deleteEnvCaseInsensitive(env, "CLAUDE_CODE_AUTO_COMPACT_WINDOW")
  deleteEnvCaseInsensitive(env, "DISABLE_TELEMETRY")
  deleteEnvCaseInsensitive(env, "DISABLE_ERROR_REPORTING")
  env.CLAUDE_CONFIG_DIR = profile.configDir
  const window = claudeContextWindow(profile.autoCompactWindow)
  // Claude Code 2.1.332 compacts 33k (20k output + 13k) below this value, OpenCode 15% (at least
  // 16k) below the window. Claude Code goes first, by 3% of the window, and OpenCode follows (see
  // followCompaction): a run OpenCode compacts in the middle can't take `/compact`.
  const openCodeReserve = Math.max(16_000, Math.round(window * 0.15))
  env.CLAUDE_CODE_AUTO_COMPACT_WINDOW = String(Math.min(1_000_000, window + 33_000 - openCodeReserve - Math.round(window * 0.03)))
  env.DISABLE_TELEMETRY = "1"
  env.DISABLE_ERROR_REPORTING = "1"
  return env
}

/** The context cap OpenCode applies to Claude models (432k on 2.6+, unless the user opted out). */
let claudeContextCap: number | undefined

/** Sets the cap OpenCode applies (`undefined`: none); returns whether it changed. */
export function setClaudeContextCap(cap: number | undefined): boolean {
  const next = typeof cap === "number" && Number.isFinite(cap) && cap > 0 ? cap : undefined
  if (next === claudeContextCap) return false
  claudeContextCap = next
  return true
}

export function claudeContextWindow(configured: number): number {
  // Claude Code clamps the configured window to at least 100k and the model's limit. On OpenCode
  // 2.6+ OpenCode itself caps Claude models (432k): report, and compact at, what it allows.
  return Math.min(1_000_000, claudeContextCap ?? Infinity, Math.max(100_000, configured))
}

/** How long to wait for the CLI to exit (or continue) after a successful `result` line. */
export const RESULT_GRACE_MS = 15_000
/** A turn whose Claude Code produces nothing for this long (no OpenCode tool running) gets a notice. */
export const BACKGROUND_SILENCE_MS = 30 * 60_000
/** A turn silent for this long in all (the notice was shown, nobody acted) is stopped. */
export const SILENCE_STOP_MS = 2 * 60 * 60_000
/** How long Claude Code's background task list must stay empty after a result before input closes. */
export const IDLE_CLOSE_MS = 1_500
/** System prompt of title and generate runs (the request's own instructions come with the message). */
export const EPHEMERAL_SYSTEM_PROMPT = "Follow the instructions in the message exactly. Answer with the requested text only."
/** A Claude Code kept alive for background work is stopped after this long without output or the chat. */
export const PARKED_IDLE_MS = 2 * 60 * 60_000
/** A parked Claude Code whose background work all ended exits after this long without reacting. */
export const PARKED_SETTLE_MS = 15_000
/** JSON with object keys sorted, so equal inputs compare equal whatever their key order. */
export function canonicalJson(value: unknown): string {
  const sort = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(sort)
    if (v && typeof v === "object") {
      return Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, sort((v as Record<string, unknown>)[k])]))
    }
    return v
  }
  return JSON.stringify(sort(value)) ?? "null"
}

/** An unanswered "use your browser?" prompt counts as "not now" after this long. */
export const BROWSER_REQUEST_TIMEOUT_MS = 5 * 60_000
/** How long the "restart and stop background work?" question waits; no answer keeps the work. */
export const RESTART_QUESTION_MS = 5 * 60_000

/** Live subagent status goes to the GUI at most this often per chat. */
export const ACTIVITY_EMIT_INTERVAL_MS = 1_000

/** How long an approval request waits for its tool call to show up in Claude Code's stream. */
export const TOOL_USE_MATCH_WAIT_MS = 3_000

/** Metadata key on a compaction checkpoint produced by this plugin (see index.ts compaction hook). */
export const CLAUDE_COMPACTION_METADATA_KEY = "claudeMultiuserCompaction"

export const COMPACTION_NOTE =
  "Claude Code keeps this conversation's full context in its own resumable session and compacts it itself, so no model call was made for this compaction. The sections below are a plain-text digest of the conversation for other models."

/** `stream` with a local notice right after its start. */
function withLeadingNotice(
  stream: ReadableStream<LanguageModelV3StreamPart>,
  id: string,
  notice: string,
  meta: Record<string, Record<string, unknown>>,
): ReadableStream<LanguageModelV3StreamPart> {
  let noticed = false
  return stream.pipeThrough(
    new TransformStream<LanguageModelV3StreamPart, LanguageModelV3StreamPart>({
      transform(part, out) {
        out.enqueue(part)
        if (noticed || part.type !== "stream-start") return
        noticed = true
        out.enqueue({ type: "text-start", id, providerMetadata: meta as any })
        out.enqueue({ type: "text-delta", id, delta: notice, providerMetadata: meta as any })
        out.enqueue({ type: "text-end", id, providerMetadata: meta as any })
      },
    }),
  )
}

/**
 * A message that is entirely local status (a plugin reply). A real reply that ends with a
 * local notice is still a real reply; its notice parts are dropped from its text.
 */
function isWhollyLocal(msg: any, profileId?: string): boolean {
  if (hasLocalStatusMeta(msg, profileId)) return true
  if (msg?.role !== "assistant" || !Array.isArray(msg?.content) || msg.content.length === 0) return false
  return msg.content.every((part: any) => isLocalNoticePart(part, profileId))
}

/** A local status reply from any provider (never conversation). */
function isAnyLocalStatus(msg: any): boolean {
  return isWhollyLocal(msg)
}

/**
 * ID of the latest compaction checkpoint when another model or profile produced it (it has
 * no ownership metadata for this profile); otherwise undefined. Whether it was already handed
 * off is recorded by the bridge (see isCheckpointHandled), never inferred from later replies:
 * an aborted reply can leave this profile's markers behind without a completed handoff.
 */
export function findForeignCheckpoint(messages: readonly any[], profileId: string): string | undefined {
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i]
    if (!isCheckpointMessage(msg)) continue
    if (msg?.metadata?.[CLAUDE_COMPACTION_METADATA_KEY]?.profileId === profileId) return undefined
    return String(msg?.id ?? `checkpoint-${plainMessageText(msg).length}`)
  }
  return undefined
}

/**
 * Context hook: marks a foreign checkpoint that has not been handed off yet inside this
 * request's own messages, so doStream decides the handoff for exactly this request.
 * Returns the annotated ID.
 */
export function annotateForeignCheckpoint(
  messages: any[],
  profileId: string,
  isHandled: (checkpointId: string) => boolean = () => false,
): string | undefined {
  const id = findForeignCheckpoint(messages, profileId)
  if (!id) return undefined
  const safeId = id.replace(/[^A-Za-z0-9_-]/g, "_")
  if (isHandled(safeId)) return undefined
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i]
    if (!isCheckpointMessage(msg)) continue
    const content = Array.isArray(msg.content) ? msg.content : [{ type: "text", text: String(msg.content ?? "") }]
    messages[i] = { ...msg, content: [...content, { type: "text", text: `\n<!-- claude-foreign-checkpoint:${safeId} -->` }] }
    return safeId
  }
  return undefined
}
/** doStream: the foreign checkpoint annotated by this request's context hook, if any. */
export function findForeignCheckpointAnnotation(prompt: LanguageModelV3Prompt): string | undefined {
  return checkpointAnnotation(prompt, "foreign")
}

function checkpointAnnotation(prompt: LanguageModelV3Prompt, owner: "foreign" | "own"): string | undefined {
  for (let i = prompt.length - 1; i >= 0; i--) {
    const msg = prompt[i] as any
    if (msg.role !== "user" || !isCheckpointText(plainMessageText(msg))) continue
    const parts = Array.isArray(msg.content) ? msg.content : []
    const match = ANNOTATION_PART_RE.exec(parts.at(-1)?.text ?? "")
    return match?.[1] === owner ? match[2] : undefined
  }
  return undefined
}

function checkpointSessionKey(sessionID: string, claudeSessionId: string): string {
  return createHash("sha256").update(JSON.stringify([sessionID, claudeSessionId])).digest("hex")
}

function checkpointPath(profile: ClaudeProfileInfo, sessionID: string, claudeSessionId: string): string {
  return join(profile.configDir, `opencode-compacted-${checkpointSessionKey(sessionID, claudeSessionId)}`)
}

async function removeCompactionFiles(profile: ClaudeProfileInfo, sessionID: string, claudeSessionId: string): Promise<void> {
  await rm(checkpointPath(profile, sessionID, claudeSessionId), { force: true }).catch(() => {})
  await rm(claudeSummaryPath(profile, sessionID, claudeSessionId), { force: true }).catch(() => {})
  await rm(followingPath(profile, sessionID, claudeSessionId), { force: true }).catch(() => {})
}

/** There while OpenCode still has to apply the compaction it follows Claude Code's with (see ManagedSession.followingCompaction). */
function followingPath(profile: ClaudeProfileInfo, sessionID: string, claudeSessionId: string): string {
  return `${checkpointPath(profile, sessionID, claudeSessionId)}.following`
}

/** OpenCode takes a compaction request at once: one it never answers is given up. */
const FOLLOW_ASK_MS = 60_000

/** The last summary Claude Code wrote of this chat (see ClaudeBridgeManager.addClaudeSummary). */
function claudeSummaryPath(profile: ClaudeProfileInfo, sessionID: string, claudeSessionId: string): string {
  return `${checkpointPath(profile, sessionID, claudeSessionId)}.summary`
}

const MAX_CLAUDE_SUMMARY_CHARS = 12_000

/**
 * The summary in the message Claude Code puts in place of what it compacted, without the notes it
 * adds for itself. A long one loses its middle: the request is at its start, the current work at its end.
 */
export function claudeSummaryText(content: unknown): string | undefined {
  const text = plainMessageText({ content })
  const start = /^Summary:\s*/m.exec(text)
  if (!start) return undefined
  const summary = withoutRecentStart(text.slice(start.index + start[0].length))
    .replace(/\n+(?:If you need specific details from before compaction|Continue the conversation from where it left off)[\s\S]*$/, "")
    .trim()
  if (summary.length <= MAX_CLAUDE_SUMMARY_CHARS) return summary || undefined
  const head = Math.floor(MAX_CLAUDE_SUMMARY_CHARS * 0.4)
  return `${summary.slice(0, head)}${HANDOFF_TRUNCATION_MARKER}${summary.slice(head - MAX_CLAUDE_SUMMARY_CHARS)}`
}

/** User messages remembered per chat as given to Claude Code (see summarySeenByClaude). */
const MAX_DELIVERED_USERS = 500

/**
 * Compaction hook: Claude has seen everything OpenCode is summarizing. OpenCode keeps the newest
 * messages verbatim and summarizes the older part, which then ends with the message the first
 * kept reply answers, not with a reply. So after this profile's last reply, a user message counts
 * as seen when the plugin gave it to Claude Code (`delivered`, by OpenCode message ID), and a
 * wake-up, a /btw or a /chrome always does. Anything else, or another model's reply, is unseen.
 */
export function summarySeenByClaude(
  messages: readonly any[],
  profileId: string,
  delivered: (messageId: string) => boolean,
): boolean {
  return summaryUnseenByClaude(messages, profileId, delivered)?.length === 0
}

/**
 * Compaction hook: what Claude hasn't seen of the messages OpenCode compacts. OpenCode passes the
 * new message that triggered the compaction too, and then keeps it after the checkpoint (its
 * `keepID`), so the request that follows still gives it to Claude. Returns the IDs of the user
 * messages after this profile's last reply that Claude wasn't given (oldest first): the checkpoint
 * is Claude's own once each of them follows it in a request. Undefined when another model's
 * reply, a message without an ID, or nothing Claude saw at all is in the way.
 */
export function summaryUnseenByClaude(
  messages: readonly any[],
  profileId: string,
  delivered: (messageId: string) => boolean,
): string[] | undefined {
  return summaryTailForClaude(messages, profileId, delivered)?.pending
}

/**
 * What OpenCode compacts, from Claude's side. `tail`: the user messages after the last reply of
 * any kind (a local plugin reply included), oldest first: the request still to be answered, which
 * OpenCode folds into the checkpoint's recent context as text, so the request after the compaction
 * has no message after the checkpoint and the plugin puts these back (restoreCheckpointMetadata).
 * `pending`: the IDs of user messages since this profile's last reply that Claude wasn't given;
 * all must be in `tail`, or the summary would hide them. Undefined when another model's reply, a
 * message without an ID, an earlier checkpoint with no reply of Claude's after it, a message Claude
 * never got before the tail, or nothing Claude saw at all is in the way.
 */
export function summaryTailForClaude(
  messages: readonly any[],
  profileId: string,
  delivered: (messageId: string) => boolean,
): { tail: any[]; pending: string[] } | undefined {
  const lastReply = messages.findLastIndex((msg) => msg?.role === "assistant")
  const tail = messages.slice(lastReply + 1).filter((msg) => msg?.role === "user")
  const tailIds = new Set<string>()
  for (const msg of tail) {
    const id = typeof msg.id === "string" ? msg.id : taggedUserId(msg)
    if (!id || isCheckpointMessage(msg)) return undefined
    tailIds.add(id)
  }
  const pending: string[] = []
  let deliveredUsers = false
  const done = () => pending.every((id) => tailIds.has(id)) ? { tail, pending: pending.reverse() } : undefined
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i]
    if (msg?.role !== "user" && msg?.role !== "assistant") continue
    if (isAnyLocalStatus(msg)) continue
    // Claude's report on a wake-up says nothing about what came before it (see isWakeReport).
    if (msg.role === "assistant" && isWakeReport(messages, i)) continue
    if (msg.role === "assistant") return hasProfileMarker(msg, profileId) ? done() : undefined
    // An earlier checkpoint with no reply of Claude's after it: conservatively unseen (a handoff).
    if (isCheckpointMessage(msg)) return undefined
    const id = typeof msg.id === "string" ? msg.id : taggedUserId(msg)
    if (!id) return undefined
    const text = plainMessageText(msg)
    if (parseChromeCommand(text) || parseSideQuestion(text) !== null || isWakeText(text)) continue
    if (delivered(id)) deliveredUsers = true
    else pending.push(id)
  }
  return deliveredUsers ? done() : undefined
}

/**
 * Metadata key on a compaction checkpoint: the user messages Claude Code hadn't been given when
 * the summary was made (by the plugin's delivery record), with the Claude session they belong to.
 * Kept in OpenCode's own record of the compaction, so a plugin or service restart doesn't lose it:
 * when ownership can't be proven otherwise, the checkpoint stays Claude's own and these are sent.
 */
export const CLAUDE_UNDELIVERED_METADATA_KEY = "claudeMultiuserUndelivered"

/** A message Claude Code wasn't given, as kept on a checkpoint (text only). */
export interface UndeliveredMessage {
  readonly id: string
  readonly text: string
}

/** Most messages and characters a checkpoint keeps of what Claude Code wasn't given. */
const MAX_UNDELIVERED_MESSAGES = 40
const MAX_UNDELIVERED_CHARS = 60_000

/** User messages that are plugin commands or wake-ups, never conversation to pass on. */
function isPluginControlMessage(message: any): boolean {
  const text = plainMessageText(message)
  return parseChromeCommand(text) !== null || parseSideQuestion(text) !== null || isWakeText(text)
}

/**
 * The user messages since Claude's last real reply (a local notice, such as a usage-limit reply,
 * is not one) that Claude Code hasn't been given, oldest first. OpenCode can put several of them in
 * one request (subagent results that finished together), and requests the plugin answered locally
 * leave theirs behind. Nothing when another model answered since (that is a handoff), and messages
 * without an OpenCode ID are left to the request's own delivery.
 */
export function undeliveredForClaude(
  messages: readonly any[],
  profileId: string,
  given: (messageId: string) => boolean,
): any[] {
  // A reply to a CLI command (/context), or a report on a wake-up, isn't an answer to what waited
  // behind it: the window reaches back past such replies to Claude's last reply to a message.
  let lastReply = -1
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i]
    if (message?.role !== "assistant" || !hasProfileMarker(message, profileId)) continue
    lastReply = i
    let asked = i - 1
    while (asked >= 0 && messages[asked]?.role !== "user") asked--
    if (asked < 0 || !(isCliSlashCommand(plainMessageText(messages[asked])) || isWakeReport(messages, i))) break
    lastReply = -1
    i = asked
  }
  const lastCheckpoint = messages.findLastIndex(isCheckpointMessage)
  const after = messages.slice(Math.max(lastReply, lastCheckpoint) + 1)
  if (after.some((message) => message?.role === "assistant" && !isWhollyLocal(message, profileId) && !hasProfileMarker(message, profileId))) return []
  return after.filter((message) => {
    if (message?.role !== "user" || isCheckpointMessage(message) || isPluginControlMessage(message)) return false
    const id = typeof message.id === "string" ? message.id : taggedUserId(message)
    return Boolean(id) && !given(id!)
  })
}

/**
 * What a checkpoint keeps of the messages Claude Code wasn't given (text only, oldest first), with
 * `earlier` (an earlier checkpoint's, still not given) ahead of them. Undefined when they don't all
 * fit the limits: then the checkpoint can't stand in for them, and isn't claimed as Claude's own.
 */
export function undeliveredRecord(messages: readonly any[], earlier: readonly UndeliveredMessage[] = []): UndeliveredMessage[] | undefined {
  const out: UndeliveredMessage[] = []
  const seen = new Set<string>()
  for (const entry of earlier) {
    if (seen.has(entry.id)) continue
    seen.add(entry.id)
    out.push(entry)
  }
  for (const message of messages) {
    const id = typeof message.id === "string" ? message.id : taggedUserId(message)
    const parts = Array.isArray(message.content) ? message.content : []
    const files = parts.filter((part: any) => part?.type === "file").length
    const text = [plainMessageText(message), ...(files ? [`[${files} attached file(s) not available after the compaction]`] : [])].filter(Boolean).join("\n")
    if (!id || !text || seen.has(id)) continue
    seen.add(id)
    out.push({ id, text })
  }
  const chars = out.reduce((sum, entry) => sum + entry.text.length, 0)
  return out.length > MAX_UNDELIVERED_MESSAGES || chars > MAX_UNDELIVERED_CHARS ? undefined : out
}

/** The messages a checkpoint recorded as not given to Claude Code, for this profile and Claude session. */
export function checkpointUndelivered(checkpoint: any, profileId: string, claudeSessionId: string | null): UndeliveredMessage[] {
  // In the model call, as the context hook passes it on (message metadata doesn't get there).
  const record = checkpoint?.providerOptions?.claudeMultiuser?.undelivered ?? checkpoint?.metadata?.[CLAUDE_UNDELIVERED_METADATA_KEY]
  if (!record || record.profileId !== profileId || !claudeSessionId || record.claudeSessionId !== claudeSessionId) return []
  return Array.isArray(record.messages)
    ? record.messages.filter((m: any) => m && typeof m.id === "string" && typeof m.text === "string" && m.text)
    : []
}

/** A user prompt as OpenCode received it (the `prompt` hook): what a kept stretch can't carry. */
export interface RecordedPrompt {
  readonly id: string
  readonly text: string
  readonly attachments: boolean
}

/**
 * The checkpoint's kept stretch, as OpenCode folds it in: `[User]: ...` / `[Assistant]: ...` entries,
 * whole. Subagent results, other sessions' messages and the plugin's wake-ups are `[Synthetic
 * context]`: input like the user's. Tool calls and results count as the model's output; what the user
 * ran in the shell, and a changed folder, are neither.
 */
export function recentEntries(recent: string): { role: "user" | "assistant"; text: string }[] {
  const parts = recent.split(/^\[(User|Assistant|Assistant tool call|Tool result|Tool error|Synthetic context|Shell)\]: ?/m).slice(1)
  const entries: { role: "user" | "assistant"; text: string }[] = []
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const text = parts[i + 1].trim()
    if (parts[i] === "Shell" || (parts[i] === "User" && /^The working directory has been changed to [^\n]*\.$/.test(text))) continue
    entries.push({ role: parts[i] === "User" || parts[i] === "Synthetic context" ? "user" : "assistant", text })
  }
  return entries
}

/**
 * Where the recent context OpenCode appends to a checkpoint starts, or -1. Only its own trailing
 * block counts: right after the summary (the messages in it may hold the tag too).
 */
function recentStart(text: string): number {
  if (!/<\/recent-context>\s*<\/conversation-checkpoint>\s*$/.test(text)) return -1
  const joint = /<\/summary>\s*<recent-context>/.exec(text)
  return joint ? joint.index + joint[0].length - "<recent-context>".length : text.lastIndexOf("<recent-context>")
}

/** The kept stretch of a checkpoint: its metadata's `recent`, else the `<recent-context>` in its text. */
export function checkpointRecent(checkpoint: any, text: string): string | undefined {
  if (typeof checkpoint?.metadata?.recent === "string") return checkpoint.metadata.recent
  const start = recentStart(text)
  return start < 0 ? undefined : text.slice(start + "<recent-context>".length, text.lastIndexOf("</recent-context>")).replace(/^\n|\n$/g, "")
}

const sameStart = (a: string, b: string) => {
  const norm = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 120)
  const x = norm(a)
  const y = norm(b)
  return x.length > 0 && (x.startsWith(y) || y.startsWith(x))
}

/**
 * After a compaction that kept a stretch of recent messages verbatim (from OpenCode's `keepID`),
 * the summary request ended before them, so the messages recorded with the summary are stale.
 * OpenCode sends the stretch only as text (`recent`): the messages still to be answered are the
 * prompts Claude wasn't given, provided they are exactly the stretch's last user entries, after
 * its last reply. Undefined (a handoff) otherwise: another model's turn in the stretch (its user
 * messages weren't given to Claude), a message the plugin didn't see (a restart), attachments, or
 * a message Claude wasn't given that would be left out.
 */
export function keptTailFromPrompts(
  recent: string | undefined,
  prompts: readonly RecordedPrompt[],
  pending: readonly string[],
  delivered: (messageId: string) => boolean,
): any[] | undefined {
  if (!recent) return undefined
  const entries = recentEntries(recent)
  const lastReply = entries.findLastIndex((entry) => entry.role === "assistant")
  // The plugin's own wake-ups are never Claude's to answer: not to put back.
  const trailing = entries.slice(lastReply + 1).filter((entry) => !isWakeText(entry.text))
  const unseen = prompts.filter((prompt) => !delivered(prompt.id) && !isWakeText(prompt.text))
  if (!trailing.length || unseen.length !== trailing.length) return undefined
  if (unseen.some((prompt, i) => prompt.attachments || !sameStart(prompt.text, trailing[i].text))) return undefined
  const ids = new Set(unseen.map((prompt) => prompt.id))
  if (!pending.every((id) => ids.has(id) || delivered(id))) return undefined
  return unseen.map((prompt) => ({ id: prompt.id, role: "user", content: [{ type: "text", text: prompt.text }] }))
}
/** True when the most recent conversation message (ignoring local status) is this profile's reply. */
export function lastTurnIsOwnReply(messages: readonly any[], profileId: string): boolean {
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i]
    if (msg?.role !== "user" && msg?.role !== "assistant") continue
    if (isAnyLocalStatus(msg)) continue
    // `/chrome` toggles are answered by the plugin itself, never by Claude.
    if (msg.role === "user" && (parseChromeCommand(plainMessageText(msg)) || parseSideQuestion(plainMessageText(msg)) !== null)) continue
    return msg.role === "assistant" && hasProfileMarker(msg, profileId)
  }
  return false
}

/**
 * Compaction summary built locally, in the section template OpenCode requires
 * (`## Objective`, `## Requirements`, ...). Pass `dropLastUser` when the last user message
 * is OpenCode's compaction instruction (doStream fallback).
 */
export function buildCompactionSummary(
  messages: readonly any[],
  options?: { readonly maxChars?: number; readonly dropLastUser?: boolean },
): string {
  const maxChars = options?.maxChars ?? 12_000
  const conversational = messages.filter((m) => m?.role === "user" || m?.role === "assistant")
  let history = conversational
  if (options?.dropLastUser) {
    let lastUserIdx = conversational.length - 1
    while (lastUserIdx >= 0 && conversational[lastUserIdx].role !== "user") lastUserIdx--
    if (lastUserIdx >= 0) history = conversational.slice(0, lastUserIdx)
  }
  // An earlier checkpoint is the summary of what came before it, not a user message: its
  // objective carries over and the newest part of its context is kept (no summary inside a summary).
  const previous = previousDigest(history.findLast(isCheckpointMessage))
  const turns = history
    .filter((m) => !isAnyLocalStatus(m) && !isCheckpointMessage(m))
    .map((m) => ({ role: m.role as string, text: plainMessageText(m) }))
    .filter((t) => t.text)
  const users = turns.filter((t) => t.role === "user")
  const objective = previous?.objective ?? (users[0] ? oneLine(users[0].text, 300) : "(none)")
  const latest = users.length > 0 ? oneLine(users[users.length - 1].text, 300) : (previous?.active ?? "(none)")
  const lines = turns.map((t) => `${t.role === "user" ? "[User]" : "[Assistant]"}: ${t.text}`)
  // At most a quarter of the room for the earlier summary: the new turns come first.
  const earlierRoom = previous?.context ? Math.floor(maxChars / 4) : 0
  const kept: string[] = []
  let total = 0
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i].length > maxChars ? `${lines[i].slice(0, maxChars)}${HANDOFF_TRUNCATION_MARKER}` : lines[i]
    if (kept.length > 0 && total + line.length + 2 > maxChars - earlierRoom) break
    kept.unshift(line)
    total += line.length + 2
  }
  const earlierBudget = Math.max(0, maxChars - total - 64)
  const earlier = previous?.context && earlierBudget > 200
    ? previous.context.length > earlierBudget
      ? `[...]${previous.context.slice(previous.context.length - earlierBudget)}`
      : previous.context
    : undefined
  // The conversation may talk about the checkpoint's own tags.
  return withoutRecentStart([
    "## Objective",
    `- ${objective}`,
    "",
    "## Requirements",
    "- (see Important Context)",
    "",
    "## Decisions",
    "- (see Important Context)",
    "",
    "## Work State",
    "### Completed",
    "- (see Important Context)",
    "",
    "### Active",
    `- ${latest}`,
    "",
    "### Blocked",
    "- (none)",
    "",
    "## Next Move",
    "1. Continue from the latest user request.",
    "",
    "## Relevant Files",
    "- (none)",
    "",
    "## Important Context",
    `- ${COMPACTION_NOTE}`,
    ...(earlier ? ["", "### Earlier (from the previous summary)", earlier] : []),
    ...(kept.length > 0 ? ["", ...(earlier ? ["### Since the previous summary"] : []), ...kept] : []),
  ].join("\n"))
}

/**
 * The parts of an earlier checkpoint's digest that carry over into the next one: its objective
 * (unless it is itself a nested checkpoint, as digests before 0.5.1 made), its active request and
 * the context after the note. Undefined for no checkpoint or one another model wrote in another form.
 */
function previousDigest(checkpoint: any): { objective?: string; active?: string; context?: string } | undefined {
  if (!checkpoint) return undefined
  const text = plainMessageText(checkpoint)
  const summary = text.includes("<summary>") ? checkpointSummaryText(text) : text
  const section = (name: string) => new RegExp(`^${name}\\n- (.*)$`, "m").exec(summary)?.[1]?.trim()
  const usable = (value: string | undefined) =>
    value && value !== "(none)" && !value.includes("<conversation-checkpoint>") && !value.startsWith("(see ") ? value : undefined
  const noteAt = summary.indexOf(COMPACTION_NOTE)
  // A summary a model wrote is kept whole: its decisions and work state are in its other sections.
  const context = (noteAt >= 0 ? summary.slice(noteAt + COMPACTION_NOTE.length) : summary)
    .replace(/^### (Earlier \(from the previous summary\)|Since the previous summary)$/gm, "")
    .trim()
  return { objective: usable(section("## Objective")), active: usable(section("### Active")), context: context || undefined }
}

function loadSessionMap(configDir: string): Record<string, string> {
  const filePath = join(configDir, SESSION_STORE_FILENAME)
  try {
    if (!existsSync(filePath)) return {}
    const raw = readFileSync(filePath, "utf8")
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {}
    const out: Record<string, string> = {}
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === "string" && v.length > 0) out[k] = v
    }
    return out
  } catch {
    return {}
  }
}

/**
 * Read-merge-write of one JSON object file in a profile's folder. Several plugin instances (one
 * per OpenCode location) share these files, so a change is merged into what is on disk now
 * (synchronously: nothing else in this process runs in between) and renamed into place
 * atomically. A file that exists but can't be read or parsed is left alone rather than replaced
 * by a copy missing everyone else's entries. `mutate` returns false when nothing changed.
 */
function updateJsonFile(configDir: string, filename: string, mutate: (onDisk: Record<string, any>) => void | false): boolean {
  const filePath = join(configDir, filename)
  try {
    let onDisk: Record<string, any> = {}
    try {
      const text = readFileSync(filePath, "utf8")
      // Blank or zeroed by a crash: nothing to keep, so it's written afresh. Kept as it is, no
      // change could ever be saved again (no chat would resume its Claude session).
      const parsed = isBlankFileText(text) ? {} : JSON.parse(text)
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return false
      onDisk = parsed
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code !== "ENOENT") return false
    }
    if (mutate(onDisk) === false) return true
    createPrivateDir(configDir)
    writePrivateFileAtomic(filePath, JSON.stringify(onDisk, null, 2))
    return true
  } catch {
    // The in-memory value still applies for this process; callers that must persist check.
    return false
  }
}
const SESSION_SETTINGS_FILENAME = "opencode-session-settings.json"
/** Per chat: the OpenCode user messages handed to Claude Code (see ClaudeBridgeManager.givenToClaude). */
const DELIVERED_FILENAME = "opencode-delivered.json"
// Only messages since Claude's last reply are looked up: a short record per chat is enough, and it
// is read on every turn.
const MAX_GIVEN_IDS = 200
const MAX_GIVEN_CHATS = 100

/** Per-session settings that must survive plugin reloads and service restarts. */
interface StoredSessionSettings {
  chrome?: boolean
  /** OpenCode tools (Code Mode). Missing (threads from before chat defaults existed) means on. */
  codeMode?: boolean
  /** Approval mode, and whether the user picked it (else OpenCode's plan agent may use Plan). */
  mode?: ClaudeApprovalMode
  modeExplicit?: boolean
  /** Foreign compaction checkpoints already handed off by a completed turn (newest last). */
  handledCheckpoints?: string[]
  /**
   * Compaction summaries this profile made as its own, by a hash of their text, with the Claude
   * session they belong to and the user messages since Claude's last reply (newest last). Whether
   * a checkpoint is Claude's own is only known when it comes back: those messages must follow it.
   */
  ownedSummaries?: Array<{ hash: string; claudeSessionId: string; pending?: string[]; tail?: string[] }>
}

const MAX_HANDLED_CHECKPOINTS = 50
const MAX_OWNED_SUMMARIES = 20
const MAX_PENDING_IDS = 20
const MAX_SUMMARY_TAILS = 50

/**
 * The text inside a checkpoint's `<summary>` tags, as the compaction hook returned it. OpenCode
 * appends the recent context after the summary, and that is the user's own text, which may
 * contain the tags: the summary ends at the last `</summary>` before it.
 */
export function checkpointSummaryText(text: string): string {
  const start = text.indexOf("<summary>")
  // Only OpenCode's own trailing block counts: the checkpoint ends with it.
  const trailing = recentStart(text)
  let end = trailing >= 0 ? text.lastIndexOf("</summary>", trailing) : -1
  if (end <= start) end = text.lastIndexOf("</summary>")
  return text.slice(start + "<summary>".length, end).trim()
}

function summaryHash(summary: string): string {
  return createHash("sha256").update(summary.trim()).digest("hex").slice(0, 32)
}

function normalizeSessionSettings(v: unknown): StoredSessionSettings {
  const entry: StoredSessionSettings = {}
  if (!v || typeof v !== "object") return entry
  if (typeof (v as any).chrome === "boolean") entry.chrome = (v as any).chrome
  if (typeof (v as any).codeMode === "boolean") entry.codeMode = (v as any).codeMode
  if (["auto", "accept-edits", "default", "plan"].includes((v as any).mode)) entry.mode = (v as any).mode
  if ((v as any).modeExplicit === true) entry.modeExplicit = true
  const handled = (v as any).handledCheckpoints
  if (Array.isArray(handled)) {
    entry.handledCheckpoints = handled.filter((x: unknown) => typeof x === "string").slice(-MAX_HANDLED_CHECKPOINTS)
  }
  const owned = (v as any).ownedSummaries
  if (Array.isArray(owned)) {
    entry.ownedSummaries = owned
      .filter((x: any) => x && typeof x.hash === "string" && typeof x.claudeSessionId === "string" && x.claudeSessionId)
      .map((x: any) => ({
        hash: x.hash,
        claudeSessionId: x.claudeSessionId,
        ...(Array.isArray(x.pending) ? { pending: x.pending.filter((id: unknown) => typeof id === "string").slice(-MAX_PENDING_IDS) } : {}),
        ...(Array.isArray(x.tail) ? { tail: x.tail.filter((id: unknown) => typeof id === "string").slice(-MAX_PENDING_IDS) } : {}),
      }))
      .slice(-MAX_OWNED_SUMMARIES)
  }
  return entry
}

function loadSessionSettings(configDir: string): Record<string, StoredSessionSettings> {
  try {
    const raw = readFileSync(join(configDir, SESSION_SETTINGS_FILENAME), "utf8")
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {}
    const out: Record<string, StoredSessionSettings> = {}
    for (const [k, v] of Object.entries(parsed)) {
      const entry = normalizeSessionSettings(v)
      if (entry.chrome !== undefined || entry.codeMode !== undefined || entry.mode !== undefined || entry.handledCheckpoints?.length ||
        entry.ownedSummaries?.length) out[k] = entry
    }
    return out
  } catch {
    return {}
  }
}
function killProcessTree(
  proc: ChildProcess,
  execFileFn: typeof childProcess.execFile = childProcess.execFile,
  platform: NodeJS.Platform = process.platform,
): void {
  if (!proc.pid) return
  if (proc.exitCode !== null || proc.signalCode !== null) return
  if (platform === "win32") {
    execFileFn("taskkill", ["/PID", String(proc.pid), "/T", "/F"], { windowsHide: true }, () => {})
    return
  }
  try {
    proc.kill("SIGTERM")
  } catch {}
}

/** Text parts of a message; pass `dropNotices` for assistant messages (local notices). */
function extractTextOnly(content: unknown, dropNotices = false): string {
  if (typeof content === "string") return content.trim()
  if (!Array.isArray(content)) return ""
  return content
    .filter(
      (p: any) =>
        p?.type === "text" &&
        typeof p.text === "string" &&
        p.text.trim() &&
        annotationId(p) === undefined &&
        !(dropNotices && isLocalNoticePart(p)),
    )
    .map((p: any) => p.text.trim())
    .join("\n")
    .trim()
}

/**
 * Where a thread's attachments go for one profile: inside the profile's own (private) config
 * folder, never a shared temp folder another local user could pre-create, and named by a hash of
 * the thread id so no id can escape it.
 */
export function attachmentDirFor(configDir: string, sessionID: string): string {
  return join(configDir, "opencode-attachments", createHash("sha256").update(sessionID).digest("hex").slice(0, 32))
}

/** Deletes a thread's saved attachments for one profile. */
export function removeAttachments(configDir: string, sessionID: string): void {
  try {
    rmSync(attachmentDirFor(configDir, sessionID), { recursive: true, force: true })
  } catch {}
}

function isLocalStatusMessage(msg: LanguageModelV3Prompt[number], profileId: string): boolean {
  return isWhollyLocal(msg, profileId)
}

function hasProfileMarker(msg: LanguageModelV3Prompt[number], profileId: string): boolean {
  if (msg.role !== "assistant" || isLocalStatusMessage(msg, profileId)) return false
  const msgOpts = (msg as any).providerOptions
  if (msgOpts && profileId in msgOpts) return true
  const msgMeta = (msg as any).providerMetadata
  if (msgMeta && profileId in msgMeta) return true
  if (!Array.isArray(msg.content)) return false
  return msg.content.some((part: any) => {
    if (!part || typeof part !== "object") return false
    if (isLocalNoticePart(part, profileId)) return false
    const partOpts = part.providerOptions
    if (partOpts && profileId in partOpts) return true
    const partMeta = part.providerMetadata
    return Boolean(partMeta && profileId in partMeta)
  })
}

/**
 * The request ends with results of OpenCode tools this profile's Claude called, with nothing after
 * them: a turn's continuation (a new message from the user would follow the results).
 */
export function endsWithOwnToolResults(prompt: LanguageModelV3Prompt, profileId: string): boolean {
  const messages = prompt.filter((m) => m.role !== "system")
  if (messages.at(-1)?.role !== "tool") return false
  for (let i = messages.length - 2; i >= 0; i--) {
    const msg = messages[i]
    if (msg.role === "tool") continue
    return msg.role === "assistant" && hasProfileMarker(msg, profileId) &&
      (msg.content as any[]).some((part) => part?.type === "tool-call")
  }
  return false
}

/**
 * Returns true if the prompt contains assistant turns after this profile's last turn
 * (i.e. the user switched to another model or profile and switched back).
 */
/**
 * An assistant message shown for a wake-up alone: what Claude Code produced on its own when its
 * background work ended. Nothing was given to Claude for it, so it doesn't mean Claude has seen the
 * chat up to there (another model's turn before the wake-up, for example). A wake-up delivered
 * together with a message of the user's is dropped, and the reply answers that message.
 */
function isWakeReport(messages: readonly any[], index: number): boolean {
  let asked = index - 1
  while (asked >= 0 && messages[asked]?.role !== "user") asked--
  let woken = false
  for (; asked >= 0; asked--) {
    const message = messages[asked]
    if (message?.role === "system") continue
    if (message?.role !== "user" || isCheckpointMessage(message)) break
    if (!isWakeText(plainMessageText(message))) return false
    woken = true
  }
  return woken
}

export function hasUnseenForeignAssistantHistory(
  prompt: LanguageModelV3Prompt,
  profileId: string,
): boolean {
  const nonSystem = prompt.filter((m) => m.role !== "system")
  if (nonSystem.length === 0) return false

  let lastOwnIdx = -1
  for (let i = nonSystem.length - 1; i >= 0; i--) {
    if (isLocalStatusMessage(nonSystem[i], profileId)) continue
    if (nonSystem[i].role === "assistant" && isWakeReport(nonSystem, i)) continue
    if (hasProfileMarker(nonSystem[i], profileId)) {
      lastOwnIdx = i
      break
    }
  }

  const unseen = nonSystem.slice(lastOwnIdx + 1)
  for (const msg of unseen) {
    if (isLocalStatusMessage(msg, profileId)) continue
    if (msg.role !== "assistant" || !Array.isArray(msg.content)) continue
    if (msg.content.length === 0) continue
    if (!hasProfileMarker(msg, profileId)) return true
  }
  return false
}

export type ChromeCommand = "on" | "off" | "toggle"

/** Parses `/chrome`, `/chrome on`, `/chrome off` (case-insensitive). Bare `/chrome` toggles. */
export function parseChromeCommand(text: string): ChromeCommand | null {
  const match = /^\/chrome(?:\s+(on|off))?$/i.exec(text.trim())
  if (!match) return null
  const arg = match[1]?.toLowerCase()
  return arg === "on" ? "on" : arg === "off" ? "off" : "toggle"
}

/** sideQuestion() errors meaning the process couldn't take the question at all. */
const NOT_RUNNING_SIDE_ERRORS: ReadonlySet<string> = new Set(["Claude Code is not running.", "Claude Code closed its input."])
/** How long a reply's end waits for side answers spliced into it before saying they're late. */
const SIDE_SPLICE_WAIT_MS = 20_000

/** Text of the final prompt message when it is a user message, otherwise null. */
function latestUserMessageText(prompt: LanguageModelV3Prompt): string | null {
  const nonSystem = prompt.filter((m) => m.role !== "system")
  const last = nonSystem[nonSystem.length - 1]
  if (!last || last.role !== "user") return null
  return extractTextOnly(last.content)
}

/**
 * A checkpoint line cut to `room` characters (plus the marker). OpenCode's trailing recent context
 * is the newest part, the request still to be answered at its end: it is kept and the summary before
 * it cut instead, down to 40% of the room. Then the recent context loses its start.
 */
function clipCheckpointLine(line: string, room: number): string {
  const at = recentStart(line)
  if (at < 0) return clipSummary(line, room, HANDOFF_TRUNCATION_MARKER)
  const recent = line.slice(at)
  const forSummary = Math.min(at, Math.max(room - recent.length, Math.floor(room * 0.4)))
  const summary = clipSummary(line.slice(0, at), forSummary, HANDOFF_TRUNCATION_MARKER)
  if (recent.length <= room - forSummary) return `${summary}${recent}`
  // One marker is on top of the room; this is the second.
  const forRecent = Math.max(0, room - forSummary - 1)
  return `${summary}\n${recent.slice(recent.length - forRecent)}`
}

/**
 * Plain-text history of the given messages for a cross-model handoff or a compaction digest,
 * keeping the most recent lines within `maxChars`. Local status replies and /chrome commands are skipped.
 */
export function buildHandoffHistory(
  messages: readonly LanguageModelV3Prompt[number][],
  options: { readonly maxChars: number; readonly profileId?: string },
): string[] {
  const lines: string[] = []
  let pinned: string | undefined
  for (const msg of messages) {
    if (msg.role !== "user" && msg.role !== "assistant") continue
    if (options.profileId && isLocalStatusMessage(msg, options.profileId)) continue
    const text = extractTextOnly(msg.content, msg.role === "assistant")
    if (!text) continue
    // Answered by the plugin (/chrome) or beside the conversation (/btw): not part of it.
    if (msg.role === "user" && (parseChromeCommand(text) || parseSideQuestion(text) !== null)) continue
    const line = msg.role === "user" ? `[Historical user]: ${text}` : `[Historical assistant]: ${text}`
    if (msg.role === "user" && isCheckpointText(text)) {
      // The latest compaction checkpoint stands for everything before it: always keep it.
      pinned = line
      lines.length = 0
      continue
    }
    lines.push(line)
  }

  // A pinned checkpoint is never dropped: kept whole when everything fits, otherwise given
  // at least 60% of the budget (more if the recent lines need less).
  let budget = Math.max(0, options.maxChars - TEXT_ONLY_HANDOFF_HEADER.length)
  if (pinned !== undefined && budget <= HANDOFF_TRUNCATION_MARKER.length + 2) pinned = undefined
  if (pinned !== undefined) {
    const othersTotal = lines.reduce((sum, l) => sum + l.length + 2, 0)
    const cap = Math.max(Math.floor(budget * 0.6), budget - othersTotal)
    if (pinned.length + 2 > cap) {
      pinned = clipCheckpointLine(pinned, Math.max(0, cap - HANDOFF_TRUNCATION_MARKER.length - 2))
    }
    budget = Math.max(0, budget - pinned.length - 2)
  }
  let total = lines.reduce((sum, line) => sum + line.length + 2, 0)
  while (lines.length > 1 && total > budget) {
    const dropped = lines.shift()!
    total -= dropped.length + 2
  }
  if (lines.length === 1 && lines[0].length + 2 > budget) {
    if (budget <= HANDOFF_TRUNCATION_MARKER.length + 2) {
      lines.length = 0
    } else {
      lines[0] = `${lines[0].slice(0, budget - HANDOFF_TRUNCATION_MARKER.length - 2)}${HANDOFF_TRUNCATION_MARKER}`
    }
  }
  if (pinned !== undefined) lines.unshift(pinned)
  return lines.map(wellFormed)
}

/**
 * Builds the CLI prompt string for `claude -p`.
 * - Resumed same-profile sessions send only the latest user request.
 * - New sessions (or cross-model handoffs) prepend the orchestrator prefix (unless
 *   `orchestrator: false`) and, when prior turns exist, a plain-text-only historical summary
 *   capped at `maxHandoffChars`.
 * - Attachments of the latest user message are saved through `saveAttachment` and referenced
 *   by path so Claude can open them with its Read tool.
 */
export function buildClaudePrompt(
  prompt: LanguageModelV3Prompt,
  options: {
    readonly isResuming: boolean
    readonly maxHandoffChars?: number
    readonly profileId?: string
    readonly orchestrator?: boolean
    /** OpenCode tools relayed in Code Mode (adds a note to the orchestrator prefix). */
    readonly relayedTools?: readonly string[]
    readonly saveAttachment?: SaveAttachment
  },
): string {
  const prefix = options.orchestrator === false ? [] : [ORCHESTRATOR_PREFIX]
  if (prefix.length > 0 && options.relayedTools && options.relayedTools.length > 0) {
    prefix.push(codeModeNote(options.relayedTools))
  }
  const nonSystem = prompt.filter((m) => m.role !== "system")
  if (nonSystem.length === 0) {
    return options.isResuming ? "Continue." : [...prefix, "User request:\nHello."].join("\n\n")
  }

  let lastUserIdx = -1
  for (let i = nonSystem.length - 1; i >= 0; i--) {
    if (nonSystem[i]?.role === "user") {
      lastUserIdx = i
      break
    }
  }

  const latestUserText =
    lastUserIdx >= 0
      ? extractCurrentUserPromptText(nonSystem[lastUserIdx].content, options.saveAttachment)
      : ""

  if (options.isResuming) {
    // Claude Code only triggers its slash commands and skills when the prompt starts with
    // `/`, so a resumed session gets them raw.
    return isCliSlashCommand(latestUserText) ? latestUserText.trim() : latestUserText || "Continue."
  }

  const priorMsgs = lastUserIdx > 0 ? nonSystem.slice(0, lastUserIdx) : []
  const lines = buildHandoffHistory(priorMsgs, {
    maxChars: options.maxHandoffChars ?? DEFAULT_HANDOFF_MAX_CHARS,
    profileId: options.profileId,
  })

  // A new session with nothing to hand off can run a slash command raw too. With history to
  // hand off (a handoff, or a compaction checkpoint), the history must reach the session, so
  // the command goes along as plain text instead.
  if (isCliSlashCommand(latestUserText) && lines.length === 0) {
    return latestUserText.trim()
  }

  const parts = [...prefix]
  if (lines.length > 0) {
    parts.push(`${TEXT_ONLY_HANDOFF_HEADER}\n${lines.join("\n\n")}`)
  }
  parts.push(`User request:\n${latestUserText || "Hello."}`)
  return parts.join("\n\n")
}

function mergeAdjacentTextParts(parts: any[]): any[] {
  const out: any[] = []
  for (const part of parts) {
    const prev = out[out.length - 1]
    if (
      part?.type === "text" &&
      prev?.type === "text" &&
      !part.providerMetadata &&
      !prev.providerMetadata &&
      !part.providerOptions &&
      !prev.providerOptions
    ) {
      out[out.length - 1] = {
        ...prev,
        text: `${prev.text}\n${part.text}`,
      }
    } else {
      out.push(part)
    }
  }
  return out
}

/**
 * Rewrites internal OpenCode message parts (`compaction`, `effort`, provider `media` refs)
 * into plain text before AI SDK prompt serialization.
 */
export function sanitizeForClaudeModel(messages: any[], profileId?: string): void {
  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i]
    if (!msg || !Array.isArray(msg.content)) continue

    let changed = false
    const nextContent: any[] = []
    for (const part of msg.content) {
      if (!part || typeof part !== "object") {
        nextContent.push(part)
        continue
      }
      if (part.type === "compaction") {
        changed = true
        nextContent.push({
          type: "text",
          text: part.text
            ? `[Prior conversation summary]\n${String(part.text)}`
            : "[Prior conversation checkpoint]",

        })
        continue
      }
      if (part.type === "effort") {
        changed = true
        continue
      }
      if (part.type === "media" && part.media?.source?.type === "ref") {
        changed = true
        nextContent.push({
          type: "text",
          text: `[Provider media ref ${String(part.media.source.provider ?? "")}:${String(part.media.source.id ?? "")}]`,
        })
        continue
      }
      nextContent.push(part)
    }

    if (changed) {
      const merged = mergeAdjacentTextParts(nextContent)
      messages[i] =
        msg.role === "assistant" && merged.length === 0
          ? { ...msg, content: [{ type: "text", text: "[Prior assistant step]" }] }
          : { ...msg, content: merged }
    }
  }
}

const FOREIGN_TOOL_TEXT_MAX = 2_000

function hasClaudeMultiuserMeta(holder: any, profileIds: ReadonlySet<string>): boolean {
  for (const key of ["providerMetadata", "providerOptions"]) {
    const meta = holder?.[key]
    if (!meta || typeof meta !== "object") continue
    for (const id of Object.keys(meta)) {
      if (profileIds.has(id)) return true
    }
  }
  return false
}

function foreignToolResultText(result: unknown): string {
  const value = result && typeof result === "object" && "value" in (result as any) ? (result as any).value : result
  if (typeof value === "string") return value
  if (Array.isArray(value)) {
    return value
      .map((c: any) => (c?.type === "text" && typeof c.text === "string" ? c.text : `[${String(c?.type ?? "content")}]`))
      .join("\n")
  }
  try {
    return JSON.stringify(value) ?? ""
  } catch {
    return String(value)
  }
}

function clip(text: string): string {
  return text.length > FOREIGN_TOOL_TEXT_MAX ? `${text.slice(0, FOREIGN_TOOL_TEXT_MAX)}… [truncated]` : text
}

/**
 * Claude turns store Claude Code's own tool calls as provider-executed `tool-call` /
 * `tool-result` parts (`Bash`, `Read`, `Agent`, ...). Other providers cannot replay those
 * (Anthropic would send them as unknown server tools, OpenAI Chat rejects them), so before a
 * request to a non-Claude-multiuser model they are rewritten as plain text.
 */
export function flattenClaudeToolPartsForForeignModel(messages: any[], profileIds: ReadonlySet<string>): void {
  if (profileIds.size === 0) return
  const isOurMessage = (msg: any) =>
    hasClaudeMultiuserMeta(msg, profileIds) ||
    msg.content.some((part: any) => part && typeof part === "object" && hasClaudeMultiuserMeta(part, profileIds))

  // Pass 1: ids of provider-executed calls made by a Claude multiuser profile.
  const ourCallIds = new Set<string>()
  for (const msg of messages) {
    if (!msg || !Array.isArray(msg.content)) continue
    const messageIsOurs = isOurMessage(msg)
    for (const part of msg.content) {
      if (part?.type !== "tool-call" || part.providerExecuted !== true) continue
      const id = String(part.id ?? part.toolCallId ?? "")
      // OpenCode strips provider metadata when another provider continues the thread, so the
      // ID is the reliable signal: Claude Code's own tool calls are `toolu_...` (Anthropic's
      // own hosted tools use `srvtoolu_...` and are left alone).
      if (hasClaudeMultiuserMeta(part, profileIds) || (messageIsOurs && !part.providerMetadata) || id.startsWith("toolu_")) {
        ourCallIds.add(String(part.id ?? part.toolCallId))
      }
    }
  }
  if (ourCallIds.size === 0) return

  // Pass 2: rewrite those calls and their results, wherever the results are stored.
  const insertedText = new WeakSet<object>()
  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i]
    if (!msg || !Array.isArray(msg.content)) continue

    let changed = false
    const next: any[] = []
    for (const part of msg.content) {
      const isTool = part?.type === "tool-call" || part?.type === "tool-result"
      const ours = isTool && ourCallIds.has(String(part.id ?? part.toolCallId))
      if (!ours) {
        next.push(part)
        continue
      }
      changed = true
      const name = String(part.name ?? part.toolName ?? "tool")
      if (part.type === "tool-call") {
        let input: string
        try {
          input = typeof part.input === "string" ? part.input : JSON.stringify(part.input ?? {})
        } catch {
          input = "{}"
        }
        next.push({ type: "text", text: `[Claude Code ran ${name}] ${clip(input)}` })
      } else {
        next.push({ type: "text", text: `[${name} result] ${clip(foreignToolResultText(part.result))}` })
      }
    }
    if (changed) {
      const merged = mergeAdjacentTextParts(next)
      if (msg.role === "tool") {
        // A tool message may only hold tool results: move the rewritten text into its own
        // assistant message right after the results that stay (they must follow their calls).
        // Results of one step must stay contiguous after their calls (OpenAI-style APIs
        // reject anything in between), so the text goes after the whole run of tool messages.
        const text = merged.filter((p: any) => p?.type !== "tool-result")
        const results = merged.filter((p: any) => p?.type === "tool-result")
        if (results.length > 0) {
          messages[i] = { ...msg, content: results }
        } else {
          messages.splice(i, 1)
          i--
        }
        if (text.length > 0) {
          let j = i + 1
          while (j < messages.length && messages[j]?.role === "tool") j++
          const after = messages[j]
          if (after && insertedText.has(after)) {
            after.content = mergeAdjacentTextParts([...after.content, ...text])
          } else {
            const inserted = { role: "assistant", content: text }
            insertedText.add(inserted)
            messages.splice(j, 0, inserted)
          }
        }
        continue
      }
      messages[i] = {
        ...msg,
        content: merged.length > 0 ? merged : [{ type: "text", text: "[Prior assistant step]" }],
      }
    }
  }
}

/**
 * Multi-profile manager for isolated Claude Code CLI subscriptions.
 * Each profile owns its own `CLAUDE_CONFIG_DIR` and `<configDir>/opencode-sessions.json`.
 */
export class ClaudeBridgeManager {
  private readonly cwd: string
  private readonly homeDir?: string
  private readonly registryPath: string
  private readonly env?: NodeJS.ProcessEnv
  private readonly platform?: NodeJS.Platform
  private readonly maxHandoffChars: number
  /** @internal */
  readonly resultGraceMs: number
  /** @internal */
  readonly backgroundSilenceMs: number
  /** @internal */
  readonly silenceStopMs: number
  /** @internal */
  readonly idleCloseMs: number
  /** @internal */
  readonly parkedIdleMs: number
  /** @internal */
  readonly parkedSettleMs: number
  /** @internal */
  readonly wakeSession?: ClaudeBridgeManagerOptions["wakeSession"]
  private readonly compactSession?: ClaudeBridgeManagerOptions["compactSession"]
  private readonly followAskMs: number
  private readonly parentOf?: ClaudeBridgeManagerOptions["parentOf"]
  /** Whether each chat is a subagent's: a session's parent never changes. */
  private readonly subagentChats = new Map<string, boolean>()
  /** @internal */
  readonly readSessionContext?: ClaudeBridgeManagerOptions["readSessionContext"]
  /** @internal */
  readonly historyReadMs: number
  /** @internal */
  readonly compactWaitMs: number
  /** @internal */
  readonly steerWaitMs: number
  /** @internal */
  readonly steerAttachMs: number
  /** @internal */
  readonly relayNativeWaitMs: number
  private readonly spawnFn?: typeof childProcess.spawn
  private readonly execFileFn?: typeof childProcess.execFile
  private readonly resolveBinaryFn?: (options?: ResolveClaudeBinaryOptions) => ResolvedClaudeBinary
  private readonly explicitClaudePath?: string
  private effectiveClaudePath?: string
  /** The resolved `claude` launch for {@link effectiveClaudePath} (see spawnClaude). */
  private resolvedBinary?: { key: string; value: ResolvedClaudeBinary }
  private profileList: ClaudeProfileInfo[] = []
  private readonly profiles = new Map<string, ClaudeProfileInfo>()
  private readonly metadataById = new Map<string, ClaudeProfileMetadata>()
  private readonly sessionMaps = new Map<string, Record<string, string>>()
  private readonly sessionSettings = new Map<string, Record<string, StoredSessionSettings>>()
  private readonly sessions = new Map<string, ManagedSession>()
  /** The user messages after Claude's last reply in a summary it made, by profile, chat and summary hash. */
  private readonly summaryTails = new Map<string, any[]>()
  /** Latest rate-limit snapshot per profile, from `rate_limit_event` stream lines. */
  private readonly rateLimits = new Map<string, ClaudeRateLimitSnapshot>()
  private readonly onRateLimit?: (profileId: string, snapshot: ClaudeRateLimitSnapshot) => void
  private readonly onActivity?: (profileId: string, sessionID: string, items: readonly SubagentActivity[]) => void
  /**
   * Live subagent status per relay key, with the translator (process) that reported it.
   * @internal
   */
  readonly activity = new Map<string, { owner: object; items: SubagentActivity[] }>()
  /**
   * The newest Claude process (translator) of each chat: only it may change the chat's status.
   * @internal
   */
  readonly activityOwners = new Map<string, object>()
  private readonly activityEmits = new Map<string, { at: number; timer?: ReturnType<typeof setTimeout> }>()
  /** Code Mode: the loopback MCP server Claude Code reaches OpenCode's tools through. */
  private readonly relay: McpRelayServer
  /** OpenCode's tools per profile and thread (from the context hook), as relayed to Claude. */
  private readonly toolSnapshots = new Map<string, RelayToolSnapshot>()
  /**
   * The running Claude turn per OpenCode session that relayed calls belong to.
   * @internal
   */
  readonly relayTurns = new Map<string, RelayTurnHandle>()
  /** Approval prompts waiting for the user, per chat: a turn waiting on one is never "silent". */
  readonly approvalsWaiting = new Map<string, number>()
  /** Relay keys whose current turn routes Claude Code's approval requests to OpenCode. */
  private readonly approvalKeys = new Set<string>()
  /** Settings a new chat starts with (see setChatDefaults). */
  private chatDefaults: { codeMode: boolean; mode: ClaudeApprovalMode } = { codeMode: true, mode: "auto" }
  /**
   * Whether `use_browser` is offered: only once OpenCode's agents ask for `claude.*` actions
   * (the plugin's agent transform ran), so a model-initiated browser request always reaches a
   * real prompt or the user's own rule, never a host catch-all allow.
   */
  private browserRequestsEnabled = false
  /** Turns that already asked for the browser (one request per turn). */
  private readonly browserAsked = new WeakSet<RelayTurnHandle>()
  /** Relay keys whose turn offers `use_browser` (Claude in Chrome not loaded yet). */
  private readonly browserKeys = new Set<string>()
  /**
   * Claude Code's own tool calls still waiting for a result, per relay key (id -> tool name), so
   * an approval request is only answered for a tool call Claude Code really made, never for one
   * the model invents by calling the approval tool itself.
   * @internal
   */
  readonly openToolUses = new Map<string, Map<string, { name: string; input: string | undefined; claimed: boolean }>>()
  private readonly toolUseWaiters = new Map<string, Set<() => void>>()
  private readonly assertPermission?: ClaudeBridgeManagerOptions["assertPermission"]
  private readonly cancelPermission?: ClaudeBridgeManagerOptions["cancelPermission"]
  /** @internal */
  readonly activeProcs = new Set<ChildProcess>()
  /** @internal */
  readonly procTeardown = new WeakMap<ChildProcess, (reason: "interrupted" | "disposed") => void>()
  private disposed = false

  constructor(options?: ClaudeBridgeManagerOptions) {
    this.cwd = options?.cwd ?? process.cwd()
    this.homeDir = options?.homeDir
    this.env = options?.env
    this.platform = options?.platform
    this.maxHandoffChars = options?.maxHandoffChars ?? DEFAULT_HANDOFF_MAX_CHARS
    this.resultGraceMs = options?.resultGraceMs ?? RESULT_GRACE_MS
    this.backgroundSilenceMs = options?.backgroundSilenceMs ?? BACKGROUND_SILENCE_MS
    this.silenceStopMs = Math.max(this.backgroundSilenceMs, options?.silenceStopMs ?? SILENCE_STOP_MS)
    this.idleCloseMs = options?.idleCloseMs ?? IDLE_CLOSE_MS
    this.parkedIdleMs = options?.parkedIdleMs ?? PARKED_IDLE_MS
    this.parkedSettleMs = options?.parkedSettleMs ?? PARKED_SETTLE_MS
    this.wakeSession = options?.wakeSession
    this.compactSession = options?.compactSession
    this.followAskMs = options?.followAskMs ?? FOLLOW_ASK_MS
    this.parentOf = options?.parentOf
    this.readSessionContext = options?.readSessionContext
    this.historyReadMs = options?.historyReadMs ?? HISTORY_READ_MS
    this.compactWaitMs = options?.compactWaitMs ?? COMPACTION_WAIT_MS
    this.steerWaitMs = options?.steerWaitMs ?? STEER_NATIVE_WAIT_MS
    this.steerAttachMs = options?.steerAttachMs ?? STEER_ATTACH_MS
    this.relayNativeWaitMs = options?.relayNativeWaitMs ?? RELAY_NATIVE_WAIT_MS
    this.onRateLimit = options?.onRateLimit
    this.onActivity = options?.onActivity
    this.assertPermission = options?.assertPermission
    this.cancelPermission = options?.cancelPermission
    this.relay = new McpRelayServer({
      getTools: (key) => this.relayToolsFor(key),
      callTool: (key, toolName, args, signal) => this.handleRelayCall(key, toolName, args, signal),
      preToolUse: (key, body) => {
        const profile = this.profiles.get(key.slice(0, key.indexOf("|")))
        const claudeSessionId = profile ? this.getStoredClaudeSessionId(profile.id, relayKeySessionID(key)) : null
        return sendMessageVerdict(body, claudeSessionId, (path) => (profile ? readTranscript(path, profile.configDir, claudeSessionId) : undefined))
      },
    })
    this.spawnFn = options?.spawnFn
    this.execFileFn = options?.execFileFn
    this.resolveBinaryFn = options?.resolveBinaryFn
    this.explicitClaudePath = options?.claudePath

    const effective = resolveEffectiveProfiles({
      homeDir: options?.homeDir,
      env: options?.env,
      registryPath: options?.registryPath,
      optionProfiles: options?.profiles,
      autoCompactWindow: options?.autoCompactWindow,
      platform: options?.platform,
    })

    this.registryPath = effective.registryPath
    this.effectiveClaudePath = this.explicitClaudePath ?? effective.registry.claudePath
    this.replaceProfiles(effective.profiles, effective.metadataById)
  }

  getRegistryPath(): string {
    return this.registryPath
  }

  getClaudePath(): string | undefined {
    return this.effectiveClaudePath
  }

  setClaudePath(claudePath?: string): void {
    this.effectiveClaudePath = this.explicitClaudePath ?? claudePath
  }

  getProfiles(): readonly ClaudeProfileInfo[] {
    return this.profileList
  }

  getProfile(profileId: string): ClaudeProfileInfo | undefined {
    return this.profiles.get(profileId)
  }

  getProfileMetadata(profileId: string): ClaudeProfileMetadata | undefined {
    return this.metadataById.get(profileId)
  }

  getEnrichedProfiles(authLookup?: ProfileAuthLookup): ClaudeProfileInfo[] {
    const resolveAuth = (profileId: string): ClaudeProfileAuthInfo | undefined => {
      if (!authLookup) return undefined
      if (typeof authLookup === "function") return authLookup(profileId)
      if (authLookup instanceof Map) return authLookup.get(profileId)
      return (authLookup as Readonly<Record<string, ClaudeProfileAuthInfo | undefined>>)[profileId]
    }

    return this.profileList.map((profile) => {
      const meta = this.metadataById.get(profile.id)
      const auth = resolveAuth(profile.id)
      return {
        ...profile,
        ...(meta ? { source: meta.source, removable: meta.removable } : {}),
        ...(auth ? { auth } : {}),
      }
    })
  }

  hasProfile(profileId: string): boolean {
    return this.profiles.has(profileId)
  }

  replaceProfiles(
    nextProfiles: readonly ClaudeProfileInfo[],
    metadataById?: Readonly<Record<string, ClaudeProfileMetadata>>,
  ): void {
    const nextIds = new Set(nextProfiles.map((p) => p.id))
    for (const existingId of [...this.profiles.keys()]) {
      if (!nextIds.has(existingId)) {
        this.disposeProfile(existingId)
      }
    }

    const rebuilt: ClaudeProfileInfo[] = []
    const seen = new Set<string>()
    for (const profile of nextProfiles) {
      if (seen.has(profile.id)) continue
      seen.add(profile.id)

      const prev = this.profiles.get(profile.id)
      if (prev && prev.configDir !== profile.configDir) {
        this.disposeProfileSessionsAndProcs(profile.id)
        this.rateLimits.delete(profile.id)
        this.sessionMaps.set(profile.id, loadSessionMap(profile.configDir))
        this.sessionSettings.set(profile.id, loadSessionSettings(profile.configDir))
      } else if (!this.sessionMaps.has(profile.id)) {
        this.sessionMaps.set(profile.id, loadSessionMap(profile.configDir))
        this.sessionSettings.set(profile.id, loadSessionSettings(profile.configDir))
      }

      this.profiles.set(profile.id, profile)
      rebuilt.push(profile)

      const prefix = `${profile.id}\0`
      for (const [key, session] of this.sessions.entries()) {
        if (key.startsWith(prefix)) {
          session.profile = profile
        }
      }

      if (metadataById !== undefined) {
        const meta = metadataById[profile.id]
        if (meta) {
          this.metadataById.set(profile.id, meta)
        } else {
          this.metadataById.delete(profile.id)
        }
      }
    }

    this.profileList = rebuilt
  }

  private disposeProfileSessionsAndProcs(profileId: string): void {
    // Relay state is keyed "<profileId>|<sessionID>": none of it may outlive the profile (a
    // profile added later under the same id is another account).
    const relayPrefix = `${profileId}|`
    for (const key of [...this.relayTurns.keys()]) {
      if (key.startsWith(relayPrefix)) this.abandonRelayTurn(key, "The Claude profile was removed or changed.", "disposed")
    }
    this.relay.revokeWhere((key) => key.startsWith(relayPrefix))
    for (const map of [this.toolSnapshots, this.openToolUses, this.toolUseWaiters]) {
      for (const key of [...map.keys()]) if (key.startsWith(relayPrefix)) map.delete(key)
    }
    for (const set of [this.approvalKeys, this.browserKeys]) for (const key of [...set]) if (key.startsWith(relayPrefix)) set.delete(key)
    for (const key of [...this.activity.keys(), ...this.activityEmits.keys()]) if (key.startsWith(relayPrefix)) this.clearActivity(key)
    const old = this.profiles.get(profileId)
    if (old) removeAllRelayMcpConfigs(old.configDir)

    const prefix = `${profileId}\0`
    for (const [key, session] of [...this.sessions.entries()]) {
      if (!key.startsWith(prefix)) continue
      session.starting?.abort()
      if (session.activeProc) {
        const proc = session.activeProc
        session.activeProc = undefined
        this.activeProcs.delete(proc)
        const teardown = this.procTeardown.get(proc)
        if (teardown) {
          teardown("disposed")
        } else {
          this.killProc(proc)
        }
      }
      this.sessions.delete(key)
    }
  }

  disposeProfile(profileId: string): void {
    this.disposeProfileSessionsAndProcs(profileId)
    this.sessionMaps.delete(profileId)
    this.sessionSettings.delete(profileId)
    this.profiles.delete(profileId)
    this.metadataById.delete(profileId)
    // A profile added later under the same id is another account: no stale quota.
    this.rateLimits.delete(profileId)
    this.profileList = this.profileList.filter((p) => p.id !== profileId)
  }

  private requireProfile(profileId: string): ClaudeProfileInfo {
    const profile = this.profiles.get(profileId)
    if (!profile) {
      throw new Error(`Unknown Claude profile: ${profileId}`)
    }
    return profile
  }

  private sessionKey(profileId: string, sessionID: string): string {
    return `${profileId}\0${sessionID}`
  }

  private getOrCreateSession(sessionID: string, profile: ClaudeProfileInfo): ManagedSession {
    const key = this.sessionKey(profile.id, sessionID)
    let session = this.sessions.get(key)
    if (!session) {
      session = {
        sessionID,
        profile,
        mode: "auto",
        modeExplicit: false,
        chrome: false,
        codeMode: true,
        lastError: null,
        generation: 0,
      }
      this.sessions.set(key, session)
      this.refreshSessionSettings(session)
      // A chat this profile has never seen follows the chat defaults until it is first used
      // (lockChatDefaults); then they're stored, so later default changes leave it alone. Older
      // chats keep their stored (or historical) settings.
      if (!this.sessionSettings.get(profile.id)?.[sessionID] && !this.getStoredClaudeSessionId(profile.id, sessionID)) {
        session.defaultsPending = true
        session.codeMode = this.chatDefaults.codeMode
        session.mode = this.chatDefaults.mode
      }
    } else {
      session.profile = profile
    }
    return session
  }

  private getSessionMap(profileId: string): Record<string, string> {
    let map = this.sessionMaps.get(profileId)
    if (!map) {
      map = {}
      this.sessionMaps.set(profileId, map)
    }
    return map
  }

  /**
   * The thread's Claude session, read from the profile's file: another plugin instance (another
   * OpenCode location) may have handed the thread off or reset it since this one last looked.
   */
  private getStoredClaudeSessionId(profileId: string, sessionID: string): string | null {
    const profile = this.profiles.get(profileId)
    const map = profile ? loadSessionMap(profile.configDir) : this.sessionMaps.get(profileId)
    if (profile && map) this.sessionMaps.set(profileId, map)
    const id = map?.[sessionID]
    return typeof id === "string" && id.length > 0 ? id : null
  }

  /** @internal */
  setStoredClaudeSessionId(profile: ClaudeProfileInfo, sessionID: string, claudeSessionId: string): void {
    const map = this.getSessionMap(profile.id)
    // Every stream line carries the id: only a change is written (the map was read this turn).
    if (map[sessionID] === claudeSessionId) return
    map[sessionID] = claudeSessionId
    updateJsonFile(profile.configDir, SESSION_STORE_FILENAME, (onDisk) => {
      onDisk[sessionID] = claudeSessionId
    })
  }

  /** False when the on-disk entry could not be removed (the next turn would still resume it). */
  private clearStoredClaudeSessionId(profile: ClaudeProfileInfo, sessionID: string): boolean {
    delete this.getSessionMap(profile.id)[sessionID]
    // Always on disk too: this instance may never have loaded the entry another one wrote.
    return updateJsonFile(profile.configDir, SESSION_STORE_FILENAME, (onDisk) => {
      if (!(sessionID in onDisk)) return false
      delete onDisk[sessionID]
    })
  }

  /** Changes one thread's settings, field by field, on disk and in memory. */
  /** False when the change couldn't be written (then nothing changes, in memory either). */
  private updateSettings(profile: ClaudeProfileInfo, sessionID: string, change: (entry: StoredSessionSettings) => void): boolean {
    let settings = this.sessionSettings.get(profile.id)
    if (!settings) {
      settings = {}
      this.sessionSettings.set(profile.id, settings)
    }
    const apply = (current: unknown): StoredSessionSettings | undefined => {
      const entry: StoredSessionSettings = { ...normalizeSessionSettings(current) }
      change(entry)
      return entry.chrome === undefined && entry.codeMode === undefined && entry.mode === undefined && !entry.handledCheckpoints?.length &&
        !entry.ownedSummaries?.length
        ? undefined
        : entry
    }
    let next = apply(settings[sessionID])
    const written = updateJsonFile(profile.configDir, SESSION_SETTINGS_FILENAME, (onDisk) => {
      next = apply(onDisk[sessionID])
      // Compared with the disk, not this instance's copy (another one may have changed it).
      if (JSON.stringify(next) === JSON.stringify(onDisk[sessionID])) return false
      if (next) onDisk[sessionID] = next
      else delete onDisk[sessionID]
    })
    if (!written) return false
    if (next) settings[sessionID] = next
    else delete settings[sessionID]
    return true
  }

  /**
   * Re-reads a thread's Chrome and Code Mode settings from the profile's file (another plugin
   * instance, in another OpenCode location, may have changed them).
   */
  private refreshSessionSettings(session: ManagedSession): void {
    const entry = loadSessionSettings(session.profile.configDir)[session.sessionID]
    if (!entry && session.defaultsPending) {
      session.codeMode = this.chatDefaults.codeMode
      session.mode = this.chatDefaults.mode
      session.chrome = false
      return
    }
    if (entry) session.defaultsPending = false
    const settings = this.sessionSettings.get(session.profile.id) ?? {}
    this.sessionSettings.set(session.profile.id, settings)
    if (entry) settings[session.sessionID] = entry
    else delete settings[session.sessionID]
    session.chrome = entry?.chrome ?? false
    session.codeMode = entry?.codeMode !== false
    // Chats from before modes were stored keep their in-memory mode.
    if (entry?.mode) {
      session.mode = entry.mode
      session.modeExplicit = entry.modeExplicit === true
    }
  }

  /** Persists the chat's approval mode (so a reload never falls back to a looser one). */
  private storeMode(profile: ClaudeProfileInfo, sessionID: string, mode: ClaudeApprovalMode, explicit: boolean): boolean {
    return this.updateSettings(profile, sessionID, (entry) => {
      entry.mode = mode
      if (explicit) entry.modeExplicit = true
      else delete entry.modeExplicit
    })
  }

  /**
   * Called by the context hook before it filters OpenCode's tools for a request: a thread that
   * isn't mid-turn re-reads its settings from disk, so the tool filter and the spawn agree.
   * A running or relayed turn keeps the settings it started with.
   */
  syncTurnSettings(profileId: string, sessionID: string): void {
    const profile = this.profiles.get(profileId)
    if (!profile) return
    const session = this.getOrCreateSession(sessionID, profile)
    // A parked turn is between requests: the next one may change settings (and then restart it).
    if (!this.relayTurns.get(relayKey(profileId, sessionID))?.parked &&
        (session.activeProc || this.relayTurns.has(relayKey(profileId, sessionID)))) return
    this.refreshSessionSettings(session)
  }

  /** Persists the thread's OpenCode tools choice (explicitly, so later default changes don't apply). */
  storeCodeMode(profile: ClaudeProfileInfo, sessionID: string, enabled: boolean): boolean {
    return this.updateSettings(profile, sessionID, (entry) => {
      entry.codeMode = enabled
    })
  }

  setBrowserRequestsEnabled(enabled: boolean): void {
    this.browserRequestsEnabled = enabled
  }

  /** What new chats start with (the manage window's defaults); unused new chats follow it. */
  setChatDefaults(defaults: { readonly codeMode: boolean; readonly mode: ClaudeApprovalMode }): void {
    this.chatDefaults = { codeMode: defaults.codeMode, mode: defaults.mode }
    for (const session of this.sessions.values()) {
      if (!session.defaultsPending) continue
      session.codeMode = defaults.codeMode
      session.mode = defaults.mode
    }
  }

  /** A new chat is used (first turn or a picked setting): store the defaults it started with. */
  private lockChatDefaults(session: ManagedSession): void {
    if (!session.defaultsPending) return
    // One write for both; if it fails the chat keeps following the defaults (nothing half-stored).
    const stored = this.updateSettings(session.profile, session.sessionID, (entry) => {
      entry.codeMode = session.codeMode
      entry.mode = session.mode
      delete entry.modeExplicit
    })
    if (stored) session.defaultsPending = false
  }

  /** A setting the user picked couldn't be saved: say so rather than run with something else later. */
  private settingNotSaved(profile: ClaudeProfileInfo): Error {
    return new Error(`Couldn't save this chat's setting in ${profile.name}'s folder; nothing was changed. Try again.`)
  }

  /** Persists the Claude in Chrome toggle; only "on" sessions are stored. */
  storeChrome(profile: ClaudeProfileInfo, sessionID: string, enabled: boolean): boolean {
    return this.updateSettings(profile, sessionID, (entry) => {
      if (enabled) entry.chrome = true
      else delete entry.chrome
    })
  }

  /** True when a completed turn already handed off for this foreign checkpoint (read from disk). */
  isCheckpointHandled(profileId: string, sessionID: string, checkpointId: string): boolean {
    const profile = this.profiles.get(profileId)
    const entry = profile ? loadSessionSettings(profile.configDir)[sessionID] : this.sessionSettings.get(profileId)?.[sessionID]
    return Boolean(entry?.handledCheckpoints?.includes(checkpointId))
  }

  /**
   * Recorded (and persisted) only when the handoff turn completed, so a failed handoff retries.
   * @internal
   */
  markCheckpointHandled(profile: ClaudeProfileInfo, sessionID: string, checkpointId: string): void {
    this.updateSettings(profile, sessionID, (entry) => {
      const handled = (entry.handledCheckpoints ?? []).filter((id) => id !== checkpointId)
      handled.push(checkpointId)
      entry.handledCheckpoints = handled.slice(-MAX_HANDLED_CHECKPOINTS)
    })
  }

  /** The plugin gave this user message (by OpenCode message ID) to Claude Code in this chat. */
  /** A chat's latest prompts as OpenCode received them (the `prompt` hook), by chat. */
  private readonly recordedPrompts = new Map<string, RecordedPrompt[]>()

  /** Remembers a prompt sent in a chat (the latest few): a compaction may keep it only as text. */
  rememberPrompt(sessionID: string, prompt: RecordedPrompt): void {
    const key = sessionID
    const list = (this.recordedPrompts.get(key) ?? []).filter((x) => x.id !== prompt.id)
    list.push(prompt)
    this.recordedPrompts.set(key, list.slice(-MAX_PENDING_IDS))
    while (this.recordedPrompts.size > MAX_SUMMARY_TAILS) this.recordedPrompts.delete(this.recordedPrompts.keys().next().value as string)
  }

  /**
   * The user messages a request to this profile carries after its last reply (the context hook
   * sees their IDs; the model call doesn't): Claude is given them from here on.
   */
  noteDelivered(profileId: string, sessionID: string, messageIds: readonly string[]): void {
    const profile = this.profiles.get(profileId)
    if (!profile || !messageIds.length) return
    const delivered = (this.getOrCreateSession(sessionID, profile).deliveredUsers ??= new Set())
    for (const id of messageIds) {
      delivered.delete(id)
      delivered.add(id)
    }
    while (delivered.size > MAX_DELIVERED_USERS) delivered.delete(delivered.values().next().value as string)
  }

  /** This process's copy of the delivery record (the file is the shared one; a failed write keeps this). */
  private readonly givenIds = new Map<string, Set<string>>()

  /**
   * The OpenCode user messages this chat handed to Claude Code (a turn's prompt, a message sent
   * into a running turn, a follow-up). Unlike `deliveredUsers` (what a request carried, even when
   * the plugin answered it locally), it is written when the text goes to Claude Code, and kept on
   * disk: after a restart, the next turn still knows what Claude hasn't had.
   */
  givenToClaude(profileId: string, sessionID: string): ReadonlySet<string> {
    const key = this.sessionKey(profileId, sessionID)
    const ids = new Set(this.givenIds.get(key) ?? [])
    const profile = this.profiles.get(profileId)
    if (profile) {
      try {
        const parsed = JSON.parse(readFileSync(join(profile.configDir, DELIVERED_FILENAME), "utf8"))
        const stored = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed[sessionID] : undefined
        if (Array.isArray(stored)) for (const id of stored) if (typeof id === "string") ids.add(id)
      } catch {}
    }
    return ids
  }

  /** @internal Records user messages as handed to Claude Code (see givenToClaude). */
  markGivenToClaude(profileId: string, sessionID: string, messageIds: readonly (string | undefined)[]): void {
    const fresh = [...new Set(messageIds.filter((id): id is string => typeof id === "string" && id.length > 0))]
    if (!fresh.length) return
    const key = this.sessionKey(profileId, sessionID)
    const mine = this.givenIds.get(key) ?? new Set<string>()
    for (const id of fresh) {
      mine.delete(id)
      mine.add(id)
    }
    while (mine.size > MAX_GIVEN_IDS) mine.delete(mine.values().next().value as string)
    this.givenIds.set(key, mine)
    const unsent = this.sessions.get(key)?.unsentMessages
    for (const id of fresh) unsent?.delete(id)
    const profile = this.profiles.get(profileId)
    if (!profile) return
    updateJsonFile(profile.configDir, DELIVERED_FILENAME, (onDisk) => {
      const current: string[] = Array.isArray(onDisk[sessionID]) ? onDisk[sessionID].filter((id: unknown) => typeof id === "string") : []
      // Re-added last, so the least recently used chats are the ones dropped.
      delete onDisk[sessionID]
      onDisk[sessionID] = [...current.filter((id) => !fresh.includes(id)), ...fresh].slice(-MAX_GIVEN_IDS)
      const chats = Object.keys(onDisk)
      for (const chat of chats.slice(0, Math.max(0, chats.length - MAX_GIVEN_CHATS))) delete onDisk[chat]
    })
  }

  /** A deleted chat: its delivery record goes too. */
  private forgetGiven(profile: ClaudeProfileInfo, sessionID: string): void {
    this.givenIds.delete(this.sessionKey(profile.id, sessionID))
    updateJsonFile(profile.configDir, DELIVERED_FILENAME, (onDisk) => {
      if (!(sessionID in onDisk)) return false
      delete onDisk[sessionID]
    })
  }

  wasDelivered(profileId: string, sessionID: string, messageId: string): boolean {
    const session = this.sessions.get(this.sessionKey(profileId, sessionID))
    return Boolean(session?.deliveredUsers?.has(messageId) || session?.steeredMessages?.has(messageId))
  }

  checkpointOwner(profileId: string, sessionID: string): { profileId: string; claudeSessionId: string } | undefined {
    const claudeSessionId = this.sessionMaps.get(profileId)?.[sessionID]
    return claudeSessionId ? { profileId, claudeSessionId } : undefined
  }

  /**
   * Compaction hook: records a summary this profile made as its own (see ownedSummaries). Harmless
   * for summaries OpenCode precomputes and never applies: only an applied one is ever looked up.
   */
  rememberOwnedSummary(
    profileId: string,
    sessionID: string,
    summary: string,
    claudeSessionId: string,
    pending: readonly string[] = [],
    tail: readonly any[] = [],
  ): void {
    const profile = this.profiles.get(profileId)
    // Too many messages since Claude's last reply: never recorded rather than recorded in part.
    if (!profile || tail.length > MAX_PENDING_IDS || pending.length > MAX_PENDING_IDS) return
    const hash = summaryHash(summary)
    const tailIds = tail.map((message) => String(typeof message.id === "string" ? message.id : taggedUserId(message)))
    // The messages themselves stay in memory only: the request after a compaction comes at once.
    const key = `${profileId}\u0000${sessionID}\u0000${hash}`
    this.summaryTails.delete(key)
    if (tail.length) this.summaryTails.set(key, tail.map((message) => ({ ...message })))
    while (this.summaryTails.size > MAX_SUMMARY_TAILS) this.summaryTails.delete(this.summaryTails.keys().next().value as string)
    this.updateSettings(profile, sessionID, (entry) => {
      const owned = (entry.ownedSummaries ?? []).filter((x) => x.hash !== hash)
      owned.push({ hash, claudeSessionId, ...(pending.length ? { pending: [...pending] } : {}), ...(tailIds.length ? { tail: tailIds } : {}) })
      entry.ownedSummaries = owned.slice(-MAX_OWNED_SUMMARIES)
    })
  }

  /** A reset or a deleted chat: its summaries are no longer Claude's own. */
  private forgetOwnedSummaries(profile: ClaudeProfileInfo, sessionID: string): void {
    const prefix = `${profile.id}\u0000${sessionID}\u0000`
    for (const key of [...this.summaryTails.keys()]) if (key.startsWith(prefix)) this.summaryTails.delete(key)
    if (loadSessionSettings(profile.configDir)[sessionID]?.ownedSummaries?.length) {
      this.updateSettings(profile, sessionID, (entry) => {
        delete entry.ownedSummaries
      })
    }
  }

  /** This profile's record of a summary it made as its own, if any. */
  private ownedSummaryRecord(profileId: string, sessionID: string, summary: string): { claudeSessionId: string; pending?: string[]; tail?: string[] } | undefined {
    const profile = this.profiles.get(profileId)
    const entry = profile ? loadSessionSettings(profile.configDir)[sessionID] : this.sessionSettings.get(profileId)?.[sessionID]
    const hash = summaryHash(summary)
    return entry?.ownedSummaries?.findLast((x) => x.hash === hash)
  }

  /**
   * The checkpoint in a request carries no ownership of this plugin (the compaction hook can't give
   * it when the new message is still to come, and some hosts replay only the text): restore it from
   * the plugin's own record of the summaries it made, else from the stored compaction event.
   */
  restoreCheckpointMetadata(sessionID: string, messages: any[], profileId?: string): Promise<void> | undefined {
    const index = messages.findLastIndex(isCheckpointMessage)
    if (index < 0) return
    const checkpoint = messages[index]
    if (checkpoint.metadata?.[CLAUDE_COMPACTION_METADATA_KEY]) return
    const text = plainMessageText(checkpoint)
    const summary = checkpointSummaryText(text)
    const record = profileId ? this.ownedSummaryRecord(profileId, sessionID, summary) : undefined
    let claudeSessionId: string | undefined
    if (profileId && record) {
      // The user messages since Claude's last reply when the summary was made. OpenCode folds them
      // into the checkpoint's recent context as text, so normally none follows it here: they are
      // put back after it, so this request gives Claude what it hasn't had, as without the
      // compaction. Some of them only inside the summary would hide them from Claude: foreign.
      const rest = messages.slice(index + 1).filter((message) => message?.role === "user" || message?.role === "assistant")
      const tailIds = record.tail ?? []
      const kept = this.summaryTails.get(`${profileId}\u0000${sessionID}\u0000${summaryHash(summary)}`)
      const keepID = typeof checkpoint.metadata?.keepID === "string" ? checkpoint.metadata.keepID : undefined
      if (rest.length === 0 && keepID !== undefined && !tailIds.includes(keepID)) {
        // OpenCode kept recent messages verbatim from keepID, which the summary request never had:
        // the recorded messages are stale (an old message already answered there). What is still
        // to be answered: the prompts Claude wasn't given, checked against the kept stretch's text.
        const tail = keptTailFromPrompts(checkpointRecent(checkpoint, text), this.recordedPrompts.get(sessionID) ?? [],
          record.pending ?? [], (id) => this.wasDelivered(profileId, sessionID, id))
        if (tail) {
          messages.splice(index + 1, 0, ...tail)
          claudeSessionId = record.claudeSessionId
        }
      } else if (rest.length === 0) {
        // The request right after the compaction: nothing follows the checkpoint yet.
        if (tailIds.length === 0) {
          claudeSessionId = record.claudeSessionId
        } else if (kept?.length === tailIds.length) {
          messages.splice(index + 1, 0, ...kept.map((message) => ({ ...message })))
          claudeSessionId = record.claudeSessionId
        }
      } else if (
        // A later request: Claude answered after the checkpoint (it had the tail), or the tail
        // follows it as it would without the compaction.
        rest.some((message, i) => message.role === "assistant" && hasProfileMarker(message, profileId) && !isWakeReport(rest, i)) ||
        tailIds.every((id) => rest.some((message) => (typeof message.id === "string" ? message.id : taggedUserId(message)) === id))
      ) {
        claudeSessionId = record.claudeSessionId
      }
    }
    // No proof from this process's records (a restart since, or OpenCode applied a summary it made
    // earlier): the compaction hook kept on the checkpoint that only Claude's own turns were
    // summarized, and what Claude hadn't been given, which the next turn sends. So Claude keeps its
    // session, rather than a new one starting from the digest.
    if (profileId && !claudeSessionId) claudeSessionId = this.recordedOwner(profileId, sessionID, checkpoint.metadata)
    if (profileId && claudeSessionId) {
      messages[index] = {
        ...checkpoint,
        metadata: {
          ...checkpoint.metadata,
          [CLAUDE_COMPACTION_METADATA_KEY]: { profileId, claudeSessionId, checkpointId: checkpoint.id ?? `summary-${summaryHash(summary)}` },
        },
      }
      return
    }
    const readContext = this.readSessionContext
    if (!readContext) return
    return readWithin(() => readContext(sessionID), this.historyReadMs).then((stored) => {
      const applied = (stored as readonly any[] | undefined)?.findLast((message) =>
        message?.type === "compaction" && message.status === "completed",
      )
      if (!applied?.id || typeof applied.summary !== "string" || applied.summary.trim() !== summary) return
      // An owner from before a reset (another Claude session since) is no longer this chat's.
      const marked = applied.metadata?.[CLAUDE_COMPACTION_METADATA_KEY]
      const current = profileId ? this.getStoredClaudeSessionId(profileId, sessionID) : null
      const owner = marked && (!current || marked.claudeSessionId === current) ? marked : undefined
      const recorded = profileId ? this.recordedOwner(profileId, sessionID, applied.metadata) : undefined
      if (!owner && !recorded) return
      messages[index] = {
        ...checkpoint,
        metadata: {
          ...checkpoint.metadata,
          ...(applied.metadata?.[CLAUDE_UNDELIVERED_METADATA_KEY] ? { [CLAUDE_UNDELIVERED_METADATA_KEY]: applied.metadata[CLAUDE_UNDELIVERED_METADATA_KEY] } : {}),
          [CLAUDE_COMPACTION_METADATA_KEY]: owner
            ? { ...owner, checkpointId: applied.id }
            : { profileId, claudeSessionId: recorded, checkpointId: applied.id },
        },
      }
    })
  }

  /**
   * What OpenCode compacted the chat for (a wake-up, a subagent's result) is folded into the
   * checkpoint, and Claude was then sent the whole checkpoint as its message. Put back after it,
   * Claude gets just that. A wake-up alone is the wake-up's request again: it shows what Claude Code
   * did, without a new turn. Messages only when they are known for certain.
   */
  restoreFoldedTail(profileId: string, sessionID: string, messages: any[]): void {
    const checkpoint = messages.findLast((message) => message?.role !== "system")
    if (!checkpoint || !isCheckpointMessage(checkpoint)) return
    const recent = checkpointRecent(checkpoint, plainMessageText(checkpoint))
    const entries = recentEntries(recent ?? "")
    const trailing = entries.slice(entries.findLastIndex((entry) => entry.role === "assistant") + 1)
    if (trailing.length > 0 && trailing.every((entry) => isWakeText(entry.text))) {
      return void messages.push({ role: "user", content: [{ type: "text", text: trailing.at(-1)!.text }] })
    }
    if (checkpoint.metadata?.[CLAUDE_COMPACTION_METADATA_KEY]?.profileId !== profileId) return
    messages.push(...keptTailFromPrompts(recent, this.recordedPrompts.get(sessionID) ?? [], [], (id) => this.wasDelivered(profileId, sessionID, id)) ?? [])
  }

  /**
   * Compaction hook: what the checkpoint keeps (CLAUDE_UNDELIVERED_METADATA_KEY) when only Claude's
   * own turns are summarized: this chat's Claude session, and the messages Claude Code hasn't been
   * given. Undefined when another model answered since Claude's last reply, an earlier foreign
   * checkpoint wasn't handed off yet, or the chat has no Claude session.
   */
  undeliveredCheckpointRecord(profileId: string, sessionID: string, messages: readonly any[]):
    { profileId: string; claudeSessionId: string; messages: UndeliveredMessage[] } | undefined {
    const claudeSessionId = this.getStoredClaudeSessionId(profileId, sessionID)
    if (!claudeSessionId || hasUnseenForeignAssistantHistory(messages as any, profileId)) return undefined
    // An earlier checkpoint is Claude's own when this hook recorded it so (in OpenCode's record of it).
    const previous = messages.findLast(isCheckpointMessage)
    const foreign = previous && this.recordedOwner(profileId, sessionID, previous.metadata) ? undefined : findForeignCheckpoint(messages, profileId)
    if (foreign && !this.isCheckpointHandled(profileId, sessionID, foreign.replace(/[^A-Za-z0-9_-]/g, "_"))) return undefined
    const given = this.givenToClaude(profileId, sessionID)
    const steered = this.sessions.get(this.sessionKey(profileId, sessionID))?.steeredMessages
    const isGiven = (id: string) => given.has(id) || Boolean(steered?.has(id))
    const pending = undeliveredForClaude(messages, profileId, isGiven)
    // A compaction after an earlier one: what that one kept and Claude still hasn't had carries over.
    const earlier = checkpointUndelivered(messages.findLast(isCheckpointMessage), profileId, claudeSessionId).filter((entry) => !isGiven(entry.id))
    const kept = undeliveredRecord(pending, earlier)
    return kept ? { profileId, claudeSessionId, messages: kept } : undefined
  }

  /**
   * The Claude session a checkpoint's compaction hook recorded as the only one summarized (see
   * CLAUDE_UNDELIVERED_METADATA_KEY), when it is still this chat's: a reset or another session since
   * makes it foreign.
   */
  private recordedOwner(profileId: string, sessionID: string, metadata: any): string | undefined {
    const record = metadata?.[CLAUDE_UNDELIVERED_METADATA_KEY]
    if (record?.profileId !== profileId || typeof record.claudeSessionId !== "string" || !record.claudeSessionId) return undefined
    return record.claudeSessionId === this.getStoredClaudeSessionId(profileId, sessionID) ? record.claudeSessionId : undefined
  }

  /**
   * Claude Code compacted this chat's conversation since OpenCode applied the checkpoint `prompt`
   * starts from: the next turn doesn't ask for it again.
   */
  noteCompacted(profile: ClaudeProfileInfo, sessionID: string, session: ManagedSession, prompt: LanguageModelV3Prompt): void {
    const checkpoint = checkpointAnnotation(prompt, "own")
    const claudeSessionId = this.getStoredClaudeSessionId(profile.id, sessionID)
    if (!checkpoint || !claudeSessionId || session.attemptedCheckpoint === checkpoint ||
        !checkpoint.startsWith(`${checkpointSessionKey(sessionID, claudeSessionId)}.`)) return
    const path = checkpointPath(profile, sessionID, claudeSessionId)
    session.attemptedCheckpoint = checkpoint
    session.compactWrite = (session.compactWrite ?? Promise.resolve()).then(() => saveCompactedCheckpoint(path, checkpoint))
  }

  /** Claude Code compacted by itself: OpenCode's copy of the chat follows, at its next step boundary. */
  followCompaction(profile: ClaudeProfileInfo, sessionID: string, session: ManagedSession): void {
    if (!this.compactSession) return
    const claudeSessionId = this.getStoredClaudeSessionId(profile.id, sessionID)
    const path = claudeSessionId ? followingPath(profile, sessionID, claudeSessionId) : undefined
    const before = session.followingCompaction
    const asked: NonNullable<ManagedSession["followingCompaction"]> = { state: "asked", path }
    session.followingCompaction = asked
    const fail = () => {
      if (asked.state !== "asked") return
      asked.state = "failed"
      if (session.followingCompaction !== asked) return
      // The one before it may still be coming.
      session.followingCompaction = before?.state === "failed" ? undefined : before
      this.keepFollowing(session)
    }
    const timer = setTimeout(fail, this.followAskMs)
    timer.unref?.()
    void this.compactSession(sessionID).then(() => {
      clearTimeout(timer)
      if (asked.state !== "asked") return
      asked.state = "admitted"
      if (session.followingCompaction === asked) this.keepFollowing(session)
    }, () => {
      clearTimeout(timer)
      fail()
    })
  }

  /** For a restart before its checkpoint comes. Not once this plugin instance ended: the next one may have had it. */
  private keepFollowing(session: ManagedSession): void {
    const { state, path } = session.followingCompaction ?? {}
    if (state !== "admitted" || !path || this.disposed) return
    session.compactWrite = (session.compactWrite ?? Promise.resolve()).then(() => saveCompactedCheckpoint(path, "admitted"))
  }

  /** OpenCode's compaction after Claude Code's own was applied, or isn't coming any more. */
  endFollowing(session: ManagedSession): void {
    const path = session.followingCompaction?.path
    session.followingCompaction = undefined
    if (path) session.compactWrite = (session.compactWrite ?? Promise.resolve()).then(() => rm(path, { force: true }).catch(() => {}))
  }

  /** The first request of a chat in this process: one may have been on its way when the last process ended. */
  private async readFollowing(profile: ClaudeProfileInfo, sessionID: string, session: ManagedSession, claudeSessionId: string, signal?: AbortSignal): Promise<void> {
    if (session.followingRead) return
    const path = followingPath(profile, sessionID, claudeSessionId)
    const found = await readWithin(() => readFile(path, { encoding: "utf8", signal }), this.historyReadMs, signal)
    // Stopped meanwhile: the next request looks again.
    if (signal?.aborted) return
    session.followingRead = true
    if (found === "admitted" && !session.followingCompaction) session.followingCompaction = { state: "admitted", path }
  }

  /** Keeps the summary Claude Code wrote as it compacted, for other models (see addClaudeSummary). */
  keepClaudeSummary(profile: ClaudeProfileInfo, sessionID: string, session: ManagedSession, content: unknown): void {
    const text = claudeSummaryText(content)
    const claudeSessionId = this.getStoredClaudeSessionId(profile.id, sessionID)
    if (!text || !claudeSessionId) return
    const path = claudeSummaryPath(profile, sessionID, claudeSessionId)
    session.compactWrite = (session.compactWrite ?? Promise.resolve()).then(() => saveCompactedCheckpoint(path, text))
  }

  /**
   * Another model reads a checkpoint of this plugin's: Claude Code's own summary goes in front of the
   * digest. OpenCode often makes the digest before Claude Code compacts, so it can't be in there. It
   * comes first because a handoff that is too long is cut at the end of the checkpoint's summary.
   * Only the summary of the Claude session the checkpoint is of: another profile may have worked here too.
   */
  addClaudeSummary(sessionID: string, messages: any[], readerId: string): Promise<void> | undefined {
    const index = messages.findLastIndex(isCheckpointMessage)
    const checkpoint = messages[index]
    if (!checkpoint || checkpoint.metadata?.[CLAUDE_COMPACTION_METADATA_KEY]?.profileId === readerId) return
    const digest = checkpointSummaryText(plainMessageText(checkpoint))
    if (!digest.includes(COMPACTION_NOTE)) return
    return this.claudeSummaryOf(sessionID, digest, checkpoint.metadata).then((summary) => {
      if (!summary) return
      const { content } = checkpoint
      const at = Array.isArray(content) ? content.findIndex((part: any) => part?.type === "text" && part.text?.includes("<summary>")) : -1
      if (typeof content === "string") messages[index] = { ...checkpoint, content: withClaudeSummary(content, summary) }
      else if (at >= 0) messages[index] = { ...checkpoint, content: content.with(at, { ...content[at], text: withClaudeSummary(content[at].text, summary) }) }
    })
  }

  private async claudeSummaryOf(sessionID: string, digest: string, metadata: any): Promise<string | undefined> {
    const marked = metadata?.[CLAUDE_COMPACTION_METADATA_KEY] ?? metadata?.[CLAUDE_UNDELIVERED_METADATA_KEY]
    for (const profile of this.profileList) {
      // Two profiles can have made the same digest: who the checkpoint says it is of counts first.
      const claudeSessionId = marked?.profileId
        ? (marked.profileId === profile.id ? marked.claudeSessionId : undefined)
        : this.ownedSummaryRecord(profile.id, sessionID, digest)?.claudeSessionId
      if (typeof claudeSessionId !== "string") continue
      await this.sessions.get(this.sessionKey(profile.id, sessionID))?.compactWrite
      return readFile(claudeSummaryPath(profile, sessionID, claudeSessionId), "utf8").catch(() => undefined)
    }
    return undefined
  }

  annotateOwnedCheckpoint(profileId: string, sessionID: string, messages: any[]): void {
    const index = messages.findLastIndex(isCheckpointMessage)
    if (index < 0) return
    const message = messages[index]
    const owner = message.metadata?.[CLAUDE_COMPACTION_METADATA_KEY]
    const checkpointId = owner?.checkpointId ?? message.id
    if (owner?.profileId !== profileId || typeof owner.claudeSessionId !== "string" || !checkpointId) return
    const id = `${checkpointSessionKey(sessionID, owner.claudeSessionId)}.${createHash("sha256").update(String(checkpointId)).digest("hex")}`
    const content = Array.isArray(message.content) ? message.content : [{ type: "text", text: message.content }]
    messages[index] = { ...message, content: [...content, { type: "text", text: `\n<!-- claude-own-checkpoint:${id} -->` }] }
  }

  /** Removes all of a thread's stored settings. */
  private clearSettings(profile: ClaudeProfileInfo, sessionID: string): void {
    this.updateSettings(profile, sessionID, (entry) => {
      delete entry.chrome
      delete entry.codeMode
      delete entry.mode
      delete entry.modeExplicit
      delete entry.handledCheckpoints
      delete entry.ownedSummaries
    })
  }
  /**
   * Spawns `claude` with `args`. The prompt goes over stdin (`stdinText`), never on the command
   * line: argv is visible to other processes and, through a `.cmd` wrapper, parsed by cmd.exe.
   * @internal
   */
  spawnClaude(
    args: readonly string[],
    env: NodeJS.ProcessEnv,
    stdinText?: string,
    keepInputOpen = false,
    /** Called once `stdinText` is handed to the pipe (not on a write error). */
    onWritten?: () => void,
  ): ChildProcess {
    const stdio: ["pipe" | "ignore", "pipe", "pipe"] = [stdinText === undefined ? "ignore" : "pipe", "pipe", "pipe"]
    const feed = (child: ChildProcess): ChildProcess => {
      if (stdinText !== undefined && child.stdin) {
        child.stdin.on("error", () => {})
        // Streaming input stays open until the caller ends it (see the turn's closeInput).
        const written = (err?: Error | null) => { if (!err) onWritten?.() }
        if (keepInputOpen) child.stdin.write(stdinText, "utf8", written)
        else child.stdin.end(stdinText, "utf8", written)
      }
      return child
    }
    if (this.spawnFn && !this.effectiveClaudePath && !this.resolveBinaryFn) {
      return feed(
        this.spawnFn("claude", [...args], {
          cwd: this.cwd,
          env,
          stdio,
          windowsHide: true,
        }),
      )
    }

    // Finding the binary scans PATH and standard locations synchronously (tens of ms): do it
    // once per configured path, again only after a launch fails.
    const cacheKey = this.effectiveClaudePath ?? ""
    let resolved = this.resolvedBinary?.key === cacheKey ? this.resolvedBinary.value : undefined
    if (!resolved) {
      const resolveFn = this.resolveBinaryFn ?? resolveClaudeBinary
      resolved = resolveFn({
        claudePath: this.effectiveClaudePath,
        env: this.env,
        platform: this.platform,
        homeDir: this.homeDir,
      })
      if (resolved.kind !== "fallback") this.resolvedBinary = { key: cacheKey, value: resolved }
    }

    let child: ChildProcess
    try {
      child = spawnResolvedClaude(
        resolved,
        args,
        {
          cwd: this.cwd,
          env,
          stdio,
          windowsHide: true,
        },
        this.spawnFn,
      )
    } catch (err) {
      this.resolvedBinary = undefined
      throw err
    }
    child.once?.("error", () => {
      this.resolvedBinary = undefined
    })
    return feed(child)
  }

  /** @internal */
  killProc(proc: ChildProcess): void {
    killProcessTree(proc, this.execFileFn ?? childProcess.execFile, this.platform ?? process.platform)
  }

  /**
   * Whether the chat is a subagent's. Its parent counts it finished when a turn ends, so such a
   * turn waits for its background work, and Stop ends that work too. Unknown (no way to ask, or
   * the lookup failed): treated as a normal chat, not remembered.
   */
  isSubagentSession(sessionID: string): boolean | Promise<boolean> {
    const known = this.subagentChats.get(sessionID)
    if (known !== undefined) return known
    const parentOf = this.parentOf
    if (!parentOf) return false
    return (async () => {
      try {
        const subagent = Boolean(await parentOf(sessionID))
        this.subagentChats.set(sessionID, subagent)
        return subagent
      } catch {
        return false
      }
    })()
  }

  hasSession(sessionID: string): boolean {
    for (const profile of this.profileList) {
      if (this.sessions.has(this.sessionKey(profile.id, sessionID))) return true
      if (this.getStoredClaudeSessionId(profile.id, sessionID)) return true
      if (this.sessionSettings.get(profile.id)?.[sessionID]) return true
    }
    return false
  }

  getState(sessionID: string, profileId: string): ClaudeSessionState {
    const profile = this.requireProfile(profileId)
    const session = this.getOrCreateSession(sessionID, profile)
    const claudeSessionId = this.getStoredClaudeSessionId(profile.id, sessionID)
    const busy = Boolean(session.activeProc) && !this.relayTurns.get(relayKey(profile.id, sessionID))?.parked
    return {
      sessionID,
      profileId: profile.id,
      profileName: profile.name,
      mode: session.mode,
      chrome: session.chrome || Boolean(session.chromeByDefault),
      codeModeEnabled: session.codeMode,
      relayedToolCount: session.codeMode ? (this.toolSnapshots.get(relayKey(profile.id, sessionID))?.descriptors.length ?? 0) : 0,
      busy,
      connected: busy || Boolean(claudeSessionId),
      claudeSessionId,
      autoCompactWindow: claudeContextWindow(profile.autoCompactWindow),
      lastError: session.lastError,
    }
  }

  setMode(sessionID: string, profileId: string, mode: ClaudeApprovalMode): ClaudeSessionState {
    const profile = this.requireProfile(profileId)
    const session = this.getOrCreateSession(sessionID, profile)
    this.lockChatDefaults(session)
    if (!this.storeMode(profile, sessionID, mode, true)) throw this.settingNotSaved(profile)
    session.mode = mode
    session.modeExplicit = true
    return this.getState(sessionID, profileId)
  }

  setChrome(sessionID: string, profileId: string, enabled: boolean): ClaudeSessionState {
    const profile = this.requireProfile(profileId)
    const session = this.getOrCreateSession(sessionID, profile)
    if (!this.storeChrome(profile, sessionID, Boolean(enabled))) throw this.settingNotSaved(profile)
    session.chrome = Boolean(enabled)
    session.chromeEpoch = (session.chromeEpoch ?? 0) + 1
    return this.getState(sessionID, profileId)
  }

  setCodeMode(sessionID: string, profileId: string, enabled: boolean): ClaudeSessionState {
    const profile = this.requireProfile(profileId)
    const session = this.getOrCreateSession(sessionID, profile)
    this.lockChatDefaults(session)
    if (!this.storeCodeMode(profile, sessionID, Boolean(enabled))) throw this.settingNotSaved(profile)
    session.codeMode = Boolean(enabled)

    return this.getState(sessionID, profileId)
  }

  /** Whether OpenCode's tools are relayed for this session's turns on this profile. */
  isCodeModeEnabled(profileId: string, sessionID: string): boolean {
    const profile = this.profiles.get(profileId)
    if (!profile) return false
    return this.getOrCreateSession(sessionID, profile).codeMode
  }

  /** Context hook: OpenCode's current tools for a profile's thread (rebuilt only when they change). */
  updateToolSnapshot(profileId: string, sessionID: string, tools: Readonly<Record<string, RelayToolInfo>>): void {
    const key = relayKey(profileId, sessionID)
    const next = buildRelayToolSnapshot(tools)
    if (this.toolSnapshots.get(key)?.signature === next.signature) return
    this.toolSnapshots.set(key, next)
  }

  /** Code Mode is on for the profile and thread a relay key belongs to. */
  private codeModeForKey(key: string): boolean {
    const i = key.indexOf("|")
    return i > 0 && this.isCodeModeEnabled(key.slice(0, i), key.slice(i + 1))
  }

  /** `tools/list`: OpenCode's tools in Code Mode, plus the approval tool while it is needed. */
  private relayToolsFor(key: string): McpToolDescriptor[] {
    const tools = this.codeModeForKey(key) ? [...(this.toolSnapshots.get(key)?.descriptors ?? [])] : []
    if (this.approvalKeys.has(key)) tools.push(APPROVE_DESCRIPTOR)
    if (this.browserKeys.has(key)) tools.push(BROWSER_DESCRIPTOR)
    return tools
  }

  /**
   * Claude Code's approval request (`--permission-prompt-tool`): OpenCode's own permission prompt
   * decides, with the user's OpenCode permission rules applied.
   */
  private async handleApproval(key: string, args: unknown, signal: AbortSignal, agent?: string): Promise<McpCallToolResult> {
    const a = (args && typeof args === "object" ? args : {}) as { tool_name?: unknown; input?: unknown }
    const toolName = typeof a.tool_name === "string" ? a.tool_name : "tool"
    const answer = (allowed: boolean, message?: string): McpCallToolResult => ({
      content: [{ type: "text", text: permissionAnswer(allowed, a.input, message) }],
    })
    if (!this.assertPermission) return answer(false, "OpenCode's permission prompt is not available.")
    const toolUseId = typeof (a as { tool_use_id?: unknown }).tool_use_id === "string" ? (a as { tool_use_id: string }).tool_use_id : undefined
    if (!(await this.claimOpenToolUse(key, toolName, a.input, toolUseId, signal))) {
      // The model called the approval tool itself: never show a prompt it made up.
      return answer(false, "Not an approval request for one of Claude Code's tool calls.")
    }
    const profileId = key.slice(0, key.indexOf("|"))
    /** Asked by background work while the chat was idle: a rejection has no turn to stop. */
    const askedWhileIdle = Boolean(this.relayTurns.get(key)?.parked)
    const sessionID = key.slice(key.indexOf("|") + 1)
    const approvalId = randomUUID()
    const cancelled = new Promise<"cancelled">((resolve) => {
      if (signal.aborted) resolve("cancelled")
      signal.addEventListener("abort", () => resolve("cancelled"), { once: true })
    })
    for (const request of permissionRequestsFor(toolName, a.input)) {
      const asserted = this.assertPermission({
        sessionID,
        ...(agent ? { agent } : {}),
        action: request.action,
        resources: request.resources,
        ...(request.save.length > 0 ? { save: request.save } : {}),
        metadata: { ...request.metadata, claudeApprovalId: approvalId },
        // Its own source: OpenCode rejects every pending request sharing a source when one is
        // rejected, so withdrawing this one must not reject others.
        source: { type: "tool", messageID: `claude-approval-${approvalId}`, id: approvalId },
      }).then(
        () => "allowed" as const,
        (err: unknown) => err,
      )
      this.approvalsWaiting.set(key, (this.approvalsWaiting.get(key) ?? 0) + 1)
      let outcome: unknown
      try {
        outcome = await Promise.race([asserted, cancelled])
      } finally {
        const left = (this.approvalsWaiting.get(key) ?? 1) - 1
        if (left > 0) this.approvalsWaiting.set(key, left)
        else this.approvalsWaiting.delete(key)
      }
      if (outcome === "allowed") continue
      if (outcome === "cancelled") {
        // Claude Code gave up on the request: withdraw OpenCode's prompt too.
        void this.cancelPermission?.(sessionID, approvalId).catch(() => {})
        return answer(false, "The approval request was cancelled.")
      }
      // A deny rule or a rejection with feedback (Tool.Error) goes back to Claude, which continues.
      if ((outcome as any)?._tag === "Tool.Error") {
        const reason = (outcome as any).message ? String((outcome as any).message) : ""
        return answer(false, reason ? `Denied in OpenCode: ${reason}` : "Denied in OpenCode.")
      }
      // A plain rejection stops the turn, as it does for OpenCode's own tools. Asked by background
      // work while the chat is idle, there is no turn to stop: the denial is the whole answer.
      if (askedWhileIdle || this.relayTurns.get(key)?.parked) return answer(false, "The user rejected this action.")
      setTimeout(() => {
        const turn = this.relayTurns.get(key)
        if (turn?.parked || turn?.interrupt()) return
        this.interruptSession(sessionID, profileId)
      }, 0)
      return answer(false, "The user rejected this action and stopped the turn.")
    }
    return answer(true)
  }

  /**
   * Tracks Claude Code's own tool calls from its stream (see {@link openToolUses}).
   * @internal
   */
  noteToolUses(key: string, msg: any): void {
    let open = this.openToolUses.get(key)
    const add = (id: unknown, name: unknown, input?: unknown) => {
      if (typeof id !== "string" || typeof name !== "string" || name === APPROVE_TOOL_FULL_NAME) return
      if (!open) this.openToolUses.set(key, (open = new Map()))
      const known = open.get(id)
      if (known) {
        if (input !== undefined) known.input = canonicalJson(input)
      } else {
        open.set(id, { name, input: input === undefined ? undefined : canonicalJson(input), claimed: false })
      }
    }
    if (msg?.type === "stream_event" && msg.event?.type === "content_block_start" && msg.event.content_block?.type === "tool_use") {
      // The input is still streaming here; the complete assistant message carries it.
      add(msg.event.content_block.id, msg.event.content_block.name)
    } else if (msg?.type === "assistant" && Array.isArray(msg.message?.content)) {
      for (const b of msg.message.content) if (b?.type === "tool_use") add(b.id, b.name, b.input ?? {})
    } else if (msg?.type === "user" && Array.isArray(msg.message?.content)) {
      for (const b of msg.message.content) if (b?.type === "tool_result" && typeof b.tool_use_id === "string") open?.delete(b.tool_use_id)
      return
    } else {
      return
    }
    for (const wake of this.toolUseWaiters.get(key) ?? []) wake()
  }

  /**
   * Claims the open tool call an approval request is about: same tool, the exact input Claude
   * Code's stream showed, the same id when the request names one, and not asked about before.
   * So a prompt only ever shows what Claude Code itself is about to run, once. The stream and
   * the relay are separate pipes, so wait briefly for the stream to catch up.
   */
  private async claimOpenToolUse(key: string, toolName: string, input: unknown, toolUseId: string | undefined, signal: AbortSignal): Promise<boolean> {
    if (signal.aborted) return false
    const wanted = canonicalJson(input ?? {})
    const claim = (): boolean => {
      const open = this.openToolUses.get(key)
      if (!open) return false
      for (const [id, use] of open) {
        if (use.claimed || use.name !== toolName || use.input !== wanted) continue
        if (toolUseId !== undefined && id !== toolUseId) continue
        use.claimed = true
        return true
      }
      return false
    }
    if (claim()) return true
    let waiters = this.toolUseWaiters.get(key)
    if (!waiters) this.toolUseWaiters.set(key, (waiters = new Set()))
    const set = waiters
    return new Promise<boolean>((resolve) => {
      let settled = false
      const done = (ok: boolean) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        set.delete(check)
        if (set.size === 0 && this.toolUseWaiters.get(key) === set) this.toolUseWaiters.delete(key)
        signal.removeEventListener("abort", onAbort)
        resolve(ok)
      }
      const check = () => {
        if (claim()) done(true)
      }
      const onAbort = () => done(false)
      const timer = setTimeout(() => done(claim()), TOOL_USE_MATCH_WAIT_MS)
      set.add(check)
      signal.addEventListener("abort", onAbort, { once: true })
    })
  }
  /**
   * Claude asks for the user's real browser (`use_browser`): OpenCode's permission prompt asks
   * the user, once per turn. A grant is single-use (nothing is saved for other chats) and only
   * counts while the asking turn is still the chat's current one; the chat then keeps Claude in
   * Chrome from the user's next message (Claude Code loads browser tools only at start). An
   * unanswered prompt counts as "not now" after a while, so unattended runs don't hang.
   */
  /**
   * Asks whether a message that needs a new Claude Code process may stop the background work
   * running now. "keep" when declined, unanswered or the request was stopped.
   */
  async askRestart(sessionID: string, running: readonly SubagentActivity[], signal?: AbortSignal): Promise<"restart" | "keep"> {
    if (!this.assertPermission) return "restart"
    const requestId = randomUUID()
    const now = Date.now()
    const listed = running
      .slice(0, 5)
      .map((item) => `${oneLine(item.description || item.label, 80)} (running ${formatDuration(now - item.startedAt)})`)
    const resources = listed.length > 0 ? listed : ["Claude Code's background work"]
    let timer: ReturnType<typeof setTimeout> | undefined
    let onAbort: (() => void) | undefined
    const outcome = await Promise.race([
      this.assertPermission({
        sessionID,
        action: "claude.restart",
        resources,
        // Nothing to save: each restart stops different work.
        metadata: {
          claudeApprovalId: requestId,
          reason:
            "This message needs a new Claude Code process (its effort, approval mode, tools or attachments changed), which stops the background work listed. Reject to keep it running: the message is then answered with the current settings.",
        },
        source: { type: "tool", messageID: `claude-restart-${requestId}`, id: requestId },
      }).then(
        () => "restart" as const,
        () => "keep" as const,
      ),
      new Promise<"keep">((resolve) => {
        timer = setTimeout(() => resolve("keep"), RESTART_QUESTION_MS)
        timer.unref?.()
      }),
      new Promise<"keep">((resolve) => {
        if (!signal) return
        if (signal.aborted) resolve("keep")
        onAbort = () => resolve("keep")
        signal.addEventListener("abort", onAbort, { once: true })
      }),
    ])
    if (timer) clearTimeout(timer)
    if (onAbort) signal?.removeEventListener("abort", onAbort)
    if (outcome === "keep") void this.cancelPermission?.(sessionID, requestId)?.catch(() => {})
    return outcome
  }

  private async handleBrowserRequest(key: string, args: unknown, signal: AbortSignal, turn: RelayTurnHandle): Promise<McpCallToolResult> {
    const text = (t: string): McpCallToolResult => ({ content: [{ type: "text", text: t }] })
    const profileId = key.slice(0, key.indexOf("|"))
    const sessionID = key.slice(key.indexOf("|") + 1)
    const profile = this.profiles.get(profileId)
    const session = profile ? this.sessions.get(this.sessionKey(profileId, sessionID)) : undefined
    if (!profile || !session) return text("This conversation is no longer active.")
    if (session.chrome || session.chromeByDefault) return text("Claude in Chrome is already on for this conversation.")
    if (!turn.toolsAllowed) return text("OpenCode's step limit for this turn is reached: finish the answer without it.")
    if (this.browserAsked.has(turn)) return text("The user was already asked in this turn. Don't ask again; continue without the browser.")
    if (!this.assertPermission || !this.browserRequestsEnabled) return text("The browser can't be requested here. The user can send /chrome on.")
    this.browserAsked.add(turn)
    const generation = session.generation
    const chromeEpoch = session.chromeEpoch ?? 0
    const reason = typeof (args as { reason?: unknown })?.reason === "string" ? String((args as { reason: string }).reason).slice(0, 300) : ""
    const requestId = randomUUID()
    let timer: ReturnType<typeof setTimeout> | undefined
    const outcome = await Promise.race([
      this.assertPermission({
        sessionID,
        ...(turn.agent ? { agent: turn.agent } : {}),
        action: "claude.browser",
        resources: ["Claude in Chrome"],
        // Nothing to save: "Always" would cover every chat and profile in the project.
        metadata: { claudeTool: BROWSER_TOOL, reason, claudeApprovalId: requestId },
        source: { type: "tool", messageID: `claude-browser-${requestId}`, id: requestId },
      }).then(
        () => "allowed" as const,
        () => "declined" as const,
      ),
      new Promise<"timeout">((resolve) => {
        timer = setTimeout(() => resolve("timeout"), BROWSER_REQUEST_TIMEOUT_MS)
      }),
      new Promise<"cancelled">((resolve) => {
        if (signal.aborted) resolve("cancelled")
        signal.addEventListener("abort", () => resolve("cancelled"), { once: true })
      }),
    ])
    if (timer) clearTimeout(timer)
    if (outcome !== "allowed") {
      return text(
        outcome === "declined"
          ? "The user didn't allow their browser. Continue without it (for example a headless browser), or ask them."
          : "No answer from the user about their browser. Continue without it, or ask them.",
      )
    }
    // Only the turn that asked, still current and not reset meanwhile, can turn it on.
    if (
      this.relayTurns.get(key) !== turn ||
      turn.ended ||
      session.generation !== generation ||
      (session.chromeEpoch ?? 0) !== chromeEpoch ||
      this.sessions.get(this.sessionKey(profileId, sessionID)) !== session
    ) {
      return text("This turn ended, or Chrome was switched meanwhile, before the answer arrived; nothing was changed.")
    }
    if (!this.storeChrome(profile, sessionID, true)) return text("Couldn't save the browser setting; nothing was changed. The user can send /chrome on.")
    session.chrome = true
    return text(
      "Allowed. Claude in Chrome is on for this conversation from the user's next message (browser tools load when a turn starts). Finish this turn by telling the user, in one short line, to send any message (for example \"continue\") to start with their browser; mention that Chrome must be open with the Claude extension signed in to this account.",
    )
  }
  private handleRelayCall(key: string, safeName: string, args: unknown, signal: AbortSignal): Promise<McpCallToolResult> {
    const turn = this.relayTurns.get(key)
    if (safeName === BROWSER_TOOL && this.browserKeys.has(key)) {
      if (!turn) return Promise.resolve({ content: [{ type: "text", text: "No active Claude turn." }], isError: true })
      return this.handleBrowserRequest(key, args, signal, turn)
    }
    if (safeName === APPROVE_TOOL && this.approvalKeys.has(key)) {
      if (!turn) return Promise.resolve({ content: [{ type: "text", text: permissionAnswer(false, {}, "No active Claude turn.") }] })
      return this.handleApproval(key, args, signal, turn.agent)
    }
    const original = this.codeModeForKey(key) ? this.toolSnapshots.get(key)?.safeToOriginal.get(safeName) : undefined
    if (!turn) {
      return Promise.resolve({ content: [{ type: "text", text: "No active Claude turn for this OpenCode session." }], isError: true })
    }
    if (!original) {
      return Promise.resolve({ content: [{ type: "text", text: `OpenCode tool "${safeName}" is not available in this session.` }], isError: true })
    }
    return turn.call(original, args, signal)
  }

  /** Ends a relayed turn that another request superseded (pending calls get an error). */
  private abandonRelayTurn(key: string, reason: string, disposition?: "interrupted" | "disposed"): void {
    this.relayTurns.get(key)?.abandon(reason, disposition)
  }

  captureToolResults(sessionID: string, messages: readonly unknown[]): void {
    for (const profile of this.profileList) {
      const turn = this.relayTurns.get(relayKey(profile.id, sessionID))
      if (!turn?.dispatched.size) continue
      for (const [id, result] of extractToolResultsFromPrompt(messages, turn.dispatched)) {
        turn.capturedResults.set(id, result)
      }
    }
  }

  steerSession(sessionID: string, id: string, text: string): boolean {
    // Slash commands take the regular delivery path; some change the plugin or Claude session.
    // /btw is the exception: the live process answers it at once, beside the running turn.
    if (!id || !text?.trim() || (isCliSlashCommand(text) && parseSideQuestion(text) === null)) return false
    for (const profile of this.profileList) {
      const turn = this.relayTurns.get(relayKey(profile.id, sessionID))
      // Recorded as given by the turn once written (a /btw is answered beside it and is no message).
      if (turn?.steer(id, text)) return true
    }
    return false
  }

  /** A message sent into the running turn that Claude Code can't be given from here (it has files): see RelayTurnHandle. */
  requestDelivery(sessionID: string, id: string): void {
    if (!id) return
    for (const profile of this.profileList) this.relayTurns.get(relayKey(profile.id, sessionID))?.requestDelivery(id)
  }

  /** `unwrittenOnly`: a message Claude Code already has still gets its boundary. */
  cancelSteerBoundary(sessionID: string, id: string, unwrittenOnly = false): void {
    for (const profile of this.profileList) {
      this.relayTurns.get(relayKey(profile.id, sessionID))?.cancelSteerBoundary(id, unwrittenOnly)
    }
  }

  /**
   * OpenCode finished the session's run: a turn still waiting between steps will never get
   * its next step (e.g. OpenCode refused the relayed call), so stop it.
   */
  endWaitingRelayTurns(sessionID: string): void {
    for (const profile of this.profileList) {
      const key = relayKey(profile.id, sessionID)
      const turn = this.relayTurns.get(key)
      // A steered message Claude already took is still to be delivered (e.g. switched to
      // "queue"): its request continues this turn; the attach bound still applies.
      // A turn woken only for background work's tool calls parks again instead (its work lives on).
      if (turn?.detached && !turn.awaitingSteer && !turn.releaseRelayWake()) this.abandonRelayTurn(key, "OpenCode finished without continuing the Claude turn.")
    }
  }

  /**
   * The user pressed Stop: a Claude Code with background work keeps running
   * (just its current run is interrupted); anything else is stopped as interruptSession does.
   */
  stopSession(sessionID: string): void {
    for (const profile of this.profileList) {
      const turn = this.relayTurns.get(relayKey(profile.id, sessionID))
      if (turn?.parked || turn?.interrupt() || turn?.releaseRelayWake()) continue
      this.interruptSession(sessionID, profile.id)
    }
  }

  interruptSession(sessionID: string, profileId?: string): void {
    const targets = profileId ? [this.requireProfile(profileId)] : this.profileList
    for (const profile of targets) {
      this.abandonRelayTurn(relayKey(profile.id, sessionID), "Interrupted.")
      const session = this.sessions.get(this.sessionKey(profile.id, sessionID))
      session?.starting?.abort()
      if (!session?.activeProc) continue
      const proc = session.activeProc
      session.activeProc = undefined
      this.activeProcs.delete(proc)
      const teardown = this.procTeardown.get(proc)
      if (teardown) {
        teardown("interrupted")
      } else {
        this.killProc(proc)
      }
    }
  }

  resetSession(sessionID: string, profileId: string): ClaudeSessionState {
    const profile = this.requireProfile(profileId)
    this.interruptSession(sessionID, profile.id)
    const session = this.getOrCreateSession(sessionID, profile)
    const previousClaudeId = this.getStoredClaudeSessionId(profileId, sessionID)
    session.lastError = null
    session.generation += 1
    this.clearActivity(relayKey(profile.id, sessionID))
    if (!this.clearStoredClaudeSessionId(profile, sessionID)) {
      throw new Error(`Couldn't reset: the session file in ${profile.name}'s folder could not be updated. Try again.`)
    }
    session.steeredMessages?.clear()
    session.unsentMessages = undefined
    // The new Claude session never got them, nor made those summaries.
    session.deliveredUsers?.clear()
    this.forgetOwnedSummaries(profile, sessionID)
    session.sideAnswers?.clear()
    session.attemptedCheckpoint = undefined
    session.followingCompaction = undefined
    if (previousClaudeId) {
      void (session.compactWrite ?? Promise.resolve()).then(() =>
        removeCompactionFiles(profile, sessionID, previousClaudeId),
      )
    }
    // A new Claude session gets a new relay token.
    this.relay.revokeSession(relayKey(profile.id, sessionID))
    return this.getState(sessionID, profile.id)
  }

  /**
   * A side question (/btw) for a chat with no live Claude Code: a one-off copy of its Claude
   * session (`--fork-session`, not saved, no tools) answers from the conversation so far.
   */
  async forkSideQuestion(
    profile: ClaudeProfileInfo,
    sessionID: string,
    model: string,
    question: string,
    signal?: AbortSignal,
  ): Promise<string> {
    const resume = this.getStoredClaudeSessionId(profile.id, sessionID)
    if (!resume) return "There's no Claude conversation in this chat yet to ask about."
    const args = [
      "-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose",
      "--model", model, "--resume", resume, "--fork-session", "--no-session-persistence", "--tools", "",
    ]
    const prompt = `A side question, answered beside the conversation (it isn't part of it). Answer briefly from what you know so far, without tools:\n\n${question}`
    const child = this.spawnClaude(args, buildClaudeSpawnEnv(profile, this.env), userInputLine(prompt))
    this.activeProcs.add(child)
    return await new Promise<string>((resolve, reject) => {
      let settled = false
      let stderr = ""
      const finish = (err: Error | null, text?: string) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        signal?.removeEventListener("abort", onAbort)
        this.activeProcs.delete(child)
        if (child.exitCode === null && child.signalCode === null) this.killProc(child)
        if (err) reject(err)
        else resolve(text!)
      }
      const onAbort = () => finish(new Error("Stopped."))
      const timer = setTimeout(() => finish(new Error("Claude didn't answer in time.")), SIDE_QUESTION_MS)
      timer.unref?.()
      if (signal?.aborted) return onAbort()
      signal?.addEventListener("abort", onAbort, { once: true })
      child.stderr?.on("data", (chunk) => { if (stderr.length < 4000) stderr += String(chunk) })
      child.on("error", (err) => finish(err instanceof Error ? err : new Error(String(err))))
      child.on("close", (code) => finish(new Error(redactSecrets(stderr.trim()) || `Claude Code exited with code ${code}.`)))
      if (!child.stdout) return finish(new Error("Claude Code has no output."))
      createInterface({ input: child.stdout }).on("line", (line) => {
        let msg: any
        try {
          msg = JSON.parse(line)
        } catch {
          return
        }
        if (msg?.type !== "result") return
        if (msg.is_error) finish(new Error(redactSecrets(String(msg.result || "Claude Code could not answer."))))
        else finish(null, typeof msg.result === "string" && msg.result.trim() ? msg.result : "Claude Code had no answer to that.")
      })
    })
  }

  /** Moves a hung foreground command or subagent of a chat to the background (the Background button of Running now). */
  backgroundTask(sessionID: string, profileId: string, entryId: string): boolean {
    return this.relayTurns.get(relayKey(profileId, sessionID))?.backgroundTask(entryId) ?? false
  }

  /** Stops one background task of a chat (the Stop button of Running now). */
  stopBackgroundTask(sessionID: string, profileId: string, entryId: string): boolean {
    return this.relayTurns.get(relayKey(profileId, sessionID))?.stopTask(entryId) ?? false
  }

  /** Subagents and background tasks running now in a chat (live status for the GUI). */
  getActivity(sessionID: string, profileId: string): SubagentActivity[] {
    return (this.activity.get(relayKey(profileId, sessionID))?.items ?? []).map((a) => ({ ...a }))
  }

  /**
   * Records a chat's running subagents as reported by `owner` (one Claude process); a newer
   * process's report replaces it, and an older process can't clear a newer one's. GUI updates
   * go out at most about once a second, except that "nothing running" goes out at once.
   * @internal
   */
  setActivity(key: string, owner: object | null, items: SubagentActivity[]): void {
    if (owner && this.activityOwners.get(key) !== owner) return
    const current = this.activity.get(key)
    // Nothing shown and nothing pending: no update to send.
    if (items.length === 0 && !current && !this.activityEmits.get(key)?.timer) {
      this.activityEmits.delete(key)
      return
    }
    if (items.length === 0) this.activity.delete(key)
    else this.activity.set(key, { owner: owner ?? current?.owner ?? {}, items })
    const emit = () => {
      const state = this.activityEmits.get(key) ?? { at: 0 }
      if (state.timer) clearTimeout(state.timer)
      this.activityEmits.set(key, { at: Date.now() })
      if (!this.activity.has(key)) this.activityEmits.delete(key)
      const i = key.indexOf("|")
      try {
        this.onActivity?.(key.slice(0, i), key.slice(i + 1), this.getActivity(key.slice(i + 1), key.slice(0, i)))
      } catch {}
    }
    const state = this.activityEmits.get(key)
    if (items.length === 0 || !state) return emit()
    if (state.timer) return
    const wait = ACTIVITY_EMIT_INTERVAL_MS - (Date.now() - state.at)
    if (wait <= 0) return emit()
    state.timer = setTimeout(emit, wait)
    state.timer.unref?.()
  }

  /** Forgets a chat's live subagent status (reset, delete, profile removal, reload). */
  private clearActivity(key: string): void {
    this.activityOwners.delete(key)
    if (this.activity.has(key) || this.activityEmits.get(key)?.timer) this.setActivity(key, null, [])
  }

  /** Forgets a profile's live quota (after a sign-in, or when it moved to another folder). */
  clearRateLimit(profileId: string): void {
    this.rateLimits.delete(profileId)
  }

  /** Latest rate-limit data Claude Code reported for a profile, if any. */
  getRateLimitSnapshot(profileId: string): ClaudeRateLimitSnapshot | undefined {
    return this.rateLimits.get(profileId)
  }

  /** @internal */
  recordRateLimit(profileId: string, info: unknown): void {
    const snapshot = parseRateLimitInfo(info)
    if (!snapshot) return
    this.rateLimits.set(profileId, snapshot)
    try {
      this.onRateLimit?.(profileId, snapshot)
    } catch {}
  }

  /**
   * Classify this turn from its own rejected snapshot or an explicit terminal CLI limit.
   * Never relabel an unrelated error using a previous turn's quota state.
   * @internal
   */
  rateLimitMessage(profile: ClaudeProfileInfo, snapshot: ClaudeRateLimitSnapshot | null, result?: unknown): string | null {
    if (snapshot?.status !== "rejected") {
      // Some CLI versions return only the terminal error. Never classify assistant text.
      const text = typeof result === "string" ? result.trim() : ""
      const hit = /^you['\u2019]ve hit your (5-hour|weekly|usage) limit(?:\s*[\u00b7\u2014-]?\s*resets [^\r\n]{1,100})?\.?$/i.exec(text)
      const legacy = /^Claude AI usage limit reached(?:\|(\d{10}))?$/i.exec(text)
      if (!hit && !legacy) return null
      const type = hit?.[1].toLowerCase()
      const info = {
        status: "rejected",
        rateLimitType: type === "5-hour" ? "five_hour" : type === "weekly" ? "seven_day" : undefined,
        resetsAt: legacy?.[1] ? Number(legacy[1]) : undefined,
      }
      this.recordRateLimit(profile.id, info)
      snapshot = parseRateLimitInfo(info)!
    }
    return this.limitNotice(profile, snapshot)
  }

  private limitNotice(profile: ClaudeProfileInfo, snapshot: ClaudeRateLimitSnapshot, checkExpiry = false): string | null {
    const names: Record<string, string> = { five_hour: "5-hour limit", seven_day: "weekly limit" }
    const typed = snapshot.rateLimitType ? snapshot.windows[snapshot.rateLimitType] : undefined
    const rejected: [string, { resetsAt?: number }] | undefined =
      snapshot.rateLimitType && typed?.status === "rejected"
        ? [snapshot.rateLimitType, typed]
        : Object.entries(snapshot.windows).find(([, w]) => w.status === "rejected")
    const [name, window] = rejected ?? [snapshot.rateLimitType ?? "", { resetsAt: snapshot.resetsAt }]
    const label = names[name] ?? "usage limit"
    const resetsAt = window.resetsAt ?? snapshot.resetsAt
    const until = resetsAt === undefined ? snapshot.at + 60_000 : resetsAt * 1000
    if (checkExpiry && until <= Date.now()) return null
    let when = ""
    if (resetsAt !== undefined) {
      const minutes = Math.max(0, Math.round((resetsAt * 1000 - Date.now()) / 60_000))
      const relative = minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes}m`
      when = `, resets ${formatResetTime(resetsAt)} (in ${relative})`
    }
    return `${profile.name}: ${label} reached${when}. Switch to another Claude profile to continue.`
  }

  private blockedByQuota(profile: ClaudeProfileInfo): string | null {
    const snapshot = this.rateLimits.get(profile.id)
    return snapshot?.status === "rejected" ? this.limitNotice(profile, snapshot, true) : null
  }

  /** The foreign checkpoint this request must hand off for (annotated by its context hook). */
  private checkpointNeedingHandoff(profileId: string, sessionID: string, prompt: LanguageModelV3Prompt): string | undefined {
    const id = findForeignCheckpointAnnotation(prompt)
    return id !== undefined && !this.isCheckpointHandled(profileId, sessionID, id) ? id : undefined
  }

  deleteSession(sessionID: string): void {
    for (const profile of this.profileList) {
      this.interruptSession(sessionID, profile.id)
      const session = this.sessions.get(this.sessionKey(profile.id, sessionID))
      const claudeSessionId = this.getStoredClaudeSessionId(profile.id, sessionID)
      if (session) session.followingCompaction = undefined
      if (claudeSessionId) {
        void (session?.compactWrite ?? Promise.resolve()).then(() =>
          removeCompactionFiles(profile, sessionID, claudeSessionId),
        )
      }
      this.clearStoredClaudeSessionId(profile, sessionID)
      this.clearSettings(profile, sessionID)
      this.forgetOwnedSummaries(profile, sessionID)
      this.forgetGiven(profile, sessionID)
      this.sessions.delete(this.sessionKey(profile.id, sessionID))
      removeRelayMcpConfig(sessionID, profile.configDir)
      removeAttachments(profile.configDir, sessionID)
      this.relay.revokeSession(relayKey(profile.id, sessionID))
      this.toolSnapshots.delete(relayKey(profile.id, sessionID))
      this.approvalKeys.delete(relayKey(profile.id, sessionID))
      this.browserKeys.delete(relayKey(profile.id, sessionID))
      this.clearActivity(relayKey(profile.id, sessionID))
      this.openToolUses.delete(relayKey(profile.id, sessionID))
      this.toolUseWaiters.delete(relayKey(profile.id, sessionID))
    }
  }

  disposeAll(): void {
    this.disposed = true
    const procs = [...this.activeProcs]
    this.activeProcs.clear()
    for (const session of this.sessions.values()) {
      session.starting?.abort()
      session.activeProc = undefined
    }
    // Turns first (each says why it stopped), then whatever relayed turns remain.
    for (const proc of procs) {
      const teardown = this.procTeardown.get(proc)
      if (teardown) {
        teardown("disposed")
      } else {
        this.killProc(proc)
      }
    }
    for (const key of [...this.relayTurns.keys()]) this.abandonRelayTurn(key, "The Claude multiuser plugin was reloaded.")
    for (const key of [...this.activity.keys(), ...this.activityEmits.keys()]) this.clearActivity(key)
    void this.relay.stop()
  }

  createLanguageModel(profileId: string, modelID: string): LanguageModelV3 {
    this.requireProfile(profileId)
    const bridge = this
    const profileMeta = { [profileId]: { claudeMultiuser: true } } as const
    const localStatusMeta = { [profileId]: { localStatus: true } } as const

    /** A reply generated by the plugin itself; tagged so it never reaches Claude's history. */
    const compactionMeta = { [profileId]: { claudeMultiuser: true, compactionDigest: true } } as const
    const localStatusReply = (
      message: string,
      raw: string,
      meta: SharedV3ProviderMetadata = localStatusMeta,
      unified: "stop" | "error" = "stop",
    ) => {
      const stream = new ReadableStream<LanguageModelV3StreamPart>({
        start(controller) {
          const textId = `text-local-${raw}`
          controller.enqueue({ type: "stream-start", warnings: [] })
          controller.enqueue({ type: "text-start", id: textId, providerMetadata: meta })
          controller.enqueue({ type: "text-delta", id: textId, delta: message, providerMetadata: meta })
          controller.enqueue({ type: "text-end", id: textId, providerMetadata: meta })
          controller.enqueue({
            type: "finish",
            finishReason: { unified, raw },
            usage: emptyUsage(),
            providerMetadata: meta,
          })
          controller.close()
        },
      })
      return { stream }
    }

    /** A side question's (/btw) local reply: the stream starts at once, the answer follows when it comes. */
    const sideReply = (answer: Promise<string>) => {
      const stream = new ReadableStream<LanguageModelV3StreamPart>({
        async start(controller) {
          controller.enqueue({ type: "stream-start", warnings: [] })
          let text: string
          try {
            text = await answer
          } catch (err) {
            text = `Couldn't ask Claude: ${err instanceof Error ? err.message : String(err)}`
          }
          const textId = "text-local-side_question"
          try {
            controller.enqueue({ type: "text-start", id: textId, providerMetadata: localStatusMeta })
            controller.enqueue({ type: "text-delta", id: textId, delta: text, providerMetadata: localStatusMeta })
            controller.enqueue({ type: "text-end", id: textId, providerMetadata: localStatusMeta })
            controller.enqueue({ type: "finish", finishReason: { unified: "stop", raw: "side_question" }, usage: emptyUsage(), providerMetadata: localStatusMeta })
            controller.close()
          } catch {
            // Cancelled while waiting: nobody reads it any more.
          }
        },
      })
      return { stream }
    }

    /**
     * /btw side questions: answered beside the conversation, which never sees the question or
     * the answer. They are taken out of every prompt here, before anything else looks at it.
     * A request that only carries side questions gets their answers as a local reply; next to
     * a real message (several queued messages) or at a Code Mode step, the turn runs on the
     * prompt without them and the answers are added to its reply between blocks.
     */
    const withSideQuestions = async (options: LanguageModelV3CallOptions): Promise<{ stream: ReadableStream<LanguageModelV3StreamPart> }> => {
      const headers: Record<string, string | undefined> = options.headers ?? {}
      const requestKind = headers["x-opencode-request-kind"]?.trim() || "primary"
      const prompt = options.prompt ?? []
      const isSide = (message: any) => message?.role === "user" && parseSideQuestion(plainMessageText(message)) !== null
      const activeProfile = bridge.getProfile(profileId)
      const sessionID = headers["x-opencode-session-id"]?.trim()
      if (requestKind === "title" || requestKind === "generate" || !activeProfile || !sessionID || bridge.disposed || !prompt.some(isSide)) {
        return lm.doStreamInner(options)
      }
      const session = bridge.getOrCreateSession(sessionID, activeProfile)
      const boundary = prompt.findLastIndex((m: any) => m.role === "assistant" || m.role === "tool" || isCheckpointMessage(m))
      const tail = prompt.slice(boundary + 1)
      const others = tail.filter((m: any) => m.role === "user" && !isSide(m))
      const cleaned: LanguageModelV3CallOptions = { ...options, prompt: prompt.filter((m: any) => !isSide(m)) }
      const key = relayKey(activeProfile.id, sessionID)
      const relayTurn = bridge.relayTurns.get(key)
      const continuation = Boolean(relayTurn?.detached &&
        (extractToolResultsFromPrompt(cleaned.prompt, relayTurn.dispatched).size > 0 || relayTurn.isContinuation(cleaned)))
      const ask = (question: string): Promise<string> => {
        const blocked = bridge.blockedByQuota(activeProfile)
        if (blocked) return Promise.resolve(blocked)
        const live = bridge.relayTurns.get(key)
        const fork = () => bridge.forkSideQuestion(activeProfile, sessionID, modelID, question, options.abortSignal)
        // A process that has just closed its input can't answer: a one-off copy does.
        if (!live || live.ended) return fork()
        return live.sideQuestion(question).catch((err) =>
          err instanceof Error && NOT_RUNNING_SIDE_ERRORS.has(err.message) ? fork() : Promise.reject(err))
      }
      const usage = "Ask with /btw followed by your question. It's answered beside the conversation, without interrupting Claude."
      const answers: Array<{ readonly question: string; readonly answer: Promise<string> }> = []
      for (const message of tail) {
        if (!isSide(message)) continue
        const question = parseSideQuestion(plainMessageText(message)) ?? ""
        const id = taggedUserId(message)
        const sent = id ? session.sideAnswers?.get(id) : undefined
        if (sent) {
          // Sent with "send now": the live process has it already. At a Code Mode step the
          // running turn shows it as soon as it comes; otherwise here, unless it was shown.
          if (continuation) continue
          session.sideAnswers!.delete(id!)
          if (sent.shown) continue
          sent.shown = true
          answers.push({ question, answer: sent.answer })
          continue
        }
        answers.push({
          question,
          answer: question
            ? ask(question).catch((err) => "Couldn't ask Claude: " + (err instanceof Error ? err.message : String(err)))
            : Promise.resolve(usage),
        })
      }
      if (others.length === 0 && !continuation) {
        // Only side questions: Claude's turn is not involved at all.
        if (answers.length === 0) {
          return {
            stream: new ReadableStream<LanguageModelV3StreamPart>({
              start(controller) {
                controller.enqueue({ type: "stream-start", warnings: [] })
                for (const part of stepEnd(false, "side_question_shown", { usage: emptyUsage(), providerMetadata: localStatusMeta }, localStatusMeta)) controller.enqueue(part)
                controller.close()
              },
            }),
          }
        }
        return sideReply(answers.length === 1
          ? answers[0].answer
          : Promise.all(answers.map(async (a) => sideAnswerText(a.question, await a.answer, true))).then((texts) => texts.join(PARA)))
      }
      const inner = await lm.doStreamInner(cleaned)
      if (answers.length === 0) return inner
      return { stream: spliceSideAnswers(inner.stream, answers) }
    }

    /** Adds side answers to a reply: each as soon as it's in and no block is open, the rest before the finish. */
    const spliceSideAnswers = (
      source: ReadableStream<LanguageModelV3StreamPart>,
      answers: ReadonlyArray<{ readonly question: string; readonly answer: Promise<string> }>,
    ): ReadableStream<LanguageModelV3StreamPart> => {
      const ready: Array<string | undefined> = answers.map(() => undefined)
      answers.forEach((a, i) => void a.answer.then((text) => { ready[i] = sideAnswerText(a.question, text, true) }))
      let next = 0
      let open = 0
      let counter = 0
      const reader = source.getReader()
      const emit = (controller: ReadableStreamDefaultController<LanguageModelV3StreamPart>, text: string) => {
        const id = "text-btw-splice-" + ++counter
        controller.enqueue({ type: "text-start", id, providerMetadata: localStatusMeta })
        controller.enqueue({ type: "text-delta", id, delta: text, providerMetadata: localStatusMeta })
        controller.enqueue({ type: "text-end", id, providerMetadata: localStatusMeta })
      }
      /** Every answer not shown yet; one still out after SIDE_SPLICE_WAIT_MS says so instead of holding the reply. */
      const flushAll = async (controller: ReadableStreamDefaultController<LanguageModelV3StreamPart>) => {
        for (; next < answers.length; next++) {
          let late: ReturnType<typeof setTimeout> | undefined
          const text = await Promise.race([
            answers[next].answer.then((answer) => sideAnswerText(answers[next].question, answer, true)),
            new Promise<string>((resolve) => {
              late = setTimeout(() => resolve(sideAnswerText(answers[next].question, "Claude hasn't answered this side question yet. Ask again in a moment.", true)), SIDE_SPLICE_WAIT_MS)
            }),
          ])
          clearTimeout(late)
          emit(controller, text)
        }
      }
      return new ReadableStream<LanguageModelV3StreamPart>({
        async pull(controller) {
          const { done, value } = await reader.read()
          if (done) {
            if (open === 0) await flushAll(controller)
            controller.close()
            return
          }
          if (value.type === "finish") {
            await flushAll(controller)
          } else if (open === 0 && value.type !== "stream-start") {
            while (next < answers.length && ready[next] !== undefined) emit(controller, ready[next++]!)
          }
          if (value.type === "text-start" || value.type === "reasoning-start" || value.type === "tool-input-start") open++
          if (value.type === "text-end" || value.type === "reasoning-end" || value.type === "tool-input-end") open = Math.max(0, open - 1)
          controller.enqueue(value)
        },
        cancel(reason) {
          return reader.cancel(reason)
        },
      })
    }

    const lm = {
      specificationVersion: "v3",
      provider: profileId,
      modelId: modelID,
      supportedUrls: {},

      async doStream(options: LanguageModelV3CallOptions) {
        // The context hook's tag markers, back on their messages before anything reads the prompt.
        const prompt = restoreMessageTags(options.prompt)
        return withSideQuestions(prompt === options.prompt ? options : { ...options, prompt })
      },

      async doStreamInner(options: LanguageModelV3CallOptions) {
        options.abortSignal?.throwIfAborted()

        const activeProfile = bridge.getProfile(profileId)
        if (bridge.disposed || !activeProfile) {
          return localStatusReply(
            !activeProfile
              ? `Claude profile "${profileId}" was removed or reloaded. Send a new message to continue.`
              : "Claude multiuser plugin was disabled or reloaded. Send a new message to continue.",
            "plugin_disposed",
          )
        }

        const headers: Record<string, string | undefined> = options.headers ?? {}
        const sessionID = headers["x-opencode-session-id"]?.trim() || `anon-${Date.now()}`
        const variant = headers["x-opencode-variant"]?.trim() || "medium"
        const agent = headers["x-opencode-agent"]?.trim() || "build"
        const requestKind = headers["x-opencode-request-kind"]?.trim() || "primary"

        const session = bridge.getOrCreateSession(sessionID, activeProfile)
        // A real turn uses the chat: its defaults are stored from now on.
        if (requestKind === "primary") bridge.lockChatDefaults(session)
        const startGeneration = session.generation
        const rawPrompt = options.prompt ?? []
        // The synthetic message that wakes an idle chat is not something to say to Claude. Alone
        // it only asks to show what Claude Code already produced; next to a real message it is dropped.
        const isWakeMessage = (message: any) => message?.role === "user" && isWakeText(plainMessageText(message))
        const rawTail = rawPrompt
          .slice(rawPrompt.findLastIndex((m: any) => m.role === "assistant" || m.role === "tool" || isCheckpointMessage(m)) + 1)
          .filter((m: any) => m.role === "user")
        const wakeOnly = rawTail.length > 0 && rawTail.every(isWakeMessage)
        const promptMessages = wakeOnly ? rawPrompt : rawPrompt.filter((m: any) => !isWakeMessage(m))
        let turnPrompt = promptMessages
        /** Earlier user messages Claude Code hasn't been given, sent ahead of this turn's (resumed only). */
        let catchUp: any[] = []
        /** This request's own user messages Claude Code hasn't had (resumed only). */
        let newUsers: any[] = []
        /** The prompt up to this request's own user messages (primary, non-ephemeral requests). */
        let resumeTail: any[] | undefined

        if (requestKind === "compaction") {
          // Claude Code keeps the full context in its own resumable session and compacts it
          // itself, so a model call here would only re-read the whole session at full cost.
          // Answer with a plain-text digest that other models can use after a handoff.
          return localStatusReply(buildCompactionSummary(promptMessages as any[], { dropLastUser: true }), "compaction_local", compactionMeta)
        }

        // Titles and other one-off generations must not run inside (or interrupt) the
        // session's resumable Claude conversation.
        const ephemeral = requestKind === "title" || requestKind === "generate"
        const knownSubagent = ephemeral ? false : bridge.isSubagentSession(sessionID)
        const subagent = typeof knownSubagent === "boolean" ? knownSubagent : await knownSubagent

        if (!ephemeral) {
          // Code Mode: the next step of a turn that is waiting on relayed OpenCode tools. Its
          // prompt carries OpenCode's results for them: hand those back to the same Claude turn.
          // First of all: a /chrome or a wake-up that came with them must not leave them behind.
          const relayTurn = bridge.relayTurns.get(relayKey(activeProfile.id, sessionID))
          if (relayTurn?.detached) {
            const results = extractToolResultsFromPrompt(promptMessages, relayTurn.dispatched)
            if (results.size > 0 || relayTurn.isContinuation(options)) {
              const steers = steerMessagesAfterResults(promptMessages, relayTurn.dispatched).filter((message) => !isWakeMessage(message))
              return {
                stream: relayTurn.continueWith(results, options.abortSignal, steers, options, options.toolChoice?.type !== "none"),
              }
            }
          }
        }

        const chromeCommand = ephemeral ? null : parseChromeCommand(latestUserMessageText(promptMessages) ?? "")
        if (chromeCommand) {
          const enabled = chromeCommand === "toggle" ? !session.chrome : chromeCommand === "on"
          // Any explicit switch invalidates a browser request still waiting for an answer.
          session.chromeEpoch = (session.chromeEpoch ?? 0) + 1
          if (!bridge.storeChrome(activeProfile, sessionID, enabled)) {
            return localStatusReply("Couldn't save the Chrome setting for this chat; nothing was changed. Try again.", "chrome_toggle")
          }
          session.chrome = enabled
          return localStatusReply(
            enabled
              ? "Claude in Chrome is now on for this chat. Make sure Chrome is open with the Claude extension signed in to this account."
              : session.chromeByDefault
                ? "Claude in Chrome stays on: this profile's own Claude Code settings load it by default (change that with /chrome in a terminal session of this profile)."
                : "Claude in Chrome is now off for this chat.",
            "chrome_toggle",
          )
        }

        if (!ephemeral && wakeOnly) {
          // Shows what a parked Claude Code produced on its own. A wake that is stale (the user's
          // own message got there first, or the process is gone) ends at once, and never touches the process.
          const parkedNow = bridge.relayTurns.get(relayKey(activeProfile.id, sessionID))
          if (parkedNow?.parked && parkedNow.wakePending) {
            return { stream: parkedNow.resumeParked(undefined, options.abortSignal, options) }
          }
          return {
            stream: new ReadableStream<LanguageModelV3StreamPart>({
              start(controller) {
                controller.enqueue({ type: "stream-start", warnings: [] })
                for (const part of stepEnd(false, "background_wake_idle", { usage: emptyUsage(), providerMetadata: localStatusMeta }, localStatusMeta)) controller.enqueue(part)
                controller.close()
              },
            }),
          }
        }

        if (!ephemeral) {
          // Results of tools Claude called in a turn that has since ended (interrupted, timed out, or
          // the plugin reloaded while OpenCode ran them): no turn waits for them, and resuming would
          // send Claude the message it already answered. Nothing running is touched.
          if (endsWithOwnToolResults(promptMessages, profileId)) {
            return localStatusReply(
              "Claude's turn ended while OpenCode was running its tool, so the result wasn't passed on. Send a message to continue.",
              "dead_turn_continuation",
            )
          }
        }

        // Let existing tool continuations and background output drain. Reject new work
        // before interrupting the owner or marking any user messages as delivered.
        const blocked = bridge.blockedByQuota(activeProfile)
        if (blocked) {
          if (!ephemeral) session.lastError = blocked
          return localStatusReply(blocked, "rate_limited", localStatusMeta, subagent ? "error" : "stop")
        }

        if (!ephemeral) {
          const relayTurn = bridge.relayTurns.get(relayKey(activeProfile.id, sessionID))
          // A parked turn (Claude Code kept alive for background work) takes the request
          // below when it can; anything else supersedes a running or waiting turn.
          if (relayTurn?.detached) relayTurn.releaseRelayWake()
          if (!relayTurn?.parked && (relayTurn || session.activeProc)) bridge.interruptSession(sessionID, activeProfile.id)
          const userId = latestUserId(options)
          // More than one inbox item can arrive after Claude emitted its result. OpenCode may
          // deliver them together, and a resumed Claude request takes just its last user message.
          const lastBoundary = promptMessages.findLastIndex((message) =>
            message.role === "assistant" || message.role === "tool" || isCheckpointMessage(message),
          )
          const tailUsers = promptMessages.slice(lastBoundary + 1).filter((message) => message.role === "user")
          const given = requestKind === "primary" ? bridge.givenToClaude(activeProfile.id, sessionID) : new Set<string>()
          // Already with Claude Code: written into its running turn, or handed over by an earlier
          // request (one that failed after, or before a restart). Untagged messages can't be told apart.
          const isGiven = (id: string | undefined) => Boolean(id && (session.steeredMessages?.has(id) || given.has(id)))
          // This request's own messages Claude Code hasn't had (plugin commands among several are handled apart).
          newUsers = tailUsers.filter((message) => !isGiven(taggedUserId(message)) && (tailUsers.length === 1 || !isPluginControlMessage(message)))
          if (requestKind === "primary") {
            // Earlier messages Claude Code hasn't been given: answered locally (a usage limit), or
            // left before a local notice, or kept on the checkpoint that summarized them. A slash
            // command among them isn't run again later, and would be one again at the front.
            const inTurn = new Set(tailUsers.flatMap((message) => followUpIds(message) ?? taggedUserId(message) ?? (message as any).id))
            const skip = (id: string) => isGiven(id) || inTurn.has(id)
            const inPrompt = new Set(promptMessages.map((message) => taggedUserId(message) ?? (message as any).id).filter(Boolean))
            const checkpoint = promptMessages.findLast(isCheckpointMessage)
            const folded = checkpointUndelivered(checkpoint, activeProfile.id, bridge.getStoredClaudeSessionId(activeProfile.id, sessionID))
              // One still held here is sent whole, with its files: the checkpoint has only its text.
              .filter((entry) => !skip(entry.id) && !inPrompt.has(entry.id) && !session.unsentMessages?.has(entry.id))
              .map((entry) => ({ role: "user", content: [{ type: "text", text: entry.text }], providerOptions: { claudeMultiuser: { messageId: entry.id } } }))
            // With the wake-ups still in it: they tell a report on one from an answer.
            const undelivered = undeliveredForClaude(rawPrompt, activeProfile.id, skip)
            // Delivered into a turn that ended before it could hand them over, whatever was answered since.
            const have = new Set([...folded, ...undelivered].map((message) => taggedUserId(message) ?? (message as any).id))
            const unsent = [...(session.unsentMessages ?? [])].filter(([id]) => !skip(id) && !have.has(id)).map(([, message]) => message)
            catchUp = [...folded, ...unsent, ...undelivered]
              .filter((message) => !isCliSlashCommand(plainMessageText(message)))
          }
          // Given to Claude Code from here on: a compaction that ends with them still counts as seen.
          if (requestKind === "primary") {
            const delivered = (session.deliveredUsers ??= new Set())
            for (const message of rawTail) {
              const id = taggedUserId(message)
              if (!id) continue
              delivered.delete(id)
              delivered.add(id)
            }
            while (delivered.size > MAX_DELIVERED_USERS) delivered.delete(delivered.values().next().value as string)
          }
          if (!newUsers.length && !catchUp.length && userId && session.steeredMessages?.has(userId)) {
            // Written into the running turn already, with nothing else Claude Code hasn't had.
            return {
              stream: new ReadableStream<LanguageModelV3StreamPart>({
                start(controller) {
                  controller.enqueue({ type: "stream-start", warnings: [] })
                  for (const part of stepEnd(false, "already_steered", { usage: emptyUsage(), providerMetadata: profileMeta }, localStatusMeta)) controller.enqueue(part)
                  controller.close()
                },
              }),
            }
          }
          resumeTail = promptMessages.slice(0, lastBoundary + 1)
        }

        // A foreign compaction checkpoint (annotated in this request's prompt by the context
        // hook) hides turns the Claude session never saw: hand off for it, once.
        const handoffCheckpoint = ephemeral
          ? undefined
          : bridge.checkpointNeedingHandoff(activeProfile.id, sessionID, promptMessages)
        const needsHandoff =
          !ephemeral &&
          (handoffCheckpoint !== undefined || hasUnseenForeignAssistantHistory(rawPrompt, activeProfile.id))
        let resumeSessionId = ephemeral ? null : bridge.getStoredClaudeSessionId(activeProfile.id, sessionID)

        // A handoff starts a new Claude session; the stored one is kept until the new one's id
        // arrives (it replaces it), so a handoff that fails early loses nothing.
        if (resumeSessionId && needsHandoff) resumeSessionId = null

        // Resuming, Claude Code gets only what it hasn't had, in order, as one message: earlier
        // messages first (catch-up), then this request's. A new session gets the whole history
        // instead (see buildClaudePrompt).
        let handed: any[] = []
        const latest = turnPrompt.at(-1)
        if (resumeSessionId && resumeTail && latest?.role === "user") {
          const latestText = plainMessageText(latest)
          if (isCliSlashCommand(latestText) && !isPluginControlMessage(latest)) {
            // A CLI command (/compact, /context) runs alone, as typed; everything else waits for the
            // next turn (still eligible: a reply to a command doesn't end the catch-up window).
            handed = [latest]
          } else {
            // A command among several is left out: it would be plain text in a batch.
            handed = [...catchUp, ...newUsers].filter((message) => !isCliSlashCommand(plainMessageText(message)) || message === latest)
            // Claude Code had all of it, but no reply came (a failed or lost turn): the latest goes
            // again, as a retry, rather than an empty turn.
            if (!handed.length) handed = [latest]
          }
          const content = (message: any) => (Array.isArray(message.content) ? message.content : [{ type: "text", text: String(message.content ?? "") }])
          turnPrompt = [...resumeTail, { ...latest, content: handed.flatMap(content) } as LanguageModelV3Prompt[number]]
        }
        // The user messages this turn hands to Claude Code: recorded as given only once written
        // to it (see SessionHost), so a turn that fails first leaves them to the next one.
        const givenNow: string[] = ephemeral
          ? []
          : (resumeSessionId ? handed : promptMessages.filter((message) => message.role === "user"))
              .flatMap((message) => followUpIds(message) ?? taggedUserId(message) ?? (message as any).id)
              .filter((id): id is string => typeof id === "string" && id.length > 0)

        const startup = new AbortController()
        if (!ephemeral) {
          session.starting?.abort()
          session.starting = startup
        }
        const startupStatus = () => {
          options.abortSignal?.throwIfAborted()
          if (bridge.disposed) return localStatusReply("Claude multiuser plugin was disabled or reloaded. Send a new message to continue.", "plugin_disposed")
          if (bridge.sessions.get(bridge.sessionKey(activeProfile.id, sessionID)) !== session ||
              bridge.profiles.get(activeProfile.id)?.configDir !== activeProfile.configDir) {
            return localStatusReply("This session was closed.", "session_closed")
          }
          if (session.generation !== startGeneration) {
            return localStatusReply("This session was reset. Send your message again to start fresh.", "session_reset")
          }
          if (startup.signal.aborted) {
            return localStatusReply("This Claude request was interrupted before it started.", "startup_interrupted")
          }
        }
        const checkpoint = resumeSessionId ? checkpointAnnotation(promptMessages, "own") : undefined
        let toCompact: string | undefined
        let compactPath: string | undefined
        if (resumeSessionId && !session.followingRead) {
          await bridge.readFollowing(activeProfile, sessionID, session, resumeSessionId, startup.signal)
          const stopped = startupStatus()
          if (stopped) return stopped
        }
        if (checkpoint && resumeSessionId && checkpoint.startsWith(`${checkpointSessionKey(sessionID, resumeSessionId)}.`) &&
            session.attemptedCheckpoint !== checkpoint) {
          const path = checkpointPath(activeProfile, sessionID, resumeSessionId)
          const signal = options.abortSignal ? AbortSignal.any([startup.signal, options.abortSignal]) : startup.signal
          const compacted = await readWithin(() => readFile(path, { encoding: "utf8", signal }), bridge.historyReadMs, signal)
          const stopped = startupStatus()
          if (stopped) return stopped
          if (compacted !== checkpoint && session.followingCompaction) {
            bridge.noteCompacted(activeProfile, sessionID, session, promptMessages)
          } else if (compacted !== checkpoint) {
            toCompact = checkpoint
            compactPath = path
          }
          bridge.endFollowing(session)
        } else if (!ephemeral && session.followingCompaction?.state === "admitted" && !followUpIds(promptMessages.at(-1))) {
          // (A follow-up of the plugin's own says nothing about it: OpenCode hasn't had a turn yet.)
          bridge.endFollowing(session)
        }

        const effectiveMode: ClaudeApprovalMode = session.modeExplicit
          ? session.mode
          : agent === "plan"
            ? "plan"
            : session.mode

        // Code Mode: OpenCode's tools for this turn (none for throwaway runs or when it's off).
        const relaySnapshot = !ephemeral && session.codeMode ? bridge.toolSnapshots.get(relayKey(activeProfile.id, sessionID)) : undefined
        // Ask and Accept edits: Claude Code's approval requests go to OpenCode's permission prompt.
        const approvalsNeeded =
          !ephemeral && Boolean(bridge.assertPermission) && (effectiveMode === "default" || effectiveMode === "accept-edits")
        // Throwaway title/generate runs never touch the main turn's approvals.
        // Claude in Chrome on request: until the thread has it, Claude gets `use_browser`.
        const offerBrowser =
          !ephemeral && bridge.browserRequestsEnabled && Boolean(bridge.assertPermission) && !session.chrome && !session.chromeByDefault
        if (!ephemeral) {
          if (approvalsNeeded) bridge.approvalKeys.add(relayKey(activeProfile.id, sessionID))
          else bridge.approvalKeys.delete(relayKey(activeProfile.id, sessionID))
          if (offerBrowser) bridge.browserKeys.add(relayKey(activeProfile.id, sessionID))
          else bridge.browserKeys.delete(relayKey(activeProfile.id, sessionID))
        }
        let relayConfigPath: string | null = null
        const relayWanted = Boolean((relaySnapshot && relaySnapshot.descriptors.length > 0) || approvalsNeeded || offerBrowser)
        // Every chat turn needs the relay for the SendMessage check (see send-message-guard.ts),
        // with or without OpenCode tools.
        let relayStarted = false
        if (relayWanted || !ephemeral) {
          const key = relayKey(activeProfile.id, sessionID)
          let startError: unknown
          try {
            await bridge.relay.start()
            relayStarted = true
          } catch (err) {
            startError = err
          }
          // The plugin may have been reloaded, or the thread or profile removed, while the relay
          // started: check before minting a token or writing its config file.
          const stopped = startupStatus()
          if (stopped) return stopped
          // Reset while the relay started (here, or by another plugin instance): this turn
          // chose its --resume before the reset.
          if (resumeSessionId !== null && bridge.getStoredClaudeSessionId(activeProfile.id, sessionID) !== resumeSessionId) {
            return localStatusReply("This session was reset. Send your message again to start fresh.", "session_reset")
          }
          if (relayWanted) try {
            if (startError) throw startError
            relayConfigPath = writeRelayMcpConfig(
              sessionID,
              activeProfile.configDir,
              bridge.relay.urlForSession(key),
              bridge.relay.authHeaders(key)[0].value,
            )
          } catch (err) {
            session.lastError = `OpenCode tools are unavailable for this turn: ${redactSecrets(err instanceof Error ? err.message : String(err))}`
            relayConfigPath = null
          }
        }
        const relayedTools = relayConfigPath && relaySnapshot ? [...relaySnapshot.safeToOriginal.values()] : []

        const attachmentDir = attachmentDirFor(activeProfile.configDir, sessionID)
        // A title or generate run gets OpenCode's own instructions (its system part) in place of
        // Claude Code's coding-agent prompt, which it doesn't need.
        const ephemeralInstructions = ephemeral
          ? turnPrompt.filter((message) => message.role === "system").map((message) => String(message.content).trim()).filter(Boolean).join("\n\n")
          : ""
        const builtPrompt = buildClaudePrompt(turnPrompt, {
          isResuming: Boolean(resumeSessionId),
          maxHandoffChars: bridge.maxHandoffChars,
          profileId: activeProfile.id,
          orchestrator: !ephemeral,
          relayedTools,
          saveAttachment: ephemeral
            ? undefined
            : createAttachmentSaver(attachmentDir),
        })
        const promptText = ephemeralInstructions ? `${ephemeralInstructions}\n\n${builtPrompt}` : builtPrompt
        const compactFirst = Boolean(toCompact && !/^\/compact(?:\s|$)/i.test(promptText))

        // The prompt goes over stdin (see spawnClaude), never on the command line.
        const cliArgs = [
          "-p",
          // Streaming input, kept open until Claude Code is idle: with closed input it stops its
          // background work (a subagent's own background command) once the main agent is done.
          "--input-format",
          "stream-json",
          "--output-format",
          "stream-json",
          "--verbose",
          "--include-partial-messages",
          "--model",
          requestKind === "title" ? "haiku" : modelID,
          "--effort",
          variant,
          "--permission-mode",
          mapApprovalModeToCliFlag(effectiveMode),
        ]

        if (ephemeral) {
          // No tools, MCP servers, skills or agent prompt: a one-shot answer to OpenCode's request.
          cliArgs.push(
            "--no-session-persistence",
            "--system-prompt",
            EPHEMERAL_SYSTEM_PROMPT,
            "--tools",
            "",
            "--strict-mcp-config",
            "--disable-slash-commands",
          )
        } else if (session.chrome) {
          cliArgs.push("--chrome")
        }

        let sendMessageGuarded = false
        if (!ephemeral) {
          // Lets Claude read the saved attachments in every approval mode. Granted on every chat
          // turn, with or without attachments: the folder can't be added to a running Claude Code,
          // so a grant only on turns with a file would make that turn, and the next one without,
          // each start a new process and stop its background work.
          ensureAttachmentDir(attachmentDir)
          cliArgs.push("--add-dir", attachmentDir)
          // Claude Code sessions outside OpenCode can't message this chat, and each SendMessage is
          // checked by the plugin first: it only continues the chat's own subagents. Without the
          // check (the relay or the settings file unavailable) SendMessage is off for the process.
          // The file always has the check in it: a running process may read it again.
          let settings: string | undefined
          if (relayStarted) {
            try {
              const key = relayKey(activeProfile.id, sessionID)
              settings = writeClaudeSettings(sessionID, activeProfile.configDir, {
                url: bridge.relay.hookUrlForSession(key), authorization: bridge.relay.authHeaders(key)[0].value,
              })
              sendMessageGuarded = true
            } catch {
              // The file couldn't be written: messages from outside are still refused.
            }
          }
          cliArgs.push("--settings", settings ?? writeInboundRefusedSettings(activeProfile.configDir))
          // The chat's OpenCode session, and what "session" means here (the session tools).
          if (relayedTools.includes(SESSION_SPAWN_TOOL)) {
            cliArgs.push("--append-system-prompt", sessionLinkNote(sessionID, (name) => `${RELAY_TOOL_PREFIX}${name}`, CLAUDE_SESSION_LINK_NOTE))
          }
        }

        // Claude Code's own timers (crons, wake-ups) fire only inside a running Claude Code, and the
        // plugin ends it once a turn has nothing left running: they'd never fire. Scheduling goes
        // through OpenCode's automations (see codeModeNote), which wake the chat themselves.
        const disallowed: string[] = [...CLAUDE_TIMER_TOOLS]
        // ListAgents lists Claude Code sessions running elsewhere on the machine, outside OpenCode.
        if (!ephemeral) disallowed.push(CLAUDE_LIST_AGENTS_TOOL)
        if (!ephemeral && !sendMessageGuarded) disallowed.push(SEND_MESSAGE_TOOL)
        if (relayConfigPath) {
          // The relay's tools are always allowed (OpenCode applies its own permissions when it
          // runs them). Claude Code's own question tool can't reach the user under -p.
          cliArgs.push("--mcp-config", relayConfigPath, "--allowedTools", "mcp__oc")
          if (relayedTools.includes("question")) disallowed.push("AskUserQuestion")
          if (approvalsNeeded) cliArgs.push("--permission-prompt-tool", APPROVE_TOOL_FULL_NAME)
        }
        cliArgs.push("--disallowedTools", disallowed.join(","))

        // The model and the plain permission modes switch on the running process; the rest is fixed at spawn.
        const liveSettings = { model: String(cliArgs[cliArgs.indexOf("--model") + 1]), mode: String(cliArgs[cliArgs.indexOf("--permission-mode") + 1]) }
        const spawnKey = canonicalJson(cliArgs.map((arg, i) =>
          cliArgs[i - 1] === "--model" ? "<model>" : cliArgs[i - 1] === "--permission-mode" && LIVE_PERMISSION_MODES.has(arg) ? "<mode>" : arg,
        ))
        const parkedTurn = ephemeral ? undefined : bridge.relayTurns.get(relayKey(activeProfile.id, sessionID))
        let restartNotice: false | "settings" | "handoff" = false
        // OpenCode compacted the chat: a running process compacts its own conversation first (its
        // background work survives /compact; probed on Claude Code 2.1.332), as a new one would.
        const compactInPlace = toCompact && compactPath ? { checkpoint: toCompact, path: compactPath, first: compactFirst } : undefined
        if (!ephemeral && (parkedTurn || session.activeProc)) {
          // The same settings, and no history to hand over: the request goes to the process that
          // is still running (and keeps the background work alive).
          if (parkedTurn?.parked && !needsHandoff && parkedTurn.spawnKey === spawnKey && parkedTurn.acceptsMode(liveSettings.mode)) {
            if (session.starting === startup) session.starting = undefined
            return { stream: parkedTurn.resumeParked(promptText, options.abortSignal, options, liveSettings, compactInPlace, givenNow) }
          }
          // A change that needs a new process would stop the background work running now: the
          // user decides (once per process). Kept, the request goes to it with its own settings.
          // Only offered when the running process can take the chat's approval mode as asked: a
          // kept process never runs with other approvals than the user picked.
          const modeApplies = Boolean(parkedTurn?.acceptsMode(liveSettings.mode)) &&
            (!approvalsNeeded || Boolean(parkedTurn?.spawnKey.includes(APPROVE_TOOL_FULL_NAME)))
          if (parkedTurn?.parked && parkedTurn.backgroundRunning && !needsHandoff && modeApplies) {
            const key = relayKey(activeProfile.id, sessionID)
            const running = bridge.getActivity(sessionID, activeProfile.id)
            const keep =
              session.keptProcess === parkedTurn ||
              ((await bridge.askRestart(sessionID, running, AbortSignal.any([startup.signal, ...(options.abortSignal ? [options.abortSignal] : [])]))) === "keep")
            const status = startupStatus()
            if (status) return status
            if (keep && bridge.relayTurns.get(key) === parkedTurn && parkedTurn.parked) {
              session.keptProcess = parkedTurn
              if (session.starting === startup) session.starting = undefined
              return {
                stream: withLeadingNotice(
                  parkedTurn.resumeParked(promptText, options.abortSignal, options, {
                    model: liveSettings.model,
                    mode: liveSettings.mode,
                  }, compactInPlace, givenNow),
                  `kept-${randomUUID()}`,
                  KEPT_PROCESS_NOTICE,
                  localStatusMeta,
                ),
              }
            }
          }
          restartNotice = parkedTurn?.parked && parkedTurn.backgroundRunning ? (needsHandoff ? "handoff" : "settings") : false
          // This request's own startup must not be aborted by the interrupt.
          const own = session.starting
          session.starting = undefined
          bridge.interruptSession(sessionID, activeProfile.id)
          session.starting = own
        }

        if (resumeSessionId) {
          cliArgs.push("--resume", resumeSessionId)
        }

        const env = buildClaudeSpawnEnv(activeProfile, bridge.env)

        if (ephemeral && !Object.keys(env).some((k) => k.toUpperCase() === "CLAUDE_CODE_PROMPT_CACHE_TTL")) {
          // A throwaway title/generate run is never resumed: don't pay the one-hour cache-write
          // rate for it (Claude Code treats every -p run as the main conversation).
          env.CLAUDE_CODE_PROMPT_CACHE_TTL = "5m"
        }
        if (ephemeral) {
          // CLAUDE.md files (the profile's and the project's) would cost tokens on every title and
          // can steer it; OpenCode's request carries what it needs.
          env.CLAUDE_CODE_DISABLE_CLAUDE_MDS = "1"
        }
        const debugLog = openStreamDebugLog(sessionID, bridge.env ?? process.env)
        debugLog?.spawn(cliArgs)

        const relayActive = relayConfigPath !== null
        if (session.starting === startup) session.starting = undefined

        const host = new ClaudeSessionHost({
          bridge,
          runFollowUp: (followUp) => lm.doStream(followUp),
          profileMeta,
          localStatusMeta,
          activeProfile,
          sessionID,
          session,
          agent,
          ephemeral,
          subagent,
          initialOptions: options,
          cliArgs,
          env,
          promptText,
          givenIds: givenNow,
          compactFirst,
          toCompact,
          compactPath,
          liveSettings,
          spawnKey,
          approvalsNeeded,
          relayActive,
          handoffCheckpoint,
          attachmentDir,
          restartNotice,
          debugLog,
        })
        const stream = new ReadableStream<LanguageModelV3StreamPart>({
          start: (controller) => host.start(controller),
          cancel: () => host.cancelFirst(),
        })

        return { stream }
      },

      async doGenerate(options: LanguageModelV3CallOptions) {
        const { stream } = await lm.doStream(options)
        const reader = stream.getReader()
        let text = ""
        let reasoning = ""
        let finishReason: LanguageModelV3FinishReason = { unified: "stop", raw: "stop" }
        let usage: LanguageModelV3Usage = emptyUsage()

        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          if (value.type === "text-delta") text += value.delta
          else if (value.type === "reasoning-delta") reasoning += value.delta
          else if (value.type === "finish") {
            finishReason = value.finishReason
            usage = value.usage
          } else if (value.type === "error") {
            throw value.error
          }
        }

        const content: LanguageModelV3Content[] = []
        if (reasoning) content.push({ type: "reasoning", text: reasoning })
        if (text) content.push({ type: "text", text })
        return { content, finishReason, usage, warnings: [] }
      },
    }

    return lm as LanguageModelV3
  }
}

