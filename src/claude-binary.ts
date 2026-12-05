import * as childProcess from "node:child_process"
import type { ChildProcess, SpawnOptions } from "node:child_process"
import { readFileSync, statSync } from "node:fs"
import { homedir } from "node:os"
import { posix as posixPath, win32 as win32Path } from "node:path"

export type ClaudeBinaryKind =
  | "exe"
  | "cmd-unwrapped"
  | "cmd-shell"
  | "posix-bin"
  | "fallback"

export interface ResolvedClaudeBinary {
  readonly command: string
  readonly prefixArgs: readonly string[]
  readonly kind: ClaudeBinaryKind
  readonly resolvedPath: string | null
}

export interface BinaryStatLike {
  isFile(): boolean
  readonly mode: number
}

export interface ResolveClaudeBinaryOptions {
  readonly claudePath?: string
  readonly env?: NodeJS.ProcessEnv
  readonly platform?: NodeJS.Platform
  readonly homeDir?: string
  readonly requireExists?: boolean
  readonly nodePath?: string
  readonly execPath?: string
  readonly statFn?: (filePath: string) => BinaryStatLike
  readonly readFileFn?: (filePath: string) => string
}

const DISALLOWED_NODE_HOSTS = new Set([
  "opencode",
  "opencode.exe",
  "opencode-cli",
  "opencode-cli.exe",
  "bun",
  "bun.exe",
  "electron",
  "electron.exe",
])

/** Case-insensitive environment lookup (handles `Path`/`PATH`, `ComSpec`/`COMSPEC`, etc.). */
export function getEnvCaseInsensitive(env: NodeJS.ProcessEnv, target: string): string | undefined {
  if (target in env) return env[target]
  const lower = target.toLowerCase()
  for (const key of Object.keys(env)) {
    if (key.toLowerCase() === lower) {
      return env[key]
    }
  }
  return undefined
}

/** Deletes all case variants of an environment variable key from a mutable `env` object. */
export function deleteEnvCaseInsensitive(env: NodeJS.ProcessEnv, target: string): void {
  const lower = target.toLowerCase()
  for (const key of Object.keys(env)) {
    if (key.toLowerCase() === lower) {
      delete env[key]
    }
  }
}

/**
 * Variables that would make a profile's `claude` authenticate with something other than its own
 * subscription, or send its OAuth token somewhere other than Anthropic (a base URL or custom
 * headers meant for another OpenCode provider). Every spawn path and both shims remove them.
 */
export const CLAUDE_FOREIGN_AUTH_ENV_KEYS = [
  "ANTHROPIC_API_KEY",
  "ANTHROPIC_AUTH_TOKEN",
  "CLAUDE_CODE_OAUTH_TOKEN",
  "ANTHROPIC_BASE_URL",
  "ANTHROPIC_CUSTOM_HEADERS",
  "CLAUDE_CODE_USE_BEDROCK",
  "CLAUDE_CODE_USE_VERTEX",
  "CLAUDE_CODE_USE_FOUNDRY",
  "ANTHROPIC_BEDROCK_BASE_URL",
  "ANTHROPIC_VERTEX_BASE_URL",
  "ANTHROPIC_FOUNDRY_BASE_URL",
  "ANTHROPIC_FOUNDRY_API_KEY",
  "ANTHROPIC_FOUNDRY_RESOURCE",
  "CLAUDE_CODE_OAUTH_TOKEN_FILE_DESCRIPTOR",
  "CLAUDE_CODE_API_KEY_FILE_DESCRIPTOR",
] as const

/** Removes {@link CLAUDE_FOREIGN_AUTH_ENV_KEYS} (any case) from a mutable `env` object. */
export function scrubForeignAuthEnv(env: NodeJS.ProcessEnv): void {
  for (const key of CLAUDE_FOREIGN_AUTH_ENV_KEYS) deleteEnvCaseInsensitive(env, key)
}

