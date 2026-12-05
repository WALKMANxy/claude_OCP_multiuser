import { describe, expect, test } from "bun:test"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { readRegistry, resolveChatDefaults, updateChatDefaults } from "../src/registry.js"

describe("chat defaults in the registry", () => {
  test("shipped defaults when missing; updates merge and keep the other registry fields", async () => {
    const dir = mkdtempSync(join(tmpdir(), "chat-defaults-"))
    const reg = join(dir, "claude-multiuser.json")
    expect(resolveChatDefaults(readRegistry(reg))).toEqual({ codeMode: true, mode: "auto", remember: false })
    writeFileSync(reg, JSON.stringify({ version: 1, profiles: [], disabledIds: ["x"], chatDefaults: { mode: "bogus" } }))
    expect(resolveChatDefaults(readRegistry(reg)).mode).toBe("auto")
    expect(await updateChatDefaults(reg, { remember: true, mode: "plan" })).toEqual({ codeMode: true, mode: "plan", remember: true })
    expect(await updateChatDefaults(reg, { codeMode: false })).toEqual({ codeMode: false, mode: "plan", remember: true })
    expect(JSON.parse(readFileSync(reg, "utf8")).disabledIds).toEqual(["x"])
    rmSync(dir, { recursive: true, force: true })
  })
})
