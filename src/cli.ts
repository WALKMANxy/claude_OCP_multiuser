import * as childProcess from "node:child_process"
import type { ChildProcess, SpawnOptions } from "node:child_process"
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from "node:fs"
import { homedir } from "node:os"
import { dirname, join, resolve } from "node:path"
import * as process from "node:process"
import { createInterface } from "node:readline/promises"
import { parseArgs, type ParseArgsConfig } from "node:util"
import {
  AuthLoginManager,
  DEFAULT_LOGIN_TIMEOUT_MS,
  buildClaudeAuthEnv,
  getProfileAuthStatus,
  type ClaudeProfileAuthInfo,
} from "./auth.js"
import {
  getEnvCaseInsensitive,
  resolveClaudeBinary,
  spawnResolvedClaude,
  type ResolvedClaudeBinary,
} from "./claude-binary.js"
import {
  DEFAULT_AUTO_COMPACT_WINDOW,
  RESERVED_PROFILE_SLUGS,
  addProfileToRegistry,
  deriveDefaultConfigDir,
  ensureSecureProfileDir,
  formatDefaultProfileName,
  removeProfileFromRegistry,
  resolveEffectiveProfiles,
  suggestProfileSlug,
  validateProfileConfigDir,
  validateProfileSlug,
  type ClaudeProfileMetadata,
} from "./registry.js"
import type { ClaudeProfileInfo, ClaudeUsageSummary } from "./rpc.js"
import { createClaudeUsageFetcher, type ClaudeUsageRunner } from "./usage.js"

export const SHIM_MANAGED_MARKER = "Managed by claude-opencode-multiuser"

const EXIT_OK = 0
const EXIT_FAIL = 1
const EXIT_USAGE = 2

const GLOBAL_VALUE_FLAGS = new Set(["--home", "--registry", "--claude-bin"])

export interface CliStream {
  write(chunk: string): unknown
}

export interface CliIo {
  readonly stdout?: CliStream
  readonly stderr?: CliStream
  readonly stdin?: NodeJS.ReadableStream & { readonly isTTY?: boolean }
  readonly isTTY?: boolean
  readonly prompt?: (question: string, defaultValue?: string) => Promise<string>
  readonly confirm?: (question: string, defaultYes?: boolean) => Promise<boolean>
  readonly env?: NodeJS.ProcessEnv
  readonly cwd?: string
  readonly platform?: NodeJS.Platform
  readonly homeDir?: string
  readonly spawnFn?: typeof childProcess.spawn
  readonly execFileFn?: typeof childProcess.execFile
  readonly usageRunner?: ClaudeUsageRunner
  readonly now?: () => number
  readonly version?: string
}

export interface RenderShimOptions {
  readonly slug?: string
  readonly configDir: string
  readonly claudeCommand?: string
  readonly claudePrefixArgs?: readonly string[]
  readonly autoCompactWindow?: number
}

export interface ResolveShimDirOptions {
  readonly homeDir?: string
  readonly env?: NodeJS.ProcessEnv
  readonly platform?: NodeJS.Platform
}

export interface InstallProfileShimOptions {
  readonly slug: string
  readonly configDir: string
  readonly shimDir?: string
  readonly claudePath?: string
  readonly resolvedBinary?: ResolvedClaudeBinary
  readonly autoCompactWindow?: number
  readonly force?: boolean
  readonly homeDir?: string
  readonly env?: NodeJS.ProcessEnv
  readonly platform?: NodeJS.Platform
}

export interface InstallProfileShimResult {
  readonly shimPath: string
  readonly shimDir: string
  readonly fileName: string
  readonly platform: NodeJS.Platform
  readonly overwritten: boolean
}

export interface RemoveProfileShimOptions {
  readonly slug: string
  readonly shimDir?: string
  readonly force?: boolean
  readonly homeDir?: string
  readonly env?: NodeJS.ProcessEnv
  readonly platform?: NodeJS.Platform
}

export interface RemoveProfileShimResult {
  readonly removed: boolean
  readonly shimPath: string
  readonly fileName: string
  readonly reason?: "not_found"
}

interface GlobalArgs {
  readonly homeDir: string
  readonly registryPath?: string
  readonly claudeBin?: string
  readonly json: boolean
  readonly help: boolean
  readonly version: boolean
}

interface CliContext {
  readonly stdout: CliStream
  readonly stderr: CliStream
  readonly stdin: NodeJS.ReadableStream & { readonly isTTY?: boolean }
  readonly isTTY: boolean
  readonly env: NodeJS.ProcessEnv
  readonly cwd: string
  readonly platform: NodeJS.Platform
  readonly io?: CliIo
}

const GLOBAL_OPTIONS = {
  home: { type: "string" },
  registry: { type: "string" },
  "claude-bin": { type: "string" },
  json: { type: "boolean" },
  help: { type: "boolean", short: "h" },
  version: { type: "boolean", short: "v" },
} as const

const SUBCOMMAND_OPTIONS: Record<string, NonNullable<ParseArgsConfig["options"]>> = {
  add: {
    ...GLOBAL_OPTIONS,
    name: { type: "string" },
    dir: { type: "string" },
    "auto-compact": { type: "string" },
    login: { type: "boolean" },
    "no-login": { type: "boolean" },
    "no-browser": { type: "boolean" },
    email: { type: "string" },
    sso: { type: "boolean" },
    shim: { type: "boolean" },
    "shim-dir": { type: "string" },
    force: { type: "boolean" },
  },
  login: {
    ...GLOBAL_OPTIONS,
    "no-browser": { type: "boolean" },
    email: { type: "string" },
    sso: { type: "boolean" },
    timeout: { type: "string" },
  },
  list: {
    ...GLOBAL_OPTIONS,
    "check-auth": { type: "boolean" },
  },
  status: {
    ...GLOBAL_OPTIONS,
    usage: { type: "boolean" },
    strict: { type: "boolean" },
  },
  remove: {
    ...GLOBAL_OPTIONS,
    yes: { type: "boolean", short: "y" },
    "delete-dir": { type: "boolean" },
    purge: { type: "boolean" },
    logout: { type: "boolean" },
    "remove-shim": { type: "boolean" },
    "shim-dir": { type: "string" },
    force: { type: "boolean" },
  },
  shim: {
    ...GLOBAL_OPTIONS,
    "shim-dir": { type: "string" },
    remove: { type: "boolean" },
    force: { type: "boolean" },
  },
  help: {
    ...GLOBAL_OPTIONS,
  },
}

const SUBCOMMAND_ALIASES: Readonly<Record<string, string>> = {
  rm: "remove",
  ls: "list",
}

function readPackageVersion(): string {
  try {
    const raw = readFileSync(new URL("../package.json", import.meta.url), "utf8")
    const parsed = JSON.parse(raw) as { version?: unknown }
    if (typeof parsed.version === "string" && parsed.version.trim()) {
      return parsed.version.trim()
    }
  } catch {
    // Fallback if package.json is unavailable in a standalone bundle copy
  }
  return "0.1.0"
}

function resolveUserPath(rawPath: string, baseHome: string, cwd: string): string {
  const trimmed = rawPath.trim()
  if (trimmed === "~") return resolve(baseHome)
  if (trimmed.startsWith("~/") || trimmed.startsWith("~\\")) {
    return resolve(baseHome, trimmed.slice(2))
  }
  return resolve(cwd, trimmed)
}

function resolveBaseHome(
  platform: NodeJS.Platform,
  env: NodeJS.ProcessEnv,
  ioHomeDir?: string,
): string {
  if (ioHomeDir?.trim()) return resolve(ioHomeDir)
  const envHome =
    platform === "win32"
      ? getEnvCaseInsensitive(env, "USERPROFILE") || getEnvCaseInsensitive(env, "HOME")
      : getEnvCaseInsensitive(env, "HOME")
  return resolve(envHome || homedir())
}

function isBuiltInTarget(rawSlug: string): boolean {
  const normalized = rawSlug.trim().toLowerCase()
  return (
    normalized === "claude" ||
    normalized === "claude-agent" ||
    normalized === "~/.claude" ||
    normalized === "~\\.claude" ||
    normalized === ".claude"
  )
}

function isValidationOrProtectedError(message: string): boolean {
  return (
    /reserved|profile id|already exists|cannot use or overlap|cannot be or contain|cannot overlap|not a directory|symbolic link|unsafe directory/i.test(
      message,
    )
  )
}

function writeOut(stream: CliStream, text: string): void {
  stream.write(text.endsWith("\n") ? text : `${text}\n`)
}

function writeJson(stream: CliStream, payload: unknown): void {
  stream.write(`${JSON.stringify(payload, null, 2)}\n`)
}

function emitError(ctx: CliContext, json: boolean, message: string): void {
  if (json) {
    writeJson(ctx.stderr, { ok: false, error: message })
  } else {
    writeOut(ctx.stderr, `Error: ${message}`)
  }
}

function parseTimeoutMs(raw: string | undefined): number {
  if (raw === undefined) return DEFAULT_LOGIN_TIMEOUT_MS
  const trimmed = raw.trim().toLowerCase()
  const match = /^(\d+(?:\.\d+)?)\s*(ms|s|m)?$/.exec(trimmed)
  if (!match) {
    throw new Error(`Invalid --timeout value "${raw}". Use seconds (e.g. 180) or ms/s/m suffix (e.g. 500ms, 3m).`)
  }
  const value = Number(match[1])
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`Invalid --timeout value "${raw}": must be positive.`)
  }
  const unit = match[2] ?? "s"
  const mult = unit === "ms" ? 1 : unit === "m" ? 60_000 : 1_000
  return Math.max(1, Math.round(value * mult))
}

