import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { EventEmitter } from "node:events"
import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { PassThrough } from "node:stream"
import {
  AuthLoginManager,
  buildClaudeAuthEnv,
  createAuthStatusCache,
  getProfileAuthStatus,
  stripAnsi,
  type LoginProgressEvent,
} from "../src/auth.js"

function makeFakeLoginProc(pid = 7777) {
  const proc = new EventEmitter() as any
  proc.pid = pid
  proc.exitCode = null
  proc.signalCode = null
  proc.killed = false
  proc.stdinChunks = [] as string[]
  proc.stdin = new PassThrough()
  proc.stdin.on("data", (chunk: Buffer | string) => {
    proc.stdinChunks.push(typeof chunk === "string" ? chunk : chunk.toString("utf8"))
  })
  proc.stdout = new PassThrough()
  proc.stderr = new PassThrough()
  proc.kill = (sig = "SIGTERM") => {
    proc.killed = true
    proc.signalCode = sig
    return true
  }
  return proc
}

let tempRoot: string

beforeEach(() => {
  tempRoot = mkdtempSync(join(tmpdir(), "claude-multiuser-auth-"))
})

afterEach(() => {
  rmSync(tempRoot, { recursive: true, force: true })
})

describe("buildClaudeAuthEnv", () => {
  test("case-insensitively scrubs API keys/tokens and isolates CLAUDE_CONFIG_DIR", () => {
    const env = buildClaudeAuthEnv("/home/alice/.claude-work", {
      PATH: "/usr/bin",
      anthropic_api_key: "sk-ant-lower",
      Anthropic_Auth_Token: "tok-mixed",
      CLAUDE_CODE_OAUTH_TOKEN: "oauth-leak",
      claude_config_dir: "/wrong/dir",
      disable_telemetry: "0",
      DISABLE_ERROR_REPORTING: "0",
    })

    expect(env.CLAUDE_CONFIG_DIR).toBe("/home/alice/.claude-work")
    expect(env.DISABLE_TELEMETRY).toBe("1")
    expect(env.DISABLE_ERROR_REPORTING).toBe("1")
    expect(env.PATH).toBe("/usr/bin")

    const lowerKeys = Object.keys(env).map((k) => k.toLowerCase())
    expect(lowerKeys).not.toContain("anthropic_api_key")
    expect(lowerKeys).not.toContain("anthropic_auth_token")
    expect(lowerKeys).not.toContain("claude_code_oauth_token")
    expect(lowerKeys.filter((k) => k === "claude_config_dir")).toHaveLength(1)
  })
})

