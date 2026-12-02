import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { execFileSync } from "node:child_process"
import { EventEmitter } from "node:events"
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { PassThrough } from "node:stream"
import { fileURLToPath } from "node:url"
import {
  SHIM_MANAGED_MARKER,
  installProfileShim,
  removeProfileShim,
  renderPosixShim,
  renderWindowsShim,
  runCli,
  type CliIo,
} from "../src/cli.js"
import { resolveRegistryPath } from "../src/registry.js"

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..")

function makeBufferStream() {
  let content = ""
  return {
    stream: {
      write(chunk: string) {
        content += chunk
        return true
      },
    },
    read: () => content,
  }
}

function makeFakeProc(pid = 6100) {
  const proc = new EventEmitter() as any
  proc.pid = pid
  proc.exitCode = null
  proc.signalCode = null
  proc.killed = false
  proc.stdin = new PassThrough()
  proc.stdout = new PassThrough()
  proc.stderr = new PassThrough()
  proc.kill = (sig = "SIGTERM") => {
    proc.killed = true
    proc.signalCode = sig
    return true
  }
  return proc
}

async function execCli(
  argv: readonly string[],
  io?: Omit<CliIo, "stdout" | "stderr">,
): Promise<{ readonly code: number; readonly stdout: string; readonly stderr: string }> {
  const out = makeBufferStream()
  const err = makeBufferStream()
  const code = await runCli(argv, {
    ...io,
    stdout: out.stream,
    stderr: err.stream,
  })
  return {
    code,
    stdout: out.read(),
    stderr: err.read(),
  }
}

let tempRoot: string
let prevOpenCodeConfigDir: string | undefined
let prevXdgConfigHome: string | undefined

beforeEach(() => {
  tempRoot = mkdtempSync(join(tmpdir(), "claude-multiuser-cli-"))
  prevOpenCodeConfigDir = process.env.OPENCODE_CONFIG_DIR
  prevXdgConfigHome = process.env.XDG_CONFIG_HOME
  delete process.env.OPENCODE_CONFIG_DIR
  delete process.env.XDG_CONFIG_HOME
})

afterEach(() => {
  if (prevOpenCodeConfigDir === undefined) delete process.env.OPENCODE_CONFIG_DIR
  else process.env.OPENCODE_CONFIG_DIR = prevOpenCodeConfigDir
  if (prevXdgConfigHome === undefined) delete process.env.XDG_CONFIG_HOME
  else process.env.XDG_CONFIG_HOME = prevXdgConfigHome
  rmSync(tempRoot, { recursive: true, force: true })
})

describe("bin/cli.mjs & packaging hygiene", () => {
  test("bin/cli.mjs starts with #!/usr/bin/env node\\n (LF, zero CRLF) and .gitattributes enforces LF", () => {
    const binPath = join(REPO_ROOT, "bin", "cli.mjs")
    const raw = readFileSync(binPath, "utf8")
    expect(raw.startsWith("#!/usr/bin/env node\n")).toBe(true)
    expect(raw.includes("\r\n")).toBe(false)

    const gitattributes = readFileSync(join(REPO_ROOT, ".gitattributes"), "utf8")
    expect(gitattributes).toContain("*.mjs text eol=lf")
    expect(gitattributes).toContain("bin/* text eol=lf")
  })

  test("dist/cli.mjs runs via real node bin/cli.mjs subprocess without external dependencies", () => {
    const binPath = join(REPO_ROOT, "bin", "cli.mjs")
    const distPath = join(REPO_ROOT, "dist", "cli.mjs")
    expect(existsSync(distPath)).toBe(true)

    const distSource = readFileSync(distPath, "utf8")
    const importMatches = [...distSource.matchAll(/^import\s+.*?\s+from\s+"([^"]+)"/gm)].map(
      (m) => m[1],
    )
    expect(importMatches.length).toBeGreaterThan(0)
    for (const specifier of importMatches) {
      expect(specifier.startsWith("node:")).toBe(true)
    }

    const versionOut = execFileSync(process.execPath, [binPath, "--version"], {
      cwd: REPO_ROOT,
      encoding: "utf8",
    })
    expect(versionOut.trim()).toBe("0.1.0")

    const addOut = execFileSync(
      process.execPath,
      [
        binPath,
        "add",
        "claude-smoke",
        "--name",
        "Smoke Profile",
        "--no-login",
        "--json",
        "--home",
        tempRoot,
      ],
      { cwd: REPO_ROOT, encoding: "utf8" },
    )
    const addJson = JSON.parse(addOut)
    expect(addJson.ok).toBe(true)
    expect(addJson.profile.id).toBe("claude-smoke")
    expect(existsSync(join(tempRoot, ".claude-smoke"))).toBe(true)

    const listOut = execFileSync(
      process.execPath,
      [binPath, "list", "--json", "--home", tempRoot],
      { cwd: REPO_ROOT, encoding: "utf8" },
    )
    const listJson = JSON.parse(listOut)
    expect(listJson.profiles.some((p: any) => p.id === "claude-smoke")).toBe(true)

    const rmOut = execFileSync(
      process.execPath,
      [
        binPath,
        "remove",
        "claude-smoke",
        "--yes",
        "--delete-dir",
        "--json",
        "--home",
        tempRoot,
      ],
      { cwd: REPO_ROOT, encoding: "utf8" },
    )
    const rmJson = JSON.parse(rmOut)
    expect(rmJson.ok).toBe(true)
    expect(rmJson.deletedConfigDir).toBe(true)
    expect(existsSync(join(tempRoot, ".claude-smoke"))).toBe(false)
  })
})

