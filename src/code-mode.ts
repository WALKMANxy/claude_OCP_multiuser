import { createPrivateDir, writePrivateFile, writePrivateFileAtomic } from "./private-fs.js"
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import type { LanguageModelV3Prompt, LanguageModelV3ToolResultOutput } from "@ai-sdk/provider"
import type { McpToolDescriptor } from "./mcp-relay.js"
import { isCliSlashCommand, plainMessageText, taggedUserId } from "./bridge-shared.js"

/**
 * Code Mode: OpenCode's own tools (real OpenCode subagents on any model, `question`, Code Mode
 * `execute`, ...) offered to Claude Code over a loopback MCP server. Claude sees them as
 * `mcp__oc__<tool>`; when it calls one, the bridge ends the current OpenCode step with a regular
 * tool call, OpenCode runs the tool, and the result goes back to the waiting MCP call while
 * the same `claude -p` turn continues.
 */

/** MCP server name in Claude Code's config: tools appear as `mcp__oc__<tool>`. */
export const RELAY_SERVER_NAME = "oc"
export const RELAY_TOOL_PREFIX = `mcp__${RELAY_SERVER_NAME}__`

/** OpenCode tools Claude Code already has natively (its own Read, Edit, Bash, Grep, ...). */
const CLAUDE_NATIVE_TOOLS = new Set([
  "read",
  "write",
  "edit",
  "multiedit",
  "apply_patch",
  "patch",
  "bash",
  "shell",
  "grep",
  "glob",
  "ls",
  "list",
  "webfetch",
  "websearch",
  "todowrite",
  "todoread",
  "invalid",
])

export interface RelayToolInfo {
  readonly description?: string
  readonly input?: unknown
}

export interface RelayToolSnapshot {
  /** Fingerprint of the relayed tools (names, descriptions, schemas). */
  readonly signature: string
  /** What `tools/list` returns, sorted by name so the tool set is stable for prompt caching. */
  readonly descriptors: readonly McpToolDescriptor[]
  /** MCP-safe name -> OpenCode tool name. */
  readonly safeToOriginal: ReadonlyMap<string, string>
}

/** OpenCode's internal session tools (moving the session, worktrees): never given to Claude. */
const INTERNAL_TOOL_RE = /session_move|^opencode_/i

/** True for OpenCode tools relayed to Claude (everything but Claude Code's own equivalents). */
export function isRelayedTool(name: string): boolean {
  return !CLAUDE_NATIVE_TOOLS.has(name.toLowerCase()) && !INTERNAL_TOOL_RE.test(name)
}

function enrichDescription(name: string, raw: string): string {
  const base = raw.trim() || `OpenCode tool: ${name}`
  if (name === "subagent" || name === "task") {
    return `${base}\n\nThis runs a real OpenCode subagent (it appears in OpenCode's subagent list), on any model: OpenCode agents include "explore" (read-only search and review), "general", "build" and "plan"; optional \`model\` is "<provider>/<modelID>".`
  }
  if (name === "question") {
    return `${base}\n\nThis is how to ask the user a question: it shows OpenCode's question prompt and returns the answer.`
  }
  if (name === "execute") {
    return `${base}\n\nOpenCode Code Mode JavaScript runtime: call \`await tools.<namespace>.<tool>(...)\` or \`await search({ query })\` to find hidden MCP and workspace tool namespaces.`
  }
  return base
}

function schemaText(input: unknown): string {
  try {
    const text = JSON.stringify(input ?? null)
    return typeof text === "string" ? text : String(typeof input)
  } catch {
    return String(typeof input)
  }
}

