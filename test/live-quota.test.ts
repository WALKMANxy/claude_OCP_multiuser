import { capturePrompt } from "./fake-stdin.js"
import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { EventEmitter } from "node:events"
import { mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { PassThrough } from "node:stream"
import { ClaudeBridgeManager } from "../src/claude-bridge.js"
import { applyRateLimitSnapshot, formatResetTime, liveQuotaFromSnapshot, parseRateLimitInfo, utilizationPercent } from "../src/usage.js"

/** Shape recorded from Claude Code 2.1.332 (`rate_limit_event`). */
const recordedInfo = (fiveHour: number, sevenDay: number, status = "allowed") => ({
  status,
  resetsAt: 1796416800,
  rateLimitType: "five_hour",
  overageStatus: "rejected",
  unifiedWindows: {
    five_hour: { utilization: fiveHour, resetsAt: 1796416800, status },
    seven_day: { utilization: sevenDay, resetsAt: 1796547600, status: "allowed" },
  },
})

const summary = (fetchedAt: number) => ({
  profileId: "claude1",
  fetchedAt,
  buckets: [
    { id: "current-session", label: "Current session", usedPercent: 10, remainingPercent: 90, resetLabel: "old" },
    { id: "current-week-all-models", label: "Current week (all models)", usedPercent: 20, remainingPercent: 80, resetLabel: "old" },
    { id: "current-week-fable", label: "Current week (Fable)", usedPercent: 5, remainingPercent: 95, resetLabel: "old" },
  ],
  activity: [],
  credentialExpiresAt: null,
  error: null,
})

describe("rate-limit snapshots", () => {
  test("parse the unified windows", () => {
    const snap = parseRateLimitInfo(recordedInfo(0.12, 0.41), 1000)!
    expect(snap.windows.five_hour).toEqual({ utilization: 0.12, resetsAt: 1796416800, status: "allowed" })
    expect(snap.windows.seven_day.utilization).toBe(0.41)
    expect(parseRateLimitInfo(undefined)).toBeNull()
  })

  test("a newer snapshot updates the session and weekly bars only", () => {
    const merged = applyRateLimitSnapshot(summary(500) as any, parseRateLimitInfo(recordedInfo(0.12, 0.41), 1000)!)
    expect(merged.buckets.map((b) => b.usedPercent)).toEqual([12, 41, 5])
    expect(merged.buckets[0].remainingPercent).toBe(88)
    expect(merged.buckets[0].resetLabel).not.toBe("old")
    expect(merged.buckets[2].resetLabel).toBe("old")
    // An older snapshot never overwrites fresher /usage data.
    const older = applyRateLimitSnapshot(summary(2000) as any, parseRateLimitInfo(recordedInfo(0.9, 0.9), 1000)!)
    expect(older.buckets.map((b) => b.usedPercent)).toEqual([10, 20, 5])
  })
})

function makeFakeProc() {
  const proc = new EventEmitter() as any
  proc.pid = 4242
  proc.exitCode = null
  proc.signalCode = null
  proc.stdout = new PassThrough()
  proc.stderr = new PassThrough()
  proc.kill = () => {
    proc.signalCode = "SIGTERM"
    return true
  }
  return proc
}

async function readAll(stream: ReadableStream<any>) {
  const reader = stream.getReader()
  const parts: any[] = []
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    parts.push(value)
  }
  return parts
}

let root: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "claude-quota-"))
  mkdirSync(join(root, ".claude1"))
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

function makeBridge(lines: unknown[], onRateLimit?: (id: string) => void) {
  return new ClaudeBridgeManager({
    homeDir: root,
    cwd: root,
    platform: "linux",
    onRateLimit,
    execFileFn: (() => {}) as any,
    spawnFn: (() => {
      const proc = capturePrompt(makeFakeProc())
      queueMicrotask(() => {
        for (const l of lines) proc.stdout.write(`${JSON.stringify(l)}\n`)
        proc.stdout.end()
        proc.stderr.end()
        proc.exitCode = 0
        proc.emit("close", 0)
      })
      return proc
    }) as any,
  })
}