describe("getProfileAuthStatus & createAuthStatusCache", () => {
  test("fast-paths missing configDir as unauthenticated without spawning", async () => {
    let spawnCount = 0
    const missingDir = join(tempRoot, ".claude-missing")

    const res = await getProfileAuthStatus(
      { id: "claude-missing", configDir: missingDir },
      {
        now: () => 1000,
        spawnFn: (() => {
          spawnCount += 1
          return makeFakeLoginProc()
        }) as any,
      },
    )

    expect(spawnCount).toBe(0)
    expect(res).toEqual({
      status: "unauthenticated",
      accountEmail: null,
      subscriptionType: null,
      credentialExpiresAt: null,
      checkedAt: 1000,
      message: "Not signed in",
    })
  })

  test("spawns claude auth status --json with windowsHide: true and parses authenticated/unauthenticated/expired states", async () => {
    const profileDir = join(tempRoot, ".claude1")
    mkdirSync(profileDir, { recursive: true })

    const spawnRecords: Array<{ args: readonly string[]; opts: any }> = []
    let mode: "auth" | "unauth-exit1" | "expired" = "auth"

    const mockSpawn = ((_cmd: string, args: readonly string[], opts: any) => {
      spawnRecords.push({ args, opts })
      const proc = makeFakeLoginProc(1234)
      queueMicrotask(() => {
        if (mode === "auth") {
          proc.stdout.end(
            JSON.stringify({
              loggedIn: true,
              authMethod: "claude.ai",
              email: "alice@example.com",
              subscriptionType: "max",
              loginExpiresAt: "2099-01-01T00:00:00.000Z",
            }),
          )
          proc.stderr.end()
          proc.emit("close", 0)
        } else if (mode === "unauth-exit1") {
          proc.stdout.end(
            JSON.stringify({
              loggedIn: false,
              authMethod: "none",
              loginExpiresAt: null,
            }),
          )
          proc.stderr.end()
          proc.emit("close", 1)
        } else {
          proc.stdout.end(
            JSON.stringify({
              loggedIn: true,
              email: "alice@example.com",
              loginExpiresAt: "2020-01-01T00:00:00.000Z",
            }),
          )
          proc.stderr.end()
          proc.emit("close", 0)
        }
      })
      return proc
    }) as any

    const authOk = await getProfileAuthStatus(
      { id: "claude1", configDir: profileDir },
      {
        env: { PATH: "", ANTHROPIC_API_KEY: "sk-leak" },
        resolvedBinary: { command: "claude", prefixArgs: [], kind: "fallback", resolvedPath: null },
        now: () => 1_700_000_000_000,
        spawnFn: mockSpawn,
      },
    )

    expect(spawnRecords[0]?.args).toEqual(["auth", "status", "--json"])
    expect(spawnRecords[0]?.opts.windowsHide).toBe(true)
    expect(spawnRecords[0]?.opts.env.CLAUDE_CONFIG_DIR).toBe(profileDir)
    expect("ANTHROPIC_API_KEY" in spawnRecords[0]!.opts.env).toBe(false)
    expect(authOk).toEqual({
      status: "authenticated",
      accountEmail: "alice@example.com",
      subscriptionType: "max",
      credentialExpiresAt: "2099-01-01T00:00:00.000Z",
      checkedAt: 1_700_000_000_000,
      message: null,
    })

    mode = "unauth-exit1"
    const unauth = await getProfileAuthStatus(
      { id: "claude1", configDir: profileDir },
      {
        resolvedBinary: { command: "claude", prefixArgs: [], kind: "fallback", resolvedPath: null },
        now: () => 1_700_000_000_000,
        spawnFn: mockSpawn,
      },
    )
    expect(unauth.status).toBe("unauthenticated")
    expect(unauth.accountEmail).toBeNull()

    mode = "expired"
    const expired = await getProfileAuthStatus(
      { id: "claude1", configDir: profileDir },
      {
        resolvedBinary: { command: "claude", prefixArgs: [], kind: "fallback", resolvedPath: null },
        now: () => 1_700_000_000_000,
        spawnFn: mockSpawn,
      },
    )
    expect(expired.status).toBe("expired")
  })

  test("handles timeout cleanly and caches status for TTL unless forced or invalidated", async () => {
    const profileDir = join(tempRoot, ".claude2")
    mkdirSync(profileDir, { recursive: true })

    const timeoutRes = await getProfileAuthStatus(
      { id: "claude2", configDir: profileDir },
      {
        timeoutMs: 25,
        resolvedBinary: { command: "claude", prefixArgs: [], kind: "fallback", resolvedPath: null },
        spawnFn: (() => makeFakeLoginProc(5555)) as any,
        execFileFn: (() => {}) as any,
      },
    )
    expect(timeoutRes.status).toBe("unknown")
    expect(timeoutRes.message).toContain("Timed out")

    let clock = 50_000
    let spawnCount = 0
    const cache = createAuthStatusCache({
      ttlMs: 30_000,
      now: () => clock,
      resolvedBinary: { command: "claude", prefixArgs: [], kind: "fallback", resolvedPath: null },
      spawnFn: (() => {
        spawnCount += 1
        const proc = makeFakeLoginProc()
        queueMicrotask(() => {
          proc.stdout.end(JSON.stringify({ loggedIn: true, email: "bob@example.com" }))
          proc.emit("close", 0)
        })
        return proc
      }) as any,
    })

    const [a, b] = await Promise.all([
      cache.getStatus({ id: "claude2", configDir: profileDir }),
      cache.getStatus({ id: "claude2", configDir: profileDir }),
    ])
    expect(a.status).toBe("authenticated")
    expect(b.checkedAt).toBe(a.checkedAt)
    expect(spawnCount).toBe(1)

    clock += 10_000
    await cache.getStatus({ id: "claude2", configDir: profileDir })
    expect(spawnCount).toBe(1)

    await cache.getStatus({ id: "claude2", configDir: profileDir }, true)
    expect(spawnCount).toBe(2)

    cache.invalidate("claude2")
    await cache.getStatus({ id: "claude2", configDir: profileDir })
    expect(spawnCount).toBe(3)
  })
})