function assertNoBatchControlChars(value: string, label: string): void {
  if (/[\r\n\0"]/.test(value)) {
    throw new Error(`${label} contains characters not allowed in a Windows .cmd shim: ${value}`)
  }
}

function escapeBatchPercent(value: string): string {
  return value.replace(/%/g, "%%")
}

function quotePosixShellArg(value: string): string {
  if (value.includes("\0")) {
    throw new Error(`Value contains null byte not allowed in POSIX shell shim: ${value}`)
  }
  return `'${value.replace(/'/g, "'\\''")}'`
}

/** Resolves the default user-local bin directory for terminal shims. */
export function resolveDefaultShimDir(options?: ResolveShimDirOptions): string {
  const platform = options?.platform ?? process.platform
  const env = options?.env ?? process.env
  const home = resolveBaseHome(platform, env, options?.homeDir)
  return join(home, ".local", "bin")
}

/** Returns the platform-appropriate shim executable filename (`claude-<slug>.cmd` or `claude-<slug>`). */
export function getProfileShimFileName(
  slug: string,
  platform: NodeJS.Platform = process.platform,
): string {
  const cleanSlug = slug.trim()
  return platform === "win32" ? `claude-${cleanSlug}.cmd` : `claude-${cleanSlug}`
}

/** Renders a Windows `.cmd` wrapper script with isolated `CLAUDE_CONFIG_DIR` and stripped API keys. */
export function renderWindowsShim(options: RenderShimOptions): string {
  const configDir = options.configDir.trim()
  if (!configDir) {
    throw new Error("configDir is required to render a Windows shim")
  }
  assertNoBatchControlChars(configDir, "configDir")

  const claudeCommand = options.claudeCommand?.trim() || "claude"
  assertNoBatchControlChars(claudeCommand, "claudeCommand")

  const prefixArgs = options.claudePrefixArgs ?? []
  for (const arg of prefixArgs) {
    assertNoBatchControlChars(arg, "claudePrefixArg")
  }

  const commentSuffix = options.slug?.trim() ? ` (profile: ${options.slug.trim()})` : ""
  const lines: string[] = [
    "@echo off",
    `@REM ${SHIM_MANAGED_MARKER}${commentSuffix}`,
    "setlocal",
    'set "ANTHROPIC_API_KEY="',
    'set "ANTHROPIC_AUTH_TOKEN="',
    'set "CLAUDE_CODE_OAUTH_TOKEN="',
    `set "CLAUDE_CONFIG_DIR=${escapeBatchPercent(configDir)}"`,
  ]

  if (
    typeof options.autoCompactWindow === "number" &&
    Number.isFinite(options.autoCompactWindow) &&
    options.autoCompactWindow > 0
  ) {
    lines.push(
      `set "CLAUDE_CODE_AUTO_COMPACT_WINDOW=${Math.round(options.autoCompactWindow)}"`,
    )
  }

  lines.push('set "DISABLE_TELEMETRY=1"', 'set "DISABLE_ERROR_REPORTING=1"')

  if (prefixArgs.length > 0) {
    const quotedArgs = prefixArgs.map((a) => `"${escapeBatchPercent(a)}"`).join(" ")
    lines.push(`"${escapeBatchPercent(claudeCommand)}" ${quotedArgs} %*`)
  } else {
    const lowerCmd = claudeCommand.toLowerCase()
    const needsCall =
      lowerCmd.endsWith(".cmd") ||
      lowerCmd.endsWith(".bat") ||
      (!claudeCommand.includes("\\") && !claudeCommand.includes("/"))
    const invoke = needsCall
      ? `call "${escapeBatchPercent(claudeCommand)}" %*`
      : `"${escapeBatchPercent(claudeCommand)}" %*`
    lines.push(invoke)
  }

  lines.push('set "CLAUDE_MULTIUSER_EXIT=%ERRORLEVEL%"', "endlocal & exit /b %CLAUDE_MULTIUSER_EXIT%")
  return `${lines.join("\r\n")}\r\n`
}

/** Renders a POSIX `#!/bin/sh` wrapper script with isolated `CLAUDE_CONFIG_DIR` and unset API keys. */
export function renderPosixShim(options: RenderShimOptions): string {
  const configDir = options.configDir.trim()
  if (!configDir) {
    throw new Error("configDir is required to render a POSIX shim")
  }

  const claudeCommand = options.claudeCommand?.trim() || "claude"
  const prefixArgs = options.claudePrefixArgs ?? []
  const commentSuffix = options.slug?.trim() ? ` (profile: ${options.slug.trim()})` : ""

  const lines: string[] = [
    "#!/bin/sh",
    `# ${SHIM_MANAGED_MARKER}${commentSuffix}`,
    "unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN CLAUDE_CODE_OAUTH_TOKEN",
    `export CLAUDE_CONFIG_DIR=${quotePosixShellArg(configDir)}`,
  ]

  if (
    typeof options.autoCompactWindow === "number" &&
    Number.isFinite(options.autoCompactWindow) &&
    options.autoCompactWindow > 0
  ) {
    lines.push(
      `export CLAUDE_CODE_AUTO_COMPACT_WINDOW=${quotePosixShellArg(String(Math.round(options.autoCompactWindow)))}`,
    )
  }

  lines.push(
    "export DISABLE_TELEMETRY='1'",
    "export DISABLE_ERROR_REPORTING='1'",
    `exec ${[claudeCommand, ...prefixArgs].map(quotePosixShellArg).join(" ")} "$@"`,
  )

  return `${lines.join("\n")}\n`
}

function assertValidShimSlug(rawSlug: string): string {
  const trimmed = rawSlug.trim()
  if (isBuiltInTarget(trimmed) || RESERVED_PROFILE_SLUGS.has(trimmed.toLowerCase())) {
    throw new Error(
      `Profile ID "${trimmed}" is reserved; built-in "claude-agent" (~/.claude) cannot be modified.`,
    )
  }
  const valid = validateProfileSlug(trimmed)
  if (!valid.ok) {
    throw new Error(valid.error)
  }
  return valid.id
}

function inspectExistingShimTarget(shimPath: string): {
  readonly exists: boolean
  readonly isManaged: boolean
} {
  let lst
  try {
    lst = lstatSync(shimPath)
  } catch (err: any) {
    if (err?.code === "ENOENT") {
      return { exists: false, isManaged: false }
    }
    throw err
  }

  if (lst.isDirectory()) {
    throw new Error(`Shim path is a directory, not a file: ${shimPath}`)
  }

  const content = readFileSync(shimPath, "utf8")
  return {
    exists: true,
    isManaged: content.includes(SHIM_MANAGED_MARKER),
  }
}

/**
 * Installs a per-profile terminal shim (`claude-<slug>.cmd` on Windows, `0o755` `claude-<slug>` on POSIX)
 * protected by the `Managed by claude-opencode-multiuser` marker unless `force: true`.
 */
export function installProfileShim(options: InstallProfileShimOptions): InstallProfileShimResult {
  const platform = options.platform ?? process.platform
  const env = options.env ?? process.env
  const home = resolveBaseHome(platform, env, options.homeDir)
  const slug = assertValidShimSlug(options.slug)

  const shimDir = options.shimDir?.trim()
    ? resolveUserPath(options.shimDir, home, process.cwd())
    : resolveDefaultShimDir({ homeDir: home, env, platform })
  const fileName = getProfileShimFileName(slug, platform)
  const shimPath = join(shimDir, fileName)

  const existing = inspectExistingShimTarget(shimPath)
  if (existing.exists && !existing.isManaged && !options.force) {
    throw new Error(
      `Refusing to overwrite unmanaged file at ${shimPath} (missing "${SHIM_MANAGED_MARKER}" marker). Re-run with --force to overwrite.`,
    )
  }

  const resolvedBinary =
    options.resolvedBinary ??
    resolveClaudeBinary({
      claudePath: options.claudePath,
      env,
      platform,
      homeDir: home,
    })

  const isCmdShell = resolvedBinary.kind === "cmd-shell" && Boolean(resolvedBinary.resolvedPath)
  const claudeCommand = isCmdShell
    ? resolvedBinary.resolvedPath!
    : resolvedBinary.resolvedPath
      ? resolvedBinary.command
      : options.claudePath?.trim() || "claude"
  const claudePrefixArgs = isCmdShell
    ? []
    : resolvedBinary.resolvedPath
      ? resolvedBinary.prefixArgs
      : []

  const content =
    platform === "win32"
      ? renderWindowsShim({
          slug,
          configDir: options.configDir,
          claudeCommand,
          claudePrefixArgs,
          autoCompactWindow: options.autoCompactWindow,
        })
      : renderPosixShim({
          slug,
          configDir: options.configDir,
          claudeCommand,
          claudePrefixArgs,
          autoCompactWindow: options.autoCompactWindow,
        })

  mkdirSync(shimDir, { recursive: true })
  writeFileSync(shimPath, content, "utf8")
  if (platform !== "win32" || process.platform !== "win32") {
    try {
      chmodSync(shimPath, 0o755)
    } catch {
      // Ignore chmod failures on filesystems that disallow POSIX mode bits
    }
  }

  return {
    shimPath,
    shimDir,
    fileName,
    platform,
    overwritten: existing.exists,
  }
}

/** Removes a managed per-profile terminal shim unless unmanaged without `force: true`. */
export function removeProfileShim(options: RemoveProfileShimOptions): RemoveProfileShimResult {
  const platform = options.platform ?? process.platform
  const env = options.env ?? process.env
  const home = resolveBaseHome(platform, env, options.homeDir)
  const slug = assertValidShimSlug(options.slug)

  const shimDir = options.shimDir?.trim()
    ? resolveUserPath(options.shimDir, home, process.cwd())
    : resolveDefaultShimDir({ homeDir: home, env, platform })
  const fileName = getProfileShimFileName(slug, platform)
  const shimPath = join(shimDir, fileName)

  const existing = inspectExistingShimTarget(shimPath)
  if (!existing.exists) {
    return {
      removed: false,
      shimPath,
      fileName,
      reason: "not_found",
    }
  }

  if (!existing.isManaged && !options.force) {
    throw new Error(
      `Refusing to remove unmanaged file at ${shimPath} (missing "${SHIM_MANAGED_MARKER}" marker). Re-run with --force to remove.`,
    )
  }

  unlinkSync(shimPath)
  return {
    removed: true,
    shimPath,
    fileName,
  }
}

function isDirOnPath(targetDir: string, env: NodeJS.ProcessEnv, platform: NodeJS.Platform): boolean {
  const pathVal = getEnvCaseInsensitive(env, "PATH")
  if (!pathVal) return false
  const delim = platform === "win32" ? ";" : ":"
  const normalizedTarget = resolve(targetDir)
  const cmpTarget = platform === "win32" ? normalizedTarget.toLowerCase() : normalizedTarget
  return pathVal
    .split(delim)
    .map((entry) => entry.trim().replace(/^"(.*)"$/, "$1"))
    .filter(Boolean)
    .some((entry) => {
      const resolved = resolve(entry)
      return (platform === "win32" ? resolved.toLowerCase() : resolved) === cmpTarget
    })
}

function renderGlobalHelp(version: string): string {
  return [
    `claude-multiuser v${version} — Manage isolated Claude Code CLI profiles for OpenCode & terminals`,
    "",
    "Usage:",
    "  claude-multiuser <command> [options]",
    "",
    "Commands:",
    "  add [slug]      Create a new isolated Claude profile (interactive TTY wizard if slug omitted)",
    "  login [slug]    Sign in to a Claude profile via interactive CLI (desktop & headless SSH)",
    "  list            List all configured/discovered profiles (aliases: ls)",
    "  status [slug]   Check authentication status, Claude binary path, and optional usage",
    "  remove [slug]   Remove a profile from OpenCode registry (alias: rm)",
    "  shim <slug>     Install or remove a terminal wrapper (claude-<slug> / claude-<slug>.cmd)",
    "",
    "Global Options:",
    "  --home <dir>         Override user home directory",
    "  --registry <path>    Override claude-multiuser.json registry path",
    "  --claude-bin <path>  Override Claude Code CLI binary path",
    "  --json               Output machine-readable JSON",
    "  -h, --help           Show help",
    "  -v, --version        Show version",
    "",
    'Built-in "claude-agent" (~/.claude) is never modified.',
  ].join("\n")
}

function renderCommandHelp(command: string): string {
  switch (command) {
    case "add":
      return [
        "Usage: claude-multiuser add [slug] [options]",
        "",
        "Creates an isolated Claude Code profile in claude-multiuser.json.",
        "When [slug] is omitted in an interactive TTY, launches guided prompts.",
        "",
        "Options:",
        "  --name <name>           Display name (defaults to formatted slug)",
        "  --dir <path>            Config directory (defaults to ~/.claude-<slug> or ~/.claudeN)",
        "  --auto-compact <tokens> Override auto-compact window (default 400000)",
        "  --login / --no-login    Run claude auth login after creation",
        "  --no-browser            Print OAuth URL instead of auto-opening a browser during login",
        "  --email <email>         Pre-fill email during login",
        "  --sso                   Use SSO login",
        "  --shim                  Also install a claude-<slug> terminal shim",
        "  --shim-dir <dir>        Override shim output directory",
        "  --force                 Overwrite existing unmanaged shim file",
      ].join("\n")
    case "login":
      return [
        "Usage: claude-multiuser login [slug] [options]",
        "",
        "Runs isolated `claude auth login --claudeai` for the profile and verifies credentials.",
        "Works in desktop terminals and over headless SSH (copy URL + paste code).",
        "",
        "Options:",
        "  --no-browser            Hint Claude not to launch a local browser (BROWSER=false)",
        "  --email <email>         Pre-fill email address",
        "  --sso                   Sign in via SSO",
        "  --timeout <duration>    Timeout (seconds by default, or suffix e.g. 180s, 3m, 5000ms)",
      ].join("\n")
    case "list":
      return [
        "Usage: claude-multiuser list [options]",
        "",
        "Lists all effective Claude profiles (opencode.jsonc, registry, ~/.claudeN auto-discovery).",
        "",
        "Options:",
        "  --check-auth            Check live authentication status for each profile",
        "  --json                  Output JSON",
      ].join("\n")
    case "status":
      return [
        "Usage: claude-multiuser status [slug] [options]",
        "",
        "Inspects authentication status and resolved Claude CLI binary path.",
        "",
        "Options:",
        "  --usage                 Fetch live Quota & resets summary (claude -p /usage)",
        "  --strict                Exit with code 1 if any checked profile is not authenticated",
        "  --json                  Output JSON",
      ].join("\n")
    case "remove":
      return [
        "Usage: claude-multiuser remove [slug] [options]  (alias: rm)",
        "",
        "Removes a profile from claude-multiuser.json. Built-in ~/.claude is always refused.",
        "",
        "Options:",
        "  -y, --yes               Skip confirmation prompt (required in non-TTY)",
        "  --delete-dir, --purge   Also permanently delete the profile folder on disk",
        "  --logout                Run `claude auth logout` for the profile before removal",
        "  --remove-shim           Also remove the installed claude-<slug> terminal shim",
        "  --shim-dir <dir>        Override shim directory when removing shim",
        "  --force                 Force shim removal if unmanaged",
      ].join("\n")
    case "shim":
      return [
        "Usage: claude-multiuser shim <slug> [options]",
        "",
        "Creates `claude-<slug>.cmd` (Windows) or `claude-<slug>` (macOS/Linux, 0o755)",
        "that sets CLAUDE_CONFIG_DIR and strips API key env vars before exec'ing claude.",
        "",
        "Options:",
        "  --shim-dir <dir>        Target directory (default ~/.local/bin or %USERPROFILE%\\.local\\bin)",
        "  --remove                Remove the installed shim",
        "  --force                 Overwrite or remove an existing unmanaged file",
      ].join("\n")
    default:
      return renderGlobalHelp(readPackageVersion())
  }
}

function splitCommandAndRest(argv: readonly string[]): {
  readonly subcommand: string | null
  readonly rest: readonly string[]
} {
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!
    if (arg === "--") {
      return { subcommand: null, rest: argv }
    }
    if (GLOBAL_VALUE_FLAGS.has(arg)) {
      i += 1
      continue
    }
    if (arg.startsWith("-")) {
      continue
    }
    const canonical = SUBCOMMAND_ALIASES[arg] ?? arg
    return {
      subcommand: canonical,
      rest: [...argv.slice(0, i), ...argv.slice(i + 1)],
    }
  }
  return { subcommand: null, rest: argv }
}

