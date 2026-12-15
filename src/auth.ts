import * as childProcess from "node:child_process"
import type { ChildProcess } from "node:child_process"
import { existsSync } from "node:fs"
import {
  CLAUDE_FOREIGN_AUTH_ENV_KEYS,
  deleteEnvCaseInsensitive,
  resolveClaudeBinary,
  spawnResolvedClaude,
  type ResolvedClaudeBinary,
} from "./claude-binary.js"
import { redactSecrets } from "./debug-stream.js"
import { ensureSecureProfileDir } from "./registry.js"

export const DEFAULT_AUTH_STATUS_TIMEOUT_MS = 10_000
export const DEFAULT_AUTH_STATUS_TTL_MS = 30_000
export const DEFAULT_LOGIN_TIMEOUT_MS = 180_000

const STRIPPED_AUTH_ENV_KEYS = [
  ...CLAUDE_FOREIGN_AUTH_ENV_KEYS,
  "CLAUDE_CONFIG_DIR",
  "DISABLE_TELEMETRY",
  "DISABLE_ERROR_REPORTING",
] as const

const ANSI_ESCAPE_RE =
  /[\u001B\u009B][[\]()#;?]*(?:(?:(?:[a-zA-Z\d]*(?:;[-a-zA-Z\d/#&.:=?%@~_]*)*)?\u0007)|(?:(?:\d{1,4}(?:;\d{0,4})*)?[\dA-PR-TZcf-nq-uy=><~]))/g

const OAUTH_URL_RE = /https:\/\/[^\s"'<>)\]]+/gi
const CODE_PROMPT_RE =
  /(?:paste|enter)\s+(?:the\s+)?(?:auth(?:orization|entication)?\s+)?code\b[^\n]*[:>?]?|paste\s+code\s+here\b|(?:^|\n)\s*(?:code|verification code)\s*[:>]\s*$/im
const INK_TTY_ERROR_RE =
  /raw mode is not supported|setrawmode|stdin is not a tty|not a tty|err_tty_init_failed|requires a tty/i

export type ClaudeAuthStatus = "authenticated" | "unauthenticated" | "expired" | "unknown"

export interface AuthProfileTarget {
  readonly id: string
  readonly configDir: string
  readonly name?: string
}

export interface ClaudeProfileAuthInfo {
  readonly status: ClaudeAuthStatus
  readonly accountEmail: string | null
  readonly subscriptionType: string | null
  readonly credentialExpiresAt: string | null
  readonly checkedAt: number
  readonly message: string | null
}

export interface BuildClaudeAuthEnvOptions {
  readonly autoCompactWindow?: number
  readonly extraEnv?: NodeJS.ProcessEnv
}

export interface GetProfileAuthStatusOptions {
  readonly cwd?: string
  readonly env?: NodeJS.ProcessEnv
  readonly claudePath?: string
  readonly platform?: NodeJS.Platform
  readonly homeDir?: string
  readonly timeoutMs?: number
  readonly now?: () => number
  readonly spawnFn?: typeof childProcess.spawn
  readonly execFileFn?: typeof childProcess.execFile
  readonly resolvedBinary?: ResolvedClaudeBinary
  readonly existsFn?: (filePath: string) => boolean
}

export interface AuthStatusCacheOptions extends GetProfileAuthStatusOptions {
  readonly ttlMs?: number
}

export type LoginJobStatus =
  | "starting"
  | "awaiting_browser"
  | "awaiting_code"
  | "verifying"
  | "succeeded"
  | "failed"
  | "cancelled"
  | "tty_required"

export interface LoginProgressEvent {
  readonly jobId: string
  readonly profileId: string
  readonly status: LoginJobStatus
  readonly authUrl: string | null
  readonly needsCode: boolean
  readonly cliCommand: string
  readonly message: string | null
  readonly authInfo?: ClaudeProfileAuthInfo
}

export interface StartLoginInput {
  readonly profile: AuthProfileTarget
  readonly email?: string
  readonly sso?: boolean
  readonly noBrowser?: boolean
  readonly timeoutMs?: number
  readonly onProgress?: (event: LoginProgressEvent) => void
}

export interface LoginJob {
  readonly jobId: string
  readonly profileId: string
  readonly cliCommand: string
  readonly completion: Promise<LoginProgressEvent>
  getState(): LoginProgressEvent
  submitCode(code: string): void
  cancel(): void
}

export interface AuthLoginManagerOptions {
  readonly cwd?: string
  readonly env?: NodeJS.ProcessEnv
  readonly claudePath?: string
  readonly platform?: NodeJS.Platform
  readonly homeDir?: string
  readonly timeoutMs?: number
  readonly now?: () => number
  readonly spawnFn?: typeof childProcess.spawn
  readonly execFileFn?: typeof childProcess.execFile
  readonly resolvedBinary?: ResolvedClaudeBinary
  readonly onProgress?: (event: LoginProgressEvent) => void
  readonly onAuthVerified?: (
    profileId: string,
    authInfo: ClaudeProfileAuthInfo,
  ) => void | Promise<void>
  readonly checkAuthStatus?: (profile: AuthProfileTarget) => Promise<ClaudeProfileAuthInfo>
  readonly ptyAvailable?: boolean
}

/** Strips ANSI terminal escape codes and carriage returns from CLI output. */
export function stripAnsi(text: string): string {
  return text.replace(ANSI_ESCAPE_RE, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n")
}

function killProcessTree(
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
  const escalate = setTimeout(() => {
    if (proc.exitCode === null && proc.signalCode === null) {
      try {
        proc.kill("SIGKILL")
      } catch {}
    }
  }, 1500)
  escalate.unref?.()
}

/**
 * Builds an isolated per-profile child environment for Claude auth commands,
 * case-insensitively stripping API key / token overrides so subscription auth is isolated.
 */
export function buildClaudeAuthEnv(
  configDir: string,
  baseEnv: NodeJS.ProcessEnv = process.env,
  opts?: BuildClaudeAuthEnvOptions,
): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    ...baseEnv,
    ...(opts?.extraEnv ?? {}),
  }

  for (const key of STRIPPED_AUTH_ENV_KEYS) {
    deleteEnvCaseInsensitive(env, key)
  }

  if (
    typeof opts?.autoCompactWindow === "number" &&
    Number.isFinite(opts.autoCompactWindow) &&
    opts.autoCompactWindow > 0
  ) {
    deleteEnvCaseInsensitive(env, "CLAUDE_CODE_AUTO_COMPACT_WINDOW")
    env.CLAUDE_CODE_AUTO_COMPACT_WINDOW = String(Math.round(opts.autoCompactWindow))
  }

  env.CLAUDE_CONFIG_DIR = configDir
  env.DISABLE_TELEMETRY = "1"
  env.DISABLE_ERROR_REPORTING = "1"
  return env
}

function normalizeOptionalString(value: unknown): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function normalizeExpiryValue(value: unknown): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim()
    return trimmed.length > 0 ? trimmed : null
  }
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return new Date(value).toISOString()
  }
  return null
}

