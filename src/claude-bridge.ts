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
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs"
import { readFile, rename, rm, writeFile } from "node:fs/promises"
import { createHash, randomUUID } from "node:crypto"
import { homedir } from "node:os"
import { basename, dirname, extname, join, resolve } from "node:path"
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
import { ClaudeStreamTranslator, formatDuration, type MainCallUsage, type SubagentActivity } from "./stream-translator.js"
import { openStreamDebugLog, redactSecrets } from "./debug-stream.js"
import { createPrivateDir, writePrivateFileAtomic } from "./private-fs.js"
import { McpRelayServer, type McpCallToolResult, type McpToolDescriptor } from "./mcp-relay.js"
import {
  APPROVE_DESCRIPTOR,
  APPROVE_TOOL,
  BROWSER_DESCRIPTOR,
  BROWSER_TOOL,
  APPROVE_TOOL_FULL_NAME,
  RELAY_TOOL_PREFIX,
  RELAY_TOOL_TIMEOUT_MS,
  permissionAnswer,
  permissionRequestsFor,
  buildRelayToolSnapshot,
  buildFollowUpPrompt,
  steerMessagesAfterResults,
  extractToolResultsFromPrompt,
  relayKey,
  removeAllRelayMcpConfigs,
  removeRelayMcpConfig,
  writeRelayMcpConfig,
  type RelayToolInfo,
  type RelayToolSnapshot,
} from "./code-mode.js"
import { formatResetTime, parseRateLimitInfo, type ClaudeRateLimitSnapshot } from "./usage.js"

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

/** Orchestrator note for Code Mode: which OpenCode tools to use for what. */
export function codeModeNote(relayedTools: readonly string[]): string {
  const has = (name: string) => relayedTools.includes(name)
  const lines = ["OpenCode's own tools are available as `mcp__oc__<tool>`."]
  if (has("subagent")) {
    lines.push("For subagents, prefer `mcp__oc__subagent`: it runs a real OpenCode subagent, on any model.")
  }
  if (has("question")) lines.push("To ask the user something, use `mcp__oc__question`.")
  return lines.join("\n")
}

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

interface ManagedSession {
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
  compactWrite?: Promise<void>
  /** Inbox IDs already sent to Claude, including the last turn if it completed before delivery. */
  steeredMessages?: Set<string>
  /**
   * Side questions (/btw) sent with "send now", by inbox ID: answered by the live process at
   * once; shown in the running reply, or else when OpenCode delivers the message.
   */
  sideAnswers?: Map<string, { readonly question: string; readonly answer: Promise<string>; shown: boolean }>
  /** Bumped by resetSession: a turn that started before a reset must not resume the old session. */
  generation: number
}

/** A Claude turn that can span several OpenCode steps (one per relayed OpenCode tool round). */
interface RelayTurnHandle {
  readonly profileId: string
  /** The OpenCode agent the turn runs under (its permission rules apply to approvals). */
  readonly agent: string
  /** Relayed calls sent to OpenCode in the step that just ended, awaiting their results. */
  readonly dispatched: ReadonlySet<string>
  readonly capturedResults: Map<string, { text: string; isError: boolean }>
  isContinuation(options: LanguageModelV3CallOptions): boolean
  steer(id: string, text: string): boolean
  cancelSteerBoundary(id: string): void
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
   * request is only the wake-up for output Claude Code already produced) and streams on.
   */
  resumeParked(
    userText: string | undefined,
    abortSignal: AbortSignal | undefined,
    options: LanguageModelV3CallOptions,
    settings?: { readonly model: string; readonly mode?: string },
  ): ReadableStream<LanguageModelV3StreamPart>

  /**
   * The next step: hands OpenCode's results to the waiting MCP calls and streams on.
   * `steers` (messages the user sent while the tools ran) are kept for a real follow-up turn on
   * the same Claude session once this one ends, streamed into the same reply (Claude treats
   * instructions inside tool results as untrusted, so they can't ride along there); `options`
   * are this request's, which the follow-up reuses with its combined prompt.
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


/** A relayed call waits for Claude's own parallel tools to finish, at most this long. */
const RELAY_NATIVE_WAIT_MS = 120_000
const HISTORY_READ_MS = 2_000
const COMPACTION_WAIT_MS = 5 * 60_000
const COMPACTION_FAILED_NOTICE = "Claude Code could not confirm compaction. Continuing with your message."
const COMPACTION_TIMEOUT_NOTICE = "Claude Code compaction timed out. Your message is queued in Claude Code."
const STEER_NATIVE_WAIT_MS = 30_000
const STEER_ATTACH_MS = 15_000
const MAX_STEER_IDS = 64

function taggedUserId(message: LanguageModelV3Prompt[number]): string | undefined {
  const id = message.role === "user" ? message.providerOptions?.claudeMultiuser?.messageId : undefined
  return typeof id === "string" ? id : undefined
}

function latestUserId(options: LanguageModelV3CallOptions): string | undefined {
  const message = options.prompt.findLast((part) => part.role === "user")
  return (message && taggedUserId(message)) ?? options.headers?.["x-opencode-user-message-id"]
}

function readWithin<T>(read: () => Promise<T>, ms: number, signal?: AbortSignal): Promise<T | undefined> {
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
  // Claude Code 2.1.332 reserves up to 20k output + 13k for its summary. Give
  // smaller profiles enough headroom to compact just after OpenCode's ceiling.
  const openCodeReserve = Math.max(16_000, Math.round(window * 0.15))
  env.CLAUDE_CODE_AUTO_COMPACT_WINDOW = String(Math.min(1_000_000, window + Math.max(0, 34_000 - openCodeReserve)))
  env.DISABLE_TELEMETRY = "1"
  env.DISABLE_ERROR_REPORTING = "1"
  return env
}

export function claudeContextWindow(configured: number): number {
  // Claude Code clamps the configured window to at least 100k and the model's limit.
  return Math.min(1_000_000, Math.max(100_000, configured))
}

/** How long to wait for the CLI to exit (or continue) after a successful `result` line. */
export const RESULT_GRACE_MS = 15_000
/** A turn whose Claude Code produces nothing for this long (no OpenCode tool running) gets a notice. */
export const BACKGROUND_SILENCE_MS = 30 * 60_000
/** A turn silent for this long in all (the notice was shown, nobody acted) is stopped. */
export const SILENCE_STOP_MS = 2 * 60 * 60_000
/** How long Claude Code's background task list must stay empty after a result before input closes. */
export const IDLE_CLOSE_MS = 1_500
/** A Claude Code kept alive for background work is stopped after this long without output or the chat. */
export const PARKED_IDLE_MS = 2 * 60 * 60_000
/** A parked Claude Code whose background work all ended exits after this long without reacting. */
export const PARKED_SETTLE_MS = 15_000
/** Permission modes Claude Code can switch between while running (the others change what it is started with). */
const LIVE_PERMISSION_MODES = new Set(["bypassPermissions", "plan"])
/** A control request line for Claude Code (interrupt, stop a task, switch model or mode). */
function controlLine(request: Record<string, unknown>, id = `oc-${randomUUID()}`): string {
  return `${JSON.stringify({ type: "control_request", request_id: id, request })}\n`
}
/** The message that wakes an idle chat when background work finishes and Claude Code reacts. */
export const BACKGROUND_WAKE_TEXT = "Background work Claude Code started has finished. Its follow-up is below."
/** The wake-up text of 0.4.5, still in older chats' history. */
/** The message that wakes an idle chat when Claude Code's background work calls an OpenCode tool. */
export const RELAY_WAKE_TEXT = "Claude Code's background work is using an OpenCode tool. It runs below."
const LEGACY_WAKE_TEXTS: ReadonlySet<string> = new Set([
  "A background command Claude Code started has finished. Its follow-up is below.",
])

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
/** Shown in a reply the kept process answered instead of a new one. */
export const KEPT_PROCESS_NOTICE =
  "Answered by the Claude Code that is running your background work, with its current settings. " +
  "Your new effort, approval mode or tools apply once that work has finished (or after Reset session)."

/** Live subagent status goes to the GUI at most this often per chat. */
export const ACTIVITY_EMIT_INTERVAL_MS = 1_000

/** How long an approval request waits for its tool call to show up in Claude Code's stream. */
export const TOOL_USE_MATCH_WAIT_MS = 3_000

/**
 * Turn usage for OpenCode. Input is the last main-thread API call's input (the real context
 * size); `result.usage` from Claude Code sums every call of the turn, which inflates the
 * context several-fold on tool-heavy turns and makes OpenCode compact far too early.
 */