/** Builds the relayed tool set from OpenCode's `context` hook tools. Deterministic. */
export function buildRelayToolSnapshot(tools: Readonly<Record<string, RelayToolInfo>>): RelayToolSnapshot {
  const names = Object.keys(tools).filter(isRelayedTool).sort()
  const used = new Set<string>()
  const descriptors: McpToolDescriptor[] = []
  const safeToOriginal = new Map<string, string>()
  const signatureParts: string[] = []
  for (const name of names) {
    const info = tools[name] ?? {}
    let safe = name.replace(/[^a-zA-Z0-9_-]/g, "_") || "tool"
    for (let n = 2; used.has(safe); n++) safe = `${name.replace(/[^a-zA-Z0-9_-]/g, "_") || "tool"}_${n}`
    used.add(safe)
    safeToOriginal.set(safe, name)
    descriptors.push({
      name: safe,
      description: enrichDescription(name, String(info.description ?? "")),
      inputSchema: (info.input && typeof info.input === "object" ? info.input : { type: "object", properties: {} }) as Record<string, any>,
    })
    signatureParts.push(`${name}\0${info.description ?? ""}\0${schemaText(info.input)}`)
  }
  return { signature: signatureParts.join("\0"), descriptors, safeToOriginal }
}

function formatToolResultOutput(output: LanguageModelV3ToolResultOutput | undefined): { text: string; isError: boolean } {
  if (!output) return { text: "", isError: false }
  switch (output.type) {
    case "text":
      return { text: output.value, isError: false }
    case "json":
      return { text: JSON.stringify(output.value), isError: false }
    case "error-text":
      return { text: output.value, isError: true }
    case "error-json":
      return { text: JSON.stringify(output.value), isError: true }
    case "execution-denied":
      return { text: output.reason ? `Tool execution denied: ${output.reason}` : "Tool execution denied", isError: true }
    case "content":
      return {
        text: output.value
          .map((c: any) => {
            if (c.type === "text") return c.text
            if (c.type === "file-data" || c.type === "image-data" || c.type === "media") {
              return `[Attachment ${c.mediaType ?? ""}${c.filename ? `: ${c.filename}` : ""}]`
            }
            if (c.type === "file-url" || c.type === "image-url") return `[Attachment URL: ${c.url}]`
            return "[Attachment]"
          })
          .join("\n"),
        isError: false,
      }
    default:
      return { text: JSON.stringify(output), isError: false }
  }
}

function storedResultText(parts: readonly any[]): string {
  return parts.map((part) => {
    if (part?.type === "text" && typeof part.text === "string") return part.text
    if (part?.type === "file" && typeof part.uri === "string") return `[Attachment URL: ${part.uri}]`
    return "[Attachment]"
  }).join("\n")
}

function transcriptResult(part: any): { text: string; isError: boolean } | undefined {
  if (part.output && typeof part.output.type === "string") return formatToolResultOutput(part.output)
  const result = part.result
  switch (result?.type) {
    case "text":
      return { text: typeof result.value === "string" ? result.value : JSON.stringify(result.value) ?? "", isError: false }
    case "json":
      return { text: JSON.stringify(result.value ?? null), isError: false }
    case "error":
      return { text: typeof result.value === "string" ? result.value : JSON.stringify(result.value) ?? "The OpenCode tool failed.", isError: true }
    case "content":
      if (Array.isArray(result.value)) return { text: storedResultText(result.value), isError: false }
  }
}

function userText(msg: any): string {
  const content = msg?.content
  if (typeof content === "string") return content.trim()
  if (!Array.isArray(content)) return ""
  return content
    .filter((p: any) => p?.type === "text" && typeof p.text === "string" && !/^\s*<!--[\s\S]*-->\s*$/.test(p.text))
    .map((p: any) => p.text.trim())
    .filter(Boolean)
    .join("\n")
}

/**
 * A message the user sent while relayed tools ran (OpenCode admits it between steps): the user
 * messages after the last message holding one of these tool results. Claude can't take new
 * input mid-turn, so the bridge hands it over with the tool result.
 */
export function extractSteerAfterResults(prompt: LanguageModelV3Prompt, callIds: ReadonlySet<string>): string | undefined {
  let lastResultIdx = -1
  for (let i = prompt.length - 1; i >= 0 && lastResultIdx < 0; i--) {
    const msg = prompt[i] as any
    if ((msg.role === "tool" || msg.role === "assistant") && Array.isArray(msg.content)) {
      if (msg.content.some((p: any) => p?.type === "tool-result" && callIds.has(p.toolCallId))) lastResultIdx = i
    }
  }
  if (lastResultIdx < 0) return undefined
  const texts = prompt
    .slice(lastResultIdx + 1)
    .filter((m: any) => m.role === "user")
    .map(userText)
    .filter(Boolean)
  return texts.length > 0 ? texts.join("\n\n") : undefined
}

