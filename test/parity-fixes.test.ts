import { expect, test } from "bun:test"
import { buildCompactionSummary, buildHandoffHistory, hasUnseenForeignAssistantHistory, summarySeenByClaude, undeliveredForClaude } from "../src/claude-bridge.js"
import { BACKGROUND_WAKE_TEXT } from "../src/bridge-shared.js"
import { MAX_RELAY_BODY_BYTES, McpRelayServer } from "../src/mcp-relay.js"

const user = (text: string, id?: string) => ({ role: "user" as const, ...(id ? { id } : {}), content: [{ type: "text" as const, text }] })
const claude = (text: string) => ({ role: "assistant" as const, content: [{ type: "text" as const, text, providerOptions: { claude1: { claude: true } } }] })
const other = (text: string) => ({ role: "assistant" as const, content: [{ type: "text" as const, text }] })
const checkpoint = (summary: string, recent: string) =>
  user(`<conversation-checkpoint>\nThe following is a summary and serialized record of earlier conversation.\n\n<summary>\n${summary}\n</summary>\n\n<recent-context>\n${recent}\n</recent-context>\n</conversation-checkpoint>`)

test("a handoff that shortens a checkpoint cuts its summary, not the newest messages after it", () => {
  const cut = buildHandoffHistory([checkpoint("S".repeat(20_000), "[User]: NEWEST REQUEST")], { maxChars: 8_000 }).join("\n")
  expect(cut.length).toBeLessThanOrEqual(8_000)
  expect(cut).toContain("[truncated]")
  expect(cut).toContain("[User]: NEWEST REQUEST")
  const huge = buildHandoffHistory([checkpoint("summary", `[User]: ${"r".repeat(20_000)} NEWEST REQUEST`)], { maxChars: 8_000 }).join("\n")
  expect(huge.length).toBeLessThanOrEqual(8_000)
  expect(huge).toEndWith("NEWEST REQUEST\n</recent-context>\n</conversation-checkpoint>")
  expect(huge).toContain("summary\n</summary>")
  // Both too long: the summary keeps its start, 40% of the room.
  const both = buildHandoffHistory([checkpoint("S".repeat(20_000), `[User]: ${"r".repeat(20_000)} NEWEST REQUEST`)], { maxChars: 8_000 }).join("\n")
  expect(both.length).toBeLessThanOrEqual(8_000)
  expect(both).toContain("NEWEST REQUEST")
  expect(both.match(/S{9,}/)![0].length).toBeGreaterThan(2_500)
  expect(both.match(/r{9,}/)![0].length).toBeGreaterThan(3_500)
})

test("Claude's report on a wake-up doesn't hide another model's turn from it", () => {
  const before = [user("start", "u1"), claude("started")]
  const wake = [user(BACKGROUND_WAKE_TEXT, "w1"), claude("The build passed.")]
  const foreign = [user("ask the other model", "u2"), other("other model's answer")]
  expect(hasUnseenForeignAssistantHistory([...before, ...wake, user("next")], "claude1")).toBe(false)
  expect(hasUnseenForeignAssistantHistory([...before, ...foreign, ...wake, user("next")], "claude1")).toBe(true)
  // Once Claude answered a message of the user's, it was handed over.
  expect(hasUnseenForeignAssistantHistory([...before, ...foreign, ...wake, user("next"), claude("ok"), user("more")], "claude1")).toBe(false)
  const given = () => true
  expect(summarySeenByClaude([...before, ...wake], "claude1", given)).toBe(true)
  expect(summarySeenByClaude([...before, ...foreign, ...wake], "claude1", given)).toBe(false)
})

test("a wake-up delivered with a message of the user's: the reply answers that message", () => {
  const wake = (id: string) => user(BACKGROUND_WAKE_TEXT, id)
  const chat = [user("start", "u1"), claude("started"), user("ask the other model", "u2"), other("its answer")]
  expect(hasUnseenForeignAssistantHistory([...chat, user("and you?", "u3"), wake("w1"), claude("I agree."), user("more", "u4")], "claude1")).toBe(false)
  expect(hasUnseenForeignAssistantHistory([...chat, wake("w1"), wake("w2"), claude("Built."), user("more", "u4")], "claude1")).toBe(true)
})

test("a report on a wake-up doesn't answer a message Claude was never given", () => {
  const chat = [user("start", "u1"), claude("started"), user("left at the usage limit", "u2"), user(BACKGROUND_WAKE_TEXT, "w1"), claude("Built."), user("next", "u3")]
  const ids = (messages: any[], given: string[]) => undeliveredForClaude(messages, "claude1", (id) => given.includes(id)).map((message) => message.id)
  // Delivered apart: the limit's notice stands between the two.
  const notice = { role: "assistant" as const, content: [{ type: "text" as const, text: "limit", providerOptions: { claude1: { localStatus: true } } }] }
  expect(ids([...chat.slice(0, 3), notice, ...chat.slice(3)], ["u1", "u3"])).toEqual(["u2"])
  expect(ids([...chat.slice(0, 3), notice, ...chat.slice(3)], ["u1", "u2", "u3"])).toEqual([])
})

test("a checkpoint's recent messages may hold its own tags", () => {
  const line = buildHandoffHistory([checkpoint("S".repeat(20_000), "[User]: FIRST about <recent-context> tags\n\n[User]: LAST")], { maxChars: 8_000 }).join("\n")
  expect(line).toContain("FIRST about <recent-context> tags")
  expect(line).toContain("LAST")
})

test("a digest keeps all of a summary a model wrote", () => {
  const digest = buildCompactionSummary([checkpoint("## Objective\n- Import data\n\n## Decisions\n- use sqlite\n\n## Important Context\n- none", ""), user("go on")])
  expect(digest).toContain("- use sqlite")
  expect(digest).toContain("## Objective\n- Import data\n")
})

test("a relay request over the size limit gets its 413, declared or streamed", async () => {
  const relay = new McpRelayServer({ getTools: () => [], callTool: async () => ({ content: [] }) } as any)
  await relay.start()
  try {
    const headers = { "Content-Type": "application/json", Authorization: relay.authHeaders("A")[0].value }
    const size = MAX_RELAY_BODY_BYTES + 1024 * 1024
    const declared = await fetch(relay.urlForSession("A"), { method: "POST", headers, body: "x".repeat(size) })
    expect(declared.status).toBe(413)
    let sent = 0
    const body = new ReadableStream({
      pull(controller) {
        if (sent >= size) return controller.close()
        controller.enqueue(new Uint8Array(256 * 1024))
        sent += 256 * 1024
      },
    })
    const streamed = await fetch(relay.urlForSession("A"), { method: "POST", headers, body, duplex: "half" } as any)
    expect(streamed.status).toBe(413)
  } finally {
    await relay.stop()
  }
})