function createPromptHelper(ctx: CliContext): {
  prompt: (question: string, defaultValue?: string) => Promise<string>
  confirm: (question: string, defaultYes?: boolean) => Promise<boolean>
  close: () => void
} {
  if (ctx.io?.prompt) {
    const customPrompt = ctx.io.prompt
    const promptFn = async (question: string, defaultValue?: string): Promise<string> => {
      const answer = await customPrompt(question, defaultValue)
      const trimmed = typeof answer === "string" ? answer.trim() : ""
      return trimmed || (defaultValue ?? "")
    }
    const confirmFn =
      ctx.io.confirm ??
      (async (question: string, defaultYes = false): Promise<boolean> => {
        const suffix = defaultYes ? " [Y/n]: " : " [y/N]: "
        const answer = (await customPrompt(`${question}${suffix}`, defaultYes ? "y" : "n"))
          .trim()
          .toLowerCase()
        if (!answer) return defaultYes
        return answer === "y" || answer === "yes"
      })
    return { prompt: promptFn, confirm: confirmFn, close: () => {} }
  }

  let rl: ReturnType<typeof createInterface> | undefined
  const getRl = () => {
    if (!rl) {
      rl = createInterface({
        input: ctx.stdin,
        output: ctx.stderr as unknown as NodeJS.WritableStream,
      })
    }
    return rl
  }

  const promptFn = async (question: string, defaultValue?: string): Promise<string> => {
    const suffix = defaultValue !== undefined ? ` [${defaultValue}]: ` : ": "
    const answer = await getRl().question(`${question}${suffix}`)
    const trimmed = answer.trim()
    return trimmed || (defaultValue ?? "")
  }

  const confirmFn =
    ctx.io?.confirm ??
    (async (question: string, defaultYes = false): Promise<boolean> => {
      const suffix = defaultYes ? " [Y/n]: " : " [y/N]: "
      const answer = (await getRl().question(`${question}${suffix}`)).trim().toLowerCase()
      if (!answer) return defaultYes
      return answer === "y" || answer === "yes"
    })

  return {
    prompt: promptFn,
    confirm: confirmFn,
    close: () => {
      try {
        rl?.close()
      } catch {}
    },
  }
}

