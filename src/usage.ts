import { redactSecrets } from "./debug-stream.js"
import * as childProcess from "node:child_process"
import type { ChildProcess } from "node:child_process"
import {
  deleteEnvCaseInsensitive,
  scrubForeignAuthEnv,
  resolveClaudeBinary,
  spawnResolvedClaude,
  type ResolveClaudeBinaryOptions,
  type ResolvedClaudeBinary,
} from "./claude-binary.js"
import type {
  ClaudeActivityWindow,
  ClaudeLiveQuota,
  ClaudeQuotaBucket,
  ClaudeUsageSummary,
} from "./rpc.js"

/**
 * How long a `/usage` result serves passive reads (opening the popover). The session and weekly
 * bars stay live from Claude Code's own stream in between; an explicit refresh always fetches.
 */
const USAGE_CACHE_TTL_MS = 10 * 60_000
/** After a failed `/usage`, passive reads wait this long before spawning it again. */
const USAGE_ERROR_BACKOFF_MS = 60_000
const USAGE_TIMEOUT_MS = 20_000

const QUOTA_LINE_RE = /^(.+?):\s*(\d+)%\s*used\s*·\s*resets\s*(.+)$/gm
const ACTIVITY_LINE_RE = /^Last (24h|7d)\s*·\s*(\d+)\s*requests\s*·\s*(\d+)\s*sessions$/gm

export interface ClaudeUsageProfileInput {
  readonly id: string
  readonly configDir: string
}

export interface ClaudeUsageRunInput {
  readonly profileId: string
  readonly configDir: string
  readonly cwd: string
  readonly env: NodeJS.ProcessEnv
}

export interface ClaudeUsageRunResult {
  readonly stdout: string
  readonly stderr: string
  readonly code: number | null
}

export type ClaudeUsageRunner = (input: ClaudeUsageRunInput) => Promise<ClaudeUsageRunResult>

export interface ClaudeUsageFetcherOptions {
  readonly cwd?: string
  readonly ttlMs?: number
  readonly timeoutMs?: number
  readonly claudePath?: string
  readonly env?: NodeJS.ProcessEnv
  readonly platform?: NodeJS.Platform
  readonly homeDir?: string
  readonly profiles?: readonly ClaudeUsageProfileInput[]
  readonly resolveProfile?: (profileId: string) => ClaudeUsageProfileInput | undefined
  readonly resolveBinaryFn?: (options?: ResolveClaudeBinaryOptions) => ResolvedClaudeBinary
  readonly runner?: ClaudeUsageRunner
  readonly spawnFn?: typeof childProcess.spawn
  readonly now?: () => number
}

export interface ClaudeUsageFetcher {
  (profileId: string, force?: boolean): Promise<ClaudeUsageSummary>
  invalidate(profileId?: string): void
  /** The last successful summary for a profile, whatever its age; never spawns. */
  peek(profileId: string): ClaudeUsageSummary | undefined
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.min(100, Math.round(value)))
}

function makeBucketId(label: string, seenIds: Set<string>): string {
  const base =
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "bucket"
  let id = base
  let suffix = 2
  while (seenIds.has(id)) {
    id = `${base}-${suffix++}`
  }
  seenIds.add(id)
  return id
}

function makeErrorSummary(
  profileId: string,
  fetchedAt: number,
  error: string,
  credentialExpiresAt: string | null = null,
): ClaudeUsageSummary {
  return {
    profileId,
    fetchedAt,
    buckets: [],
    activity: [],
    credentialExpiresAt,
    error,
  }
}

function killUsageChild(proc: ChildProcess, platform: NodeJS.Platform = process.platform): void {
  if (!proc.pid) return
  if (platform === "win32") {
    childProcess.execFile(
      "taskkill",
      ["/PID", String(proc.pid), "/T", "/F"],
      { windowsHide: true },
      () => {},
    )
    return
  }
  try {
    proc.kill("SIGTERM")
  } catch {}
}

/** Builds an isolated environment for `claude -p /usage` without API key fallback. */
export function buildClaudeUsageEnv(
  configDir: string,
  baseEnv: NodeJS.ProcessEnv = process.env,
): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...baseEnv }
  scrubForeignAuthEnv(env)
  deleteEnvCaseInsensitive(env, "CLAUDE_CONFIG_DIR")
  deleteEnvCaseInsensitive(env, "DISABLE_TELEMETRY")
  deleteEnvCaseInsensitive(env, "DISABLE_ERROR_REPORTING")
  env.CLAUDE_CONFIG_DIR = configDir
  env.DISABLE_TELEMETRY = "1"
  env.DISABLE_ERROR_REPORTING = "1"
  return env
}

