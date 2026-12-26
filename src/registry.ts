import {
  chmodSync,
  closeSync,
  constants,
  existsSync,
  fsyncSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  unlinkSync,
  writeSync,
} from "node:fs"
import { homedir, tmpdir } from "node:os"
import { basename, dirname, isAbsolute, join, normalize, parse, relative, resolve } from "node:path"
import { createPrivateDir, isBlankFileText } from "./private-fs.js"
import type { ClaudeApprovalMode, ClaudeProfileInfo } from "./rpc.js"

export const DEFAULT_AUTO_COMPACT_WINDOW = 400_000

export const PROFILE_SLUG_REGEX = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/
export const PROFILE_SLUG_MIN_LENGTH = 2
export const PROFILE_SLUG_MAX_LENGTH = 48

export const RESERVED_PROFILE_SLUGS: ReadonlySet<string> = new Set([
  "claude",
  "claude-agent",
  "opencode",
  "anthropic",
  "openai",
  "google",
  "google-vertex",
  "github-copilot",
  "amazon-bedrock",
  "azure",
  "openrouter",
  "mistral",
  "gitlab",
])

export type ClaudeProfileSource = "config" | "custom" | "discovered" | "default"

export interface ClaudeProfileMetadata {
  readonly source: ClaudeProfileSource
  readonly removable: boolean
}

export interface ClaudeProfileOption {
  readonly id?: string
  readonly name?: string
  readonly configDir: string
  readonly autoCompactWindow?: number
}

export interface ClaudeRegistryProfileEntry {
  readonly id: string
  readonly name?: string
  readonly configDir: string
  readonly autoCompactWindow?: number
  readonly source?: ClaudeProfileSource
  readonly createdAt?: string
  readonly updatedAt?: string
}

export interface ClaudeMultiuserRegistry {
  readonly version: 1
  readonly profiles: readonly ClaudeRegistryProfileEntry[]
  readonly disabledIds: readonly string[]
  readonly claudePath?: string
  readonly defaultAutoCompactWindow?: number
  /** Settings new chats start with (manage window). Missing fields use the shipped defaults. */
  readonly chatDefaults?: Partial<ClaudeChatDefaults>
}

/** What a new chat starts with. Existing chats keep their own settings. */
export interface ClaudeChatDefaults {
  /** OpenCode tools (Code Mode) relayed to Claude. */
  readonly codeMode: boolean
  readonly mode: ClaudeApprovalMode
  /** When true, the latest choice in the popover becomes the default for the next new chat. */
  readonly remember: boolean
}

export const SHIPPED_CHAT_DEFAULTS: ClaudeChatDefaults = { codeMode: true, mode: "auto", remember: false }
const APPROVAL_MODES: readonly ClaudeApprovalMode[] = ["auto", "accept-edits", "default", "plan"]

function normalizeChatDefaults(raw: unknown): Partial<ClaudeChatDefaults> | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined
  const v = raw as Record<string, unknown>
  const out: { codeMode?: boolean; mode?: ClaudeApprovalMode; remember?: boolean } = {}
  if (typeof v.codeMode === "boolean") out.codeMode = v.codeMode
  if (typeof v.mode === "string" && (APPROVAL_MODES as readonly string[]).includes(v.mode)) out.mode = v.mode as ClaudeApprovalMode
  if (typeof v.remember === "boolean") out.remember = v.remember
  return Object.keys(out).length > 0 ? out : undefined
}

/** The effective defaults for new chats (stored values over the shipped ones). */
export function resolveChatDefaults(registry: Pick<ClaudeMultiuserRegistry, "chatDefaults">): ClaudeChatDefaults {
  return { ...SHIPPED_CHAT_DEFAULTS, ...(registry.chatDefaults ?? {}) }
}

export interface ResolveRegistryPathOptions {
  readonly homeDir?: string
  readonly env?: NodeJS.ProcessEnv
  readonly registryPath?: string
}

export interface ValidateProfileSlugResultOk {
  readonly ok: true
  readonly id: string
}

export interface ValidateErrorResult {
  readonly ok: false
  readonly error: string
}

export type ValidateProfileSlugResult = ValidateProfileSlugResultOk | ValidateErrorResult

export interface ValidateConfigDirOptions {
  readonly homeDir: string
  readonly registryPath?: string
  readonly existingDirs?: readonly { readonly id: string; readonly configDir: string }[]
  readonly selfId?: string
  readonly platform?: NodeJS.Platform
}

export interface ValidateConfigDirResultOk {
  readonly ok: true
  readonly configDir: string
}

export type ValidateConfigDirResult = ValidateConfigDirResultOk | ValidateErrorResult

export interface ResolveEffectiveProfilesOptions {
  readonly homeDir?: string
  readonly env?: NodeJS.ProcessEnv
  readonly registryPath?: string
  readonly optionProfiles?: readonly ClaudeProfileOption[]
  readonly profiles?: readonly ClaudeProfileOption[]
  readonly autoCompactWindow?: number
  readonly registry?: ClaudeMultiuserRegistry
  readonly platform?: NodeJS.Platform
}

export interface EffectiveProfilesResult {
  readonly profiles: readonly ClaudeProfileInfo[]
  readonly metadataById: Readonly<Record<string, ClaudeProfileMetadata>>
  readonly registry: ClaudeMultiuserRegistry
  readonly registryPath: string
}