function killLoginChild(
  proc: ChildProcess,
  platform: NodeJS.Platform,
  execFileFn: typeof childProcess.execFile,
): void {
  if (!proc.pid) return
  if (proc.exitCode !== null || proc.signalCode !== null) return
  if (platform === "win32") {
    execFileFn("taskkill", ["/PID", String(proc.pid), "/T", "/F"], { windowsHide: true }, () => {})
    return
  }
  try {
    proc.kill("SIGTERM")
  } catch {}
  const timer = setTimeout(() => {
    if (proc.exitCode === null && proc.signalCode === null) {
      try {
        proc.kill("SIGKILL")
      } catch {}
    }
  }, 1500)
  timer.unref?.()
}

interface LoginExecutionResult {
  readonly ok: boolean
  readonly exitCode: number
  readonly auth?: ClaudeProfileAuthInfo
  readonly authUrl?: string | null
  readonly message: string
}

async function runProfileLoginFlow(
  ctx: CliContext,
  global: GlobalArgs,
  profile: ClaudeProfileInfo,
  opts: {
    readonly noBrowser: boolean
    readonly email?: string
    readonly sso: boolean
    readonly timeoutMs: number
    readonly effectiveClaudePath?: string
  },
): Promise<LoginExecutionResult> {
  ensureSecureProfileDir(profile.configDir)

  const resolved = resolveClaudeBinary({
    claudePath: opts.effectiveClaudePath,
    env: ctx.env,
    platform: ctx.platform,
    homeDir: global.homeDir,
  })

  if (!ctx.io?.spawnFn && resolved.resolvedPath === null) {
    return {
      ok: false,
      exitCode: EXIT_FAIL,
      message:
        "Claude Code CLI binary (`claude`) was not found on PATH or standard install locations. Install Claude Code CLI or pass --claude-bin <path>.",
    }
  }

  const loginEnv = buildClaudeAuthEnv(profile.configDir, ctx.env, {
    autoCompactWindow: profile.autoCompactWindow,
  })
  if (opts.noBrowser) {
    loginEnv.BROWSER = "false"
  }

  if (ctx.isTTY) {
    const loginArgs = ["auth", "login", "--claudeai"]
    if (opts.email?.trim()) {
      loginArgs.push("--email", opts.email.trim())
    }
    if (opts.sso) {
      loginArgs.push("--sso")
    }

    if (!global.json) {
      writeOut(
        ctx.stderr,
        `Signing in to "${profile.name}" (${profile.id}) [CLAUDE_CONFIG_DIR=${profile.configDir}]...`,
      )
      if (opts.noBrowser) {
        writeOut(
          ctx.stderr,
          "No-browser mode: copy the URL printed below into any browser and paste the verification code here.",
        )
      }
    }

    const execFileFn = ctx.io?.execFileFn ?? childProcess.execFile
    const runResult = await new Promise<{ code: number | null; error?: string; timedOut?: boolean }>(
      (resolvePromise) => {
        let child: ChildProcess
        try {
          child = spawnResolvedClaude(
            resolved,
            loginArgs,
            {
              cwd: ctx.cwd,
              env: loginEnv,
              stdio: "inherit",
            },
            ctx.io?.spawnFn,
          )
        } catch (err) {
          resolvePromise({
            code: 1,
            error: err instanceof Error ? err.message : String(err),
          })
          return
        }

        let settled = false
        const timer = setTimeout(() => {
          if (settled) return
          settled = true
          killLoginChild(child, ctx.platform, execFileFn)
          resolvePromise({
            code: 1,
            timedOut: true,
            error: `Claude sign-in timed out after ${Math.round(opts.timeoutMs / 1000)}s`,
          })
        }, opts.timeoutMs)

        child.on("error", (err) => {
          if (settled) return
          settled = true
          clearTimeout(timer)
          resolvePromise({
            code: 1,
            error: err instanceof Error ? err.message : String(err),
          })
        })

        child.on("close", (code) => {
          if (settled) return
          settled = true
          clearTimeout(timer)
          resolvePromise({ code })
        })
      },
    )

    if (runResult.error || runResult.code !== 0) {
      return {
        ok: false,
        exitCode: EXIT_FAIL,
        message: runResult.error || `claude auth login exited with code ${runResult.code ?? "null"}`,
      }
    }

    const auth = await getProfileAuthStatus(profile, {
      cwd: ctx.cwd,
      env: ctx.env,
      claudePath: opts.effectiveClaudePath,
      platform: ctx.platform,
      homeDir: global.homeDir,
      resolvedBinary: ctx.io?.spawnFn ? undefined : resolved,
      spawnFn: ctx.io?.spawnFn,
      execFileFn: ctx.io?.execFileFn,
      now: ctx.io?.now,
    })

    if (auth.status !== "authenticated") {
      return {
        ok: false,
        exitCode: EXIT_FAIL,
        auth,
        message:
          auth.message ||
          `claude auth login exited 0, but profile "${profile.id}" status is ${auth.status}`,
      }
    }

    return {
      ok: true,
      exitCode: EXIT_OK,
      auth,
      message: auth.accountEmail
        ? `Signed in to "${profile.name}" (${profile.id}) as ${auth.accountEmail}`
        : `Signed in to "${profile.name}" (${profile.id})`,
    }
  }

  // Non-TTY flow: orchestrate via AuthLoginManager so URL/code/tty_required are surfaced cleanly
  let printedUrl: string | null = null
  let codePromptPending = false
  const prompter = ctx.io?.prompt ? createPromptHelper(ctx) : undefined
  const manager = new AuthLoginManager({
    cwd: ctx.cwd,
    env: loginEnv,
    claudePath: opts.effectiveClaudePath,
    platform: ctx.platform,
    homeDir: global.homeDir,
    timeoutMs: opts.timeoutMs,
    now: ctx.io?.now,
    spawnFn: ctx.io?.spawnFn,
    execFileFn: ctx.io?.execFileFn,
    resolvedBinary: ctx.io?.spawnFn ? undefined : resolved,
  })

  try {
    const job = manager.startLogin({
      profile,
      email: opts.email,
      sso: opts.sso,
      timeoutMs: opts.timeoutMs,
      onProgress: (ev) => {
        if (ev.authUrl && ev.authUrl !== printedUrl) {
          printedUrl = ev.authUrl
          if (!global.json) {
            writeOut(ctx.stderr, `Open this URL in your browser to sign in:\n  ${ev.authUrl}`)
          }
        }
        if (ev.status === "awaiting_code" && ev.needsCode && !codePromptPending && prompter) {
          codePromptPending = true
          void prompter
            .prompt("Paste authorization code")
            .then((code) => {
              if (code.trim()) {
                job.submitCode(code)
              }
            })
            .catch(() => {})
        }
      },
    })

    const final = await job.completion
    if (final.status === "succeeded") {
      return {
        ok: true,
        exitCode: EXIT_OK,
        auth: final.authInfo,
        authUrl: final.authUrl,
        message: final.authInfo?.accountEmail
          ? `Signed in to "${profile.name}" (${profile.id}) as ${final.authInfo.accountEmail}`
          : `Signed in to "${profile.name}" (${profile.id})`,
      }
    }

    return {
      ok: false,
      exitCode: EXIT_FAIL,
      auth: final.authInfo,
      authUrl: final.authUrl,
      message: final.message || `Sign-in failed (${final.status})`,
    }
  } finally {
    prompter?.close()
    manager.disposeAll()
  }
}

async function runLogoutBestEffort(
  ctx: CliContext,
  global: GlobalArgs,
  profile: ClaudeProfileInfo,
  effectiveClaudePath?: string,
): Promise<{ readonly attempted: boolean; readonly ok: boolean; readonly message?: string }> {
  if (!existsSync(profile.configDir)) {
    return { attempted: false, ok: true }
  }

  const resolved = resolveClaudeBinary({
    claudePath: effectiveClaudePath,
    env: ctx.env,
    platform: ctx.platform,
    homeDir: global.homeDir,
  })
  if (!ctx.io?.spawnFn && resolved.resolvedPath === null) {
    return { attempted: false, ok: false, message: "Claude binary not found for logout" }
  }

  const env = buildClaudeAuthEnv(profile.configDir, ctx.env)
  const execFileFn = ctx.io?.execFileFn ?? childProcess.execFile

  return new Promise((resolvePromise) => {
    let child: ChildProcess
    try {
      child = spawnResolvedClaude(
        resolved,
        ["auth", "logout"],
        {
          cwd: ctx.cwd,
          env,
          stdio: ["ignore", "pipe", "pipe"],
          windowsHide: true,
        },
        ctx.io?.spawnFn,
      )
    } catch (err) {
      resolvePromise({
        attempted: true,
        ok: false,
        message: err instanceof Error ? err.message : String(err),
      })
      return
    }

    let stderr = ""
    let settled = false
    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      killLoginChild(child, ctx.platform, execFileFn)
      resolvePromise({ attempted: true, ok: false, message: "claude auth logout timed out" })
    }, 10_000)

    child.stderr?.on("data", (chunk: Buffer | string) => {
      stderr += typeof chunk === "string" ? chunk : chunk.toString("utf8")
    })
    child.on("error", (err) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolvePromise({
        attempted: true,
        ok: false,
        message: err instanceof Error ? err.message : String(err),
      })
    })
    child.on("close", (code) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolvePromise({
        attempted: true,
        ok: code === 0,
        ...(code !== 0 && stderr.trim() ? { message: stderr.trim() } : {}),
      })
    })
  })
}