describe("runCli add, list, and reserved guardrails", () => {
  test("returns exit code 2 for missing/invalid slugs and reserved claude/claude-agent", async () => {
    mkdirSync(join(tempRoot, ".claude"), { recursive: true })
    writeFileSync(join(tempRoot, ".claude", "sentinel.txt"), "keep-me", "utf8")

    const missingSlug = await execCli(["add"], { homeDir: tempRoot, isTTY: false, env: {} })
    expect(missingSlug.code).toBe(2)

    const invalidSlug = await execCli(["add", "Bad_Slug!"], {
      homeDir: tempRoot,
      isTTY: false,
      env: {},
    })
    expect(invalidSlug.code).toBe(2)

    const reservedClaude = await execCli(["add", "claude", "--no-login"], {
      homeDir: tempRoot,
      isTTY: false,
      env: {},
    })
    expect(reservedClaude.code).toBe(2)
    expect(reservedClaude.stderr.toLowerCase()).toContain("reserved")

    const reservedAgent = await execCli(["add", "claude-agent", "--no-login"], {
      homeDir: tempRoot,
      isTTY: false,
      env: {},
    })
    expect(reservedAgent.code).toBe(2)

    const claudeZeroDir = await execCli(
      ["add", "claude-sneaky", "--dir", join(tempRoot, ".claude"), "--no-login"],
      { homeDir: tempRoot, isTTY: false, env: {} },
    )
    expect(claudeZeroDir.code).toBe(2)
    expect(claudeZeroDir.stderr).toContain(".claude")

    // Verify ~/.claude was never touched
    expect(readFileSync(join(tempRoot, ".claude", "sentinel.txt"), "utf8")).toBe("keep-me")

    expect((await execCli(["remove", "claude", "--yes"], { homeDir: tempRoot, isTTY: false, env: {} })).code).toBe(2)
    expect((await execCli(["remove", "claude-agent", "--yes"], { homeDir: tempRoot, isTTY: false, env: {} })).code).toBe(2)
    expect((await execCli(["remove", "~/.claude", "--yes"], { homeDir: tempRoot, isTTY: false, env: {} })).code).toBe(2)
    expect((await execCli(["status", "claude"], { homeDir: tempRoot, isTTY: false, env: {} })).code).toBe(2)
    expect((await execCli(["login", "claude-agent"], { homeDir: tempRoot, isTTY: false, env: {} })).code).toBe(2)
  })

  test("adds profile non-interactively and interactively, then lists via list --json and text table", async () => {
    const customRegPath = join(tempRoot, "custom-reg", "my-profiles.json")
    const regTestRes = await execCli(
      ["--registry", customRegPath, "add", "claude-reg", "--no-login", "--json"],
      { homeDir: tempRoot, isTTY: false, env: {} },
    )
    expect(regTestRes.code).toBe(0)
    expect(existsSync(customRegPath)).toBe(true)

    const addRes = await execCli(
      [
        "add",
        "claude-work",
        "--name",
        "Work Account",
        "--auto-compact",
        "320000",
        "--no-login",
        "--json",
      ],
      { homeDir: tempRoot, isTTY: false, env: {} },
    )
    expect(addRes.code).toBe(0)
    const added = JSON.parse(addRes.stdout)
    expect(added.ok).toBe(true)
    expect(added.profile).toEqual({
      id: "claude-work",
      name: "Work Account",
      configDir: join(tempRoot, ".claude-work"),
      autoCompactWindow: 320_000,
    })
    expect(existsSync(resolveRegistryPath({ homeDir: tempRoot }))).toBe(true)

    // Interactive TTY wizard with omitted slug
    const answers = ["Personal", "claude-personal", "", "n", "n"]
    let answerIdx = 0
    const ttyRes = await execCli(["add"], {
      homeDir: tempRoot,
      isTTY: true,
      env: {},
      prompt: async (_q, def) => {
        const next = answers[answerIdx++] ?? ""
        return next || (def ?? "")
      },
      confirm: async () => {
        const next = answers[answerIdx++] ?? "n"
        return next.toLowerCase() === "y"
      },
    })
    expect(ttyRes.code).toBe(0)
    expect(ttyRes.stdout).toContain("claude-personal")

    const listJsonRes = await execCli(["list", "--check-auth", "--json"], {
      homeDir: tempRoot,
      isTTY: false,
      env: {},
      spawnFn: ((_cmd: string, args: readonly string[]) => {
        const proc = makeFakeProc(7090)
        queueMicrotask(() => {
          if (args[0] === "auth" && args[1] === "status") {
            proc.stdout.end(JSON.stringify({ loggedIn: true, email: "work@example.com" }))
            proc.stderr.end()
            queueMicrotask(() => proc.emit("close", 0))
          }
        })
        return proc
      }) as any,
    })
    expect(listJsonRes.code).toBe(0)
    const listData = JSON.parse(listJsonRes.stdout)
    expect(listData.untouchedBuiltIn.id).toBe("claude-agent")
    expect(listData.profiles.map((p: any) => p.id)).toEqual([
      "claude-work",
      "claude-personal",
    ])
    expect(listData.profiles[0].auth.status).toBe("authenticated")

    const listTextRes = await execCli(["list"], {
      homeDir: tempRoot,
      isTTY: false,
      env: {},
    })
    expect(listTextRes.code).toBe(0)
    expect(listTextRes.stdout).toContain("ID")
    expect(listTextRes.stdout).toContain("Config Dir")
    expect(listTextRes.stdout).toContain("Auto-Compact")
    expect(listTextRes.stdout).toContain("claude-work")
    expect(listTextRes.stdout).toContain("claude-agent")
    expect(listTextRes.stdout).toContain("untouched")
  })
})