export interface AddProfileOptions {
  readonly name: string
  readonly id?: string
  readonly configDir?: string
  readonly autoCompactWindow?: number
  readonly homeDir?: string
  readonly env?: NodeJS.ProcessEnv
  readonly registryPath?: string
  readonly optionProfiles?: readonly ClaudeProfileOption[]
  readonly platform?: NodeJS.Platform
}

export interface AddProfileResult {
  readonly profile: ClaudeProfileInfo
  readonly registry: ClaudeMultiuserRegistry
  readonly registryPath: string
}

export interface RemoveProfileOptions {
  readonly profileId: string
  readonly deleteConfigDir?: boolean
  readonly homeDir?: string
  readonly env?: NodeJS.ProcessEnv
  readonly registryPath?: string
  readonly optionProfiles?: readonly ClaudeProfileOption[]
  readonly platform?: NodeJS.Platform
}

export interface RemoveProfileResult {
  readonly removedId: string
  readonly deletedConfigDir: boolean
  readonly disabledAutoDiscovery: boolean
  readonly registry: ClaudeMultiuserRegistry
  readonly registryPath: string
}

const REGISTRY_FILENAME = "claude-multiuser.json"
const LOCK_STALE_MS = 15_000
const LOCK_TIMEOUT_MS = 5_000
const LOCK_POLL_MS = 15
const WIN32_RENAME_RETRIES = 8

const inProcessMutexes = new Map<string, Promise<void>>()

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}

function getEnvValue(env: NodeJS.ProcessEnv, key: string): string | undefined {
  if (key in env) return env[key]
  const lower = key.toLowerCase()
  for (const k of Object.keys(env)) {
    if (k.toLowerCase() === lower) return env[k]
  }
  return undefined
}

function normalizeCompactWindow(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.round(value)
    : fallback
}

export function formatDefaultProfileName(id: string): string {
  const match = /^claude([1-9]\d*)$/i.exec(id)
  if (match) return `Claude ${match[1]}`
  return id
}

export function expandHomeDir(rawPath: string, home: string): string {
  const trimmed = rawPath.trim()
  if (trimmed === "~") return resolve(home)
  if (trimmed.startsWith("~/") || trimmed.startsWith("~\\")) {
    return resolve(home, trimmed.slice(2))
  }
  return resolve(trimmed)
}

/**
 * Converts an absolute directory inside `homeDir` into portable `~/.claude-...` form
 * for storage in `claude-multiuser.json`.
 */
export function toPortableConfigDir(absDir: string, homeDir: string): string {
  const resolvedHome = resolve(homeDir)
  const resolvedDir = resolve(absDir)
  const rel = relative(resolvedHome, resolvedDir)
  if (rel && !rel.startsWith("..") && !isAbsolute(rel)) {
    return `~/${rel.replace(/\\/g, "/")}`
  }
  return resolvedDir
}

/**
 * Resolves the single-source-of-truth registry file path (`claude-multiuser.json`).
 * Precedence: `options.registryPath` -> `OPENCODE_CONFIG_DIR` -> absolute `XDG_CONFIG_HOME/opencode`
 * -> `~/.config/opencode/claude-multiuser.json`.
 *
 * When `options.homeDir` is supplied without `options.env`, host `OPENCODE_CONFIG_DIR` and
 * `XDG_CONFIG_HOME` are ignored for test isolation.
 */
export function resolveRegistryPath(options?: ResolveRegistryPathOptions): string {
  const home = options?.homeDir ? resolve(options.homeDir) : homedir()

  if (typeof options?.registryPath === "string" && options.registryPath.trim()) {
    return expandHomeDir(options.registryPath, home)
  }

  const effectiveEnv: NodeJS.ProcessEnv =
    options?.env !== undefined
      ? options.env
      : options?.homeDir !== undefined
        ? {}
        : process.env

  const openCodeConfigDir = getEnvValue(effectiveEnv, "OPENCODE_CONFIG_DIR")?.trim()
  if (openCodeConfigDir) {
    return join(expandHomeDir(openCodeConfigDir, home), REGISTRY_FILENAME)
  }

  const xdgConfigHome = getEnvValue(effectiveEnv, "XDG_CONFIG_HOME")?.trim()
  if (xdgConfigHome && isAbsolute(xdgConfigHome)) {
    return normalize(join(xdgConfigHome, "opencode", REGISTRY_FILENAME))
  }

  return join(home, ".config", "opencode", REGISTRY_FILENAME)
}

/**
 * Suggests a valid profile slug from a user-entered display name.
 * Numeric Claude names like `"Claude 2"` -> `"claude2"`; others like `"Work"` -> `"claude-work"`.
 */
export function suggestProfileSlug(displayName: string): string {
  const trimmed = displayName.trim()
  const numericMatch = /^claude[\s_-]*([1-9]\d*)$/i.exec(trimmed)
  if (numericMatch) {
    return `claude${numericMatch[1]}`.slice(0, PROFILE_SLUG_MAX_LENGTH)
  }

  const normalized = trimmed
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")

  let slug: string
  if (!normalized || normalized === "claude") {
    slug = "claude-profile"
  } else if (/^claude([1-9]\d*)$/.test(normalized)) {
    slug = normalized
  } else if (normalized.startsWith("claude-")) {
    slug = normalized
  } else {
    slug = `claude-${normalized}`
  }

  if (slug.length > PROFILE_SLUG_MAX_LENGTH) {
    slug = slug.slice(0, PROFILE_SLUG_MAX_LENGTH).replace(/-+$/g, "")
  }

  if (RESERVED_PROFILE_SLUGS.has(slug)) {
    const suffix = "-profile"
    const maxPrefix = PROFILE_SLUG_MAX_LENGTH - suffix.length
    slug = `${slug.slice(0, maxPrefix).replace(/-+$/g, "")}${suffix}`
  }

  if (!PROFILE_SLUG_REGEX.test(slug) || slug.length < PROFILE_SLUG_MIN_LENGTH) {
    return "claude-profile"
  }
  return slug
}