function tryParseJsonPayload(stdout: string): any | undefined {
  const cleaned = stripAnsi(stdout).trim()
  if (!cleaned) return undefined
  try {
    return JSON.parse(cleaned)
  } catch {
    const start = cleaned.indexOf("{")
    const end = cleaned.lastIndexOf("}")
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1))
      } catch {
        return undefined
      }
    }
    return undefined
  }
}

/** Parses `claude auth status --json` output into a normalized `ClaudeProfileAuthInfo`. */
export function parseClaudeAuthStatusOutput(
  stdout: string,
  stderr: string,
  code: number | null,
  _profileId?: string,
  checkedAt = Date.now(),
): ClaudeProfileAuthInfo {
  const parsed = tryParseJsonPayload(stdout)
  const cleanErr = stripAnsi(stderr).trim()
  const cleanOut = stripAnsi(stdout).trim()

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    const combined = redactSecrets(cleanErr || cleanOut)
    if (/\bexpired\b/i.test(combined)) {
      return {
        status: "expired",
        accountEmail: null,
        subscriptionType: null,
        credentialExpiresAt: null,
        checkedAt,
        message: combined || "Claude credentials expired",
      }
    }
    if (/not logged in|unauthenticated|login required|not signed in/i.test(combined)) {
      return {
        status: "unauthenticated",
        accountEmail: null,
        subscriptionType: null,
        credentialExpiresAt: null,
        checkedAt,
        message: combined || "Not signed in",
      }
    }
    return {
      status: "unknown",
      accountEmail: null,
      subscriptionType: null,
      credentialExpiresAt: null,
      checkedAt,
      message: combined || `claude auth status exited with code ${code ?? "null"}`,
    }
  }

  const accountEmail =
    normalizeOptionalString(parsed.email) ??
    normalizeOptionalString(parsed.accountEmail) ??
    normalizeOptionalString(parsed.account?.email)

  const subscriptionType =
    normalizeOptionalString(parsed.subscriptionType) ??
    normalizeOptionalString(parsed.subscription_type) ??
    normalizeOptionalString(parsed.plan)

  const credentialExpiresAt =
    normalizeExpiryValue(parsed.loginExpiresAt) ??
    normalizeExpiryValue(parsed.credentialExpiresAt) ??
    normalizeExpiryValue(parsed.credential_expires_at) ??
    normalizeExpiryValue(parsed.expiresAt)

  const rawMessage =
    normalizeOptionalString(parsed.message) ??
    normalizeOptionalString(parsed.error) ??
    (cleanErr ? redactSecrets(cleanErr) : null)

  const expiresMs = credentialExpiresAt ? Date.parse(credentialExpiresAt) : NaN
  const isTimestampExpired = Number.isFinite(expiresMs) && expiresMs <= checkedAt
  const isMessageExpired = Boolean(rawMessage && /\bexpired\b/i.test(rawMessage))

  let status: ClaudeAuthStatus
  if (parsed.expired === true || isTimestampExpired || isMessageExpired) {
    status = "expired"
  } else if (parsed.loggedIn === true) {
    status = "authenticated"
  } else if (parsed.loggedIn === false) {
    status = "unauthenticated"
  } else {
    status = "unknown"
  }

  let message = rawMessage
  if (!message) {
    if (status === "expired") message = "Session expired — sign in again"
    else if (status === "unauthenticated") message = "Not signed in"
  }

  return {
    status,
    accountEmail,
    subscriptionType,
    credentialExpiresAt,
    checkedAt,
    message,
  }
}