async function handleAdd(
  ctx: CliContext,
  global: GlobalArgs,
  values: Record<string, unknown>,
  positionals: readonly string[],
  tokens: ReadonlyArray<{ readonly kind: string; readonly name?: string }>,
): Promise<number> {
  if (positionals.length > 1) {
    emitError(ctx, global.json, `Unexpected extra arguments: ${positionals.slice(1).join(" ")}`)
    return EXIT_USAGE
  }

  const effective = resolveEffectiveProfiles({
    homeDir: global.homeDir,
    env: ctx.env,
    registryPath: global.registryPath,
    platform: ctx.platform,
  })
  const effectiveClaudePath = global.claudeBin ?? effective.registry.claudePath

  let explicitLogin: boolean | undefined
  for (const tok of tokens) {
    if (tok.kind === "option") {
      if (tok.name === "login") explicitLogin = true
      else if (tok.name === "no-login") explicitLogin = false
    }
  }

  const rawAutoCompact = values["auto-compact"] as string | undefined
  let autoCompactWindow: number | undefined
  if (rawAutoCompact !== undefined) {
    const n = Number(rawAutoCompact)
    if (!Number.isFinite(n) || n <= 0) {
      emitError(ctx, global.json, `Invalid --auto-compact value "${rawAutoCompact}": expected positive integer.`)
      return EXIT_USAGE
    }
    autoCompactWindow = Math.round(n)
  }

  let slug = positionals[0]?.trim() ?? ""
  let displayName = typeof values.name === "string" ? values.name.trim() : ""
  let configDir =
    typeof values.dir === "string" && values.dir.trim()
      ? resolveUserPath(values.dir, global.homeDir, ctx.cwd)
      : ""
  let wantLogin = explicitLogin
  let wantShim = Boolean(values.shim)
  const shimDir =
    typeof values["shim-dir"] === "string" && values["shim-dir"].trim()
      ? resolveUserPath(values["shim-dir"], global.homeDir, ctx.cwd)
      : undefined
  const force = Boolean(values.force)

  if (slug) {
    if (isBuiltInTarget(slug)) {
      emitError(
        ctx,
        global.json,
        `Profile ID "${slug}" is reserved; built-in "claude-agent" (~/.claude) is never modified.`,
      )
      return EXIT_USAGE
    }
    const slugRes = validateProfileSlug(slug)
    if (!slugRes.ok) {
      emitError(ctx, global.json, slugRes.error)
      return EXIT_USAGE
    }
    slug = slugRes.id
    if (!displayName) {
      displayName = formatDefaultProfileName(slug)
    }
    wantLogin = wantLogin ?? false
  } else {
    if (!ctx.isTTY) {
      emitError(
        ctx,
        global.json,
        "Missing profile slug in non-interactive mode. Usage: claude-multiuser add <slug> [options]",
      )
      return EXIT_USAGE
    }

    const prompter = createPromptHelper(ctx)
    try {
      if (!displayName) {
        displayName = (await prompter.prompt("Display name (e.g. Work, Claude 2)", "")).trim()
      }

      const existingIds = new Set(effective.profiles.map((p) => p.id))
      let defaultSlug = displayName ? suggestProfileSlug(displayName) : "claude2"
      if (!displayName) {
        let idx = 2
        while (existingIds.has(`claude${idx}`)) idx += 1
        defaultSlug = `claude${idx}`
      }

      while (true) {
        const enteredSlug = (await prompter.prompt("Profile ID (slug)", defaultSlug)).trim()
        if (isBuiltInTarget(enteredSlug)) {
          writeOut(
            ctx.stderr,
            `ID "${enteredSlug}" is reserved so built-in ~/.claude remains untouched.`,
          )
          continue
        }
        const check = validateProfileSlug(enteredSlug)
        if (!check.ok) {
          writeOut(ctx.stderr, check.error)
          continue
        }
        if (existingIds.has(check.id)) {
          writeOut(ctx.stderr, `Profile "${check.id}" already exists.`)
          continue
        }
        slug = check.id
        break
      }

      if (!displayName) {
        displayName = formatDefaultProfileName(slug)
      }

      if (!configDir) {
        const defaultDir = deriveDefaultConfigDir(slug, global.homeDir)
        while (true) {
          const rawDir = await prompter.prompt("Config directory", defaultDir)
          const resolvedDir = resolveUserPath(rawDir, global.homeDir, ctx.cwd)
          const dirCheck = validateProfileConfigDir(resolvedDir, {
            homeDir: global.homeDir,
            registryPath: effective.registryPath,
            existingDirs: effective.profiles,
            platform: ctx.platform,
          })
          if (!dirCheck.ok) {
            writeOut(ctx.stderr, dirCheck.error)
            continue
          }
          configDir = dirCheck.configDir
          break
        }
      }

      if (wantLogin === undefined) {
        wantLogin = await prompter.confirm("Sign in to Claude now?", true)
      }
      if (!values.shim) {
        wantShim = await prompter.confirm(`Install terminal shim command (claude-${slug})?`, false)
      }
    } finally {
      prompter.close()
    }
  }

  let added
  try {
    added = await addProfileToRegistry({
      name: displayName,
      id: slug,
      ...(configDir ? { configDir } : {}),
      ...(autoCompactWindow !== undefined ? { autoCompactWindow } : {}),
      homeDir: global.homeDir,
      env: ctx.env,
      registryPath: global.registryPath,
      platform: ctx.platform,
    })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    emitError(ctx, global.json, msg)
    return isValidationOrProtectedError(msg) ? EXIT_USAGE : EXIT_FAIL
  }

  let shimResult: InstallProfileShimResult | undefined
  if (wantShim) {
    try {
      shimResult = installProfileShim({
        slug: added.profile.id,
        configDir: added.profile.configDir,
        shimDir,
        claudePath: effectiveClaudePath,
        autoCompactWindow: added.profile.autoCompactWindow,
        force,
        homeDir: global.homeDir,
        env: ctx.env,
        platform: ctx.platform,
      })
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      emitError(ctx, global.json, `Profile added, but failed to install shim: ${msg}`)
      return EXIT_FAIL
    }
  }

  let loginResult: LoginExecutionResult | undefined
  if (wantLogin) {
    loginResult = await runProfileLoginFlow(ctx, global, added.profile, {
      noBrowser: Boolean(values["no-browser"]),
      email: typeof values.email === "string" ? values.email : undefined,
      sso: Boolean(values.sso),
      timeoutMs: DEFAULT_LOGIN_TIMEOUT_MS,
      effectiveClaudePath,
    })
  }

  if (global.json) {
    writeJson(ctx.stdout, {
      ok: loginResult ? loginResult.ok : true,
      profile: added.profile,
      registryPath: added.registryPath,
      ...(shimResult ? { shim: shimResult } : {}),
      ...(loginResult ? { login: loginResult } : {}),
    })
  } else {
    writeOut(ctx.stdout, `Added profile "${added.profile.name}" (${added.profile.id})`)
    writeOut(ctx.stdout, `  Config Dir:   ${added.profile.configDir}`)
    writeOut(ctx.stdout, `  Auto-Compact: ${added.profile.autoCompactWindow}`)
    writeOut(ctx.stdout, `  Registry:     ${added.registryPath}`)
    if (shimResult) {
      writeOut(ctx.stdout, `  Shim:         ${shimResult.shimPath}`)
      if (!isDirOnPath(shimResult.shimDir, ctx.env, ctx.platform)) {
        writeOut(
          ctx.stdout,
          `  Tip: Add ${shimResult.shimDir} to PATH to run "${shimResult.fileName}" directly.`,
        )
      }
    }
    if (loginResult) {
      writeOut(loginResult.ok ? ctx.stdout : ctx.stderr, `  Login:        ${loginResult.message}`)
    } else {
      writeOut(ctx.stdout, `  Next step:    claude-multiuser login ${added.profile.id}`)
    }
    writeOut(ctx.stdout, 'Note: Built-in "claude-agent" (~/.claude) was not modified.')
  }

  return loginResult && !loginResult.ok ? loginResult.exitCode : EXIT_OK
}

async function handleLogin(
  ctx: CliContext,
  global: GlobalArgs,
  values: Record<string, unknown>,
  positionals: readonly string[],
): Promise<number> {
  if (positionals.length > 1) {
    emitError(ctx, global.json, `Unexpected extra arguments: ${positionals.slice(1).join(" ")}`)
    return EXIT_USAGE
  }

  let timeoutMs: number
  try {
    timeoutMs = parseTimeoutMs(values.timeout as string | undefined)
  } catch (err) {
    emitError(ctx, global.json, err instanceof Error ? err.message : String(err))
    return EXIT_USAGE
  }

  const effective = resolveEffectiveProfiles({
    homeDir: global.homeDir,
    env: ctx.env,
    registryPath: global.registryPath,
    platform: ctx.platform,
  })
  const effectiveClaudePath = global.claudeBin ?? effective.registry.claudePath

  let targetSlug = positionals[0]?.trim() ?? ""
  if (targetSlug) {
    if (isBuiltInTarget(targetSlug)) {
      emitError(
        ctx,
        global.json,
        `Refusing to manage "${targetSlug}": built-in "claude-agent" (~/.claude) is untouched.`,
      )
      return EXIT_USAGE
    }
  } else {
    if (!ctx.isTTY) {
      emitError(ctx, global.json, "Missing profile slug. Usage: claude-multiuser login <slug>")
      return EXIT_USAGE
    }
    if (effective.profiles.length === 0) {
      emitError(ctx, global.json, "No profiles configured. Create one first with: claude-multiuser add")
      return EXIT_FAIL
    }
    if (effective.profiles.length === 1) {
      targetSlug = effective.profiles[0]!.id
    } else {
      const prompter = createPromptHelper(ctx)
      try {
        writeOut(ctx.stderr, "Select a Claude profile to sign in:")
        effective.profiles.forEach((p, idx) => {
          writeOut(ctx.stderr, `  ${idx + 1}. ${p.id} (${p.name}) — ${p.configDir}`)
        })
        const choice = await prompter.prompt("Profile ID or number", effective.profiles[0]!.id)
        const num = Number(choice)
        if (Number.isInteger(num) && num >= 1 && num <= effective.profiles.length) {
          targetSlug = effective.profiles[num - 1]!.id
        } else {
          targetSlug = choice.trim()
        }
      } finally {
        prompter.close()
      }
    }
  }

  const profile = effective.profiles.find((p) => p.id === targetSlug)
  if (!profile) {
    emitError(
      ctx,
      global.json,
      `Unknown Claude profile "${targetSlug}". Run "claude-multiuser list" or "claude-multiuser add ${targetSlug}".`,
    )
    return EXIT_FAIL
  }

  const res = await runProfileLoginFlow(ctx, global, profile, {
    noBrowser: Boolean(values["no-browser"]),
    email: typeof values.email === "string" ? values.email : undefined,
    sso: Boolean(values.sso),
    timeoutMs,
    effectiveClaudePath,
  })

  if (global.json) {
    writeJson(ctx.stdout, {
      ok: res.ok,
      profileId: profile.id,
      configDir: profile.configDir,
      message: res.message,
      ...(res.auth ? { auth: res.auth } : {}),
      ...(res.authUrl ? { authUrl: res.authUrl } : {}),
    })
  } else {
    writeOut(res.ok ? ctx.stdout : ctx.stderr, res.message)
  }

  return res.exitCode
}