/** Validates a profile ID slug against syntax, length, and reserved provider IDs. */
export function validateProfileSlug(rawId: string): ValidateProfileSlugResult {
  const id = typeof rawId === "string" ? rawId.trim() : ""
  if (!id) {
    return { ok: false, error: "Profile ID is required" }
  }
  if (id.length < PROFILE_SLUG_MIN_LENGTH || id.length > PROFILE_SLUG_MAX_LENGTH) {
    return {
      ok: false,
      error: `Profile ID must be between ${PROFILE_SLUG_MIN_LENGTH} and ${PROFILE_SLUG_MAX_LENGTH} characters`,
    }
  }
  if (RESERVED_PROFILE_SLUGS.has(id.toLowerCase())) {
    return { ok: false, error: `Profile ID "${id}" is reserved` }
  }
  if (!PROFILE_SLUG_REGEX.test(id)) {
    return {
      ok: false,
      error: "Profile ID must start with a lowercase letter and contain only a-z, 0-9, and single hyphens",
    }
  }
  return { ok: true, id }
}

/** Derives the default isolated config folder under `homeDir` for a valid profile ID. */
export function deriveDefaultConfigDir(id: string, homeDir: string): string {
  const numericMatch = /^claude([1-9]\d*)$/.exec(id)
  if (numericMatch) {
    return join(homeDir, `.claude${numericMatch[1]}`)
  }
  if (id.startsWith("claude-")) {
    return join(homeDir, `.${id}`)
  }
  return join(homeDir, `.claude-${id}`)
}

function isCaseInsensitivePlatform(platform: NodeJS.Platform): boolean {
  return platform === "win32" || platform === "darwin"
}

function resolveDeepestRealPath(targetPath: string): string {
  const resolved = resolve(targetPath)
  const pending: string[] = []
  let cursor = resolved

  while (true) {
    try {
      const real = realpathSync(cursor)
      return pending.length > 0 ? resolve(real, ...pending.reverse()) : real
    } catch {
      const parent = dirname(cursor)
      if (parent === cursor) {
        return resolved
      }
      pending.push(basename(cursor))
      cursor = parent
    }
  }
}

function canonicalizeForCompare(targetPath: string, platform: NodeJS.Platform): string {
  const real = resolveDeepestRealPath(targetPath)
  const root = parse(real).root
  const stripped = real.length > root.length ? real.replace(/[\\/]+$/, "") : real
  return isCaseInsensitivePlatform(platform) ? stripped.toLowerCase() : stripped
}

function isSameOrDescendant(candidate: string, ancestor: string, platform: NodeJS.Platform): boolean {
  if (candidate === ancestor) return true
  const root = parse(ancestor).root
  const cmpRoot = isCaseInsensitivePlatform(platform) ? root.toLowerCase() : root
  if (ancestor === cmpRoot) {
    return candidate.startsWith(ancestor)
  }
  return candidate.startsWith(`${ancestor}\\`) || candidate.startsWith(`${ancestor}/`)
}

function pathsOverlap(a: string, b: string, platform: NodeJS.Platform): boolean {
  return isSameOrDescendant(a, b, platform) || isSameOrDescendant(b, a, platform)
}

function isFilesystemRoot(resolvedPath: string): boolean {
  const { root } = parse(resolvedPath)
  return resolvedPath === root || resolvedPath.replace(/[\\/]+$/, "") === root.replace(/[\\/]+$/, "")
}

function checkProtectedConfigDir(
  rawDir: string,
  options: ValidateConfigDirOptions,
): ValidateErrorResult | { readonly ok: true; readonly expanded: string; readonly canonical: string; readonly platform: NodeJS.Platform } {
  const trimmed = typeof rawDir === "string" ? rawDir.trim() : ""
  if (!trimmed) {
    return { ok: false, error: "Profile config directory is required" }
  }

  const platform = options.platform ?? process.platform
  const home = resolve(options.homeDir)
  const expanded = expandHomeDir(trimmed, home)

  if (isFilesystemRoot(expanded)) {
    return { ok: false, error: "Profile config directory cannot be a filesystem root" }
  }

  const canonicalTarget = canonicalizeForCompare(expanded, platform)
  const canonicalHome = canonicalizeForCompare(home, platform)
  const canonicalTmp = canonicalizeForCompare(tmpdir(), platform)
  const canonicalClaudeZero = canonicalizeForCompare(join(home, ".claude"), platform)
  const effectiveRegistryPath = options.registryPath
    ? expandHomeDir(options.registryPath, home)
    : resolveRegistryPath({ homeDir: home })
  const canonicalOpenCodeDir = canonicalizeForCompare(dirname(effectiveRegistryPath), platform)

  if (isSameOrDescendant(canonicalHome, canonicalTarget, platform)) {
    return { ok: false, error: "Profile config directory cannot be or contain your home directory" }
  }

  if (isSameOrDescendant(canonicalTmp, canonicalTarget, platform)) {
    return { ok: false, error: "Profile config directory cannot be or contain the system temp directory" }
  }

  if (pathsOverlap(canonicalTarget, canonicalClaudeZero, platform)) {
    return { ok: false, error: "Profile config directory cannot use or overlap ~/.claude" }
  }

  if (pathsOverlap(canonicalTarget, canonicalOpenCodeDir, platform)) {
    return { ok: false, error: "Profile config directory cannot overlap the OpenCode config directory" }
  }

  return { ok: true, expanded, canonical: canonicalTarget, platform }
}