function isAllowedNodeBasename(filePath: string, pathApi: typeof win32Path | typeof posixPath): boolean {
  const base = pathApi.basename(filePath).toLowerCase()
  if (DISALLOWED_NODE_HOSTS.has(base)) return false
  return base === "node" || base === "node.exe"
}

function defaultStat(filePath: string): BinaryStatLike {
  return statSync(filePath)
}

function defaultReadFile(filePath: string): string {
  return readFileSync(filePath, "utf8")
}

function isRegularFile(filePath: string, statFn: (p: string) => BinaryStatLike): boolean {
  try {
    return statFn(filePath).isFile()
  } catch {
    return false
  }
}

function isExecutablePosixFile(
  filePath: string,
  statFn: (p: string) => BinaryStatLike,
  hasCustomStatFn: boolean,
): boolean {
  try {
    const st = statFn(filePath)
    if (!st.isFile()) return false
    // NTFS does not populate POSIX 0o111 execute bits on extensionless files;
    // enforce mode bits on real POSIX hosts or whenever a test provides statFn.
    if (hasCustomStatFn || process.platform !== "win32") {
      return (st.mode & 0o111) !== 0
    }
    return true
  } catch {
    return false
  }
}

function expandOverrideHome(
  rawPath: string,
  home: string,
  pathApi: typeof win32Path | typeof posixPath,
): string {
  const trimmed = rawPath.trim()
  if (trimmed === "~") return pathApi.resolve(home)
  if (trimmed.startsWith("~/") || trimmed.startsWith("~\\")) {
    return pathApi.resolve(home, trimmed.slice(2))
  }
  return trimmed
}

function splitPathEnv(pathValue: string | undefined, platform: NodeJS.Platform): string[] {
  if (!pathValue) return []
  const delimiter = platform === "win32" ? ";" : ":"
  return pathValue
    .split(delimiter)
    .map((entry) => entry.trim().replace(/^"(.*)"$/, "$1"))
    .filter((entry) => entry.length > 0)
}

function buildWin32Extensions(env: NodeJS.ProcessEnv): string[] {
  const raw = getEnvCaseInsensitive(env, "PATHEXT") ?? ".COM;.EXE;.BAT;.CMD"
  const parsed = raw
    .split(";")
    .map((ext) => ext.trim().toLowerCase())
    .filter((ext) => ext.startsWith(".") && ext.length > 1)

  const all = new Set<string>(parsed.length > 0 ? parsed : [".com", ".exe", ".bat", ".cmd"])
  all.add(".exe")
  all.add(".cmd")

  // Enforce claude.exe before claude.cmd regardless of host PATHEXT ordering
  const ordered: string[] = [".exe"]
  if (all.has(".com")) ordered.push(".com")
  ordered.push(".cmd")
  if (all.has(".bat")) ordered.push(".bat")
  for (const ext of all) {
    if (!ordered.includes(ext)) ordered.push(ext)
  }
  return ordered
}