/** The user messages sent while these relayed tools ran (after their results), whole (text and files). */
export function steerMessagesAfterResults(prompt: LanguageModelV3Prompt, callIds: ReadonlySet<string>): any[] {
  let lastResultIdx = -1
  for (let i = prompt.length - 1; i >= 0 && lastResultIdx < 0; i--) {
    const msg = prompt[i] as any
    if ((msg.role === "tool" || msg.role === "assistant") && Array.isArray(msg.content)) {
      if (msg.content.some((p: any) => p?.type === "tool-result" && callIds.has(p.toolCallId))) lastResultIdx = i
    }
  }
  if (lastResultIdx < 0) return []
  return prompt.slice(lastResultIdx + 1).filter((m: any) => m.role === "user" && userText(m).length + fileCount(m) > 0)
}

function fileCount(msg: any): number {
  return Array.isArray(msg?.content) ? msg.content.filter((p: any) => p?.type === "file").length : 0
}

function contentKey(msg: any): string {
  try {
    return JSON.stringify(msg?.content ?? null)
  } catch {
    return String(msg?.content)
  }
}

/**
 * The prompt for a follow-up turn: the latest prompt without the user's messages sent during
 * the relayed tool rounds, then all of them combined into one user message (text and files; a
 * resumed Claude turn takes only the latest user message).
 */
export function buildFollowUpPrompt(prompt: LanguageModelV3Prompt, steers: readonly any[]): LanguageModelV3Prompt {
  if (steers.length === 0) return prompt
  const keys = new Set(steers.map(contentKey))
  const kept = prompt.filter((m: any) => !(m.role === "user" && keys.has(contentKey(m))))
  const content: any[] = []
  for (const msg of steers) {
    const parts = typeof msg.content === "string" ? [{ type: "text", text: msg.content }] : (msg.content ?? [])
    content.push(...parts)
  }
  // Which messages it holds: recorded once Claude Code has them (see followUpIds).
  const messageIds = steers.map(taggedUserId).filter(Boolean)
  return [...kept, { role: "user", content, providerOptions: { claudeMultiuser: { messageIds } } }] as LanguageModelV3Prompt
}

/** As buildFollowUpPrompt, for the next turn only, taken off `queue`: a slash command runs alone. */
export function nextFollowUp(prompt: LanguageModelV3Prompt, queue: any[]): LanguageModelV3Prompt {
  const isCommand = (message: any) => isCliSlashCommand(plainMessageText(message))
  const command = queue.findIndex(isCommand)
  const keys = new Set(queue.map(contentKey))
  const rest = prompt.filter((message: any) => !(message.role === "user" && keys.has(contentKey(message))))
  return buildFollowUpPrompt(rest, queue.splice(0, command < 0 ? queue.length : Math.max(1, command)))
}

/** Results OpenCode returned for the relayed calls of the previous step, by tool call ID. */
export function extractToolResultsFromPrompt(
  prompt: readonly unknown[],
  expectedCallIds: ReadonlySet<string>,
): Map<string, { text: string; isError: boolean }> {
  const results = new Map<string, { text: string; isError: boolean }>()
  for (let i = prompt.length - 1; i >= 0; i--) {
    const msg = prompt[i] as any
    if (!Array.isArray(msg?.content)) continue
    for (const part of msg.content) {
      const id = part?.toolCallId ?? part?.id
      if (!expectedCallIds.has(id) || results.has(id)) continue
      if (part.type === "tool-result") {
        const result = transcriptResult(part)
        if (result) results.set(id, result)
      } else if (part.type === "tool" && part.state?.status === "completed" && Array.isArray(part.state.content)) {
        results.set(id, { text: storedResultText(part.state.content), isError: false })
      } else if (part.type === "tool" && part.state?.status === "error") {
        results.set(id, { text: part.state.error?.message || "The OpenCode tool failed.", isError: true })
      }
    }
    if (results.size >= expectedCallIds.size) break
  }
  return results
}