describe("AuthLoginManager", () => {
  test("a sign-in process whose input pipe fails ends the sign-in as failed instead of crashing", async () => {
    let activeProc: any
    const manager = new AuthLoginManager({
      cwd: tempRoot,
      env: { PATH: "" },
      resolvedBinary: { command: "claude", prefixArgs: [], kind: "fallback", resolvedPath: null },
      checkAuthStatus: async () => ({ status: "unauthenticated", checkedAt: 1, message: null }) as any,
      platform: "linux",
      spawnFn: (() => (activeProc = makeFakeLoginProc(2101))) as any,
    })
    const job = manager.startLogin({ profile: { id: "claude-pipe", configDir: join(tempRoot, ".claude-pipe"), name: "Pipe" } })
    activeProc.stdin.emit("error", Object.assign(new Error("write EPIPE"), { code: "EPIPE" }))
    const final = await job.completion
    expect(final.status).toBe("failed")
    expect(final.message).toContain("EPIPE")
    expect(activeProc.killed).toBe(true)
    manager.disposeAll()
  })

  test("streams ANSI-stripped OAuth URL + paste-code prompt, submits code to stdin, and verifies auth", async () => {
    const profileDir = join(tempRoot, ".claude-work")
    const events: LoginProgressEvent[] = []
    const verifiedCalls: string[] = []
    let activeProc: any
    let capturedArgs: readonly string[] = []
    let capturedOpts: any

    const manager = new AuthLoginManager({
      cwd: tempRoot,
      env: { PATH: "", ANTHROPIC_API_KEY: "sk-strip-me" },
      resolvedBinary: { command: "claude", prefixArgs: [], kind: "fallback", resolvedPath: null },
      onProgress: (ev) => events.push(ev),
      onAuthVerified: (profileId) => {
        verifiedCalls.push(profileId)
      },
      checkAuthStatus: async () => ({
        status: "authenticated",
        accountEmail: "work@example.com",
        subscriptionType: "pro",
        credentialExpiresAt: "2099-01-01T00:00:00.000Z",
        checkedAt: 2000,
        message: null,
      }),
      spawnFn: ((_cmd: string, args: readonly string[], opts: any) => {
        capturedArgs = args
        capturedOpts = opts
        activeProc = makeFakeLoginProc(2001)
        return activeProc
      }) as any,
    })

    const job = manager.startLogin({
      profile: { id: "claude-work", configDir: profileDir, name: "Work" },
      email: "work@example.com",
      sso: true,
    })

    expect(existsSync(profileDir)).toBe(true)
    expect(capturedArgs).toEqual([
      "auth",
      "login",
      "--claudeai",
      "--email",
      "work@example.com",
      "--sso",
    ])
    expect(capturedOpts.windowsHide).toBe(true)
    expect(capturedOpts.env.CLAUDE_CONFIG_DIR).toBe(profileDir)
    expect("ANTHROPIC_API_KEY" in capturedOpts.env).toBe(false)

    // Emit ANSI-decorated OAuth URL
    activeProc.stdout.write(
      "\u001b[36mOpening browser to:\u001b[0m https://claude.ai/oauth/authorize?code=true&state=xyz\u001b[0m\r\n",
    )
    await new Promise((r) => setTimeout(r, 10))
    expect(job.getState().status).toBe("awaiting_browser")
    expect(job.getState().authUrl).toBe("https://claude.ai/oauth/authorize?code=true&state=xyz")

    // Emit ANSI-decorated paste-code prompt
    activeProc.stdout.write("\u001b[33mPaste code here if prompted > \u001b[0m")
    await new Promise((r) => setTimeout(r, 10))
    expect(job.getState().status).toBe("awaiting_code")
    expect(job.getState().needsCode).toBe(true)

    manager.submitLoginCode("claude-work", "  auth-code-999  ")
    expect(activeProc.stdinChunks.join("")).toBe("auth-code-999\n")

    activeProc.stdout.end()
    activeProc.stderr.end()
    activeProc.exitCode = 0
    activeProc.emit("close", 0)

    const finalState = await job.completion
    expect(finalState.status).toBe("succeeded")
    expect(finalState.authInfo?.accountEmail).toBe("work@example.com")
    expect(verifiedCalls).toEqual(["claude-work"])
    expect(events.map((e) => e.status)).toContain("awaiting_browser")
    expect(events.map((e) => e.status)).toContain("awaiting_code")
    expect(events.map((e) => e.status)).toContain("verifying")
    expect(events.map((e) => e.status)).toContain("succeeded")
  })

  test("a failed sign-in never shows the pasted code, even if the terminal echoed it", async () => {
    let activeProc: any
    const manager = new AuthLoginManager({
      cwd: tempRoot,
      env: { PATH: "" },
      resolvedBinary: { command: "claude", prefixArgs: [], kind: "fallback", resolvedPath: null },
      checkAuthStatus: async () => ({ status: "unauthenticated", checkedAt: 1, message: null }) as any,
      spawnFn: (() => (activeProc = makeFakeLoginProc(2002))) as any,
    })
    const job = manager.startLogin({ profile: { id: "claude-echo", configDir: join(tempRoot, ".claude-echo"), name: "E" } })
    activeProc.stdout.write("https://claude.ai/oauth/authorize?code=true&state=s\nPaste code here if prompted > ")
    await new Promise((r) => setTimeout(r, 10))
    manager.submitLoginCode("claude-echo", "secret-code-12345")
    activeProc.stdout.write("secret-code-12345\nOAuth error: invalid code\n")
    activeProc.stdout.end()
    activeProc.stderr.end()
    activeProc.exitCode = 1
    activeProc.emit("close", 1)
    const final = await job.completion
    expect(final.status).toBe("failed")
    expect(final.message).toContain("invalid code")
    expect(final.message).not.toContain("secret-code-12345")
  })

  test("transitions cleanly to tty_required with copyable CLI command on Ink raw-mode errors", async () => {
    const profileDir = join(tempRoot, ".claude2")
    const manager = new AuthLoginManager({
      platform: "linux",
      resolvedBinary: { command: "/usr/local/bin/claude", prefixArgs: [], kind: "posix-bin", resolvedPath: "/usr/local/bin/claude" },
      ptyAvailable: false,
      spawnFn: (() => {
        const proc = makeFakeLoginProc(3001)
        queueMicrotask(() => {
          proc.stderr.end("ERROR Raw mode is not supported on the current process.stdin\n")
          proc.stdout.end()
          proc.exitCode = 1
          proc.emit("close", 1)
        })
        return proc
      }) as any,
    })

    const job = manager.startLogin({
      profile: { id: "claude2", configDir: profileDir },
    })

    const res = await job.completion
    expect(res.status).toBe("tty_required")
    expect(res.cliCommand).toBe("claude-multiuser login claude2")
    expect(res.message).toContain("claude-multiuser login claude2")
  })

  test("attempts script PTY fallback on POSIX when enabled and fails cleanly if exit 0 lacks credentials", async () => {
    const profileDir = join(tempRoot, ".claude-pty")
    const spawnCmds: string[] = []
    let attempt = 0
    let verifiedCount = 0

    const mgr = new AuthLoginManager({
      platform: "linux",
      ptyAvailable: true,
      resolvedBinary: {
        command: "/usr/local/bin/claude",
        prefixArgs: [],
        kind: "posix-bin",
        resolvedPath: "/usr/local/bin/claude",
      },
      checkAuthStatus: async () => ({
        status: "unauthenticated",
        accountEmail: null,
        subscriptionType: null,
        credentialExpiresAt: null,
        checkedAt: 1234,
        message: "Still not signed in",
      }),
      onAuthVerified: () => {
        verifiedCount += 1
      },
      spawnFn: ((cmd: string) => {
        spawnCmds.push(cmd)
        attempt += 1
        const proc = makeFakeLoginProc(4000 + attempt)
        queueMicrotask(() => {
          if (attempt === 1) {
            proc.stderr.end("Raw mode is not supported on the current process.stdin\n")
            proc.stdout.end()
            proc.exitCode = 1
            proc.emit("close", 1)
          } else {
            proc.stdout.end("Signed in\n")
            proc.stderr.end()
            proc.exitCode = 0
            proc.emit("close", 0)
          }
        })
        return proc
      }) as any,
    })

    const job = mgr.startLogin({ profile: { id: "claude-pty", configDir: profileDir } })
    const final = await job.completion
    expect(spawnCmds).toEqual(["/usr/local/bin/claude", "script"])
    expect(final.status).toBe("failed")
    expect(final.message).toBe("Still not signed in")
    expect(verifiedCount).toBe(0)
  })

  test("cancels cleanly via taskkill on win32 / SIGTERM on POSIX and handles timeout", async () => {
    const profileDir = join(tempRoot, ".claude3")
    const execCalls: Array<{ file: string; args: readonly string[]; opts: any }> = []
    let killedWin = 0
    let killedPosix = 0

    // win32 cancellation
    const winMgr = new AuthLoginManager({
      platform: "win32",
      resolvedBinary: { command: "claude.exe", prefixArgs: [], kind: "exe", resolvedPath: "claude.exe" },
      spawnFn: (() => {
        const proc = makeFakeLoginProc(8888)
        proc.kill = () => {
          killedWin += 1
          return true
        }
        return proc
      }) as any,
      execFileFn: ((file: string, args: readonly string[], opts: any) => {
        execCalls.push({ file, args, opts })
      }) as any,
    })

    const winJob = winMgr.startLogin({ profile: { id: "claude3", configDir: profileDir } })
    expect(winMgr.cancelLogin("claude3")).toBe(true)
    const winRes = await winJob.completion
    expect(winRes.status).toBe("cancelled")
    expect(killedWin).toBe(0)
    expect(execCalls).toHaveLength(1)
    expect(execCalls[0]?.file).toBe("taskkill")
    expect(execCalls[0]?.args).toEqual(["/PID", "8888", "/T", "/F"])
    expect(execCalls[0]?.opts.windowsHide).toBe(true)

    // POSIX cancellation + disposeAll + timeout
    const posixMgr = new AuthLoginManager({
      platform: "linux",
      timeoutMs: 30,
      resolvedBinary: { command: "claude", prefixArgs: [], kind: "posix-bin", resolvedPath: "/usr/bin/claude" },
      spawnFn: (() => {
        const proc = makeFakeLoginProc(9999)
        proc.kill = (sig = "SIGTERM") => {
          killedPosix += 1
          proc.signalCode = sig
          return true
        }
        return proc
      }) as any,
    })

    const posixJob = posixMgr.startLogin({ profile: { id: "claude4", configDir: join(tempRoot, ".claude4") } })
    const timeoutRes = await posixJob.completion
    expect(timeoutRes.status).toBe("failed")
    expect(timeoutRes.message).toContain("timed out")
    expect(killedPosix).toBe(1)

    const job5 = posixMgr.startLogin({ profile: { id: "claude5", configDir: join(tempRoot, ".claude5") } })
    posixMgr.disposeAll()
    const disposedRes = await job5.completion
    expect(disposedRes.status).toBe("cancelled")
    expect(stripAnsi("\u001b[31mhi\u001b[0m\r\n")).toBe("hi\n")
  })
})
