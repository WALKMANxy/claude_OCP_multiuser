import { mkdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { LanguageModelV3Prompt, LanguageModelV3ToolResultOutput } from "@ai-sdk/provider"
import type { McpToolDescriptor } from "./mcp-relay.js"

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

/** True for OpenCode tools relayed to Claude (everything but Claude Code's own equivalents). */
export function isRelayedTool(name: string): boolean {
  return !CLAUDE_NATIVE_TOOLS.has(name.toLowerCase())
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

/** Results OpenCode returned for the relayed calls of the previous step, by tool call ID. */
export function extractToolResultsFromPrompt(
  prompt: LanguageModelV3Prompt,
  expectedCallIds: ReadonlySet<string>,
): Map<string, { text: string; isError: boolean }> {
  const results = new Map<string, { text: string; isError: boolean }>()
  for (let i = prompt.length - 1; i >= 0; i--) {
    const msg = prompt[i]
    if (msg.role !== "tool" && msg.role !== "assistant") continue
    for (const part of msg.content as any[]) {
      if (part?.type !== "tool-result") continue
      if (!expectedCallIds.has(part.toolCallId) || results.has(part.toolCallId)) continue
      results.set(part.toolCallId, formatToolResultOutput(part.output))
    }
    if (results.size >= expectedCallIds.size) break
  }
  return results
}

function configPath(sessionID: string, profileId: string, baseDir: string): string {
  const safe = (s: string) => s.replace(/[^\w.-]+/g, "_")
  return join(baseDir, "claude-multiuser-mcp", `${safe(profileId)}-${safe(sessionID)}.json`)
}

/**
 * Writes the per-session MCP config Claude Code reads with `--mcp-config` (a file, so no JSON
 * goes through command-line quoting; owner-only, since it holds the session's relay token).
 * The path is stable per session, so the spawn arguments don't change between turns.
 */
export function writeRelayMcpConfig(
  sessionID: string,
  profileId: string,
  url: string,
  authorization: string,
  baseDir: string = tmpdir(),
): string {
  const path = configPath(sessionID, profileId, baseDir)
  mkdirSync(join(baseDir, "claude-multiuser-mcp"), { recursive: true, mode: 0o700 })
  const config = {
    mcpServers: {
      [RELAY_SERVER_NAME]: { type: "http", url, headers: { Authorization: authorization } },
    },
  }
  writeFileSync(path, JSON.stringify(config, null, 2), { encoding: "utf8", mode: 0o600 })
  return path
}

export function removeRelayMcpConfig(sessionID: string, profileId: string, baseDir: string = tmpdir()): void {
  try {
    rmSync(configPath(sessionID, profileId, baseDir), { force: true })
  } catch {}
}
