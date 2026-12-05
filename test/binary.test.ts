import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { EventEmitter } from "node:events"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
  resolveClaudeBinary,
  spawnResolvedClaude,
  type BinaryStatLike,
} from "../src/claude-binary.js"

let tempRoot: string

beforeEach(() => {
  tempRoot = mkdtempSync(join(tmpdir(), "claude-multiuser-bin-"))
})

afterEach(() => {
  rmSync(tempRoot, { recursive: true, force: true })
})

function makeVirtualFs(entries: Record<string, { type: "file" | "dir"; mode?: number; content?: string }>) {
  const normalized = new Map<string, { type: "file" | "dir"; mode: number; content?: string }>()
  for (const [k, v] of Object.entries(entries)) {
    normalized.set(k.replace(/\\/g, "/").toLowerCase(), {
      type: v.type,
      mode: v.mode ?? (v.type === "dir" ? 0o40755 : 0o100755),
      content: v.content,
    })
  }
  const exactMap = new Map<string, { type: "file" | "dir"; mode: number; content?: string }>()
  for (const [k, v] of Object.entries(entries)) {
    exactMap.set(k, {
      type: v.type,
      mode: v.mode ?? (v.type === "dir" ? 0o40755 : 0o100755),
      content: v.content,
    })
  }

  return {
    statFn(caseInsensitive: boolean) {
      return (p: string): BinaryStatLike => {
        const rec = caseInsensitive
          ? normalized.get(p.replace(/\\/g, "/").toLowerCase())
          : exactMap.get(p)
        if (!rec) {
          const err: any = new Error(`ENOENT: ${p}`)
          err.code = "ENOENT"
          throw err
        }
        return {
          isFile: () => rec.type === "file",
          mode: rec.mode,
        }
      }
    },
    readFileFn(caseInsensitive: boolean) {
      return (p: string): string => {
        const rec = caseInsensitive
          ? normalized.get(p.replace(/\\/g, "/").toLowerCase())
          : exactMap.get(p)
        if (!rec || rec.type !== "file") {
          const err: any = new Error(`ENOENT: ${p}`)
          err.code = "ENOENT"
          throw err
        }
        return rec.content ?? ""
      }
    },
  }
}

const NPM_SHIM_BODY = `@ECHO off
GOTO start
:find_dp0
SET dp0=%~dp0
EXIT /b
:start
SETLOCAL
CALL :find_dp0
IF EXIST "%dp0%\\node.exe" (
  SET "_prog=%dp0%\\node.exe"
) ELSE (
  SET "_prog=node"
)
endLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & set PATHEXT=%PATHEXT:;.JS;=;% & "%_prog%"  "%dp0%\\node_modules\\@anthropic-ai\\claude-code\\cli.js" %*
`