/** Parses stdout from `claude -p /usage --output-format json` into a structured summary. */
export function parseClaudeUsageOutput(
  stdout: string,
  profileId: string,
  fetchedAt = Date.now(),
): ClaudeUsageSummary {
  const trimmed = stdout.trim()
  if (!trimmed) {
    return makeErrorSummary(profileId, fetchedAt, "Empty output from claude /usage")
  }

  let parsed: any
  try {
    parsed = JSON.parse(trimmed)
  } catch {
    return makeErrorSummary(profileId, fetchedAt, "Invalid JSON from claude /usage")
  }

  if (!parsed || typeof parsed !== "object") {
    return makeErrorSummary(profileId, fetchedAt, "Invalid payload from claude /usage")
  }

  const credentialExpiresAt =
    typeof parsed.credential_expires_at === "string" && parsed.credential_expires_at.trim()
      ? parsed.credential_expires_at.trim()
      : null

  const rawResult = typeof parsed.result === "string" ? parsed.result.replace(/\r\n/g, "\n") : ""

  if (parsed.is_error === true) {
    // Claude's own text says "Please run /login", which isn't a command in OpenCode.
    const signedOut = parsed.api_error === "no_credential" || /^not logged in\b/i.test(rawResult.trim())
    return makeErrorSummary(
      profileId,
      fetchedAt,
      signedOut
        ? "Not signed in. Sign in to this profile to see its quota."
        : rawResult.trim() || "claude /usage reported an error",
      credentialExpiresAt,
    )
  }

  const buckets: ClaudeQuotaBucket[] = []
  const seenIds = new Set<string>()
  const quotaRe = new RegExp(QUOTA_LINE_RE.source, QUOTA_LINE_RE.flags)
  let match: RegExpExecArray | null
  while ((match = quotaRe.exec(rawResult)) !== null) {
    const label = match[1].trim()
    const usedPercent = clampPercent(Number(match[2]))
    const resetLabel = match[3].trim()
    buckets.push({
      id: makeBucketId(label, seenIds),
      label,
      usedPercent,
      remainingPercent: 100 - usedPercent,
      resetLabel,
    })
  }

  const activity: ClaudeActivityWindow[] = []
  const activityRe = new RegExp(ACTIVITY_LINE_RE.source, ACTIVITY_LINE_RE.flags)
  while ((match = activityRe.exec(rawResult)) !== null) {
    activity.push({
      window: match[1],
      requests: Number(match[2]),
      sessions: Number(match[3]),
    })
  }

  if (buckets.length === 0) {
    return makeErrorSummary(
      profileId,
      fetchedAt,
      rawResult.trim() || "No quota buckets returned by claude /usage",
      credentialExpiresAt,
    )
  }

  return {
    profileId,
    fetchedAt,
    buckets,
    activity,
    credentialExpiresAt,
    error: null,
  }
}

function runClaudeUsageProcess(
  input: ClaudeUsageRunInput,
  timeoutMs: number,
  options: {
    readonly spawnFn?: typeof childProcess.spawn
    readonly claudePath?: string
    readonly env?: NodeJS.ProcessEnv
    readonly platform?: NodeJS.Platform
    readonly homeDir?: string
    readonly resolveBinaryFn?: (options?: ResolveClaudeBinaryOptions) => ResolvedClaudeBinary
  },
): Promise<ClaudeUsageRunResult> {
  return new Promise((resolve, reject) => {
    const args = ["-p", "/usage", "--output-format", "json"]
    const spawnOpts = {
      cwd: input.cwd,
      env: input.env,
      stdio: ["ignore", "pipe", "pipe"] as ("ignore" | "pipe")[],
      windowsHide: true,
    }

    let child: ChildProcess
    try {
      if (options.spawnFn && !options.claudePath && !options.resolveBinaryFn) {
        child = options.spawnFn("claude", args, spawnOpts)
      } else {
        const resolveFn = options.resolveBinaryFn ?? resolveClaudeBinary
        const resolved = resolveFn({
          claudePath: options.claudePath,
          env: options.env ?? process.env,
          platform: options.platform,
          homeDir: options.homeDir,
        })
        child = spawnResolvedClaude(resolved, args, spawnOpts, options.spawnFn)
      }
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
      killUsageChild(child, options.platform ?? process.platform)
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
      resolve({ stdout, stderr, code })
    })
  })
}