function findNodeExecutableWin32(
  cmdDir: string,
  env: NodeJS.ProcessEnv,
  home: string,
  options: ResolveClaudeBinaryOptions | undefined,
  statFn: (p: string) => BinaryStatLike,
): string | null {
  const candidates: string[] = []
  const seen = new Set<string>()
  const pushCandidate = (p: string | undefined) => {
    if (!p) return
    const normalized = win32Path.normalize(p)
    const key = normalized.toLowerCase()
    if (seen.has(key)) return
    seen.add(key)
    candidates.push(normalized)
  }

  if (options?.nodePath && isAllowedNodeBasename(options.nodePath, win32Path)) {
    pushCandidate(options.nodePath)
  }

  pushCandidate(win32Path.join(cmdDir, "node.exe"))

  const hostExecPath = options?.execPath ?? process.execPath
  if (isAllowedNodeBasename(hostExecPath, win32Path)) {
    pushCandidate(hostExecPath)
  }

  for (const dir of splitPathEnv(getEnvCaseInsensitive(env, "PATH"), "win32")) {
    pushCandidate(win32Path.join(dir, "node.exe"))
  }

  const programFiles = getEnvCaseInsensitive(env, "ProgramFiles") || "C:\\Program Files"
  const programW6432 = getEnvCaseInsensitive(env, "ProgramW6432")
  const programFilesX86 = getEnvCaseInsensitive(env, "ProgramFiles(x86)")
  const localAppData =
    getEnvCaseInsensitive(env, "LOCALAPPDATA") || win32Path.join(home, "AppData", "Local")
  const scoopRoot = getEnvCaseInsensitive(env, "SCOOP") || win32Path.join(home, "scoop")
  const nvmSymlink = getEnvCaseInsensitive(env, "NVM_SYMLINK")

  pushCandidate(win32Path.join(programFiles, "nodejs", "node.exe"))
  if (programW6432) pushCandidate(win32Path.join(programW6432, "nodejs", "node.exe"))
  if (programFilesX86) pushCandidate(win32Path.join(programFilesX86, "nodejs", "node.exe"))
  pushCandidate(win32Path.join(localAppData, "Programs", "nodejs", "node.exe"))
  pushCandidate(win32Path.join(scoopRoot, "shims", "node.exe"))
  if (nvmSymlink) pushCandidate(win32Path.join(nvmSymlink, "node.exe"))

  for (const candidate of candidates) {
    if (!isAllowedNodeBasename(candidate, win32Path)) continue
    if (isRegularFile(candidate, statFn)) {
      return candidate
    }
  }
  return null
}

function isPureNpmShimContent(content: string): boolean {
  const lines = content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("::") && !/^rem\b/i.test(line))

  for (const line of lines) {
    if (/^@?set\s+/i.test(line)) {
      if (!/^@?set\s+(?:"?(?:dp0|_prog|pathext)=)/i.test(line)) {
        return false
      }
    }
  }
  return true
}

/**
 * Attempts to unwrap a standard npm `.cmd` shim into `[node.exe, cli.js]` so spawning can
 * use `shell: false` with zero `EINVAL` or console popup risk.
 */
export function unwrapNpmCmdShim(
  cmdPath: string,
  options?: {
    readonly env?: NodeJS.ProcessEnv
    readonly homeDir?: string
    readonly nodePath?: string
    readonly execPath?: string
    readonly statFn?: (filePath: string) => BinaryStatLike
    readonly readFileFn?: (filePath: string) => string
  },
): { readonly nodeExe: string; readonly scriptPath: string } | null {
  const statFn = options?.statFn ?? defaultStat
  const readFileFn = options?.readFileFn ?? defaultReadFile
  const env = options?.env ?? process.env
  const home = options?.homeDir || getEnvCaseInsensitive(env, "USERPROFILE") || homedir()

  let content: string
  try {
    content = readFileFn(cmdPath)
  } catch {
    return null
  }

  if (!content || content.length > 64_000) return null
  if (!isPureNpmShimContent(content)) return null

  const cmdInvokeRe =
    /(?:^|[&\s])(?:"%_prog%"|"(?:%dp0%|%~dp0)[/\\]?node(?:\.exe)?"|node(?:\.exe)?)\s+"?(%dp0%|%~dp0)[/\\]?([^\r\n"]+)"?\s+%\*\s*$/im
  const match = cmdInvokeRe.exec(content)
  if (!match) return null

  const relScript = match[2]!.trim().replace(/\//g, "\\")
  if (!relScript) return null

  const lowerScript = relScript.toLowerCase()
  if (
    lowerScript.endsWith(".exe") ||
    lowerScript.endsWith(".cmd") ||
    lowerScript.endsWith(".bat") ||
    lowerScript.endsWith(".ps1")
  ) {
    return null
  }

  const cmdDir = win32Path.dirname(cmdPath)
  const scriptPath = win32Path.resolve(cmdDir, relScript)
  if (!isRegularFile(scriptPath, statFn)) {
    return null
  }

  const nodeExe = findNodeExecutableWin32(cmdDir, env, home, options, statFn)
  if (!nodeExe) {
    return null
  }

  return { nodeExe, scriptPath }
}