describe("resolveClaudeBinary (win32)", () => {
  test("prefers explicit claudePath over CLAUDE_CODE_BIN, and preserves fallback when missing", () => {
    const vfs = makeVirtualFs({
      "C:\\custom\\claude-explicit.exe": { type: "file" },
      "C:\\env\\claude-env.exe": { type: "file" },
    })

    const explicit = resolveClaudeBinary({
      platform: "win32",
      homeDir: "C:\\Users\\alice",
      claudePath: "C:\\custom\\claude-explicit.exe",
      env: { CLAUDE_CODE_BIN: "C:\\env\\claude-env.exe", Path: "" },
      statFn: vfs.statFn(true),
    })
    expect(explicit).toEqual({
      command: "C:\\custom\\claude-explicit.exe",
      prefixArgs: [],
      kind: "exe",
      resolvedPath: "C:\\custom\\claude-explicit.exe",
    })

    const fromEnv = resolveClaudeBinary({
      platform: "win32",
      homeDir: "C:\\Users\\alice",
      env: { CLAUDE_CODE_BIN: "C:\\env\\claude-env.exe", Path: "" },
      statFn: vfs.statFn(true),
    })
    expect(fromEnv.resolvedPath).toBe("C:\\env\\claude-env.exe")

    expect(
      resolveClaudeBinary({
        platform: "win32",
        homeDir: "C:\\Users\\alice",
        env: { Path: "" },
        statFn: vfs.statFn(true),
      }),
    ).toEqual({
      command: "claude",
      prefixArgs: [],
      kind: "fallback",
      resolvedPath: null,
    })

    expect(() =>
      resolveClaudeBinary({
        platform: "win32",
        homeDir: "C:\\Users\\alice",
        env: { Path: "" },
        requireExists: true,
        statFn: vfs.statFn(true),
      }),
    ).toThrow()
  })

  test("scans case-insensitive Path and prioritizes claude.exe over claude.cmd regardless of PATHEXT order", () => {
    const vfs = makeVirtualFs({
      "C:\\Tools\\claude.cmd": { type: "file", content: "@echo off\r\necho custom\r\n" },
      "C:\\Tools\\claude.exe": { type: "file" },
    })

    const resolved = resolveClaudeBinary({
      platform: "win32",
      homeDir: "C:\\Users\\alice",
      env: { Path: "C:\\Tools", Pathext: ".CMD;.EXE" },
      statFn: vfs.statFn(true),
      readFileFn: vfs.readFileFn(true),
    })

    expect(resolved).toEqual({
      command: "C:\\Tools\\claude.exe",
      prefixArgs: [],
      kind: "exe",
      resolvedPath: "C:\\Tools\\claude.exe",
    })
  })

  test("discovers Windows fallback locations (.local, WinGet, Programs, npm, Scoop)", () => {
    const home = "C:\\Users\\alice"
    const cases: Array<{ path: string; expectedKind: "exe" | "cmd-unwrapped" }> = [
      { path: `${home}\\.local\\bin\\claude.exe`, expectedKind: "exe" },
      { path: `${home}\\AppData\\Local\\Microsoft\\WinGet\\Links\\claude.exe`, expectedKind: "exe" },
      { path: `${home}\\AppData\\Local\\Programs\\claude\\claude.exe`, expectedKind: "exe" },
      { path: `${home}\\AppData\\Roaming\\npm\\claude.cmd`, expectedKind: "cmd-unwrapped" },
      { path: `${home}\\scoop\\shims\\claude.exe`, expectedKind: "exe" },
    ]

    for (const c of cases) {
      const entries: Record<string, { type: "file"; content?: string }> = {
        [c.path]: {
          type: "file",
          content: c.path.endsWith(".cmd") ? NPM_SHIM_BODY : undefined,
        },
        [`${home}\\AppData\\Roaming\\npm\\node_modules\\@anthropic-ai\\claude-code\\cli.js`]: {
          type: "file",
        },
        "C:\\Program Files\\nodejs\\node.exe": { type: "file" },
      }
      const vfs = makeVirtualFs(entries)
      const res = resolveClaudeBinary({
        platform: "win32",
        homeDir: home,
        env: {
          PATH: "",
          LOCALAPPDATA: `${home}\\AppData\\Local`,
          APPDATA: `${home}\\AppData\\Roaming`,
          ProgramFiles: "C:\\Program Files",
        },
        execPath: "C:\\Program Files\\OpenCode\\OpenCode.exe",
        statFn: vfs.statFn(true),
        readFileFn: vfs.readFileFn(true),
      })
      expect(res.kind).toBe(c.expectedKind)
      expect(res.resolvedPath).toBe(c.path)
    }
  })

  test("unwraps npm .cmd to [node.exe, cli.js] without ever using OpenCode.exe or bun.exe", () => {
    const vfs = makeVirtualFs({
      "C:\\Users\\alice\\AppData\\Roaming\\npm\\claude.cmd": {
        type: "file",
        content: NPM_SHIM_BODY,
      },
      "C:\\Users\\alice\\AppData\\Roaming\\npm\\node_modules\\@anthropic-ai\\claude-code\\cli.js": {
        type: "file",
      },
      "C:\\Program Files\\OpenCode\\OpenCode.exe": { type: "file" },
      "C:\\Users\\alice\\.bun\\bin\\bun.exe": { type: "file" },
      "C:\\CustomNode\\node.exe": { type: "file" },
    })

    // Host process is OpenCode.exe -> picks real node.exe from PATH
    const unwrapped = resolveClaudeBinary({
      platform: "win32",
      homeDir: "C:\\Users\\alice",
      env: {
        PATH: "C:\\Users\\alice\\AppData\\Roaming\\npm;C:\\CustomNode",
        APPDATA: "C:\\Users\\alice\\AppData\\Roaming",
      },
      execPath: "C:\\Program Files\\OpenCode\\OpenCode.exe",
      statFn: vfs.statFn(true),
      readFileFn: vfs.readFileFn(true),
    })

    expect(unwrapped).toEqual({
      command: "C:\\CustomNode\\node.exe",
      prefixArgs: [
        "C:\\Users\\alice\\AppData\\Roaming\\npm\\node_modules\\@anthropic-ai\\claude-code\\cli.js",
      ],
      kind: "cmd-unwrapped",
      resolvedPath: "C:\\Users\\alice\\AppData\\Roaming\\npm\\claude.cmd",
    })

    // Older npm / @IF EXIST "%~dp0\node.exe" shim style also unwraps
    const legacyNpmShim = `@IF EXIST "%~dp0\\node.exe" (\r\n  "%~dp0\\node.exe"  "%~dp0\\node_modules\\@anthropic-ai\\claude-code\\cli.js" %*\r\n) ELSE (\r\n  @SETLOCAL\r\n  @SET PATHEXT=%PATHEXT:;.JS;=;%\r\n  node  "%~dp0\\node_modules\\@anthropic-ai\\claude-code\\cli.js" %*\r\n)\r\n`
    const vfsLegacy = makeVirtualFs({
      "C:\\Users\\alice\\AppData\\Roaming\\npm\\claude.cmd": {
        type: "file",
        content: legacyNpmShim,
      },
      "C:\\Users\\alice\\AppData\\Roaming\\npm\\node_modules\\@anthropic-ai\\claude-code\\cli.js": {
        type: "file",
      },
      "C:\\CustomNode\\node.exe": { type: "file" },
    })
    const unwrappedLegacy = resolveClaudeBinary({
      platform: "win32",
      homeDir: "C:\\Users\\alice",
      env: { PATH: "C:\\Users\\alice\\AppData\\Roaming\\npm;C:\\CustomNode" },
      execPath: "C:\\Program Files\\OpenCode\\OpenCode.exe",
      statFn: vfsLegacy.statFn(true),
      readFileFn: vfsLegacy.readFileFn(true),
    })
    expect(unwrappedLegacy.kind).toBe("cmd-unwrapped")
    expect(unwrappedLegacy.command).toBe("C:\\CustomNode\\node.exe")

    // If ONLY bun.exe / OpenCode.exe exist and no node.exe exists anywhere, falls back to cmd-shell
    const vfsNoNode = makeVirtualFs({
      "C:\\Users\\alice\\AppData\\Roaming\\npm\\claude.cmd": {
        type: "file",
        content: NPM_SHIM_BODY,
      },
      "C:\\Users\\alice\\AppData\\Roaming\\npm\\node_modules\\@anthropic-ai\\claude-code\\cli.js": {
        type: "file",
      },
      "C:\\Program Files\\OpenCode\\OpenCode.exe": { type: "file" },
      "C:\\Users\\alice\\.bun\\bin\\bun.exe": { type: "file" },
    })

    const noNodeRes = resolveClaudeBinary({
      platform: "win32",
      homeDir: "C:\\Users\\alice",
      env: {
        PATH: "C:\\Users\\alice\\AppData\\Roaming\\npm",
        ComSpec: "C:\\Windows\\System32\\cmd.exe",
      },
      execPath: "C:\\Users\\alice\\.bun\\bin\\bun.exe",
      nodePath: "C:\\Program Files\\OpenCode\\OpenCode.exe",
      statFn: vfsNoNode.statFn(true),
      readFileFn: vfsNoNode.readFileFn(true),
    })

    expect(noNodeRes.kind).toBe("cmd-shell")
    expect(noNodeRes.command).toBe("C:\\Windows\\System32\\cmd.exe")
  })

  test("falls back to ComSpec /d /s /c with windowsVerbatimArguments and rejects newlines in args", () => {
    const vfs = makeVirtualFs({
      "C:\\Custom\\claude.cmd": {
        type: "file",
        content: "@echo off\r\nset MY_CUSTOM=1\r\n\"C:\\Real\\claude.exe\" %*\r\n",
      },
    })

    const resolved = resolveClaudeBinary({
      platform: "win32",
      homeDir: "C:\\Users\\alice",
      env: { PATH: "C:\\Custom", ComSpec: "C:\\Windows\\System32\\cmd.exe" },
      statFn: vfs.statFn(true),
      readFileFn: vfs.readFileFn(true),
    })

    expect(resolved).toEqual({
      command: "C:\\Windows\\System32\\cmd.exe",
      prefixArgs: ["/d", "/s", "/c", "C:\\Custom\\claude.cmd"],
      kind: "cmd-shell",
      resolvedPath: "C:\\Custom\\claude.cmd",
    })

    const spawnCalls: Array<{ cmd: string; args: readonly string[]; opts: any }> = []
    spawnResolvedClaude(
      resolved,
      ["-p", "hello world"],
      { env: {} },
      ((cmd: string, args: readonly string[], opts: any) => {
        spawnCalls.push({ cmd, args, opts })
        return new EventEmitter() as any
      }) as any,
    )

    expect(spawnCalls).toHaveLength(1)
    expect(spawnCalls[0]?.cmd).toBe("C:\\Windows\\System32\\cmd.exe")
    expect(spawnCalls[0]?.args.slice(0, 3)).toEqual(["/d", "/s", "/c"])
    expect(spawnCalls[0]?.opts.windowsHide).toBe(true)
    expect(spawnCalls[0]?.opts.shell).toBe(false)
    expect(spawnCalls[0]?.opts.windowsVerbatimArguments).toBe(true)

    expect(() =>
      spawnResolvedClaude(resolved, ["-p", "line1\nline2"], {}, (() => new EventEmitter()) as any),
    ).toThrow()
    expect(() =>
      spawnResolvedClaude(resolved, ["-p", "line1\rline2"], {}, (() => new EventEmitter()) as any),
    ).toThrow()
    // cmd.exe would end quoting at `"` and expand %VAR% / !VAR!: refuse rather than escape.
    for (const bad of ['foo" & calc & "', "%GITHUB_TOKEN%", "!PATH!"]) {
      expect(() =>
        spawnResolvedClaude(resolved, ["--resume", bad], {}, (() => new EventEmitter()) as any),
      ).toThrow()
    }
  })
})