/**
 * A tool call that just ended (OpenCode's `execute.after` event), as a stored session message. Kept at
 * once for the turn that waits for it: a compaction can hide the result from the next request, and
 * OpenCode may apply a summary it prepared before the call ended, without asking the plugin again.
 */
export function endedToolMessage(event: any): { content: unknown[] } {
  const { content, output } = event?.result ?? {}
  const text = (value: unknown) => [{ type: "text", text: typeof value === "string" ? value : value === undefined ? "" : JSON.stringify(value) }]
  return { content: [{
    type: "tool", id: event?.id,
    state: event?.status === "completed"
      ? { status: "completed", content: Array.isArray(content) ? content : text(content ?? output) }
      : { status: "error", error: event?.error },
  }] }
}

/**
 * How long a relayed call may run (OpenCode subagents can take long). As the server's own
 * `timeout`, it raises Claude Code's per-request limit (60 s for HTTP servers) and its idle limit
 * (5 min without a response or progress) for this server only.
 */
export const RELAY_TOOL_TIMEOUT_MS = 6 * 60 * 60 * 1000

const CONFIG_DIR_NAME = "opencode-mcp"

/** Removes every relay MCP config file of a profile (profile removed or moved). */
export function removeAllRelayMcpConfigs(configDir: string): void {
  try {
    rmSync(join(configDir, CONFIG_DIR_NAME), { recursive: true, force: true })
  } catch {}
}

function configPath(sessionID: string, configDir: string): string {
  return join(configDir, CONFIG_DIR_NAME, `${sessionID.replace(/[^\w.-]+/g, "_")}.json`)
}

/**
 * Writes the per-session MCP config Claude Code reads with `--mcp-config` (a file, so no JSON
 * goes through command-line quoting). It holds the session's relay token, so it lives in the
 * profile's own config folder (the user's ACL on Windows, 0600 elsewhere), not a shared temp
 * folder. The path is stable per session, so the spawn arguments don't change between turns.
 */
export function writeRelayMcpConfig(sessionID: string, configDir: string, url: string, authorization: string): string {
  const path = configPath(sessionID, configDir)
  createPrivateDir(join(configDir, CONFIG_DIR_NAME))
  const config = {
    mcpServers: {
      [RELAY_SERVER_NAME]: { type: "http", url, headers: { Authorization: authorization }, timeout: RELAY_TOOL_TIMEOUT_MS },
    },
  }
  writePrivateFile(path, JSON.stringify(config, null, 2))
  return path
}

export function removeRelayMcpConfig(sessionID: string, configDir: string): void {
  try {
    rmSync(configPath(sessionID, configDir), { force: true })
    rmSync(settingsPath(sessionID, configDir), { force: true })
  } catch {}
}

function settingsPath(sessionID: string, configDir: string): string {
  return join(configDir, CONFIG_DIR_NAME, `${sessionID.replace(/[^\w.-]+/g, "_")}.settings.json`)
}

/**
 * Writes a settings file whole or not at all, and only when it changes: a running Claude Code may
 * read its file again, so a failed write must leave the old one intact.
 */
function writeSettingsFile(path: string, settings: unknown): string {
  const text = JSON.stringify(settings, null, 2)
  try {
    if (readFileSync(path, "utf8") === text) return path
  } catch {}
  writePrivateFileAtomic(path, text)
  return path
}

/**
 * The settings for a process whose SendMessage check can't be set up (SendMessage is then off):
 * only the refusal of messages from outside. A file, the same for every chat of the profile,
 * because a .cmd launcher can't be given JSON as an argument. Throws when it can't be written.
 */
export function writeInboundRefusedSettings(configDir: string): string {
  // Not a name settingsPath() can produce for a session.
  const path = join(configDir, CONFIG_DIR_NAME, "inbound-refused.json")
  try {
    createPrivateDir(join(configDir, CONFIG_DIR_NAME))
    return writeSettingsFile(path, { crossSessionInbound: "refuse" })
  } catch (err) {
    throw new Error(`Claude Code wasn't started: its settings file ${path} couldn't be written (${err instanceof Error ? err.message : String(err)}).`)
  }
}

