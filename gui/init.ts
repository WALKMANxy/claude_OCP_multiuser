// Claude Multiuser: OpenCode Desktop GUI (Psychoscript, contract 1.22).
// The composer pill + Claude Controls popover, the profile manager and add-profile dialogs,
// and the palette/slash commands. Everything talks to the server half over the
// `claude-multiuser` RPC (src/rpc.ts) and its `rpc.claude-multiuser.*` events.
import plugin from "@opencode/plugin"
import ui from "@opencode/ui"

// ---------------------------------------------------------------------------------------------
// RPC shapes (mirrors src/rpc.ts; the GUI folder is loaded on its own, so it cannot import it)
// ---------------------------------------------------------------------------------------------

type ApprovalMode = "auto" | "accept-edits" | "default" | "plan"
type AuthState = "authenticated" | "unauthenticated" | "expired" | "unknown"
type LoginPhase =
  | "starting"
  | "awaiting_browser"
  | "awaiting_code"
  | "tty_required"
  | "verifying"
  | "authenticated"
  | "cancelled"
  | "timeout"
  | "error"

interface AuthInfo {
  status: AuthState
  accountEmail: string | null
  subscriptionType: string | null
  credentialExpiresAt: string | null
  checkedAt: number | null
  message: string | null
}
interface ProfileInfo {
  id: string
  name: string
  configDir: string
  autoCompactWindow: number
  source?: "default" | "discovered" | "config" | "custom"
  removable?: boolean
  auth?: AuthInfo
}
interface SessionState {
  sessionID: string
  profileId: string
  profileName: string
  mode: ApprovalMode
  chrome: boolean
  codeModeEnabled: boolean
  relayedToolCount: number
  busy: boolean
  connected: boolean
  claudeSessionId: string | null
  autoCompactWindow: number
  lastError: string | null
}
interface QuotaBucket {
  id: string
  label: string
  usedPercent: number
  remainingPercent: number
  resetLabel: string
}
interface ActivityWindow {
  window: string
  requests: number
  sessions: number
}
interface UsageSummary {
  profileId: string
  fetchedAt: number
  buckets: QuotaBucket[]
  activity: ActivityWindow[]
  credentialExpiresAt: string | null
  error: string | null
}
interface LiveQuota {
  at: number
  windows: { name: string; usedPercent: number; resetsAt: number | null; resetLabel: string | null }[]
}
interface Activity {
  id: string
  kind: "subagent" | "task"
  label: string
  description?: string
  startedAt: number
  tools: number
  lastAction?: string
  background?: boolean
  stoppable?: boolean
  backgroundable?: boolean
}
interface ChatDefaults {
  codeMode: boolean
  mode: ApprovalMode
  remember: boolean
}
interface LoginState {
  active: boolean
  phase: LoginPhase
  authUrl: string | null
  commandHint: string | null
  message: string | null
  submittingCode: boolean
  cancelling: boolean
}

type UsageMode = "cached" | "normal" | "force"
const USAGE_MODE_RANK: Record<UsageMode, number> = { cached: 0, normal: 1, force: 2 }
/** The server's answer to a cache read when it has nothing cached. */
const isEmptyUsage = (u: UsageSummary) => !u.error && u.buckets.length === 0 && u.fetchedAt === 0

const RPC_ID = "claude-multiuser"
const DEFAULT_AUTO_COMPACT_WINDOW = 400_000
const EXPIRY_WARNING_WINDOW_MS = 7 * 24 * 60 * 60 * 1000
const QUOTA_STEP = 5
const ERROR_BACKOFF_MS = 10_000
/** When a chat's first live-status request failed (plugins still loading): how soon it is tried again. */
const ACTIVITY_RETRY_MS = [1_500, 5_000, 15_000]

const PROFILE_ID_RE = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/
const RESERVED_PROFILE_IDS = new Set([
  "claude", "claude-agent", "anthropic", "openai", "google", "opencode", "copilot", "github-copilot",
  "bedrock", "vertex", "azure", "openrouter", "groq", "deepseek", "xai", "mistral", "cohere",
  "perplexity", "together", "fireworks", "ollama",
])

const MODE_OPTIONS: { id: ApprovalMode; label: string; detail: string }[] = [
  { id: "auto", label: "Auto", detail: "Approves edits and shell commands automatically." },
  { id: "accept-edits", label: "Accept edits", detail: "Approves file edits; prompts before shell commands." },
  { id: "default", label: "Ask", detail: "Prompts before file edits and shell commands." },
  { id: "plan", label: "Plan", detail: "Creates a plan before executing changes." },
]
const MODE_LABELS: Record<ApprovalMode, string> = { auto: "Auto", "accept-edits": "Accept edits", default: "Ask", plan: "Plan" }

/** The `/usage` bucket each reply's limit matches, as the server's `WINDOW_TO_BUCKET`. */
const LIVE_WINDOW_BUCKETS: Record<string, string> = {
  five_hour: "current-session",
  seven_day: "current-week-all-models",
}
const LIVE_WINDOW_LABELS: Record<string, string> = {
  five_hour: "Current session",
  seven_day: "Current week (all models)",
  seven_day_opus: "Current week (Opus)",
  seven_day_sonnet: "Current week (Sonnet)",
}

// ---------------------------------------------------------------------------------------------
// Formatting helpers (ported from src/gui.tsx)
// ---------------------------------------------------------------------------------------------

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

function runningSummary(items: Activity[]): string {
  const tasks = items.filter((i) => i.kind === "task").length
  const agents = items.length - tasks
  return [agents ? plural(agents, "agent", "agents") : "", tasks ? plural(tasks, "task", "tasks") : ""]
    .filter(Boolean)
    .join(" · ")
}

/** The pill's short form: "2 agents", "1 task", "3 running" (both). A workflow with agents listed is those agents. */
function pillSummary(items: Activity[]): string {
  const agents = items.filter((i) => i.kind !== "task").length
  const listed = (workflow: Activity) => items.some((i) => i.kind !== "task" && i.id.startsWith(`${workflow.id}:`))
  const tasks = items.filter((i) => i.kind === "task" && !listed(i)).length
  if (agents && tasks) return `${agents + tasks} running`
  return agents ? plural(agents, "agent", "agents") : tasks ? plural(tasks, "task", "tasks") : ""
}