/**
 * Validates that a profile config directory is safe, isolated from `~/.claude` / `homeDir` /
 * root / `tmpdir()` / OpenCode config dir, not an existing file, and non-overlapping with other profiles.
 */
export function validateProfileConfigDir(
  rawDir: string,
  options: ValidateConfigDirOptions,
): ValidateConfigDirResult {
  const baseCheck = checkProtectedConfigDir(rawDir, options)
  if (!baseCheck.ok) return baseCheck

  const { expanded, canonical, platform } = baseCheck
  const home = resolve(options.homeDir)

  try {
    const lst = lstatSync(expanded)
    const st = lst.isSymbolicLink() ? statSync(expanded) : lst
    if (!st.isDirectory()) {
      return { ok: false, error: `Config path already exists and is not a directory: ${expanded}` }
    }
  } catch (err: any) {
    if (err?.code && err.code !== "ENOENT") {
      return { ok: false, error: `Cannot inspect config path ${expanded}: ${err.message}` }
    }
    // Check if expanded itself is a broken symlink
    try {
      const lst = lstatSync(expanded)
      if (lst.isSymbolicLink()) {
        return { ok: false, error: `Config path is a broken symbolic link: ${expanded}` }
      }
    } catch {
      // Does not exist yet, which is valid
    }
  }

  for (const existing of options.existingDirs ?? []) {
    if (options.selfId && existing.id === options.selfId) continue
    const otherExpanded = expandHomeDir(existing.configDir, home)
    const canonicalOther = canonicalizeForCompare(otherExpanded, platform)
    if (pathsOverlap(canonical, canonicalOther, platform)) {
      return {
        ok: false,
        error: `Config directory overlaps with existing profile "${existing.id}" (${otherExpanded})`,
      }
    }
  }

  return { ok: true, configDir: expanded }
}

/**
 * Asserts a directory is safe to recursively delete on disk before removing a profile folder.
 * Throws an `Error` if the path points to or overlaps protected locations or another profile.
 */
export function assertSafeToDeleteConfigDir(
  rawDir: string,
  options: ValidateConfigDirOptions,
): string {
  const check = checkProtectedConfigDir(rawDir, options)
  if (!check.ok) {
    throw new Error(`Refusing to delete unsafe directory: ${check.error}`)
  }

  const { expanded, canonical, platform } = check
  const home = resolve(options.homeDir)

  for (const existing of options.existingDirs ?? []) {
    if (options.selfId && existing.id === options.selfId) continue
    const otherExpanded = expandHomeDir(existing.configDir, home)
    const canonicalOther = canonicalizeForCompare(otherExpanded, platform)
    if (pathsOverlap(canonical, canonicalOther, platform)) {
      throw new Error(
        `Refusing to delete directory overlapping profile "${existing.id}": ${otherExpanded}`,
      )
    }
  }

  try {
    const lst = lstatSync(expanded)
    if (lst.isSymbolicLink()) {
      const resolvedTarget = realpathSync(expanded)
      const targetCheck = checkProtectedConfigDir(resolvedTarget, options)
      if (!targetCheck.ok) {
        throw new Error(`Refusing to delete symlink targeting protected directory: ${targetCheck.error}`)
      }
    } else if (!lst.isDirectory()) {
      throw new Error(`Refusing to delete non-directory path: ${expanded}`)
    }
  } catch (err: any) {
    if (err?.code !== "ENOENT") {
      throw err
    }
  }

  return expanded
}

function emptyRegistry(): ClaudeMultiuserRegistry {
  return {
    version: 1,
    profiles: [],
    disabledIds: [],
  }
}