function classifyWin32Binary(
  filePath: string,
  env: NodeJS.ProcessEnv,
  home: string,
  options: ResolveClaudeBinaryOptions | undefined,
  statFn: (p: string) => BinaryStatLike,
): ResolvedClaudeBinary {
  const ext = win32Path.extname(filePath).toLowerCase()
  if (ext === ".cmd" || ext === ".bat") {
    const unwrapped = unwrapNpmCmdShim(filePath, {
      env,
      homeDir: home,
      nodePath: options?.nodePath,
      execPath: options?.execPath,
      statFn,
      readFileFn: options?.readFileFn,
    })
    if (unwrapped) {
      return {
        command: unwrapped.nodeExe,
        prefixArgs: [unwrapped.scriptPath],
        kind: "cmd-unwrapped",
        resolvedPath: filePath,
      }
    }
    const comSpec = getEnvCaseInsensitive(env, "ComSpec") || "cmd.exe"
    return {
      command: comSpec,
      prefixArgs: ["/d", "/s", "/c", filePath],
      kind: "cmd-shell",
      resolvedPath: filePath,
    }
  }

  return {
    command: filePath,
    prefixArgs: [],
    kind: "exe",
    resolvedPath: filePath,
  }
}

function resolveWin32Candidates(
  commandName: string,
  env: NodeJS.ProcessEnv,
  home: string,
  includeFallbacks: boolean,
): string[] {
  const exts = buildWin32Extensions(env)
  const hasExplicitExt = win32Path.extname(commandName).length > 0
  const candidates: string[] = []
  const seen = new Set<string>()
  const push = (p: string) => {
    const normalized = win32Path.normalize(p)
    const key = normalized.toLowerCase()
    if (seen.has(key)) return
    seen.add(key)
    candidates.push(normalized)
  }

  for (const dir of splitPathEnv(getEnvCaseInsensitive(env, "PATH"), "win32")) {
    if (hasExplicitExt) {
      push(win32Path.join(dir, commandName))
    } else {
      for (const ext of exts) {
        push(win32Path.join(dir, `${commandName}${ext}`))
      }
    }
  }

  if (includeFallbacks) {
    const localAppData =
      getEnvCaseInsensitive(env, "LOCALAPPDATA") || win32Path.join(home, "AppData", "Local")
    const appData =
      getEnvCaseInsensitive(env, "APPDATA") || win32Path.join(home, "AppData", "Roaming")
    const scoopRoot = getEnvCaseInsensitive(env, "SCOOP") || win32Path.join(home, "scoop")

    push(win32Path.join(home, ".local", "bin", `${commandName}.exe`))
    push(win32Path.join(home, ".local", "bin", `${commandName}.cmd`))
    push(win32Path.join(localAppData, "Microsoft", "WinGet", "Links", `${commandName}.exe`))
    push(win32Path.join(localAppData, "Programs", "claude", `${commandName}.exe`))
    push(win32Path.join(localAppData, "Programs", "claude-code", `${commandName}.exe`))
    push(win32Path.join(appData, "npm", `${commandName}.cmd`))
    push(win32Path.join(scoopRoot, "shims", `${commandName}.exe`))
    push(win32Path.join(scoopRoot, "shims", `${commandName}.cmd`))
  }

  return candidates
}