describe("live quota through the bridge", () => {
  test("records the snapshot and notifies", async () => {
    const notified: string[] = []
    const bridge = makeBridge(
      [
        { type: "rate_limit_event", rate_limit_info: recordedInfo(0.3, 0.5) },
        { type: "result", subtype: "success", is_error: false, result: "ok" },
      ],
      (id) => notified.push(id),
    )
    await readAll(
      (
        await bridge.createLanguageModel("claude1", "claude-opus-5-5").doStream({
          headers: { "x-opencode-session-id": "s-q" },
          prompt: [{ role: "user", content: [{ type: "text", text: "hi" }] }],
        } as any)
      ).stream,
    )
    expect(notified).toEqual(["claude1"])
    expect(bridge.getRateLimitSnapshot("claude1")?.windows.five_hour.utilization).toBe(0.3)
  })

  test("a rejected limit ends the turn with a clear message instead of an error", async () => {
    const bridge = makeBridge([
      { type: "rate_limit_event", rate_limit_info: recordedInfo(1, 0.5, "rejected") },
      { type: "result", subtype: "error", is_error: true, result: "Claude AI usage limit reached|1796416800" },
    ])
    const parts = await readAll(
      (
        await bridge.createLanguageModel("claude1", "claude-opus-5-5").doStream({
          headers: { "x-opencode-session-id": "s-limit" },
          prompt: [{ role: "user", content: [{ type: "text", text: "hi" }] }],
        } as any)
      ).stream,
    )
    expect(parts.some((p) => p.type === "error")).toBe(false)
    const text = parts.filter((p) => p.type === "text-delta").map((p) => p.delta).join("")
    expect(text).toContain("Claude 1: 5-hour limit reached")
    expect(text).toContain("Switch to another Claude profile")
    expect(parts.at(-1)).toMatchObject({ type: "finish", finishReason: { raw: "rate_limited" } })
    expect(bridge.getState("s-limit", "claude1").lastError).toContain("5-hour limit reached")
  })
})