describe("resolveClaudeBinary (darwin / linux)", () => {
  test("scans PATH checking execute bit (0o111) and skips non-executable files", () => {
    const vfs = makeVirtualFs({
      "/nonexec/claude": { type: "file", mode: 0o100644 },
      "/dir-only/claude": { type: "dir", mode: 0o40755 },
      "/exec-bin/claude": { type: "file", mode: 0o100755 },
    })

    const resolved = resolveClaudeBinary({
      platform: "linux",
      homeDir: "/home/alice",
      env: { PATH: "/nonexec:/dir-only:/exec-bin" },
      statFn: vfs.statFn(false),
    })

    expect(resolved).toEqual({
      command: "/exec-bin/claude",
      prefixArgs: [],
      kind: "posix-bin",
      resolvedPath: "/exec-bin/claude",
    })
  })

  test("checks standard macOS and Linux fallback paths", () => {
    const darwinPaths = [
      "/Users/alice/.local/bin/claude",
      "/opt/homebrew/bin/claude",
      "/usr/local/bin/claude",
      "/usr/bin/claude",
      "/Users/alice/.claude/local/claude",
      "/Users/alice/.npm-global/bin/claude",
      "/Users/alice/.volta/bin/claude",
      "/Users/alice/.asdf/shims/claude",
    ]
    for (const target of darwinPaths) {
      const vfs = makeVirtualFs({ [target]: { type: "file", mode: 0o100755 } })
      const res = resolveClaudeBinary({
        platform: "darwin",
        homeDir: "/Users/alice",
        env: { PATH: "" },
        statFn: vfs.statFn(false),
      })
      expect(res.kind).toBe("posix-bin")
      expect(res.resolvedPath).toBe(target)
    }

    const linuxSnap = makeVirtualFs({ "/snap/bin/claude": { type: "file", mode: 0o100755 } })
    const snapRes = resolveClaudeBinary({
      platform: "linux",
      homeDir: "/home/alice",
      env: { PATH: "" },
      statFn: linuxSnap.statFn(false),
    })
    expect(snapRes).toEqual({
      command: "/snap/bin/claude",
      prefixArgs: [],
      kind: "posix-bin",
      resolvedPath: "/snap/bin/claude",
    })
  })
})