/**
 * Checks authentication status for a Claude profile.
 * Fast-paths missing `configDir` as `"unauthenticated"` without spawning `claude`.
 */
export async function getProfileAuthStatus(
  profile: AuthProfileTarget,
  opts?: GetProfileAuthStatusOptions,
): Promise<ClaudeProfileAuthInfo> {
  const now = opts?.now ?? (() => Date.now())
  const exists = (opts?.existsFn ?? existsSync)(profile.configDir)
  if (!exists) {
    return {
      status: "unauthenticated",
      accountEmail: null,
      subscriptionType: null,
      credentialExpiresAt: null,
      checkedAt: now(),
      message: "Not signed in",
    }
  }

  const platform = opts?.platform ?? process.platform
  const timeoutMs = opts?.timeoutMs ?? DEFAULT_AUTH_STATUS_TIMEOUT_MS
  const execFileFn = opts?.execFileFn ?? childProcess.execFile
  const resolved =
    opts?.resolvedBinary ??
    resolveClaudeBinary({
      claudePath: opts?.claudePath,
      env: opts?.env,
      platform,
      homeDir: opts?.homeDir,
    })

  const env = buildClaudeAuthEnv(profile.configDir, opts?.env ?? process.env)

  return new Promise((resolvePromise) => {
    let child: ChildProcess
    try {
      child = spawnResolvedClaude(
        resolved,
        ["auth", "status", "--json"],
        {
          cwd: opts?.cwd ?? process.cwd(),
          env,
          stdio: ["ignore", "pipe", "pipe"],
          windowsHide: true,
        },
        opts?.spawnFn,
      )
    } catch (err) {
      resolvePromise({
        status: "unknown",
        accountEmail: null,
        subscriptionType: null,
        credentialExpiresAt: null,
        checkedAt: now(),
        message: err instanceof Error ? err.message : String(err),
      })
      return
    }

    let stdout = ""
    let stderr = ""
    let settled = false

    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      killProcessTree(child, platform, execFileFn)
      resolvePromise({
        status: "unknown",
        accountEmail: null,
        subscriptionType: null,
        credentialExpiresAt: null,
        checkedAt: now(),
        message: `Timed out checking Claude auth status after ${Math.round(timeoutMs / 1000)}s`,
      })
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
      resolvePromise({
        status: "unknown",
        accountEmail: null,
        subscriptionType: null,
        credentialExpiresAt: null,
        checkedAt: now(),
        message: err instanceof Error ? err.message : String(err),
      })
    })
    child.on("close", (code) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolvePromise(parseClaudeAuthStatusOutput(stdout, stderr, code, profile.id, now()))
    })
  })
}