function normalizeRegistry(raw: unknown): ClaudeMultiuserRegistry {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("Invalid claude-multiuser registry: expected a JSON object")
  }

  const obj = raw as Record<string, unknown>
  if (obj.version !== undefined && obj.version !== 1) {
    throw new Error(`Unsupported claude-multiuser registry version: ${String(obj.version)}`)
  }

  const profiles: ClaudeRegistryProfileEntry[] = []
  if (Array.isArray(obj.profiles)) {
    const seen = new Set<string>()
    for (const item of obj.profiles) {
      if (!item || typeof item !== "object" || Array.isArray(item)) continue
      const rec = item as Record<string, unknown>
      const id = typeof rec.id === "string" ? rec.id.trim() : ""
      const configDir = typeof rec.configDir === "string" ? rec.configDir.trim() : ""
      if (!id || !configDir || seen.has(id)) continue
      seen.add(id)
      const entry: ClaudeRegistryProfileEntry = {
        id,
        ...(typeof rec.name === "string" && rec.name.trim() ? { name: rec.name.trim() } : {}),
        configDir,
        ...(typeof rec.autoCompactWindow === "number" &&
        Number.isFinite(rec.autoCompactWindow) &&
        rec.autoCompactWindow > 0
          ? { autoCompactWindow: Math.round(rec.autoCompactWindow) }
          : {}),
        ...(rec.source === "config" ||
        rec.source === "custom" ||
        rec.source === "discovered" ||
        rec.source === "default"
          ? { source: rec.source }
          : {}),
        ...(typeof rec.createdAt === "string" ? { createdAt: rec.createdAt } : {}),
        ...(typeof rec.updatedAt === "string" ? { updatedAt: rec.updatedAt } : {}),
      }
      profiles.push(entry)
    }
  }

  const disabledIds: string[] = []
  if (Array.isArray(obj.disabledIds)) {
    const seenDisabled = new Set<string>()
    for (const id of obj.disabledIds) {
      if (typeof id !== "string") continue
      const trimmed = id.trim()
      if (!trimmed || seenDisabled.has(trimmed)) continue
      seenDisabled.add(trimmed)
      disabledIds.push(trimmed)
    }
  }

  return {
    version: 1,
    profiles,
    disabledIds,
    ...(typeof obj.claudePath === "string" && obj.claudePath.trim()
      ? { claudePath: obj.claudePath.trim() }
      : {}),
    ...(typeof obj.defaultAutoCompactWindow === "number" &&
    Number.isFinite(obj.defaultAutoCompactWindow) &&
    obj.defaultAutoCompactWindow > 0
      ? { defaultAutoCompactWindow: Math.round(obj.defaultAutoCompactWindow) }
      : {}),
    ...(normalizeChatDefaults(obj.chatDefaults) ? { chatDefaults: normalizeChatDefaults(obj.chatDefaults) } : {}),
  }
}

/** Updates the defaults for new chats (under the registry lock) and returns the effective ones. */
export async function updateChatDefaults(
  registryPath: string,
  patch: Partial<ClaudeChatDefaults>,
  options?: {
    /** Apply only if "remember my last choice" is on in the file (checked under the lock). */
    readonly onlyIfRemember?: boolean
    /** Runs under the lock right after the write (e.g. to record the file's new hash). */
    readonly afterWrite?: () => void
  },
): Promise<ClaudeChatDefaults> {
  const clean = normalizeChatDefaults(patch) ?? {}
  return withRegistryLock(registryPath, async () => {
    const registry = readRegistry(registryPath)
    const current = resolveChatDefaults(registry)
    if (options?.onlyIfRemember && !current.remember) return current
    const chatDefaults = { ...(registry.chatDefaults ?? {}), ...clean }
    await writeRegistryAtomicUnlocked(registryPath, { ...registry, chatDefaults })
    options?.afterWrite?.()
    return resolveChatDefaults({ chatDefaults })
  })
}

/** Reads and validates `claude-multiuser.json`, returning an empty v1 registry if missing. */
export function readRegistry(registryPath: string): ClaudeMultiuserRegistry {
  const resolved = resolve(registryPath)
  let rawText: string
  try {
    rawText = readFileSync(resolved, "utf8")
  } catch (err: any) {
    if (err?.code === "ENOENT") {
      return emptyRegistry()
    }
    throw err
  }

  if (isBlankFileText(rawText)) {
    return emptyRegistry()
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(rawText)
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    throw new Error(`Malformed JSON in registry ${resolved}: ${msg}`)
  }

  return normalizeRegistry(parsed)
}

/** Ensures a profile config directory exists with secure `0o700` permissions on POSIX. */
export function ensureSecureProfileDir(configDir: string): void {
  const resolved = resolve(configDir)
  // A new profile folder outside the user's own folder is made private on Windows too.
  createPrivateDir(resolved)
  const st = statSync(resolved)
  if (!st.isDirectory()) {
    throw new Error(`Profile config path is not a directory: ${resolved}`)
  }
  if (process.platform !== "win32") {
    chmodSync(resolved, 0o700)
  }
}

async function withInProcessMutex<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const previous = inProcessMutexes.get(key) ?? Promise.resolve()
  let release!: () => void
  const current = new Promise<void>((res) => {
    release = res
  })
  const tail = previous.then(() => current, () => current)
  inProcessMutexes.set(key, tail)

  await previous.catch(() => {})
  try {
    return await fn()
  } finally {
    release()
    if (inProcessMutexes.get(key) === tail) {
      inProcessMutexes.delete(key)
    }
  }
}

async function acquireLockfile(lockPath: string): Promise<void> {
  const deadline = Date.now() + LOCK_TIMEOUT_MS
  while (true) {
    try {
      const fd = openSync(lockPath, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY, 0o600)
      try {
        writeSync(fd, `${process.pid}\n`)
      } finally {
        closeSync(fd)
      }
      return
    } catch (err: any) {
      if (err?.code !== "EEXIST") {
        throw err
      }
      try {
        const st = statSync(lockPath)
        if (Date.now() - st.mtimeMs > LOCK_STALE_MS) {
          unlinkSync(lockPath)
          continue
        }
      } catch {
        // Lockfile disappeared or unreadable; retry immediately
        continue
      }
      if (Date.now() >= deadline) {
        throw new Error(`Timed out waiting for registry lock: ${lockPath}`)
      }
      await sleep(LOCK_POLL_MS)
    }
  }
}