if (process.platform === "win32") {
  describe("live win32 .cmd smoke test", () => {
    test("executes real unwrapped npm .cmd shim and custom .cmd wrapper with spaces cleanly", async () => {
      const spacedDir = join(tempRoot, "dir with spaces")
      mkdirSync(join(spacedDir, "node_modules", "@anthropic-ai", "claude-code"), { recursive: true })

      const cliJs = join(spacedDir, "node_modules", "@anthropic-ai", "claude-code", "cli.js")
      writeFileSync(cliJs, "console.log(JSON.stringify(process.argv.slice(2)))\n", "utf8")

      const npmCmd = join(spacedDir, "claude.cmd")
      writeFileSync(npmCmd, NPM_SHIM_BODY, "utf8")

      const resolvedNpm = resolveClaudeBinary({
        platform: "win32",
        homeDir: tempRoot,
        env: { ...process.env, PATH: `${spacedDir};${process.env.PATH ?? ""}` },
      })
      expect(resolvedNpm.kind).toBe("cmd-unwrapped")

      const runCapture = (resolved: ReturnType<typeof resolveClaudeBinary>, args: string[]) =>
        new Promise<{ code: number | null; stdout: string; stderr: string }>((resolvePromise, reject) => {
          const child = spawnResolvedClaude(resolved, args, {
            cwd: spacedDir,
            env: process.env,
            stdio: ["ignore", "pipe", "pipe"],
          })
          let stdout = ""
          let stderr = ""
          child.stdout?.on("data", (c) => {
            stdout += c.toString("utf8")
          })
          child.stderr?.on("data", (c) => {
            stderr += c.toString("utf8")
          })
          child.on("error", reject)
          child.on("close", (code) => resolvePromise({ code, stdout, stderr }))
        })

      const npmOut = await runCapture(resolvedNpm, ["-p", "hello & world"])
      expect(npmOut.code).toBe(0)
      expect(JSON.parse(npmOut.stdout.trim())).toEqual(["-p", "hello & world"])

      // Custom .cmd wrapper using ComSpec fallback
      const customCmd = join(spacedDir, "custom-claude.cmd")
      const echoScript = join(spacedDir, "echo.js")
      writeFileSync(echoScript, "console.log(JSON.stringify(process.argv.slice(2)))\n", "utf8")
      writeFileSync(
        customCmd,
        `@echo off\r\nset CLAUDE_WRAPPER_FLAG=1\r\n"${process.execPath}" "${echoScript}" %*\r\n`,
        "utf8",
      )

      const resolvedCustom = resolveClaudeBinary({
        platform: "win32",
        homeDir: tempRoot,
        claudePath: customCmd,
        env: process.env,
      })
      expect(resolvedCustom.kind).toBe("cmd-shell")

      const customOut = await runCapture(resolvedCustom, ["--auth", "hello & (world)"])
      expect(customOut.code).toBe(0)
      expect(JSON.parse(customOut.stdout.trim())).toEqual(["--auth", "hello & (world)"])
    })
  })
}
