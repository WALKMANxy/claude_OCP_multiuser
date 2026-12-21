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

const transcriptLines = [
  JSON.stringify({ type: "assistant", message: { content: [{ type: "tool_use", name: "Agent", input: { name: "researcher", prompt: "x" } }] } }),
  JSON.stringify({ type: "user", message: { content: [{ type: "tool_result", content: [{ type: "text", text: "done\nagentId: a0123456789abcdef (use SendMessage ...)" }] }] } }),
  JSON.stringify({ type: "assistant", message: { content: [{ type: "tool_use", name: "Bash", input: { name: "not-an-agent" } }] } }),
].join("\n")

const send = (to: string, transcript_path?: string) => ({ tool_name: "SendMessage", tool_input: { to, message: "hi" }, ...(transcript_path ? { transcript_path } : {}) })
const denied = (verdict: any) => verdict?.hookSpecificOutput?.permissionDecision === "deny"

describe("SendMessage guard", () => {
  test("collects the names and agent IDs of the chat's own subagents", () => {
    const refs = ownSubagentRefs(transcriptLines)
    expect(refs.has("researcher")).toBe(true)
    expect(refs.has("a0123456789abcdef")).toBe(true)
    expect(refs.has("not-an-agent")).toBe(false)
  })

  test("an agent ID or an own subagent's name runs; anything else is denied", () => {
    const read = () => transcriptLines
    expect(sendMessageVerdict(send("a0123456789abcdef"), read)).toEqual({})
    expect(sendMessageVerdict(send("Researcher"), read)).toEqual({})
    const verdict: any = sendMessageVerdict(send("Garage-logbook builds and test fixes"), read)
    expect(denied(verdict)).toBe(true)
    expect(verdict.hookSpecificOutput.permissionDecisionReason).toBe(SEND_MESSAGE_DENIED)
    expect(denied(sendMessageVerdict(send(""), read))).toBe(true)
    // An agent ID only counts when the chat started that subagent.
    expect(denied(sendMessageVerdict(send("afedcba9876543210"), read))).toBe(true)
    expect(denied(sendMessageVerdict(send("a0123456789abcdef"), () => undefined))).toBe(true)
    // Other tools aren't this hook's business; a malformed request or a failure is denied.
    expect(sendMessageVerdict({ tool_name: "Bash", tool_input: {} }, read)).toEqual({})
    expect(denied(sendMessageVerdict(undefined, read))).toBe(true)
    expect(denied(sendMessageVerdict(send("researcher"), () => { throw new Error("boom") }))).toBe(true)
  })

  test("reads only transcripts inside the profile's config folder", () => {
    const root = mkdtempSync(join(tmpdir(), "smg-"))
    dirs.push(root)
    const configDir = join(root, "profile")
    mkdirSync(join(configDir, "projects"), { recursive: true })
    const inside = join(configDir, "projects", "t.jsonl")
    const outside = join(root, "elsewhere.jsonl")
    writeFileSync(inside, transcriptLines)
    writeFileSync(outside, transcriptLines)
    expect(readTranscript(inside, configDir)).toBe(transcriptLines)
    expect(readTranscript(outside, configDir)).toBeUndefined()
    expect(readTranscript(join(configDir, "..", "elsewhere.jsonl"), configDir)).toBeUndefined()
    expect(readTranscript(undefined, configDir)).toBeUndefined()
    expect(readTranscript(join(configDir, "projects"), configDir)).toBeUndefined()
    // A link inside the folder to a file outside isn't followed out.
    try {
      symlinkSync(outside, join(configDir, "projects", "link.jsonl"))
      expect(readTranscript(join(configDir, "projects", "link.jsonl"), configDir)).toBeUndefined()
    } catch (err: any) {
      if (err?.code !== "EPERM") throw err
    }
    // A name known only from a transcript outside the folder isn't trusted.
    expect(denied(sendMessageVerdict(send("researcher", outside), (p) => readTranscript(p, configDir)))).toBe(true)
    expect(sendMessageVerdict(send("researcher", inside), (p) => readTranscript(p, configDir))).toEqual({})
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