/** Creates a per-profile usage fetcher with 60s caching and in-flight deduplication. */
export function createClaudeUsageFetcher(options?: ClaudeUsageFetcherOptions): ClaudeUsageFetcher {
  const cwd = options?.cwd ?? process.cwd()
  const ttlMs = options?.ttlMs ?? USAGE_CACHE_TTL_MS
  const timeoutMs = options?.timeoutMs ?? USAGE_TIMEOUT_MS
  const now = options?.now ?? (() => Date.now())

  const profileMap = new Map<string, ClaudeUsageProfileInput>()
  for (const p of options?.profiles ?? []) {
    profileMap.set(p.id, p)
  }

  const resolveProfile = (profileId: string): ClaudeUsageProfileInput | undefined =>
    options?.resolveProfile?.(profileId) ?? profileMap.get(profileId)

  const runUsage: ClaudeUsageRunner =
    options?.runner ??
    ((input) =>
      runClaudeUsageProcess(input, timeoutMs, {
        spawnFn: options?.spawnFn,
        claudePath: options?.claudePath,
        env: options?.env,
        platform: options?.platform,
        homeDir: options?.homeDir,
        resolveBinaryFn: options?.resolveBinaryFn,
      }))

  // Keyed by profile id and folder: a profile moved to another folder is another login.
  const cache = new Map<string, ClaudeUsageSummary>()
  const failures = new Map<string, ClaudeUsageSummary>()
  const folderOf = new Map<string, string>()
  const inFlight = new Map<string, Promise<ClaudeUsageSummary>>()
  /** Bumped by invalidate: a fetch that started earlier (another account) must not be cached. */
  const generations = new Map<string, number>()
  const generationOf = (profileId: string) => generations.get(profileId) ?? 0

  const getUsage = async function getUsage(profileId: string, force = false): Promise<ClaudeUsageSummary> {
    const profile = resolveProfile(profileId)
    if (!profile) {
      return makeErrorSummary(profileId, now(), `Unknown Claude profile: ${profileId}`)
    }

    if (folderOf.get(profileId) !== profile.configDir) {
      // Another login now: nothing from the previous folder, including a fetch still running.
      invalidate(profileId)
      folderOf.set(profileId, profile.configDir)
    }
    const cached = cache.get(profileId)
    if (!force && cached && !cached.error && now() - cached.fetchedAt < ttlMs) {
      return cached
    }
    const failed = failures.get(profileId)
    if (!force && failed && now() - failed.fetchedAt < USAGE_ERROR_BACKOFF_MS) {
      return cached ?? failed
    }

    const existingInFlight = inFlight.get(profileId)
    if (existingInFlight) {
      return existingInFlight
    }

    const startGeneration = generationOf(profileId)
    const current = () => generationOf(profileId) === startGeneration && folderOf.get(profileId) === profile.configDir
    const fail = (summary: ClaudeUsageSummary): ClaudeUsageSummary => {
      if (current()) failures.set(profileId, summary)
      return summary
    }
    let promise!: Promise<ClaudeUsageSummary>
    promise = (async (): Promise<ClaudeUsageSummary> => {
      try {
        const env = buildClaudeUsageEnv(profile.configDir, options?.env)
        const { stdout, stderr, code } = await runUsage({
          profileId,
          configDir: profile.configDir,
          cwd,
          env,
        })

        if (code !== 0) {
          const msg = redactSecrets(stderr.trim() || stdout.trim() || `claude /usage exited with code ${code}`)
          return fail(makeErrorSummary(profileId, now(), msg))
        }

        const summary = parseClaudeUsageOutput(stdout, profileId, now())
        if (!summary.error) {
          if (current()) {
            cache.set(profileId, summary)
            failures.delete(profileId)
          }
          return summary
        }
        return fail(summary)
      } catch (err) {
        const msg = redactSecrets(err instanceof Error ? err.message : String(err))
        return fail(makeErrorSummary(profileId, now(), msg))
      } finally {
        if (inFlight.get(profileId) === promise) {
          inFlight.delete(profileId)
        }
      }
    })()

    inFlight.set(profileId, promise)
    return promise
  }

  function invalidate(profileId?: string): void {
    if (profileId) {
      generations.set(profileId, generationOf(profileId) + 1)
      cache.delete(profileId)
      failures.delete(profileId)
      inFlight.delete(profileId)
    } else {
      for (const id of new Set([...generations.keys(), ...cache.keys(), ...inFlight.keys()])) generations.set(id, generationOf(id) + 1)
      cache.clear()
      failures.clear()
      inFlight.clear()
    }
  }

  const peek = (profileId: string): ClaudeUsageSummary | undefined => {
    const folder = resolveProfile(profileId)?.configDir
    if (folder === undefined || folderOf.get(profileId) !== folder) return undefined
    const cached = cache.get(profileId)
    return cached && !cached.error ? cached : undefined
  }

  return Object.assign(getUsage, { invalidate, peek })
}