describe("runCli status, strict mode, usage, and login", () => {
  test("status --json and status --strict enforce authentication and report binary + usage", async () => {
    const dir1 = join(tempRoot, ".claude1")
    const addWork = await execCli(["add", "claude-work", "--name", "Work", "--no-login"], {
      homeDir: tempRoot,
      isTTY: false,
      env: {},
    })
    expect(addWork.code).toBe(0)
    const addPersonal = await execCli(["add", "claude-personal", "--name", "Personal", "--no-login"], {
      homeDir: tempRoot,
      isTTY: false,
      env: {},
    })
    expect(addPersonal.code).toBe(0)
    // Also create ~/.claude1 so auto-discovery sees claude1 alongside registry entries
    mkdirSync(dir1, { recursive: true })
    const dirWork = join(tempRoot, ".claude-work")

    const fakeBinDir = join(tempRoot, "bin")
    mkdirSync(fakeBinDir, { recursive: true })
    const fakeClaude =
      process.platform === "win32" ? join(fakeBinDir, "claude.exe") : join(fakeBinDir, "claude")
    writeFileSync(fakeClaude, "stub", { mode: 0o755 })

    const mockSpawn = ((_cmd: string, args: readonly string[], opts: any) => {
      const proc = makeFakeProc(7001)
      queueMicrotask(() => {
        if (args[0] === "auth" && args[1] === "status") {
          const cfg = opts?.env?.CLAUDE_CONFIG_DIR
          if (cfg === dirWork) {
            proc.stdout.end(
              JSON.stringify({
                loggedIn: true,
                email: "one@example.com",
                subscriptionType: "max",
                loginExpiresAt: "2099-01-01T00:00:00.000Z",
              }),
            )
            proc.stderr.end()
            queueMicrotask(() => proc.emit("close", 0))
          } else {
            proc.stdout.end(JSON.stringify({ loggedIn: false }))
            proc.stderr.end()
            queueMicrotask(() => proc.emit("close", 1))
          }
        }
      })
      return proc
    }) as any

    const allStatus = await execCli(["status", "--json", "--claude-bin", fakeClaude], {
      homeDir: tempRoot,
      isTTY: false,
      env: {},
      spawnFn: mockSpawn,
    })
    expect(allStatus.code).toBe(0)
    const parsedAll = JSON.parse(allStatus.stdout)
    expect(parsedAll.claudeBinary.resolvedPath).toBe(fakeClaude)
    expect(parsedAll.authenticated).toBe(false)
    expect(parsedAll.profiles).toHaveLength(3)
    const workEntry = parsedAll.profiles.find((p: any) => p.id === "claude-work")
    const personalEntry = parsedAll.profiles.find((p: any) => p.id === "claude-personal")
    expect(workEntry.auth.status).toBe("authenticated")
    expect(personalEntry.auth.status).toBe("unauthenticated")

    const strictFail = await execCli(["status", "--strict", "--json", "--claude-bin", fakeClaude], {
      homeDir: tempRoot,
      isTTY: false,
      env: {},
      spawnFn: mockSpawn,
    })
    expect(strictFail.code).toBe(1)
    expect(JSON.parse(strictFail.stdout).authenticated).toBe(false)

    const strictSingleOk = await execCli(
      ["status", "claude-work", "--strict", "--usage", "--json", "--claude-bin", fakeClaude],
      {
        homeDir: tempRoot,
        isTTY: false,
        env: {},
        spawnFn: mockSpawn,
        usageRunner: async () => ({
          code: 0,
          stderr: "",
          stdout: JSON.stringify({
            is_error: false,
            result: [
              "Current session: 20% used · resets Dec 2, 5:00pm (UTC)",
              "Last 24h · 10 requests · 2 sessions",
            ].join("\n"),
            credential_expires_at: "2099-01-01T00:00:00.000Z",
          }),
        }),
      },
    )
    expect(strictSingleOk.code).toBe(0)
    const singleJson = JSON.parse(strictSingleOk.stdout)
    expect(singleJson.authenticated).toBe(true)
    expect(singleJson.profiles[0].usage.buckets[0].remainingPercent).toBe(80)
    expect(singleJson.profiles[0].usage.activity).toEqual([
      { window: "24h", requests: 10, sessions: 2 },
    ])
  })

  test("login uses stdio inherit in interactive TTY and verifies with getProfileAuthStatus after exit 0", async () => {
    const dirWork = join(tempRoot, ".claude-work")
    const addRes = await execCli(["add", "claude-work", "--name", "Work", "--no-login"], {
      homeDir: tempRoot,
      isTTY: false,
      env: {},
    })
    expect(addRes.code).toBe(0)

    const calls: Array<{ args: readonly string[]; opts: any }> = []
    let loggedInAfterLogin = false
    const mockSpawn = ((_cmd: string, args: readonly string[], opts: any) => {
      calls.push({ args, opts })
      const proc = makeFakeProc(7100)
      queueMicrotask(() => {
        if (args[0] === "auth" && args[1] === "login") {
          loggedInAfterLogin = true
          proc.emit("close", 0)
        } else if (args[0] === "auth" && args[1] === "status") {
          proc.stdout.end(
            JSON.stringify(
              loggedInAfterLogin
                ? { loggedIn: true, email: "alice@example.com", subscriptionType: "pro" }
                : { loggedIn: false },
            ),
          )
          proc.stderr.end()
          queueMicrotask(() => proc.emit("close", loggedInAfterLogin ? 0 : 1))
        }
      })
      return proc
    }) as any

    const loginRes = await execCli(
      ["login", "claude-work", "--no-browser", "--email", "alice@example.com", "--sso"],
      {
        homeDir: tempRoot,
        isTTY: true,
        env: { ANTHROPIC_API_KEY: "sk-strip-me" },
        spawnFn: mockSpawn,
      },
    )

    expect(loginRes.code).toBe(0)
    expect(loginRes.stdout).toContain("alice@example.com")
    expect(calls).toHaveLength(2)
    expect(calls[0]?.args).toEqual([
      "auth",
      "login",
      "--claudeai",
      "--email",
      "alice@example.com",
      "--sso",
    ])
    expect(calls[0]?.opts.stdio).toBe("inherit")
    expect(calls[0]?.opts.env.CLAUDE_CONFIG_DIR).toBe(dirWork)
    expect(calls[0]?.opts.env.BROWSER).toBe("false")
    expect("ANTHROPIC_API_KEY" in calls[0]!.opts.env).toBe(false)
    expect(calls[1]?.args).toEqual(["auth", "status", "--json"])

    // If login exits 0 but verification fails, login must return non-zero
    const unverifiedRes = await execCli(["login", "claude-work"], {
      homeDir: tempRoot,
      isTTY: true,
      env: {},
      spawnFn: ((_cmd: string, args: readonly string[]) => {
        const proc = makeFakeProc(7101)
        queueMicrotask(() => {
          if (args[0] === "auth" && args[1] === "login") {
            proc.emit("close", 0)
          } else {
            proc.stdout.end(JSON.stringify({ loggedIn: false }))
            proc.stderr.end()
            queueMicrotask(() => proc.emit("close", 1))
          }
        })
        return proc
      }) as any,
    })
    expect(unverifiedRes.code).toBe(1)
  })
})

