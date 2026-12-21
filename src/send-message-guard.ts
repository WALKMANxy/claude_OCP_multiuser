// Claude Code's SendMessage does two things: it continues one of the chat's own subagents (by its
// agent ID, or the name Claude gave it), and it messages other Claude Code sessions running on the
// machine, outside OpenCode. In an OpenCode chat only the first is wanted: other sessions of the
// project are reached with session_send, and sessions outside OpenCode are not the chat's business.
// Claude Code asks the plugin before each SendMessage (a PreToolUse HTTP hook on the relay) and
// gets this verdict. Inbound messages from outside sessions are refused by a setting
// (crossSessionInbound), and ListAgents, which lists those sessions, is turned off.

import { readFileSync, statSync } from "node:fs"
import { relative, resolve, isAbsolute } from "node:path"

/** A Claude Code subagent's ID, as the Agent tool reports it (`agentId: a1b2...`). */
const AGENT_ID = /^a[0-9a-f]{16}$/i
/** Transcripts beyond this are read only from their end (recent subagents are what matter). */
const MAX_TRANSCRIPT_BYTES = 8 * 1024 * 1024

export const SEND_MESSAGE_TOOL = "SendMessage"

export const SEND_MESSAGE_DENIED = [
  "In this OpenCode chat, SendMessage only continues this chat's own subagents (by agent ID or the name you gave one).",
  "To message another OpenCode session of this project, use mcp__oc__session_send. Claude Code sessions outside OpenCode can't be reached from here.",
].join(" ")

/** Names and agent IDs of the subagents a transcript started (its Agent/Task calls and results). */
export function ownSubagentRefs(transcript: string): Set<string> {
  const refs = new Set<string>()
  for (const match of transcript.matchAll(/agentId:\s*(a[0-9a-f]{16})/gi)) refs.add(match[1].toLowerCase())
  for (const line of transcript.split("\n")) {
    if (!line.includes("tool_use") || !/"name":"(Agent|Task)"/.test(line)) continue
    let entry: any
    try {
      entry = JSON.parse(line)
    } catch {
      continue
    }
    const content = entry?.message?.content
    if (!Array.isArray(content)) continue
    for (const block of content) {
      if (block?.type !== "tool_use" || (block.name !== "Agent" && block.name !== "Task")) continue
      const name = block.input?.name
      if (typeof name === "string" && name.trim()) refs.add(name.trim().toLowerCase())
    }
  }
  return refs
}

/** The transcript Claude Code named, only when it lies inside the profile's config folder. */
export function readTranscript(path: unknown, configDir: string): string | undefined {
  if (typeof path !== "string" || !path) return undefined
  const full = resolve(path)
  const rel = relative(resolve(configDir), full)
  if (!rel || rel.startsWith("..") || isAbsolute(rel)) return undefined
  try {
    const size = statSync(full).size
    const text = readFileSync(full, "utf8")
    return size > MAX_TRANSCRIPT_BYTES ? text.slice(-MAX_TRANSCRIPT_BYTES) : text
  } catch {
    return undefined
  }
}

/** The hook's answer for one PreToolUse request: {} lets the call run. */
export function sendMessageVerdict(body: any, transcript: (path: unknown) => string | undefined): Record<string, unknown> {
  if (body?.tool_name !== SEND_MESSAGE_TOOL) return {}
  const to = String(body?.tool_input?.to ?? "").trim()
  if (AGENT_ID.test(to)) return {}
  if (to) {
    const text = transcript(body?.transcript_path)
    if (text && ownSubagentRefs(text).has(to.toLowerCase())) return {}
  }
  return {
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason: SEND_MESSAGE_DENIED,
    },
  }
}
