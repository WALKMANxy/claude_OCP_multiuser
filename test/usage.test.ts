import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { EventEmitter } from "node:events"
import { PassThrough } from "node:stream"
import {
  buildClaudeUsageEnv,
  createClaudeUsageFetcher,
  parseClaudeUsageOutput,
} from "../src/usage.js"

const REAL_CLAUDE_USAGE_JSON = JSON.stringify({
  is_error: false,
  local_command: "usage",
  subtype: "success",
  result: [
    "You are currently using your subscription to power your Claude Code usage",
    "",
    "Current session: 74% used · resets Dec 2, 3:39am (Europe/Rome)",
    "Current week (all models): 12% used · resets Dec 8, 3:59pm (Europe/Rome)",
    "Current week (Fable): 0% used · resets Dec 8, 3:59pm (Europe/Rome)",
    "",
    "What's contributing to your usage?",
    "Last 24h · 2337 requests · 29 sessions",
    "Last 7d · 15273 requests · 178 sessions",
  ].join("\n"),
  credential_expires_at: "2026-12-31T13:55:23.099Z",
})

let prevApiKey: string | undefined

beforeEach(() => {
  prevApiKey = process.env.ANTHROPIC_API_KEY
  process.env.ANTHROPIC_API_KEY = "sk-ant-should-be-stripped"
})

afterEach(() => {
  if (prevApiKey === undefined) delete process.env.ANTHROPIC_API_KEY
  else process.env.ANTHROPIC_API_KEY = prevApiKey
})

describe("parseClaudeUsageOutput", () => {
  test("parses buckets, reset labels, 24h/7d activity, and credential expiry", () => {
    const summary = parseClaudeUsageOutput(REAL_CLAUDE_USAGE_JSON, "claude1", 1700000000000)

    expect(summary.error).toBeNull()
    expect(summary.profileId).toBe("claude1")
    expect(summary.fetchedAt).toBe(1700000000000)
    expect(summary.credentialExpiresAt).toBe("2026-12-31T13:55:23.099Z")

    expect(summary.buckets).toEqual([
      {
        id: "current-session",
        label: "Current session",
        usedPercent: 74,
        remainingPercent: 26,
        resetLabel: "Dec 2, 3:39am (Europe/Rome)",
      },
      {
        id: "current-week-all-models",
        label: "Current week (all models)",
        usedPercent: 12,
        remainingPercent: 88,
        resetLabel: "Dec 8, 3:59pm (Europe/Rome)",
      },
      {
        id: "current-week-fable",
        label: "Current week (Fable)",
        usedPercent: 0,
        remainingPercent: 100,
        resetLabel: "Dec 8, 3:59pm (Europe/Rome)",
      },
    ])

    expect(summary.activity).toEqual([
      { window: "24h", requests: 2337, sessions: 29 },
      { window: "7d", requests: 15273, sessions: 178 },
    ])
  })

  test("handles CRLF line endings and clamps percentages", () => {
    const crlfJson = JSON.stringify({
      is_error: false,
      result: "Current session: 105% used · resets Dec 2, 4:00am (UTC)\r\nLast 24h · 5 requests · 1 sessions",
      credential_expires_at: null,
    })

    const summary = parseClaudeUsageOutput(crlfJson, "claude2", 42)
    expect(summary.error).toBeNull()
    expect(summary.buckets).toHaveLength(1)
    expect(summary.buckets[0]?.usedPercent).toBe(100)
    expect(summary.buckets[0]?.remainingPercent).toBe(0)
    expect(summary.buckets[0]?.resetLabel).toBe("Dec 2, 4:00am (UTC)")
    expect(summary.activity).toEqual([{ window: "24h", requests: 5, sessions: 1 }])
    expect(summary.credentialExpiresAt).toBeNull()
  })

  test("returns error summary for empty, invalid JSON, or is_error payloads", () => {
    expect(parseClaudeUsageOutput("", "claude1").error).toBe("Empty output from claude /usage")
    expect(parseClaudeUsageOutput("not json", "claude1").error).toBe("Invalid JSON from claude /usage")
    expect(
      parseClaudeUsageOutput(
        JSON.stringify({
          is_error: true,
          result: "Please run /login first",
          credential_expires_at: "2026-12-31T00:00:00Z",
        }),
        "claude1",
      ),
    ).toEqual({
      profileId: "claude1",
      fetchedAt: expect.any(Number),
      buckets: [],
      activity: [],
      credentialExpiresAt: "2026-12-31T00:00:00Z",
      error: "Please run /login first",
    })
  })

  test("a signed-out profile says so, not Claude's /login hint", () => {
    const out = (extra: object) =>
      JSON.stringify({ is_error: true, result: "Not logged in · Please run /login", ...extra })
    const message = "Not signed in. Sign in to this profile to see its quota."
    expect(parseClaudeUsageOutput(out({ api_error: "no_credential" }), "claude1").error).toBe(message)
    expect(parseClaudeUsageOutput(out({}), "claude1").error).toBe(message)
  })
})

