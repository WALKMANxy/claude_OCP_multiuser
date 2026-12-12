import { capturePrompt } from "./fake-stdin.js"
import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { EventEmitter } from "node:events"
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { PassThrough } from "node:stream"
import { ClaudeBridgeManager } from "../src/claude-bridge.js"
import { openStreamDebugLog, redactForDebug, redactSecrets } from "../src/debug-stream.js"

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

const line = (proc: any, obj: unknown) => proc.stdout.write(`${JSON.stringify(obj)}\n`)
const finish = (proc: any) => {
  line(proc, { type: "result", subtype: "success", is_error: false, result: "ok" })
  proc.stdout.end()
  proc.stderr.end()
  proc.exitCode = 0
  proc.emit("close", 0)
}
const userPrompt = (text: string) => [{ role: "user", content: [{ type: "text", text }] }]

let root: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "claude-b1-"))
  mkdirSync(join(root, ".claude1"))
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

function makeBridge(onSpawn: (proc: any, args: string[], opts: any) => void, env?: NodeJS.ProcessEnv) {
  const spawns: { args: string[]; opts: any }[] = []
  const bridge = new ClaudeBridgeManager({
    homeDir: root,
    cwd: root,
    env,
    platform: "linux",
    execFileFn: (() => {}) as any,
    spawnFn: ((_cmd: string, args: string[], opts: any) => {
      const proc = capturePrompt(makeFakeProc(), args)
      spawns.push({ args, opts })
      queueMicrotask(() => onSpawn(proc, args, opts))
      return proc
    }) as any,
  })
  return { bridge, spawns }
}

describe("plugin reload during a turn", () => {
  test("says why the turn stopped, as a local status reply", async () => {
    const { bridge } = makeBridge((proc) => {
      line(proc, { type: "system", subtype: "init", session_id: "cs-1" })
    })
    const { stream } = await bridge.createLanguageModel("claude1", "claude-opus-5-5").doStream({
      headers: { "x-opencode-session-id": "s-reload" },
      prompt: userPrompt("work"),
    } as any)
    const reading = readAll(stream)
    await new Promise((r) => setTimeout(r, 10))
    bridge.disposeAll()
    const parts = await reading
    const notice = parts.filter((p) => p.type === "text-delta").map((p) => p.delta).join("")
    expect(notice).toContain("plugin was reloaded")
    expect(parts.find((p) => p.type === "text-start").providerMetadata).toEqual({ claude1: { localStatus: true } })
    expect(parts.at(-1)).toMatchObject({ type: "finish", finishReason: { raw: "plugin_unloaded" } })
  })
})

describe("prompt cache TTL for throwaway runs", () => {
  test("title/generate runs use the 5-minute TTL; primary turns and a user-set TTL are untouched", async () => {
    const { bridge, spawns } = makeBridge((proc) => finish(proc), { PATH: "x" })
    const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
    await readAll((await lm.doStream({ headers: { "x-opencode-session-id": "s-ttl" }, prompt: userPrompt("hi") } as any)).stream)
    await readAll(
      (await lm.doStream({ headers: { "x-opencode-session-id": "s-ttl", "x-opencode-request-kind": "generate" }, prompt: userPrompt("hi") } as any)).stream,
    )
    expect(spawns[0].opts.env.CLAUDE_CODE_PROMPT_CACHE_TTL).toBeUndefined()
    expect(spawns[1].opts.env.CLAUDE_CODE_PROMPT_CACHE_TTL).toBe("5m")
    // CLAUDE.md files stay out of one-off runs only.
    expect(spawns[0].opts.env.CLAUDE_CODE_DISABLE_CLAUDE_MDS).toBeUndefined()
    expect(spawns[1].opts.env.CLAUDE_CODE_DISABLE_CLAUDE_MDS).toBe("1")

    const user = makeBridge((proc) => finish(proc), { PATH: "x", CLAUDE_CODE_PROMPT_CACHE_TTL: "1h" })
    await readAll(
      (
        await user.bridge
          .createLanguageModel("claude1", "claude-opus-5-5")
          .doStream({ headers: { "x-opencode-session-id": "s-ttl2", "x-opencode-request-kind": "generate" }, prompt: userPrompt("hi") } as any)
      ).stream,
    )
    expect(user.spawns[0].opts.env.CLAUDE_CODE_PROMPT_CACHE_TTL).toBe("1h")
  })
})

describe("stream debug log", () => {
  test("is off unless enabled, and writes redacted JSONL when on", () => {
    expect(openStreamDebugLog("s1", {}, root)).toBeNull()
    const log = openStreamDebugLog("s/1", { CLAUDE_MULTIUSER_DEBUG_STREAM: "1" }, root)!
    log.spawn(["-p", "x".repeat(3000), "--model", "opus"])
    log.line(JSON.stringify({ type: "assistant", message: { content: [{ type: "thinking", thinking: "t", signature: "SECRET" }] } }))
    log.exit(0)
    expect(existsSync(log.path)).toBe(true)
    const text = readFileSync(log.path, "utf8")
    const entries = text.trim().split("\n").map((l) => JSON.parse(l))
    expect(entries.map((e) => e.kind)).toEqual(["spawn", "line", "exit"])
    expect(text).not.toContain("SECRET")
    expect(entries[0].args[1].length).toBeLessThan(2100)
    expect(log.path.endsWith("s_1.jsonl")).toBe(true)
  })

  test("redaction drops signatures and env, caps strings", () => {
    expect(redactForDebug({ signature: "x", env: { A: "1" }, keep: "y" })).toEqual({ keep: "y" })
  })

  test("redaction masks tokens, keys and emails but keeps ids", () => {
    const out = JSON.stringify(
      redactForDebug({
        a: "Authorization: Bearer abc.def.ghi",
        b: "key sk-ant-oat01-AAAAAAAAAAAAAAAAAAAA and ghp_BBBBBBBBBBBBBBBBBBBBBBBB",
        c: 'token="zzzz1234zzzz" user me@example.com',
        id: "a555b327-525c-4ce4-ab36-ac550c66466f",
      }),
    )
    for (const s of ["abc.def", "sk-ant", "ghp_", "zzzzzzzz", "me@example.com"]) expect(out).not.toContain(s)
    expect(out).toContain("a555b327-525c-4ce4-ab36-ac550c66466f")
  })

  test("redaction covers secret names inside longer keys, Basic auth and the Windows home in any form", () => {
    const r = (s: string) => redactSecrets(s, "C:\\Users\\alice", "win32")
    expect(r("access_token=abcdefghijklmnop&refresh_token=qrstu12345")).toBe("access_token=<redacted>&refresh_token=<redacted>")
    expect(r("ANTHROPIC_API_KEY=whatever123456")).toBe("ANTHROPIC_API_KEY=<redacted>")
    expect(r("Authorization: Basic dXNlcjpwYXNzd29yZA==")).not.toContain("dXNlcjpw")
    expect(r("c:/users/ALICE/x and C:\\Users\\alice2")).toBe("~/x and C:\\Users\\alice2")
    // Ordinary error words stay readable.
    expect(r("token: expired; authorization: required")).toBe("token: expired; authorization: required")
  })

  test.skipIf(process.platform === "win32")("refuses a pre-created folder another user could read", () => {
    mkdirSync(join(root, "claude-multiuser-debug"), { mode: 0o755 })
    chmodSync(join(root, "claude-multiuser-debug"), 0o755)
    const log = openStreamDebugLog("s2", { CLAUDE_MULTIUSER_DEBUG_STREAM: "1" }, root)!
    log.exit(0)
    expect(existsSync(log.path)).toBe(false)
  })
})