function resolvePosixCandidates(
  commandName: string,
  platform: NodeJS.Platform,
  env: NodeJS.ProcessEnv,
  home: string,
  includeFallbacks: boolean,
): string[] {
  const candidates: string[] = []
  const seen = new Set<string>()
  const push = (p: string) => {
    const normalized = posixPath.normalize(p)
    if (seen.has(normalized)) return
    seen.add(normalized)
    candidates.push(normalized)
  }

  for (const dir of splitPathEnv(getEnvCaseInsensitive(env, "PATH"), platform)) {
    push(posixPath.join(dir, commandName))
  }

  if (includeFallbacks) {
    const voltaHome = getEnvCaseInsensitive(env, "VOLTA_HOME") || posixPath.join(home, ".volta")
    const asdfDir = getEnvCaseInsensitive(env, "ASDF_DATA_DIR") || posixPath.join(home, ".asdf")

    push(posixPath.join(home, ".local", "bin", commandName))
    if (platform === "darwin") {
      push(posixPath.join("/opt/homebrew/bin", commandName))
    }
    push(posixPath.join("/usr/local/bin", commandName))
    push(posixPath.join("/usr/bin", commandName))
    push(posixPath.join(home, ".claude", "local", commandName))
    push(posixPath.join(home, ".npm-global", "bin", commandName))
    push(posixPath.join(voltaHome, "bin", commandName))
    push(posixPath.join(asdfDir, "shims", commandName))
    if (platform === "linux") {
      push(posixPath.join("/snap/bin", commandName))
    }
  }

  return candidates
}

function isPathLikeOverride(value: string): boolean {
  return (
    value.includes("/") ||
    value.includes("\\") ||
    value.startsWith(".") ||
    value.startsWith("~") ||
    /^[a-zA-Z]:/.test(value)
  )
}

/**
 * Resolves the `claude` CLI binary across Windows, macOS, and Linux, unwrapping npm `.cmd`
 * shims directly to `[node.exe, cli.js]` so `shell: false` works without Windows `EINVAL`.
 */
export function resolveClaudeBinary(options?: ResolveClaudeBinaryOptions): ResolvedClaudeBinary {
  const env = options?.env ?? process.env
  const platform = options?.platform ?? process.platform
  const pathApi = platform === "win32" ? win32Path : posixPath
  const home =
    options?.homeDir ??
    (getEnvCaseInsensitive(env, platform === "win32" ? "USERPROFILE" : "HOME") ||
      getEnvCaseInsensitive(env, "HOME") ||
      homedir())
  const statFn = options?.statFn ?? defaultStat
  const hasCustomStatFn = Boolean(options?.statFn)

  const rawOverride =
    (typeof options?.claudePath === "string" && options.claudePath.trim()) ||
    getEnvCaseInsensitive(env, "CLAUDE_CODE_BIN")?.trim() ||
    ""

  if (rawOverride) {
    const expanded = expandOverrideHome(rawOverride, home, pathApi)
    if (isPathLikeOverride(rawOverride)) {
      const resolvedOverride = pathApi.resolve(expanded)
      if (platform === "win32") {
        const probePaths = pathApi.extname(resolvedOverride)
          ? [resolvedOverride]
          : buildWin32Extensions(env).map((ext) => `${resolvedOverride}${ext}`).concat(resolvedOverride)
        for (const p of probePaths) {
          if (isRegularFile(p, statFn)) {
            return classifyWin32Binary(p, env, home, options, statFn)
          }
        }
      } else if (isExecutablePosixFile(resolvedOverride, statFn, hasCustomStatFn)) {
        return {
          command: resolvedOverride,
          prefixArgs: [],
          kind: "posix-bin",
          resolvedPath: resolvedOverride,
        }
      }

      if (options?.requireExists) {
        throw new Error(`Claude binary not found at configured path: ${resolvedOverride}`)
      }
      return {
        command: resolvedOverride,
        prefixArgs: [],
        kind: "fallback",
        resolvedPath: null,
      }
    }

    // Bare command override (e.g. "claude-canary"): search PATH without generic claude fallbacks
    if (platform === "win32") {
      for (const candidate of resolveWin32Candidates(expanded, env, home, false)) {
        if (isRegularFile(candidate, statFn)) {
          return classifyWin32Binary(candidate, env, home, options, statFn)
        }
      }
    } else {
      for (const candidate of resolvePosixCandidates(expanded, platform, env, home, false)) {
        if (isExecutablePosixFile(candidate, statFn, hasCustomStatFn)) {
          return {
            command: candidate,
            prefixArgs: [],
            kind: "posix-bin",
            resolvedPath: candidate,
          }
        }
      }
    }

    if (options?.requireExists) {
      throw new Error(`Claude binary "${expanded}" was not found on PATH`)
    }
    return {
      command: expanded,
      prefixArgs: [],
      kind: "fallback",
      resolvedPath: null,
    }
  }

  if (platform === "win32") {
    const candidates = resolveWin32Candidates("claude", env, home, true)
    for (const candidate of candidates) {
      if (isRegularFile(candidate, statFn)) {
        return classifyWin32Binary(candidate, env, home, options, statFn)
      }
    }
    if (options?.requireExists) {
      throw new Error(
        `Claude CLI binary not found on PATH or standard Windows locations (${candidates.slice(0, 5).join(", ")})`,
      )
    }
  } else {
    const candidates = resolvePosixCandidates("claude", platform, env, home, true)
    for (const candidate of candidates) {
      if (isExecutablePosixFile(candidate, statFn, hasCustomStatFn)) {
        return {
          command: candidate,
          prefixArgs: [],
          kind: "posix-bin",
          resolvedPath: candidate,
        }
      }
    }
    if (options?.requireExists) {
      throw new Error(
        `Claude CLI binary not found on PATH or standard locations (${candidates.slice(0, 5).join(", ")})`,
      )
    }
  }

  return {
    command: "claude",
    prefixArgs: [],
    kind: "fallback",
    resolvedPath: null,
  }
}