describe("rate-limit notice scope", () => {
  const run = async (bridge: ClaudeBridgeManager, sid: string) =>
    readAll(
      (
        await bridge.createLanguageModel("claude1", "claude-opus-5-5").doStream({
          headers: { "x-opencode-session-id": sid },
          prompt: [{ role: "user", content: [{ type: "text", text: "hi" }] }],
        } as any)
      ).stream,
    )

  test("a rejected profile blocks new chats until recovery without dispatching", async () => {
    const bridge = makeBridge([{ type: "result", subtype: "success", result: "ok" }])
    const reject = () => bridge.recordRateLimit("claude1", {
      status: "rejected", rateLimitType: "seven_day", resetsAt: Date.now() / 1000 + 300,
    })
    reject()
    expect((await run(bridge, "blocked")).at(-1).finishReason.raw).toBe("rate_limited")
    bridge.recordRateLimit("claude1", { status: "allowed" })
    expect((await run(bridge, "allowed")).at(-1).finishReason.raw).toBe("success")
    reject()
    bridge.clearRateLimit("claude1")
    expect((await run(bridge, "signed-in")).at(-1).finishReason.raw).toBe("success")
    bridge.recordRateLimit("claude1", { status: "rejected", resetsAt: Date.now() / 1000 - 1 })
    expect((await run(bridge, "expired")).at(-1).finishReason.raw).toBe("success")
  })

  test("text-only terminal limits stop retries and mark blocked child work as failed", async () => {
    const bridge = makeBridge([{ type: "result", is_error: true, result: "You've hit your 5-hour limit · resets 10:10pm (Europe/Rome)" }])
    const parts = await run(bridge, "first")
    expect(parts.some((p) => p.type === "error")).toBe(false)
    expect(parts.at(-1).finishReason).toEqual({ unified: "stop", raw: "rate_limited" })
    bridge.isSubagentSession = () => true
    expect((await run(bridge, "child")).at(-1).finishReason).toEqual({ unified: "error", raw: "rate_limited" })
  })

  test("a rejection from an earlier turn does not relabel a later, unrelated error", async () => {
    let turn = 0
    const bridge = new ClaudeBridgeManager({
      homeDir: root,
      cwd: root,
      platform: "linux",
      execFileFn: (() => {}) as any,
      spawnFn: (() => {
        const proc = capturePrompt(makeFakeProc())
        const lines =
          turn++ === 0
            ? [{ type: "rate_limit_event", rate_limit_info: { status: "rejected", resetsAt: Date.now() / 1000 - 1 } }, { type: "result", is_error: true, result: "limit" }]
            : [{ type: "result", is_error: true, result: "API Error: 500 overloaded" }]
        queueMicrotask(() => {
          for (const l of lines) proc.stdout.write(`${JSON.stringify(l)}\n`)
          proc.stdout.end()
          proc.stderr.end()
          proc.exitCode = 1
          proc.emit("close", 1)
        })
        return proc
      }) as any,
    })
    await run(bridge, "s-a")
    await new Promise((r) => setTimeout(r, 5))
    const parts = await run(bridge, "s-b")
    expect(parts.some((p) => p.type === "error")).toBe(true)
    expect(parts.some((p) => p.finishReason?.raw === "rate_limited")).toBe(false)
  })

  test("overall allowed with one rejected window is not a usage-limit stop", async () => {
    const info = recordedInfo(0.5, 0.5, "allowed")
    ;(info.unifiedWindows.five_hour as any).status = "rejected"
    const bridge = makeBridge([
      { type: "rate_limit_event", rate_limit_info: info },
      { type: "result", is_error: true, result: "something else" },
    ])
    const parts = await run(bridge, "s-c")
    expect(parts.some((p) => p.type === "error")).toBe(true)
  })

  test("every snapshot notifies (the card may have been refreshed in between)", async () => {
    const notified: string[] = []
    const bridge = makeBridge(
      [
        { type: "rate_limit_event", rate_limit_info: recordedInfo(0.3, 0.5) },
        { type: "rate_limit_event", rate_limit_info: recordedInfo(0.3, 0.5) },
        { type: "result", subtype: "success", is_error: false, result: "ok" },
      ],
      (id) => notified.push(id),
    )
    await run(bridge, "s-d")
    expect(notified).toEqual(["claude1", "claude1"])
  })
})

describe("quota display", () => {
  test("percent used rounds up like /usage, without float noise", () => {
    expect(utilizationPercent(0.081)).toBe(9)
    expect(utilizationPercent(0.08)).toBe(8)
    expect(utilizationPercent(0.12)).toBe(12)
    expect(utilizationPercent(0)).toBe(0)
    expect(utilizationPercent(1.2)).toBe(100)
  })

  test("reset times use /usage's style", () => {
    // 2026-12-10T07:00:00Z is 8am in Rome; 2026-12-05T15:30:00Z is 4:30pm.
    expect(formatResetTime(Date.UTC(2026, 11, 10, 7, 0) / 1000, "Europe/Rome")).toBe("Dec 10, 8am (Europe/Rome)")
    expect(formatResetTime(Date.UTC(2026, 11, 5, 15, 30) / 1000, "Europe/Rome")).toBe("Dec 5, 4:30pm (Europe/Rome)")
  })

  test("the live view lists each window with its percent and reset", () => {
    const live = liveQuotaFromSnapshot(parseRateLimitInfo(recordedInfo(0.081, 0.5), 1234)!)
    expect(live.at).toBe(1234)
    expect(live.windows.map((w) => [w.name, w.usedPercent])).toEqual([
      ["five_hour", 9],
      ["seven_day", 50],
    ])
    expect(live.windows[0].resetLabel).toContain("(")
  })
})