function formatTable(headers: readonly string[], rows: ReadonlyArray<readonly string[]>): string[] {
  const widths = headers.map((h, i) =>
    Math.max(h.length, ...rows.map((r) => (r[i] ?? "").length)),
  )
  const formatRow = (cols: readonly string[]) =>
    cols.map((c, i) => c.padEnd(widths[i] ?? c.length)).join("  ").trimEnd()
  const sep = widths.map((w) => "-".repeat(w)).join("  ")
  return [formatRow(headers), sep, ...rows.map(formatRow)]
}

function formatAuthShort(
  auth: Pick<ClaudeProfileAuthInfo, "status" | "accountEmail" | "subscriptionType" | "message">,
): string {
  switch (auth.status) {
    case "authenticated": {
      const details = [auth.accountEmail, auth.subscriptionType].filter(Boolean).join(" · ")
      return details ? `authenticated (${details})` : "authenticated"
    }
    case "expired":
      return auth.accountEmail ? `expired (${auth.accountEmail})` : "expired"
    case "unauthenticated":
      return "unauthenticated"
    default:
      return auth.message ? `unknown (${auth.message})` : "unknown"
  }
}

async function handleList(
  ctx: CliContext,
  global: GlobalArgs,
  values: Record<string, unknown>,
  positionals: readonly string[],
): Promise<number> {
  if (positionals.length > 0) {
    emitError(ctx, global.json, `Unexpected arguments for list: ${positionals.join(" ")}`)
    return EXIT_USAGE
  }

  const checkAuth = Boolean(values["check-auth"])
  const effective = resolveEffectiveProfiles({
    homeDir: global.homeDir,
    env: ctx.env,
    registryPath: global.registryPath,
    platform: ctx.platform,
  })
  const effectiveClaudePath = global.claudeBin ?? effective.registry.claudePath

  let authById: Map<string, ClaudeProfileAuthInfo> | undefined
  if (checkAuth && effective.profiles.length > 0) {
    const resolved = resolveClaudeBinary({
      claudePath: effectiveClaudePath,
      env: ctx.env,
      platform: ctx.platform,
      homeDir: global.homeDir,
    })
    const entries = await Promise.all(
      effective.profiles.map(async (p) => {
        const auth = await getProfileAuthStatus(p, {
          cwd: ctx.cwd,
          env: ctx.env,
          claudePath: effectiveClaudePath,
          platform: ctx.platform,
          homeDir: global.homeDir,
          resolvedBinary: ctx.io?.spawnFn ? undefined : resolved,
          spawnFn: ctx.io?.spawnFn,
          execFileFn: ctx.io?.execFileFn,
          now: ctx.io?.now,
        })
        return [p.id, auth] as const
      }),
    )
    authById = new Map(entries)
  }

  const enriched = effective.profiles.map((p) => {
    const meta: ClaudeProfileMetadata = effective.metadataById[p.id] ?? {
      source: "custom",
      removable: true,
    }
    const auth = authById?.get(p.id)
    return {
      ...p,
      source: meta.source,
      removable: meta.removable,
      ...(auth ? { auth } : {}),
    }
  })

  if (global.json) {
    writeJson(ctx.stdout, {
      registryPath: effective.registryPath,
      untouchedBuiltIn: {
        id: "claude-agent",
        configDir: join(global.homeDir, ".claude"),
      },
      profiles: enriched,
    })
    return EXIT_OK
  }

  if (enriched.length === 0) {
    writeOut(ctx.stdout, "No multiuser Claude profiles configured.")
  } else {
    const headers = checkAuth
      ? ["ID", "Name", "Source", "Config Dir", "Auto-Compact", "Auth"]
      : ["ID", "Name", "Source", "Config Dir", "Auto-Compact"]
    const rows = enriched.map((p) => {
      const base = [
        p.id,
        p.name,
        p.source,
        p.configDir,
        String(p.autoCompactWindow),
      ]
      if (checkAuth) {
        base.push(p.auth ? formatAuthShort(p.auth) : "unknown")
      }
      return base
    })
    for (const line of formatTable(headers, rows)) {
      writeOut(ctx.stdout, line)
    }
  }

  writeOut(ctx.stdout, "")
  writeOut(ctx.stdout, `Registry: ${effective.registryPath}`)
  writeOut(
    ctx.stdout,
    `Note: Built-in "claude-agent" (${join(global.homeDir, ".claude")}) is untouched.`,
  )
  return EXIT_OK
}

function createResolvedUsageRunner(
  resolvedBinary: ResolvedClaudeBinary,
  timeoutMs: number,
  platform: NodeJS.Platform,
  execFileFn: typeof childProcess.execFile,
): ClaudeUsageRunner {
  return (input) =>
    new Promise((resolvePromise, reject) => {
      let child: ChildProcess
      try {
        child = spawnResolvedClaude(resolvedBinary, ["-p", "/usage", "--output-format", "json"], {
          cwd: input.cwd,
          env: input.env,
          stdio: ["ignore", "pipe", "pipe"],
          windowsHide: true,
        })
      } catch (err) {
        reject(err)
        return
      }

      let stdout = ""
      let stderr = ""
      let settled = false
      const timer = setTimeout(() => {
        if (settled) return
        settled = true
        killLoginChild(child, platform, execFileFn)
        reject(new Error(`claude /usage timed out after ${Math.round(timeoutMs / 1000)}s`))
      }, timeoutMs)

      child.stdout?.on("data", (chunk: Buffer | string) => {
        stdout += typeof chunk === "string" ? chunk : chunk.toString("utf8")
      })
      child.stderr?.on("data", (chunk: Buffer | string) => {
        stderr += typeof chunk === "string" ? chunk : chunk.toString("utf8")
      })
      child.on("error", (err) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        reject(err)
      })
      child.on("close", (code) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        resolvePromise({ stdout, stderr, code })
      })
    })
}