/** Latest rate-limit state Claude Code reported in its stream (`rate_limit_event`). */
export interface ClaudeRateLimitSnapshot {
  /** When the plugin received it (ms). */
  readonly at: number
  readonly status?: string
  readonly rateLimitType?: string
  readonly resetsAt?: number
  /** Keyed by Claude Code's window name, e.g. `five_hour`, `seven_day`. */
  readonly windows: Readonly<Record<string, { readonly utilization?: number; readonly resetsAt?: number; readonly status?: string }>>
}

/** Parses `rate_limit_event.rate_limit_info` into a snapshot (null when it has no usable data). */
export function parseRateLimitInfo(info: unknown, at = Date.now()): ClaudeRateLimitSnapshot | null {
  if (!info || typeof info !== "object") return null
  const i = info as Record<string, any>
  const windows: Record<string, { utilization?: number; resetsAt?: number; status?: string }> = {}
  const unified = i.unifiedWindows
  if (unified && typeof unified === "object") {
    for (const [name, w] of Object.entries(unified as Record<string, any>)) {
      if (!w || typeof w !== "object") continue
      windows[name] = {
        utilization: typeof w.utilization === "number" && Number.isFinite(w.utilization) ? w.utilization : undefined,
        resetsAt: typeof w.resetsAt === "number" ? w.resetsAt : undefined,
        status: typeof w.status === "string" ? w.status : undefined,
      }
    }
  }
  if (Object.keys(windows).length === 0 && typeof i.status !== "string") return null
  return {
    at,
    status: typeof i.status === "string" ? i.status : undefined,
    rateLimitType: typeof i.rateLimitType === "string" ? i.rateLimitType : undefined,
    resetsAt: typeof i.resetsAt === "number" ? i.resetsAt : undefined,
    windows,
  }
}

/** The pill/ring view of a snapshot: each window's percent used and reset, rounded like `/usage`. */
export function liveQuotaFromSnapshot(snapshot: ClaudeRateLimitSnapshot): ClaudeLiveQuota {
  const windows = Object.entries(snapshot.windows)
    .filter(([, w]) => w.utilization !== undefined)
    .map(([name, w]) => ({
      name,
      usedPercent: utilizationPercent(w.utilization!),
      resetsAt: w.resetsAt ?? null,
      resetLabel: w.resetsAt !== undefined ? formatResetTime(w.resetsAt) : null,
    }))
  return { at: snapshot.at, windows }
}

/** Which `/usage` bucket each stream window updates. */
const WINDOW_TO_BUCKET: Readonly<Record<string, string>> = {
  five_hour: "current-session",
  seven_day: "current-week-all-models",
}

/** A reset time in `/usage`'s style, e.g. `Dec 10, 8am (Europe/Rome)` or `Dec 5, 4:30pm (Europe/Rome)`. */
export function formatResetTime(epochSeconds: number, timeZone?: string): string {
  const zone = timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone
  const parts = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: zone,
  }).formatToParts(new Date(epochSeconds * 1000))
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ""
  const minute = get("minute")
  const time = `${get("hour")}${minute && minute !== "00" ? `:${minute}` : ""}${get("dayPeriod").toLowerCase()}`
  return `${get("month")} ${get("day")}, ${time}${zone ? ` (${zone})` : ""}`
}

/** Percent used from a 0..1 utilization, rounded up like `/usage` (0.081 -> 9). */
export function utilizationPercent(utilization: number): number {
  return clampPercent(Math.ceil(utilization * 100 - 1e-9))
}

/**
 * Overlays a newer stream snapshot on the `/usage` buckets it covers (session and weekly
 * bars), so the card updates during turns without spawning `claude -p /usage`.
 */
export function applyRateLimitSnapshot(
  summary: ClaudeUsageSummary,
  snapshot: ClaudeRateLimitSnapshot | undefined,
): ClaudeUsageSummary {
  if (!snapshot || snapshot.at <= summary.fetchedAt || summary.buckets.length === 0) return summary
  let changed = false
  const buckets = summary.buckets.map((bucket) => {
    const windowName = Object.keys(WINDOW_TO_BUCKET).find((w) => WINDOW_TO_BUCKET[w] === bucket.id)
    const w = windowName ? snapshot.windows[windowName] : undefined
    if (!w || w.utilization === undefined) return bucket
    changed = true
    const usedPercent = utilizationPercent(w.utilization)
    return {
      ...bucket,
      usedPercent,
      remainingPercent: 100 - usedPercent,
      resetLabel: w.resetsAt !== undefined ? formatResetTime(w.resetsAt) : bucket.resetLabel,
    }
  })
  return changed ? { ...summary, buckets, fetchedAt: snapshot.at } : summary
}