/** Creates a 30-second per-profile auth status cache with in-flight deduplication. */
export function createAuthStatusCache(options?: AuthStatusCacheOptions) {
  const ttlMs = options?.ttlMs ?? DEFAULT_AUTH_STATUS_TTL_MS
  const now = options?.now ?? (() => Date.now())
  const cache = new Map<string, ClaudeProfileAuthInfo>()
  const inFlight = new Map<string, Promise<ClaudeProfileAuthInfo>>()

  return {
    async getStatus(profile: AuthProfileTarget, force = false): Promise<ClaudeProfileAuthInfo> {
      const cached = cache.get(profile.id)
      if (!force && cached && cached.status !== "unknown" && now() - cached.checkedAt < ttlMs) {
        return cached
      }

      const existing = inFlight.get(profile.id)
      if (existing) {
        return existing
      }

      let promise!: Promise<ClaudeProfileAuthInfo>
      promise = (async () => {
        try {
          const info = await getProfileAuthStatus(profile, options)
          if (info.status !== "unknown") {
            cache.set(profile.id, info)
          }
          return info
        } finally {
          if (inFlight.get(profile.id) === promise) {
            inFlight.delete(profile.id)
          }
        }
      })()

      inFlight.set(profile.id, promise)
      return promise
    },

    invalidate(profileId?: string): void {
      if (profileId) {
        cache.delete(profileId)
      } else {
        cache.clear()
      }
    },
  }
}

function extractOAuthUrl(text: string): string | null {
  OAUTH_URL_RE.lastIndex = 0
  let match: RegExpExecArray | null
  let fallbackUrl: string | null = null
  while ((match = OAUTH_URL_RE.exec(text)) !== null) {
    const cleaned = match[0].replace(/[.,;:]+$/, "")
    if (/claude\.ai|anthropic\.com/i.test(cleaned)) {
      return cleaned
    }
    if (!fallbackUrl) fallbackUrl = cleaned
  }
  return fallbackUrl
}

function quotePosixShellArgs(argv: readonly string[]): string {
  return argv
    .map((arg) => `'${arg.replace(/'/g, "'\\''")}'`)
    .join(" ")
}

function findPosixScriptBinary(): string | null {
  for (const candidate of ["/usr/bin/script", "/bin/script"]) {
    if (existsSync(candidate)) return candidate
  }
  return null
}