async function handleStatus(
  ctx: CliContext,
  global: GlobalArgs,
  values: Record<string, unknown>,
  positionals: readonly string[],
): Promise<number> {
  if (positionals.length > 1) {
    emitError(ctx, global.json, `Unexpected extra arguments: ${positionals.slice(1).join(" ")}`)
    return EXIT_USAGE
  }

  const slug = positionals[0]?.trim()
  if (slug && isBuiltInTarget(slug)) {
    emitError(
      ctx,
      global.json,
      `Refusing to inspect "${slug}": built-in "claude-agent" (~/.claude) is untouched by claude-multiuser.`,
    )
    return EXIT_USAGE
  }

  const wantUsage = Boolean(values.usage)
  const strict = Boolean(values.strict)
  const effective = resolveEffectiveProfiles({
    homeDir: global.homeDir,
    env: ctx.env,
    registryPath: global.registryPath,
    platform: ctx.platform,
  })
  const effectiveClaudePath = global.claudeBin ?? effective.registry.claudePath

  let targets: readonly ClaudeProfileInfo[]
  if (slug) {
    const match = effective.profiles.find((p) => p.id === slug)
    if (!match) {
      emitError(ctx, global.json, `Unknown Claude profile "${slug}".`)
      return EXIT_FAIL
    }
    targets = [match]
  } else {
    targets = effective.profiles
  }

  const resolvedBinary = resolveClaudeBinary({
    claudePath: effectiveClaudePath,
    env: ctx.env,
    platform: ctx.platform,
    homeDir: global.homeDir,
  })

  const usageFetcher = wantUsage
    ? createClaudeUsageFetcher({
        cwd: ctx.cwd,
        profiles: targets,
        ...(ctx.io?.usageRunner
          ? { runner: ctx.io.usageRunner }
          : ctx.io?.spawnFn
            ? { spawnFn: ctx.io.spawnFn }
            : {
                runner: createResolvedUsageRunner(
                  resolvedBinary,
                  20_000,
                  ctx.platform,
                  ctx.io?.execFileFn ?? childProcess.execFile,
                ),
              }),
        now: ctx.io?.now,
      })
    : undefined

  const results = await Promise.all(
    targets.map(async (profile) => {
      const auth = await getProfileAuthStatus(profile, {
        cwd: ctx.cwd,
        env: ctx.env,
        claudePath: effectiveClaudePath,
        platform: ctx.platform,
        homeDir: global.homeDir,
        resolvedBinary: ctx.io?.spawnFn ? undefined : resolvedBinary,
        spawnFn: ctx.io?.spawnFn,
        execFileFn: ctx.io?.execFileFn,
        now: ctx.io?.now,
      })

      let usage: ClaudeUsageSummary | undefined
      if (usageFetcher && (auth.status === "authenticated" || Boolean(ctx.io?.usageRunner))) {
        usage = await usageFetcher(profile.id, true)
      }

      const meta = effective.metadataById[profile.id]
      return {
        id: profile.id,
        name: profile.name,
        source: meta?.source ?? "custom",
        configDir: profile.configDir,
        autoCompactWindow: profile.autoCompactWindow,
        auth,
        ...(usage ? { usage } : {}),
      }
    }),
  )

  const allAuthenticated =
    results.length > 0 && results.every((r) => r.auth.status === "authenticated")

  if (global.json) {
    writeJson(ctx.stdout, {
      registryPath: effective.registryPath,
      claudeBinary: {
        command: resolvedBinary.command,
        resolvedPath: resolvedBinary.resolvedPath,
        kind: resolvedBinary.kind,
      },
      authenticated: allAuthenticated,
      profiles: results,
    })
  } else {
    const binDisplay = resolvedBinary.resolvedPath
      ? `${resolvedBinary.resolvedPath} (${resolvedBinary.kind})`
      : `${resolvedBinary.command} (not found on PATH)`
    writeOut(ctx.stdout, `Claude CLI: ${binDisplay}`)
    writeOut(ctx.stdout, `Registry:   ${effective.registryPath}`)
    writeOut(ctx.stdout, "")

    if (results.length === 0) {
      writeOut(ctx.stdout, "No multiuser Claude profiles configured.")
    } else {
      for (const item of results) {
        writeOut(
          ctx.stdout,
          `${item.id} (${item.name}) [${item.source}] — ${formatAuthShort(item.auth)}`,
        )
        writeOut(ctx.stdout, `  Config Dir: ${item.configDir}`)
        if (item.auth.credentialExpiresAt) {
          writeOut(ctx.stdout, `  Expires:    ${item.auth.credentialExpiresAt}`)
        }
        if (item.auth.message && item.auth.status !== "authenticated") {
          writeOut(ctx.stdout, `  Detail:     ${item.auth.message}`)
        }
        if (item.usage) {
          if (item.usage.error) {
            writeOut(ctx.stdout, `  Usage:      error: ${item.usage.error}`)
          } else {
            for (const b of item.usage.buckets) {
              writeOut(
                ctx.stdout,
                `  Usage:      ${b.label}: ${b.remainingPercent}% left (resets ${b.resetLabel})`,
              )
            }
            if (item.usage.activity.length > 0) {
              writeOut(
                ctx.stdout,
                `  Activity:   ${item.usage.activity.map((a) => `${a.window}: ${a.requests} req / ${a.sessions} sessions`).join(" · ")}`,
              )
            }
          }
        }
      }
    }
    writeOut(ctx.stdout, "")
    writeOut(
      ctx.stdout,
      `Note: Built-in "claude-agent" (${join(global.homeDir, ".claude")}) is untouched.`,
    )
  }

  if (strict && !allAuthenticated) {
    return EXIT_FAIL
  }
  return EXIT_OK
}

async function handleRemove(
  ctx: CliContext,
  global: GlobalArgs,
  values: Record<string, unknown>,
  positionals: readonly string[],
): Promise<number> {
  if (positionals.length > 1) {
    emitError(ctx, global.json, `Unexpected extra arguments: ${positionals.slice(1).join(" ")}`)
    return EXIT_USAGE
  }

  const effective = resolveEffectiveProfiles({
    homeDir: global.homeDir,
    env: ctx.env,
    registryPath: global.registryPath,
    platform: ctx.platform,
  })
  const effectiveClaudePath = global.claudeBin ?? effective.registry.claudePath

  let slug = positionals[0]?.trim() ?? ""
  if (!slug) {
    if (!ctx.isTTY) {
      emitError(
        ctx,
        global.json,
        "Missing profile slug. Usage: claude-multiuser remove <slug> --yes",
      )
      return EXIT_USAGE
    }
    const removableProfiles = effective.profiles.filter(
      (p) => effective.metadataById[p.id]?.removable !== false,
    )
    if (removableProfiles.length === 0) {
      emitError(ctx, global.json, "No removable Claude profiles found.")
      return EXIT_FAIL
    }
    const prompter = createPromptHelper(ctx)
    try {
      writeOut(ctx.stderr, "Removable Claude profiles:")
      removableProfiles.forEach((p, idx) => {
        writeOut(ctx.stderr, `  ${idx + 1}. ${p.id} (${p.name}) — ${p.configDir}`)
      })
      const choice = await prompter.prompt("Profile ID or number to remove")
      const num = Number(choice)
      if (Number.isInteger(num) && num >= 1 && num <= removableProfiles.length) {
        slug = removableProfiles[num - 1]!.id
      } else {
        slug = choice.trim()
      }
    } finally {
      prompter.close()
    }
  }

  if (isBuiltInTarget(slug) || RESERVED_PROFILE_SLUGS.has(slug.toLowerCase())) {
    emitError(
      ctx,
      global.json,
      `Refusing to remove "${slug}": built-in "claude-agent" (~/.claude) can never be removed.`,
    )
    return EXIT_USAGE
  }

  const profile = effective.profiles.find((p) => p.id === slug)
  const meta = effective.metadataById[slug]
  const regEntry = effective.registry.profiles.find((p) => p.id === slug)
  if (!profile && !regEntry) {
    emitError(ctx, global.json, `Unknown Claude profile "${slug}".`)
    return EXIT_FAIL
  }
  if (meta && !meta.removable) {
    emitError(
      ctx,
      global.json,
      `Profile "${slug}" is defined in opencode.jsonc and cannot be removed via CLI.`,
    )
    return EXIT_USAGE
  }

  const targetConfigDir = profile
    ? profile.configDir
    : resolveUserPath(regEntry!.configDir, global.homeDir, ctx.cwd)
  const targetName = profile?.name ?? regEntry?.name ?? formatDefaultProfileName(slug)
  const deleteConfigDir = Boolean(values["delete-dir"] || values.purge)
  const wantLogout = Boolean(values.logout)
  const wantRemoveShim = Boolean(values["remove-shim"])
  const yes = Boolean(values.yes)
  const shimDir =
    typeof values["shim-dir"] === "string" && values["shim-dir"].trim()
      ? resolveUserPath(values["shim-dir"], global.homeDir, ctx.cwd)
      : undefined
  const force = Boolean(values.force)

  if (!yes) {
    if (!ctx.isTTY) {
      emitError(
        ctx,
        global.json,
        `Confirmation required in non-interactive mode. Pass --yes (-y) to confirm removing "${slug}".`,
      )
      return EXIT_USAGE
    }
    const prompter = createPromptHelper(ctx)
    try {
      const promptMsg = deleteConfigDir
        ? `Remove profile "${targetName}" (${slug}) and PERMANENTLY DELETE ${targetConfigDir}?`
        : `Remove profile "${targetName}" (${slug}) from OpenCode registry?`
      const ok = await prompter.confirm(promptMsg, false)
      if (!ok) {
        if (global.json) {
          writeJson(ctx.stdout, { ok: false, cancelled: true, profileId: slug })
        } else {
          writeOut(ctx.stderr, "Removal cancelled.")
        }
        return EXIT_FAIL
      }
    } finally {
      prompter.close()
    }
  }

  let logoutResult: { readonly attempted: boolean; readonly ok: boolean; readonly message?: string } | undefined
  if (wantLogout) {
    logoutResult = await runLogoutBestEffort(
      ctx,
      global,
      {
        id: slug,
        name: targetName,
        configDir: targetConfigDir,
        autoCompactWindow: profile?.autoCompactWindow ?? DEFAULT_AUTO_COMPACT_WINDOW,
      },
      effectiveClaudePath,
    )
  }

  let removed
  try {
    removed = await removeProfileFromRegistry({
      profileId: slug,
      deleteConfigDir,
      homeDir: global.homeDir,
      env: ctx.env,
      registryPath: global.registryPath,
      platform: ctx.platform,
    })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    emitError(ctx, global.json, msg)
    return isValidationOrProtectedError(msg) ? EXIT_USAGE : EXIT_FAIL
  }

  let shimRemoveResult: RemoveProfileShimResult | undefined
  if (wantRemoveShim) {
    try {
      shimRemoveResult = removeProfileShim({
        slug,
        shimDir,
        force,
        homeDir: global.homeDir,
        env: ctx.env,
        platform: ctx.platform,
      })
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      emitError(ctx, global.json, `Profile removed, but failed to remove shim: ${msg}`)
      return EXIT_FAIL
    }
  }

  if (global.json) {
    writeJson(ctx.stdout, {
      ok: true,
      removedId: removed.removedId,
      deletedConfigDir: removed.deletedConfigDir,
      disabledAutoDiscovery: removed.disabledAutoDiscovery,
      registryPath: removed.registryPath,
      ...(logoutResult ? { logout: logoutResult } : {}),
      ...(shimRemoveResult ? { shim: shimRemoveResult } : {}),
    })
  } else {
    writeOut(ctx.stdout, `Removed profile "${removed.removedId}".`)
    if (removed.deletedConfigDir) {
      writeOut(ctx.stdout, `  Deleted folder: ${targetConfigDir}`)
    } else {
      writeOut(ctx.stdout, `  Kept folder:    ${targetConfigDir}`)
    }
    if (removed.disabledAutoDiscovery) {
      writeOut(ctx.stdout, `  Suppressed auto-discovery in ${removed.registryPath}`)
    }
    if (logoutResult?.attempted) {
      writeOut(
        ctx.stdout,
        logoutResult.ok
          ? "  Logged out of Claude credentials."
          : `  Logout warning: ${logoutResult.message ?? "failed"}`,
      )
    }
    if (shimRemoveResult) {
      writeOut(
        ctx.stdout,
        shimRemoveResult.removed
          ? `  Removed shim:   ${shimRemoveResult.shimPath}`
          : `  Shim not found: ${shimRemoveResult.shimPath}`,
      )
    }
    writeOut(ctx.stdout, 'Note: Built-in "claude-agent" (~/.claude) was not modified.')
  }

  return EXIT_OK
}