async function withRegistryLock<T>(registryPath: string, fn: () => Promise<T>): Promise<T> {
  const resolved = resolve(registryPath)
  const mutexKey = process.platform === "win32" || process.platform === "darwin"
    ? resolved.toLowerCase()
    : resolved

  return withInProcessMutex(mutexKey, async () => {
    const parent = dirname(resolved)
    mkdirSync(parent, { recursive: true, mode: 0o700 })
    if (process.platform !== "win32") {
      try {
        chmodSync(parent, 0o700)
      } catch {}
    }

    const lockPath = `${resolved}.lock`
    await acquireLockfile(lockPath)
    try {
      return await fn()
    } finally {
      try {
        unlinkSync(lockPath)
      } catch {}
    }
  })
}

async function writeRegistryAtomicUnlocked(
  registryPath: string,
  data: ClaudeMultiuserRegistry,
): Promise<void> {
  const resolved = resolve(registryPath)
  const normalized = normalizeRegistry(data)
  const payload = `${JSON.stringify(normalized, null, 2)}\n`
  const parent = dirname(resolved)
  mkdirSync(parent, { recursive: true, mode: 0o700 })

  const tmpPath = `${resolved}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`
  let fd: number | undefined
  try {
    fd = openSync(tmpPath, constants.O_WRONLY | constants.O_CREAT | constants.O_TRUNC, 0o600)
    const buf = Buffer.from(payload, "utf8")
    let offset = 0
    while (offset < buf.length) {
      offset += writeSync(fd, buf, offset, buf.length - offset)
    }
    fsyncSync(fd)
    closeSync(fd)
    fd = undefined

    let lastErr: unknown
    for (let attempt = 0; attempt <= WIN32_RENAME_RETRIES; attempt++) {
      try {
        renameSync(tmpPath, resolved)
        lastErr = undefined
        break
      } catch (err: any) {
        lastErr = err
        const retryable =
          process.platform === "win32" &&
          (err?.code === "EPERM" || err?.code === "EBUSY" || err?.code === "EACCES")
        if (!retryable || attempt === WIN32_RENAME_RETRIES) {
          throw err
        }
        await sleep(15 * (attempt + 1))
      }
    }
    if (lastErr) throw lastErr

    if (process.platform !== "win32") {
      chmodSync(resolved, 0o600)
    }
  } catch (err) {
    if (fd !== undefined) {
      try {
        closeSync(fd)
      } catch {}
    }
    try {
      unlinkSync(tmpPath)
    } catch {}
    throw err
  }
}

/**
 * Atomically writes `claude-multiuser.json` using an in-process mutex, lockfile,
 * temp-file write + `fsync` + `rename` (with Windows `EPERM`/`EBUSY` retry), and `0o600` on POSIX.
 */
export async function writeRegistryAtomic(
  registryPath: string,
  data: ClaudeMultiuserRegistry,
): Promise<void> {
  await withRegistryLock(registryPath, () => writeRegistryAtomicUnlocked(registryPath, data))
}

function isDirectoryEntry(
  parentDir: string,
  entryName: string,
  isDir: boolean,
  isSymlink: boolean,
): boolean {
  if (isDir) return true
  if (!isSymlink) return false
  try {
    return statSync(join(parentDir, entryName)).isDirectory()
  } catch {
    return false
  }
}

function tryAcceptTierEntry(
  candidate: {
    readonly id: string
    readonly name: string
    readonly rawConfigDir: string
    readonly autoCompactWindow: number
    readonly source: ClaudeProfileSource
    readonly removable: boolean
  },
  home: string,
  regPath: string,
  platform: NodeJS.Platform,
  accepted: ClaudeProfileInfo[],
  metadataById: Record<string, ClaudeProfileMetadata>,
  seenIds: Set<string>,
): void {
  const slugRes = validateProfileSlug(candidate.id)
  if (!slugRes.ok || seenIds.has(slugRes.id)) return

  const dirRes = validateProfileConfigDir(candidate.rawConfigDir, {
    homeDir: home,
    registryPath: regPath,
    existingDirs: accepted,
    platform,
  })
  if (!dirRes.ok) return

  seenIds.add(slugRes.id)
  accepted.push({
    id: slugRes.id,
    name: candidate.name,
    configDir: dirRes.configDir,
    autoCompactWindow: candidate.autoCompactWindow,
  })
  metadataById[slugRes.id] = {
    source: candidate.source,
    removable: candidate.removable,
  }
}

/**
 * Computes effective profiles using 3-tier merge precedence:
 * 1. `opencode.jsonc` `optionProfiles` (non-removable `"config"`)
 * 2. `claude-multiuser.json` registry entries (removable `"custom"`)
 * 3. `~/.claudeN` auto-discovery (only when `optionProfiles` is empty; respects `disabledIds`),
 *    synthesizing default `claude1` (`"default"`) on fresh install when none exist.
 */