function quoteCmdExeToken(value: string): string {
  if (value === "") return '""'
  // `,;=` also split arguments for cmd.exe / batch `%*`.
  if (/[\s"&|<>^()%!,;=]/.test(value)) {
    return `"${value.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, "$1$1")}"`
  }
  return value
}

/**
 * cmd.exe can't safely carry these at all: `"` ends quoting (so `&|<>` after it run as
 * commands), `%VAR%` and `!VAR!` expand to environment values even inside quotes, and newlines
 * end the command. Arguments through a `.cmd` wrapper are only flags, paths and IDs (the prompt
 * goes over stdin), so refuse instead of escaping.
 */
function assertNoCmdNewlines(values: readonly string[]): void {
  for (const val of values) {
    if (/[\r\n\0"%!]/.test(val)) {
      throw new Error(
        'Arguments containing ", %, !, newline or null characters cannot be passed safely to a Windows .cmd wrapper',
      )
    }
  }
}

/**
 * Spawns a resolved Claude binary with `windowsHide: true` and `shell: false`,
 * safely wrapping custom `.cmd` batches via `ComSpec /d /s /c` + `windowsVerbatimArguments: true`.
 */
export function spawnResolvedClaude(
  resolved: ResolvedClaudeBinary,
  args: readonly string[],
  spawnOptions: SpawnOptions = {},
  spawnFn: typeof childProcess.spawn = childProcess.spawn,
): ChildProcess {
  if (resolved.kind === "cmd-shell") {
    const targetCmd = resolved.resolvedPath ?? resolved.prefixArgs[3] ?? resolved.command
    assertNoCmdNewlines([targetCmd, ...args])
    const inner = [quoteCmdExeToken(targetCmd), ...args.map(quoteCmdExeToken)].join(" ")
    const cmdLine = `"${inner}"`
    return spawnFn(resolved.command, ["/d", "/s", "/c", cmdLine], {
      ...spawnOptions,
      shell: false,
      windowsHide: true,
      windowsVerbatimArguments: true,
    })
  }

  return spawnFn(resolved.command, [...resolved.prefixArgs, ...args], {
    ...spawnOptions,
    shell: false,
    windowsHide: true,
  })
}
