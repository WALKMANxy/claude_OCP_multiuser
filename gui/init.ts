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
}

const RPC_ID = "claude-multiuser"
const DEFAULT_AUTO_COMPACT_WINDOW = 400_000
const EXPIRY_WARNING_WINDOW_MS = 7 * 24 * 60 * 60 * 1000
const QUOTA_STEP = 5
const ERROR_BACKOFF_MS = 10_000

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

function pillSummary(items: Activity[]): string {
  const tasks = items.filter((i) => i.kind === "task").length
  const agents = items.length - tasks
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
  const trimmed = (raw ?? "").trim().replace(/^resets\s+/i, "")
  if (!trimmed) return ""
  let cleaned = trimmed
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""
    const suffix = tz ? ` (${tz})` : ""
    if (suffix && cleaned.toLowerCase().endsWith(suffix.toLowerCase())) cleaned = cleaned.slice(0, -suffix.length).trim()
  } catch {}
  return cleaned ? `resets ${cleaned}` : ""
}

function formatActivityEntry(a: ActivityWindow): string {
  return `${a.window}: ${a.requests} req · ${plural(a.sessions, "session", "sessions")}`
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
  return `Credentials expire in ${rel}.`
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

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/^[0-9-]+/, "")
}

function authBadge(auth: AuthInfo | undefined): { text: string; variant: "success" | "warning" | "danger" | "neutral" } {
  switch (auth?.status) {
    case "authenticated":
      return { text: "Signed in", variant: "success" }
    case "expired":
      return { text: "Expired", variant: "danger" }
    case "unauthenticated":
      return { text: "Not signed in", variant: "warning" }
    default:
      return { text: "Unknown", variant: "neutral" }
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

  const fetchActivity = async (sid: string, pid: string, directory?: string, force = false) => {
    const k = key(sid, pid)
    if (!force && activityLoaded.has(k)) return
    activityLoaded.add(k)
    try {
      const out = await rpc<{ items: Activity[] }>("getActivity", { sessionID: sid, profileId: pid }, directory)
      activityMap.set(k, out.items)
      bump()
    } catch {}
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

  const loadUsage = async (pid: string, directory?: string, force = false): Promise<UsageSummary | undefined> => {
    if (usageLoading.has(pid)) return usageMap.get(pid)
    usageLoading.add(pid)
    bump()
    try {
      const out = await rpc<UsageSummary>("getUsage", { profileId: pid, force, cachedOnly: !force }, directory)
      usageMap.set(pid, out)
      return out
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
      if (force) usageMap.set(pid, failed)
      return failed
    } finally {
      usageLoading.delete(pid)
      bump()
    }
  }

  const loadLive = async (pid: string, directory?: string) => {
    try {
      const out = await rpc<{ live: LiveQuota | null }>("getLiveQuota", { profileId: pid }, directory)
      if (out.live) {
        liveMap.set(pid, out.live)
        bump()
      }
    } catch {}
  }

  // Quota circle: the highest percent used across limits, and one hover line per limit.
  const quotaView = (pid: string): { percent: number; lines: string[] } | undefined => {
    const live = liveMap.get(pid)
    const usage = usageMap.get(pid)
    const liveHasData = Boolean(live && live.windows.length > 0)
    if (usage && !usage.error && usage.buckets.length > 0 && (!liveHasData || usage.fetchedAt >= live!.at)) {
      return {
        percent: Math.max(...usage.buckets.map((b) => b.usedPercent)),
        lines: usage.buckets.map((b) => {
          const reset = formatResetText(b.resetLabel)
          return `${b.label}: ${Math.round(b.usedPercent)}% used${reset ? `, ${reset}` : ""}`
        }),
      }
    }
    if (live && liveHasData) {
      return {
        percent: Math.max(...live.windows.map((w) => w.usedPercent)),
        lines: live.windows.map((w) => {
          const reset = formatResetText(w.resetLabel)
          return `${LIVE_WINDOW_LABELS[w.name] ?? w.name.replace(/_/g, " ")}: ${w.usedPercent}% used${reset ? `, ${reset}` : ""}`
        }),
      }
    }
    return undefined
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
    if (!usageMap.has(pid)) void loadUsage(pid, directory, false)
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
        if (data.reason === "removed") {
          authMap.delete(data.profileId)
          loginMap.delete(data.profileId)
          usageMap.delete(data.profileId)
          liveMap.delete(data.profileId)
        }
        setProfiles(data.profiles)
        break
      }
      case "loginProgress": {
        const prev = loginMap.get(data.profileId)
        const active = isLoginPhaseActive(data.phase)
        loginMap.set(data.profileId, {
          active,
          phase: data.phase,
          authUrl: data.authUrl ?? (active ? (prev?.authUrl ?? null) : null),
          commandHint: data.commandHint ?? null,
          message: data.message ?? null,
        })
        if (data.phase === "authenticated") {
          void refreshAuth(data.profileId, currentDirectory(), true)
          refreshAllStatesFor(data.profileId)
        }
        if (data.phase === "awaiting_code") void promptForLoginCode(data.profileId)
        bump()
        break
      }
      case "authChanged": {
        authMap.set(data.profileId, data.auth)
        bump()
        break
      }
      case "activityChanged": {
        activityMap.set(key(data.sessionID, data.profileId), data.items ?? [])
        bump()
        break
      }
      case "usageChanged": {
        if (data.live) liveMap.set(data.profileId, data.live)
        bump()
        break
      }
    }
  })

  // -------------------------------------------------------------------------- login flow
  const codePrompts = new Set<string>()
  async function promptForLoginCode(pid: string) {
    if (codePrompts.has(pid)) return
    codePrompts.add(pid)
    try {
      const code = await Dialog.PromptAsync({
        title: `Sign in to ${profileName(pid)}`,
        body: "Paste the authorization code shown in your browser after approving access.",
        placeholder: "Authorization code",
        confirmLabel: "Submit",
        secret: true,
      })
      if (code == null || !code.trim()) {
        if (loginMap.get(pid)?.active) await cancelLogin(pid)
        return
      }
      await rpc("submitLoginCode", { profileId: pid, code: code.trim() }, currentDirectory())
    } catch (err) {
      Toast.Error("Failed to submit login code", fmtErr(err))
    } finally {
      codePrompts.delete(pid)
    }
  }

  const loginsRunning = new Set<string>()
  async function startLogin(pid: string) {
    if (loginsRunning.has(pid)) return
    loginsRunning.add(pid)
    loginMap.set(pid, { active: true, phase: "starting", authUrl: null, commandHint: null, message: null })
    bump()
    const toast = Toast.Show({ title: `Signing in to ${profileName(pid)}...`, description: "Complete sign-in in your browser.", variant: "loading", persistent: true })
    try {
      const res = await rpc<{ status: string; auth: AuthInfo; message: string | null; commandHint: string | null; authUrl: string | null }>(
        "loginProfile",
        { profileId: pid },
        currentDirectory(),
      )
      authMap.set(pid, res.auth)
      loginMap.set(pid, {
        active: false,
        phase: (res.status === "authenticated" ? "authenticated" : res.status) as LoginPhase,
        authUrl: null,
        commandHint: res.commandHint,
        message: res.message,
      })
      if (res.status === "authenticated") {
        Toast.Success(`${profileName(pid)} signed in`, res.auth.accountEmail ?? undefined)
        refreshAllStatesFor(pid)
      } else if (res.status === "tty_required") {
        Toast.Show({ title: "Sign in from a terminal", description: res.commandHint ?? res.message ?? "", variant: "default", duration: 15_000 })
      } else if (res.status !== "cancelled") {
        Toast.Error(`${profileName(pid)} sign-in ${res.status}`, res.message ?? undefined)
      }
    } catch (err) {
      loginMap.set(pid, { active: false, phase: "error", authUrl: null, commandHint: null, message: fmtErr(err) })
      Toast.Error("Claude sign-in failed", fmtErr(err))
    } finally {
      toast.Dismiss()
      loginsRunning.delete(pid)
      bump()
    }
  }

  async function cancelLogin(pid: string) {
    try {
      await rpc("cancelLogin", { profileId: pid }, currentDirectory())
    } catch (err) {
      Toast.Error("Failed to cancel sign-in", fmtErr(err))
    }
  }

  // -------------------------------------------------------------------------- composer
  const useProfileInComposer = (pid: string): boolean => {
    const current = Composer.Model()
    const models = Models.List().filter((m) => m.providerId === pid)
    const candidates: string[] = []
    if (current && models.some((m) => m.modelId === current.modelId)) candidates.push(current.modelId)
    for (const m of models) if (!candidates.includes(m.modelId)) candidates.push(m.modelId)
    const pick = candidates[0]
    if (!pick) return false
    try {
      Composer.SetModel(pid, pick)
      return true
    } catch {
      return false
    }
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
    codeModeSaving: false,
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

  async function selectCodeMode(sid: string, pid: string, dir: string, enabled: boolean) {
    if (pop.codeModeSaving) return
    pop.error = null
    pop.codeModeSaving = true
    bump()
    try {
      const next = await rpc<SessionState>("setCodeMode", { sessionID: sid, profileId: pid, enabled }, dir)
      sessionStates.set(key(sid, pid), next)
      if (chatDefaults?.remember) void refreshChatDefaults(dir)
    } catch (err) {
      pop.error = fmtErr(err)
    } finally {
      pop.codeModeSaving = false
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

  // -------------------------------------------------------------------------- popover UI
  const sectionTitle = (text: string) => ui.text(text, { size: 11, weight: "semibold", color: "text-weak" })
  const hint = (text: string) => ui.text(text, { size: 11, color: "text-weaker", wrap: true })
  const alert = (text: string, tone: "danger" | "warning") =>
    ui.row({ gap: 6, pad: 8, radius: 6, fill: "surface-2", align: "start" }, [
      ui.icon(tone === "danger" ? "circle-exclamation" : "warning", { size: 14, tone }),
      ui.text(text, { size: 12, wrap: true, maxLines: 3, grow: 1, shrink: true }),
    ])

  function renderAuthBlock(pid: string): UiNode | null {
    const auth = authMap.get(pid)
    const login = loginMap.get(pid)
    if (login?.active) {
      return ui.col({ gap: 6, pad: 8, radius: 6, fill: "surface-2" }, [
        ui.row({ gap: 6, align: "center" }, [
          ui.loader({ size: 14 }),
          ui.text(login.phase === "awaiting_code" ? "Waiting for the authorization code..." : "Signing in... complete it in your browser.", { size: 12, grow: 1, wrap: true }),
        ]),
        ui.row({ gap: 6 }, [
          login.authUrl ? ui.button({ text: "Open sign-in page", size: "small", variant: "neutral", icon: "open-external" as IconName, onPress: () => System.OpenExternal(login.authUrl!) }) : null,
          login.phase === "awaiting_code" ? ui.button({ text: "Enter code", size: "small", variant: "neutral", onPress: () => void promptForLoginCode(pid) }) : null,
          ui.button({ text: "Cancel", size: "small", variant: "ghost", onPress: () => void cancelLogin(pid) }),
        ]),
      ])
    }
    if (auth?.status === "unauthenticated" || auth?.status === "expired") {
      return ui.col({ gap: 6, pad: 8, radius: 6, fill: "surface-2" }, [
        ui.row({ gap: 6, align: "center" }, [
          ui.icon("warning", { size: 14, tone: "warning" }),
          ui.text(auth.status === "expired" ? "Claude credentials expired." : "This profile is not signed in.", { size: 12, grow: 1, wrap: true }),
        ]),
        ui.button({ text: auth.status === "expired" ? "Sign in again" : "Sign in", size: "small", variant: "primary", onPress: () => void startLogin(pid) }),
      ])
    }
    return null
  }

  function renderUsage(pid: string, dir: string): UiNode {
    const usage = usageMap.get(pid)
    const loading = usageLoading.has(pid)
    let body: (UiNode | null)[]
    if (!usage) {
      body = [hint(loading ? "Loading quota..." : "Click Refresh to load quota.")]
    } else if (usage.error || usage.buckets.length === 0) {
      body = [hint(usage.error ?? "No quota data available.")]
    } else {
      body = usage.buckets.map((b) => {
        const used = Math.max(0, Math.min(100, Math.round(b.usedPercent)))
        const reset = formatResetText(b.resetLabel)
        return ui.col({ key: `bucket-${b.id}`, gap: 4 }, [
          ui.row({ gap: 6, align: "center" }, [
            ui.text(b.label, { size: 12, weight: "medium", truncate: true, shrink: true }),
            ui.text(`${used}% used`, { size: 11, color: "text-weak", tabular: true }),
            ui.spacer(),
            reset ? ui.text(reset, { size: 11, color: "text-weaker", truncate: true, shrink: true }) : null,
          ]),
          ui.progressBar({ value: used, max: 100, tone: barTone(used), height: 4 }),
        ])
      })
      if (usage.activity.length > 0) body.push(hint(usage.activity.map(formatActivityEntry).join(" · ")))
    }
    return ui.col({ gap: 6 }, [
      ui.row({ align: "center" }, [
        sectionTitle("Quota & resets"),
        ui.spacer(),
        ui.button({ text: "Refresh", icon: "refresh", size: "small", variant: "ghost", loading, onPress: () => void loadUsage(pid, dir, true) }),
      ]),
      ui.col({ gap: 8, pad: 8, radius: 6, fill: "surface-2" }, body),
    ])
  }

  function renderRunning(items: Activity[], sid: string, pid: string, dir: string): UiNode | null {
    if (items.length === 0) return null
    const ordered = [...items].sort((a, b) => Number(a.kind === "task") - Number(b.kind === "task"))
    const now = System.Now()
    if (pop.runningOpen) ensureClock()
    return ui.collapsible(
      {
        title: "Running now",
        badge: runningSummary(items),
        open: pop.runningOpen,
        size: "small",
        onToggle: () => {
          pop.runningOpen = !pop.runningOpen
          bump()
        },
      },
      ordered.map((item) =>
        ui.col({ key: `act-${item.id}`, gap: 2, py: 4 }, [
          ui.row({ gap: 6, align: "center" }, [
            ui.loader({ size: 12 }),
            ui.text(item.kind === "task" ? (item.description ?? "Background task") : item.label, {
              size: 12,
              truncate: true,
              grow: 1,
              shrink: true,
              help: item.description ?? item.label,
            }),
            ui.text(`${formatElapsed(now - item.startedAt)}${item.tools > 0 ? ` · ${plural(item.tools, "tool", "tools")}` : ""}`, {
              size: 11,
              color: "text-weak",
              tabular: true,
            }),
            item.backgroundable
              ? ui.button({ text: "Background", size: "small", variant: "ghost", help: "Move it to the background: Claude is free again and it keeps running", onPress: () => void taskAction("backgroundTask", sid, pid, dir, item.id) })
              : null,
            item.stoppable
              ? ui.button({ text: "Stop", size: "small", variant: "ghost", onPress: () => void taskAction("stopBackgroundTask", sid, pid, dir, item.id) })
              : null,
          ]),
          item.lastAction ? ui.text(item.lastAction, { size: 11, mono: true, color: "text-weaker", truncate: true }) : null,
        ]),
      ),
    )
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
      void loadUsage(pid, dir, false)
    }

    const st = sessionStates.get(target)
    const auth = authMap.get(pid)
    const login = loginMap.get(pid)
    const usage = usageMap.get(pid)
    const info = profileInfo(pid)
    const activeMode: ApprovalMode = st?.mode ?? chatDefaults?.mode ?? "auto"
    const needsSignIn = auth?.status === "unauthenticated" || auth?.status === "expired"
    const codeMode = st?.codeModeEnabled ?? chatDefaults?.codeMode ?? true
    const relayed = st?.relayedToolCount ?? 0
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

    return ui.col({ key: "clm-panel", gap: 12, pt: 4, px: 8, pb: 8, w: "full" }, [
      // Status header
      ui.row(
        { gap: 8, align: "center", help: `${profileName(pid)} — ${statusText}${auth?.accountEmail ? ` · ${auth.accountEmail}` : ""}${info?.configDir ? ` (${info.configDir})` : ""}` },
        [
          ui.box({ w: 8, h: 8, radius: 4, fill: dot }),
          ui.col({ gap: 0, grow: 1, shrink: true }, [
            ui.text(profileName(pid), { size: 13, weight: "semibold", truncate: true }),
            ui.text(`${statusText}${auth?.accountEmail ? ` · ${auth.accountEmail}` : ""}`, { size: 11, color: "text-weak", truncate: true }),
          ]),
          auth?.subscriptionType ? ui.badge({ text: auth.subscriptionType, variant: "subtle" }) : null,
          ui.badge({ text: formatAutoCompactChip(st?.autoCompactWindow ?? info?.autoCompactWindow), variant: "neutral", mono: true }),
        ],
      ),

      renderAuthBlock(pid),
      errorText ? alert(errorText, "danger") : null,
      expiry ? alert(expiry, "warning") : null,

      // Approval mode
      ui.col({ gap: 6 }, [
        sectionTitle("Approval mode"),
        ui.segmented({
          items: MODE_OPTIONS.map((m) => ({ id: m.id, label: m.label })),
          value: pop.modeSaving ?? activeMode,
          w: "full",
          onChange: (e) => {
            if (e.value) void selectMode(sid, pid, dir, e.value as ApprovalMode)
          },
        }),
        hint(modeMeta.detail),
      ]),

      // OpenCode tools (Code Mode)
      ui.col({ gap: 4 }, [
        ui.row({ gap: 8, align: "center" }, [
          ui.col({ gap: 0, grow: 1, shrink: true }, [
            ui.text(relayed > 0 && codeMode ? `OpenCode tools (${relayed})` : "OpenCode tools", { size: 12, weight: "medium" }),
            hint("Subagents, questions, MCP"),
          ]),
          ui.switch({ checked: codeMode, disabled: pop.codeModeSaving, onChange: (e) => void selectCodeMode(sid, pid, dir, Boolean(e.checked)) }),
        ]),
        hint("Switching mid-chat costs a small cache rebuild. More in Manage › Settings."),
        st?.chrome ? hint("✓ Claude in Chrome: on in this chat") : null,
      ]),

      renderRunning(running, sid, pid, dir),
      renderUsage(pid, dir),

      // Actions
      ui.col({ gap: 6 }, [
        ui.button({ text: "Reset session", icon: "reset", size: "small", variant: "neutral", w: "full", loading: pop.resetting, onPress: () => void resetSession(sid, pid, dir) }),
        ui.row({ gap: 6 }, [
          ui.button({
            text: "Add profile",
            icon: "plus",
            size: "small",
            variant: "neutral",
            grow: 1,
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
            grow: 1,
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
    busy: new Set<string>(),
    error: null as string | null,
    deleteFolder: false,
    confirmRemove: null as string | null,
  }

  function openManage() {
    manage.error = null
    manage.confirmRemove = null
    void ensureProfiles(currentDirectory(), true).then((list) => {
      for (const p of list ?? []) void refreshAuth(p.id, currentDirectory(), false)
    })
    void refreshChatDefaults(currentDirectory())
    Dialog.Open("manage")
  }

  async function removeProfile(pid: string) {
    manage.busy.add(pid)
    manage.error = null
    bump()
    try {
      const out = await rpc<{ removedId: string; deletedConfigDir: boolean; profiles: ProfileInfo[] }>(
        "removeProfile",
        { profileId: pid, deleteConfigDir: manage.deleteFolder },
        currentDirectory(),
      )
      setProfiles(out.profiles)
      Toast.Success("Profile removed", out.deletedConfigDir ? "Its config folder was deleted." : undefined)
      manage.confirmRemove = null
    } catch (err) {
      manage.error = fmtErr(err)
    } finally {
      manage.busy.delete(pid)
      bump()
    }
  }

  async function setDefaults(patch: Partial<ChatDefaults>) {
    try {
      chatDefaults = await rpc<ChatDefaults>("setChatDefaults", patch, currentDirectory())
    } catch (err) {
      manage.error = fmtErr(err)
    }
    bump()
  }

  ctx.AddDialog({
    id: "manage",
    title: "Claude profiles",
    size: "tall",
    render: () => {
      void changed.Version()
      const list = profiles ?? []
      const active = composerProfile()
      const rows = list.map((p) => {
        const auth = authMap.get(p.id) ?? p.auth
        const badge = authBadge(auth)
        const busy = manage.busy.has(p.id)
        const login = loginMap.get(p.id)
        const confirming = manage.confirmRemove === p.id
        return ui.col({ key: `p-${p.id}`, gap: 6, pad: 10, radius: 8, fill: "surface-1", border: p.id === active ? "accent" : "border-weak" }, [
          ui.row({ gap: 8, align: "center" }, [
            ui.col({ gap: 0, grow: 1, shrink: true }, [
              ui.row({ gap: 6, align: "center" }, [
                ui.text(p.name, { size: 13, weight: "semibold", truncate: true, shrink: true }),
                ui.text(p.id, { size: 11, mono: true, color: "text-weaker" }),
              ]),
              ui.text(p.configDir, { size: 11, mono: true, color: "text-weak", truncate: true, help: p.configDir }),
              auth?.accountEmail ? ui.text(auth.accountEmail, { size: 11, color: "text-weak", truncate: true }) : null,
            ]),
            ui.badge({ text: login?.active ? "Signing in" : badge.text, variant: login?.active ? "warning" : badge.variant }),
          ]),
          confirming
            ? ui.col({ gap: 6 }, [
                ui.checkbox({
                  text: "Also delete the config folder on disk",
                  checked: manage.deleteFolder,
                  onChange: (e: UiEvent) => {
                    manage.deleteFolder = Boolean(e.checked)
                    bump()
                  },
                }),
                ui.row({ gap: 6 }, [
                  ui.button({ text: "Remove", size: "small", variant: "danger", loading: busy, onPress: () => void removeProfile(p.id) }),
                  ui.button({ text: "Cancel", size: "small", variant: "ghost", onPress: () => { manage.confirmRemove = null; bump() } }),
                ]),
              ])
            : ui.row({ gap: 6, wrap: true }, [
                ui.button({
                  text: p.id === active ? "In use" : "Use",
                  size: "small",
                  variant: "neutral",
                  disabled: p.id === active,
                  onPress: () => {
                    if (useProfileInComposer(p.id)) {
                      Toast.Success(`Using ${p.name}`)
                      Dialog.Close()
                    } else Toast.Error(`Couldn't select ${p.name}`, "No models for this profile are listed yet.")
                  },
                }),
                login?.active
                  ? ui.button({ text: "Cancel sign-in", size: "small", variant: "ghost", onPress: () => void cancelLogin(p.id) })
                  : ui.button({ text: auth?.status === "authenticated" ? "Re-authenticate" : "Sign in", size: "small", variant: "neutral", onPress: () => void startLogin(p.id) }),
                ui.button({ text: "Reveal", size: "small", variant: "ghost", onPress: () => System.Reveal(p.configDir) }),
                p.removable === false
                  ? null
                  : ui.button({ text: "Remove", size: "small", variant: "ghost", onPress: () => { manage.confirmRemove = p.id; manage.deleteFolder = false; bump() } }),
              ]),
        ])
      })
      const d = chatDefaults
      return ui.frame({ direction: "col", gap: 12, pad: 16, focusReturn: "manage-add" }, [
        ui.dialogHeader({ title: "Claude profiles", description: "Each profile is an isolated Claude Code config folder with its own sign-in." }),
        manage.error ? alert(manage.error, "danger") : null,
        list.length === 0 ? hint("No profiles yet.") : null,
        ...rows,
        ui.button({ key: "manage-add", text: "Add profile", icon: "plus", size: "small", variant: "neutral", onPress: () => openAddProfile() }),
        ui.divider(),
        sectionTitle("Settings for new chats"),
        d
          ? ui.col({ gap: 8 }, [
              ui.row({ gap: 8, align: "center" }, [
                ui.col({ gap: 0, grow: 1, shrink: true }, [ui.text("OpenCode tools on by default", { size: 12 }), hint("Relays OpenCode's tools to Claude as mcp__oc__<tool>.")]),
                ui.switch({ checked: d.codeMode, onChange: (e) => void setDefaults({ codeMode: Boolean(e.checked) }) }),
              ]),
              ui.col({ gap: 4 }, [
                ui.text("Default approval mode", { size: 12 }),
                ui.segmented({ items: MODE_OPTIONS.map((m) => ({ id: m.id, label: m.label })), value: d.mode, w: "full", onChange: (e) => e.value && void setDefaults({ mode: e.value as ApprovalMode }) }),
              ]),
              ui.row({ gap: 8, align: "center" }, [
                ui.col({ gap: 0, grow: 1, shrink: true }, [ui.text("Remember my last choice", { size: 12 }), hint("A change in the popover becomes the new default.")]),
                ui.switch({ checked: d.remember, onChange: (e) => void setDefaults({ remember: Boolean(e.checked) }) }),
              ]),
            ])
          : ui.loader({ size: 14 }),
      ])
    },
  })

  // -------------------------------------------------------------------------- add-profile dialog
  const nameEditor = ctx.CreateEditor("")
  const idEditor = ctx.CreateEditor("")
  const dirEditor = ctx.CreateEditor("")
  const add = { idTouched: false, signIn: true, select: true, saving: false, error: null as string | null, attempt: 0 }

  nameEditor.Changed.Connect((text) => {
    if (!add.idTouched) idEditor.SetText(slugify(text))
    bump()
  })
  idEditor.Changed.Connect(() => {
    if (idEditor.Focused()) add.idTouched = true
    bump()
  })
  dirEditor.Changed.Connect(() => bump())

  function suggestConfigDir(id: string): string {
    const folder = `.${id || "claude2"}`
    const sample = profiles?.find((p) => /[\\/]\.claude[^\\/]*$/i.test(p.configDir))
    const m = sample ? /^(.*?)([\\/])\.claude[^\\/]*$/i.exec(sample.configDir) : null
    if (m && m[1]) return `${m[1]}${m[2]}${folder}`
    return `~/${folder}`
  }

  function openAddProfile(initialName?: string) {
    add.idTouched = false
    add.saving = false
    add.error = null
    add.attempt++
    nameEditor.SetText(initialName ?? "")
    idEditor.SetText(slugify(initialName ?? ""))
    dirEditor.SetText("")
    void ensureProfiles(currentDirectory())
    Dialog.Open("add-profile")
    setTimeout(() => nameEditor.Focus(), 50)
  }

  function validateId(id: string): string | null {
    if (!id) return "Profile ID is required."
    if (!PROFILE_ID_RE.test(id)) return "Use lowercase letters, digits and single hyphens, starting with a letter."
    if (RESERVED_PROFILE_IDS.has(id)) return `"${id}" is reserved.`
    if (profiles?.some((p) => p.id === id)) return `A profile with ID "${id}" already exists.`
    return null
  }

  async function submitAddProfile() {
    const name = nameEditor.Text().trim()
    const id = idEditor.Text().trim()
    const configDir = dirEditor.Text().trim() || suggestConfigDir(id)
    const idError = validateId(id)
    if (!name) add.error = "Display name is required."
    else if (idError) add.error = idError
    if ((!name || idError) || add.saving) return bump()
    const attempt = add.attempt
    add.saving = true
    add.error = null
    bump()
    try {
      const out = await rpc<{ profile: ProfileInfo; profiles: ProfileInfo[]; auth: AuthInfo }>("addProfile", { name, id, configDir }, currentDirectory())
      if (attempt !== add.attempt) return
      setProfiles(out.profiles)
      authMap.set(out.profile.id, out.auth)
      Dialog.Close()
      Toast.Success(`Profile ${out.profile.name} added`)
      if (add.select) setTimeout(() => useProfileInComposer(out.profile.id), 1_500)
      if (add.signIn && out.auth.status !== "authenticated") void startLogin(out.profile.id)
    } catch (err) {
      if (attempt === add.attempt) add.error = fmtErr(err)
    } finally {
      if (attempt === add.attempt) add.saving = false
      bump()
    }
  }

  ctx.AddDialog({
    id: "add-profile",
    title: "Add Claude profile",
    render: () => {
      void changed.Version()
      void nameEditor.Version()
      void idEditor.Version()
      const id = idEditor.Text().trim()
      const idError = id ? validateId(id) : null
      return ui.frame({ direction: "col", gap: 12, pad: 16, focusReturn: "add-name" }, [
        ui.dialogHeader({ title: "Add Claude profile", description: "An isolated Claude Code account with its own config folder." }),
        ui.col({ gap: 4 }, [
          ui.text("Display name", { size: 12, weight: "medium" }),
          ui.field({ key: "add-name", editor: nameEditor, placeholder: "Work, Claude 2...", onSubmit: () => void submitAddProfile() }),
        ]),
        ui.col({ gap: 4 }, [
          ui.text("Profile ID", { size: 12, weight: "medium" }),
          ui.field({ editor: idEditor, placeholder: "work", mono: true, invalid: Boolean(idError), onSubmit: () => void submitAddProfile() }),
          idError ? ui.text(idError, { size: 11, color: "status-danger", wrap: true }) : hint("Shown in the model picker as the provider."),
        ]),
        ui.col({ gap: 4 }, [
          ui.text("Config folder", { size: 12, weight: "medium" }),
          ui.field({ editor: dirEditor, placeholder: suggestConfigDir(id), mono: true, onSubmit: () => void submitAddProfile() }),
          hint("Leave empty to use the suggested folder."),
        ]),
        ui.row({ gap: 8, align: "center" }, [
          ui.text("Sign in with Claude in browser", { size: 12, grow: 1 }),
          ui.switch({ checked: add.signIn, onChange: (e) => { add.signIn = Boolean(e.checked); bump() } }),
        ]),
        ui.row({ gap: 8, align: "center" }, [
          ui.text("Select in current composer", { size: 12, grow: 1 }),
          ui.switch({ checked: add.select, onChange: (e) => { add.select = Boolean(e.checked); bump() } }),
        ]),
        add.error ? alert(add.error, "danger") : null,
        ui.row({ gap: 8, justify: "end" }, [
          ui.button({ text: "Cancel", size: "small", variant: "ghost", onPress: () => Dialog.Close() }),
          ui.button({ text: "Add profile", size: "small", variant: "primary", loading: add.saving, onPress: () => void submitAddProfile() }),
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
        const summary = await loadUsage(pid, dir, true)
        if (!summary) return
        Toast.Show({
          title: summary.error ? `${name} quota error` : `${name} Quota & Resets`,
          description: fmtUsageToastBody(summary),
          variant: summary.error ? "error" : "default",
          duration: 10_000,
        })
      } finally {
        loading.Dismiss()
      }
    },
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