/**
 * The per-session Claude Code settings the plugin adds (`--settings`): messages from Claude Code
 * sessions outside OpenCode are refused, and each SendMessage is checked by the plugin first (see send-message-guard.ts). A file at a stable path, like the MCP config.
 */
export function writeClaudeSettings(
  sessionID: string,
  configDir: string,
  hook: { readonly url: string; readonly authorization: string },
): string {
  const path = settingsPath(sessionID, configDir)
  createPrivateDir(join(configDir, CONFIG_DIR_NAME))
  const settings = {
    crossSessionInbound: "refuse",
    hooks: {
      PreToolUse: [{
        matcher: "SendMessage",
        hooks: [{ type: "http", url: hook.url, headers: { Authorization: hook.authorization }, timeout: 10 }],
      }],
    },
  }
  return writeSettingsFile(path, settings)
}

/** The relay's per-turn key: a token and waiting turn belong to one profile on one thread. */
export function relayKey(profileId: string, sessionID: string): string {
  return `${profileId}|${sessionID}`
}

export function relayKeySessionID(key: string): string {
  const i = key.indexOf("|")
  return i >= 0 ? key.slice(i + 1) : key
}

/**
 * Approval prompts: Claude Code asks this relay tool (`--permission-prompt-tool
 * mcp__oc__approve`) before running something its permission mode doesn't allow by itself, and
 * the bridge shows OpenCode's own permission prompt, so the user's OpenCode permission rules
 * apply too. Offered only while the mode needs it (Ask, Accept edits).
 */
export const APPROVE_TOOL = "approve"
export const APPROVE_TOOL_FULL_NAME = `${RELAY_TOOL_PREFIX}${APPROVE_TOOL}`

export const APPROVE_DESCRIPTOR: McpToolDescriptor = {
  name: APPROVE_TOOL,
  description:
    "Internal: Claude Code calls this itself to ask the user for permission before running a tool. Never call it directly.",
  inputSchema: {
    type: "object",
    properties: {
      tool_name: { type: "string" },
      input: { type: "object" },
      tool_use_id: { type: "string" },
    },
    required: ["tool_name", "input"],
  },
}

/**
 * Claude in Chrome on request: Claude Code loads its browser tools only with `--chrome` (they
 * cost context on every turn), so by default Claude gets this one small tool instead. Calling it
 * asks the user (OpenCode's permission prompt); once allowed, the chat passes `--chrome` from the
 * user's next message on and keeps it.
 */
export const BROWSER_TOOL = "use_browser"

export const BROWSER_DESCRIPTOR: McpToolDescriptor = {
  name: BROWSER_TOOL,
  description: [
    "Connect the user's real Chrome browser (Claude in Chrome) to this conversation.",
    "Call it when the user asks for their real browser, or when a task needs one: end-to-end or UI tests in a real browser,",
    "pages that need the user's logins, visual checks. Don't use it for plain web lookups (WebFetch/WebSearch do that).",
    "The user is asked first (once per turn). If they allow it, the browser tools load from the user's next message:",
    "tell them to send any message to start, then check which browsers are connected before using them.",
  ].join(" "),
  inputSchema: {
    type: "object",
    properties: {
      reason: { type: "string", description: "One short line telling the user why you need their browser." },
    },
    required: ["reason"],
  },
}

export interface PermissionRequest {
  /** OpenCode permission action (`bash`, `edit`, `webfetch`, ...), so OpenCode's rules apply. */
  readonly action: string
  /** What the action touches (a command, a file path, a URL). */
  readonly resources: string[]
  /** What OpenCode saves when the user picks "Always" (the same command, path or URL). */
  readonly save: string[]
  readonly metadata: Record<string, unknown>
}

function str(v: unknown): string | undefined {
  return typeof v === "string" && v.length > 0 ? v : undefined
}