interface InternalJobState {
  readonly jobId: string
  readonly profile: AuthProfileTarget
  readonly cliCommand: string
  readonly onProgress?: (event: LoginProgressEvent) => void
  readonly completion: Promise<LoginProgressEvent>
  resolveCompletion: (event: LoginProgressEvent) => void
  status: LoginJobStatus
  authUrl: string | null
  needsCode: boolean
  message: string | null
  authInfo?: ClaudeProfileAuthInfo
  proc?: ChildProcess
  timer?: ReturnType<typeof setTimeout>
  cancelled: boolean
  settled: boolean
  rollingOutput: string
  /** The pasted code, kept only to mask it if a terminal echoes it into the output. */
  submittedCodes: string[]
  codeScanCursor: number
  ptyAttempted: boolean
}

/**
 * Manages concurrent per-profile `claude auth login --claudeai` flows with OAuth URL detection,
 * interactive paste-code input, Ink TTY fallback detection, cancellation, and post-exit verification.
 */
export class AuthLoginManager {
  private readonly cwd: string
  private readonly env: NodeJS.ProcessEnv
  private readonly claudePath?: string
  private readonly platform: NodeJS.Platform
  private readonly homeDir?: string
  private readonly timeoutMs: number
  private readonly now: () => number
  private readonly spawnFn?: typeof childProcess.spawn
  private readonly execFileFn: typeof childProcess.execFile
  private readonly resolvedBinary?: ResolvedClaudeBinary
  private readonly onProgress?: (event: LoginProgressEvent) => void
  private readonly onAuthVerified?: (
    profileId: string,
    authInfo: ClaudeProfileAuthInfo,
  ) => void | Promise<void>
  private readonly checkAuthStatus: (profile: AuthProfileTarget) => Promise<ClaudeProfileAuthInfo>
  private readonly ptyAvailable?: boolean

  private readonly jobsByProfile = new Map<string, InternalJobState>()
  private readonly jobsById = new Map<string, InternalJobState>()
  private jobCounter = 0
  private disposed = false

  constructor(options?: AuthLoginManagerOptions) {
    this.cwd = options?.cwd ?? process.cwd()
    this.env = options?.env ?? process.env
    this.claudePath = options?.claudePath
    this.platform = options?.platform ?? process.platform
    this.homeDir = options?.homeDir
    this.timeoutMs = options?.timeoutMs ?? DEFAULT_LOGIN_TIMEOUT_MS
    this.now = options?.now ?? (() => Date.now())
    this.spawnFn = options?.spawnFn
    this.execFileFn = options?.execFileFn ?? childProcess.execFile
    this.resolvedBinary = options?.resolvedBinary
    this.onProgress = options?.onProgress
    this.onAuthVerified = options?.onAuthVerified
    this.ptyAvailable = options?.ptyAvailable
    this.checkAuthStatus =
      options?.checkAuthStatus ??
      ((profile) =>
        getProfileAuthStatus(profile, {
          cwd: this.cwd,
          env: this.env,
          claudePath: this.claudePath,
          platform: this.platform,
          homeDir: this.homeDir,
          now: this.now,
          spawnFn: this.spawnFn,
          execFileFn: this.execFileFn,
          resolvedBinary: this.resolvedBinary,
        }))
  }

  private snapshot(job: InternalJobState): LoginProgressEvent {
    return {
      jobId: job.jobId,
      profileId: job.profile.id,
      status: job.status,
      authUrl: job.authUrl,
      needsCode: job.needsCode,
      cliCommand: job.cliCommand,
      message: job.message,
      ...(job.authInfo ? { authInfo: job.authInfo } : {}),
    }
  }

  private emit(job: InternalJobState): LoginProgressEvent {
    const snap = this.snapshot(job)
    try {
      job.onProgress?.(snap)
    } catch {}
    try {
      this.onProgress?.(snap)
    } catch {}
    return snap
  }

  private cleanupJobRefs(job: InternalJobState): void {
    if (job.timer) {
      clearTimeout(job.timer)
      job.timer = undefined
    }
    if (this.jobsByProfile.get(job.profile.id) === job) {
      this.jobsByProfile.delete(job.profile.id)
    }
    if (this.jobsById.get(job.jobId) === job) {
      this.jobsById.delete(job.jobId)
    }
  }

