import { afterEach, describe, expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { McpRelayServer } from "../src/mcp-relay.js"
import { SEND_MESSAGE_DENIED, ownSubagentRefs, readTranscript, sendMessageVerdict } from "../src/send-message-guard.js"

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

const CLAUDE = "11111111-2222-3333-4444-555555555555"
const use = (id: string, name: string, input: unknown) => JSON.stringify({ type: "assistant", message: { content: [{ type: "tool_use", id, name, input }] } })
const result = (id: string, text: string, toolUseResult?: unknown) =>
  JSON.stringify({ type: "user", message: { content: [{ type: "tool_result", tool_use_id: id, content: [{ type: "text", text }] }] }, toolUseResult })
// The shape Claude Code 2.1.348 writes.
const transcriptLines = [
  use("t1", "Agent", { name: "researcher", prompt: "x" }),
  result("t1", "done", { status: "completed", agentId: "a0123456789abcdef" }),
  use("t2", "Bash", { name: "not-an-agent" }),
  result("t2", "agentId: afedcba9876543210 (quoted)", { stdout: "agentId: afedcba9876543210", agentId: "abbbbbbbbbbbbbbbb" }),
  use("t3", "Agent", { name: "never-started", prompt: "x" }),
  result("t3", "failed", "Error: no such agent type"),
].join("\n")

const send = (to: string, transcript_path = `/p/${CLAUDE}.jsonl`, extra = {}) => ({
  tool_name: "SendMessage", session_id: CLAUDE, transcript_path, tool_input: { to, message: "hi" }, ...extra,
})
const verdict = (body: any, read: (path: unknown) => string | undefined, claude: string | null = CLAUDE) => sendMessageVerdict(body, claude, read)
const denied = (answer: any) => answer?.hookSpecificOutput?.permissionDecision === "deny"

describe("SendMessage guard", () => {
  test("collects the names and agent IDs of the chat's own subagents", () => {
    const refs = ownSubagentRefs(transcriptLines)
    expect(refs.has("researcher")).toBe(true)
    expect(refs.has("a0123456789abcdef")).toBe(true)
    // Not from other tools, not from text that quotes an ID, not from a call that started nothing.
    expect([...refs].sort()).toEqual(["a0123456789abcdef", "researcher"])
  })

  test("an agent ID or an own subagent's name runs; anything else is denied", () => {
    const read = () => transcriptLines
    expect(verdict(send("a0123456789abcdef"), read)).toEqual({})
    expect(verdict(send("Researcher"), read)).toEqual({})
    const outside: any = verdict(send("Garage-logbook builds and test fixes"), read)
    expect(denied(outside)).toBe(true)
    expect(outside.hookSpecificOutput.permissionDecisionReason).toBe(SEND_MESSAGE_DENIED)
    expect(denied(verdict(send(""), read))).toBe(true)
    // An agent ID only counts when the chat started that subagent.
    expect(denied(verdict(send("afedcba9876543210"), read))).toBe(true)
    expect(denied(verdict(send("a0123456789abcdef"), () => undefined))).toBe(true)
    // Other tools aren't this hook's business; a malformed request or a failure is denied.
    expect(verdict({ tool_name: "Bash", tool_input: {} }, read)).toEqual({})
    expect(denied(verdict(undefined, read))).toBe(true)
    expect(denied(verdict(send("researcher"), () => { throw new Error("boom") }))).toBe(true)
  })

  test("only the chat's own Claude session and transcript count", () => {
    const read = () => transcriptLines
    expect(denied(verdict(send("researcher"), read, "99999999-2222-3333-4444-555555555555"))).toBe(true)
    expect(denied(verdict(send("researcher"), read, null))).toBe(true)
  })

  test("a background subagent can write to its own chat; the chat itself has no main to reach", () => {
    expect(verdict(send("main", undefined, { agent_id: "a0123456789abcdef" }), () => undefined)).toEqual({})
    expect(denied(verdict(send("main"), () => transcriptLines))).toBe(true)
  })

  test("reads only transcripts inside the profile's config folder", () => {
    const root = mkdtempSync(join(tmpdir(), "smg-"))
    dirs.push(root)
    const configDir = join(root, "profile")
    mkdirSync(join(configDir, "projects"), { recursive: true })
    const inside = join(configDir, "projects", `${CLAUDE}.jsonl`)
    const outside = join(root, `${CLAUDE}.jsonl`)
    writeFileSync(inside, transcriptLines)
    writeFileSync(outside, transcriptLines)
    const readIt = (path: unknown) => readTranscript(path, configDir, CLAUDE)
    expect(readIt(inside)).toBe(transcriptLines)
    expect(readIt(outside)).toBeUndefined()
    expect(readIt(join(configDir, "..", `${CLAUDE}.jsonl`))).toBeUndefined()
    expect(readIt(undefined)).toBeUndefined()
    expect(readIt(join(configDir, "projects"))).toBeUndefined()
    // Another session's transcript of the same profile.
    const other = join(configDir, "projects", "99999999-2222-3333-4444-555555555555.jsonl")
    writeFileSync(other, transcriptLines)
    expect(readIt(other)).toBeUndefined()
    expect(readTranscript(inside, configDir, null)).toBeUndefined()
    // A link inside the folder to a file outside isn't followed out.
    try {
      mkdirSync(join(configDir, "projects", "links"))
      const link = join(configDir, "projects", "links", `${CLAUDE}.jsonl`)
      symlinkSync(outside, link)
      expect(readIt(link)).toBeUndefined()
      // Nor is one named for this session that leads to another session's transcript.
      rmSync(link)
      symlinkSync(other, link)
      expect(readIt(link)).toBeUndefined()
    } catch (err: any) {
      if (err?.code !== "EPERM") throw err
    }
    // A name known only from a transcript outside the folder isn't trusted.
    expect(denied(verdict(send("researcher", outside), readIt))).toBe(true)
    expect(verdict(send("researcher", inside), readIt)).toEqual({})
  })
})

describe("relay hook route", () => {
  test("answers the session's PreToolUse hook with its token only", async () => {
    const seen: unknown[] = []
    const relay = new McpRelayServer({
      getTools: () => [],
      callTool: async () => ({ content: [] }),
      preToolUse: (key, body) => {
        seen.push({ key, body })
        return { decision: key }
      },
    })
    await relay.start()
    try {
      const url = relay.hookUrlForSession("p|s1")
      expect(url).toMatch(/\/hook\/p%7Cs1$/)
      const [auth] = relay.authHeaders("p|s1")
      const ok = await fetch(url, { method: "POST", headers: { Authorization: auth.value, "content-type": "application/json" }, body: JSON.stringify({ tool_name: "SendMessage" }) })
      expect(ok.status).toBe(200)
      expect(await ok.json()).toEqual({ decision: "p|s1" })
      expect(seen).toEqual([{ key: "p|s1", body: { tool_name: "SendMessage" } }])
      const wrong = await fetch(url, { method: "POST", headers: { Authorization: "Bearer nope" }, body: "{}" })
      expect(wrong.status).toBe(401)
      // Another session's token doesn't work here.
      const [other] = relay.authHeaders("p|s2")
      const crossed = await fetch(url, { method: "POST", headers: { Authorization: other.value }, body: "{}" })
      expect(crossed.status).toBe(401)
      expect(seen).toHaveLength(1)
    } finally {
      await relay.stop()
    }
  })

  test("a failing check denies the call (Claude Code would let it run on a hook error)", async () => {
    const relay = new McpRelayServer({
      getTools: () => [],
      callTool: async () => ({ content: [] }),
      preToolUse: () => { throw new Error("boom") },
    })
    await relay.start()
    try {
      const [auth] = relay.authHeaders("p|s1")
      const res = await fetch(relay.hookUrlForSession("p|s1"), { method: "POST", headers: { Authorization: auth.value }, body: "{}" })
      expect(res.status).toBe(200)
      expect(denied(await res.json())).toBe(true)
    } finally {
      await relay.stop()
    }
  })
})
