import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { existsSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createModelCatalog, FALLBACK_MODELS, parseClaudeModels, type CatalogModel } from "../src/model-catalog.js"

const efforts = ["low", "medium", "high", "xhigh", "max"]
// Claude Code's `initialize` answer, as an account reported it (trimmed).
const reported = [
  { value: "default", resolvedModel: "claude-opus-5-5", displayName: "Default (recommended)", supportsEffort: true, supportedEffortLevels: efforts },
  { value: "opus", resolvedModel: "claude-opus-5-5", displayName: "Opus 5.5", supportsEffort: true, supportedEffortLevels: efforts },
  { value: "fable", resolvedModel: "claude-fable-5-2", displayName: "Fable 5.2", supportsEffort: true, supportedEffortLevels: efforts },
  { value: "sonnet", resolvedModel: "claude-sonnet-5-5", displayName: "Sonnet 5.5", supportsEffort: true, supportedEffortLevels: efforts },
  { value: "haiku", resolvedModel: "claude-haiku-5-5", displayName: "Haiku 5.5", supportsEffort: true, supportedEffortLevels: ["low", "medium", "high"] },
  { value: "claude-haiku-4-5-20251001", resolvedModel: "claude-haiku-4-5-20251001", displayName: "Haiku 4.5", supportsEffort: false },
  { value: "claude-opus-4-6", resolvedModel: "claude-opus-4-6", displayName: "Opus 4.6", supportsEffort: true, supportedEffortLevels: efforts },
]

describe("Claude Code's model list", () => {
  test("one entry per model, in its order, without the default alias; names and effort levels as reported", () => {
    const models = parseClaudeModels(reported)!
    expect(models.map((m) => m.id)).toEqual(["claude-opus-5-5", "claude-fable-5-2", "claude-sonnet-5-5", "claude-haiku-5-5", "claude-haiku-4-5-20251001", "claude-opus-4-6"])
    expect(models.map((m) => m.name)).toEqual(["Claude Opus 5.5", "Claude Fable 5.2", "Claude Sonnet 5.5", "Claude Haiku 5.5", "Claude Haiku 4.5", "Claude Opus 4.6"])
    expect(models[3].efforts).toEqual(["low", "medium", "high"])
    expect(models[4].efforts).toEqual([])
  })

  test("an answer without usable models gives nothing (the previous list or the fallback stays)", () => {
    expect(parseClaudeModels(undefined)).toBeUndefined()
    expect(parseClaudeModels([{ value: "default", resolvedModel: "claude-opus-5-5" }, { value: "x", resolvedModel: "not a model id" }])).toBeUndefined()
  })
})

describe("each profile's model catalog", () => {
  let root: string
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "claude-catalog-"))
  })
  afterEach(() => rmSync(root, { recursive: true, force: true }))

  const profile = () => ({ id: "claude1", configDir: root })
  const listed = parseClaudeModels(reported)!

  test("the fallback until Claude Code answers; then its list, kept in the profile's folder and reported as changed", async () => {
    const changed: string[] = []
    let asked = 0
    const catalog = createModelCatalog({ runner: async () => (asked++, listed), onChanged: (id) => changed.push(id) })
    expect(catalog.models(profile())).toEqual(FALLBACK_MODELS)
    await catalog.refresh(profile())
    expect(catalog.models(profile())).toEqual(listed)
    expect(changed).toEqual(["claude1"])
    expect(asked).toBe(1)
    expect(existsSync(join(root, "opencode-models.json"))).toBe(true)
    // A new plugin instance reads it without asking again.
    let askedAgain = 0
    const next = createModelCatalog({ runner: async () => (askedAgain++, listed), onChanged: () => {} })
    expect(next.models(profile())).toEqual(listed)
    expect(askedAgain).toBe(0)
  })

  test("a stale list is asked for again in the background; an unchanged answer reloads nothing; a failed one keeps the list", async () => {
    let now = 1_000
    let answer: CatalogModel[] | undefined = listed
    const changed: string[] = []
    const catalog = createModelCatalog({ runner: async () => answer, onChanged: (id) => changed.push(id), now: () => now, ttlMs: 100 })
    await catalog.refresh(profile())
    expect(changed).toHaveLength(1)
    now += 500
    catalog.models(profile())
    await catalog.refresh(profile())
    expect(changed).toHaveLength(1)
    answer = undefined
    now += 500
    await catalog.refresh(profile())
    expect(catalog.models(profile())).toEqual(listed)
  })
})

describe("asking Claude Code for its models", () => {
  test("a Claude Code for the profile, telemetry left on for this call only, asked `initialize` and closed", async () => {
    const { EventEmitter } = await import("node:events")
    const { PassThrough } = await import("node:stream")
    const { claudeModelRunner } = await import("../src/model-catalog.js")
    const calls: { args: readonly string[]; env: NodeJS.ProcessEnv }[] = []
    let killed = false
    const spawnFn = ((_cmd: string, args: readonly string[], opts: any) => {
      calls.push({ args, env: opts.env })
      const child: any = new EventEmitter()
      child.stdout = new PassThrough()
      child.stdin = new PassThrough()
      child.kill = () => { killed = true; return true }
      child.stdin.on("data", (chunk: Buffer) => {
        const request = JSON.parse(chunk.toString("utf8"))
        child.stdout.write(`${JSON.stringify({ type: "control_response", response: { subtype: "success", request_id: request.request_id, response: { models: reported } } })}\n`)
      })
      return child
    }) as any
    const runner = claudeModelRunner({
      cwd: process.cwd(),
      env: { PATH: "", DISABLE_TELEMETRY: "1", ANTHROPIC_API_KEY: "sk-strip-me" },
      spawnFn,
      resolveBinaryFn: () => ({ command: "claude", prefixArgs: [], kind: "fallback", resolvedPath: null }) as any,
    })
    const models = await runner({ id: "claude1", configDir: "/profiles/claude1" })
    expect(models?.map((m) => m.id)).toContain("claude-opus-4-6")
    expect(calls).toHaveLength(1)
    expect(calls[0].args).toEqual(["--output-format", "stream-json", "--input-format", "stream-json", "--verbose"])
    expect(calls[0].env.CLAUDE_CONFIG_DIR).toBe("/profiles/claude1")
    expect(calls[0].env.DISABLE_TELEMETRY).toBeUndefined()
    expect(calls[0].env.ANTHROPIC_API_KEY).toBeUndefined()
    expect(killed).toBe(true)
  })
})