/**
 * Maps a Claude Code approval request to an OpenCode permission check under Claude's own
 * actions (like the Antigravity plugin's `antigravity.*`): `claude.execute` for shell commands,
 * `claude.edit`, `claude.read`, `claude.fetch`, `claude.search`, else `claude.<tool>`. OpenCode
 * prompts for them by default, remembers "Always" per command or path, and the user can add
 * rules for them in their OpenCode config.
 */
export function permissionRequestsFor(toolName: string, input: unknown): PermissionRequest[] {
  const i = (input && typeof input === "object" ? input : {}) as Record<string, unknown>
  const metadata = { claudeTool: toolName }
  // "Always" saves the resource as an OpenCode wildcard pattern, which has no escaping: save
  // only concrete values (no `*` or `?`), else the choice applies once.
  const one = (kind: string, resource: string | undefined, saveable = true): PermissionRequest[] => [
    {
      action: `claude.${kind}`,
      resources: [resource ?? ""],
      save: saveable && resource && !/[*?]/.test(resource) ? [resource] : [],
      metadata,
    },
  ]
  switch (toolName) {
    case "Bash":
    case "PowerShell":
      return one("execute", str(i.command))
    case "Edit":
    case "MultiEdit":
    case "Write":
    case "NotebookEdit":
      return one("edit", str(i.file_path) ?? str(i.notebook_path))
    case "Read":
      return one("read", str(i.file_path))
    case "Glob":
    case "Grep":
      // A search pattern (e.g. `**/*`) must never become a saved read rule: save only a path.
      return str(i.path) ? one("read", str(i.path)) : one("read", str(i.pattern), false)
    case "WebFetch":
      return one("fetch", str(i.url))
    case "WebSearch":
      return one("search", str(i.query))
    default: {
      let full = ""
      try {
        full = JSON.stringify(input ?? {})
      } catch {}
      // A truncated summary is not saved (it would cover other inputs with the same start).
      return one(toolName.replace(/[^\w-]+/g, "_").toLowerCase(), full.slice(0, 500), full.length <= 500)
    }
  }
}
/** Inputs larger than this (UTF-8 bytes) are not echoed back as `updatedInput` (Claude Code can reject large answers). */
const MAX_ECHOED_INPUT_CHARS = 30_000

/** Claude's approval actions, which OpenCode should ask about unless the user's rules say otherwise. */
export const CLAUDE_APPROVAL_ACTIONS = "claude.*"

/**
 * Agent transform: OpenCode's agents start from a catch-all `* -> allow` rule, so Claude's
 * approval actions would never prompt. Insert `<action> -> ask` right after that catch-all, so it
 * overrides only the default: the agent's own rules and the user's config rules come later and
 * still win (last match wins), and saved "Always" approvals settle the ask. Agents without the
 * catch-all (e.g. those that start from deny-all) are left alone. Returns true when it changed.
 */
export function insertDefaultAsk(
  permissions: { action: string; resource: string; effect: "allow" | "deny" | "ask" }[],
  action: string,
): boolean {
  // Only the user's own catch-all for these actions replaces the default; narrower rules
  // (e.g. deny `*.env`) keep it.
  if (permissions.some((r) => r.action === action && r.resource === "*")) return false
  const catchAll = permissions.findIndex((r) => r.action === "*" && r.resource === "*" && r.effect === "allow")
  if (catchAll < 0) return false
  permissions.splice(catchAll + 1, 0, { action, resource: "*", effect: "ask" })
  return true
}
/** The single text block Claude Code expects back from a permission prompt tool. */
export function permissionAnswer(allowed: boolean, input: unknown, message?: string): string {
  if (!allowed) return JSON.stringify({ behavior: "deny", message: message || "The user denied this action." })
  // The input is unchanged: echo it only when small (older Claude Code versions want it; large
  // answers can be rejected).
  let size = Infinity
  try {
    size = Buffer.byteLength(JSON.stringify(input ?? {}), "utf8")
  } catch {}
  return JSON.stringify(
    size <= MAX_ECHOED_INPUT_CHARS ? { behavior: "allow", updatedInput: input && typeof input === "object" ? input : {} } : { behavior: "allow" },
  )
}
