import { afterEach, describe, expect, test } from "bun:test"
import { buildClaudeSpawnEnv, claudeContextWindow, setClaudeContextCap } from "../src/claude-bridge.js"
import {
  CLAUDE_CONTEXT_CAP,
  CLAUDE_CONTEXT_CAPS_PLUGIN,
  claudeContextCapFrom,
  detectClaudeContextCap,
  isClaudeFamily,
} from "../src/context-caps.js"

afterEach(() => {
  setClaudeContextCap(undefined)
})

describe("claudeContextCapFrom", () => {
  test("an active claude-context-caps plugin (OpenCode 2.6+) means the 432k cap", () => {
    const list = { data: [{ id: "opencode.tool.read" }, { id: CLAUDE_CONTEXT_CAPS_PLUGIN, state: { status: "active" } }] }
    expect(claudeContextCapFrom(list)).toBe(CLAUDE_CONTEXT_CAP)
    expect(claudeContextCapFrom(list.data)).toBe(CLAUDE_CONTEXT_CAP)
  })

  test("no such plugin (OpenCode 2.5 and older, or opted out) means no cap", () => {
    expect(claudeContextCapFrom({ data: [{ id: "opencode.tool.read", state: { status: "active" } }] })).toBeUndefined()
    expect(claudeContextCapFrom({ data: [{ id: CLAUDE_CONTEXT_CAPS_PLUGIN, state: { status: "disabled" } }] })).toBeUndefined()
    expect(claudeContextCapFrom(undefined)).toBeUndefined()
  })

  test("a failing or missing plugin list means no cap", async () => {
    expect(await detectClaudeContextCap(undefined)).toBeUndefined()
    expect(await detectClaudeContextCap(async () => { throw new Error("boom") })).toBeUndefined()
    expect(await detectClaudeContextCap(async () => ({ data: [{ id: CLAUDE_CONTEXT_CAPS_PLUGIN, state: { status: "active" } }] }))).toBe(432_000)
  })

  test("only Claude families are capped", () => {
    expect(isClaudeFamily("claude-opus-5-5")).toBe(true)
    expect(isClaudeFamily("gemini-4-neon")).toBe(false)
    expect(isClaudeFamily(undefined)).toBe(false)
  })
})

describe("claudeContextWindow under OpenCode's cap", () => {
  test("without a cap a 1M profile keeps 1M", () => {
    expect(claudeContextWindow(1_000_000)).toBe(1_000_000)
  })

  test("with the cap a 1M profile reports 432k and Claude Code compacts just below OpenCode's trigger", () => {
    expect(setClaudeContextCap(CLAUDE_CONTEXT_CAP)).toBe(true)
    expect(setClaudeContextCap(CLAUDE_CONTEXT_CAP)).toBe(false)
    expect(claudeContextWindow(1_000_000)).toBe(432_000)
    const env = buildClaudeSpawnEnv({ configDir: "/tmp/x", autoCompactWindow: 1_000_000 }, {})
    // OpenCode: 15% below 432k (367.2k). Claude Code: 33k below the value it gets.
    expect(Number(env.CLAUDE_CODE_AUTO_COMPACT_WINDOW) - 33_000).toBe(354_240)
  })

  test("profiles under the cap are unchanged", () => {
    setClaudeContextCap(CLAUDE_CONTEXT_CAP)
    expect(claudeContextWindow(400_000)).toBe(400_000)
    expect(claudeContextWindow(50_000)).toBe(100_000)
  })
})