async function handleShim(
  ctx: CliContext,
  global: GlobalArgs,
  values: Record<string, unknown>,
  positionals: readonly string[],
): Promise<number> {
  if (positionals.length !== 1) {
    emitError(ctx, global.json, "Missing profile slug. Usage: claude-multiuser shim <slug> [options]")
    return EXIT_USAGE
  }

  const rawSlug = positionals[0]!.trim()
  if (isBuiltInTarget(rawSlug) || RESERVED_PROFILE_SLUGS.has(rawSlug.toLowerCase())) {
    emitError(
      ctx,
      global.json,
      `Refusing to create/remove shim for "${rawSlug}": built-in "claude-agent" (~/.claude) is untouched.`,
    )
    return EXIT_USAGE
  }

  const slugCheck = validateProfileSlug(rawSlug)
  if (!slugCheck.ok) {
    emitError(ctx, global.json, slugCheck.error)
    return EXIT_USAGE
  }
  const slug = slugCheck.id

  const remove = Boolean(values.remove)
  const force = Boolean(values.force)
  const shimDir =
    typeof values["shim-dir"] === "string" && values["shim-dir"].trim()
      ? resolveUserPath(values["shim-dir"], global.homeDir, ctx.cwd)
      : undefined

  if (remove) {
    try {
      const res = removeProfileShim({
        slug,
        shimDir,
        force,
        homeDir: global.homeDir,
        env: ctx.env,
        platform: ctx.platform,
      })
      if (global.json) {
        writeJson(ctx.stdout, { ok: true, action: "remove", ...res })
      } else {
        writeOut(
          ctx.stdout,
          res.removed
            ? `Removed terminal shim: ${res.shimPath}`
            : `No terminal shim found at ${res.shimPath}`,
        )
      }
      return EXIT_OK
    } catch (err) {
      emitError(ctx, global.json, err instanceof Error ? err.message : String(err))
      return EXIT_FAIL
    }
  }

  const effective = resolveEffectiveProfiles({
    homeDir: global.homeDir,
    env: ctx.env,
    registryPath: global.registryPath,
    platform: ctx.platform,
  })
  const profile = effective.profiles.find((p) => p.id === slug)
  if (!profile) {
    emitError(
      ctx,
      global.json,
      `Unknown Claude profile "${slug}". Create it first with: claude-multiuser add ${slug}`,
    )
    return EXIT_FAIL
  }

  const effectiveClaudePath = global.claudeBin ?? effective.registry.claudePath
  try {
    const res = installProfileShim({
      slug: profile.id,
      configDir: profile.configDir,
      shimDir,
      claudePath: effectiveClaudePath,
      autoCompactWindow: profile.autoCompactWindow,
      force,
      homeDir: global.homeDir,
      env: ctx.env,
      platform: ctx.platform,
    })

    if (global.json) {
      writeJson(ctx.stdout, {
        ok: true,
        action: "install",
        profileId: profile.id,
        configDir: profile.configDir,
        onPath: isDirOnPath(res.shimDir, ctx.env, ctx.platform),
        ...res,
      })
    } else {
      writeOut(ctx.stdout, `Installed terminal shim for "${profile.name}" (${profile.id}):`)
      writeOut(ctx.stdout, `  Path:       ${res.shimPath}`)
      writeOut(ctx.stdout, `  Config Dir: ${profile.configDir}`)
      if (!isDirOnPath(res.shimDir, ctx.env, ctx.platform)) {
        writeOut(
          ctx.stdout,
          `  Tip: Add ${res.shimDir} to PATH to run "${res.fileName}" directly.`,
        )
      }
    }
    return EXIT_OK
  } catch (err) {
    emitError(ctx, global.json, err instanceof Error ? err.message : String(err))
    return EXIT_FAIL
  }
}

/**
 * Main programmatic & CLI entrypoint for `claude-multiuser`.
 * Returns the numeric process exit code (`0` = success, `1` = operational error, `2` = usage/validation error).
 */
export async function runCli(argv: readonly string[], io?: CliIo): Promise<number> {
  const stdout: CliStream = io?.stdout ?? process.stdout
  const stderr: CliStream = io?.stderr ?? process.stderr
  const stdin = io?.stdin ?? (process.stdin as NodeJS.ReadableStream & { readonly isTTY?: boolean })
  const platform = io?.platform ?? process.platform
  const env = io?.env ?? process.env
  const cwd = io?.cwd ?? process.cwd()
  const isTTY = io?.isTTY ?? Boolean((stdin as { isTTY?: boolean })?.isTTY)
  const version = io?.version ?? readPackageVersion()

  const ctx: CliContext = {
    stdout,
    stderr,
    stdin,
    isTTY,
    env,
    cwd,
    platform,
    io,
  }

  const { subcommand, rest } = splitCommandAndRest(argv)

  if (!subcommand) {
    let parsed
    try {
      parsed = parseArgs({
        args: [...argv],
        options: GLOBAL_OPTIONS,
        strict: true,
        allowPositionals: true,
      })
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      const wantJson = argv.includes("--json")
      emitError(ctx, wantJson, msg)
      return EXIT_USAGE
    }

    if (parsed.values.version) {
      if (parsed.values.json) {
        writeJson(stdout, { version })
      } else {
        writeOut(stdout, version)
      }
      return EXIT_OK
    }

    writeOut(stdout, renderGlobalHelp(version))
    return EXIT_OK
  }

  if (subcommand === "help") {
    let parsedHelp
    try {
      parsedHelp = parseArgs({
        args: [...rest],
        options: GLOBAL_OPTIONS,
        strict: true,
        allowPositionals: true,
      })
    } catch (err) {
      emitError(ctx, rest.includes("--json"), err instanceof Error ? err.message : String(err))
      return EXIT_USAGE
    }
    const topicRaw = parsedHelp.positionals[0]
    const topic = topicRaw ? SUBCOMMAND_ALIASES[topicRaw] ?? topicRaw : undefined
    if (topic && !SUBCOMMAND_OPTIONS[topic]) {
      emitError(ctx, Boolean(parsedHelp.values.json), `Unknown command "${topicRaw}".`)
      return EXIT_USAGE
    }
    writeOut(stdout, topic ? renderCommandHelp(topic) : renderGlobalHelp(version))
    return EXIT_OK
  }

  const optionSchema = SUBCOMMAND_OPTIONS[subcommand]
  if (!optionSchema) {
    const wantJson = argv.includes("--json")
    emitError(ctx, wantJson, `Unknown command "${subcommand}". Run "claude-multiuser --help" for usage.`)
    return EXIT_USAGE
  }

  let parsed
  try {
    parsed = parseArgs({
      args: [...rest],
      options: optionSchema,
      strict: true,
      allowPositionals: true,
      tokens: true,
    })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    emitError(ctx, rest.includes("--json"), msg)
    return EXIT_USAGE
  }

  const rawValues = parsed.values as Record<string, unknown>
  const json = Boolean(rawValues.json)

  if (rawValues.version) {
    if (json) writeJson(stdout, { version })
    else writeOut(stdout, version)
    return EXIT_OK
  }

  if (rawValues.help) {
    writeOut(stdout, renderCommandHelp(subcommand))
    return EXIT_OK
  }

  const baseHome = resolveBaseHome(platform, env, io?.homeDir)
  const homeDir =
    typeof rawValues.home === "string" && rawValues.home.trim()
      ? resolveUserPath(rawValues.home, baseHome, cwd)
      : baseHome

  const registryPath =
    typeof rawValues.registry === "string" && rawValues.registry.trim()
      ? resolveUserPath(rawValues.registry, homeDir, cwd)
      : undefined

  const claudeBin =
    typeof rawValues["claude-bin"] === "string" && rawValues["claude-bin"].trim()
      ? rawValues["claude-bin"].trim()
      : undefined

  const globalArgs: GlobalArgs = {
    homeDir,
    registryPath,
    claudeBin,
    json,
    help: false,
    version: false,
  }

  switch (subcommand) {
    case "add":
      return handleAdd(
        ctx,
        globalArgs,
        rawValues,
        parsed.positionals,
        parsed.tokens as ReadonlyArray<{ readonly kind: string; readonly name?: string }>,
      )
    case "login":
      return handleLogin(ctx, globalArgs, rawValues, parsed.positionals)
    case "list":
      return handleList(ctx, globalArgs, rawValues, parsed.positionals)
    case "status":
      return handleStatus(ctx, globalArgs, rawValues, parsed.positionals)
    case "remove":
      return handleRemove(ctx, globalArgs, rawValues, parsed.positionals)
    case "shim":
      return handleShim(ctx, globalArgs, rawValues, parsed.positionals)
    default:
      emitError(ctx, json, `Unknown command "${subcommand}".`)
      return EXIT_USAGE
  }
}