  private finalizeJob(
    job: InternalJobState,
    status: LoginJobStatus,
    message: string | null,
    authInfo?: ClaudeProfileAuthInfo,
  ): void {
    if (job.settled) return
    job.settled = true
    job.status = status
    job.needsCode = false
    job.message = message
    if (authInfo) {
      job.authInfo = authInfo
    }
    this.cleanupJobRefs(job)
    const snap = this.emit(job)
    job.resolveCompletion(snap)
  }

  private buildLoginArgs(input: StartLoginInput): string[] {
    const args = ["auth", "login", "--claudeai"]
    if (typeof input.email === "string" && input.email.trim()) {
      args.push("--email", input.email.trim())
    }
    if (input.sso) {
      args.push("--sso")
    }
    return args
  }

  private canAttemptPtyFallback(): boolean {
    if (this.platform === "win32") return false
    if (this.ptyAvailable === false) return false
    if (this.ptyAvailable === true) return true
    if (this.spawnFn) return false
    return findPosixScriptBinary() !== null
  }

  private spawnLoginProcess(
    job: InternalJobState,
    resolved: ResolvedClaudeBinary,
    loginArgs: readonly string[],
    env: NodeJS.ProcessEnv,
    usePtyWrapper: boolean,
  ): void {
    let child: ChildProcess
    try {
      if (usePtyWrapper) {
        const scriptBin = findPosixScriptBinary() ?? "script"
        const spawnFn = this.spawnFn ?? childProcess.spawn
        const fullCmd = [resolved.command, ...resolved.prefixArgs, ...loginArgs]
        const scriptArgs =
          this.platform === "darwin"
            ? ["-q", "/dev/null", ...fullCmd]
            : ["-q", "-e", "-f", "-c", quotePosixShellArgs(fullCmd), "/dev/null"]
        child = spawnFn(scriptBin, scriptArgs, {
          cwd: this.cwd,
          env,
          stdio: ["pipe", "pipe", "pipe"],
          windowsHide: true,
        })
      } else {
        child = spawnResolvedClaude(
          resolved,
          loginArgs,
          {
            cwd: this.cwd,
            env,
            stdio: ["pipe", "pipe", "pipe"],
            windowsHide: true,
          },
          this.spawnFn,
        )
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      this.finalizeJob(job, "failed", msg)
      return
    }

    job.proc = child

    const handleChunk = (rawChunk: Buffer | string) => {
      if (job.settled || job.cancelled || this.disposed) return
      const text = stripAnsi(typeof rawChunk === "string" ? rawChunk : rawChunk.toString("utf8"))
      if (!text) return

      job.rollingOutput += text
      if (job.rollingOutput.length > 16_384) {
        const drop = job.rollingOutput.length - 16_384
        job.rollingOutput = job.rollingOutput.slice(drop)
        job.codeScanCursor = Math.max(0, job.codeScanCursor - drop)
      }

      let changed = false
      const foundUrl = extractOAuthUrl(job.rollingOutput)
      if (foundUrl && job.authUrl !== foundUrl) {
        job.authUrl = foundUrl
        if (job.status === "starting") {
          job.status = "awaiting_browser"
          job.message = "Open the sign-in link in your browser to continue"
        }
        changed = true
      }

      const tailForCode = job.rollingOutput.slice(job.codeScanCursor)
      if (CODE_PROMPT_RE.test(tailForCode) && !job.needsCode) {
        job.needsCode = true
        job.status = "awaiting_code"
        job.message = "Paste the authorization code shown in your browser"
        changed = true
      }

      if (changed) {
        this.emit(job)
      }
    }

    child.stdout?.on("data", handleChunk)
    child.stderr?.on("data", handleChunk)

    child.on("error", (err) => {
      if (job.settled || job.cancelled || this.disposed) return
      this.finalizeJob(job, "failed", err instanceof Error ? err.message : String(err))
    })

    // Writing the authorization code to a login process that has gone (EPIPE) fails here, not at
    // the write: without a listener it would be an uncaught exception.
    child.stdin?.on("error", (err) => {
      if (job.settled || job.cancelled || this.disposed) return
      if (child.exitCode === null && child.signalCode === null) killProcessTree(child, this.platform, this.execFileFn)
      this.finalizeJob(job, "failed", `The sign-in process stopped accepting input: ${err instanceof Error ? err.message : String(err)}`)
    })

    child.on("close", (code) => {
      if (job.settled || job.cancelled || this.disposed) return

      if (code === 0) {
        job.status = "verifying"
        job.needsCode = false
        job.message = "Verifying Claude credentials..."
        this.emit(job)

        void this.checkAuthStatus(job.profile)
          .then(async (authInfo) => {
            if (job.settled || job.cancelled || this.disposed) return
            if (authInfo.status === "authenticated") {
              try {
                await this.onAuthVerified?.(job.profile.id, authInfo)
              } catch {}
              if (job.settled || job.cancelled || this.disposed) return
              const okMsg = authInfo.accountEmail
                ? `Signed in as ${authInfo.accountEmail}`
                : "Signed in"
              this.finalizeJob(job, "succeeded", okMsg, authInfo)
              return
            }
            this.finalizeJob(
              job,
              "failed",
              authInfo.message || "Login completed without valid credentials",
              authInfo,
            )
          })
          .catch((err) => {
            if (job.settled || job.cancelled || this.disposed) return
            const msg = err instanceof Error ? err.message : String(err)
            this.finalizeJob(job, "failed", `Failed to verify auth status: ${msg}`)
          })
        return
      }

      if (INK_TTY_ERROR_RE.test(job.rollingOutput)) {
        if (!job.ptyAttempted && this.canAttemptPtyFallback()) {
          job.ptyAttempted = true
          job.rollingOutput = ""
          job.codeScanCursor = 0
          this.spawnLoginProcess(job, resolved, loginArgs, env, true)
          return
        }

        this.finalizeJob(
          job,
          "tty_required",
          `Interactive terminal required to sign in. Run in a terminal: ${job.cliCommand}`,
        )
        return
      }

      const unechoed = job.submittedCodes.reduce((text, code) => text.split(code).join("<code>"), job.rollingOutput)
      const lastLines = redactSecrets(unechoed)
        .trim()
        .split("\n")
        .filter((line) => line.trim().length > 0)
        .slice(-3)
        .join(" | ")
      this.finalizeJob(
        job,
        "failed",
        lastLines || `claude auth login exited with code ${code ?? "null"}`,
      )
    })
  }

  /** Starts a per-profile `claude auth login --claudeai` job, replacing any prior active job for that profile. */
  startLogin(input: StartLoginInput): LoginJob {
    if (this.disposed) {
      throw new Error("AuthLoginManager has been disposed")
    }

    const existing = this.jobsByProfile.get(input.profile.id)
    if (existing) {
      this.cancelLogin(existing.jobId)
    }

    const jobId = `login-${++this.jobCounter}-${this.now()}`
    const cliCommand = `claude-multiuser login ${input.profile.id}`

    let resolveCompletion!: (event: LoginProgressEvent) => void
    const completion = new Promise<LoginProgressEvent>((res) => {
      resolveCompletion = res
    })

    const job: InternalJobState = {
      jobId,
      profile: input.profile,
      cliCommand,
      onProgress: input.onProgress,
      completion,
      resolveCompletion,
      status: "starting",
      authUrl: null,
      needsCode: false,
      message: "Starting Claude sign-in...",
      submittedCodes: [],
      cancelled: false,
      settled: false,
      rollingOutput: "",
      codeScanCursor: 0,
      ptyAttempted: false,
    }

    this.jobsByProfile.set(input.profile.id, job)
    this.jobsById.set(jobId, job)
    this.emit(job)

    try {
      ensureSecureProfileDir(input.profile.configDir)
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      this.finalizeJob(job, "failed", `Failed to prepare profile directory: ${msg}`)
      return this.makeHandle(job)
    }

    let resolved: ResolvedClaudeBinary
    try {
      resolved =
        this.resolvedBinary ??
        resolveClaudeBinary({
          claudePath: this.claudePath,
          env: this.env,
          platform: this.platform,
          homeDir: this.homeDir,
        })
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      this.finalizeJob(job, "failed", msg)
      return this.makeHandle(job)
    }

    const env = buildClaudeAuthEnv(input.profile.configDir, this.env)
    if (input.noBrowser) {
      deleteEnvCaseInsensitive(env, "DISPLAY")
      deleteEnvCaseInsensitive(env, "WAYLAND_DISPLAY")
      deleteEnvCaseInsensitive(env, "BROWSER")
      env.BROWSER = "false"
    }
    const loginArgs = this.buildLoginArgs(input)

    const effectiveTimeoutMs =
      typeof input.timeoutMs === "number" && Number.isFinite(input.timeoutMs) && input.timeoutMs > 0
        ? input.timeoutMs
        : this.timeoutMs

    job.timer = setTimeout(() => {
      if (job.settled || job.cancelled) return
      if (job.proc) {
        killProcessTree(job.proc, this.platform, this.execFileFn)
      }
      this.finalizeJob(
        job,
        "failed",
        `Claude sign-in timed out after ${Math.round(effectiveTimeoutMs / 1000)}s`,
      )
    }, effectiveTimeoutMs)

    this.spawnLoginProcess(job, resolved, loginArgs, env, false)
    return this.makeHandle(job)
  }

  private makeHandle(job: InternalJobState): LoginJob {
    return {
      jobId: job.jobId,
      profileId: job.profile.id,
      cliCommand: job.cliCommand,
      completion: job.completion,
      getState: () => this.snapshot(job),
      submitCode: (code: string) => this.submitLoginCode(job.jobId, code),
      cancel: () => {
        this.cancelLogin(job.jobId)
      },
    }
  }

  getJob(profileIdOrJobId: string): LoginJob | undefined {
    const job = this.jobsById.get(profileIdOrJobId) ?? this.jobsByProfile.get(profileIdOrJobId)
    return job ? this.makeHandle(job) : undefined
  }

  getActiveJobs(): readonly LoginJob[] {
    return [...this.jobsByProfile.values()].map((job) => this.makeHandle(job))
  }

  /** Submits an authorization code to an active login job's stdin. */
  submitLoginCode(profileIdOrJobId: string, code: string): void {
    const job = this.jobsById.get(profileIdOrJobId) ?? this.jobsByProfile.get(profileIdOrJobId)
    if (!job || job.settled || job.cancelled) {
      throw new Error(`No active login job for "${profileIdOrJobId}"`)
    }
    const trimmed = typeof code === "string" ? code.trim() : ""
    if (!trimmed) {
      throw new Error("Authorization code cannot be empty")
    }
    if (!job.proc?.stdin || job.proc.stdin.destroyed || !job.proc.stdin.writable) {
      throw new Error(`Login process stdin is not writable for "${job.profile.id}"`)
    }

    job.codeScanCursor = job.rollingOutput.length
    job.needsCode = false
    job.status = "verifying"
    job.message = "Submitting authorization code..."
    job.submittedCodes.push(trimmed)
    job.proc.stdin.write(`${trimmed}\n`)
    this.emit(job)
  }

  /** Cancels an active login job cleanly and kills its process tree. */
  cancelLogin(profileIdOrJobId: string): boolean {
    const job = this.jobsById.get(profileIdOrJobId) ?? this.jobsByProfile.get(profileIdOrJobId)
    if (!job || job.settled) return false
    job.cancelled = true
    if (job.proc) {
      killProcessTree(job.proc, this.platform, this.execFileFn)
    }
    this.finalizeJob(job, "cancelled", "Sign-in cancelled")
    return true
  }

  /** Disposes the manager and terminates any active login child processes. */
  disposeAll(): void {
    this.disposed = true
    for (const job of [...this.jobsByProfile.values()]) {
      this.cancelLogin(job.jobId)
    }
  }
}