export function resolveEffectiveProfiles(
  options?: ResolveEffectiveProfilesOptions,
): EffectiveProfilesResult {
  const home = options?.homeDir ? resolve(options.homeDir) : homedir()
  const platform = options?.platform ?? process.platform
  const regPath = resolveRegistryPath({
    homeDir: options?.homeDir,
    env: options?.env,
    registryPath: options?.registryPath,
  })
  const registry = options?.registry ?? readRegistry(regPath)
  const defaultWindow = normalizeCompactWindow(
    options?.autoCompactWindow ?? registry.defaultAutoCompactWindow,
    DEFAULT_AUTO_COMPACT_WINDOW,
  )

  const optionProfiles = options?.optionProfiles ?? options?.profiles ?? []
  const hasOptionProfiles = Array.isArray(optionProfiles) && optionProfiles.length > 0

  const profiles: ClaudeProfileInfo[] = []
  const metadataById: Record<string, ClaudeProfileMetadata> = {}
  const seenIds = new Set<string>()

  // Tier 1: opencode.jsonc plugin options.profiles
  if (hasOptionProfiles) {
    for (let i = 0; i < optionProfiles.length; i++) {
      const opt = optionProfiles[i]
      if (!opt || typeof opt.configDir !== "string" || !opt.configDir.trim()) continue
      const id = (typeof opt.id === "string" && opt.id.trim()) || `claude${i + 1}`
      const name = (typeof opt.name === "string" && opt.name.trim()) || formatDefaultProfileName(id)
      tryAcceptTierEntry(
        {
          id,
          name,
          rawConfigDir: opt.configDir,
          autoCompactWindow: normalizeCompactWindow(opt.autoCompactWindow, defaultWindow),
          source: "config",
          removable: false,
        },
        home,
        regPath,
        platform,
        profiles,
        metadataById,
        seenIds,
      )
    }
  }

  // Tier 2: claude-multiuser.json entries
  for (const entry of registry.profiles) {
    const name = entry.name?.trim() || formatDefaultProfileName(entry.id)
    const source: ClaudeProfileSource =
      entry.source === "discovered" || entry.source === "default" ? entry.source : "custom"
    tryAcceptTierEntry(
      {
        id: entry.id,
        name,
        rawConfigDir: entry.configDir,
        autoCompactWindow: normalizeCompactWindow(entry.autoCompactWindow, defaultWindow),
        source,
        removable: true,
      },
      home,
      regPath,
      platform,
      profiles,
      metadataById,
      seenIds,
    )
  }

  // Tier 3: ~/.claudeN auto-discovery (only when options.profiles is empty)
  const disabledSet = new Set(registry.disabledIds)
  if (!hasOptionProfiles) {
    const discoveredIndices: number[] = []
    try {
      const entries = readdirSync(home, { withFileTypes: true })
      for (const entry of entries) {
        const match = /^\.claude([1-9]\d*)$/.exec(entry.name)
        if (!match) continue
        if (!isDirectoryEntry(home, entry.name, entry.isDirectory(), entry.isSymbolicLink())) {
          continue
        }
        discoveredIndices.push(Number(match[1]))
      }
    } catch {
      // Ignore unreadable homeDir and fall back cleanly
    }

    discoveredIndices.sort((a, b) => a - b)
    for (const n of discoveredIndices) {
      const id = `claude${n}`
      if (disabledSet.has(id) || seenIds.has(id)) continue
      tryAcceptTierEntry(
        {
          id,
          name: `Claude ${n}`,
          rawConfigDir: join(home, `.claude${n}`),
          autoCompactWindow: defaultWindow,
          source: "discovered",
          removable: true,
        },
        home,
        regPath,
        platform,
        profiles,
        metadataById,
        seenIds,
      )
    }

    // Fresh install default: synthesize claude1 when no profiles exist and claude1 isn't disabled
    if (profiles.length === 0 && !disabledSet.has("claude1")) {
      tryAcceptTierEntry(
        {
          id: "claude1",
          name: "Claude 1",
          rawConfigDir: join(home, ".claude1"),
          autoCompactWindow: defaultWindow,
          source: "default",
          removable: true,
        },
        home,
        regPath,
        platform,
        profiles,
        metadataById,
        seenIds,
      )
    }
  }

  return {
    profiles,
    metadataById,
    registry,
    registryPath: regPath,
  }
}