function formatElapsed(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ${s % 60}s`
  return `${Math.floor(m / 60)}h ${m % 60}m`
}

function fmtErr(e: unknown): string {
  if (e instanceof Error) return e.message
  if (typeof e === "string") return e
  if (e && typeof e === "object") {
    const msg = (e as { message?: unknown }).message
    if (typeof msg === "string" && msg.trim()) return msg
  }
  try {
    return JSON.stringify(e) ?? String(e)
  } catch {
    return String(e)
  }
}

function formatAutoCompactChip(tokens: number | undefined): string {
  const n = typeof tokens === "number" && Number.isFinite(tokens) && tokens > 0 ? tokens : DEFAULT_AUTO_COMPACT_WINDOW
  return n >= 1000 ? `${Math.round(n / 1000)}k` : String(n)
}

function formatResetText(raw: string | null | undefined): string {
  // Drop the timezone suffix, e.g. "Dec 19, 6:30pm (Europe/Rome)": the times are already local.
  const cleaned = (raw ?? "").trim().replace(/^resets\s+/i, "").replace(/\s*\([^()]*\)\s*$/, "").trim()
  return cleaned ? `resets ${cleaned}` : ""
}

function formatActivityEntry(a: ActivityWindow): string {
  const reqs = a.requests.toLocaleString("en-US")
  const sessions = a.sessions.toLocaleString("en-US")
  return `${a.window}: ${reqs} req · ${sessions} ${a.sessions === 1 ? "session" : "sessions"}`
}

function formatExpiryWarning(expiresAt: string | null | undefined, nowMs: number): string | null {
  if (!expiresAt) return null
  const expMs = Date.parse(expiresAt)
  if (!Number.isFinite(expMs)) return null
  const diffMs = expMs - nowMs
  if (diffMs > EXPIRY_WARNING_WINDOW_MS) return null
  if (diffMs <= 0) return "Claude credentials expired. Sign in again to continue."
  const totalMins = Math.max(1, Math.ceil(diffMs / 60_000))
  const days = Math.floor(totalMins / (60 * 24))
  const hours = Math.ceil(totalMins / 60)
  const rel = days >= 1 ? plural(days, "day", "days") : hours >= 1 ? plural(hours, "hour", "hours") : `${totalMins}m`
  // Built by hand: OpenCode's GUI sandbox can answer toLocaleDateString with an ISO string.
  const exp = new Date(expMs)
  const dateStr = `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][exp.getMonth()]} ${exp.getDate()}`
  return `Credentials expire in ${rel} (${dateStr}).`
}

interface RefreshedModels {
  readonly profileId: string
  readonly name: string
  /** False when Claude Code gave no list: the kept one stays. */
  readonly updated: boolean
  readonly modelCount: number
}

/** "Work: 14 models", or that its list couldn't be fetched (the kept one stays). */
function fmtModelsToastBody(profiles: readonly RefreshedModels[]): string {
  return profiles.map((p) => (p.updated ? `${p.name}: ${p.modelCount} models` : `${p.name}: no answer, list unchanged`)).join("\n") || "No Claude profiles configured."
}

function fmtUsageToastBody(summary: UsageSummary): string {
  if (summary.error) return summary.error
  const lines = summary.buckets.map((b) => {
    const remaining = Math.max(0, Math.min(100, Math.round(b.remainingPercent)))
    const reset = formatResetText(b.resetLabel)
    return `${b.label}: ${remaining}% left${reset ? ` · ${reset}` : ""}`
  })
  if (summary.activity.length > 0) lines.push(summary.activity.map(formatActivityEntry).join(" · "))
  return lines.length ? lines.join("\n") : "No quota data available."
}

const isLoginPhaseActive = (p: LoginPhase) =>
  p === "starting" || p === "awaiting_browser" || p === "awaiting_code" || p === "verifying"

const isFallbackClaudeProfile = (pid: string | undefined): pid is string =>
  Boolean(pid && pid.startsWith("claude") && pid !== "claude-agent")

/** "Work" -> "claude-work", "Claude 2" -> "claude2" (the provider ID in OpenCode). */
function slugifyProfileId(rawName: string): string {
  const normalized = rawName
    .trim()
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, "")
  const tokens = normalized.split(/[^a-z0-9]+/).filter(Boolean)
  if (tokens.length === 0) return ""
  let slug: string
  if (tokens[0] === "claude") {
    if (tokens.length === 1) slug = "claude"
    else if (tokens.length === 2 && /^\d+$/.test(tokens[1])) slug = `claude${tokens[1]}`
    else slug = tokens.join("-")
  } else if (tokens[0].startsWith("claude")) {
    slug = tokens.join("-")
  } else {
    slug = `claude-${tokens.join("-")}`
  }
  return slug.slice(0, 48).replace(/-+$/, "")
}

function validateProfileId(rawId: string, existing: readonly ProfileInfo[], externalProviderIds: ReadonlySet<string>): string | null {
  const id = rawId.trim()
  if (!id) return "Profile ID is required."
  if (id === "claude" || id === "claude-agent") return `ID "${id}" is reserved so the built-in Claude Agent remains untouched.`
  if (existing.some((p) => p.id === id)) return `A Claude profile with ID "${id}" already exists.`
  if (RESERVED_PROFILE_IDS.has(id) || externalProviderIds.has(id)) return `ID "${id}" conflicts with a built-in OpenCode provider.`
  if (id.length < 2 || id.length > 48) return "Profile ID must be between 2 and 48 characters."
  if (!PROFILE_ID_RE.test(id)) return "Use lowercase letters, numbers, and single hyphens (start with a letter)."
  return null
}

/** The folder the server picks when none is given, next to the other profiles' folders. */
function inferDefaultConfigDir(profileId: string, existing: readonly ProfileInfo[], windows: boolean): string {
  const cleanId = profileId.trim() || "claude-custom"
  const folderName = cleanId.startsWith("claude") ? `.${cleanId}` : `.claude-${cleanId}`
  for (const p of existing) {
    const match = /^(.*?)([\\/])\.claude[^\\/]*$/i.exec(p.configDir)
    if (match && match[1]) return `${match[1]}${match[2]}${folderName}`
  }
  return windows ? `~\\${folderName}` : `~/${folderName}`
}

function formatAuthBadge(status: AuthState | undefined): { label: string; variant: "success" | "warning" | "danger" | "neutral" } {
  switch (status) {
    case "authenticated":
      return { label: "Signed in", variant: "success" }
    case "unauthenticated":
      return { label: "Not signed in", variant: "warning" }
    case "expired":
      return { label: "Expired", variant: "danger" }
    default:
      return { label: "Unknown", variant: "neutral" }
  }
}

function formatSourceLabel(source: ProfileInfo["source"]): string | null {
  switch (source) {
    case "default":
      return "Default"
    case "discovered":
      return "Discovered"
    case "config":
      return "opencode.jsonc"
    case "custom":
      return "Custom"
    default:
      return null
  }
}

function formatLoginPhaseText(phase: LoginPhase): string {
  switch (phase) {
    case "starting":
      return "Starting Claude sign-in..."
    case "awaiting_browser":
      return "Complete sign-in in your browser..."
    case "awaiting_code":
      return "Paste the verification code from your browser:"
    case "tty_required":
      return "Terminal required to sign in on this environment."
    case "verifying":
      return "Verifying Claude credentials..."
    case "authenticated":
      return "Signed in to Claude."
    case "cancelled":
      return "Sign-in cancelled."
    case "timeout":
      return "Sign-in timed out."
    case "error":
      return "Sign-in failed."
  }
}

const barTone = (used: number): "success" | "warning" | "danger" => (used >= 90 ? "danger" : used >= 75 ? "warning" : "success")

// ---------------------------------------------------------------------------------------------
// Window half
// ---------------------------------------------------------------------------------------------

export default plugin.defineWindow((ctx) => {
  const Server = ctx.GetService("Server")
  const Toast = ctx.GetService("Toast")
  const Dialog = ctx.GetService("Dialog")
  const Popover = ctx.GetService("Popover")
  const Composer = ctx.GetService("Composer")
  const Sessions = ctx.GetService("Sessions")
  const Models = ctx.GetService("Models")
  const System = ctx.GetService("System")
  const Workspace = ctx.GetService("Workspace")

  // One signal drives every redraw: state changes Fire() it, and the pill is refreshed.
  const changed = ctx.CreateSignal()
  let pill: Contribution | undefined
  let disposed = false
  const bump = () => {
    if (disposed) return
    changed.Fire()
    pill?.Refresh()
  }

  // -------------------------------------------------------------------------- RPC
  // `POST /api/rpc/<id>/<method>` takes `{ input }` and answers `{ output }` (sometimes under
  // `data`, as the built-in goal plugin also handles). RpcAsync wraps the input itself; if a host
  // build doesn't (a 400 from the schema), retry once with an explicit `{ input }` body.
  let rawRequestFallback = false
  async function rpc<T>(method: string, input: Record<string, unknown>, directory?: string): Promise<T> {
    const opts = directory ? { directory } : undefined
    const direct = () => {
      const q = directory ? `?location%5Bdirectory%5D=${Server.EncodeUri(directory)}` : ""
      return Server.RequestAsync<any>("POST", `/api/rpc/${RPC_ID}/${method}${q}`, { input })
    }
    let res = rawRequestFallback ? await direct() : await Server.RpcAsync<any>(RPC_ID, method, input, opts)
    if (!res.ok && res.status === 400 && !rawRequestFallback) {
      const retry = await direct()
      if (retry.ok) rawRequestFallback = true
      res = retry
    }
    const body = res.json as any
    if (!res.ok) {
      const msg = body?.message ?? body?.error?.message ?? body?.data?.message ?? (typeof body?.error === "string" ? body.error : undefined) ?? res.error ?? res.text
      throw new Error(typeof msg === "string" && msg ? msg : `RPC ${method} failed (${res.status})`)
    }
    if (body && typeof body === "object") {
      if ("output" in body) return body.output as T
      if (body.data && typeof body.data === "object" && "output" in body.data) return body.data.output as T
    }
    return body as T
  }

  // -------------------------------------------------------------------------- state
  let profiles: ProfileInfo[] | undefined
  let profilesPromise: Promise<ProfileInfo[] | undefined> | null = null
  let profilesFailedAt = 0
  let chatDefaults: ChatDefaults | undefined

  const sessionStates = new Map<string, SessionState>()
  const stateInFlight = new Set<string>()
  const stateFailedAt = new Map<string, number>()
  const authMap = new Map<string, AuthInfo>()
  const authInFlight = new Set<string>()
  const loginMap = new Map<string, LoginState>()
  const usageMap = new Map<string, UsageSummary>()
  const usageLoading = new Set<string>()
  const liveMap = new Map<string, LiveQuota>()
  const activityMap = new Map<string, Activity[]>()
  const activityLoaded = new Set<string>()
  /** Counts a chat's status requests and pushes: an answer from before a newer one is ignored. */
  const activityGen = new Map<string, number>()
  const bumpActivity = (k: string) => {
    const next = (activityGen.get(k) ?? 0) + 1
    activityGen.set(k, next)
    return next
  }

  const key = (sid: string, pid: string) => `${sid}\0${pid}`

  const isMatchedProfile = (pid: string | undefined): pid is string => {
    if (!pid) return false
    if (profiles === undefined) return isFallbackClaudeProfile(pid)
    return profiles.some((p) => p.id === pid)
  }
  const profileInfo = (pid: string) => profiles?.find((p) => p.id === pid)
  const profileName = (pid: string) => sessionStateFor(pid)?.profileName || profileInfo(pid)?.name || pid
  const sessionStateFor = (pid: string): SessionState | undefined => {
    const sid = currentSessionId()
    return sid ? sessionStates.get(key(sid, pid)) : undefined
  }
  const currentSessionId = () => Sessions.Routed()?.id
  const currentDirectory = () => Sessions.Routed()?.directory || Composer.Directory() || undefined
  const composerProfile = (): string | undefined => {
    const pid = Composer.Model()?.providerId
    return isMatchedProfile(pid) ? pid : undefined
  }

  const setProfiles = (list: ProfileInfo[]) => {
    profiles = list
    for (const p of list) if (p.auth) authMap.set(p.id, p.auth)
    bump()
  }

  const ensureProfiles = (directory?: string, force = false): Promise<ProfileInfo[] | undefined> => {
    if (!force && profiles) return Promise.resolve(profiles)
    if (profilesPromise) return profilesPromise
    if (!force && Date.now() - profilesFailedAt < ERROR_BACKOFF_MS) return Promise.resolve(profiles)
    profilesPromise = rpc<{ profiles: ProfileInfo[] }>("listProfiles", {}, directory)
      .then((out) => {
        setProfiles(out.profiles)
        return profiles
      })
      .catch(() => {
        profilesFailedAt = Date.now()
        return profiles
      })
      .finally(() => {
        profilesPromise = null
      })
    return profilesPromise
  }

  const refreshChatDefaults = async (directory?: string) => {
    try {
      chatDefaults = await rpc<ChatDefaults>("getChatDefaults", {}, directory)
      bump()
    } catch {}
  }

  const fetchState = async (sid: string, pid: string, directory?: string, force = false) => {
    const k = key(sid, pid)
    if (stateInFlight.has(k)) return
    if (!force && sessionStates.has(k)) return
    if (!force && Date.now() - (stateFailedAt.get(k) ?? 0) < ERROR_BACKOFF_MS) return
    stateInFlight.add(k)
    try {
      const st = await rpc<SessionState>("getState", { sessionID: sid, profileId: pid }, directory)
      sessionStates.set(k, st)
      stateFailedAt.delete(k)
      bump()
    } catch {
      stateFailedAt.set(k, Date.now())
    } finally {
      stateInFlight.delete(k)
    }
  }

  const fetchActivity = async (sid: string, pid: string, directory?: string, force = false, attempt = 0) => {
    const k = key(sid, pid)
    if (!force && activityLoaded.has(k)) return
    activityLoaded.add(k)
    const gen = bumpActivity(k)
    try {
      const out = await rpc<{ items: Activity[] }>("getActivity", { sessionID: sid, profileId: pid }, directory)
      // A push received in flight, or a later request, is fresher than this snapshot.
      if (activityGen.get(k) !== gen) return
      activityMap.set(k, out.items)
      bump()
    } catch {
      const delay = ACTIVITY_RETRY_MS[attempt]
      if (delay !== undefined && !activityMap.has(k)) setTimeout(() => {
        if (!activityMap.has(k) && activityGen.get(k) === gen) void fetchActivity(sid, pid, directory, true, attempt + 1)
      }, delay)
    }
  }

  const refreshAuth = async (pid: string, directory?: string, force = false) => {
    if (authInFlight.has(pid)) return
    authInFlight.add(pid)
    try {
      const out = await rpc<{ statuses: { profileId: string; auth: AuthInfo }[] }>("getAuthStatus", { profileId: pid, force }, directory)
      for (const s of out.statuses) authMap.set(s.profileId, s.auth)
      bump()
    } catch {
    } finally {
      authInFlight.delete(pid)
    }
  }

  // "cached" only reads the server's cache (never runs `claude -p /usage`), "normal" uses the
  // server's cache while fresh and fetches otherwise, "force" always fetches.
  const usageInFlight = new Map<string, { mode: UsageMode; promise: Promise<UsageSummary | undefined> }>()
  // Per profile, the latest request started: only it may show an error.
  const usageGeneration = new Map<string, number>()
  const loadUsage = (pid: string, directory?: string, mode: UsageMode = "normal"): Promise<UsageSummary | undefined> => {
    const pending = usageInFlight.get(pid)
    // A request already on its way answers this one unless this one asks for more.
    if (pending && USAGE_MODE_RANK[pending.mode] >= USAGE_MODE_RANK[mode]) return pending.promise
    const promise = fetchUsage(pid, directory, mode).finally(() => {
      if (usageInFlight.get(pid)?.promise === promise) {
        usageInFlight.delete(pid)
        usageLoading.delete(pid)
        bump()
      }
    })
    usageInFlight.set(pid, { mode, promise })
    // Only a real fetch shows the loading state; a cache read is instant.
    if (mode !== "cached") {
      usageLoading.add(pid)
      bump()
    }
    return promise
  }

  const fetchUsage = async (pid: string, directory: string | undefined, mode: UsageMode): Promise<UsageSummary | undefined> => {
    const force = mode === "force"
    const generation = (usageGeneration.get(pid) ?? 0) + 1
    usageGeneration.set(pid, generation)
    const latest = () => usageGeneration.get(pid) === generation
    try {
      const out = await rpc<UsageSummary>("getUsage", { profileId: pid, force, cachedOnly: mode === "cached" }, directory)
      // An empty cache answers with nothing at all: that isn't a result to show.
      if (isEmptyUsage(out)) return usageMap.get(pid)
      const prev = usageMap.get(pid)
      if (out.error) {
        // An error shows only when no later request has been made since.
        if (latest() && mode !== "cached") usageMap.set(pid, out)
        return out
      }
      // Answers can arrive out of order: never replace newer figures with older ones.
      if (!prev || prev.error || out.fetchedAt >= prev.fetchedAt) usageMap.set(pid, out)
      return usageMap.get(pid)
    } catch (err) {
      const prev = usageMap.get(pid)
      const failed: UsageSummary = {
        profileId: pid,
        fetchedAt: Date.now(),
        buckets: prev?.buckets ?? [],
        activity: prev?.activity ?? [],
        credentialExpiresAt: prev?.credentialExpiresAt ?? null,
        error: fmtErr(err),
      }
      // A failed fetch says so in the card unless a later request was made; a failed cache read changes nothing.
      if (mode !== "cached" && latest()) usageMap.set(pid, failed)
      return failed
    }
  }

  const loadLive = async (pid: string, directory?: string) => {
    try {
      const out = await rpc<{ live: LiveQuota | null }>("getLiveQuota", { profileId: pid }, directory)
      const prev = liveMap.get(pid)
      // An answer that arrives after a newer reply's figures doesn't replace them.
      if (out.live && out.live.windows.length > 0 && (!prev || out.live.at >= prev.at)) {
        liveMap.set(pid, out.live)
        bump()
      }
    } catch {}
  }

  // What the pill and the card show, so the two never disagree: the last `/usage` with any newer
  // reply's session and weekly limits laid over it (as the server does), or the reply's limits alone.
  const quotaRows = (pid: string): { rows: QuotaBucket[]; fromUsage: boolean } => {
    const usage = usageMap.get(pid)
    const live = liveMap.get(pid)
    const liveRows: QuotaBucket[] = (live?.windows ?? []).map((w) => ({
      id: LIVE_WINDOW_BUCKETS[w.name] ?? `live-${w.name}`,
      label: LIVE_WINDOW_LABELS[w.name] ?? w.name.replace(/_/g, " "),
      usedPercent: w.usedPercent,
      remainingPercent: 100 - w.usedPercent,
      resetLabel: w.resetLabel ?? "",
    }))
    if (!usage || usage.error || usage.buckets.length === 0) return { rows: liveRows, fromUsage: false }
    if (!live || live.at <= usage.fetchedAt || liveRows.length === 0) return { rows: usage.buckets, fromUsage: true }
    const byId = new Map(liveRows.map((r) => [r.id, r]))
    const rows = usage.buckets.map((b) => {
      const r = byId.get(b.id)
      if (!r) return b
      byId.delete(b.id)
      return { ...b, usedPercent: r.usedPercent, remainingPercent: r.remainingPercent, resetLabel: r.resetLabel || b.resetLabel }
    })
    return { rows: [...rows, ...byId.values()], fromUsage: true }
  }

  // Quota circle: the highest percent used across limits, and one hover line per limit.
  const quotaView = (pid: string): { percent: number; lines: string[] } | undefined => {
    const { rows } = quotaRows(pid)
    if (rows.length === 0) return undefined
    return {
      percent: Math.max(...rows.map((b) => b.usedPercent)),
      lines: rows.map((b) => {
        const reset = formatResetText(b.resetLabel)
        return `${b.label}: ${Math.round(b.usedPercent)}% used${reset ? `, ${reset}` : ""}`
      }),
    }
  }

  // First sight of a (session, profile): load what the pill shows.
  const initialFetched = new Set<string>()
  const scheduleInitialFetch = (sid: string, pid: string, directory?: string) => {
    const k = key(sid, pid)
    if (initialFetched.has(k)) return
    initialFetched.add(k)
    void ensureProfiles(directory)
    void fetchState(sid, pid, directory)
    void fetchActivity(sid, pid, directory)
    if (!authMap.has(pid)) void refreshAuth(pid, directory)
    if (!usageMap.has(pid)) void loadUsage(pid, directory, "cached")
    if (!liveMap.has(pid)) void loadLive(pid, directory)
    if (!chatDefaults) void refreshChatDefaults(directory)
  }

  const refreshAllStatesFor = (pid: string) => {
    for (const k of sessionStates.keys()) {
      const [sid, p] = k.split("\0")
      if (p === pid) void fetchState(sid, pid, currentDirectory(), true)
    }
  }

  // -------------------------------------------------------------------------- events
  const payload = (evt: ServerEvent<any>): any => {
    const d = evt.data
    return d && typeof d === "object" && "data" in d && !("profileId" in d) && !("profiles" in d) ? d.data : d
  }
  Server.OnEvent<any>(`rpc.${RPC_ID}.`).Connect((evt) => {
    const name = evt.type.slice(`rpc.${RPC_ID}.`.length)
    const data = payload(evt)
    if (!data) return
    switch (name) {
      case "profilesChanged": {
        profilesFailedAt = 0
        if (data.reason === "removed") clearRemovedProfileState(data.profileId)
        setProfiles(data.profiles)
        break
      }
      case "loginProgress": {
        const prev = loginMap.get(data.profileId)
        const active = isLoginPhaseActive(data.phase)
        const keepsUrl = data.phase === "awaiting_browser" || data.phase === "awaiting_code" || data.phase === "verifying"
        loginMap.set(data.profileId, {
          active,
          phase: data.phase,
          authUrl: data.authUrl ?? (keepsUrl ? (prev?.authUrl ?? null) : null),
          commandHint: data.commandHint ?? (data.phase === "tty_required" ? (prev?.commandHint ?? null) : null),
          message: data.message ?? null,
          submittingCode: active ? (prev?.submittingCode ?? false) : false,
          cancelling: active ? (prev?.cancelling ?? false) : false,
        })
        if (data.phase === "authenticated" && !loginsRunning.has(data.profileId)) refreshAfterAuth(data.profileId)
        bump()
        break
      }
      case "authChanged": {
        authMap.set(data.profileId, data.auth)
        if (data.auth?.status === "authenticated" && !loginsRunning.has(data.profileId) && usageMap.get(data.profileId)?.error) {
          void loadUsage(data.profileId, currentDirectory(), "force")
        }
        bump()
        break
      }
      case "activityChanged": {
        bumpActivity(key(data.sessionID, data.profileId))
        activityMap.set(key(data.sessionID, data.profileId), data.items ?? [])
        bump()
        break
      }
      case "usageChanged": {
        const live = data.live as LiveQuota | undefined
        const prev = liveMap.get(data.profileId)
        if (live && live.windows.length > 0 && (!prev || live.at >= prev.at)) liveMap.set(data.profileId, live)
        // Figures already shown pick up the new numbers from the server's cache, which lays the
        // stream's snapshot over the last `/usage`; this never runs `claude -p /usage`.
        const shown = usageMap.get(data.profileId)
        if (shown && !shown.error && shown.buckets.length > 0) void loadUsage(data.profileId, currentDirectory(), "cached")
        bump()
        break
      }
    }
  })

  // -------------------------------------------------------------------------- login flow
  const clearRemovedProfileState = (pid: string) => {
    authMap.delete(pid)
    loginMap.delete(pid)
    usageMap.delete(pid)
    liveMap.delete(pid)
    loginToasts.get(pid)?.Dismiss()
    loginToasts.delete(pid)
    codeEditors.delete(pid)
    const suffix = `\0${pid}`
    for (const k of [...sessionStates.keys()]) if (k.endsWith(suffix)) sessionStates.delete(k)
    for (const k of [...initialFetched]) if (k.endsWith(suffix)) initialFetched.delete(k)
  }

  const refreshAfterAuth = (pid: string) => {
    const dir = currentDirectory()
    void refreshAuth(pid, dir, true)
    refreshAllStatesFor(pid)
    void loadUsage(pid, dir, "force")
  }

  const setLogin = (pid: string, patch: Partial<LoginState>) => {
    const cur = loginMap.get(pid)
    if (!cur) return
    loginMap.set(pid, { ...cur, ...patch })
    bump()
  }

  // The verification code field shown in the sign-in box while Claude waits for it.
  const codeEditors = new Map<string, Editor>()
  const codeEditor = (pid: string): Editor => {
    let ed = codeEditors.get(pid)
    if (!ed) {
      ed = ctx.CreateEditor("")
      ed.Changed.Connect(() => bump())
      codeEditors.set(pid, ed)
    }
    return ed
  }

  async function submitCode(pid: string) {
    const ed = codeEditor(pid)
    const code = ed.Text().trim()
    if (!code || loginMap.get(pid)?.submittingCode) return
    setLogin(pid, { submittingCode: true })
    try {
      const res = await rpc<{ submitted: boolean }>("submitLoginCode", { profileId: pid, code }, currentDirectory())
      if (res.submitted) ed.SetText("")
      else setLogin(pid, { message: "Code was not accepted. Check the code or try again." })
    } catch (err) {
      setLogin(pid, { message: fmtErr(err) })
    } finally {
      setLogin(pid, { submittingCode: false })
    }
  }

  const clearLoginNotice = (pid: string) => {
    if (loginMap.get(pid)?.active === false) {
      loginMap.delete(pid)
      bump()
    }
  }

  const loginsRunning = new Set<string>()
  const loginToasts = new Map<string, ToastHandle>()
  async function startLogin(pid: string) {
    if (loginsRunning.has(pid)) return
    loginsRunning.add(pid)
    const name = profileName(pid)
    loginMap.set(pid, { active: true, phase: "starting", authUrl: null, commandHint: null, message: "Starting Claude sign-in...", submittingCode: false, cancelling: false })
    bump()
    loginToasts.get(pid)?.Dismiss()
    const toast = Toast.Show({
      title: `Signing in to ${name}...`,
      description: "Complete authentication in your browser.",
      variant: "loading",
      persistent: true,
      actions: [{ label: "Cancel", run: () => void cancelLogin(pid) }],
    })
    loginToasts.set(pid, toast)
    try {
      const res = await rpc<{ profileId: string; status: LoginPhase; auth: AuthInfo; message: string | null; commandHint: string | null; authUrl: string | null }>(
        "loginProfile",
        { profileId: pid },
        currentDirectory(),
      )
      if (disposed) return
      authMap.set(pid, res.auth)
      loginMap.set(pid, { active: false, phase: res.status, authUrl: res.authUrl, commandHint: res.commandHint, message: res.message, submittingCode: false, cancelling: false })
      const who = profileName(pid)
      if (res.status === "authenticated") {
        refreshAfterAuth(pid)
        Toast.Show({ title: `${who} signed in`, description: res.auth.accountEmail ? `Signed in as ${res.auth.accountEmail}` : "Claude authentication verified.", variant: "success" })
      } else if (res.status === "cancelled") {
        Toast.Show({ title: `${who} sign-in cancelled`, variant: "default" })
      } else if (res.status === "tty_required") {
        Toast.Show({ title: `${who} requires terminal sign-in`, description: res.commandHint ?? res.message ?? undefined, variant: "default", duration: 10 })
      } else {
        Toast.Show({
          title: res.status === "timeout" ? `${who} sign-in timed out` : `${who} sign-in failed`,
          description: res.message ?? res.auth.message ?? undefined,
          variant: "error",
        })
      }
    } catch (err) {
      if (disposed) return
      loginMap.set(pid, { active: false, phase: "error", authUrl: null, commandHint: null, message: fmtErr(err), submittingCode: false, cancelling: false })
      Toast.Show({ title: `${name} sign-in failed`, description: fmtErr(err), variant: "error" })
    } finally {
      if (loginToasts.get(pid) === toast) loginToasts.delete(pid)
      toast.Dismiss()
      loginsRunning.delete(pid)
      bump()
    }
  }

  async function cancelLogin(pid: string) {
    setLogin(pid, { cancelling: true })
    try {
      await rpc("cancelLogin", { profileId: pid }, currentDirectory())
    } catch (err) {
      Toast.Show({ title: "Failed to cancel sign-in", description: fmtErr(err), variant: "error" })
    } finally {
      if (loginMap.get(pid)?.cancelling) setLogin(pid, { cancelling: false })
    }
  }

  async function copyText(pid: string, value: string, kind: "url" | "cmd") {
    try {
      System.CopyText(value)
      copied.set(pid, kind)
      bump()
      setTimeout(() => {
        if (copied.get(pid) === kind) {
          copied.delete(pid)
          bump()
        }
      }, 1_800)
    } catch (err) {
      Toast.Show({ title: "Copy failed", description: fmtErr(err), variant: "error" })
    }
  }
  const copied = new Map<string, "url" | "cmd">()

  // -------------------------------------------------------------------------- composer
  // Picks the profile in the composer: the current model if the profile has it, else its first.
  // A just-added profile's models reach the catalog a moment later, so this waits for them (up to 5s).
  const trySetComposer = (pid: string): boolean => {
    const current = Composer.Model()
    const models = Models.List().filter((m) => m.providerId === pid)
    const candidates: string[] = []
    if (current && models.some((m) => m.modelId === current.modelId)) candidates.push(current.modelId)
    for (const m of models) if (!candidates.includes(m.modelId)) candidates.push(m.modelId)
    for (const modelId of candidates) {
      try {
        Composer.SetModel(pid, modelId)
        return true
      } catch {}
    }
    return false
  }
  const useProfileInComposer = (pid: string): Promise<boolean> => {
    if (trySetComposer(pid)) return Promise.resolve(true)
    return new Promise((resolve) => {
      let done = false
      const finish = (ok: boolean) => {
        if (done) return
        done = true
        conn.Disconnect()
        clearTimeout(timer)
        resolve(ok)
      }
      const conn = Models.Changed.Connect(() => {
        if (trySetComposer(pid)) finish(true)
      })
      const timer = setTimeout(() => finish(trySetComposer(pid)), 5_000)
    })
  }

  const resolveTargetProfile = async (directory?: string): Promise<string | undefined> => {
    const fromComposer = composerProfile()
    if (fromComposer) return fromComposer
    const list = (await ensureProfiles(directory)) ?? []
    if (list.length === 0) return undefined
    if (list.length === 1) return list[0].id
    const picked = await Dialog.SelectAsync({
      title: "Claude Multiuser: Select Profile",
      options: list.map((p) => ({ value: p.id, label: p.name, description: p.configDir })),
    })
    return picked ?? undefined
  }

  // -------------------------------------------------------------------------- popover actions
  const pop = {
    modeSaving: null as ApprovalMode | null,
    resetting: false,
    error: null as string | null,
    runningOpen: false,
    lastRenderAt: 0,
    lastKey: "",
  }

  async function selectMode(sid: string, pid: string, dir: string, mode: ApprovalMode) {
    const st = sessionStates.get(key(sid, pid))
    if (pop.modeSaving || (st?.mode ?? chatDefaults?.mode ?? "auto") === mode) return
    pop.error = null
    pop.modeSaving = mode
    bump()
    try {
      const next = await rpc<SessionState>("setMode", { sessionID: sid, profileId: pid, mode }, dir)
      sessionStates.set(key(sid, pid), next)
      if (chatDefaults?.remember) void refreshChatDefaults(dir)
    } catch (err) {
      pop.error = fmtErr(err)
    } finally {
      pop.modeSaving = null
      bump()
    }
  }

  async function resetSession(sid: string, pid: string, dir?: string, fromPopover = true) {
    if (fromPopover) {
      if (pop.resetting) return
      pop.error = null
      pop.resetting = true
      bump()
    }
    try {
      const next = await rpc<SessionState>("resetSession", { sessionID: sid, profileId: pid }, dir)
      sessionStates.set(key(sid, pid), next)
      Toast.Show({ title: `${next.profileName || profileName(pid)} session reset`, description: "Next turn will start a fresh Claude Code session.", variant: "success" })
    } catch (err) {
      if (fromPopover) pop.error = fmtErr(err)
      else Toast.Error("Failed to reset Claude session", fmtErr(err))
    } finally {
      if (fromPopover) pop.resetting = false
      bump()
    }
  }

  async function taskAction(method: "stopBackgroundTask" | "backgroundTask", sid: string, pid: string, dir: string, taskId: string) {
    pop.error = null
    try {
      await rpc(method, { sessionID: sid, profileId: pid, taskId }, dir)
    } catch (err) {
      pop.error = fmtErr(err)
      bump()
    }
  }

  // Elapsed times tick once a second while the popover shows running items.
  let clockTimer: number | undefined
  const ensureClock = () => {
    if (clockTimer !== undefined) return
    clockTimer = setInterval(() => {
      if (disposed || System.Now() - pop.lastRenderAt > 2_500) {
        clearInterval(clockTimer)
        clockTimer = undefined
        return
      }
      changed.Fire()
    }, 1_000)
  }

  // -------------------------------------------------------------------------- shared look
  // The legacy GUI's CSS, as Psychoscript props: cards on `bg-base` with a hairline border,
  // 11px section titles, muted 11.5px hints, small grey chips.
  const sectionTitle = (text: string) => ui.text(text, { size: 11, weight: 530, color: "text-weaker" })
  const hint = (text: string) => ui.text(text, { size: 11.5, lineHeight: 15, color: "text-weak", wrap: true })
  const card = (props: UiBoxProps, children: (UiNode | null)[]) =>
    ui.col({ gap: 8, pad: 9, radius: 7, fill: "bg-base", border: "border-weak", borderWidth: 0.5, ...props }, children)
  const chip = (text: string, mono = false) =>
    ui.box({ px: 6, py: 1, radius: 5, fill: "surface-2" }, [ui.text(text, { size: 11, weight: "medium", lineHeight: 16, color: "text-weak", mono, noWrap: true })])
  const alert = (text: string, tone: "danger" | "warning") =>
    ui.row(
      {
        gap: 7,
        px: 9,
        py: 7,
        radius: 7,
        align: "start",
        fill: tone === "danger" ? "status-danger-bg" : "status-warning-bg",
        border: tone === "danger" ? "status-danger" : "status-warning",
        borderWidth: 0.5,
        help: text,
      },
      [
        ui.icon(tone === "danger" ? "circle-exclamation" : "warning", { size: 14, color: tone === "danger" ? "status-danger" : "status-warning" }),
        ui.text(text, { size: 12, lineHeight: 16, wrap: true, maxLines: 3, grow: 1, shrink: true, color: tone === "danger" ? "status-danger" : "status-warning" }),
      ],
    )
  // A small bordered text button (the legacy "clm-usage-refresh"): Refresh, Background, Stop.
  const smallButton = (text: string, opts: { icon?: IconName; loading?: boolean; disabled?: boolean; help?: string; onPress: () => void }) =>
    ui.row(
      {
        gap: 4,
        px: 6,
        py: 1,
        radius: 5,
        align: "center",
        border: "border-weak",
        borderWidth: 0.5,
        hover: "surface-hover",
        cursor: "pointer",
        role: "button",
        label: text,
        disabled: opts.disabled || opts.loading,
        opacity: opts.disabled || opts.loading ? 0.6 : 1,
        help: opts.help,
        onPress: opts.onPress,
      },
      [
        opts.loading ? ui.loader({ size: 12 }) : opts.icon ? ui.icon(opts.icon, { size: 12, color: "text-weak" }) : null,
        ui.text(text, { size: 11, lineHeight: 15, color: "text-weak" }),
      ],
    )
  // The legacy 2x2 approval-mode grid: the picked mode has a stronger fill and border and a green check.
  const modeGrid = (active: ApprovalMode, saving: ApprovalMode | null, disabled: boolean, onPick: (m: ApprovalMode) => void, withHelp = false) =>
    ui.col(
      { gap: 5, cols: 2 },
      MODE_OPTIONS.map((opt) => {
        const selected = active === opt.id
        return ui.row(
          {
            key: `mode-${opt.id}`,
            gap: 6,
            px: 9,
            py: 5,
            minH: 30,
            radius: 6,
            align: "center",
            justify: "between",
            fill: selected ? "surface-2" : "bg-base",
            border: selected ? "border-strong" : "border-weak",
            borderWidth: 0.5,
            hover: selected ? undefined : "surface-hover",
            cursor: "pointer",
            role: "button",
            label: opt.label,
            help: withHelp ? opt.detail : undefined,
            disabled,
            opacity: disabled && saving !== opt.id ? 0.6 : 1,
            onPress: () => onPick(opt.id),
          },
          [
            ui.text(opt.label, { size: 13, weight: selected ? 540 : "regular", color: selected ? "text-strong" : "text-weak" }),
            saving === opt.id ? ui.loader({ size: 12 }) : selected ? ui.icon("check-small", { size: 14, color: "status-success" }) : null,
          ],
        )
      }),
    )
  // The legacy Switch: a small label on the left, its description in full next to it, the toggle on the right.
  const switchRow = (label: string, description: string, checked: boolean, disabled: boolean, onChange: (v: boolean) => void) =>
    ui.row({ gap: 12, px: 10, py: 9, radius: 7, align: "center", fill: "bg-base", border: "border-weak", borderWidth: 0.5 }, [
      ui.text(label, { size: 11.5, lineHeight: 15, color: "text-weak", w: 90, wrap: true }),
      ui.text(description, { size: 13, weight: 540, lineHeight: 18, color: "text-strong", wrap: true, grow: 1, shrink: true }),
      ui.switch({ checked, disabled, label, onChange: (e) => onChange(Boolean(e.checked)) }),
    ])

  // -------------------------------------------------------------------------- sign-in box
  /** The legacy ProfileAuthBlock: sign-in progress, a needed sign-in, terminal sign-in or a failure. */
  function renderAuthBlock(pid: string, opts: { showWhenHealthy?: boolean } = {}): UiNode | null {
    const auth = authMap.get(pid)
    const login = loginMap.get(pid)
    const needsSignIn = auth?.status === "unauthenticated" || auth?.status === "expired"
    const failed = login?.phase === "error" || login?.phase === "timeout"
    const show = login?.active || login?.phase === "tty_required" || failed || needsSignIn || (opts.showWhenHealthy && auth?.status === "authenticated")
    if (!show) return null
    const tone: "info" | "danger" | "warning" | "neutral" = login?.active
      ? "info"
      : failed
        ? "danger"
        : login?.phase === "tty_required" || needsSignIn
          ? "warning"
          : "neutral"
    const fill: Color = tone === "info" ? "status-info-bg" : tone === "danger" ? "status-danger-bg" : tone === "warning" ? "status-warning-bg" : "bg-base"
    const border: Color = tone === "info" ? "status-info" : tone === "danger" ? "status-danger" : tone === "warning" ? "status-warning" : "border-weak"
    const ink: Color = tone === "danger" ? "status-danger" : tone === "warning" ? "status-warning" : "text-strong"
    const head = (icon: UiNode, main: string, sub?: string | null) =>
      ui.row({ gap: 7, align: "start" }, [
        icon,
        ui.col({ gap: 2, grow: 1, shrink: true }, [
          ui.text(main, { size: 12, lineHeight: 16, color: ink, wrap: true }),
          sub ? ui.text(sub, { size: 11.5, lineHeight: 15, color: "text-weak", wrap: true }) : null,
        ]),
      ])
    const icon = (name: IconName) => ui.icon(name, { size: 14, color: ink })
    const actions = (children: (UiNode | null)[]) => ui.row({ gap: 6, wrap: true, align: "center" }, children)
    const copyLabel = (kind: "url" | "cmd") => (copied.get(pid) === kind ? "Copied" : "Copy")
    const copyIcon = (kind: "url" | "cmd"): IconName => (copied.get(pid) === kind ? "check-small" : "copy")
    let body: (UiNode | null)[]
    if (login?.active) {
      const ed = codeEditor(pid)
      const phaseText = formatLoginPhaseText(login.phase)
      body = [
        head(ui.loader({ size: 14 }), phaseText, login.message && login.message !== phaseText ? login.message : null),
        login.authUrl
          ? actions([
              ui.button({ text: "Open link", icon: "square-arrow-top-right", size: "small", variant: "contrast", onPress: () => System.OpenExternal(login.authUrl!) }),
              ui.button({ text: copyLabel("url"), icon: copyIcon("url"), size: "small", variant: "neutral", onPress: () => void copyText(pid, login.authUrl!, "url") }),
            ])
          : null,
        login.phase === "awaiting_code"
          ? ui.row({ gap: 6, align: "center" }, [
              ui.field({
                key: `code-${pid}`,
                editor: ed,
                placeholder: "Paste code from browser...",
                label: "Verification code",
                disabled: login.submittingCode,
                grow: 1,
                onSubmit: () => void submitCode(pid),
              }),
              ui.button({ text: "Submit", size: "small", variant: "contrast", loading: login.submittingCode, disabled: !ed.Text().trim(), onPress: () => void submitCode(pid) }),
            ])
          : null,
        actions([ui.button({ text: "Cancel", size: "small", variant: "ghost-muted", loading: login.cancelling, onPress: () => void cancelLogin(pid) })]),
      ]
    } else if (login?.phase === "tty_required") {
      body = [
        head(icon("warning"), login.message ?? "Interactive terminal required. Run this command to sign in:"),
        login.commandHint
          ? ui.row({ gap: 6, px: 7, py: 5, radius: 6, align: "center", justify: "between", fill: "bg-base", border: "border-weak", borderWidth: 0.5 }, [
              ui.text(login.commandHint, { size: 11.5, lineHeight: 15, mono: true, selectable: true, wrap: true, grow: 1, shrink: true }),
              ui.button({ text: copyLabel("cmd"), icon: copyIcon("cmd"), size: "small", variant: "neutral", onPress: () => void copyText(pid, login.commandHint!, "cmd") }),
            ])
          : null,
        actions([
          ui.button({ text: "Recheck", icon: "refresh", size: "small", variant: "neutral", loading: authInFlight.has(pid), onPress: () => void refreshAuth(pid, currentDirectory(), true) }),
          ui.button({ text: "Retry", icon: "lock", size: "small", variant: "ghost-muted", onPress: () => void startLogin(pid) }),
        ]),
      ]
    } else if (needsSignIn) {
      body = [
        head(
          icon("warning"),
          auth?.status === "expired" ? "Session expired — sign in again to continue." : "Sign in required — profile is not authenticated.",
          login?.message ?? auth?.message,
        ),
        actions([
          ui.button({ text: "Sign in", icon: "lock", size: "small", variant: "contrast", onPress: () => void startLogin(pid) }),
          ui.button({ text: "Recheck", icon: "refresh", size: "small", variant: "neutral", loading: authInFlight.has(pid), onPress: () => void refreshAuth(pid, currentDirectory(), true) }),
        ]),
      ]
    } else if (failed) {
      body = [
        head(icon("circle-exclamation"), formatLoginPhaseText(login!.phase), login!.message),
        actions([
          ui.button({ text: "Try again", icon: "lock", size: "small", variant: "contrast", onPress: () => void startLogin(pid) }),
          ui.button({ text: "Dismiss", size: "small", variant: "ghost-muted", onPress: () => clearLoginNotice(pid) }),
        ]),
      ]
    } else {
      body = [head(icon("check-small"), auth?.accountEmail ? `Signed in as ${auth.accountEmail}` : "Signed in to Claude")]
    }
    return ui.col({ gap: 7, px: 9, py: 8, radius: 7, fill, border, borderWidth: 0.5, role: needsSignIn || login?.phase === "error" ? "alert" : undefined }, body)
  }

  // -------------------------------------------------------------------------- popover UI
  function renderUsage(pid: string, dir?: string): UiNode {
    const usage = usageMap.get(pid)
    const loading = usageLoading.has(pid)
    const { rows, fromUsage: hasUsage } = quotaRows(pid)
    const body: (UiNode | null)[] = rows.map((b) => {
      // Usage, like the pill's circle: the bar fills as the limit is used.
      const used = Math.max(0, Math.min(100, Math.round(b.usedPercent)))
      const reset = formatResetText(b.resetLabel)
      return ui.col({ key: `bucket-${b.id}`, gap: 3 }, [
        // Label and percent on the left, the reset on the right; the reset wraps below when it doesn't fit.
        ui.row({ gap: 8, align: "end", justify: "between", wrap: true }, [
          ui.row({ gap: 5, align: "end", shrink: true }, [
            ui.text(b.label, { size: 11.5, lineHeight: 15, color: "text-weak", wrap: true, shrink: true }),
            ui.text(`${used}% used`, { size: 11.5, lineHeight: 15, weight: 560, color: "text-strong", noWrap: true }),
          ]),
          reset ? ui.text(reset, { size: 11, lineHeight: 15, color: "text-weaker", noWrap: true }) : null,
        ]),
        ui.progressBar({ value: used, max: 100, tone: barTone(used), height: 4 }),
      ])
    })
    if (!hasUsage) {
      const note = usage?.error ?? (loading ? "Loading quota..." : usage ? "No quota data available." : "Click Refresh to load quota.")
      // With the live limits on screen, an empty `/usage` or a pending load needs no note.
      if (rows.length === 0 || usage?.error) body.push(hint(note))
    } else if (usage!.activity.length > 0) {
      body.push(
        ui.col({ gap: 6 }, [
          ui.divider(),
          ui.col(
            { gap: 2 },
            usage!.activity.map((a, i) => ui.text(formatActivityEntry(a), { key: `act-${i}`, size: 11, lineHeight: 15, color: "text-weaker" })),
          ),
        ]),
      )
    }
    return ui.col({ gap: 6 }, [
      ui.row({ gap: 8, align: "center", justify: "between" }, [
        sectionTitle("Quota & resets"),
        smallButton("Refresh", { icon: "refresh", loading, onPress: () => void loadUsage(pid, dir, "force") }),
      ]),
      card({}, body),
    ])
  }

  function renderRunning(items: Activity[], sid: string, pid: string, dir: string): UiNode | null {
    if (items.length === 0) return null
    // Agents first, then background commands; the list is folded until opened.
    const ordered = [...items].sort((a, b) => Number(a.kind === "task") - Number(b.kind === "task"))
    const now = System.Now()
    if (pop.runningOpen) ensureClock()
    return ui.col({ gap: 6 }, [
      ui.row(
        {
          gap: 8,
          align: "center",
          justify: "between",
          cursor: "pointer",
          role: "button",
          label: "Running now",
          hoverGroup: true,
          onPress: () => {
            pop.runningOpen = !pop.runningOpen
            bump()
          },
        },
        [
          ui.text(`${pop.runningOpen ? "▾" : "▸"} Running now`, { size: 11, weight: 530, color: "text-weaker", hoverGroupColor: "text-weak" }),
          ui.text(runningSummary(items), { size: 11, weight: 530, color: "text-weaker" }),
        ],
      ),
      pop.runningOpen
        ? ui.col(
            { gap: 6 },
            ordered.map((item) =>
              ui.col({ key: `act-${item.id}`, gap: 2 }, [
                ui.row({ gap: 6, align: "center" }, [
                  ui.loader({ size: 12 }),
                  ui.text(item.label === "Workflow" ? `Workflow: ${item.description ?? ""}` : item.kind === "task" ? (item.description ?? "Background task") : item.label, {
                    size: 12,
                    truncate: true,
                    grow: 1,
                    shrink: true,
                    help: item.description ?? item.label,
                  }),
                  ui.text(`${formatElapsed(now - item.startedAt)}${item.tools > 0 ? ` · ${item.tools} ${item.tools === 1 ? "tool" : "tools"}` : ""}`, {
                    size: 11.5,
                    color: "text-weak",
                    tabular: true,
                  }),
                  item.backgroundable
                    ? smallButton("Background", {
                        help:
                          item.kind === "task"
                            ? "Move this command to the background: Claude is free again and the command keeps running"
                            : "Move this subagent to the background: Claude is free again and the subagent keeps working",
                        onPress: () => void taskAction("backgroundTask", sid, pid, dir, item.id),
                      })
                    : null,
                  item.stoppable
                    ? smallButton("Stop", {
                        help: item.label === "Workflow" ? "Stop this workflow and its agents" : item.kind === "task" ? "Stop this command" : "Stop this subagent",
                        onPress: () => void taskAction("stopBackgroundTask", sid, pid, dir, item.id),
                      })
                    : null,
                ]),
                item.lastAction ? ui.text(item.lastAction, { size: 12, mono: true, color: "text-weak", truncate: true, pl: 22, help: item.lastAction }) : null,
              ]),
            ),
          )
        : null,
    ])
  }

  function renderControls(props: ComposerPillProps): UiNode | null {
    void changed.Version()
    const pid = composerProfile()
    if (!pid) return ui.col({ pad: 12 }, [hint("Select a Claude profile in the model picker.")])
    const sid = props.sessionId
    const dir = props.directory
    // Refresh live state, auth status and cached usage each time the popover opens (no render for
    // a few seconds means it was closed) or changes target.
    const target = key(sid, pid)
    const now = System.Now()
    const reopened = now - pop.lastRenderAt > 2_500
    pop.lastRenderAt = now
    if (pop.lastKey !== target || reopened) {
      pop.lastKey = target
      pop.error = null
      void ensureProfiles(dir)
      void fetchState(sid, pid, dir, true)
      void fetchActivity(sid, pid, dir, true)
      void refreshAuth(pid, dir, false)
      void loadUsage(pid, dir, "normal")
    }

    const st = sessionStates.get(target)
    const auth = authMap.get(pid)
    const login = loginMap.get(pid)
    const usage = usageMap.get(pid)
    const info = profileInfo(pid)
    const activeMode: ApprovalMode = st?.mode ?? chatDefaults?.mode ?? "auto"
    const needsSignIn = auth?.status === "unauthenticated" || auth?.status === "expired"
    const running = activityMap.get(target) ?? []

    let statusText = "Standby"
    let dot: Color = "text-weaker"
    if (st?.busy) [statusText, dot] = ["Running", "status-success"]
    else if (login?.active) [statusText, dot] = ["Signing in", "status-warning"]
    else if (needsSignIn) [statusText, dot] = ["Sign in required", "status-warning"]
    else if (st?.lastError) [statusText, dot] = ["Error", "status-danger"]
    else if (st?.connected) [statusText, dot] = ["Connected", "status-success"]

    const errorText = pop.error ?? st?.lastError ?? null
    const expiry = needsSignIn || login?.active ? null : formatExpiryWarning(usage?.credentialExpiresAt ?? auth?.credentialExpiresAt, System.Now())
    const modeMeta = MODE_OPTIONS.find((m) => m.id === activeMode) ?? MODE_OPTIONS[0]

    return ui.col({ key: "clm-panel", gap: 10, pt: 2, px: 4, pb: 4, w: "full" }, [
      // Status: the profile name with its state dot, the plan and context-window chips. Status, email and folder on hover.
      ui.row(
        {
          gap: 8,
          px: 9,
          py: 7,
          radius: 7,
          align: "center",
          justify: "between",
          fill: "bg-base",
          border: "border-weak",
          borderWidth: 0.5,
          help: `${profileName(pid)} — ${statusText}${auth?.accountEmail ? ` · ${auth.accountEmail}` : ""}${info?.configDir ? ` (${info.configDir})` : ""}`,
        },
        [
          ui.row({ gap: 7, align: "center", shrink: true }, [
            ui.box({ w: 7, h: 7, radius: 4, fill: dot, loop: st?.busy ? "blink:1.2:0.35" : undefined }),
            ui.text(profileName(pid), { size: 12.5, weight: 530, color: "text-strong", truncate: true }),
          ]),
          ui.row({ gap: 4, align: "center" }, [
            auth?.subscriptionType ? chip(auth.subscriptionType) : null,
            chip(formatAutoCompactChip(st?.autoCompactWindow ?? info?.autoCompactWindow)),
          ]),
        ],
      ),

      renderAuthBlock(pid),
      errorText ? alert(errorText, "danger") : null,
      expiry ? alert(expiry, "warning") : null,

      // Approval mode
      ui.col({ gap: 6 }, [
        sectionTitle("Approval mode"),
        modeGrid(activeMode, pop.modeSaving, pop.modeSaving !== null, (m) => void selectMode(sid, pid, dir, m)),
        hint(modeMeta.detail),
      ]),

      st?.chrome ? ui.row({ gap: 4, align: "center" }, [ui.icon("check-small", { size: 14, color: "text-weak" }), hint("Claude in Chrome: on in this chat")]) : null,

      renderRunning(running, sid, pid, dir),
      renderUsage(pid, dir),

      // Actions, under a hairline.
      ui.col({ gap: 6 }, [
        ui.divider(),
        ui.button({ text: "Reset session", icon: "reset", size: "small", variant: "neutral", w: "full", loading: pop.resetting, onPress: () => void resetSession(sid, pid, dir) }),
        ui.row({ gap: 6, cols: 2 }, [
          ui.button({
            text: "Add profile",
            icon: "plus",
            size: "small",
            variant: "neutral",
            w: "full",
            onPress: () => {
              Popover.Close()
              openAddProfile()
            },
          }),
          ui.button({
            text: "Manage",
            icon: "sliders",
            size: "small",
            variant: "neutral",
            w: "full",
            onPress: () => {
              Popover.Close()
              openManage()
            },
          }),
        ]),
      ]),
    ])
  }

  // -------------------------------------------------------------------------- composer pill
  pill = ctx.AddComposerPill({
    id: "controls",
    order: 1000,
    show(props) {
      const pid = composerProfile()
      if (!pid) {
        // Profiles may not be loaded yet: load them so the pill can match.
        if (profiles === undefined) void ensureProfiles(props.directory)
        return null
      }
      const sid = props.sessionId
      scheduleInitialFetch(sid, pid, props.directory)
      const st = sessionStates.get(key(sid, pid))
      const auth = authMap.get(pid)
      const login = loginMap.get(pid)
      const activeMode: ApprovalMode = st?.mode ?? chatDefaults?.mode ?? "auto"
      const needsSignIn = auth?.status === "unauthenticated" || auth?.status === "expired"
      const summary = pillSummary(activityMap.get(key(sid, pid)) ?? [])
      const label = summary ? `${summary} · ${MODE_LABELS[activeMode]}` : MODE_LABELS[activeMode]

      let tone: Tone | undefined
      let status = "Standby"
      if (st?.busy) [tone, status] = ["success", "Running"]
      else if (login?.active) [tone, status] = ["warning", "Signing in..."]
      else if (needsSignIn) [tone, status] = ["warning", "Sign in required"]
      else if (st?.lastError) [tone, status] = ["danger", "Error"]
      else if (st?.connected) [tone, status] = ["success", "Connected"]

      const baseTitle = `${profileName(pid)} — ${status}`
      const quota = quotaView(pid)
      if (!quota) return { icon: "brain", label, title: baseTitle, tone }
      const step = Math.min(100, Math.max(0, Math.round(quota.percent / QUOTA_STEP) * QUOTA_STEP))
      const quotaTone: Tone | undefined = quota.percent >= 90 ? "danger" : quota.percent >= 75 ? "warning" : undefined
      return {
        icon: `quota${step}`,
        label: quota.percent >= 75 ? `${Math.round(quota.percent)}% · ${label}` : label,
        title: `${baseTitle}\n${quota.lines.join("\n")}`,
        tone: quotaTone ?? tone,
      }
    },
    renderMenu: (_view, props) => renderControls(props),
  })

  // -------------------------------------------------------------------------- manage dialog
  const manage = {
    refreshing: false,
    switching: null as string | null,
    defaultsSaving: false,
    defaultsError: null as string | null,
    usageOpen: new Set<string>(),
  }

  // Manage's "Check usage": the server's figures while fresh, a fetch otherwise.
  function openProfileUsage(pid: string) {
    void loadUsage(pid, currentDirectory(), "normal")
  }

  function renderUsageToggle(p: ProfileInfo): UiNode {
    const open = manage.usageOpen.has(p.id)
    return ui.col({ gap: 6 }, [
      ui.row(
        {
          gap: 8,
          align: "center",
          cursor: "pointer",
          role: "button",
          label: `Check usage for ${p.name}`,
          hoverGroup: true,
          onPress: () => {
            if (open) manage.usageOpen.delete(p.id)
            else {
              manage.usageOpen.add(p.id)
              openProfileUsage(p.id)
            }
            bump()
          },
        },
        [ui.text(`${open ? "▾" : "▸"} Check usage`, { size: 11, weight: 530, color: "text-weaker", hoverGroupColor: "text-weak" })],
      ),
      open ? renderUsage(p.id, currentDirectory()) : null,
    ])
  }

  const refreshAllProfiles = async (forceAuth: boolean) => {
    manage.refreshing = true
    bump()
    try {
      const dir = currentDirectory()
      const list = await ensureProfiles(dir, true)
      await Promise.all((list ?? []).map((p) => refreshAuth(p.id, dir, forceAuth)))
    } finally {
      manage.refreshing = false
      bump()
    }
  }

  const loadDefaults = () => {
    manage.defaultsError = null
    rpc<ChatDefaults>("getChatDefaults", {}, currentDirectory())
      .then((d) => {
        chatDefaults = d
        bump()
      })
      .catch((err) => {
        manage.defaultsError = fmtErr(err)
        bump()
      })
  }

  function openManage() {
    void refreshAllProfiles(false)
    loadDefaults()
    Dialog.Open("manage")
  }

  async function useProfile(pid: string) {
    if (manage.switching) return
    manage.switching = pid
    bump()
    try {
      if (!(await useProfileInComposer(pid))) Toast.Show({ title: "Open a session to select a profile", variant: "default" })
    } finally {
      manage.switching = null
      bump()
    }
  }

  let refreshingModels = false
  async function refreshModels() {
    if (refreshingModels) return
    refreshingModels = true
    bump()
    const loading = Toast.Show({ title: "Refreshing Claude models...", variant: "loading", persistent: true })
    try {
      const { profiles } = await rpc<{ profiles: RefreshedModels[] }>("refreshModels", {}, currentDirectory())
      const failed = profiles.some((p) => !p.updated)
      Toast.Show({ title: failed ? "Some Claude models weren't refreshed" : "Claude models refreshed", description: fmtModelsToastBody(profiles), variant: "default", duration: 10 })
    } catch (err) {
      Toast.Show({ title: "Couldn't refresh the models", description: fmtErr(err), variant: "error" })
    } finally {
      loading.Dismiss()
      refreshingModels = false
      bump()
    }
  }

  async function saveDefaults(patch: Partial<ChatDefaults>) {
    if (manage.defaultsSaving) return
    manage.defaultsSaving = true
    bump()
    try {
      chatDefaults = await rpc<ChatDefaults>("setChatDefaults", patch, currentDirectory())
    } catch (err) {
      Toast.Show({ title: "Couldn't save the settings", description: fmtErr(err), variant: "error" })
    } finally {
      manage.defaultsSaving = false
      bump()
    }
  }

  function renderDefaults(): UiNode {
    const d = chatDefaults
    const head = sectionTitle("Settings: defaults for new chats")
    if (!d) {
      return ui.col({ gap: 6 }, [
        head,
        manage.defaultsError
          ? ui.row({ gap: 8, align: "center" }, [
              ui.text(`Couldn't load the settings: ${manage.defaultsError}`, { size: 12, wrap: true, grow: 1, shrink: true }),
              ui.button({ text: "Retry", icon: "refresh", size: "small", variant: "neutral", onPress: loadDefaults }),
            ])
          : ui.row({ gap: 8, align: "center" }, [ui.loader({ size: 14 }), ui.text("Loading settings...", { size: 12, color: "text-weak" })]),
      ])
    }
    return ui.col({ gap: 6 }, [
      head,
      switchRow(
        "OpenCode tools",
        "Subagents, questions and MCP from OpenCode, next to Claude Code's own tools.",
        d.codeMode,
        manage.defaultsSaving,
        (v) => void saveDefaults({ codeMode: v }),
      ),
      hint(
        "Claude also gets OpenCode's own tools, through a private connection inside the plugin: real OpenCode subagents on any model, OpenCode's question form, Code Mode's execute, and your MCP servers. Tools Claude Code already has (files, shell, web) aren't passed. The tool list adds a little context once per chat (then it's read from cache). Switching it in the middle of a chat costs a small cache rebuild, so pick it at the start.",
      ),
      sectionTitle("Approval mode"),
      modeGrid(d.mode, null, manage.defaultsSaving, (m) => void saveDefaults({ mode: m }), true),
      hint(
        "Ask and Accept edits stop at OpenCode's permission prompt, so unattended runs (subagents, automations) on these profiles wait until someone answers. OpenCode's plan agent uses Plan unless you picked a mode in that chat.",
      ),
      switchRow(
        "Remember my last choice",
        "Your latest OpenCode tools and approval mode choice in a chat becomes the default for the next new chat.",
        d.remember,
        manage.defaultsSaving,
        (v) => void saveDefaults({ remember: v }),
      ),
      hint(
        "These apply to new chats only; a chat keeps the settings it started with. Claude in Chrome is offered on request: Claude asks before connecting your browser.",
      ),
    ])
  }

  function renderProfileCard(p: ProfileInfo, active: string | undefined): UiNode {
    const auth = authMap.get(p.id) ?? p.auth
    const login = loginMap.get(p.id)
    const badge = formatAuthBadge(auth?.status)
    const source = formatSourceLabel(p.source)
    const isActive = active === p.id
    const isConfig = p.source === "config"
    const removeDisabled = isConfig || p.removable === false
    const inlineLogin = Boolean(login && (login.active || login.phase === "tty_required" || login.phase === "error" || login.phase === "timeout"))
    const detail = [auth?.accountEmail, auth?.subscriptionType].filter(Boolean).join(" · ")
    return ui.col(
      { key: `p-${p.id}`, gap: 8, px: 11, py: 10, radius: 8, fill: "bg-base", border: isActive ? "border-strong" : "border-weak", borderWidth: 0.5 },
      [
        ui.row({ gap: 10, align: "start", justify: "between", wrap: true }, [
          ui.col({ gap: 4, grow: 1, shrink: true, minW: 0 }, [
            ui.row({ gap: 6, align: "center", wrap: true }, [
              ui.text(p.name, { size: 13, weight: 560, color: "text-strong" }),
              chip(p.id, true),
              ui.badge({ text: badge.label, variant: badge.variant }),
              source ? chip(source) : null,
              chip(formatAutoCompactChip(p.autoCompactWindow)),
            ]),
            detail ? hint(detail) : null,
            ui.row({ gap: 4, align: "center", minW: 0 }, [
              ui.text(p.configDir, { size: 11.5, lineHeight: 15, mono: true, color: "text-weak", truncate: true, shrink: true, help: p.configDir }),
              ui.iconButton({
                icon: "folder",
                size: "small",
                variant: "ghost-muted",
                label: `Reveal folder for ${p.name}`,
                help: "Reveal folder",
                onPress: () => System.Reveal(p.configDir),
              }),
            ]),
          ]),
          ui.row({ gap: 6, align: "center", wrap: true }, [
            ui.button({
              text: isActive ? "In use" : "Use",
              icon: isActive ? "check-small" : undefined,
              size: "small",
              variant: isActive ? "neutral" : "contrast",
              loading: manage.switching === p.id,
              disabled: isActive || !currentSessionId(),
              onPress: () => void useProfile(p.id),
            }),
            ui.button({
              text: auth?.status === "authenticated" ? "Re-auth" : "Sign in",
              icon: "lock",
              size: "small",
              variant: "neutral",
              disabled: Boolean(login?.active),
              onPress: () => void startLogin(p.id),
            }),
            ui.button({ text: "Remove", icon: "outline-trash", size: "small", variant: "danger", disabled: removeDisabled, onPress: () => openRemove(p) }),
          ]),
        ]),
        removeDisabled ? hint(isConfig ? "Defined in opencode.jsonc — edit your OpenCode config to remove." : "This profile cannot be removed.") : null,
        inlineLogin ? renderAuthBlock(p.id) : null,
        renderUsageToggle(p),
      ],
    )
  }

  ctx.AddDialog({
    id: "manage",
    title: "Manage Claude Profiles",
    size: "large",
    render: () => {
      void changed.Version()
      const active = composerProfile()
      let list: UiNode
      if (profiles === undefined) {
        list = ui.row({ gap: 8, align: "center" }, [ui.loader({ size: 14 }), ui.text("Loading Claude profiles...", { size: 12, color: "text-weak" })])
      } else if (profiles.length === 0) {
        list = hint("No Claude profiles configured yet. Click Add profile to create one.")
      } else {
        list = ui.col({ gap: 8 }, profiles.map((p) => renderProfileCard(p, active)))
      }
      return ui.frame({ direction: "col", gap: 12, pad: 16, h: "full", focusReturn: "manage-done" }, [
        ui.dialogHeader({ title: "Manage Claude Profiles", description: "Switch, authenticate, or remove isolated Claude Code profiles." }),
        ui.col({ gap: 12, grow: 1, shrink: true, scrollY: true }, [list, renderDefaults()]),
        ui.row({ gap: 8, align: "center", justify: "end", wrap: true }, [
          ui.button({ text: "Refresh", icon: "refresh", variant: "neutral", loading: manage.refreshing, onPress: () => void refreshAllProfiles(true) }),
          ui.button({ text: "Refresh models", icon: "refresh", variant: "neutral", loading: refreshingModels, onPress: () => void refreshModels() }),
          ui.button({ text: "Add profile", icon: "plus", variant: "neutral", onPress: () => openAddProfile() }),
          ui.button({ key: "manage-done", text: "Done", variant: "contrast", onPress: () => Dialog.Close() }),
        ]),
      ])
    },
  })

  // -------------------------------------------------------------------------- remove dialog
  const remove = { profile: null as ProfileInfo | null, deleteFolder: false, removing: false, error: null as string | null }

  function openRemove(p: ProfileInfo) {
    remove.profile = p
    remove.deleteFolder = false
    remove.removing = false
    remove.error = null
    // One dialog at a time: Remove replaces Manage, and Manage comes back when it closes.
    Dialog.Open("remove-profile")
  }

  const closeRemove = () => {
    remove.profile = null
    Dialog.Open("manage")
  }

  async function confirmRemove() {
    const p = remove.profile
    if (!p || remove.removing) return
    remove.error = null
    remove.removing = true
    bump()
    try {
      const res = await rpc<{ removedId: string; deletedConfigDir: boolean; profiles: ProfileInfo[] }>(
        "removeProfile",
        { profileId: p.id, deleteConfigDir: remove.deleteFolder },
        currentDirectory(),
      )
      setProfiles(res.profiles)
      clearRemovedProfileState(res.removedId)
      if (Composer.Model()?.providerId === res.removedId && res.profiles.length > 0) await useProfileInComposer(res.profiles[0].id)
      Toast.Show({ title: `Removed ${p.name}`, description: res.deletedConfigDir ? `Deleted ${p.configDir}` : "Profile removed from OpenCode.", variant: "success" })
      closeRemove()
    } catch (err) {
      remove.error = fmtErr(err)
    } finally {
      remove.removing = false
      bump()
    }
  }

  ctx.AddDialog({
    id: "remove-profile",
    title: "Remove profile",
    size: "small",
    onDismiss: () => {
      if (remove.profile) closeRemove()
    },
    render: () => {
      void changed.Version()
      const p = remove.profile
      if (!p) return null
      return ui.frame({ direction: "col", gap: 12, pad: 16, focusReturn: "remove-cancel" }, [
        ui.dialogHeader({ title: `Remove ${p.name}?`, description: `Remove profile "${p.id}" from OpenCode.`, wrapTitle: true }),
        hint(
          p.source === "discovered"
            ? "This will hide the profile from OpenCode without touching your files on disk unless you enable folder deletion below."
            : "Your ~/.claude folder is never touched.",
        ),
        switchRow("Also delete profile folder on disk", p.configDir, remove.deleteFolder, remove.removing, (v) => {
          remove.deleteFolder = v
          bump()
        }),
        remove.deleteFolder
          ? alert(
              `Permanent deletion: all credentials, session history, and settings inside ${p.configDir} will be permanently deleted and cannot be undone.`,
              "danger",
            )
          : null,
        remove.error ? alert(remove.error, "danger") : null,
        ui.row({ gap: 8, align: "center", justify: "end" }, [
          ui.button({ key: "remove-cancel", text: "Cancel", variant: "neutral", autofocus: true, disabled: remove.removing, onPress: closeRemove }),
          ui.button({ text: "Remove profile", icon: "outline-trash", variant: "danger", loading: remove.removing, onPress: () => void confirmRemove() }),
        ]),
      ])
    },
  })

  // -------------------------------------------------------------------------- add-profile dialog
  const nameEditor = ctx.CreateEditor("")
  const idEditor = ctx.CreateEditor("")
  const dirEditor = ctx.CreateEditor("")
  const add = {
    idTouched: false,
    signIn: true,
    select: true,
    saving: false,
    error: null as string | null,
    attempt: 0,
    created: null as ProfileInfo | null,
  }

  nameEditor.Changed.Connect((text) => {
    add.error = null
    if (!add.idTouched) idEditor.SetText(slugifyProfileId(text))
    bump()
  })
  idEditor.Changed.Connect((text) => {
    if (idEditor.Focused()) {
      add.idTouched = true
      if (text !== text.toLowerCase()) idEditor.SetText(text.toLowerCase())
    }
    add.error = null
    bump()
  })
  dirEditor.Changed.Connect(() => {
    add.error = null
    bump()
  })

  // Provider IDs of other providers (not these profiles): a profile can't take one.
  const externalProviderIds = (): Set<string> => {
    const mine = new Set((profiles ?? []).map((p) => p.id))
    return new Set(
      Models.List()
        .map((m) => m.providerId)
        .filter((id) => !mine.has(id)),
    )
  }
  const looksWindows = () => (profiles ?? []).some((p) => /^[a-z]:[\\/]/i.test(p.configDir)) || /^[a-z]:[\\/]/i.test(currentDirectory() ?? "")

  function openAddProfile(initialName?: string) {
    const seeded = initialName?.trim() ?? ""
    add.idTouched = false
    add.saving = false
    add.error = null
    add.created = null
    add.attempt++
    nameEditor.SetText(seeded)
    idEditor.SetText(seeded ? slugifyProfileId(seeded) : "")
    dirEditor.SetText("")
    void ensureProfiles(currentDirectory())
    Dialog.Open("add-profile")
    setTimeout(() => nameEditor.Focus(), 50)
  }

  async function pickFolder() {
    try {
      const folder = await Workspace.PickDirectoryAsync({ title: "Select Claude Profile Folder" })
      if (folder) {
        dirEditor.SetText(folder)
        add.error = null
        bump()
      }
    } catch (err) {
      add.error = fmtErr(err)
      bump()
    }
  }

  const canSubmitAdd = () =>
    !add.saving && nameEditor.Text().trim().length > 0 && validateProfileId(idEditor.Text(), profiles ?? [], externalProviderIds()) === null

  async function submitAddProfile() {
    if (!canSubmitAdd()) return
    const name = nameEditor.Text().trim()
    const id = idEditor.Text().trim()
    const configDir = dirEditor.Text().trim()
    const attempt = add.attempt
    add.saving = true
    add.error = null
    bump()
    try {
      // No folder: the server picks its default (the preview shows which).
      const out = await rpc<{ profile: ProfileInfo; profiles: ProfileInfo[]; auth: AuthInfo }>(
        "addProfile",
        { name, id, ...(configDir ? { configDir } : {}) },
        currentDirectory(),
      )
      if (attempt !== add.attempt) return
      setProfiles(out.profiles)
      authMap.set(out.profile.id, out.auth)
      if (add.select) await useProfileInComposer(out.profile.id)
      Toast.Show({ title: `Added ${out.profile.name}`, description: out.profile.configDir, variant: "success" })
      if (add.signIn && out.auth.status !== "authenticated") {
        // The dialog turns into the profile's sign-in and closes once it's signed in.
        add.created = out.profile
        void startLogin(out.profile.id)
      } else {
        Dialog.Close()
      }
    } catch (err) {
      if (attempt === add.attempt) add.error = fmtErr(err)
    } finally {
      if (attempt === add.attempt) add.saving = false
      bump()
    }
  }

  const fieldLabel = (text: string) => ui.text(text, { size: 12, weight: 540 })
  const fieldHint = (text: string, mono = false) => ui.text(text, { size: 11.5, lineHeight: 15, color: "text-weak", wrap: true, mono })
  const optionRow = (label: string, description: string, checked: boolean, onChange: (v: boolean) => void) =>
    ui.row({ gap: 12, align: "center" }, [
      ui.col({ gap: 2, grow: 1, shrink: true }, [ui.text(label, { size: 13, weight: 540 }), fieldHint(description)]),
      ui.switch({ checked, disabled: add.saving, label, onChange: (e) => onChange(Boolean(e.checked)) }),
    ])

  ctx.AddDialog({
    id: "add-profile",
    title: "Add Claude Profile",
    onDismiss: () => {
      add.created = null
    },
    render: () => {
      void changed.Version()
      void nameEditor.Version()
      void idEditor.Version()
      void dirEditor.Version()
      const created = add.created
      if (created) {
        const login = loginMap.get(created.id)
        if (login && !login.active && login.phase === "authenticated") {
          add.created = null
          setTimeout(() => Dialog.Close(), 0)
        }
        return ui.frame({ direction: "col", gap: 12, pad: 16, focusReturn: "add-done" }, [
          ui.dialogHeader({ title: `Sign in to ${created.name}`, description: `Profile "${created.id}" is ready. Complete sign-in below.`, wrapTitle: true }),
          ui.row({ gap: 7, align: "center" }, [ui.text(created.name, { size: 13, weight: 560 }), chip(created.id, true)]),
          fieldHint(created.configDir, true),
          renderAuthBlock(created.id, { showWhenHealthy: true }),
          ui.row({ gap: 8, justify: "end" }, [
            ui.button({ key: "add-done", text: login?.active ? "Skip for now" : "Done", variant: "neutral", onPress: () => Dialog.Close() }),
          ]),
        ])
      }
      const name = nameEditor.Text().trim()
      const id = idEditor.Text().trim()
      const idError = !id && !name && !add.idTouched ? null : validateProfileId(id, profiles ?? [], externalProviderIds())
      const defaultDir = inferDefaultConfigDir(id, profiles ?? [], looksWindows())
      return ui.frame({ direction: "col", gap: 12, pad: 16, focusReturn: "add-name" }, [
        ui.dialogHeader({ title: "Add Claude Profile", description: "Create an isolated Claude Code subscription profile. Built-in ~/.claude is untouched." }),
        ui.col({ gap: 5 }, [
          fieldLabel("Display Name"),
          ui.field({
            key: "add-name",
            editor: nameEditor,
            label: "Display Name",
            placeholder: "e.g. Work, Personal, Claude 2",
            disabled: add.saving,
            onSubmit: () => void submitAddProfile(),
          }),
        ]),
        ui.col({ gap: 5 }, [
          fieldLabel("Profile ID"),
          ui.field({
            editor: idEditor,
            label: "Profile ID",
            placeholder: "e.g. claude-work or claude2",
            invalid: Boolean(idError),
            disabled: add.saving,
            onSubmit: () => void submitAddProfile(),
          }),
          idError
            ? ui.text(idError, { size: 11.5, lineHeight: 15, color: "status-danger", wrap: true })
            : fieldHint("Used as the provider ID in OpenCode (auto-generated from Display Name)."),
        ]),
        ui.col({ gap: 5 }, [
          fieldLabel("Config Folder"),
          ui.row({ gap: 6, align: "center" }, [
            ui.field({ editor: dirEditor, label: "Config Folder", placeholder: defaultDir, disabled: add.saving, grow: 1, onSubmit: () => void submitAddProfile() }),
            ui.button({ text: "Browse", icon: "folder", variant: "neutral", disabled: add.saving, onPress: () => void pickFolder() }),
          ]),
          ui.row({ gap: 4, wrap: true }, [fieldHint("Folder:"), fieldHint(dirEditor.Text().trim() || defaultDir, true)]),
        ]),
        ui.col({ gap: 8, px: 10, py: 9, radius: 7, fill: "bg-base", border: "border-weak", borderWidth: 0.5 }, [
          optionRow("Sign in with Claude in browser", "Opens Claude authentication right after creating the profile.", add.signIn, (v) => {
            add.signIn = v
            bump()
          }),
          optionRow("Select in current composer", "Switch the active session's model selector to this profile.", add.select, (v) => {
            add.select = v
            bump()
          }),
        ]),
        add.error ? alert(add.error, "danger") : null,
        ui.row({ gap: 8, justify: "end" }, [
          ui.button({ text: "Cancel", variant: "neutral", disabled: add.saving, onPress: () => Dialog.Close() }),
          ui.button({ text: "Add profile", icon: "plus", variant: "contrast", loading: add.saving, disabled: !canSubmitAdd(), onPress: () => void submitAddProfile() }),
        ]),
      ])
    },
  })

  // -------------------------------------------------------------------------- commands
  ctx.AddCommand({
    id: "add-profile",
    title: "Claude Multiuser: Add Profile",
    description: "Create and sign in to an isolated Claude Code profile",
    keywords: "claude profile account login add new setup",
    section: "model",
    slash: { name: "claude-add-profile", arguments: true },
    run: (input) => openAddProfile(typeof input === "string" && input.trim() ? input.trim() : undefined),
  })

  ctx.AddCommand({
    id: "profiles",
    title: "Claude Multiuser: Manage Profiles",
    description: "View, switch, sign in, or remove Claude Code profiles",
    keywords: "claude profiles accounts manage login remove",
    section: "model",
    slash: { name: "claude-profiles" },
    run: () => openManage(),
  })

  ctx.AddCommand({
    id: "reset",
    title: "Claude Multiuser: Reset Session",
    section: "session",
    slash: { name: "claude-reset" },
    run: async () => {
      const sid = currentSessionId()
      if (!sid) return void Toast.Info("No active session to reset")
      const dir = currentDirectory()
      const pid = await resolveTargetProfile(dir)
      if (!pid) return
      await resetSession(sid, pid, dir, false)
    },
  })

  ctx.AddCommand({
    id: "usage",
    title: "Claude Multiuser: Show Quota & Resets",
    section: "session",
    slash: { name: "claude-usage" },
    run: async () => {
      const dir = currentDirectory()
      const pid = await resolveTargetProfile(dir)
      if (!pid) return void Toast.Info("No Claude profile selected")
      const name = profileName(pid)
      const loading = Toast.Show({ title: `Fetching ${name} quota...`, variant: "loading", persistent: true })
      try {
        const summary = await loadUsage(pid, dir, "force")
        if (!summary) return
        Toast.Show({
          title: summary.error ? `${name} quota error` : `${name} Quota & Resets`,
          description: fmtUsageToastBody(summary),
          variant: summary.error ? "error" : "default",
          duration: 10,
        })
      } finally {
        loading.Dismiss()
      }
    },
  })

  ctx.AddCommand({
    id: "refresh-models",
    title: "Claude Multiuser: Refresh Models",
    description: "Ask Claude Code for every profile's model list now",
    keywords: "claude models refresh list update new",
    section: "model",
    slash: { name: "claude-refresh-models" },
    run: () => refreshModels(),
  })

  // The model picker / composer can switch to a Claude profile at any time: redraw the pill.
  Models.Changed.Connect(() => bump())
  Sessions.RoutedChanged.Connect(() => bump())
  void ensureProfiles(currentDirectory())

  ctx.Disposing.Connect(() => {
    disposed = true
    if (clockTimer !== undefined) clearInterval(clockTimer)
  })
})