export function buildTurnUsage(
  lastCall: MainCallUsage | null,
  totalOutputTokens: number,
  resultUsage: any,
  /** The output count is exact (a later step of a relayed turn): no fallback for 0. */
  exactOutput = false,
): LanguageModelV3Usage {
  if (lastCall) {
    const total = lastCall.inputTokens + lastCall.cacheReadTokens + lastCall.cacheWriteTokens
    const output = exactOutput ? totalOutputTokens : totalOutputTokens || lastCall.outputTokens
    return {
      inputTokens: {
        total: total || undefined,
        noCache: lastCall.inputTokens,
        cacheRead: lastCall.cacheReadTokens,
        cacheWrite: lastCall.cacheWriteTokens,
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

/** Metadata key on a compaction checkpoint produced by this plugin (see index.ts compaction hook). */
export const CLAUDE_COMPACTION_METADATA_KEY = "claudeMultiuserCompaction"

export const COMPACTION_NOTE =
  "Claude Code keeps this conversation's full context in its own resumable session and compacts it itself, so no model call was made for this compaction. The sections below are a plain-text digest of the conversation for other models."

const CHECKPOINT_PREFIX = "<conversation-checkpoint>"
const CHECKPOINT_SUFFIX = "</conversation-checkpoint>"
const CHECKPOINT_PREAMBLE = "The following is a summary and serialized record of earlier conversation."
/** The plugin's per-request checkpoint annotation, always its own text part with exactly this shape. */
const ANNOTATION_PART_RE = /^\n<!-- claude-(foreign|own)-checkpoint:([A-Za-z0-9_.-]+) -->$/

function annotationId(part: any): string | undefined {
  if (part?.type !== "text" || typeof part.text !== "string") return undefined
  return ANNOTATION_PART_RE.exec(part.text)?.[2]
}

/**
 * Plain text of a message in OpenCode's or the AI SDK's shape, without the plugin's
 * annotation part or (in assistant messages) its local notices.
 */
function plainMessageText(msg: any): string {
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
function isCheckpointText(text: string): boolean {
  const body = text.trim()
  return (
    body.startsWith(CHECKPOINT_PREFIX) &&
    body.endsWith(CHECKPOINT_SUFFIX) &&
    body.includes(CHECKPOINT_PREAMBLE) &&
    body.includes("<summary>") &&
    body.includes("</summary>")
  )
}

function isCheckpointMessage(msg: any): boolean {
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
const SILENCE_NOTICE_RE =
  /^(?:No output from Claude Code for [^\n]{1,20}\.[\s\S]{0,600}press Stop\.|Claude Code produced no output for [^\n]{1,20}, so this answer was stopped\.)$/
/** Notices the bridge appends to a reply; recognised by text when a model switch stripped their metadata. */
const LIMIT_NOTICE_RE =
  /^[^\n]{1,200}: (?:5-hour limit|weekly limit|usage limit) reached(?:, resets [^\n]{1,80})?\. Switch to another Claude profile to continue\.$/

function hasLocalStatusMeta(holder: any, profileId?: string): boolean {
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
function isLocalNoticePart(part: any, profileId?: string): boolean {
  if (hasLocalStatusMeta(part, profileId)) return true
  if (part?.type !== "text" || typeof part.text !== "string") return false
  const text = part.text.trim()
  return text === PLUGIN_RELOAD_NOTICE || text === COMPACTION_FAILED_NOTICE ||
    text === COMPACTION_TIMEOUT_NOTICE || LIMIT_NOTICE_RE.test(text) || SILENCE_NOTICE_RE.test(text) ||
    text === KEPT_PROCESS_NOTICE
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

async function saveCompactedCheckpoint(path: string, checkpoint: string): Promise<void> {
  const temp = `${path}.${randomUUID()}.tmp`
  try {
    await writeFile(temp, checkpoint, { mode: 0o600, flag: "wx" })
    await rename(temp, path)
  } catch {
    await rm(temp, { force: true }).catch(() => {})
  }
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

function oneLine(text: string, max: number): string {
  const flat = text.replace(/\s+/g, " ").trim()
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat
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
  const turns = history
    .filter((m) => !isAnyLocalStatus(m))
    .map((m) => ({ role: m.role as string, text: plainMessageText(m) }))
    .filter((t) => t.text)
  const users = turns.filter((t) => t.role === "user")
  const objective = users[0] ? oneLine(users[0].text, 300) : "(none)"
  const latest = users.length > 0 ? oneLine(users[users.length - 1].text, 300) : "(none)"
  const lines = turns.map((t) => `${t.role === "user" ? "[User]" : "[Assistant]"}: ${t.text}`)
  const kept: string[] = []
  let total = 0
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i].length > maxChars ? `${lines[i].slice(0, maxChars)}${HANDOFF_TRUNCATION_MARKER}` : lines[i]
    if (kept.length > 0 && total + line.length + 2 > maxChars) break
    kept.unshift(line)
    total += line.length + 2
  }
  return [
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
    ...(kept.length > 0 ? ["", ...kept] : []),
  ].join("\n")
}

function emptyUsage(): LanguageModelV3Usage {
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
      const parsed = JSON.parse(readFileSync(filePath, "utf8"))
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
}

const MAX_HANDLED_CHECKPOINTS = 50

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
      if (entry.chrome !== undefined || entry.codeMode !== undefined || entry.mode !== undefined || entry.handledCheckpoints?.length) out[k] = entry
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

function extractCurrentUserPromptText(content: unknown, saveAttachment?: SaveAttachment): string {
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

const EXTENSION_BY_MEDIA_TYPE: Readonly<Record<string, string>> = {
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
    createPrivateDir(dirname(dir))
    if (lstatSync(dirname(dir)).isSymbolicLink()) throw new Error("Refusing to save attachments through a symlinked folder")
    createPrivateDir(dir)
    if (lstatSync(dir).isSymbolicLink()) throw new Error("Refusing to save attachments through a symlinked folder")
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
 * Returns true if the prompt contains assistant turns after this profile's last turn
 * (i.e. the user switched to another model or profile and switched back).
 */
export function hasUnseenForeignAssistantHistory(
  prompt: LanguageModelV3Prompt,
  profileId: string,
): boolean {
  const nonSystem = prompt.filter((m) => m.role !== "system")
  if (nonSystem.length === 0) return false

  let lastOwnIdx = -1
  for (let i = nonSystem.length - 1; i >= 0; i--) {
    if (isLocalStatusMessage(nonSystem[i], profileId)) continue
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

/**
 * True when the request looks like a Claude Code slash command or skill (`/name args`).
 * Paths such as `/usr/bin/foo` don't match because the name must be followed by
 * whitespace or the end of the text.
 */
export function isCliSlashCommand(text: string): boolean {
  return /^\/[A-Za-z][\w:.-]*(?:\s|$)/.test(text.trim())
}

/** Blank line between paragraphs of plugin text. */
const PARA = String.fromCharCode(10, 10)

/** sideQuestion() errors meaning the process couldn't take the question at all. */
const NOT_RUNNING_SIDE_ERRORS: ReadonlySet<string> = new Set(["Claude Code is not running.", "Claude Code closed its input."])
/** How long a reply's end waits for side answers spliced into it before saying they're late. */
const SIDE_SPLICE_WAIT_MS = 20_000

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
function sideAnswerText(question: string, answer: string, quote: boolean): string {
  return quote ? `/btw ${oneLine(question, 200)}\n\n${answer}` : answer
}

/** Text of the final prompt message when it is a user message, otherwise null. */
function latestUserMessageText(prompt: LanguageModelV3Prompt): string | null {
  const nonSystem = prompt.filter((m) => m.role !== "system")
  const last = nonSystem[nonSystem.length - 1]
  if (!last || last.role !== "user") return null
  return extractTextOnly(last.content)
}

function userInputLine(text: string): string {
  return `${JSON.stringify({ type: "user", message: { role: "user", content: text } })}\n`
}

/** Saves an attachment and returns a file path or URL Claude can open, or null to skip it. */
export type SaveAttachment = (part: {
  readonly data: unknown
  readonly mediaType: string
  readonly filename?: string
}) => string | null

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
      pinned = `${pinned.slice(0, Math.max(0, cap - HANDOFF_TRUNCATION_MARKER.length - 2))}${HANDOFF_TRUNCATION_MARKER}`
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
  return lines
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


export function summarizeTitleFromMessages(messages: readonly any[]): string | undefined {
  for (const msg of messages) {
    if (msg?.role !== "user") continue
    const text = extractTextOnly(msg.content).replace(/\s+/g, " ").trim()
    if (!text) continue
    return text.length > 60 ? `${text.slice(0, 57)}...` : text
  }
  return undefined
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
  private readonly resultGraceMs: number
  private readonly backgroundSilenceMs: number
  private readonly silenceStopMs: number
  private readonly idleCloseMs: number
  private readonly parkedIdleMs: number
  private readonly parkedSettleMs: number
  private readonly wakeSession?: ClaudeBridgeManagerOptions["wakeSession"]
  private readonly readSessionContext?: ClaudeBridgeManagerOptions["readSessionContext"]
  private readonly historyReadMs: number
  private readonly compactWaitMs: number
  private readonly steerWaitMs: number
  private readonly steerAttachMs: number
  private readonly relayNativeWaitMs: number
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
  /** Latest rate-limit snapshot per profile, from `rate_limit_event` stream lines. */
  private readonly rateLimits = new Map<string, ClaudeRateLimitSnapshot>()
  private readonly onRateLimit?: (profileId: string, snapshot: ClaudeRateLimitSnapshot) => void
  private readonly onActivity?: (profileId: string, sessionID: string, items: readonly SubagentActivity[]) => void
  /** Live subagent status per relay key, with the translator (process) that reported it. */
  private readonly activity = new Map<string, { owner: object; items: SubagentActivity[] }>()
  /** The newest Claude process (translator) of each chat: only it may change the chat's status. */
  private readonly activityOwners = new Map<string, object>()
  private readonly activityEmits = new Map<string, { at: number; timer?: ReturnType<typeof setTimeout> }>()
  /** Code Mode: the loopback MCP server Claude Code reaches OpenCode's tools through. */
  private readonly relay: McpRelayServer
  /** OpenCode's tools per profile and thread (from the context hook), as relayed to Claude. */
  private readonly toolSnapshots = new Map<string, RelayToolSnapshot>()
  /** The running Claude turn per OpenCode session that relayed calls belong to. */
  private readonly relayTurns = new Map<string, RelayTurnHandle>()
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
   */
  private readonly openToolUses = new Map<string, Map<string, { name: string; input: string | undefined; claimed: boolean }>>()
  private readonly toolUseWaiters = new Map<string, Set<() => void>>()
  private readonly assertPermission?: ClaudeBridgeManagerOptions["assertPermission"]
  private readonly cancelPermission?: ClaudeBridgeManagerOptions["cancelPermission"]
  private readonly activeProcs = new Set<ChildProcess>()
  private readonly procTeardown = new WeakMap<ChildProcess, (reason: "interrupted" | "disposed") => void>()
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

  private setStoredClaudeSessionId(profile: ClaudeProfileInfo, sessionID: string, claudeSessionId: string): void {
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
      return entry.chrome === undefined && entry.codeMode === undefined && entry.mode === undefined && !entry.handledCheckpoints?.length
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

  /** Recorded (and persisted) only when the handoff turn completed, so a failed handoff retries. */
  private markCheckpointHandled(profile: ClaudeProfileInfo, sessionID: string, checkpointId: string): void {
    this.updateSettings(profile, sessionID, (entry) => {
      const handled = (entry.handledCheckpoints ?? []).filter((id) => id !== checkpointId)
      handled.push(checkpointId)
      entry.handledCheckpoints = handled.slice(-MAX_HANDLED_CHECKPOINTS)
    })
  }

  checkpointOwner(profileId: string, sessionID: string): { profileId: string; claudeSessionId: string } | undefined {
    const claudeSessionId = this.sessionMaps.get(profileId)?.[sessionID]
    return claudeSessionId ? { profileId, claudeSessionId } : undefined
  }

  /** Some hosts replay only the checkpoint text into model context; ownership is on the stored event. */
  restoreCheckpointMetadata(sessionID: string, messages: any[]): Promise<void> | undefined {
    const readContext = this.readSessionContext
    const index = messages.findLastIndex(isCheckpointMessage)
    if (!readContext || index < 0) return
    const checkpoint = messages[index]
    if (checkpoint.metadata?.[CLAUDE_COMPACTION_METADATA_KEY]) return
    const text = plainMessageText(checkpoint)
    const summary = text.slice(text.indexOf("<summary>") + "<summary>".length, text.lastIndexOf("</summary>")).trim()
    return readWithin(() => readContext(sessionID), this.historyReadMs).then((stored) => {
      const applied = (stored as readonly any[] | undefined)?.findLast((message) =>
        message?.type === "compaction" && message.status === "completed",
      )
      const owner = applied?.metadata?.[CLAUDE_COMPACTION_METADATA_KEY]
      if (owner && applied.id && typeof applied.summary === "string" && applied.summary.trim() === summary) {
        messages[index] = {
          ...checkpoint,
          metadata: { ...checkpoint.metadata, [CLAUDE_COMPACTION_METADATA_KEY]: { ...owner, checkpointId: applied.id } },
        }
      }
    })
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
    })
  }
  /**
   * Spawns `claude` with `args`. The prompt goes over stdin (`stdinText`), never on the command
   * line: argv is visible to other processes and, through a `.cmd` wrapper, parsed by cmd.exe.
   */
  private spawnClaude(
    args: readonly string[],
    env: NodeJS.ProcessEnv,
    stdinText?: string,
    keepInputOpen = false,
  ): ChildProcess {
    const stdio: ["pipe" | "ignore", "pipe", "pipe"] = [stdinText === undefined ? "ignore" : "pipe", "pipe", "pipe"]
    const feed = (child: ChildProcess): ChildProcess => {
      if (stdinText !== undefined && child.stdin) {
        child.stdin.on("error", () => {})
        // Streaming input stays open until the caller ends it (see the turn's closeInput).
        if (keepInputOpen) child.stdin.write(stdinText, "utf8")
        else child.stdin.end(stdinText, "utf8")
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

  private killProc(proc: ChildProcess): void {
    killProcessTree(proc, this.execFileFn ?? childProcess.execFile, this.platform ?? process.platform)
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
      autoCompactWindow: profile.autoCompactWindow,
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

  /** Tracks Claude Code's own tool calls from its stream (see {@link openToolUses}). */
  private noteToolUses(key: string, msg: any): void {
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
      if (turn?.steer(id, text)) return true
    }
    return false
  }

  cancelSteerBoundary(sessionID: string, id: string): void {
    for (const profile of this.profileList) {
      this.relayTurns.get(relayKey(profile.id, sessionID))?.cancelSteerBoundary(id)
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
    session.sideAnswers?.clear()
    session.attemptedCheckpoint = undefined
    if (previousClaudeId) {
      void (session.compactWrite ?? Promise.resolve()).then(() =>
        rm(checkpointPath(profile, sessionID, previousClaudeId), { force: true }).catch(() => {}),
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
   */
  private setActivity(key: string, owner: object | null, items: SubagentActivity[]): void {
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

  private recordRateLimit(profileId: string, info: unknown): void {
    const snapshot = parseRateLimitInfo(info)
    if (!snapshot) return
    this.rateLimits.set(profileId, snapshot)
    try {
      this.onRateLimit?.(profileId, snapshot)
    } catch {}
  }

  /**
   * A clear message when Claude Code rejected this turn on a usage limit, else null. Only the
   * snapshot this turn's own process reported, with an overall `rejected` status, counts.
   */
  private rateLimitMessage(profile: ClaudeProfileInfo, snapshot: ClaudeRateLimitSnapshot | null): string | null {
    if (!snapshot || snapshot.status !== "rejected") return null
    const names: Record<string, string> = { five_hour: "5-hour limit", seven_day: "weekly limit" }
    const typed = snapshot.rateLimitType ? snapshot.windows[snapshot.rateLimitType] : undefined
    const rejected: [string, { resetsAt?: number }] | undefined =
      snapshot.rateLimitType && typed?.status === "rejected"
        ? [snapshot.rateLimitType, typed]
        : Object.entries(snapshot.windows).find(([, w]) => w.status === "rejected")
    const [name, window] = rejected ?? [snapshot.rateLimitType ?? "", { resetsAt: snapshot.resetsAt }]
    const label = names[name] ?? "usage limit"
    const resetsAt = window.resetsAt ?? snapshot.resetsAt
    let when = ""
    if (resetsAt !== undefined) {
      const minutes = Math.max(0, Math.round((resetsAt * 1000 - Date.now()) / 60_000))
      const relative = minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes}m`
      when = `, resets ${formatResetTime(resetsAt)} (in ${relative})`
    }
    return `${profile.name}: ${label} reached${when}. Switch to another Claude profile to continue.`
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
      if (claudeSessionId) {
        void (session?.compactWrite ?? Promise.resolve()).then(() =>
          rm(checkpointPath(profile, sessionID, claudeSessionId), { force: true }).catch(() => {}),
        )
      }
      this.clearStoredClaudeSessionId(profile, sessionID)
      this.clearSettings(profile, sessionID)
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
            finishReason: { unified: "stop", raw },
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
                controller.enqueue({ type: "finish", finishReason: { unified: "stop", raw: "side_question_shown" }, usage: emptyUsage(), providerMetadata: localStatusMeta })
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
        return withSideQuestions(options)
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
        const isWakeMessage = (message: any) => {
          if (message?.role !== "user") return false
          const text = plainMessageText(message)
          return text === BACKGROUND_WAKE_TEXT || text === RELAY_WAKE_TEXT || LEGACY_WAKE_TEXTS.has(text)
        }
        const rawTail = rawPrompt
          .slice(rawPrompt.findLastIndex((m: any) => m.role === "assistant" || m.role === "tool" || isCheckpointMessage(m)) + 1)
          .filter((m: any) => m.role === "user")
        const wakeOnly = rawTail.length > 0 && rawTail.every(isWakeMessage)
        const promptMessages = wakeOnly ? rawPrompt : rawPrompt.filter((m: any) => !isWakeMessage(m))
        let turnPrompt = promptMessages

        if (requestKind === "compaction") {
          // Claude Code keeps the full context in its own resumable session and compacts it
          // itself, so a model call here would only re-read the whole session at full cost.
          // Answer with a plain-text digest that other models can use after a handoff.
          return localStatusReply(buildCompactionSummary(promptMessages as any[], { dropLastUser: true }), "compaction_local", compactionMeta)
        }

        // Titles and other one-off generations must not run inside (or interrupt) the
        // session's resumable Claude conversation.
        const ephemeral = requestKind === "title" || requestKind === "generate"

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
                controller.enqueue({ type: "finish", finishReason: { unified: "stop", raw: "background_wake_idle" }, usage: emptyUsage(), providerMetadata: localStatusMeta })
                controller.close()
              },
            }),
          }
        }

        if (!ephemeral) {
          // Code Mode: the next step of a turn that is waiting on relayed OpenCode tools. Its
          // prompt carries OpenCode's results for them: hand those back to the same Claude turn.
          const relayTurn = bridge.relayTurns.get(relayKey(activeProfile.id, sessionID))
          if (relayTurn?.detached) {
            const results = extractToolResultsFromPrompt(promptMessages, relayTurn.dispatched)
            if (results.size > 0 || relayTurn.isContinuation(options)) {
              const steers = steerMessagesAfterResults(promptMessages, relayTurn.dispatched)
              return {
                stream: relayTurn.continueWith(results, options.abortSignal, steers, options, options.toolChoice?.type !== "none"),
              }
            }
          }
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
          const newUsers = tailUsers.filter((message) => !session.steeredMessages?.has(taggedUserId(message) ?? ""))
          if (tailUsers.length > 1 && tailUsers.every(taggedUserId) && newUsers.length) {
            turnPrompt = [...promptMessages.slice(0, lastBoundary + 1), {
              role: "user", content: newUsers.flatMap((message) => message.content),
            }]
          } else if (userId && session.steeredMessages?.has(userId)) {
            return {
              stream: new ReadableStream<LanguageModelV3StreamPart>({
                start(controller) {
                  controller.enqueue({ type: "stream-start", warnings: [] })
                  controller.enqueue({ type: "finish", finishReason: { unified: "stop", raw: "already_steered" }, usage: emptyUsage(), providerMetadata: profileMeta })
                  controller.close()
                },
              }),
            }
          }
        }

        // A foreign compaction checkpoint (annotated in this request's prompt by the context
        // hook) hides turns the Claude session never saw: hand off for it, once.
        const handoffCheckpoint = ephemeral
          ? undefined
          : bridge.checkpointNeedingHandoff(activeProfile.id, sessionID, promptMessages)
        const needsHandoff =
          !ephemeral &&
          (handoffCheckpoint !== undefined || hasUnseenForeignAssistantHistory(promptMessages, activeProfile.id))
        let resumeSessionId = ephemeral ? null : bridge.getStoredClaudeSessionId(activeProfile.id, sessionID)

        // A handoff starts a new Claude session; the stored one is kept until the new one's id
        // arrives (it replaces it), so a handoff that fails early loses nothing.
        if (resumeSessionId && needsHandoff) resumeSessionId = null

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
        if (checkpoint && resumeSessionId && checkpoint.startsWith(`${checkpointSessionKey(sessionID, resumeSessionId)}.`) &&
            session.attemptedCheckpoint !== checkpoint) {
          const path = checkpointPath(activeProfile, sessionID, resumeSessionId)
          const signal = options.abortSignal ? AbortSignal.any([startup.signal, options.abortSignal]) : startup.signal
          const compacted = await readWithin(() => readFile(path, { encoding: "utf8", signal }), bridge.historyReadMs, signal)
          const stopped = startupStatus()
          if (stopped) return stopped
          if (compacted !== checkpoint) {
            toCompact = checkpoint
            compactPath = path
          }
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
        if ((relaySnapshot && relaySnapshot.descriptors.length > 0) || approvalsNeeded || offerBrowser) {
          const key = relayKey(activeProfile.id, sessionID)
          let startError: unknown
          try {
            await bridge.relay.start()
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
          try {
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
        let savedAttachments = false
        const promptText = buildClaudePrompt(turnPrompt, {
          isResuming: Boolean(resumeSessionId),
          maxHandoffChars: bridge.maxHandoffChars,
          profileId: activeProfile.id,
          orchestrator: !ephemeral,
          relayedTools,
          saveAttachment: ephemeral
            ? undefined
            : createAttachmentSaver(attachmentDir, () => {
                savedAttachments = true
              }),
        })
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
          cliArgs.push("--no-session-persistence")
        } else if (session.chrome) {
          cliArgs.push("--chrome")
        }

        if (savedAttachments) {
          // Lets Claude read the saved attachments in every approval mode.
          cliArgs.push("--add-dir", attachmentDir)
        }

        if (relayConfigPath) {
          // The relay's tools are always allowed (OpenCode applies its own permissions when it
          // runs them). Claude Code's own question tool can't reach the user under -p.
          cliArgs.push("--mcp-config", relayConfigPath, "--allowedTools", "mcp__oc")
          if (relayedTools.includes("question")) cliArgs.push("--disallowedTools", "AskUserQuestion")
          if (approvalsNeeded) cliArgs.push("--permission-prompt-tool", APPROVE_TOOL_FULL_NAME)
        }

        // The model and the plain permission modes switch on the running process; the rest is fixed at spawn.
        const liveSettings = { model: String(cliArgs[cliArgs.indexOf("--model") + 1]), mode: String(cliArgs[cliArgs.indexOf("--permission-mode") + 1]) }
        const spawnKey = canonicalJson(cliArgs.map((arg, i) =>
          cliArgs[i - 1] === "--model" ? "<model>" : cliArgs[i - 1] === "--permission-mode" && LIVE_PERMISSION_MODES.has(arg) ? "<mode>" : arg,
        ))
        const parkedTurn = ephemeral ? undefined : bridge.relayTurns.get(relayKey(activeProfile.id, sessionID))
        let restartNotice = false
        if (!ephemeral && (parkedTurn || session.activeProc)) {
          // The same settings, and no history to hand over: the request goes to the process that
          // is still running (and keeps the background work alive).
          if (parkedTurn?.parked && !needsHandoff && !toCompact && parkedTurn.spawnKey === spawnKey && parkedTurn.acceptsMode(liveSettings.mode)) {
            if (session.starting === startup) session.starting = undefined
            return { stream: parkedTurn.resumeParked(promptText, options.abortSignal, options, liveSettings) }
          }
          // A change that needs a new process would stop the background work running now: the
          // user decides (once per process). Kept, the request goes to it with its own settings.
          // Only offered when the running process can take the chat's approval mode as asked: a
          // kept process never runs with other approvals than the user picked.
          const modeApplies = Boolean(parkedTurn?.acceptsMode(liveSettings.mode)) &&
            (!approvalsNeeded || Boolean(parkedTurn?.spawnKey.includes(APPROVE_TOOL_FULL_NAME)))
          if (parkedTurn?.parked && parkedTurn.backgroundRunning && !needsHandoff && !toCompact && modeApplies) {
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
                  }),
                  `kept-${randomUUID()}`,
                  KEPT_PROCESS_NOTICE,
                  localStatusMeta,
                ),
              }
            }
          }
          restartNotice = Boolean(parkedTurn?.parked && parkedTurn.backgroundRunning)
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
        const debugLog = openStreamDebugLog(sessionID, bridge.env ?? process.env)
        debugLog?.spawn(cliArgs)

        let cancelStep: ((owner: ReadableStreamDefaultController<LanguageModelV3StreamPart>) => void) | undefined
        let firstStep: ReadableStreamDefaultController<LanguageModelV3StreamPart>
        const relayActive = relayConfigPath !== null
        if (session.starting === startup) session.starting = undefined

        const stream = new ReadableStream<LanguageModelV3StreamPart>({
          start(controller) {
            firstStep = controller
            let child: ChildProcess
            try {
              child = bridge.spawnClaude(
                cliArgs,
                env,
                userInputLine(compactFirst ? "/compact" : promptText),
                true,
              )
              if (child.stdin && toCompact && compactPath) {
                // Sending /compact spends the attempt, even if Claude later fails or exits.
                session.attemptedCheckpoint = toCompact
                const path = compactPath
                const checkpoint = toCompact
                session.compactWrite = (session.compactWrite ?? Promise.resolve()).then(() => saveCompactedCheckpoint(path, checkpoint))
              }
              if (!ephemeral) bridge.openToolUses.delete(relayKey(activeProfile.id, sessionID))
            } catch (err) {
              const errObj = err instanceof Error ? err : new Error(String(err))
              session.lastError = errObj.message
              controller.enqueue({ type: "stream-start", warnings: [] })
              controller.enqueue({ type: "error", error: errObj })
              controller.close()
              return
            }
            if (!ephemeral) {
              session.activeProc = child
              session.lastError = null
            }
            bridge.activeProcs.add(child)

            /** The turn is over: no more output from this Claude process. */
            let closed = false
            let finished = false
            let terminatedExternally = false
            let blockCounter = 0
            let stderrBuf = ""
            let rl: ReturnType<typeof createInterface> | undefined
            /** Last successful `result` line; the turn ends when the process exits. */
            let pendingResult: any = null
            let awaitingCompactResult = compactFirst
            let promptSent = !compactFirst
            let sawCompactBoundary = false
            let compactTimer: ReturnType<typeof setTimeout> | undefined
            /** The rate-limit snapshot this turn's own process reported last. */
            let turnRateLimit: ClaudeRateLimitSnapshot | null = null
            let resultGraceTimer: ReturnType<typeof setTimeout> | undefined
            /** Claude Code's input is closed: it exits once it has nothing left to do. */
            let inputClosed = false
            /** Ends a turn whose Claude Code went silent for long (no output, no OpenCode tool running). */
            let silenceTimer: ReturnType<typeof setTimeout> | undefined
            /** Closes input once Claude Code has stayed idle briefly (an empty task list can be momentary). */
            let closeTimer: ReturnType<typeof setTimeout> | undefined
            /**
             * The reply is done and Claude Code stays alive for background work: the OpenCode
             * request has ended, the chat is idle. The next request (or Claude Code's own reaction
             * to a finished command, which wakes the chat) attaches to this same process.
             */
            let parked = false
            let parkedTimer: ReturnType<typeof setTimeout> | undefined
            let wakeRequested = false
            /**
             * The chat was woken only to run OpenCode tools a background subagent called: no main
             * run is going on, so once those calls are answered the chat goes idle again.
             */
            let relayWake = false
            /** The main agent started a run of its own since the process parked. */
            let runSinceParked = false
            let parkedIdleTimer: ReturnType<typeof setTimeout> | undefined
            /** Switch requests sent to the running process, by id, so a refusal can be shown. */
            const controlNotes = new Map<string, { readonly what: string; readonly undo: () => void }>()
            /** Side questions (/btw) waiting for Claude Code's answer, by request id. */
            const sideQuestions = new Map<string, { resolve: (answer: string) => void; reject: (err: Error) => void }>()
            /** Claude Code only switches to bypass mode when it was started in it. */
            const launchedBypass = liveSettings.mode === "bypassPermissions"
            /** An interrupt was sent: the next result is the interrupted run's own, not an answer. */
            let interruptPending = false
            let interruptTimer: ReturnType<typeof setTimeout> | undefined

            // A Code Mode turn can span several OpenCode steps: each relayed OpenCode tool round
            // ends the current step's stream, and the next step attaches a new one.
            /** The current step's stream; undefined between steps (OpenCode is running tools). */
            let ctrl: ReadableStreamDefaultController<LanguageModelV3StreamPart> | undefined = controller
            let cancelOwner: ReadableStreamDefaultController<LanguageModelV3StreamPart> | undefined = ctrl
            let cancelFollowUp: (() => void) | undefined
            /** The current step's abort signal. */
            let stepSignal: AbortSignal | undefined = options.abortSignal
            /** Output produced between steps, delivered at the start of the next one. */
            const buffered: LanguageModelV3StreamPart[] = []
            let bufferSize = 0
            interface PendingRelayCall {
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
            const argsKeyOf = (args: unknown): string => {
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
            const relayPending = new Map<string, PendingRelayCall>()
            const dispatched = new Set<string>()
            const capturedResults = new Map<string, { text: string; isError: boolean }>()
            const stopped = new AbortController()
            const awaitingDelivery = new Set<string>()
            const queuedUsers = new Set<string>()
            let detachedForSteer = false
            let recovering = false
            let steerDeadline = 0
            let detachTimer: ReturnType<typeof setTimeout> | undefined
            // Stream attachment, inbox admission and process output all mutate the same turn.
            // Drain synchronously; async history reads rejoin the queue once they settle.
            const mutations: Array<() => void> = []
            let draining = false
            const serial = (mutation: () => void) => {
              mutations.push(mutation)
              if (draining) return
              draining = true
              try {
                while (mutations.length) mutations.shift()!()
              } finally {
                draining = false
              }
            }
            let flushTimer: ReturnType<typeof setTimeout> | undefined
            /** When this step first emitted a relayed call (bounds its wait for Claude's own tools). */
            let relayStepSince: number | undefined
            /** Output tokens already reported in earlier steps' finish parts. */
            let reportedOutput = 0
            let stepsEnded = 0
            /** Usage for the finish of the current step: later steps report only their own output. */
            const stepUsage = (resultUsage: unknown) => {
              const total = translator.totalOutputTokens
              const delta = total - reportedOutput
              reportedOutput = total
              return buildTurnUsage(translator.lastCallUsage, delta, stepsEnded > 0 ? undefined : resultUsage, stepsEnded > 0)
            }
            /** False once OpenCode's step limit is reached (toolChoice none): no more relayed calls. */
            let toolsAllowed = options.toolChoice?.type !== "none"
            /** Messages the user sent during relayed tool rounds (all rounds): a follow-up turn later. */
            const steerMessages: any[] = []
            /** The latest step's request options (the follow-up reuses them). */
            let latestOptions: LanguageModelV3CallOptions = options

            /**
             * Ends this turn without a finish and streams the follow-up turn (the user's message,
             * resumed on the same Claude session) into the same reply. False when there is none.
             */
            const chainFollowUp = (): boolean => {
              const target = ctrl
              if (steerMessages.length === 0 || !target || ephemeral) return false
              const prompt = buildFollowUpPrompt(latestOptions.prompt, steerMessages)
              steerMessages.length = 0
              // Output of this turn not reported yet: added to the follow-up's (single) finish.
              const carriedOutput = Math.max(0, translator.totalOutputTokens - reportedOutput)
              reportedOutput = translator.totalOutputTokens
              ctrl = undefined
              closed = true
              cleanupProc()
              pipeFollowUp(target, prompt, carriedOutput)
              return true
            }

            /**
             * Runs the follow-up turn (by now this turn has ended, so the request takes the normal,
             * resumed path) and streams it into `target`, the current step's stream.
             */
            const pipeFollowUp = (
              target: ReadableStreamDefaultController<LanguageModelV3StreamPart>,
              prompt: LanguageModelV3Prompt,
              carriedOutput: number,
            ) => {
              const run = () => lm.doStream({ ...latestOptions, prompt })
              let reader: ReadableStreamDefaultReader<LanguageModelV3StreamPart> | undefined
              let cancelled = false
              cancelFollowUp = () => {
                cancelled = true
                void reader?.cancel()
              }
              void (async () => {
                try {
                  const { stream: next } = await run()
                  reader = next.getReader()
                  if (cancelled) await reader.cancel()
                  while (true) {
                    const { done, value } = await reader.read()
                    if (done) break
                    if (value.type === "stream-start") continue
                    if (value.type === "finish" && carriedOutput > 0) {
                      const out = (value.usage.outputTokens.total ?? 0) + carriedOutput
                      target.enqueue({
                        ...value,
                        usage: { ...value.usage, outputTokens: { ...value.usage.outputTokens, total: out, text: out } },
                      })
                      continue
                    }
                    target.enqueue(value)
                  }
                } catch (err) {
                  try {
                    target.enqueue({ type: "error", error: err instanceof Error ? err : new Error(String(err)) })
                  } catch {}
                } finally {
                  try {
                    target.close()
                  } catch {}
                }
              })()
            }
            /** The turn ended normally (a result or a clean exit), not by an error or a signal. */
            let cleanEnd = false

            const safeEnqueue = (part: LanguageModelV3StreamPart) => {
              if (closed) return
              if (!ctrl) {
                bufferSize += "delta" in part && typeof part.delta === "string" ? part.delta.length : 0
                if (buffered.length >= 8_192 || bufferSize > 2_000_000) {
                  // A parked Claude Code keeps its background work: output nobody could read is dropped instead.
                  if (parked) return
                  relayHandle.abandon("OpenCode did not attach before the Claude output buffer filled.")
                  return
                }
                buffered.push(part)
                return
              }
              try {
                ctrl.enqueue(part)
              } catch {}
            }

            const activityKey = relayKey(activeProfile.id, sessionID)
            // This process's activity replaces any earlier process's (whose late updates are ignored).
            if (!ephemeral && bridge.activity.has(activityKey)) bridge.setActivity(activityKey, null, [])
            const translator: ClaudeStreamTranslator = new ClaudeStreamTranslator(safeEnqueue, profileMeta, {
              ...(relayActive ? { suppressTool: (name: string) => name.startsWith(RELAY_TOOL_PREFIX) } : {}),
              ...(ephemeral ? {} : { onActivity: () => bridge.setActivity(activityKey, translator, translator.activity) }),
            })
            if (!ephemeral) bridge.activityOwners.set(activityKey, translator)

            const relayError = (text: string): McpCallToolResult => ({ content: [{ type: "text", text }], isError: true })

            /** Answers every relayed call still waiting (the turn ended or was superseded). */
            const failPendingRelays = (text: string) => {
              for (const pending of relayPending.values()) {
                if (pending.resolved) continue
                pending.resolved = true
                pending.cleanup?.()
                if (pending.waiting) pending.resolve(relayError(text))
              }
              relayPending.clear()
            }

            const unregisterRelay = () => {
              clearTimeout(detachTimer)
              const key = relayKey(activeProfile.id, sessionID)
              if (bridge.relayTurns.get(key) === relayHandle) bridge.relayTurns.delete(key)
            }

            const cleanupProc = () => {
              stopped.abort()
              for (const side of sideQuestions.values()) side.reject(new Error("Claude Code ended before it answered the side question."))
              sideQuestions.clear()
              clearTimeout(compactTimer)
              if (resultGraceTimer) {
                clearTimeout(resultGraceTimer)
                resultGraceTimer = undefined
              }
              if (silenceTimer) {
                clearTimeout(silenceTimer)
                silenceTimer = undefined
              }
              if (closeTimer) {
                clearTimeout(closeTimer)
                closeTimer = undefined
              }
              clearTimeout(parkedTimer)
              parkedTimer = undefined
              clearTimeout(parkedIdleTimer)
              parkedIdleTimer = undefined
              clearTimeout(interruptTimer)
              interruptTimer = undefined
              if (flushTimer) {
                clearTimeout(flushTimer)
                flushTimer = undefined
              }
              // Tool calls of an ended process can't be asked about any more (a newer process of
              // this thread has already started from a clean slate).
              if (!ephemeral && (session.activeProc === child || session.activeProc === undefined)) {
                bridge.openToolUses.delete(relayKey(activeProfile.id, sessionID))
              }
              // Nothing this process started is running any more (a newer process's status stays).
              translator.stop()
              if (!ephemeral) bridge.setActivity(activityKey, translator, [])
              if (session.activeProc === child) {
                session.activeProc = undefined
              }
              bridge.activeProcs.delete(child)
              bridge.procTeardown.delete(child)
              stepSignal?.removeEventListener("abort", onAbort)
              try {
                rl?.close()
              } catch {}
              failPendingRelays("The Claude turn ended before OpenCode returned this tool's result.")
              // Between steps the next step still has to collect what was buffered.
              if (ctrl || (!detachedForSteer && dispatched.size === 0)) unregisterRelay()
            }

            const safeClose = () => {
              if (closed) return
              closed = true
              cleanupProc()
              const current = ctrl
              ctrl = undefined
              if (current) {
                try {
                  current.close()
                } catch {}
              }
            }

            const teardownTurn = (reason: "interrupted" | "disposed") => {
              if (closed) return
              terminatedExternally = true
              bridge.killProc(child)
              translator.finalize("interrupted")
              if (reason === "disposed") {
                // Say why the turn stopped (a silent stop looks like Claude gave up). Local status:
                // never part of the conversation or a handoff.
                const noticeId = `text-unloaded-${++blockCounter}`
                safeEnqueue({ type: "text-start", id: noticeId, providerMetadata: localStatusMeta })
                safeEnqueue({
                  type: "text-delta",
                  id: noticeId,
                  delta: PLUGIN_RELOAD_NOTICE,
                  providerMetadata: localStatusMeta,
                })
                safeEnqueue({ type: "text-end", id: noticeId, providerMetadata: localStatusMeta })
                safeEnqueue({
                  type: "finish",
                  finishReason: { unified: "stop", raw: "plugin_unloaded" },
                  usage: emptyUsage(),
                  // A partly streamed reply is still Claude's: only the notice part is local.
                  providerMetadata: translator.emittedAnyText ? profileMeta : localStatusMeta,
                })
              }
              safeClose()
            }

            bridge.procTeardown.set(child, (reason) => serial(() => teardownTurn(reason)))

            const onAbort = () => {
              serial(() => {
                if (!tryInterrupt()) teardownTurn("interrupted")
              })
            }

            const failCompaction = (text: string) => {
              session.lastError = text
              translator.finalize("failed")
              safeEnqueue({ type: "error", error: new Error(text) })
              safeClose()
              bridge.killProc(child)
            }

            const sendAfterCompaction = (notice?: string) => {
              if (closed || promptSent) return
              if (notice) {
                translator.closeOpenBlocks()
                const id = `text-compaction-${++blockCounter}`
                safeEnqueue({ type: "text-start", id, providerMetadata: localStatusMeta })
                safeEnqueue({ type: "text-delta", id, delta: notice, providerMetadata: localStatusMeta })
                safeEnqueue({ type: "text-end", id, providerMetadata: localStatusMeta })
              }
              try {
                if (!child.stdin || child.stdin.destroyed || child.stdin.writableEnded) throw new Error("Claude stdin closed")
                child.stdin.write(userInputLine(promptText), "utf8")
                promptSent = true
                armSilence()
              } catch {
                failCompaction("Claude Code closed its input before your message could be sent.")
              }
            }

            cancelStep = (owner) => serial(() => {
              if (owner !== cancelOwner) return
              cancelOwner = undefined
              if (cancelFollowUp) {
                cancelFollowUp()
                return
              }
              if (tryInterrupt()) return
              terminatedExternally = true
              closed = true
              ctrl = undefined
              dispatched.clear()
              detachedForSteer = false
              cleanupProc()
              bridge.killProc(child)
            })

            const detachStep = (forSteer: boolean) => {
              stepsEnded++
              relayStepSince = undefined
              stepSignal?.removeEventListener("abort", onAbort)
              stepSignal = undefined
              cancelOwner = undefined
              const current = ctrl
              ctrl = undefined
              detachedForSteer = forSteer
              steerDeadline = 0
              clearTimeout(detachTimer)
              detachTimer = setTimeout(() => serial(() => {
                if (releaseRelayWake("OpenCode did not finish this tool call in time.")) return
                relayHandle.abandon("OpenCode did not continue the Claude turn in time.")
              }), forSteer ? bridge.steerAttachMs : RELAY_TOOL_TIMEOUT_MS)
              detachTimer.unref?.()
              try {
                current?.close()
              } catch {}
            }

            const handOver = () => {
              // Claude already has the message: waiting for a safe boundary only delays where it
              // shows, so there's no deadline here. A native tool that never settles keeps the
              // step streaming as usual; the turn's end delivers the message instead.
              if (closed || !ctrl || recovering || pendingResult || !steerDeadline) return
              if (relayPending.size || translator.hasOpenToolCalls) return
              translator.closeOpenBlocks()
              safeEnqueue({
                type: "finish",
                finishReason: { unified: "stop", raw: "steer" },
                usage: stepUsage(undefined),
                providerMetadata: profileMeta,
              })
              detachStep(true)
            }

            /**
             * Emits the relayed calls as regular OpenCode tool calls at once (OpenCode starts a
             * tool as soon as its call is in the stream), then ends the step with them so their
             * results come back in the next request; the Claude process keeps waiting on the MCP
             * calls. While Claude's own parallel tool calls are still running the step stays open
             * (up to relayNativeWaitMs), so their results stay in this step; after that, their
             * cards are settled here and their real results reach Claude only.
             */
            const flushRelay = () => {
              flushTimer = undefined
              if (closed || !ctrl || recovering) return
              const unsent = [...relayPending.values()].filter((p) => !p.emitted && !p.resolved)
              if (unsent.length > 0) {
                translator.closeOpenBlocks()
                relayStepSince ??= Date.now()
                emitRelayCalls(unsent)
              }
              if (dispatched.size === 0) return
              if (translator.hasOpenToolCalls) {
                if (Date.now() - (relayStepSince ?? Date.now()) < bridge.relayNativeWaitMs) {
                  flushTimer = setTimeout(() => serial(flushRelay), 500)
                  return
                }
                translator.settleOpenToolCalls("Still running when Claude called an OpenCode tool; its result went to Claude directly.")
              }
              translator.closeOpenBlocks()
              safeEnqueue({
                type: "finish",
                finishReason: { unified: "tool-calls", raw: "tool_calls" },
                usage: stepUsage(undefined),
                providerMetadata: profileMeta,
              })
              detachStep(false)
            }

            const emitRelayCalls = (unsent: PendingRelayCall[]) => {
              for (const pending of unsent) {
                pending.emitted = true
                dispatched.add(pending.id)
                let input: string
                try {
                  input = JSON.stringify(pending.args ?? {})
                } catch {
                  input = "{}"
                }
                safeEnqueue({ type: "tool-input-start", id: pending.id, toolName: pending.toolName, providerMetadata: profileMeta })
                safeEnqueue({ type: "tool-input-delta", id: pending.id, delta: input })
                safeEnqueue({ type: "tool-input-end", id: pending.id })
                safeEnqueue({
                  type: "tool-call",
                  toolCallId: pending.id,
                  toolName: pending.toolName,
                  input,
                  providerMetadata: profileMeta,
                })
              }
            }

            /**
             * A turn woken only for background work's OpenCode tools whose calls are all answered:
             * the chat goes idle again. User messages that came with the results start a run
             * instead (the turn then ends with its result). True when the turn was parked.
             */
            const reparkAfterRelay = (): boolean => {
              if (!relayWake || !ctrl || closed || pendingResult) return false
              if ([...relayPending.values()].some((p) => !p.resolved) || dispatched.size > 0) return false
              relayWake = false
              if (steerMessages.length > 0) {
                // Files are saved and passed by path, as in any prompt.
                const saver = createAttachmentSaver(attachmentDir, () => {})
                const text = steerMessages
                  .map((message) => (Array.isArray(message.content) ? extractCurrentUserPromptText(message.content, saver) : plainMessageText(message)))
                  .filter(Boolean)
                  .join(PARA)
                steerMessages.length = 0
                try {
                  if (!text || !child.stdin || child.stdin.destroyed || child.stdin.writableEnded) throw new Error("Claude stdin closed")
                  child.stdin.write(userInputLine(text), "utf8")
                  armSilence()
                  return false
                } catch {
                  // Fall through: nothing could be sent, so the turn just ends.
                }
              }
              const current = ctrl
              translator.closeOpenBlocks()
              safeEnqueue({ type: "finish", finishReason: { unified: "stop", raw: "background_relay" }, usage: stepUsage(undefined), providerMetadata: profileMeta })
              enterParked(current)
              return true
            }

            /** A relay-only turn OpenCode left (stopped, moved on, timed out): its calls fail, the process parks. */
            const releaseRelayWake = (reason: string): boolean => {
              if (!relayWake || ctrl || closed || parked) return false
              failPendingRelays(reason)
              dispatched.clear()
              detachedForSteer = false
              clearTimeout(detachTimer)
              relayWake = false
              parked = true
              runSinceParked = false
              wakeRequested = false
              armParkedTimer()
              watchParked()
              return true
            }

            const scheduleFlush = () => {
              if (flushTimer) clearTimeout(flushTimer)
              flushTimer = setTimeout(() => serial(flushRelay), 60)
            }

            const relayHandle: RelayTurnHandle = {
              profileId: activeProfile.id,
              agent,
              dispatched,
              capturedResults,
              isContinuation(nextOptions) {
                const prompt = nextOptions.prompt
                const latest = latestUserId(nextOptions)
                if ((latest && awaitingDelivery.has(latest)) ||
                    prompt.some((message) => awaitingDelivery.has(taggedUserId(message) ?? ""))) return true
                if (!dispatched.size) return false
                if (latest && latest === latestUserId(latestOptions)) return true
                return prompt.some((message) =>
                  Array.isArray(message.content) && message.content.some((part: any) =>
                    part.type === "tool-call" && dispatched.has(part.toolCallId),
                  ),
                ) || prompt.some((message) => isCheckpointMessage(message) &&
                  !latestOptions.prompt.some((previous) =>
                    isCheckpointMessage(previous) && plainMessageText(previous) === plainMessageText(message),
                  ),
                )
              },
              get detached() {
                return !ctrl && (detachedForSteer || dispatched.size > 0)
              },
              get awaitingSteer() {
                // Only a step handed over for a steer: its attach bound (steerAttachMs) is armed.
                // A turn waiting on relayed results OpenCode won't continue is still abandoned.
                return detachedForSteer && awaitingDelivery.size > 0
              },
              get ended() {
                return closed
              },
              get backgroundRunning() {
                return !closed && !translator.backgroundIdle
              },
              get parked() {
                return parked && !closed && !inputClosed
              },
              acceptsMode(mode) {
                return mode === liveSettings.mode || (LIVE_PERMISSION_MODES.has(mode) && (mode !== "bypassPermissions" || launchedBypass))
              },
              spawnKey,
              interrupt() {
                let done = false
                serial(() => {
                  done = tryInterrupt()
                })
                return done
              },
              backgroundTask(entryId) {
                if (!translator.activity.some((entry) => entry.id === entryId && entry.backgroundable)) return false
                if (closed || finished || inputClosed || !child.stdin || child.stdin.destroyed || child.stdin.writableEnded) return false
                try {
                  // Only this task: without tool_use_id, Claude Code also moves subagents' own commands.
                  child.stdin.write(controlLine({ subtype: "background_tasks", tool_use_id: entryId }), "utf8")
                } catch {
                  return false
                }
                return true
              },
              stopTask(entryId) {
                const taskId = translator.rawTaskId(entryId)
                if (!taskId || closed || finished || inputClosed || !child.stdin || child.stdin.destroyed || child.stdin.writableEnded) return false
                try {
                  child.stdin.write(controlLine({ subtype: "stop_task", task_id: taskId }), "utf8")
                } catch {
                  return false
                }
                return true
              },
              get wakePending() {
                return wakeRequested
              },
              resumeParked(userText, abortSignal, stepOptions, settings) {
                let owner: ReadableStreamDefaultController<LanguageModelV3StreamPart>
                return new ReadableStream<LanguageModelV3StreamPart>({
                  start(next) { serial(() => {
                    owner = next
                    next.enqueue({ type: "stream-start", warnings: [] })
                    if (abortSignal?.aborted && !closed && parked) {
                      // Stopped before it started: the parked process stays as it is.
                      next.enqueue({ type: "finish", finishReason: { unified: "stop", raw: "interrupted" }, usage: emptyUsage(), providerMetadata: localStatusMeta })
                      next.close()
                      return
                    }
                    if (closed || !parked) {
                      next.enqueue({ type: "error", error: new Error("The Claude process ended before this request could reach it.") })
                      next.close()
                      return
                    }
                    parked = false
                    wakeRequested = false
                    clearTimeout(parkedTimer)
                    parkedTimer = undefined
                    clearTimeout(parkedIdleTimer)
                    parkedIdleTimer = undefined
                    cancelOwner = next
                    ctrl = next
                    latestOptions = stepOptions
                    toolsAllowed = stepOptions.toolChoice?.type !== "none"
                    for (const part of buffered) next.enqueue(part)
                    buffered.length = 0
                    bufferSize = 0
                    stepSignal = abortSignal
                    if (abortSignal?.aborted) {
                      onAbort()
                      return
                    }
                    abortSignal?.addEventListener("abort", onAbort, { once: true })
                    if (userText !== undefined) relayWake = false
                    // Calls background work made while the chat was idle run in this turn. Calls
                    // withdrawn before the chat woke (the subagent was stopped) leave nothing to do.
                    if ([...relayPending.values()].some((p) => !p.emitted && !p.resolved)) scheduleFlush()
                    else if (userText === undefined && reparkAfterRelay()) return
                    if (userText !== undefined) {
                      try {
                        if (!child.stdin || child.stdin.destroyed || child.stdin.writableEnded) throw new Error("Claude stdin closed")
                        // The settings this request asks for, switched on the running process.
                        if (settings && settings.model !== liveSettings.model) {
                          const id = `oc-${randomUUID()}`
                          const previous = liveSettings.model
                          const wanted = settings.model
                          // Refused: still the old model, so the next request asks again.
                          controlNotes.set(id, { what: "model", undo: () => { if (liveSettings.model === wanted) liveSettings.model = previous } })
                          child.stdin.write(controlLine({ subtype: "set_model", model: settings.model }, id), "utf8")
                          liveSettings.model = settings.model
                        }
                        if (settings?.mode !== undefined && settings.mode !== liveSettings.mode) {
                          const id = `oc-${randomUUID()}`
                          const previous = liveSettings.mode
                          const wanted = settings.mode
                          controlNotes.set(id, { what: "permission mode", undo: () => { if (liveSettings.mode === wanted) liveSettings.mode = previous } })
                          child.stdin.write(controlLine({ subtype: "set_permission_mode", mode: settings.mode }, id), "utf8")
                          liveSettings.mode = settings.mode
                        }
                        if (!child.stdin || child.stdin.destroyed || child.stdin.writableEnded) throw new Error("Claude stdin closed")
                        child.stdin.write(userInputLine(userText), "utf8")
                      } catch {
                        failCompaction("Claude Code closed its input before your message could be sent.")
                        return
                      }
                      // A new run answers it: an earlier result no longer describes the turn.
                      pendingResult = null
                    }
                    armSilence()
                    // The run Claude Code started on its own may be over already, or waiting on a relayed tool.
                    if (pendingResult) settleAfterResult()
                    if (relayPending.size > 0) scheduleFlush()
                  }) },
                  cancel() {
                    cancelStep?.(owner)
                  },
                })
              },

              get toolsAllowed() {
                return toolsAllowed
              },

              sideQuestion(question) {
                return new Promise<string>((resolve, reject) => {
                  if (closed || inputClosed || !child.stdin || child.stdin.destroyed || child.stdin.writableEnded) {
                    reject(new Error("Claude Code is not running."))
                    return
                  }
                  const id = `oc-${randomUUID()}`
                  const timer = setTimeout(() => serial(() => {
                    if (!sideQuestions.delete(id)) return
                    reject(new Error("Claude Code did not answer the side question in time."))
                    if (parked && !ctrl) watchParked()
                  }), SIDE_QUESTION_MS)
                  timer.unref?.()
                  sideQuestions.set(id, {
                    resolve: (answer) => { clearTimeout(timer); resolve(answer) },
                    reject: (err) => { clearTimeout(timer); reject(err) },
                  })
                  // Waiting on an answer keeps a parked process from being closed as idle.
                  clearTimeout(parkedIdleTimer)
                  parkedIdleTimer = undefined
                  try {
                    child.stdin.write(controlLine({ subtype: "side_question", question }, id), "utf8")
                  } catch {
                    sideQuestions.delete(id)
                    clearTimeout(timer)
                    reject(new Error("Claude Code closed its input."))
                  }
                })
              },

              steer(id, text) {
                const sideQuestion = parseSideQuestion(text)
                if (sideQuestion !== null) {
                  // /btw: answered beside the run (which goes on untouched), never written as a message.
                  if (!sideQuestion || closed || finished || inputClosed) return false
                  const seen = session.steeredMessages ??= new Set()
                  if (seen.has(id)) return true
                  let answer: Promise<string>
                  try {
                    answer = relayHandle.sideQuestion(sideQuestion)
                  } catch {
                    return false
                  }
                  seen.add(id)
                  if (seen.size > MAX_STEER_IDS) seen.delete(seen.values().next().value!)
                  const answers = session.sideAnswers ??= new Map()
                  const entry = { question: sideQuestion, answer: answer.catch((err) => `Couldn't ask Claude: ${err instanceof Error ? err.message : String(err)}`), shown: false }
                  answers.set(id, entry)
                  if (answers.size > MAX_STEER_IDS) answers.delete(answers.keys().next().value!)
                  // Shown in the reply now if it's still streaming; otherwise when OpenCode delivers the message.
                  void entry.answer.then((reply) => serial(() => {
                    // Attached: shown now. Between steps (a Code Mode round, a send-now handover):
                    // buffered for the next one. Parked (the reply is over): OpenCode's delivery shows it.
                    if (entry.shown || closed || (!ctrl && parked)) return
                    entry.shown = true
                    translator.closeOpenBlocks()
                    const blockId = `text-btw-${++blockCounter}`
                    safeEnqueue({ type: "text-start", id: blockId, providerMetadata: localStatusMeta })
                    safeEnqueue({ type: "text-delta", id: blockId, delta: sideAnswerText(sideQuestion, reply, true), providerMetadata: localStatusMeta })
                    safeEnqueue({ type: "text-end", id: blockId, providerMetadata: localStatusMeta })
                  }))
                  return true
                }
                if (closed || finished || terminatedExternally || inputClosed || awaitingCompactResult || pendingResult || parked) return false
                const seen = session.steeredMessages ??= new Set()
                if (seen.has(id)) return true
                let accepted = false
                serial(() => {
                  if (closed || finished || inputClosed || awaitingCompactResult || pendingResult ||
                      !child.stdin || child.stdin.destroyed || child.stdin.writableEnded) return
                  try {
                    child.stdin.write(userInputLine(text), "utf8")
                  } catch {
                    return
                  }
                  accepted = true
                  seen.add(id)
                  awaitingDelivery.add(id)
                  if (seen.size > MAX_STEER_IDS) seen.delete(seen.values().next().value!)
                  if (awaitingDelivery.size > MAX_STEER_IDS) awaitingDelivery.delete(awaitingDelivery.values().next().value!)
                  const now = Date.now()
                  if (steerDeadline <= now) steerDeadline = now + bridge.steerWaitMs
                  handOver()
                })
                return accepted
              },
              cancelSteerBoundary(id) {
                serial(() => {
                  awaitingDelivery.delete(id)
                  if (!awaitingDelivery.size) steerDeadline = 0
                })
              },

              call(toolName, args, signal) {
                if (closed) return Promise.resolve(relayError("The Claude turn has already ended."))
                if (!toolsAllowed) {
                  return Promise.resolve(
                    relayError("OpenCode's step limit for this turn is reached: finish the answer without OpenCode tools."),
                  )
                }
                return new Promise<McpCallToolResult>((resolve) => {
                  const argsKey = argsKeyOf(args)
                  const watch = (pending: PendingRelayCall) => {
                    const onCallAbort = () => {
                      if (pending.resolved || !pending.waiting) return
                      pending.waiting = false
                      pending.cleanup?.()
                      pending.cleanup = undefined
                      if (!pending.emitted) {
                        pending.resolved = true
                        relayPending.delete(pending.id)
                      }
                      // An emitted call keeps running in OpenCode: it stays parked, so a retry of
                      // the same call picks it up instead of running the tool twice.
                      resolve(relayError("The tool call was cancelled."))
                    }
                    signal.addEventListener("abort", onCallAbort, { once: true })
                    pending.cleanup = () => signal.removeEventListener("abort", onCallAbort)
                  }
                  for (const parked of relayPending.values()) {
                    if (parked.emitted && !parked.resolved && !parked.waiting && parked.toolName === toolName && parked.argsKey === argsKey) {
                      parked.waiting = true
                      parked.resolve = resolve
                      watch(parked)
                      return
                    }
                  }
                  const id = `ocrelay_${randomUUID().replace(/-/g, "").slice(0, 20)}`
                  const pending: PendingRelayCall = {
                    id,
                    toolName,
                    args,
                    argsKey,
                    since: Date.now(),
                    emitted: false,
                    resolved: false,
                    waiting: true,
                    resolve,
                  }
                  watch(pending)
                  relayPending.set(id, pending)
                  if (parked && !ctrl) {
                    // Background work calling while the chat is idle: the chat is woken, and the
                    // woken turn runs the call like any other relayed one.
                    if (!bridge.wakeSession) {
                      pending.resolved = true
                      pending.cleanup?.()
                      relayPending.delete(id)
                      resolve(relayError("OpenCode tools can't be used by background work while the chat is idle. Use Claude Code's own tools, or report back so the user can ask in the chat."))
                      return
                    }
                    // A main run already going (Claude reacting on its own) ends with its result as
                    // usual; only a call with no run around it makes a tool-only turn.
                    if (!runSinceParked) relayWake = true
                    requestWake(runSinceParked ? BACKGROUND_WAKE_TEXT : RELAY_WAKE_TEXT)
                    armParkedTimer()
                    return
                  }
                  scheduleFlush()
                })
              },
              continueWith(results, abortSignal, steers, stepOptions, allowed) {
                let owner: ReadableStreamDefaultController<LanguageModelV3StreamPart>
                const delivered = new Set(dispatched)
                const recovered = new Map(capturedResults)
                for (const [id, result] of results) recovered.set(id, result)
                capturedResults.clear()
                const missing = new Set([...delivered].filter((id) => !recovered.has(id)))
                const readContext = bridge.readSessionContext
                const settleRelays = () => {
                  if (closed) return
                  recovering = false
                  for (const id of delivered) {
                    const pending = relayPending.get(id)
                    if (!pending) continue
                    relayPending.delete(id)
                    if (pending.resolved) continue
                    pending.resolved = true
                    pending.cleanup?.()
                    if (!pending.waiting) continue
                    const result = recovered.get(id)
                    pending.resolve(result
                      ? { content: [{ type: "text", text: result.text }], isError: result.isError }
                      : relayError(`OpenCode could not recover the result for ${pending.toolName}. The tool may already have run: check its effects before running it again.`))
                  }
                  if (!toolsAllowed) failPendingRelays("OpenCode's step limit for this turn is reached: finish the answer without OpenCode tools.")
                  if ([...relayPending.values()].some((p) => !p.emitted && !p.resolved)) scheduleFlush()
                  handOver()
                  reparkAfterRelay()
                }
                return new ReadableStream<LanguageModelV3StreamPart>({
                  start(next) { serial(() => {
                    owner = next
                    cancelOwner = next
                    ctrl = next
                    clearTimeout(detachTimer)
                    detachedForSteer = false
                    toolsAllowed = allowed
                    const seen = latestUserId(stepOptions)
                    const tagged = stepOptions.prompt.flatMap((message) => {
                      const id = taggedUserId(message)
                      return id ? [{ id, message }] : []
                    })
                    const previous = latestUserId(latestOptions) ?? latestUserId(options)
                    const priorIndex = tagged.findIndex(({ id }) => id === previous)
                    for (const { id } of tagged) awaitingDelivery.delete(id)
                    if (seen) awaitingDelivery.delete(seen)
                    if (awaitingDelivery.size === 0) steerDeadline = 0
                    for (const { id, message } of tagged.slice(priorIndex + 1)) {
                      if (isCheckpointMessage(message) || session.steeredMessages?.has(id) || queuedUsers.has(id)) continue
                      queuedUsers.add(id)
                      steerMessages.push(message)
                    }
                    latestOptions = stepOptions
                    steerMessages.push(...steers.filter((message) => !taggedUserId(message)))
                    // Claude finished normally while the tools ran, and the user sent messages
                    // meanwhile: its remaining output, then one follow-up turn with the late
                    // results and those messages (a failed or killed turn just shows its end).
                    const followUpNow = closed && cleanEnd && steerMessages.length > 0 && !ephemeral
                    next.enqueue({ type: "stream-start", warnings: [] })
                    let sawEnd = false
                    /** Output tokens of the skipped finish: carried into the follow-up's finish. */
                    let skippedOutput = 0
                    for (const part of buffered) {
                      if (followUpNow && part.type === "finish") {
                        skippedOutput += part.usage.outputTokens.total ?? 0
                        continue
                      }
                      if (part.type === "finish" || part.type === "error") sawEnd = true
                      next.enqueue(part)
                    }
                    buffered.length = 0
                    bufferSize = 0
                    dispatched.clear()
                    if (followUpNow) {
                      const late = { role: "user", content: [{ type: "text", text: formatLateRelayResults(stepOptions.prompt, recovered) }] }
                      const prompt = buildFollowUpPrompt(stepOptions.prompt, [late, ...steerMessages])
                      steerMessages.length = 0
                      unregisterRelay()
                      pipeFollowUp(next, prompt, skippedOutput)
                      return
                    }
                    if (closed) {
                      // The turn ended while OpenCode was running the tools.
                      if (!sawEnd) {
                        next.enqueue({
                          type: "finish",
                          finishReason: { unified: "stop", raw: "interrupted" },
                          usage: emptyUsage(),
                          providerMetadata: profileMeta,
                        })
                      }
                      ctrl = undefined
                      unregisterRelay()
                      try {
                        next.close()
                      } catch {}
                      return
                    }
                    stepSignal = abortSignal
                    if (abortSignal?.aborted) {
                      onAbort()
                      return
                    }
                    abortSignal?.addEventListener("abort", onAbort, { once: true })
                    if (missing.size && readContext) {
                      recovering = true
                      void readWithin(() => readContext(sessionID), bridge.historyReadMs, stopped.signal).then((history) => serial(() => {
                        for (const [id, result] of extractToolResultsFromPrompt(history ?? [], missing)) recovered.set(id, result)
                        settleRelays()
                      }))
                    } else {
                      settleRelays()
                    }
                  }) },
                  cancel() {
                    cancelStep?.(owner)
                  },
                })
              },
              releaseRelayWake() {
                let done = false
                serial(() => {
                  done = releaseRelayWake("The user moved on before this OpenCode tool call finished. Continue without its result.")
                })
                return done
              },
              abandon(reason, disposition = "interrupted") { serial(() => {
                dispatched.clear()
                detachedForSteer = false
                awaitingDelivery.clear()
                failPendingRelays(reason)
                unregisterRelay()
                teardownTurn(disposition)
              }) },
            }
            if (!ephemeral) bridge.relayTurns.set(relayKey(activeProfile.id, sessionID), relayHandle)

            safeEnqueue({ type: "stream-start", warnings: [] })
            if (restartNotice) {
              const id = `text-restart-${++blockCounter}`
              const notice = "Claude Code's background work was stopped: this message needs a new Claude Code process (its effort, approval mode, tools or attachments changed)."
              safeEnqueue({ type: "text-start", id, providerMetadata: localStatusMeta })
              safeEnqueue({ type: "text-delta", id, delta: notice, providerMetadata: localStatusMeta })
              safeEnqueue({ type: "text-end", id, providerMetadata: localStatusMeta })
            }

            if (options.abortSignal) {
              if (options.abortSignal.aborted) {
                onAbort()
                return
              }
              options.abortSignal.addEventListener("abort", onAbort, { once: true })
            }
            if (awaitingCompactResult) {
              compactTimer = setTimeout(() => serial(() => sendAfterCompaction(COMPACTION_TIMEOUT_NOTICE)), bridge.compactWaitMs)
              compactTimer.unref?.()
            }

            child.stderr?.on("data", (chunk: Buffer | string) => {
              stderrBuf += typeof chunk === "string" ? chunk : chunk.toString("utf8")
              // Only the tail is ever shown; a chatty long turn must not grow it without bound.
              if (stderrBuf.length > 64_000) stderrBuf = stderrBuf.slice(-32_000)
            })

            if (child.stdout) {
              // Armed once the turn's handlers below are defined.
              queueMicrotask(() => armSilence())
              rl = createInterface({ input: child.stdout, crlfDelay: Infinity })
              rl.on("line", (line) => serial(() => {
                if (closed || terminatedExternally) return
                const trimmed = line.trim()
                if (!trimmed) return
                debugLog?.line(trimmed)

                let msg: any
                try {
                  msg = JSON.parse(trimmed)
                } catch {
                  return
                }

                if (!ephemeral && typeof msg?.session_id === "string" && msg.session_id.length > 0) {
                  bridge.setStoredClaudeSessionId(activeProfile, sessionID, msg.session_id)
                }
                if (!ephemeral && msg?.type === "system" && msg.subtype === "init" && Array.isArray(msg.tools) && !session.chrome) {
                  // The profile's own Claude Code setting ("Enabled by default") loaded the browser.
                  session.chromeByDefault = msg.tools.some((t: unknown) => String(t).startsWith("mcp__claude-in-chrome__"))
                }

                if (msg?.type === "control_response") {
                  const side = sideQuestions.get(msg.response?.request_id)
                  if (side) {
                    sideQuestions.delete(msg.response.request_id)
                    if (msg.response.subtype === "error") {
                      side.reject(new Error(redactSecrets(String(msg.response.error || "Claude Code could not answer the side question."))))
                    } else {
                      const answer = msg.response.response?.response
                      side.resolve(typeof answer === "string" && answer.trim() ? answer : "Claude Code had no answer to that.")
                    }
                    if (parked && !ctrl) watchParked()
                    if (pendingResult && !inputClosed) settleAfterResult()
                    return
                  }
                  const note = controlNotes.get(msg.response?.request_id)
                  if (note) {
                    controlNotes.delete(msg.response.request_id)
                    if (msg.response.subtype === "error") {
                      note.undo()
                      translator.closeOpenBlocks()
                      const id = `text-control-${++blockCounter}`
                      const notice = `Claude Code refused to switch the ${note.what}: ${String(msg.response.error ?? "no reason given")}`
                      safeEnqueue({ type: "text-start", id, providerMetadata: localStatusMeta })
                      safeEnqueue({ type: "text-delta", id, delta: notice, providerMetadata: localStatusMeta })
                      safeEnqueue({ type: "text-end", id, providerMetadata: localStatusMeta })
                    }
                  }
                  return
                }

                if (msg?.type === "rate_limit_event") {
                  turnRateLimit = parseRateLimitInfo(msg.rate_limit_info) ?? turnRateLimit
                  bridge.recordRateLimit(activeProfile.id, msg.rate_limit_info)
                  return
                }

                if (msg?.type === "system" && msg.subtype === "compact_boundary" && msg.compact_metadata?.trigger === "manual") {
                  sawCompactBoundary = true
                }
                if (awaitingCompactResult && msg?.type === "result") {
                  // Even after the timeout queued the user input, this is the slash command's
                  // result, not the user turn's result. Claude serializes the two inputs.
                  clearTimeout(compactTimer)
                  awaitingCompactResult = false
                  sendAfterCompaction(msg.is_error || !sawCompactBoundary ? COMPACTION_FAILED_NOTICE : undefined)
                  return
                }

                if (msg?.type !== "result") {
                  // What an interrupted run still sends before its result is of no interest.
                  // Background subagents' lines are not part of that run: they still count.
                  if (interruptPending && !msg?.parent_tool_use_id && (msg?.type === "assistant" || msg?.type === "stream_event" || msg?.type === "user")) return
                  // Only main-session model output (or a new init) is a re-run; subagent
                  // frames, replayed user messages and telemetry are not.
                  const rerun =
                    ((msg?.type === "assistant" || msg?.type === "stream_event") && !msg?.parent_tool_use_id) ||
                    (msg?.type === "system" && msg?.subtype === "init")
                  // Claude Code reacts on its own (background work finished) while the chat
                  // is idle: the chat runs a turn to show it.
                  if (parked && !ctrl && rerun) {
                    runSinceParked = true
                    requestWake()
                  }
                  // The main agent runs again: the turn ends with its result, as usual.
                  if (rerun) relayWake = false
                  if (pendingResult && rerun) {
                    // More output after a result (e.g. the main agent re-running after a
                    // background subagent finished): keep streaming until the process exits.
                    // That earlier result no longer describes how the turn ends; only a later
                    // result (or a clean exit) does.
                    if (resultGraceTimer) clearTimeout(resultGraceTimer)
                    resultGraceTimer = undefined
                    if (closeTimer) clearTimeout(closeTimer)
                    closeTimer = undefined
                    pendingResult = null
                  }
                  if (approvalsNeeded && !ephemeral) bridge.noteToolUses(relayKey(activeProfile.id, sessionID), msg)
                  translator.handle(msg)
                  armSilence()
                  if (parked && !ctrl) {
                    armParkedTimer()
                    watchParked()
                  }
                  // Waiting on background work after a result: a task list update may settle it.
                  if (pendingResult && !inputClosed) settleAfterResult()
                  // A relayed call may have been waiting for Claude's own tools to finish.
                  if (relayPending.size > 0 && !flushTimer) scheduleFlush()
                  handOver()
                  return
                }

                if (interruptPending) {
                  // The interrupted run's own result: the request it belonged to is over.
                  interruptPending = false
                  clearTimeout(interruptTimer)
                  if (parked && !ctrl) watchParked()
                  return
                }

                if (parked && !ctrl && msg.is_error) {
                  // A run failed while the chat was idle. The process and its background work
                  // stay; the woken turn shows the error and ends. A late result of an interrupted
                  // run (after the wait for it ran out) ends this way too, with nothing to show.
                  const ownRun = msg.subtype !== "error_during_execution"
                  if (ownRun || wakeRequested) {
                    if (ownRun) {
                      const text = bridge.rateLimitMessage(activeProfile, turnRateLimit) ??
                        redactSecrets(String(msg.result || `${activeProfile.name} run failed`))
                      if (!ephemeral) session.lastError = text
                      translator.closeOpenBlocks()
                      const id = `text-error-${++blockCounter}`
                      safeEnqueue({ type: "text-start", id, providerMetadata: localStatusMeta })
                      safeEnqueue({ type: "text-delta", id, delta: text, providerMetadata: localStatusMeta })
                      safeEnqueue({ type: "text-end", id, providerMetadata: localStatusMeta })
                    }
                    pendingResult = { subtype: msg.subtype, usage: msg.usage }
                    requestWake()
                  }
                  watchParked()
                  return
                }

                if (msg.is_error) {
                  finished = true
                  translator.finalize("failed")
                  const limitText = bridge.rateLimitMessage(activeProfile, turnRateLimit)
                  if (limitText) {
                    // A usage limit, not a failure: say which limit and when it resets.
                    if (!ephemeral) session.lastError = limitText
                    const noticeId = `text-limit-${++blockCounter}`
                    safeEnqueue({ type: "text-start", id: noticeId, providerMetadata: localStatusMeta })
                    safeEnqueue({ type: "text-delta", id: noticeId, delta: limitText, providerMetadata: localStatusMeta })
                    safeEnqueue({ type: "text-end", id: noticeId, providerMetadata: localStatusMeta })
                    safeEnqueue({
                      type: "finish",
                      finishReason: { unified: "stop", raw: "rate_limited" },
                      usage: emptyUsage(),
                      providerMetadata: translator.emittedAnyText ? profileMeta : localStatusMeta,
                    })
                    safeClose()
                    bridge.killProc(child)
                    return
                  }
                  const errText = redactSecrets(String(msg.result || stderrBuf || `${activeProfile.name} session failed`))
                  if (!ephemeral) session.lastError = errText
                  safeEnqueue({ type: "error", error: new Error(errText) })
                  safeClose()
                  bridge.killProc(child)
                  return
                }

                // Don't end the turn at the first result: Claude Code can emit another run
                // afterwards. Finish when the process exits, or after a grace period if it
                // stays alive with nothing more to say.
                pendingResult = msg
                armSilence()
                settleAfterResult()
              }))
            }

            /** Closes Claude Code's input; it then exits by itself (the grace timer is the fallback). */
            const closeInput = () => {
              if (inputClosed) return
              inputClosed = true
              try {
                child.stdin?.end()
              } catch {}
              startGrace()
            }

            /** After a result with input closed: Claude Code should exit; if it doesn't, it is stopped. */
            const startGrace = () => {
              if (resultGraceTimer) clearTimeout(resultGraceTimer)
              resultGraceTimer = setTimeout(() => serial(() => {
                resultGraceTimer = undefined
                if (closed || finished) return
                finishFromResult("result_timeout")
                bridge.killProc(child)
              }), bridge.resultGraceMs)
            }

            /**
             * After a result: input closes once Claude Code's own background task list has stayed
             * empty for a moment (it wakes agents when their work finishes, and closing its input
             * earlier makes it stop that work; a resumed agent can be listed again right after an
             * empty list). Work listed again, or the main agent running again, keeps it open.
             */
            const settleAfterResult = () => {
              if (!pendingResult || closed || finished) return
              // A result of a run that started after input closed: the exit grace starts again.
              if (inputClosed) return startGrace()
              if (parked) return
              if (!translator.backgroundIdle && !canPark()) {
                if (closeTimer) clearTimeout(closeTimer)
                closeTimer = undefined
                return
              }
              if (closeTimer) return
              closeTimer = setTimeout(() => serial(() => {
                closeTimer = undefined
                if (!pendingResult || closed || finished || inputClosed || parked) return
                // Closing input would leave a side question unanswered.
                if (sideQuestions.size > 0) return
                if (translator.backgroundIdle) closeInput()
                else if (canPark()) park()
              }), bridge.idleCloseMs)
            }

            /**
             * The main agent has said its piece and only background work (commands, subagents) keeps
             * Claude Code busy: the reply doesn't wait for it. Claude Code reports that work itself,
             * in a run of its own, once it finishes (that run wakes the chat).
             */
            const canPark = () =>
              !ephemeral && Boolean(ctrl) && Boolean(pendingResult) && !translator.backgroundIdle &&
              steerMessages.length === 0 && relayPending.size === 0 &&
              dispatched.size === 0 && !awaitingCompactResult

            /**
             * Ends the OpenCode request but keeps Claude Code running, so the chat is free while its
             * background work lives on. Claude Code wakes itself when that work finishes.
             */
            const park = () => {
              const msg = pendingResult
              const current = ctrl
              if (!msg || !current || !canPark()) return
              translator.closeOpenBlocks()
              if (handoffCheckpoint !== undefined) bridge.markCheckpointHandled(activeProfile, sessionID, handoffCheckpoint)
              if (!translator.emittedAnyText && typeof msg.result === "string" && msg.result.length > 0) {
                const id = `text-result-${++blockCounter}`
                safeEnqueue({ type: "text-start", id, providerMetadata: profileMeta })
                safeEnqueue({ type: "text-delta", id, delta: msg.result, providerMetadata: profileMeta })
                safeEnqueue({ type: "text-end", id, providerMetadata: profileMeta })
              }
              if (!ephemeral) session.lastError = null
              safeEnqueue({
                type: "finish",
                finishReason: { unified: "stop", raw: typeof msg.subtype === "string" ? msg.subtype : "parked" },
                usage: stepUsage(msg.usage),
                providerMetadata: profileMeta,
              })
              enterParked(current)
            }

            const enterParked = (current: ReadableStreamDefaultController<LanguageModelV3StreamPart>) => {
              pendingResult = null
              parked = true
              runSinceParked = false
              wakeRequested = false
              clearTimeout(closeTimer)
              closeTimer = undefined
              clearTimeout(resultGraceTimer)
              resultGraceTimer = undefined
              clearTimeout(silenceTimer)
              silenceTimer = undefined
              stepsEnded++
              stepSignal?.removeEventListener("abort", onAbort)
              stepSignal = undefined
              cancelOwner = undefined
              ctrl = undefined
              try {
                current.close()
              } catch {}
              armParkedTimer()
              watchParked()
            }

            /** Bounds a parked process that stays quiet: any output from it (a subagent at work) restarts it. */
            const armParkedTimer = () => {
              clearTimeout(parkedTimer)
              parkedTimer = setTimeout(() => serial(() => {
                // Waiting on the user (an approval prompt) or on OpenCode (a relayed tool) isn't quiet.
                if (!ephemeral && (bridge.approvalsWaiting.get(relayKey(activeProfile.id, sessionID)) ?? 0) > 0) return armParkedTimer()
                if ([...relayPending.values()].some((p) => !p.resolved)) return armParkedTimer()
                relayHandle.abandon("Claude Code was stopped: its background work went quiet for too long.")
              }), bridge.parkedIdleMs)
              parkedTimer.unref?.()
            }

            /** Wakes the idle chat once to show what Claude Code produced on its own. */
            const requestWake = (text = BACKGROUND_WAKE_TEXT) => {
              if (wakeRequested) return
              // Without a way to wake the chat, the output waits for its next message.
              wakeRequested = Boolean(bridge.wakeSession)
              // A wake that failed is tried again on Claude Code's next output, not in a loop.
              void bridge.wakeSession?.(sessionID, text)?.catch(() => {
                const retry = setTimeout(() => serial(() => {
                  if (!parked || ctrl) return
                  wakeRequested = false
                  // A relayed call is still waiting: it needs the chat, so ask again.
                  if (relayWake && [...relayPending.values()].some((p) => !p.resolved)) return requestWake(RELAY_WAKE_TEXT)
                  watchParked()
                }), 30_000)
                retry.unref?.()
              })
            }

            /**
             * Parked with nothing left running (the commands ended, or one was stopped) and Claude
             * Code didn't react: the process has no reason to stay, so it exits.
             */
            const watchParked = () => {
              clearTimeout(parkedIdleTimer)
              parkedIdleTimer = undefined
              if (!parked || ctrl || closed || inputClosed || wakeRequested || !translator.backgroundIdle || sideQuestions.size > 0) return
              parkedIdleTimer = setTimeout(() => serial(() => {
                parkedIdleTimer = undefined
                if (parked && !ctrl && !closed && !wakeRequested && translator.backgroundIdle && sideQuestions.size === 0) closeInput()
              }), bridge.parkedSettleMs)
              parkedIdleTimer.unref?.()
            }

            /**
             * The user stopped a request while background work (commands, subagents) is running:
             * Claude Code's current run is interrupted (the process and its work carry on) instead of
             * the process being killed. False when this doesn't apply.
             */
            const tryInterrupt = (): boolean => {
              const current = ctrl
              if (relayWake && current && !closed && !finished && !parked && !pendingResult) {
                // A turn woken only for background work's OpenCode tools: no run to interrupt.
                failPendingRelays("The user stopped this OpenCode tool call. Continue without its result.")
                dispatched.clear()
                steerMessages.length = 0
                relayWake = false
                translator.closeOpenBlocks()
                safeEnqueue({ type: "finish", finishReason: { unified: "stop", raw: "interrupted" }, usage: stepUsage(undefined), providerMetadata: profileMeta })
                enterParked(current)
                return true
              }
              if (ephemeral || !current || closed || finished || inputClosed || parked || awaitingCompactResult || steerMessages.length > 0) return false
              if (translator.backgroundIdle || relayPending.size > 0 || dispatched.size > 0) return false
              if (!child.stdin || child.stdin.destroyed || child.stdin.writableEnded) return false
              try {
                if (!pendingResult) {
                  // A plain interrupt also kills every background subagent (Claude Code 2.1.332):
                  // this one ends only the run, as Stop does in Claude Code's own terminal.
                  child.stdin.write(controlLine({ subtype: "interrupt", spare_background_tasks: true }), "utf8")
                  // The interrupted run ends with a result of its own, which is not an answer to anything.
                  interruptPending = true
                  clearTimeout(interruptTimer)
                  interruptTimer = setTimeout(() => serial(() => { interruptPending = false }), 10_000)
                  interruptTimer.unref?.()
                }
              } catch {
                return false
              }
              translator.settleOpenToolCalls("Interrupted.")
              if (handoffCheckpoint !== undefined) bridge.markCheckpointHandled(activeProfile, sessionID, handoffCheckpoint)
              safeEnqueue({
                type: "finish",
                finishReason: { unified: "stop", raw: "interrupted" },
                usage: stepUsage(undefined),
                providerMetadata: profileMeta,
              })
              enterParked(current)
              return true
            }

            /**
             * A Claude Code that produces nothing for long (while no relayed OpenCode tool or approval
             * is waiting) first gets a notice in the reply: a long test or build is not a reason to
             * kill it, and the user can move it to the background, ask with /btw or stop the
             * answer. Only a turn silent for `silenceStopMs` in all is stopped (spare interrupt
             * first, so background work survives).
             */
            const armSilence = (since = Date.now()) => {
              if (silenceTimer) clearTimeout(silenceTimer)
              silenceTimer = undefined
              // A parked Claude Code has its own bound (parkedIdleMs).
              if (parked) return
              const elapsed = Date.now() - since
              const noticed = elapsed >= bridge.backgroundSilenceMs
              const wait = Math.max(1, (noticed ? bridge.silenceStopMs : bridge.backgroundSilenceMs) - elapsed)
              silenceTimer = setTimeout(() => serial(() => {
                silenceTimer = undefined
                if (closed || finished || parked) return
                // Waiting on OpenCode (a relayed tool) or on the user (an approval prompt) isn't silence.
                if ([...relayPending.values()].some((pending) => !pending.resolved)) return armSilence()
                if (!ephemeral && (bridge.approvalsWaiting.get(relayKey(activeProfile.id, sessionID)) ?? 0) > 0) return armSilence()
                const silentMs = Date.now() - since
                if (silentMs < bridge.silenceStopMs) {
                  if (!ephemeral) {
                    const id = `text-silence-${++blockCounter}`
                    safeEnqueue({ type: "text-start", id, providerMetadata: localStatusMeta })
                    safeEnqueue({ type: "text-delta", id, delta: silenceNotice(translator.activity, silentMs), providerMetadata: localStatusMeta })
                    safeEnqueue({ type: "text-end", id, providerMetadata: localStatusMeta })
                  }
                  return armSilence(since)
                }
                if (pendingResult) {
                  finishFromResult("silence_timeout")
                  bridge.killProc(child)
                  return
                }
                // Silent for good: end the answer the way Stop does, killing only what ignores it.
                const text = `Claude Code produced no output for ${formatDuration(silentMs)}, so this answer was stopped.`
                if (!ephemeral) session.lastError = text
                const noticeId = `text-silence-${++blockCounter}`
                safeEnqueue({ type: "text-start", id: noticeId, providerMetadata: localStatusMeta })
                safeEnqueue({ type: "text-delta", id: noticeId, delta: text, providerMetadata: localStatusMeta })
                safeEnqueue({ type: "text-end", id: noticeId, providerMetadata: localStatusMeta })
                if (tryInterrupt()) return
                finished = true
                translator.finalize("failed")
                safeEnqueue({ type: "error", error: new Error(text) })
                safeClose()
                bridge.killProc(child)
              }), wait)
              silenceTimer.unref?.()
            }

            const finishFromResult = (rawFallback: string, allowFollowUp = true) => {
              if (finished || closed) return
              finished = true
              const msg = pendingResult ?? {}
              translator.finalize("completed")
              if (handoffCheckpoint !== undefined) {
                bridge.markCheckpointHandled(activeProfile, sessionID, handoffCheckpoint)
              }

              if (!translator.emittedAnyText && typeof msg.result === "string" && msg.result.length > 0) {
                const id = `text-result-${++blockCounter}`
                safeEnqueue({ type: "text-start", id, providerMetadata: profileMeta })
                safeEnqueue({ type: "text-delta", id, delta: msg.result, providerMetadata: profileMeta })
                safeEnqueue({ type: "text-end", id, providerMetadata: profileMeta })
              }

              if (!ephemeral) session.lastError = null
              cleanEnd = allowFollowUp
              if (allowFollowUp && chainFollowUp()) return
              safeEnqueue({
                type: "finish",
                finishReason: {
                  unified: "stop",
                  raw: typeof msg.subtype === "string" ? msg.subtype : rawFallback,
                },
                usage: stepUsage(msg.usage),
                providerMetadata: profileMeta,
              })
              safeClose()
            }

            child.on("error", (err) => serial(() => {
              if (closed || terminatedExternally) {
                cleanupProc()
                return
              }
              if (!ephemeral) session.lastError = err instanceof Error ? err.message : String(err)
              translator.finalize("failed")
              safeEnqueue({ type: "error", error: err })
              safeClose()
            }))

            child.on("close", (code) => serial(() => {
              debugLog?.exit(code)
              if (finished || closed || terminatedExternally) {
                cleanupProc()
                return
              }
              if (parked && !ctrl) {
                // It ended by itself while the chat was idle: the chat's next request starts a new one.
                closed = true
                translator.finalize("completed")
                buffered.length = 0
                bufferSize = 0
                cleanupProc()
                return
              }
              if (awaitingCompactResult) {
                failCompaction(promptSent
                  ? "Claude Code exited during compaction before answering your message."
                  : "Claude Code exited during compaction. Your message has not been sent.")
                return
              }
              if (pendingResult) {
                // No follow-up after a process killed by a signal (code null).
                finishFromResult("success", code === 0)
                return
              }
              translator.finalize(code && code !== 0 ? "failed" : "completed")
              // Only after a clean exit (a signal-killed process reports code null).
              if (code === 0) cleanEnd = true
              if (code === 0 && chainFollowUp()) return
              if (code && code !== 0) {
                const errMsg = `${activeProfile.id} exited with code ${code}: ${redactSecrets(stderrBuf.trim())}`
                if (!ephemeral) session.lastError = errMsg
                safeEnqueue({ type: "error", error: new Error(errMsg) })
              } else {
                safeEnqueue({
                  type: "finish",
                  finishReason: { unified: "stop", raw: "eof" },
                  usage: stepUsage(undefined),
                  providerMetadata: profileMeta,
                })
              }
              safeClose()
            }))
          },
          cancel() {
            cancelStep?.(firstStep)
          },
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