describe("runCli remove & rm", () => {
  test("requires --yes in non-TTY, keeps dir by default, suppresses discovered ~/.claudeN, and purges when requested", async () => {
    const shimDir = join(tempRoot, "shims")
    const workDir = join(tempRoot, ".claude-work")
    const autoDir2 = join(tempRoot, ".claude2")
    mkdirSync(autoDir2, { recursive: true })

    await execCli(
      ["add", "claude-work", "--name", "Work", "--no-login", "--shim", "--shim-dir", shimDir],
      { homeDir: tempRoot, isTTY: false, env: {} },
    )
    writeFileSync(join(workDir, "creds.json"), "secret", "utf8")

    // Missing --yes in non-TTY -> exit code 2
    const needConfirm = await execCli(["remove", "claude-work"], {
      homeDir: tempRoot,
      isTTY: false,
      env: {},
    })
    expect(needConfirm.code).toBe(2)
    expect(existsSync(workDir)).toBe(true)

    // Interactive TTY confirmation declined -> cancelled
    const declined = await execCli(["remove", "claude-work"], {
      homeDir: tempRoot,
      isTTY: true,
      env: {},
      confirm: async () => false,
    })
    expect(declined.code).toBe(1)
    expect(existsSync(workDir)).toBe(true)

    // Remove auto-discovered claude2 without --delete-dir suppresses it via disabledIds
    const suppressRes = await execCli(["remove", "claude2", "--yes", "--json"], {
      homeDir: tempRoot,
      isTTY: false,
      env: {},
    })
    expect(suppressRes.code).toBe(0)
    expect(JSON.parse(suppressRes.stdout).disabledAutoDiscovery).toBe(true)
    expect(existsSync(autoDir2)).toBe(true)
    const afterSuppressList = JSON.parse(
      (await execCli(["list", "--json"], { homeDir: tempRoot, isTTY: false, env: {} })).stdout,
    )
    expect(afterSuppressList.profiles.some((p: any) => p.id === "claude2")).toBe(false)

    // Remove without --delete-dir keeps directory on disk
    const keepDirRemove = await execCli(["remove", "claude-work", "--yes", "--json"], {
      homeDir: tempRoot,
      isTTY: false,
      env: {},
    })
    expect(keepDirRemove.code).toBe(0)
    expect(JSON.parse(keepDirRemove.stdout).deletedConfigDir).toBe(false)
    expect(existsSync(workDir)).toBe(true)

    // Re-add and test rm --yes --delete-dir --logout --remove-shim
    await execCli(["add", "claude-work", "--name", "Work", "--no-login"], {
      homeDir: tempRoot,
      isTTY: false,
      env: {},
    })
    const spawnedArgs: string[][] = []
    const purgeRes = await execCli(
      [
        "rm",
        "claude-work",
        "--yes",
        "--delete-dir",
        "--logout",
        "--remove-shim",
        "--shim-dir",
        shimDir,
        "--json",
      ],
      {
        homeDir: tempRoot,
        isTTY: false,
        env: {},
        spawnFn: ((_cmd: string, args: readonly string[]) => {
          spawnedArgs.push([...args])
          const proc = makeFakeProc(7200)
          queueMicrotask(() => {
            proc.stdout.end()
            proc.stderr.end()
            proc.emit("close", 0)
          })
          return proc
        }) as any,
      },
    )

    expect(purgeRes.code).toBe(0)
    const purgeJson = JSON.parse(purgeRes.stdout)
    expect(purgeJson.removedId).toBe("claude-work")
    expect(purgeJson.deletedConfigDir).toBe(true)
    expect(purgeJson.logout).toEqual({ attempted: true, ok: true })
    expect(purgeJson.shim.removed).toBe(true)
    expect(spawnedArgs).toEqual([["auth", "logout"]])
    expect(existsSync(workDir)).toBe(false)
    expect(existsSync(purgeJson.shim.shimPath)).toBe(false)
  })
})

