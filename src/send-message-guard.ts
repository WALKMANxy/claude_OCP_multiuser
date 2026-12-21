// Claude Code's SendMessage does two things: it continues one of the chat's own subagents (by its
// agent ID, or the name Claude gave it), and it messages other Claude Code sessions running on the
// machine, outside OpenCode. In an OpenCode chat only the first is wanted: other sessions of the
// project are reached with session_send, and sessions outside OpenCode are not the chat's business.
// Claude Code asks the plugin before each SendMessage (a PreToolUse HTTP hook on the relay) and
// gets this verdict. Inbound messages from outside sessions are refused by a setting
// (crossSessionInbound), and ListAgents, which lists those sessions, is turned off.

import { closeSync, fstatSync, openSync, readSync, realpathSync } from "node:fs"
import { basename, isAbsolute, relative } from "node:path"

/** Transcripts beyond this are read only from their end (recent subagents are what matter). */
const MAX_TRANSCRIPT_BYTES = 8 * 1024 * 1024

export const SEND_MESSAGE_TOOL = "SendMessage"

export const SEND_MESSAGE_DENIED = [
  "In this OpenCode chat, SendMessage only continues this chat's own subagents (by agent ID or the name you gave one).",
  "To message another OpenCode session of this project, use mcp__oc__session_send. Claude Code sessions outside OpenCode can't be reached from here.",
].join(" ")

/**
 * Agent IDs and names of the subagents a transcript started: the ID Claude Code recorded in the
 * structured result of an Agent/Task call, and that call's name. Text is never searched for IDs,
 * so one quoted in a message or a file doesn't count.
 */
export function ownSubagentRefs(transcript: string): Set<string> {
  const refs = new Set<string>()
  /** Agent/Task calls by tool use ID, with the name the subagent was given. */
  const calls = new Map<string, string | undefined>()
  for (const line of transcript.split("\n")) {
    if (!line.includes('"tool_use')) continue
    let entry: any
    try {
      entry = JSON.parse(line)
    } catch {
      continue
    }
    const content = entry?.message?.content
    if (!Array.isArray(content)) continue
    for (const block of content) {
      if (entry.type === "assistant" && block?.type === "tool_use" && typeof block.id === "string" && (block.name === "Agent" || block.name === "Task")) {
        const name = block.input?.name
        calls.set(block.id, typeof name === "string" && name.trim() ? name.trim().toLowerCase() : undefined)
      } else if (entry.type === "user" && block?.type === "tool_result" && calls.has(block.tool_use_id)) {
        const agentId = entry.toolUseResult?.agentId
        if (typeof agentId !== "string" || !agentId) continue
        refs.add(agentId.toLowerCase())
        const name = calls.get(block.tool_use_id)
        if (name) refs.add(name)
      }
    }
  }
  return refs
}

/**
 * The end of the transcript Claude Code named: only a regular file whose real path (links
 * resolved) lies inside the profile's config folder and is named for the chat's Claude session.
 */
export function readTranscript(path: unknown, configDir: string, claudeSessionId: string | null | undefined): string | undefined {
  if (typeof path !== "string" || !path || !claudeSessionId) return undefined
  try {
    const full = realpathSync(path)
    if (basename(full) !== `${claudeSessionId}.jsonl`) return undefined
    const rel = relative(realpathSync(configDir), full)
    if (!rel || rel.startsWith("..") || isAbsolute(rel)) return undefined
    const fd = openSync(full, "r")
    try {
      const stat = fstatSync(fd)
      if (!stat.isFile()) return undefined
      const length = Math.min(stat.size, MAX_TRANSCRIPT_BYTES)
      const buffer = Buffer.alloc(length)
      let read = 0
      while (read < length) {
        const count = readSync(fd, buffer, read, length - read, stat.size - length + read)
        if (count === 0) break
        read += count
      }
      return buffer.toString("utf8", 0, read)
    } finally {
      closeSync(fd)
    }
  } catch {
    return undefined
  }
}

const DENY = {
  hookSpecificOutput: {
    hookEventName: "PreToolUse",
    permissionDecision: "deny",
    permissionDecisionReason: SEND_MESSAGE_DENIED,
  },
}

/**
 * The hook's answer for one PreToolUse request: {} lets the call run. SendMessage runs only to a
 * subagent the chat's own transcript started (its agent ID or the name it was given); anything
 * else, a malformed request or a failure is denied.
 */
export function sendMessageVerdict(
  body: any,
  /** The Claude Code session of the chat whose token the request carried. */
  claudeSessionId: string | null | undefined,
  /** Reads that session's transcript (readTranscript); undefined for any other file. */
  transcript: (path: unknown) => string | undefined,
): Record<string, unknown> {
  try {
    if (body?.tool_name !== SEND_MESSAGE_TOOL) return body && typeof body === "object" && typeof body.tool_name === "string" ? {} : DENY
    const to = String(body?.tool_input?.to ?? "").trim()
    if (!to) return DENY
    // A background subagent writing to its own chat.
    if (to === "main" && typeof body.agent_id === "string" && body.agent_id) return {}
    // Only the chat's own transcript says which subagents are its own.
    if (!claudeSessionId || body.session_id !== claudeSessionId) return DENY
    const text = transcript(body?.transcript_path)
    return text && ownSubagentRefs(text).has(to.toLowerCase()) ? {} : DENY
  } catch {
    return DENY
  }
}