/** Validates, creates a secure directory for, and atomically persists a new profile. */
export async function addProfileToRegistry(options: AddProfileOptions): Promise<AddProfileResult> {
  const home = options.homeDir ? resolve(options.homeDir) : homedir()
  const platform = options.platform ?? process.platform
  const regPath = resolveRegistryPath({
    homeDir: options.homeDir,
    env: options.env,
    registryPath: options.registryPath,
  })

  const rawName = typeof options.name === "string" ? options.name.trim() : ""
  const rawExplicitId = typeof options.id === "string" ? options.id.trim() : ""
  if (!rawName && !rawExplicitId) {
    throw new Error("Profile display name or ID is required")
  }

  const candidateId = rawExplicitId || suggestProfileSlug(rawName)
  const slugRes = validateProfileSlug(candidateId)
  if (!slugRes.ok) {
    throw new Error(slugRes.error)
  }
  const id = slugRes.id
  const displayName = rawName || formatDefaultProfileName(id)

  return withRegistryLock(regPath, async () => {
    const registry = readRegistry(regPath)
    const effective = resolveEffectiveProfiles({
      homeDir: options.homeDir,
      env: options.env,
      registryPath: regPath,
      optionProfiles: options.optionProfiles,
      registry,
      platform,
    })

    if (effective.profiles.some((p) => p.id === id) || registry.profiles.some((p) => p.id === id)) {
      throw new Error(`Profile "${id}" already exists`)
    }

    const rawConfigDir = options.configDir?.trim() || deriveDefaultConfigDir(id, home)
    const dirRes = validateProfileConfigDir(rawConfigDir, {
      homeDir: home,
      registryPath: regPath,
      existingDirs: effective.profiles,
      platform,
    })
    if (!dirRes.ok) {
      throw new Error(dirRes.error)
    }

    ensureSecureProfileDir(dirRes.configDir)

    const defaultWindow = normalizeCompactWindow(
      registry.defaultAutoCompactWindow,
      DEFAULT_AUTO_COMPACT_WINDOW,
    )
    const explicitWindow =
      options.autoCompactWindow !== undefined
        ? normalizeCompactWindow(options.autoCompactWindow, defaultWindow)
        : undefined
    const effectiveWindow = explicitWindow ?? defaultWindow

    const nowIso = new Date().toISOString()
    const newEntry: ClaudeRegistryProfileEntry = {
      id,
      name: displayName,
      configDir: toPortableConfigDir(dirRes.configDir, home),
      ...(explicitWindow !== undefined ? { autoCompactWindow: explicitWindow } : {}),
      source: "custom",
      createdAt: nowIso,
      updatedAt: nowIso,
    }

    const nextRegistry: ClaudeMultiuserRegistry = {
      ...registry,
      version: 1,
      profiles: [...registry.profiles, newEntry],
      disabledIds: registry.disabledIds.filter((disabledId) => disabledId !== id),
    }

    await writeRegistryAtomicUnlocked(regPath, nextRegistry)

    return {
      profile: {
        id,
        name: displayName,
        configDir: dirRes.configDir,
        autoCompactWindow: effectiveWindow,
      },
      registry: nextRegistry,
      registryPath: regPath,
    }
  })
}

function isAutoDiscoveredSlot(id: string, configDir: string, home: string, platform: NodeJS.Platform): boolean {
  const m = /^claude([1-9]\d*)$/.exec(id)
  if (!m) return false
  const defaultDir = join(home, `.claude${m[1]}`)
  return (
    canonicalizeForCompare(configDir, platform) === canonicalizeForCompare(defaultDir, platform)
  )
}

/**
 * Removes a profile from `claude-multiuser.json`, suppresses auto-discovered `~/.claudeN`
 * folders via `disabledIds` when kept on disk, and safely deletes the folder if requested.
 */
export async function removeProfileFromRegistry(
  options: RemoveProfileOptions,
): Promise<RemoveProfileResult> {
  const home = options.homeDir ? resolve(options.homeDir) : homedir()
  const platform = options.platform ?? process.platform
  const profileId = typeof options.profileId === "string" ? options.profileId.trim() : ""
  if (!profileId) {
    throw new Error("Profile ID is required")
  }

  const regPath = resolveRegistryPath({
    homeDir: options.homeDir,
    env: options.env,
    registryPath: options.registryPath,
  })

  return withRegistryLock(regPath, async () => {
    const registry = readRegistry(regPath)
    const effective = resolveEffectiveProfiles({
      homeDir: options.homeDir,
      env: options.env,
      registryPath: regPath,
      optionProfiles: options.optionProfiles,
      registry,
      platform,
    })

    const targetProfile = effective.profiles.find((p) => p.id === profileId)
    const meta = effective.metadataById[profileId]
    const registryEntry = registry.profiles.find((p) => p.id === profileId)

    if (!targetProfile && !registryEntry) {
      throw new Error(`Unknown Claude profile: ${profileId}`)
    }
    if (meta && !meta.removable) {
      throw new Error(`Profile "${profileId}" is defined in opencode.jsonc and cannot be removed`)
    }

    const targetConfigDir = targetProfile
      ? targetProfile.configDir
      : expandHomeDir(registryEntry!.configDir, home)

    let deletedConfigDir = false
    if (options.deleteConfigDir) {
      const safeDir = assertSafeToDeleteConfigDir(targetConfigDir, {
        homeDir: home,
        registryPath: regPath,
        existingDirs: effective.profiles,
        selfId: profileId,
        platform,
      })
      if (existsSync(safeDir)) {
        rmSync(safeDir, { recursive: true, force: true })
        deletedConfigDir = true
      }
    }

    const nextProfiles = registry.profiles.filter((p) => p.id !== profileId)
    const keepAutoFolder =
      !options.deleteConfigDir &&
      (meta?.source === "discovered" ||
        meta?.source === "default" ||
        (isAutoDiscoveredSlot(profileId, targetConfigDir, home, platform) &&
          existsSync(targetConfigDir)))

    const nextDisabled = new Set(registry.disabledIds)
    let disabledAutoDiscovery = false
    if (keepAutoFolder) {
      nextDisabled.add(profileId)
      disabledAutoDiscovery = true
    } else if (options.deleteConfigDir) {
      nextDisabled.delete(profileId)
    }

    const nextRegistry: ClaudeMultiuserRegistry = {
      ...registry,
      version: 1,
      profiles: nextProfiles,
      disabledIds: [...nextDisabled],
    }

    await writeRegistryAtomicUnlocked(regPath, nextRegistry)

    return {
      removedId: profileId,
      deletedConfigDir,
      disabledAutoDiscovery,
      registry: nextRegistry,
      registryPath: regPath,
    }
  })
}