describe("terminal shims (Windows .cmd, POSIX #!/bin/sh 0o755, marker protection)", () => {
  test("renders and installs .cmd shim on win32 and 0o755 #!/bin/sh shim on POSIX with marker protection", async () => {
    const winDir = join(tempRoot, "win-shims")
    const posixDir = join(tempRoot, "posix-shims")
    const cfgDir = join(tempRoot, ".claude-work")

    const winText = renderWindowsShim({
      slug: "claude-work",
      configDir: cfgDir,
      autoCompactWindow: 400_000,
    })
    expect(winText).toContain(SHIM_MANAGED_MARKER)
    expect(winText).toContain('set "ANTHROPIC_API_KEY="')
    expect(winText).toContain(`set "CLAUDE_CONFIG_DIR=${cfgDir}"`)
    expect(winText).toContain("%*")
    expect(winText.includes("\r\n")).toBe(true)

    const winInstalled = installProfileShim({
      slug: "claude-work",
      configDir: cfgDir,
      shimDir: winDir,
      platform: "win32",
      env: { PATH: "" },
    })
    expect(winInstalled.fileName).toBe("claude-claude-work.cmd")
    expect(existsSync(winInstalled.shimPath)).toBe(true)
    expect(readFileSync(winInstalled.shimPath, "utf8")).toContain(SHIM_MANAGED_MARKER)

    const posixText = renderPosixShim({
      slug: "claude-work",
      configDir: "/home/alice/.claude-work",
      autoCompactWindow: 400_000,
    })
    expect(posixText.startsWith("#!/bin/sh\n")).toBe(true)
    expect(posixText.includes("\r\n")).toBe(false)
    expect(posixText).toContain(`# ${SHIM_MANAGED_MARKER}`)
    expect(posixText).toContain("unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN CLAUDE_CODE_OAUTH_TOKEN")
    expect(posixText).toContain("export CLAUDE_CONFIG_DIR='/home/alice/.claude-work'")
    expect(posixText).toContain('exec \'claude\' "$@"')

    const posixInstalled = installProfileShim({
      slug: "claude-work",
      configDir: cfgDir,
      shimDir: posixDir,
      platform: "linux",
      env: { PATH: "" },
    })
    expect(posixInstalled.fileName).toBe("claude-claude-work")
    expect(existsSync(posixInstalled.shimPath)).toBe(true)
    const posixDisk = readFileSync(posixInstalled.shimPath, "utf8")
    expect(posixDisk.startsWith("#!/bin/sh\n")).toBe(true)
    expect(posixDisk.includes("\r\n")).toBe(false)
    if (process.platform !== "win32") {
      expect(statSync(posixInstalled.shimPath).mode & 0o777).toBe(0o755)
    }

    // Marker protection: refuse overwriting or removing unmanaged file unless --force
    const customShimPath = join(posixDir, "claude-custom")
    writeFileSync(customShimPath, "#!/bin/sh\necho user-owned-script\n", "utf8")

    expect(() =>
      installProfileShim({
        slug: "custom",
        configDir: cfgDir,
        shimDir: posixDir,
        platform: "linux",
        env: { PATH: "" },
      }),
    ).toThrow(SHIM_MANAGED_MARKER)

    expect(() =>
      removeProfileShim({
        slug: "custom",
        shimDir: posixDir,
        platform: "linux",
      }),
    ).toThrow(SHIM_MANAGED_MARKER)

    // With force: true, overwriting and removing succeeds
    const forced = installProfileShim({
      slug: "custom",
      configDir: cfgDir,
      shimDir: posixDir,
      platform: "linux",
      force: true,
      env: { PATH: "" },
    })
    expect(forced.overwritten).toBe(true)
    expect(readFileSync(customShimPath, "utf8")).toContain(SHIM_MANAGED_MARKER)

    const removed = removeProfileShim({
      slug: "custom",
      shimDir: posixDir,
      platform: "linux",
    })
    expect(removed.removed).toBe(true)
    expect(existsSync(customShimPath)).toBe(false)

    // Also verify CLI shim subcommand respects marker protection
    await execCli(["add", "work", "--name", "Work", "--no-login"], {
      homeDir: tempRoot,
      isTTY: false,
      env: {},
    })
    const cliShimDir = join(tempRoot, "cli-shims")
    const unmanagedCliShim = join(
      cliShimDir,
      process.platform === "win32" ? "claude-work.cmd" : "claude-work",
    )
    mkdirSync(cliShimDir, { recursive: true })
    writeFileSync(unmanagedCliShim, "manual file", "utf8")

    const blockedRes = await execCli(["shim", "work", "--shim-dir", cliShimDir], {
      homeDir: tempRoot,
      isTTY: false,
      env: {},
    })
    expect(blockedRes.code).toBe(1)
    expect(readFileSync(unmanagedCliShim, "utf8")).toBe("manual file")

    const forcedCliRes = await execCli(
      ["shim", "work", "--shim-dir", cliShimDir, "--force", "--json"],
      { homeDir: tempRoot, isTTY: false, env: {} },
    )
    expect(forcedCliRes.code).toBe(0)
    expect(readFileSync(unmanagedCliShim, "utf8")).toContain(SHIM_MANAGED_MARKER)

    // Default shim-dir uses <homeDir>/.local/bin
    const defaultShimRes = await execCli(["shim", "work", "--json"], {
      homeDir: tempRoot,
      isTTY: false,
      env: { USERPROFILE: tempRoot, HOME: tempRoot, PATH: "" },
    })
    expect(defaultShimRes.code).toBe(0)
    const defaultShimJson = JSON.parse(defaultShimRes.stdout)
    expect(defaultShimJson.shimDir).toBe(join(tempRoot, ".local", "bin"))
    expect(existsSync(defaultShimJson.shimPath)).toBe(true)

    // On win32, verify generated .cmd shim actually isolates env and forwards args when executed
    if (process.platform === "win32") {
      const probeJs = join(tempRoot, "probe-shim.mjs")
      writeFileSync(
        probeJs,
        `console.log(JSON.stringify({ cfg: process.env.CLAUDE_CONFIG_DIR, key: process.env.ANTHROPIC_API_KEY ?? null, args: process.argv.slice(2) }))\n`,
        "utf8",
      )
      const liveWinShim = installProfileShim({
        slug: "live-win",
        configDir: cfgDir,
        shimDir: winDir,
        platform: "win32",
        resolvedBinary: {
          command: process.execPath,
          prefixArgs: [probeJs],
          kind: "cmd-unwrapped",
          resolvedPath: process.execPath,
        },
      })
      const rawOut = execFileSync("cmd.exe", ["/d", "/c", liveWinShim.shimPath, "--model", "opus"], {
        env: { ...process.env, ANTHROPIC_API_KEY: "sk-must-not-leak" },
        encoding: "utf8",
      })
      const probeResult = JSON.parse(rawOut.trim())
      expect(probeResult.cfg).toBe(cfgDir)
      expect(probeResult.key).toBeNull()
      expect(probeResult.args).toEqual(["--model", "opus"])
    }
  })
})