describe("buildClaudeUsageEnv", () => {
  test("sets CLAUDE_CONFIG_DIR, disables telemetry/errors, and deletes ANTHROPIC_API_KEY", () => {
    const env = buildClaudeUsageEnv("/tmp/claude2", {
      PATH: "/usr/bin",
      ANTHROPIC_API_KEY: "sk-ant-leak",
    })

    expect(env.CLAUDE_CONFIG_DIR).toBe("/tmp/claude2")
    expect(env.DISABLE_TELEMETRY).toBe("1")
    expect(env.DISABLE_ERROR_REPORTING).toBe("1")
    expect("ANTHROPIC_API_KEY" in env).toBe(false)
    expect(env.PATH).toBe("/usr/bin")
  })
})

describe("createClaudeUsageFetcher", () => {
  test("spawns unmodified claude with windowsHide: true and isolated env", async () => {
    const spawnCalls: Array<{ cmd: string; args: readonly string[]; opts: any }> = []

    const getUsage = createClaudeUsageFetcher({
      cwd: "/tmp/workspace",
      profiles: [{ id: "claude1", configDir: "/tmp/home/.claude1" }],
      spawnFn: ((cmd: string, args: readonly string[], opts: any) => {
        spawnCalls.push({ cmd, args, opts })
        const proc = new EventEmitter() as any
        proc.stdout = new PassThrough()
        proc.stderr = new PassThrough()
        proc.pid = 1234
        queueMicrotask(() => {
          proc.stdout.end(REAL_CLAUDE_USAGE_JSON)
          proc.stderr.end()
          proc.emit("close", 0)
        })
        return proc
      }) as any,
    })

    const summary = await getUsage("claude1")
    expect(summary.error).toBeNull()
    expect(summary.buckets).toHaveLength(3)
    expect(spawnCalls).toHaveLength(1)
    expect(spawnCalls[0]?.cmd).toBe("claude")
    expect(spawnCalls[0]?.args).toEqual(["-p", "/usage", "--output-format", "json"])
    expect(spawnCalls[0]?.opts.cwd).toBe("/tmp/workspace")
    expect(spawnCalls[0]?.opts.stdio).toEqual(["ignore", "pipe", "pipe"])
    expect(spawnCalls[0]?.opts.windowsHide).toBe(true)
    expect(spawnCalls[0]?.opts.env.CLAUDE_CONFIG_DIR).toBe("/tmp/home/.claude1")
    expect(spawnCalls[0]?.opts.env.DISABLE_TELEMETRY).toBe("1")
    expect(spawnCalls[0]?.opts.env.DISABLE_ERROR_REPORTING).toBe("1")
    expect("ANTHROPIC_API_KEY" in spawnCalls[0]!.opts.env).toBe(false)
  })

  test("caches 60s per profileId, deduplicates in-flight calls, and bypasses cache with force", async () => {
    const calls: string[] = []
    let clock = 10_000

    const getUsage = createClaudeUsageFetcher({
      ttlMs: 60_000,
      now: () => clock,
      profiles: [
        { id: "claude1", configDir: "/tmp/.claude1" },
        { id: "claude2", configDir: "/tmp/.claude2" },
      ],
      runner: async ({ profileId, env }) => {
        calls.push(profileId)
        expect(env.CLAUDE_CONFIG_DIR).toBe(`/tmp/.${profileId}`)
        expect("ANTHROPIC_API_KEY" in env).toBe(false)
        await new Promise((r) => setTimeout(r, 10))
        return { stdout: REAL_CLAUDE_USAGE_JSON, stderr: "", code: 0 }
      },
    })

    // Concurrent calls for same profile deduplicate, while different profiles run independently
    const [p1a, p1b, p2a] = await Promise.all([
      getUsage("claude1", false),
      getUsage("claude1", false),
      getUsage("claude2", false),
    ])
    expect(p1a.error).toBeNull()
    expect(p1b.fetchedAt).toBe(p1a.fetchedAt)
    expect(p2a.profileId).toBe("claude2")
    expect(calls).toEqual(["claude1", "claude2"])

    // Within 60s TTL -> cached
    clock += 30_000
    const p1Cached = await getUsage("claude1", false)
    expect(p1Cached.fetchedAt).toBe(p1a.fetchedAt)
    expect(calls).toEqual(["claude1", "claude2"])

    // force=true bypasses cache for claude1 only
    const p1Forced = await getUsage("claude1", true)
    expect(p1Forced.fetchedAt).toBe(40_000)
    expect(calls).toEqual(["claude1", "claude2", "claude1"])

    // claude2 still cached within 60s
    const p2Cached = await getUsage("claude2", false)
    expect(p2Cached.fetchedAt).toBe(p2a.fetchedAt)
    expect(calls).toEqual(["claude1", "claude2", "claude1"])

    // Past 60s TTL -> refetches
    clock += 61_000
    const p1Expired = await getUsage("claude1", false)
    expect(p1Expired.fetchedAt).toBe(101_000)
    expect(calls).toEqual(["claude1", "claude2", "claude1", "claude1"])
  })

  test("never caches non-zero exit codes, invalid JSON, or runner errors", async () => {
    let attempt = 0
    const getUsage = createClaudeUsageFetcher({
      profiles: [{ id: "claude1", configDir: "/tmp/.claude1" }],
      runner: async () => {
        attempt += 1
        if (attempt === 1) return { stdout: "", stderr: "claude auth expired", code: 1 }
        if (attempt === 2) return { stdout: "{bad-json", stderr: "", code: 0 }
        return { stdout: REAL_CLAUDE_USAGE_JSON, stderr: "", code: 0 }
      },
    })

    const err1 = await getUsage("claude1")
    expect(err1.error).toBe("claude auth expired")
    expect(err1.buckets).toHaveLength(0)

    // A passive read right after a failure doesn't spawn again; an explicit refresh does.
    expect((await getUsage("claude1")).error).toBe("claude auth expired")
    expect(attempt).toBe(1)

    const err2 = await getUsage("claude1", true)
    expect(err2.error).toBe("Invalid JSON from claude /usage")

    const ok = await getUsage("claude1", true)
    expect(ok.error).toBeNull()
    expect(ok.buckets).toHaveLength(3)
    expect(attempt).toBe(3)
  })

  test("a fetch started before invalidate (sign-in) or a folder change is not reused", async () => {
    let release!: () => void
    let calls = 0
    let dir = "/tmp/.claude1"
    const getUsage = createClaudeUsageFetcher({
      resolveProfile: () => ({ id: "claude1", configDir: dir }),
      runner: async () => {
        calls += 1
        if (calls === 1) await new Promise<void>((r) => (release = r))
        return { stdout: REAL_CLAUDE_USAGE_JSON, stderr: "", code: 0 }
      },
    })
    const old = getUsage("claude1")
    await new Promise((r) => setTimeout(r, 5))
    getUsage.invalidate("claude1")
    release()
    await old
    await getUsage("claude1")
    expect(calls).toBe(2)
    dir = "/tmp/.claude1-moved"
    await getUsage("claude1")
    expect(calls).toBe(3)
  })

  test("a folder change while a fetch runs: the old fetch is neither joined nor cached", async () => {
    const releases: Array<() => void> = []
    const seen: string[] = []
    let dir = "/tmp/A"
    const getUsage = createClaudeUsageFetcher({
      resolveProfile: () => ({ id: "claude1", configDir: dir }),
      runner: async ({ configDir }) => {
        seen.push(configDir)
        await new Promise<void>((r) => releases.push(r))
        return { stdout: REAL_CLAUDE_USAGE_JSON, stderr: "", code: 0 }
      },
    })
    const a = getUsage("claude1")
    await new Promise((r) => setTimeout(r, 5))
    dir = "/tmp/B"
    const b = getUsage("claude1")
    await new Promise((r) => setTimeout(r, 5))
    expect(seen).toEqual(["/tmp/A", "/tmp/B"])
    releases[0]()
    await a
    expect(getUsage.peek("claude1")).toBeUndefined()
    releases[1]()
    await b
    expect(getUsage.peek("claude1")).toBeDefined()
  })

  test("passive reads use a result for 10 minutes by default, and back off 60s after a failure", async () => {
    let clock = 0
    let fail = true
    let calls = 0
    const getUsage = createClaudeUsageFetcher({
      now: () => clock,
      profiles: [{ id: "claude1", configDir: "/tmp/.claude1" }],
      runner: async () => {
        calls += 1
        return fail ? { stdout: "", stderr: "offline", code: 1 } : { stdout: REAL_CLAUDE_USAGE_JSON, stderr: "", code: 0 }
      },
    })
    await getUsage("claude1")
    clock += 30_000
    await getUsage("claude1")
    expect(calls).toBe(1)
    clock += 31_000
    fail = false
    expect((await getUsage("claude1")).error).toBeNull()
    expect(calls).toBe(2)
    clock += 9 * 60_000
    await getUsage("claude1")
    expect(calls).toBe(2)
    clock += 2 * 60_000
    await getUsage("claude1")
    expect(calls).toBe(3)
  })

  test("returns error when process exceeds timeout and unknown profile fails cleanly", async () => {
    const getUsage = createClaudeUsageFetcher({
      timeoutMs: 30,
      profiles: [{ id: "claude1", configDir: "/tmp/.claude1" }],
      spawnFn: (() => {
        const proc = new EventEmitter() as any
        proc.stdout = new PassThrough()
        proc.stderr = new PassThrough()
        proc.pid = undefined
        proc.kill = () => true
        return proc
      }) as any,
    })

    const timeoutRes = await getUsage("claude1")
    expect(timeoutRes.error).toContain("timed out")

    const unknownRes = await getUsage("claude99")
    expect(unknownRes.error).toBe("Unknown Claude profile: claude99")
  })
})
