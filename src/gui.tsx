import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  getOwner,
  onCleanup,
  runWithOwner,
  untrack,
  type Accessor,
  type JSX,
  type Setter,
} from "solid-js"
import {
  Command,
  ComposerPill,
  Plugin,
  Style,
  type ComposerPillMenuProps,
  type ComposerPillTone,
  type ComposerPillView,
  type DialogHandle,
} from "@opencode/plugin/gui"
import {
  ClaudeMultiuserRpc,
  type ClaudeActivityWindow,
  type ClaudeAddProfileInput,
  type ClaudeAddProfileOutput,
  type ClaudeApprovalMode,
  type ClaudeAuthChangedEvent,
  type ClaudeCancelLoginInput,
  type ClaudeCancelLoginOutput,
  type ClaudeGetAuthStatusInput,
  type ClaudeGetAuthStatusOutput,
  type ClaudeLoginPhase,
  type ClaudeLoginProfileInput,
  type ClaudeLoginProgressEvent,
  type ClaudeLoginResult,
  type ClaudeProfileAuthInfo,
  type ClaudeProfileAuthState,
  type ClaudeProfileInfo,
  type ClaudeProfileSource,
  type ClaudeProfilesChangedEvent,
  type ClaudeQuotaBucket,
  type ClaudeRemoveProfileInput,
  type ClaudeRemoveProfileOutput,
  type ClaudeSessionState,
  type ClaudeSubmitLoginCodeInput,
  type ClaudeSubmitLoginCodeOutput,
  type ClaudeUsageSummary,
  type ClaudeLiveQuota,
  type ClaudeChatDefaultsState,
  type ClaudeSubagentActivity,
} from "./rpc.js"

const ERROR_BACKOFF_MS = 10_000
const DEFAULT_AUTO_COMPACT_WINDOW = 400_000
const EXPIRY_WARNING_WINDOW_MS = 7 * 24 * 60 * 60 * 1000

const PROFILE_ID_RE = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/
const RESERVED_PROFILE_IDS = new Set([
  "claude",
  "claude-agent",
  "anthropic",
  "openai",
  "google",
  "opencode",
  "copilot",
  "github-copilot",
  "bedrock",
  "vertex",
  "azure",
  "openrouter",
  "groq",
  "deepseek",
  "xai",
  "mistral",
  "cohere",
  "perplexity",
  "together",
  "fireworks",
  "ollama",
])

const MODE_LABELS: Record<ClaudeApprovalMode, string> = {
  auto: "Auto",
  "accept-edits": "Accept edits",
  default: "Ask",
  plan: "Plan",
}

const MODE_OPTIONS: ReadonlyArray<{
  readonly id: ClaudeApprovalMode
  readonly label: string
  readonly detail: string
}> = [
  { id: "auto", label: "Auto", detail: "Approves edits and shell commands automatically." },
  {
    id: "accept-edits",
    label: "Accept edits",
    detail: "Approves file edits; prompts before shell commands.",
  },
  { id: "default", label: "Ask", detail: "Prompts before file edits and shell commands." },
  { id: "plan", label: "Plan", detail: "Creates a plan before executing changes." },
]

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** "3 agents · 2 tasks" for the Running now header. */
function runningSummary(items: readonly { readonly kind: string }[]): string {
  const tasks = items.filter((item) => item.kind === "task").length
  const agents = items.length - tasks
  return [agents ? plural(agents, "agent", "agents") : "", tasks ? plural(tasks, "task", "tasks") : ""].filter(Boolean).join(" · ")
}

/** The pill counts agents; background commands only when no agent runs. */
function pillSummary(items: readonly { readonly kind: string }[]): string {
  const tasks = items.filter((item) => item.kind === "task").length
  const agents = items.length - tasks
  return agents ? plural(agents, "agent", "agents") : tasks ? plural(tasks, "task", "tasks") : ""
}

/** `45s`, `4m 12s`, `1h 3m`. */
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
    const msg = (e as { readonly message?: unknown }).message
    if (typeof msg === "string" && msg.trim().length > 0) return msg
  }
  try {
    const s = JSON.stringify(e)
    return s === undefined ? String(e) : s
  } catch {
    return String(e)
  }
}

function isFallbackClaudeProfile(providerID: string | undefined): providerID is string {
  return Boolean(providerID && providerID.startsWith("claude") && providerID !== "claude-agent")
}

function fallbackProfileName(profileId: string): string {
  const m = /^claude(\d+)$/.exec(profileId)
  if (m) return `Claude ${m[1]}`
  if (profileId === "claude") return "Claude"
  return profileId
}

function slugifyProfileId(rawName: string): string {
  const normalized = rawName
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
  const tokens = normalized.split(/[^a-z0-9]+/).filter(Boolean)
  if (tokens.length === 0) return ""

  let slug: string
  if (tokens[0] === "claude") {
    if (tokens.length === 1) {
      slug = "claude"
    } else if (tokens.length === 2 && /^\d+$/.test(tokens[1])) {
      slug = `claude${tokens[1]}`
    } else {
      slug = tokens.join("-")
    }
  } else if (tokens[0].startsWith("claude")) {
    slug = tokens.join("-")
  } else {
    slug = `claude-${tokens.join("-")}`
  }

  return slug.slice(0, 48).replace(/-+$/, "")
}

function validateProfileId(
  rawId: string,
  existingProfiles: readonly ClaudeProfileInfo[],
  externalProviderIds: ReadonlySet<string>,
): string | null {
  const id = rawId.trim()
  if (!id) return "Profile ID is required."
  if (id === "claude" || id === "claude-agent") {
    return `ID "${id}" is reserved so the built-in Claude Agent remains untouched.`
  }
  if (existingProfiles.some((p) => p.id === id)) {
    return `A Claude profile with ID "${id}" already exists.`
  }
  if (RESERVED_PROFILE_IDS.has(id) || externalProviderIds.has(id)) {
    return `ID "${id}" conflicts with a built-in OpenCode provider.`
  }
  if (id.length < 2 || id.length > 48) {
    return "Profile ID must be between 2 and 48 characters."
  }
  if (!PROFILE_ID_RE.test(id)) {
    return "Use lowercase letters, numbers, and single hyphens (start with a letter)."
  }
  return null
}

function inferDefaultConfigDir(
  profileId: string,
  existingProfiles: readonly ClaudeProfileInfo[],
  os?: "macos" | "windows" | "linux",
): string {
  const cleanId = profileId.trim() || "claude-custom"
  const folderName = cleanId.startsWith("claude") ? `.${cleanId}` : `.claude-${cleanId}`
  for (const p of existingProfiles) {
    const match = /^(.*?)([\\/])\.claude[^\\/]*$/i.exec(p.configDir)
    if (match && match[1]) {
      return `${match[1]}${match[2]}${folderName}`
    }
  }
  return os === "windows" ? `~\\${folderName}` : `~/${folderName}`
}

function formatAutoCompactChip(tokens: number | undefined): string {
  const n =
    typeof tokens === "number" && Number.isFinite(tokens) && tokens > 0
      ? tokens
      : DEFAULT_AUTO_COMPACT_WINDOW
  return n >= 1000 ? `${Math.round(n / 1000)}k` : String(n)
}

function cleanResetLabel(raw: string): string {
  const trimmed = raw.trim().replace(/^resets\s+/i, "")
  if (!trimmed) return ""
  let localTz = ""
  try {
    localTz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""
  } catch {}
  if (localTz) {
    const suffix = ` (${localTz})`
    if (trimmed.toLowerCase().endsWith(suffix.toLowerCase())) {
      return trimmed.slice(0, -suffix.length).trim()
    }
  }
  return trimmed
}

function formatResetText(raw: string): string {
  const cleaned = cleanResetLabel(raw)
  return cleaned ? `resets ${cleaned}` : ""
}

/** Quota pill icons: a circle that fills with usage, in 5% steps (drawn in currentColor, so the pill's tone colors it). */
const QUOTA_STEP = 5
function quotaCircleSvg(percent: number): string {
  const outline = `<circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/>`
  if (percent <= 0) return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${outline}</svg>`
  if (percent >= 100) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${outline}<circle cx="8" cy="8" r="4.75" fill="currentColor"/></svg>`
  }
  // A wedge from 12 o'clock, clockwise: a circle of radius r stroked 2r wide, dashed to the fraction.
  const r = 2.375
  const circumference = 2 * Math.PI * r
  const dash = ((percent / 100) * circumference).toFixed(3)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${outline}<circle cx="8" cy="8" r="${r}" fill="none" stroke="currentColor" stroke-width="${2 * r}" stroke-dasharray="${dash} ${circumference.toFixed(3)}" transform="rotate(-90 8 8)"/></svg>`
}
const QUOTA_ICONS: Readonly<Record<string, string>> = Object.fromEntries(
  Array.from({ length: 100 / QUOTA_STEP + 1 }, (_, i) => [`quota${i * QUOTA_STEP}`, quotaCircleSvg(i * QUOTA_STEP)]),
)

/** Names for the stream's rate-limit windows in the pill's hover text. */
const LIVE_WINDOW_LABELS: Readonly<Record<string, string>> = {
  five_hour: "Current session",
  seven_day: "Current week (all models)",
  seven_day_opus: "Current week (Opus)",
  seven_day_sonnet: "Current week (Sonnet)",
}

/** Bar color by percent used, like the pill's circle: yellow from 75%, red from 90%. */
function usedBarTone(usedPercent: number): "ok" | "warn" | "low" {
  if (usedPercent >= 90) return "low"
  if (usedPercent >= 75) return "warn"
  return "ok"
}

function formatActivityEntry(a: ClaudeActivityWindow): string {
  const reqs = a.requests.toLocaleString("en-US")
  const sessions = a.sessions.toLocaleString("en-US")
  const sessLabel = a.sessions === 1 ? "session" : "sessions"
  return `${a.window}: ${reqs} req · ${sessions} ${sessLabel}`
}

function formatExpiryWarning(expiresAt: string | null | undefined, nowMs: number): string | null {
  if (!expiresAt) return null
  const expMs = Date.parse(expiresAt)
  if (!Number.isFinite(expMs)) return null
  const diffMs = expMs - nowMs
  if (diffMs > EXPIRY_WARNING_WINDOW_MS) return null
  if (diffMs <= 0) {
    return "Claude credentials expired. Sign in again to continue."
  }
  const totalMins = Math.max(1, Math.ceil(diffMs / 60_000))
  const days = Math.floor(totalMins / (60 * 24))
  const hours = Math.ceil(totalMins / 60)
  const rel =
    days >= 1
      ? `${days} ${days === 1 ? "day" : "days"}`
      : hours >= 1
        ? `${hours} ${hours === 1 ? "hour" : "hours"}`
        : `${totalMins}m`
  // Built by hand: OpenCode's GUI sandbox answers toLocaleDateString with an ISO string.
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

function fmtUsageToastBody(summary: ClaudeUsageSummary): string {
  if (summary.error) return summary.error
  const lines = summary.buckets.map((b: ClaudeQuotaBucket) => {
    const remaining = Math.max(0, Math.min(100, Math.round(b.remainingPercent)))
    const reset = formatResetText(b.resetLabel)
    return `${b.label}: ${remaining}% left${reset ? ` · ${reset}` : ""}`
  })
  if (summary.activity.length > 0) {
    lines.push(summary.activity.map(formatActivityEntry).join(" · "))
  }
  return lines.length > 0 ? lines.join("\n") : "No quota data available."
}

function formatAuthBadge(status: ClaudeProfileAuthState | undefined): {
  readonly label: string
  readonly tone: "ok" | "warn" | "bad" | "muted"
} {
  switch (status) {
    case "authenticated":
      return { label: "Signed in", tone: "ok" }
    case "unauthenticated":
      return { label: "Not signed in", tone: "warn" }
    case "expired":
      return { label: "Expired", tone: "bad" }
    default:
      return { label: "Unknown", tone: "muted" }
  }
}

function formatSourceLabel(source: ClaudeProfileSource | undefined): string | null {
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

function isLoginPhaseActive(phase: ClaudeLoginPhase): boolean {
  return (
    phase === "starting" ||
    phase === "awaiting_browser" ||
    phase === "awaiting_code" ||
    phase === "verifying"
  )
}

function formatLoginPhaseText(phase: ClaudeLoginPhase): string {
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

const css = `
.clm-pop {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 2px 4px 4px;
  box-sizing: border-box;
  color: var(--v2-text-text-base, #fafafa);
  font-family: var(--v2-font-family-sans, ui-sans-serif, system-ui, -apple-system, sans-serif);
  font-size: 13px;
  line-height: 18px;
  letter-spacing: -0.04px;
  font-variant-numeric: tabular-nums;
}

.clm-status {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 9px;
  border-radius: 7px;
  background: var(--v2-background-bg-base, #161616);
  border: 0.5px solid var(--v2-border-border-muted, rgba(255, 255, 255, 0.08));
}

.clm-status-main {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.clm-dot {
  width: 7px;
  height: 7px;
  flex-shrink: 0;
  border-radius: 999px;
  background: var(--v2-text-text-faint, #777777);
}
.clm-dot[data-state="connected"] { background: var(--v2-state-fg-success, #4ade80); }
.clm-dot[data-state="busy"] {
  background: var(--v2-state-fg-info, #60a5fa);
  animation: clm-pulse 1.5s ease-in-out infinite;
}
.clm-dot[data-state="warning"] { background: var(--v2-state-fg-warning, #f59e0b); }
.clm-dot[data-state="error"] { background: var(--v2-state-fg-danger, #f87171); }

@keyframes clm-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.42; }
}
:root[data-motion="reduce"] .clm-dot[data-state="busy"] { animation: none; }
@media (prefers-reduced-motion: reduce) {
  .clm-dot[data-state="busy"] { animation: none; }
}

.clm-status-text {
  font-size: 12.5px;
  font-weight: 530;
  color: var(--v2-text-text-base, #fafafa);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.clm-meta-chips {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.clm-chip {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: 5px;
  background: var(--v2-background-bg-layer-02, #2e2e2e);
  color: var(--v2-text-text-muted, #aeaeae);
  font-size: 11px;
  font-weight: 500;
  line-height: 16px;
  white-space: nowrap;
}

.clm-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 530;
  line-height: 16px;
  white-space: nowrap;
  border: 0.5px solid var(--v2-border-border-muted, rgba(255, 255, 255, 0.1));
  background: var(--v2-background-bg-layer-02, #2e2e2e);
  color: var(--v2-text-text-muted, #aeaeae);
}
.clm-badge[data-tone="ok"] {
  border-color: var(--v2-state-border-success, rgba(74, 222, 128, 0.3));
  background: var(--v2-state-bg-success, rgba(20, 83, 45, 0.35));
  color: var(--v2-state-fg-success, #86efac);
}
.clm-badge[data-tone="warn"] {
  border-color: var(--v2-state-border-warning, rgba(245, 158, 11, 0.35));
  background: var(--v2-state-bg-warning, rgba(120, 53, 15, 0.35));
  color: var(--v2-state-fg-warning, #fcd34d);
}
.clm-badge[data-tone="bad"] {
  border-color: var(--v2-state-border-danger, rgba(248, 113, 113, 0.3));
  background: var(--v2-state-bg-danger, rgba(127, 29, 29, 0.35));
  color: var(--v2-state-fg-danger, #fca5a5);
}

.clm-alert {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  padding: 7px 9px;
  border-radius: 7px;
  font-size: 12px;
  line-height: 16px;
  word-break: break-word;
  border: 0.5px solid var(--v2-state-border-danger, rgba(248, 113, 113, 0.3));
  background: var(--v2-state-bg-danger, rgba(127, 29, 29, 0.35));
  color: var(--v2-state-fg-danger, #fca5a5);
}
.clm-alert[data-tone="warning"] {
  border-color: var(--v2-state-border-warning, rgba(245, 158, 11, 0.35));
  background: var(--v2-state-bg-warning, rgba(120, 53, 15, 0.35));
  color: var(--v2-state-fg-warning, #fcd34d);
}
.clm-alert-icon {
  flex-shrink: 0;
  margin-top: 1px;
}
.clm-alert-body {
  min-width: 0;
  flex: 1;
}
.clm-alert-clamp {
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.clm-auth-box {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 8px 9px;
  border-radius: 7px;
  border: 0.5px solid var(--v2-border-border-muted, rgba(255, 255, 255, 0.12));
  background: var(--v2-background-bg-base, #161616);
  color: var(--v2-text-text-base, #fafafa);
  font-size: 12px;
  line-height: 16px;
}
.clm-auth-box[data-tone="warning"] {
  border-color: var(--v2-state-border-warning, rgba(245, 158, 11, 0.35));
  background: var(--v2-state-bg-warning, rgba(120, 53, 15, 0.28));
  color: var(--v2-state-fg-warning, #fcd34d);
}
.clm-auth-box[data-tone="danger"] {
  border-color: var(--v2-state-border-danger, rgba(248, 113, 113, 0.3));
  background: var(--v2-state-bg-danger, rgba(127, 29, 29, 0.28));
  color: var(--v2-state-fg-danger, #fca5a5);
}
.clm-auth-box[data-tone="info"] {
  border-color: var(--v2-state-border-info, rgba(96, 165, 250, 0.3));
  background: var(--v2-state-bg-info, rgba(30, 58, 138, 0.25));
}

.clm-auth-head {
  display: flex;
  align-items: flex-start;
  gap: 7px;
}
.clm-auth-msg {
  min-width: 0;
  flex: 1;
  word-break: break-word;
}
.clm-auth-sub {
  margin: 2px 0 0;
  font-size: 11.5px;
  line-height: 15px;
  color: var(--v2-text-text-muted, #b5b5b5);
}
.clm-auth-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.clm-code-row {
  display: flex;
  align-items: center;
  gap: 6px;
}
.clm-code-input {
  flex: 1;
  min-width: 0;
}
.clm-cmd-box {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 5px 7px;
  border-radius: 6px;
  background: var(--v2-background-bg-base, #161616);
  border: 0.5px solid var(--v2-border-border-muted, rgba(255, 255, 255, 0.1));
}
.clm-cmd-text {
  font-family: var(--v2-font-family-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 11.5px;
  line-height: 15px;
  color: var(--v2-text-text-base, #fafafa);
  word-break: break-all;
  min-width: 0;
  flex: 1;
  user-select: all;
}

.clm-sec {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.clm-sec-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.clm-sec-toggle {
  width: 100%;
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  color: inherit;
  cursor: pointer;
  text-align: left;
}

.clm-sec-toggle:hover .clm-sec-title {
  color: var(--v2-text-text-weak, #a3a3a3);
}

.clm-caret {
  display: inline-block;
  transition: transform 0.12s ease;
}

.clm-caret[data-open="true"] {
  transform: rotate(90deg);
}

.clm-sec-title {
  font-size: 11px;
  font-weight: 530;
  line-height: 15px;
  color: var(--v2-text-text-faint, #888888);
  user-select: none;
}

.clm-mode-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 5px;
}

.clm-seg-btn {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  min-block-size: 30px;
  padding: 5px 9px;
  border-radius: 6px;
  border: 0.5px solid var(--v2-border-border-muted, rgba(255, 255, 255, 0.08));
  background: var(--v2-background-bg-base, #161616);
  color: var(--v2-text-text-muted, #aeaeae);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 480;
  line-height: 16px;
  text-align: left;
  cursor: pointer;
  transition: background-color 100ms ease, border-color 100ms ease, color 100ms ease;
}
.clm-seg-btn:hover:not(:disabled, [aria-pressed="true"]) {
  background: var(--v2-overlay-simple-overlay-hover, rgba(255, 255, 255, 0.06));
  color: var(--v2-text-text-base, #fafafa);
}
.clm-seg-btn[aria-pressed="true"] {
  background: var(--v2-background-bg-layer-02, #2e2e2e);
  border-color: var(--v2-border-border-strong, rgba(255, 255, 255, 0.2));
  color: var(--v2-text-text-base, #fafafa);
  font-weight: 540;
}
.clm-seg-btn[aria-pressed="true"] .clm-check-icon {
  color: var(--v2-state-fg-success, #4ade80);
}
.clm-seg-btn:focus-visible {
  outline: 2px solid var(--v2-border-border-focus, #3b82f6);
  outline-offset: 1px;
}
.clm-seg-btn:disabled {
  opacity: 0.6;
  cursor: default;
}

.clm-activity-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.clm-activity-row {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.clm-activity-top {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  font-size: 12px;
}

.clm-activity-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.clm-activity-stats {
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
  color: var(--v2-text-text-muted, #9a9a9a);
  font-size: 11.5px;
}

.clm-activity-action {
  padding-left: 22px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--v2-text-text-muted, #9a9a9a);
}

.clm-hint {
  margin: 0;
  font-size: 11.5px;
  line-height: 15px;
  color: var(--v2-text-text-muted, #9a9a9a);
}

.clm-actions {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 6px;
  padding-top: 8px;
  border-top: 0.5px solid var(--v2-border-border-muted, rgba(255, 255, 255, 0.08));
}

.clm-actions-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}

.clm-action-btn {
  width: 100%;
  min-width: 0;
  justify-content: center;
}

.clm-usage-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 8px 9px;
  border-radius: 7px;
  background: var(--v2-background-bg-base, #161616);
  border: 0.5px solid var(--v2-border-border-muted, rgba(255, 255, 255, 0.08));
}

.clm-usage-refresh {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 1px 6px;
  border-radius: 5px;
  border: 0.5px solid var(--v2-border-border-muted, rgba(255, 255, 255, 0.08));
  background: transparent;
  color: var(--v2-text-text-muted, #aeaeae);
  font-family: inherit;
  font-size: 11px;
  line-height: 15px;
  cursor: pointer;
}
.clm-usage-refresh:hover:not(:disabled) {
  background: var(--v2-overlay-simple-overlay-hover, rgba(255, 255, 255, 0.06));
  color: var(--v2-text-text-base, #fafafa);
}
.clm-usage-refresh:focus-visible {
  outline: 2px solid var(--v2-border-border-focus, #3b82f6);
  outline-offset: 1px;
}
.clm-usage-refresh:disabled {
  opacity: 0.6;
  cursor: default;
}

.clm-usage-bucket {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.clm-usage-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 2px 8px;
  font-size: 11.5px;
  line-height: 15px;
}

.clm-usage-label {
  color: var(--v2-text-text-muted, #aeaeae);
  min-width: 0;
}
.clm-usage-pct {
  font-weight: 560;
  color: var(--v2-text-text-base, #fafafa);
  margin-left: 5px;
  white-space: nowrap;
}
.clm-usage-reset {
  font-size: 11px;
  color: var(--v2-text-text-faint, #888888);
  text-align: right;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.clm-usage-track {
  width: 100%;
  height: 4px;
  border-radius: 999px;
  background: var(--v2-background-bg-layer-02, #2e2e2e);
  overflow: hidden;
}

.clm-usage-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 160ms ease;
}
.clm-usage-fill[data-tone="ok"] { background: var(--v2-state-fg-success, #4ade80); }
.clm-usage-fill[data-tone="warn"] { background: var(--v2-state-fg-warning, #f59e0b); }
.clm-usage-fill[data-tone="low"] { background: var(--v2-state-fg-danger, #f87171); }

.clm-usage-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 10px;
  padding-top: 6px;
  border-top: 0.5px solid var(--v2-border-border-muted, rgba(255, 255, 255, 0.08));
  font-size: 11px;
  line-height: 15px;
  color: var(--v2-text-text-faint, #888888);
}

.clm-dlg {
  display: flex;
  flex-direction: column;
  gap: 12px;
  color: var(--v2-text-text-base, #fafafa);
  font-family: var(--v2-font-family-sans, ui-sans-serif, system-ui, -apple-system, sans-serif);
  font-size: 13px;
  line-height: 18px;
}

.clm-dlg-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  width: 100%;
}

.clm-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.clm-field-label {
  font-size: 12px;
  font-weight: 540;
  color: var(--v2-text-text-base, #fafafa);
}

.clm-field-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.clm-field-grow {
  flex: 1;
  min-width: 0;
}

.clm-field-hint {
  margin: 0;
  font-size: 11.5px;
  line-height: 15px;
  color: var(--v2-text-text-muted, #9a9a9a);
  word-break: break-word;
}

.clm-field-error {
  margin: 0;
  font-size: 11.5px;
  line-height: 15px;
  color: var(--v2-state-fg-danger, #fca5a5);
}

.clm-mono {
  font-family: var(--v2-font-family-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 11.5px;
}

.clm-switch-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 9px 10px;
  border-radius: 7px;
  background: var(--v2-background-bg-base, #161616);
  border: 0.5px solid var(--v2-border-border-muted, rgba(255, 255, 255, 0.08));
}

.clm-profile-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.clm-profile-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 11px;
  border-radius: 8px;
  background: var(--v2-background-bg-base, #161616);
  border: 0.5px solid var(--v2-border-border-muted, rgba(255, 255, 255, 0.1));
}
.clm-profile-card[data-active="true"] {
  border-color: var(--v2-border-border-strong, rgba(255, 255, 255, 0.24));
}

.clm-profile-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.clm-profile-ident {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  flex: 1;
}

.clm-profile-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.clm-profile-name {
  font-size: 13px;
  font-weight: 560;
  color: var(--v2-text-text-base, #fafafa);
}

.clm-profile-dir-row {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
}

.clm-profile-dir {
  font-family: var(--v2-font-family-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 11.5px;
  line-height: 15px;
  color: var(--v2-text-text-muted, #9a9a9a);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}

.clm-profile-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  flex-shrink: 0;
}

.clm-loading-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 4px;
  color: var(--v2-text-text-muted, #aeaeae);
}
`

interface RpcCallOptions {
  readonly location?: { readonly directory: string }
  readonly signal?: AbortSignal
}

interface ClaudeMultiuserRpcEvents {
  on(
    name: "profilesChanged",
    handler: (event: { readonly data: ClaudeProfilesChangedEvent }) => void | Promise<void>,
    options?: { readonly signal?: AbortSignal },
  ): () => void
  on(
    name: "loginProgress",
    handler: (event: { readonly data: ClaudeLoginProgressEvent }) => void | Promise<void>,
    options?: { readonly signal?: AbortSignal },
  ): () => void
  on(
    name: "authChanged",
    handler: (event: { readonly data: ClaudeAuthChangedEvent }) => void | Promise<void>,
    options?: { readonly signal?: AbortSignal },
  ): () => void
  on(
    name: "activityChanged",
    handler: (event: {
      readonly data: { readonly profileId: string; readonly sessionID: string; readonly items: readonly ClaudeSubagentActivity[] }
    }) => void | Promise<void>,
    options?: { readonly signal?: AbortSignal },
  ): () => void
  on(
    name: "usageChanged",
    handler: (event: { readonly data: { readonly profileId: string; readonly live?: ClaudeLiveQuota } }) => void | Promise<void>,
    options?: { readonly signal?: AbortSignal },
  ): () => void
}

interface ClaudeMultiuserRpcClient {
  getActivity(
    input: { readonly sessionID: string; readonly profileId: string },
    options?: RpcCallOptions,
  ): Promise<{ readonly items: readonly ClaudeSubagentActivity[] }>
  getChatDefaults(input: Record<string, never>, options?: RpcCallOptions): Promise<ClaudeChatDefaultsState>
  setChatDefaults(input: Partial<ClaudeChatDefaultsState>, options?: RpcCallOptions): Promise<ClaudeChatDefaultsState>
  listProfiles(
    input: Record<string, never>,
    options?: RpcCallOptions,
  ): Promise<{ readonly profiles: readonly ClaudeProfileInfo[] }>
  getState(
    input: { readonly sessionID: string; readonly profileId: string },
    options?: RpcCallOptions,
  ): Promise<ClaudeSessionState>
  setMode(
    input: {
      readonly sessionID: string
      readonly profileId: string
      readonly mode: ClaudeApprovalMode
    },
    options?: RpcCallOptions,
  ): Promise<ClaudeSessionState>
  setCodeMode(
    input: {
      readonly sessionID: string
      readonly profileId: string
      readonly enabled: boolean
    },
    options?: RpcCallOptions,
  ): Promise<ClaudeSessionState>
  setChrome(
    input: {
      readonly sessionID: string
      readonly profileId: string
      readonly enabled: boolean
    },
    options?: RpcCallOptions,
  ): Promise<ClaudeSessionState>
  stopBackgroundTask(
    input: { readonly sessionID: string; readonly profileId: string; readonly taskId: string },
    options?: RpcCallOptions,
  ): Promise<{ readonly stopped: boolean }>
  backgroundTask(
    input: { readonly sessionID: string; readonly profileId: string; readonly taskId: string },
    options?: RpcCallOptions,
  ): Promise<{ readonly moved: boolean }>
  resetSession(
    input: { readonly sessionID: string; readonly profileId: string },
    options?: RpcCallOptions,
  ): Promise<ClaudeSessionState>
  refreshModels(input: Record<string, never>, options?: RpcCallOptions): Promise<{ readonly profiles: readonly RefreshedModels[] }>
  getUsage(
    input: { readonly profileId: string; readonly force?: boolean; readonly cachedOnly?: boolean },
    options?: RpcCallOptions,
  ): Promise<ClaudeUsageSummary>
  getLiveQuota(
    input: { readonly profileId: string },
    options?: RpcCallOptions,
  ): Promise<{ readonly live: ClaudeLiveQuota | null }>
  addProfile(
    input: ClaudeAddProfileInput,
    options?: RpcCallOptions,
  ): Promise<ClaudeAddProfileOutput>
  removeProfile(
    input: ClaudeRemoveProfileInput,
    options?: RpcCallOptions,
  ): Promise<ClaudeRemoveProfileOutput>
  getAuthStatus(
    input: ClaudeGetAuthStatusInput,
    options?: RpcCallOptions,
  ): Promise<ClaudeGetAuthStatusOutput>
  loginProfile(
    input: ClaudeLoginProfileInput,
    options?: RpcCallOptions,
  ): Promise<ClaudeLoginResult>
  submitLoginCode(
    input: ClaudeSubmitLoginCodeInput,
    options?: RpcCallOptions,
  ): Promise<ClaudeSubmitLoginCodeOutput>
  cancelLogin(
    input: ClaudeCancelLoginInput,
    options?: RpcCallOptions,
  ): Promise<ClaudeCancelLoginOutput>
  readonly events?: ClaudeMultiuserRpcEvents
}

interface ClaudeLoginViewState {
  readonly profileId: string
  readonly active: boolean
  readonly phase: ClaudeLoginPhase
  readonly authUrl: string | null
  readonly commandHint: string | null
  readonly message: string | null
  readonly submittingCode: boolean
  readonly cancelling: boolean
}

export default Plugin.define({
  icons: QUOTA_ICONS,
  setup(ctx) {
    ctx.add(Style, css)

    const pluginOwner = getOwner()
    const openModal = (
      render: (dialog: DialogHandle) => JSX.Element,
      options?: { readonly replace?: boolean },
    ): DialogHandle | undefined =>
      runWithOwner(pluginOwner, () => ctx.dialogs.open(render, options))

    const getRpc = () => ctx.client.rpc(ClaudeMultiuserRpc) as unknown as ClaudeMultiuserRpcClient

    const [profiles, setProfiles] = createSignal<readonly ClaudeProfileInfo[] | undefined>(undefined)
    let profilesPromise: Promise<readonly ClaudeProfileInfo[] | undefined> | null = null
    let profilesFailedAt = 0
    let profilesReqGen = 0

    const sessionSignals = new Map<
      string,
      [Accessor<ClaudeSessionState | undefined>, Setter<ClaudeSessionState | undefined>]
    >()
    const loaded = new Set<string>()
    const inFlight = new Set<string>()
    const failedAt = new Map<string, number>()
    const requestGen = new Map<string, number>()
    const appliedGen = new Map<string, number>()
    const fetchStatePromises = new Map<string, Promise<void>>()

    const usageSignals = new Map<
      string,
      [Accessor<ClaudeUsageSummary | undefined>, Setter<ClaudeUsageSummary | undefined>]
    >()
    const usageLoadingSignals = new Map<string, [Accessor<boolean>, Setter<boolean>]>()
    /** Rate-limit data from turns (free, no `/usage` run): drives the pill's quota circle. */
    const liveQuotaSignals = new Map<string, [Accessor<ClaudeLiveQuota | undefined>, Setter<ClaudeLiveQuota | undefined>]>()
    const liveQuotaRequested = new Set<string>()
    const usagePromises = new Map<string, Promise<ClaudeUsageSummary | undefined>>()

    const authSignals = new Map<
      string,
      [Accessor<ClaudeProfileAuthInfo | undefined>, Setter<ClaudeProfileAuthInfo | undefined>]
    >()
    const authCheckingSignals = new Map<string, [Accessor<boolean>, Setter<boolean>]>()
    const authLoaded = new Set<string>()
    const authInFlight = new Set<string>()
    const authFailedAt = new Map<string, number>()

    const loginSignals = new Map<
      string,
      [Accessor<ClaudeLoginViewState | undefined>, Setter<ClaudeLoginViewState | undefined>]
    >()
    const localLoginPromises = new Map<string, Promise<ClaudeLoginResult | undefined>>()
    const activeLoginToasts = new Map<string, { dismiss(): void }>()

    const stateKey = (sessionID: string, profileId: string): string => `${sessionID}\0${profileId}`

    const nextGen = (key: string): number => {
      const g = (requestGen.get(key) ?? 0) + 1
      requestGen.set(key, g)
      return g
    }

    const getSessionSignal = (sessionID: string, profileId: string) => {
      const key = stateKey(sessionID, profileId)
      let entry = sessionSignals.get(key)
      if (!entry) {
        entry = createSignal<ClaudeSessionState | undefined>(undefined)
        sessionSignals.set(key, entry)
      }
      return entry
    }

    const getLiveQuotaSignal = (profileId: string) => {
      let entry = liveQuotaSignals.get(profileId)
      if (!entry) {
        entry = createSignal<ClaudeLiveQuota | undefined>(undefined)
        liveQuotaSignals.set(profileId, entry)
      }
      return entry
    }

    /** Running subagents per chat (live status from the server; never stored). */
    const activitySignals = new Map<string, [Accessor<readonly ClaudeSubagentActivity[]>, Setter<readonly ClaudeSubagentActivity[]>]>()
    const activityFetched = new Set<string>()
    /** Bumped by every push and fetch: an older fetch's answer never replaces a newer state. */
    const activityGen = new Map<string, number>()
    const bumpActivityGen = (key: string) => {
      const next = (activityGen.get(key) ?? 0) + 1
      activityGen.set(key, next)
      return next
    }
    const getActivitySignal = (sessionID: string, profileId: string) => {
      const key = stateKey(sessionID, profileId)
      let entry = activitySignals.get(key)
      if (!entry) {
        entry = createSignal<readonly ClaudeSubagentActivity[]>([])
        activitySignals.set(key, entry)
      }
      return entry
    }
    /** Once per chat (and on demand): the current list, for a GUI opened mid-run. */
    const fetchActivity = (sessionID: string, profileId: string, directory?: string, force = false) => {
      const key = stateKey(sessionID, profileId)
      if (!sessionID || (!force && activityFetched.has(key))) return
      activityFetched.add(key)
      const gen = bumpActivityGen(key)
      void getRpc()
        .getActivity({ sessionID, profileId }, buildOpts(directory))
        .then((res: { readonly items: readonly ClaudeSubagentActivity[] }) => {
          if (!ctx.signal.aborted && activityGen.get(key) === gen) getActivitySignal(sessionID, profileId)[1](res.items)
        })
        .catch(() => {
          activityFetched.delete(key)
        })
    }

    const getUsageSignal = (profileId: string) => {
      let entry = usageSignals.get(profileId)
      if (!entry) {
        entry = createSignal<ClaudeUsageSummary | undefined>(undefined)
        usageSignals.set(profileId, entry)
      }
      return entry
    }

    const getUsageLoadingSignal = (profileId: string) => {
      let entry = usageLoadingSignals.get(profileId)
      if (!entry) {
        entry = createSignal(false)
        usageLoadingSignals.set(profileId, entry)
      }
      return entry
    }

    const getAuthSignal = (profileId: string) => {
      let entry = authSignals.get(profileId)
      if (!entry) {
        entry = createSignal<ClaudeProfileAuthInfo | undefined>(undefined)
        authSignals.set(profileId, entry)
      }
      return entry
    }

    const getAuthCheckingSignal = (profileId: string) => {
      let entry = authCheckingSignals.get(profileId)
      if (!entry) {
        entry = createSignal(false)
        authCheckingSignals.set(profileId, entry)
      }
      return entry
    }

    const getLoginSignal = (profileId: string) => {
      let entry = loginSignals.get(profileId)
      if (!entry) {
        entry = createSignal<ClaudeLoginViewState | undefined>(undefined)
        loginSignals.set(profileId, entry)
      }
      return entry
    }

    const setProfileAuth = (profileId: string, auth: ClaudeProfileAuthInfo) => {
      const [, setAuth] = getAuthSignal(profileId)
      authLoaded.add(profileId)
      authFailedAt.delete(profileId)
      setAuth(auth)
    }

    const syncProfileAuthMap = (list: readonly ClaudeProfileInfo[]) => {
      for (const p of list) {
        if (p.auth) {
          setProfileAuth(p.id, p.auth)
        }
      }
    }

    const clearRemovedProfileState = (profileId: string) => {
      authLoaded.delete(profileId)
      authFailedAt.delete(profileId)
      authSignals.get(profileId)?.[1](undefined)
      loginSignals.get(profileId)?.[1](undefined)
      usageSignals.get(profileId)?.[1](undefined)
      liveQuotaSignals.get(profileId)?.[1](undefined)
      liveQuotaRequested.delete(profileId)
      activeLoginToasts.get(profileId)?.dismiss()
      activeLoginToasts.delete(profileId)
      const suffix = `\0${profileId}`
      for (const key of loaded) {
        if (key.endsWith(suffix)) loaded.delete(key)
      }
      for (const key of sessionSignals.keys()) {
        if (key.endsWith(suffix)) sessionSignals.get(key)?.[1](undefined)
      }
    }

    const buildOpts = (directory?: string): RpcCallOptions => ({
      ...(directory ? { location: { directory } } : {}),
      signal: ctx.signal,
    })

    const currentSessionTarget = () => {
      const cur = ctx.sessions.current()
      if (!cur) return undefined
      const directory = (cur as { readonly directory?: string }).directory ?? cur.location?.directory
      return { sessionID: cur.id, directory }
    }

    const getCatalogServers = () => {
      const seen = new Set<string>()
      const out = []
      const currentServer = ctx.sessions.current()?.server
      if (currentServer) {
        seen.add(currentServer.id)
        out.push(currentServer)
      }
      for (const id of ctx.servers.list()) {
        if (seen.has(id)) continue
        const srv = ctx.servers.get(id)
        if (srv?.builtin) {
          seen.add(id)
          out.push(srv)
        }
      }
      if (out.length === 0) {
        for (const id of ctx.servers.list()) {
          const srv = ctx.servers.get(id)
          if (srv) {
            out.push(srv)
            break
          }
        }
      }
      return out
    }

    const syncServerCatalog = async (directory?: string): Promise<void> => {
      const servers = getCatalogServers()
      const sessionLoc = ctx.sessions.current()?.location
      const refs: Array<{ readonly directory: string } | undefined> = []
      if (directory) refs.push({ directory })
      if (sessionLoc && sessionLoc.directory !== directory) refs.push(sessionLoc)
      if (refs.length === 0) refs.push(undefined)

      await Promise.all(
        servers.flatMap((server) =>
          refs.map(async (ref) => {
            try {
              server.data.location.provider.invalidate(ref)
              server.data.location.model.invalidate(ref)
              await Promise.all([
                server.data.location.provider.sync(ref),
                server.data.location.model.sync(ref),
              ])
            } catch {
              // Ignore catalog refresh failures if server is reconnecting
            }
          }),
        ),
      )
    }

    const ensureProfilesLoaded = (
      directory?: string,
      force = false,
    ): Promise<readonly ClaudeProfileInfo[] | undefined> => {
      const existing = untrack(profiles)
      if (!force && existing !== undefined) return Promise.resolve(existing)
      if (ctx.signal.aborted) return Promise.resolve(undefined)
      if (!force && profilesPromise) return profilesPromise
      if (!force && profilesFailedAt > 0 && Date.now() - profilesFailedAt < ERROR_BACKOFF_MS) {
        return Promise.resolve(undefined)
      }

      const gen = ++profilesReqGen
      const p = getRpc()
        .listProfiles({}, buildOpts(directory))
        .then((res) => {
          if (ctx.signal.aborted || gen !== profilesReqGen) return untrack(profiles)
          profilesFailedAt = 0
          setProfiles(res.profiles)
          syncProfileAuthMap(res.profiles)
          return res.profiles
        })
        .catch(() => {
          if (gen === profilesReqGen) profilesFailedAt = Date.now()
          return undefined
        })
        .finally(() => {
          if (profilesPromise === p) profilesPromise = null
        })

      profilesPromise = p
      return p
    }

    const isMatchedProfile = (providerID: string | undefined): providerID is string => {
      if (!providerID) return false
      const list = profiles()
      if (list === undefined) return isFallbackClaudeProfile(providerID)
      return list.some((p) => p.id === providerID)
    }

    const resolveProfileInfo = (profileId: string): ClaudeProfileInfo | undefined =>
      profiles()?.find((p) => p.id === profileId)

    const resolveProfileName = (
      profileId: string,
      state: ClaudeSessionState | undefined,
    ): string => {
      if (state?.profileName) return state.profileName
      const info = resolveProfileInfo(profileId)
      if (info?.name) return info.name
      return fallbackProfileName(profileId)
    }

    const updateSessionState = (
      sessionID: string,
      profileId: string,
      next: ClaudeSessionState,
      gen?: number,
    ) => {
      const key = stateKey(sessionID, profileId)
      if (gen !== undefined) {
        const applied = appliedGen.get(key) ?? 0
        if (gen < applied) return
        appliedGen.set(key, gen)
      } else {
        appliedGen.set(key, requestGen.get(key) ?? 0)
      }
      const [, setState] = getSessionSignal(sessionID, profileId)
      loaded.add(key)
      failedAt.delete(key)
      setState(next)
    }

    const fetchState = (
      sessionID: string,
      profileId: string,
      directory?: string,
      force = false,
    ): Promise<void> => {
      if (!sessionID || !profileId || ctx.signal.aborted) return Promise.resolve()
      const key = stateKey(sessionID, profileId)
      if (!force) {
        if (loaded.has(key) || inFlight.has(key)) return Promise.resolve()
        const lastFail = failedAt.get(key)
        if (lastFail !== undefined && Date.now() - lastFail < ERROR_BACKOFF_MS) {
          return Promise.resolve()
        }
      }
      const gen = nextGen(key)
      inFlight.add(key)
      const p: Promise<void> = getRpc()
        .getState({ sessionID, profileId }, buildOpts(directory))
        .then((next: ClaudeSessionState) => {
          if (ctx.signal.aborted) return
          updateSessionState(sessionID, profileId, next, gen)
        })
        .catch(() => {
          failedAt.set(key, Date.now())
        })
        .finally(() => {
          inFlight.delete(key)
        })
      fetchStatePromises.set(key, p)
      void p.finally(() => {
        if (fetchStatePromises.get(key) === p) fetchStatePromises.delete(key)
      })
      return p
    }

    const refreshAuthStatus = (
      profileId?: string,
      directory?: string,
      force = false,
    ): Promise<ClaudeGetAuthStatusOutput | undefined> => {
      if (ctx.signal.aborted) return Promise.resolve(undefined)
      const key = profileId ?? "*"
      if (!force) {
        if (profileId && authLoaded.has(profileId)) return Promise.resolve(undefined)
        if (authInFlight.has(key)) return Promise.resolve(undefined)
        const lastFail = authFailedAt.get(key)
        if (lastFail !== undefined && Date.now() - lastFail < ERROR_BACKOFF_MS) {
          return Promise.resolve(undefined)
        }
      }

      authInFlight.add(key)
      if (profileId) getAuthCheckingSignal(profileId)[1](true)

      return getRpc()
        .getAuthStatus(
          { ...(profileId ? { profileId } : {}), ...(force ? { force: true } : {}) },
          buildOpts(directory),
        )
        .then((res) => {
          if (ctx.signal.aborted) return undefined
          authFailedAt.delete(key)
          for (const entry of res.statuses) {
            setProfileAuth(entry.profileId, entry.auth)
          }
          return res
        })
        .catch(() => {
          authFailedAt.set(key, Date.now())
          return undefined
        })
        .finally(() => {
          authInFlight.delete(key)
          if (profileId) getAuthCheckingSignal(profileId)[1](false)
        })
    }

    const scheduleInitialFetch = (sessionID: string, profileId: string, directory?: string) => {
      if (!sessionID || !profileId) return
      const key = stateKey(sessionID, profileId)
      const needState =
        !loaded.has(key) &&
        !inFlight.has(key) &&
        (() => {
          const lastFail = failedAt.get(key)
          return lastFail === undefined || Date.now() - lastFail >= ERROR_BACKOFF_MS
        })()
      const needAuth =
        !authLoaded.has(profileId) &&
        !authInFlight.has(profileId) &&
        !authInFlight.has("*") &&
        (() => {
          const lastFail = authFailedAt.get(profileId)
          return lastFail === undefined || Date.now() - lastFail >= ERROR_BACKOFF_MS
        })()

      if (!liveQuotaRequested.has(profileId)) {
        liveQuotaRequested.add(profileId)
        // The server keeps the last turn's rate-limit data; pick it up after a GUI reload.
        queueMicrotask(() => {
          void getRpc()
            .getLiveQuota({ profileId }, buildOpts(directory))
            .then((res: { readonly live: ClaudeLiveQuota | null }) => {
              const [read, set] = getLiveQuotaSignal(profileId)
              if (res.live && res.live.windows.length > 0 && (!read() || res.live.at > read()!.at)) set(res.live)
            })
            .catch(() => liveQuotaRequested.delete(profileId))
        })
      }
      if (!needState && !needAuth) return
      queueMicrotask(() => {
        untrack(() => {
          void ensureProfilesLoaded(directory)
          if (needState) void fetchState(sessionID, profileId, directory, false)
          if (needAuth) void refreshAuthStatus(profileId, directory, false)
        })
      })
    }

    const loadUsage = (
      profileId: string,
      directory?: string,
      force = false,
    ): Promise<ClaudeUsageSummary | undefined> => {
      if (!profileId || ctx.signal.aborted) return Promise.resolve(undefined)
      const existingPromise = usagePromises.get(profileId)
      if (existingPromise && !force) return existingPromise

      const [, setUsage] = getUsageSignal(profileId)
      const [, setUsageLoading] = getUsageLoadingSignal(profileId)
      setUsageLoading(true)

      const p = getRpc()
        .getUsage({ profileId, force }, buildOpts(directory))
        .then((res: ClaudeUsageSummary) => {
          if (ctx.signal.aborted) return undefined
          if (usagePromises.get(profileId) === p) {
            setUsage(res)
          }
          return res
        })
        .catch((err) => {
          if (ctx.signal.aborted) return undefined
          const fallback: ClaudeUsageSummary = {
            profileId,
            fetchedAt: Date.now(),
            buckets: [],
            activity: [],
            credentialExpiresAt: null,
            error: fmtErr(err),
          }
          if (usagePromises.get(profileId) === p) {
            setUsage(fallback)
          }
          return fallback
        })
        .finally(() => {
          if (usagePromises.get(profileId) === p) {
            usagePromises.delete(profileId)
            setUsageLoading(false)
          }
        })

      usagePromises.set(profileId, p)
      return p
    }

    const refreshAfterAuth = async (profileId: string, directory?: string) => {
      const target = currentSessionTarget()
      const effectiveDir = directory ?? target?.directory
      const tasks: Promise<unknown>[] = [
        refreshAuthStatus(profileId, effectiveDir, true),
        ensureProfilesLoaded(effectiveDir, true),
        loadUsage(profileId, effectiveDir, true),
      ]
      const seenSessions = new Set<string>()
      if (target) {
        seenSessions.add(target.sessionID)
        tasks.push(fetchState(target.sessionID, profileId, effectiveDir, true))
      }
      const suffix = `\0${profileId}`
      for (const key of sessionSignals.keys()) {
        if (!key.endsWith(suffix)) continue
        const sid = key.slice(0, -suffix.length)
        if (!sid || seenSessions.has(sid)) continue
        seenSessions.add(sid)
        tasks.push(fetchState(sid, profileId, effectiveDir, true))
      }
      await Promise.all(tasks)
    }

    const useProfileInComposer = async (profileId: string, directory?: string): Promise<boolean> => {
      const screen = ctx.screen.current()
      if (!screen) return false

      const trySet = (): boolean => {
        const current = screen.composer.model()
        const server = ctx.sessions.current()?.server ?? getCatalogServers()[0]
        const ref = directory ? { directory } : ctx.sessions.current()?.location
        const catalogModels = server?.data.location.model.list(ref) ?? []
        const matching = catalogModels.filter((m) => m.providerID === profileId)
        const candidates: string[] = []
        if (current?.modelID && matching.some((m) => (m.modelID ?? m.id) === current.modelID)) {
          candidates.push(current.modelID)
        }
        for (const m of matching) {
          const id = m.modelID ?? m.id
          if (id && !candidates.includes(id)) candidates.push(id)
        }
        for (const fallback of ["claude-opus-5-5", "claude-sonnet-5-5"]) {
          if (!candidates.includes(fallback)) candidates.push(fallback)
        }
        for (const modelID of candidates) {
          if (screen.composer.setModel({ providerID: profileId, modelID })) {
            return true
          }
        }
        return false
      }

      if (trySet()) return true
      await syncServerCatalog(directory)
      return trySet()
    }

    const cancelLoginForProfile = async (profileId: string, directory?: string) => {
      const [readLogin, setLogin] = getLoginSignal(profileId)
      const prev = untrack(readLogin)
      if (prev) {
        setLogin({ ...prev, cancelling: true })
      }
      try {
        await getRpc().cancelLogin({ profileId }, buildOpts(directory))
      } catch (err) {
        ctx.toast.show({
          title: `Failed to cancel sign-in`,
          description: fmtErr(err),
          variant: "error",
        })
      } finally {
        const cur = untrack(readLogin)
        if (cur && cur.cancelling) {
          setLogin({ ...cur, cancelling: false })
        }
      }
    }

    const submitCodeForProfile = async (
      profileId: string,
      code: string,
      directory?: string,
    ): Promise<boolean> => {
      const trimmed = code.trim()
      if (!trimmed) return false
      const [readLogin, setLogin] = getLoginSignal(profileId)
      const prev = untrack(readLogin)
      if (prev) {
        setLogin({ ...prev, submittingCode: true })
      }
      try {
        const res = await getRpc().submitLoginCode(
          { profileId, code: trimmed },
          buildOpts(directory),
        )
        if (!res.submitted) {
          const cur = untrack(readLogin)
          if (cur) {
            setLogin({
              ...cur,
              submittingCode: false,
              message: "Code was not accepted. Check the code or try again.",
            })
          }
        }
        return res.submitted
      } catch (err) {
        const cur = untrack(readLogin)
        if (cur) {
          setLogin({
            ...cur,
            submittingCode: false,
            message: fmtErr(err),
          })
        }
        return false
      } finally {
        const cur = untrack(readLogin)
        if (cur && cur.submittingCode) {
          setLogin({ ...cur, submittingCode: false })
        }
      }
    }

    const clearLoginNotice = (profileId: string) => {
      const [readLogin, setLogin] = getLoginSignal(profileId)
      const cur = untrack(readLogin)
      if (cur && !cur.active) {
        setLogin(undefined)
      }
    }

    const startLogin = (
      profileId: string,
      directory?: string,
      options?: { readonly email?: string; readonly sso?: boolean; readonly noBrowser?: boolean },
    ): Promise<ClaudeLoginResult | undefined> => {
      if (ctx.signal.aborted) return Promise.resolve(undefined)
      const existing = localLoginPromises.get(profileId)
      if (existing) return existing

      const name = resolveProfileName(profileId, undefined)
      const [, setLogin] = getLoginSignal(profileId)
      setLogin({
        profileId,
        active: true,
        phase: "starting",
        authUrl: null,
        commandHint: null,
        message: "Starting Claude sign-in...",
        submittingCode: false,
        cancelling: false,
      })

      activeLoginToasts.get(profileId)?.dismiss()
      const loadingToast = ctx.toast.show({
        title: `Signing in to ${name}...`,
        description: "Complete authentication in your browser.",
        variant: "loading",
        persistent: true,
        actions: [
          {
            label: "Cancel",
            run: () => {
              void cancelLoginForProfile(profileId, directory)
            },
          },
        ],
      })
      activeLoginToasts.set(profileId, loadingToast)

      const p = getRpc()
        .loginProfile(
          {
            profileId,
            ...(options?.email ? { email: options.email } : {}),
            ...(options?.sso !== undefined ? { sso: options.sso } : {}),
            ...(options?.noBrowser !== undefined ? { noBrowser: options.noBrowser } : {}),
          },
          buildOpts(directory),
        )
        .then(async (res) => {
          if (ctx.signal.aborted) return undefined
          setProfileAuth(res.profileId, res.auth)
          setLogin({
            profileId: res.profileId,
            active: false,
            phase: res.status,
            authUrl: res.authUrl,
            commandHint: res.commandHint,
            message: res.message,
            submittingCode: false,
            cancelling: false,
          })

          if (res.status === "authenticated") {
            await refreshAfterAuth(res.profileId, directory)
            if (ctx.signal.aborted) return res
            ctx.toast.show({
              title: `${resolveProfileName(res.profileId, undefined)} signed in`,
              description: res.auth.accountEmail
                ? `Signed in as ${res.auth.accountEmail}`
                : "Claude authentication verified.",
              variant: "success",
            })
          } else if (res.status === "cancelled") {
            ctx.toast.show({
              title: `${resolveProfileName(res.profileId, undefined)} sign-in cancelled`,
              variant: "default",
            })
          } else if (res.status === "tty_required") {
            ctx.toast.show({
              title: `${resolveProfileName(res.profileId, undefined)} requires terminal sign-in`,
              description: res.commandHint ?? res.message ?? undefined,
              variant: "default",
              duration: 10_000,
            })
          } else {
            ctx.toast.show({
              title:
                res.status === "timeout"
                  ? `${resolveProfileName(res.profileId, undefined)} sign-in timed out`
                  : `${resolveProfileName(res.profileId, undefined)} sign-in failed`,
              description: res.message ?? res.auth.message ?? undefined,
              variant: "error",
            })
          }
          return res
        })
        .catch((err) => {
          if (ctx.signal.aborted) return undefined
          const msg = fmtErr(err)
          setLogin({
            profileId,
            active: false,
            phase: "error",
            authUrl: null,
            commandHint: null,
            message: msg,
            submittingCode: false,
            cancelling: false,
          })
          ctx.toast.show({
            title: `${name} sign-in failed`,
            description: msg,
            variant: "error",
          })
          return undefined
        })
        .finally(() => {
          if (localLoginPromises.get(profileId) === p) {
            localLoginPromises.delete(profileId)
          }
          if (activeLoginToasts.get(profileId) === loadingToast) {
            activeLoginToasts.delete(profileId)
          }
          loadingToast.dismiss()
        })

      localLoginPromises.set(profileId, p)
      return p
    }

    const eventUnsubs: Array<() => void> = []
    const rpcEvents = getRpc().events
    if (rpcEvents?.on) {
      eventUnsubs.push(
        rpcEvents.on(
          "profilesChanged",
          (evt) => {
            const data = evt?.data
            if (!data) return
            profilesFailedAt = 0
            setProfiles(data.profiles)
            syncProfileAuthMap(data.profiles)
            if (data.reason === "removed") {
              clearRemovedProfileState(data.profileId)
            }
            void syncServerCatalog(currentSessionTarget()?.directory)
          },
          { signal: ctx.signal },
        ),
        rpcEvents.on(
          "loginProgress",
          (evt) => {
            const data = evt?.data
            if (!data) return
            const [readLogin, setLogin] = getLoginSignal(data.profileId)
            const prev = untrack(readLogin)
            const active = isLoginPhaseActive(data.phase)
            const nextAuthUrl =
              data.authUrl ??
              (data.phase === "awaiting_browser" ||
              data.phase === "awaiting_code" ||
              data.phase === "verifying"
                ? (prev?.authUrl ?? null)
                : null)

            setLogin({
              profileId: data.profileId,
              active,
              phase: data.phase,
              authUrl: nextAuthUrl,
              commandHint: data.commandHint ?? (data.phase === "tty_required" ? (prev?.commandHint ?? null) : null),
              message: data.message,
              submittingCode: active ? (prev?.submittingCode ?? false) : false,
              cancelling: active ? (prev?.cancelling ?? false) : false,
            })

            if (data.phase === "authenticated" && !localLoginPromises.has(data.profileId)) {
              void refreshAfterAuth(data.profileId, currentSessionTarget()?.directory)
            }
          },
          { signal: ctx.signal },
        ),
        rpcEvents.on(
          "authChanged",
          (evt) => {
            const data = evt?.data
            if (!data) return
            setProfileAuth(data.profileId, data.auth)
            if (
              data.auth.status === "authenticated" &&
              !localLoginPromises.has(data.profileId) &&
              usageSignals.get(data.profileId)?.[0]()?.error
            ) {
              void loadUsage(data.profileId, currentSessionTarget()?.directory, true)
            }
          },
          { signal: ctx.signal },
        ),
        rpcEvents.on(
          "activityChanged",
          (evt) => {
            const data = evt?.data
            if (!data?.sessionID || !data.profileId || !Array.isArray(data.items)) return
            const key = stateKey(data.sessionID, data.profileId)
            activityFetched.add(key)
            bumpActivityGen(key)
            getActivitySignal(data.sessionID, data.profileId)[1](data.items)
          },
          { signal: ctx.signal },
        ),
        rpcEvents.on(
          "usageChanged",
          (evt) => {
            const profileId = evt?.data?.profileId
            const live = evt?.data?.live
            if (profileId && live && live.windows.length > 0) {
              const [read, set] = getLiveQuotaSignal(profileId)
              if (!read() || live.at >= read()!.at) set(live)
            }
            // Only a card that has been shown, and only from the server's cache with the fresh
            // stream snapshot on top: this never spawns `claude -p /usage`.
            if (!profileId || !usageSignals.has(profileId) || usagePromises.has(profileId)) return
            void getRpc()
              .getUsage({ profileId, cachedOnly: true }, buildOpts(currentSessionTarget()?.directory))
              .then((res: ClaudeUsageSummary) => {
                if (ctx.signal.aborted || res.error || res.buckets.length === 0) return
                if (usagePromises.has(profileId)) return
                const signal = usageSignals.get(profileId)
                // Responses can arrive out of order: never replace newer data with older.
                if (!signal || res.fetchedAt < (signal[0]()?.fetchedAt ?? 0)) return
                signal[1](res)
              })
              .catch(() => {})
          },
          { signal: ctx.signal },
        ),
      )
    }

    queueMicrotask(() => {
      void ensureProfilesLoaded()
      void refreshKnownChatDefaults()
    })

    /** The chat defaults, shown until a chat's own state has loaded (and for unsaved new chats). */
    const [knownChatDefaults, setKnownChatDefaults] = createSignal<ClaudeChatDefaultsState | undefined>(undefined)
    function refreshKnownChatDefaults(directory?: string): Promise<void> {
      return getRpc()
        .getChatDefaults({}, buildOpts(directory))
        .then((d: ClaudeChatDefaultsState) => {
          if (!ctx.signal.aborted) setKnownChatDefaults(d)
        })
        .catch(() => {})
    }

    /** Manage window > Settings: what new chats start with (one set for all Claude profiles). */
    function ChatDefaultsSettings(props: { readonly directory?: string }) {
      const [defaults, setDefaults] = createSignal<ClaudeChatDefaultsState | undefined>(undefined)
      const [saving, setSaving] = createSignal(false)
      const [loadError, setLoadError] = createSignal<string | null>(null)
      const uid = `clm-defaults-${Math.random().toString(36).slice(2, 8)}`

      const load = () => {
        setLoadError(null)
        void getRpc()
          .getChatDefaults({}, buildOpts(props.directory))
          .then((d: ClaudeChatDefaultsState) => {
            if (!ctx.signal.aborted) setDefaults(d)
          })
          .catch((err: unknown) => {
            if (!ctx.signal.aborted) setLoadError(fmtErr(err))
          })
      }
      load()

      const save = async (patch: Partial<ClaudeChatDefaultsState>) => {
        if (saving()) return
        setSaving(true)
        try {
          const next = await getRpc().setChatDefaults(patch, buildOpts(props.directory))
          if (!ctx.signal.aborted) {
            setDefaults(next)
            setKnownChatDefaults(next)
          }
        } catch (err) {
          ctx.toast.show({ title: "Couldn't save the settings", description: fmtErr(err), variant: "error" })
        } finally {
          setSaving(false)
        }
      }

      return (
        <div class="clm-sec clm-settings">
          <div class="clm-sec-head">
            <span class="clm-sec-title">Settings: defaults for new chats</span>
          </div>
          <Show
            when={defaults()}
            fallback={
              <Show
                when={loadError()}
                fallback={
                  <div class="clm-loading-row">
                    <ctx.ui.Loader size="small" />
                    <span>Loading settings...</span>
                  </div>
                }
              >
                {(err) => (
                  <div class="clm-loading-row">
                    <span>Couldn't load the settings: {err()}</span>
                    <ctx.ui.Button size="small" variant="neutral" icon="refresh" onClick={load}>
                      Retry
                    </ctx.ui.Button>
                  </div>
                )}
              </Show>
            }
          >
            {(d) => (
              <>
                <div class="clm-switch-group">
                  <ctx.ui.Switch
                    label="OpenCode tools"
                    description="Subagents, questions and MCP from OpenCode, next to Claude Code's own tools."
                    checked={d().codeMode}
                    onChange={(v: boolean) => void save({ codeMode: v })}
                    disabled={saving()}
                  />
                </div>
                <p class="clm-hint">
                  Claude also gets OpenCode's own tools, through a private connection inside the plugin: real OpenCode
                  subagents on any model, OpenCode's question form, Code Mode's execute, and your MCP servers. Tools
                  Claude Code already has (files, shell, web) aren't passed. The tool list adds a little context once
                  per chat (then it's read from cache). Switching it in the middle of a chat costs a small cache rebuild,
                  so pick it at the start.
                </p>

                <div class="clm-sec-head">
                  <span id={`${uid}-mode`} class="clm-sec-title">
                    Approval mode
                  </span>
                </div>
                <div role="group" aria-labelledby={`${uid}-mode`} class="clm-mode-grid">
                  <For each={MODE_OPTIONS}>
                    {(opt) => (
                      <button
                        type="button"
                        class="clm-seg-btn"
                        aria-pressed={d().mode === opt.id}
                        disabled={saving()}
                        title={opt.detail}
                        onClick={() => void save({ mode: opt.id })}
                      >
                        <span>{opt.label}</span>
                        <Show when={d().mode === opt.id}>
                          <span class="clm-check-icon" aria-hidden="true">
                            <ctx.ui.Icon name="check-small" size="small" />
                          </span>
                        </Show>
                      </button>
                    )}
                  </For>
                </div>
                <p class="clm-hint">
                  Ask and Accept edits stop at OpenCode's permission prompt, so unattended runs (subagents, automations)
                  on these profiles wait until someone answers. OpenCode's plan agent uses Plan unless you picked a mode in that chat.
                </p>

                <div class="clm-switch-group">
                  <ctx.ui.Switch
                    label="Remember my last choice"
                    description="Your latest OpenCode tools and approval mode choice in a chat becomes the default for the next new chat."
                    checked={d().remember}
                    onChange={(v: boolean) => void save({ remember: v })}
                    disabled={saving()}
                  />
                </div>
                <p class="clm-hint">
                  These apply to new chats only; a chat keeps the settings it started with. Claude in Chrome is offered
                  on request: Claude asks before connecting your browser.
                </p>
              </>
            )}
          </Show>
        </div>
      )
    }

    function ProfileAuthBlock(props: {
      readonly profileId: string
      readonly directory?: string
      readonly showWhenHealthy?: boolean
    }) {
      const [codeInput, setCodeInput] = createSignal("")
      const [copiedKey, setCopiedKey] = createSignal<"url" | "cmd" | null>(null)
      let copyResetTimer: ReturnType<typeof setTimeout> | undefined

      onCleanup(() => {
        if (copyResetTimer !== undefined) clearTimeout(copyResetTimer)
      })

      const auth = () => getAuthSignal(props.profileId)[0]()
      const checking = () => getAuthCheckingSignal(props.profileId)[0]()
      const login = () => getLoginSignal(props.profileId)[0]()

      const needsSignIn = () => {
        const s = auth()?.status
        return s === "unauthenticated" || s === "expired"
      }

      const showBlock = () => {
        const l = login()
        if (l?.active) return true
        if (l && (l.phase === "tty_required" || l.phase === "error" || l.phase === "timeout")) {
          return true
        }
        return needsSignIn() || Boolean(props.showWhenHealthy && auth()?.status === "authenticated")
      }

      const handleCopy = async (value: string, kind: "url" | "cmd") => {
        try {
          await ctx.system.copy(value)
          setCopiedKey(kind)
          if (copyResetTimer !== undefined) clearTimeout(copyResetTimer)
          copyResetTimer = setTimeout(() => {
            copyResetTimer = undefined
            if (!ctx.signal.aborted && copiedKey() === kind) setCopiedKey(null)
          }, 1800)
        } catch (err) {
          ctx.toast.show({
            title: "Copy failed",
            description: fmtErr(err),
            variant: "error",
          })
        }
      }

      const handleSubmitCode = async () => {
        const val = codeInput().trim()
        if (!val) return
        const submitted = await submitCodeForProfile(props.profileId, val, props.directory)
        if (submitted) setCodeInput("")
      }

      const boxTone = () => {
        const l = login()
        if (l?.active) return "info"
        if (l?.phase === "error" || l?.phase === "timeout") return "danger"
        if (l?.phase === "tty_required" || needsSignIn()) return "warning"
        return "neutral"
      }

      return (
        <Show when={showBlock()}>
          <div
            class="clm-auth-box"
            data-tone={boxTone()}
            role={needsSignIn() || login()?.phase === "error" ? "alert" : undefined}
          >
            <Show
              when={login()?.active}
              fallback={
                <Show
                  when={login()?.phase === "tty_required"}
                  fallback={
                    <Show
                      when={needsSignIn()}
                      fallback={
                        <Show
                          when={login()?.phase === "error" || login()?.phase === "timeout"}
                          fallback={
                            <div class="clm-auth-head">
                              <span class="clm-alert-icon" aria-hidden="true">
                                <ctx.ui.Icon name="check-small" size="small" />
                              </span>
                              <div class="clm-auth-msg">
                                <div>
                                  {auth()?.accountEmail
                                    ? `Signed in as ${auth()!.accountEmail}`
                                    : "Signed in to Claude"}
                                </div>
                              </div>
                            </div>
                          }
                        >
                          <div class="clm-auth-head">
                            <span class="clm-alert-icon" aria-hidden="true">
                              <ctx.ui.Icon name="circle-exclamation" size="small" />
                            </span>
                            <div class="clm-auth-msg">
                              <div>{formatLoginPhaseText(login()!.phase)}</div>
                              <Show when={login()?.message}>
                                <p class="clm-auth-sub">{login()!.message}</p>
                              </Show>
                            </div>
                          </div>
                          <div class="clm-auth-actions">
                            <ctx.ui.Button
                              size="small"
                              variant="contrast"
                              icon="lock"
                              onClick={() => void startLogin(props.profileId, props.directory)}
                            >
                              Try again
                            </ctx.ui.Button>
                            <ctx.ui.Button
                              size="small"
                              variant="ghost-muted"
                              onClick={() => clearLoginNotice(props.profileId)}
                            >
                              Dismiss
                            </ctx.ui.Button>
                          </div>
                        </Show>
                      }
                    >
                      <div class="clm-auth-head">
                        <span class="clm-alert-icon" aria-hidden="true">
                          <ctx.ui.Icon name="warning" size="small" />
                        </span>
                        <div class="clm-auth-msg">
                          <div>
                            {auth()?.status === "expired"
                              ? "Session expired — sign in again to continue."
                              : "Sign in required — profile is not authenticated."}
                          </div>
                          <Show when={login()?.message ?? auth()?.message}>
                            {(detail) => <p class="clm-auth-sub">{detail()}</p>}
                          </Show>
                        </div>
                      </div>
                      <div class="clm-auth-actions">
                        <ctx.ui.Button
                          size="small"
                          variant="contrast"
                          icon="lock"
                          onClick={() => void startLogin(props.profileId, props.directory)}
                        >
                          Sign in
                        </ctx.ui.Button>
                        <ctx.ui.Button
                          size="small"
                          variant="neutral"
                          icon="refresh"
                          busy={checking()}
                          onClick={() =>
                            void refreshAuthStatus(props.profileId, props.directory, true)
                          }
                        >
                          Recheck
                        </ctx.ui.Button>
                      </div>
                    </Show>
                  }
                >
                  <div class="clm-auth-head">
                    <span class="clm-alert-icon" aria-hidden="true">
                      <ctx.ui.Icon name="warning" size="small" />
                    </span>
                    <div class="clm-auth-msg">
                      <div>
                        {login()?.message ??
                          "Interactive terminal required. Run this command to sign in:"}
                      </div>
                    </div>
                  </div>
                  <Show when={login()?.commandHint}>
                    {(cmd) => (
                      <div class="clm-cmd-box">
                        <code class="clm-cmd-text">{cmd()}</code>
                        <ctx.ui.Button
                          size="small"
                          variant="neutral"
                          icon={copiedKey() === "cmd" ? "check-small" : "copy"}
                          onClick={() => void handleCopy(cmd(), "cmd")}
                        >
                          {copiedKey() === "cmd" ? "Copied" : "Copy"}
                        </ctx.ui.Button>
                      </div>
                    )}
                  </Show>
                  <div class="clm-auth-actions">
                    <ctx.ui.Button
                      size="small"
                      variant="neutral"
                      icon="refresh"
                      busy={checking()}
                      onClick={() => void refreshAuthStatus(props.profileId, props.directory, true)}
                    >
                      Recheck
                    </ctx.ui.Button>
                    <ctx.ui.Button
                      size="small"
                      variant="ghost-muted"
                      icon="lock"
                      onClick={() => void startLogin(props.profileId, props.directory)}
                    >
                      Retry
                    </ctx.ui.Button>
                  </div>
                </Show>
              }
            >
              <div class="clm-auth-head">
                <span class="clm-alert-icon" aria-hidden="true">
                  <ctx.ui.Loader size="small" />
                </span>
                <div class="clm-auth-msg">
                  <div>{formatLoginPhaseText(login()!.phase)}</div>
                  <Show
                    when={
                      login()?.message &&
                      login()!.message !== formatLoginPhaseText(login()!.phase)
                    }
                  >
                    <p class="clm-auth-sub">{login()!.message}</p>
                  </Show>
                </div>
              </div>

              <Show when={login()?.authUrl}>
                {(url) => (
                  <div class="clm-auth-actions">
                    <ctx.ui.Button
                      size="small"
                      variant="contrast"
                      icon="square-arrow-top-right"
                      onClick={() => ctx.system.openExternal(url())}
                    >
                      Open link
                    </ctx.ui.Button>
                    <ctx.ui.Button
                      size="small"
                      variant="neutral"
                      icon={copiedKey() === "url" ? "check-small" : "copy"}
                      onClick={() => void handleCopy(url(), "url")}
                    >
                      {copiedKey() === "url" ? "Copied" : "Copy"}
                    </ctx.ui.Button>
                  </div>
                )}
              </Show>

              <Show when={login()?.phase === "awaiting_code"}>
                <div class="clm-code-row">
                  <ctx.ui.TextInput
                    label="Verification code"
                    placeholder="Paste code from browser..."
                    value={codeInput()}
                    onInput={setCodeInput}
                    onSubmit={() => void handleSubmitCode()}
                    disabled={login()?.submittingCode}
                    autofocus
                    class="clm-code-input"
                  />
                  <ctx.ui.Button
                    size="small"
                    variant="contrast"
                    busy={login()?.submittingCode}
                    disabled={!codeInput().trim()}
                    onClick={() => void handleSubmitCode()}
                  >
                    Submit
                  </ctx.ui.Button>
                </div>
              </Show>

              <div class="clm-auth-actions">
                <ctx.ui.Button
                  size="small"
                  variant="ghost-muted"
                  busy={login()?.cancelling}
                  onClick={() => void cancelLoginForProfile(props.profileId, props.directory)}
                >
                  Cancel
                </ctx.ui.Button>
              </div>
            </Show>
          </div>
        </Show>
      )
    }

    function openRemoveProfileDialog(profile: ClaudeProfileInfo, directory?: string) {
      openModal((dialog) => {
        const [deleteFolder, setDeleteFolder] = createSignal(false)
        const [removing, setRemoving] = createSignal(false)
        const [removeError, setRemoveError] = createSignal<string | null>(null)

        const handleRemove = async () => {
          if (removing()) return
          setRemoveError(null)
          setRemoving(true)
          try {
            const res = await getRpc().removeProfile(
              { profileId: profile.id, deleteConfigDir: deleteFolder() },
              buildOpts(directory),
            )
            setProfiles(res.profiles)
            syncProfileAuthMap(res.profiles)
            clearRemovedProfileState(res.removedId)
            await syncServerCatalog(directory)
            if (
              ctx.screen.current()?.composer.model()?.providerID === res.removedId &&
              res.profiles.length > 0
            ) {
              await useProfileInComposer(res.profiles[0].id, directory)
            }
            ctx.toast.show({
              title: `Removed ${profile.name}`,
              description: res.deletedConfigDir
                ? `Deleted ${profile.configDir}`
                : "Profile removed from OpenCode.",
              variant: "success",
            })
            dialog.close()
          } catch (err) {
            setRemoveError(fmtErr(err))
          } finally {
            setRemoving(false)
          }
        }

        return (
          <ctx.ui.Dialog
            title={`Remove ${profile.name}?`}
            description={`Remove profile "${profile.id}" from OpenCode.`}
            size="fit"
            footer={
              <div class="clm-dlg-footer">
                <ctx.ui.Button
                  variant="neutral"
                  autofocus
                  disabled={removing()}
                  onClick={dialog.close}
                >
                  Cancel
                </ctx.ui.Button>
                <ctx.ui.Button
                  variant="danger"
                  icon="outline-trash"
                  busy={removing()}
                  onClick={() => void handleRemove()}
                >
                  Remove profile
                </ctx.ui.Button>
              </div>
            }
          >
            <div class="clm-dlg">
              <p class="clm-hint">
                {profile.source === "discovered"
                  ? "This will hide the profile from OpenCode without touching your files on disk unless you enable folder deletion below."
                  : "Your ~/.claude folder is never touched."}
              </p>

              <div class="clm-switch-group">
                <ctx.ui.Switch
                  label="Also delete profile folder on disk"
                  description={profile.configDir}
                  checked={deleteFolder()}
                  onChange={setDeleteFolder}
                  disabled={removing()}
                />
              </div>

              <Show when={deleteFolder()}>
                <div role="alert" class="clm-alert">
                  <span class="clm-alert-icon" aria-hidden="true">
                    <ctx.ui.Icon name="warning" size="small" />
                  </span>
                  <div class="clm-alert-body">
                    Permanent deletion: all credentials, session history, and settings inside{" "}
                    <span class="clm-mono">{profile.configDir}</span> will be permanently deleted
                    and cannot be undone.
                  </div>
                </div>
              </Show>

              <Show when={removeError()}>
                {(err) => (
                  <div role="alert" class="clm-alert">
                    <span class="clm-alert-icon" aria-hidden="true">
                      <ctx.ui.Icon name="circle-exclamation" size="small" />
                    </span>
                    <div class="clm-alert-body">{err()}</div>
                  </div>
                )}
              </Show>
            </div>
          </ctx.ui.Dialog>
        )
      })
    }

    function openAddProfileDialog(initialName?: string) {
      const target = currentSessionTarget()
      const directory = target?.directory
      void ensureProfilesLoaded(directory)

      openModal((dialog) => {
        const seededName = initialName?.trim() ?? ""
        const [displayName, setDisplayName] = createSignal(seededName)
        const [profileId, setProfileId] = createSignal(seededName ? slugifyProfileId(seededName) : "")
        const [idManuallyEdited, setIdManuallyEdited] = createSignal(false)
        const [customConfigDir, setCustomConfigDir] = createSignal("")
        const [signInInBrowser, setSignInInBrowser] = createSignal(true)
        const [selectInComposer, setSelectInComposer] = createSignal(true)
        const [submitting, setSubmitting] = createSignal(false)
        const [submitError, setSubmitError] = createSignal<string | null>(null)
        const [createdProfile, setCreatedProfile] = createSignal<ClaudeProfileInfo | null>(null)
        const [awaitingLoginClose, setAwaitingLoginClose] = createSignal(false)

        const externalProviderIds = createMemo(() => {
          const out = new Set<string>()
          const knownClaude = new Set((profiles() ?? []).map((p) => p.id))
          const ref = directory ? { directory } : ctx.sessions.current()?.location
          for (const srv of getCatalogServers()) {
            const list = srv.data.location.provider.list(ref) ?? []
            for (const prov of list) {
              if (!knownClaude.has(prov.id)) out.add(prov.id)
            }
          }
          return out
        })

        const idError = createMemo(() => {
          const id = profileId().trim()
          const hasName = displayName().trim().length > 0
          if (!id && !hasName && !idManuallyEdited()) return null
          return validateProfileId(id, profiles() ?? [], externalProviderIds())
        })

        const effectiveDirPreview = createMemo(() => {
          const custom = customConfigDir().trim()
          if (custom) return custom
          return inferDefaultConfigDir(profileId(), profiles() ?? [], ctx.desktop?.os)
        })

        const canSubmit = () =>
          !submitting() &&
          displayName().trim().length > 0 &&
          validateProfileId(profileId(), profiles() ?? [], externalProviderIds()) === null

        createEffect(() => {
          if (!awaitingLoginClose()) return
          const created = createdProfile()
          if (!created) return
          const loginState = getLoginSignal(created.id)[0]()
          if (loginState && !loginState.active && loginState.phase === "authenticated") {
            setAwaitingLoginClose(false)
            dialog.close()
          }
        })

        const handleDisplayNameInput = (next: string) => {
          setDisplayName(next)
          setSubmitError(null)
          if (!idManuallyEdited()) {
            setProfileId(slugifyProfileId(next))
          }
        }

        const handleProfileIdInput = (next: string) => {
          setIdManuallyEdited(true)
          setProfileId(next.toLowerCase())
          setSubmitError(null)
        }

        const handlePickFolder = async () => {
          if (!ctx.desktop) return
          try {
            const picked = await ctx.desktop.pick({
              directory: true,
              title: "Select Claude Profile Folder",
            })
            const folder = picked[0]
            if (folder) {
              setCustomConfigDir(folder)
              setSubmitError(null)
            }
          } catch (err) {
            setSubmitError(fmtErr(err))
          }
        }

        const handleSubmit = async () => {
          if (!canSubmit()) return
          const trimmedName = displayName().trim()
          const trimmedId = profileId().trim()
          const trimmedDir = customConfigDir().trim()

          setSubmitError(null)
          setSubmitting(true)
          try {
            const res = await getRpc().addProfile(
              {
                name: trimmedName,
                id: trimmedId,
                ...(trimmedDir ? { configDir: trimmedDir } : {}),
              },
              buildOpts(directory),
            )
            setProfiles(res.profiles)
            syncProfileAuthMap(res.profiles)
            setProfileAuth(res.profile.id, res.auth)
            await syncServerCatalog(directory)

            if (selectInComposer()) {
              await useProfileInComposer(res.profile.id, directory)
            }

            ctx.toast.show({
              title: `Added ${res.profile.name}`,
              description: res.profile.configDir,
              variant: "success",
            })

            if (signInInBrowser() && res.auth.status !== "authenticated") {
              setCreatedProfile(res.profile)
              setAwaitingLoginClose(true)
              void startLogin(res.profile.id, directory)
            } else {
              dialog.close()
            }
          } catch (err) {
            setSubmitError(fmtErr(err))
          } finally {
            setSubmitting(false)
          }
        }

        return (
          <ctx.ui.Dialog
            title={
              createdProfile()
                ? `Sign in to ${createdProfile()!.name}`
                : "Add Claude Profile"
            }
            description={
              createdProfile()
                ? `Profile "${createdProfile()!.id}" is ready. Complete sign-in below.`
                : "Create an isolated Claude Code subscription profile. Built-in ~/.claude is untouched."
            }
            size="fit"
            footer={
              <Show
                when={!createdProfile()}
                fallback={
                  <div class="clm-dlg-footer">
                    <ctx.ui.Button variant="neutral" onClick={dialog.close}>
                      {(() => {
                        const pid = createdProfile()?.id
                        return pid && getLoginSignal(pid)[0]()?.active ? "Skip for now" : "Done"
                      })()}
                    </ctx.ui.Button>
                  </div>
                }
              >
                <div class="clm-dlg-footer">
                  <ctx.ui.Button variant="neutral" disabled={submitting()} onClick={dialog.close}>
                    Cancel
                  </ctx.ui.Button>
                  <ctx.ui.Button
                    variant="contrast"
                    icon="plus"
                    busy={submitting()}
                    disabled={!canSubmit()}
                    onClick={() => void handleSubmit()}
                  >
                    Add profile
                  </ctx.ui.Button>
                </div>
              </Show>
            }
          >
            <div class="clm-dlg">
              <Show
                when={createdProfile()}
                fallback={
                  <>
                    <div class="clm-field">
                      <span class="clm-field-label">Display Name</span>
                      <ctx.ui.TextInput
                        label="Display Name"
                        placeholder="e.g. Work, Personal, Claude 2"
                        value={displayName()}
                        onInput={handleDisplayNameInput}
                        onSubmit={() => void handleSubmit()}
                        disabled={submitting()}
                        autofocus
                      />
                    </div>

                    <div class="clm-field">
                      <span class="clm-field-label">Profile ID</span>
                      <ctx.ui.TextInput
                        label="Profile ID"
                        placeholder="e.g. claude-work or claude2"
                        value={profileId()}
                        onInput={handleProfileIdInput}
                        onSubmit={() => void handleSubmit()}
                        disabled={submitting()}
                        invalid={Boolean(idError())}
                      />
                      <Show
                        when={idError()}
                        fallback={
                          <p class="clm-field-hint">
                            Used as the provider ID in OpenCode (auto-generated from Display Name).
                          </p>
                        }
                      >
                        {(err) => <p class="clm-field-error">{err()}</p>}
                      </Show>
                    </div>

                    <div class="clm-field">
                      <span class="clm-field-label">Config Folder</span>
                      <div class="clm-field-row">
                        <div class="clm-field-grow">
                          <ctx.ui.TextInput
                            label="Config Folder"
                            placeholder={inferDefaultConfigDir(
                              profileId(),
                              profiles() ?? [],
                              ctx.desktop?.os,
                            )}
                            value={customConfigDir()}
                            onInput={(v) => {
                              setCustomConfigDir(v)
                              setSubmitError(null)
                            }}
                            disabled={submitting()}
                          />
                        </div>
                        <Show when={ctx.desktop}>
                          <ctx.ui.Button
                            size="normal"
                            variant="neutral"
                            icon="folder"
                            disabled={submitting()}
                            onClick={() => void handlePickFolder()}
                          >
                            Browse
                          </ctx.ui.Button>
                        </Show>
                      </div>
                      <p class="clm-field-hint">
                        Folder: <span class="clm-mono">{effectiveDirPreview()}</span>
                      </p>
                    </div>

                    <div class="clm-switch-group">
                      <ctx.ui.Switch
                        label="Sign in with Claude in browser"
                        description="Opens Claude authentication right after creating the profile."
                        checked={signInInBrowser()}
                        onChange={setSignInInBrowser}
                        disabled={submitting()}
                      />
                      <ctx.ui.Switch
                        label="Select in current composer"
                        description="Switch the active session's model selector to this profile."
                        checked={selectInComposer()}
                        onChange={setSelectInComposer}
                        disabled={submitting()}
                      />
                    </div>

                    <Show when={submitError()}>
                      {(err) => (
                        <div role="alert" class="clm-alert">
                          <span class="clm-alert-icon" aria-hidden="true">
                            <ctx.ui.Icon name="circle-exclamation" size="small" />
                          </span>
                          <div class="clm-alert-body">{err()}</div>
                        </div>
                      )}
                    </Show>
                  </>
                }
              >
                {(created) => (
                  <>
                    <div class="clm-status">
                      <div class="clm-status-main">
                        <span class="clm-profile-name">{created().name}</span>
                        <span class="clm-chip clm-mono">{created().id}</span>
                      </div>
                    </div>
                    <p class="clm-field-hint clm-mono">{created().configDir}</p>
                    <ProfileAuthBlock
                      profileId={created().id}
                      directory={directory}
                      showWhenHealthy
                    />
                  </>
                )}
              </Show>
            </div>
          </ctx.ui.Dialog>
        )
      })
    }

    function openManageProfilesDialog() {
      const target = currentSessionTarget()
      const directory = target?.directory

      openModal((dialog) => {
        const [refreshingAll, setRefreshingAll] = createSignal(false)
        const [switchingId, setSwitchingId] = createSignal<string | null>(null)

        const refreshAll = async (forceAuth: boolean) => {
          setRefreshingAll(true)
          try {
            await ensureProfilesLoaded(directory, true)
            await refreshAuthStatus(undefined, directory, forceAuth)
          } finally {
            setRefreshingAll(false)
          }
        }

        queueMicrotask(() => {
          void refreshAll(false)
        })

        const activeComposerProvider = () => ctx.screen.current()?.composer.model()?.providerID

        const handleUseProfile = async (profileId: string) => {
          if (switchingId()) return
          setSwitchingId(profileId)
          try {
            const ok = await useProfileInComposer(profileId, directory)
            if (!ok) {
              ctx.toast.show({
                title: "Open a session to select a profile",
                variant: "default",
              })
            }
          } finally {
            setSwitchingId(null)
          }
        }

        const handleRevealFolder = async (path: string) => {
          if (!ctx.desktop) return
          try {
            const revealed = await ctx.desktop.reveal(path)
            if (!revealed) {
              ctx.toast.show({
                title: "Profile folder does not exist on disk yet",
                description: path,
                variant: "default",
              })
            }
          } catch (err) {
            ctx.toast.show({
              title: "Could not reveal folder",
              description: fmtErr(err),
              variant: "error",
            })
          }
        }

        return (
          <ctx.ui.Dialog
            title="Manage Claude Profiles"
            description="Switch, authenticate, or remove isolated Claude Code profiles."
            size="large"
            footer={
              <div class="clm-dlg-footer">
                <ctx.ui.Button
                  variant="neutral"
                  icon="refresh"
                  busy={refreshingAll()}
                  onClick={() => void refreshAll(true)}
                >
                  Refresh
                </ctx.ui.Button>
                <ctx.ui.Button
                  variant="neutral"
                  icon="plus"
                  onClick={() => {
                    dialog.close()
                    openAddProfileDialog()
                  }}
                >
                  Add profile
                </ctx.ui.Button>
                <ctx.ui.Button variant="contrast" onClick={dialog.close}>
                  Done
                </ctx.ui.Button>
              </div>
            }
          >
            <div class="clm-dlg">
              <Show
                when={profiles() !== undefined}
                fallback={
                  <div class="clm-loading-row">
                    <ctx.ui.Loader size="small" />
                    <span>Loading Claude profiles...</span>
                  </div>
                }
              >
                <Show
                  when={(profiles() ?? []).length > 0}
                  fallback={
                    <p class="clm-hint">
                      No Claude profiles configured yet. Click Add profile to create one.
                    </p>
                  }
                >
                  <div class="clm-profile-list">
                    <For each={(profiles() ?? []).map((p) => p.id)}>
                      {(profileId) => {
                        const profile = () => resolveProfileInfo(profileId)
                        const auth = () => getAuthSignal(profileId)[0]() ?? profile()?.auth
                        const login = () => getLoginSignal(profileId)[0]()
                        const badge = () => formatAuthBadge(auth()?.status)
                        const sourceLabel = () => formatSourceLabel(profile()?.source)
                        const isActive = () => activeComposerProvider() === profileId
                        const isConfigSource = () => profile()?.source === "config"
                        const removeDisabled = () =>
                          isConfigSource() || profile()?.removable === false
                        const hasInlineLogin = () => {
                          const l = login()
                          if (!l) return false
                          return (
                            l.active ||
                            l.phase === "tty_required" ||
                            l.phase === "error" ||
                            l.phase === "timeout"
                          )
                        }

                        return (
                          <Show when={profile()}>
                            {(p) => (
                              <div class="clm-profile-card" data-active={isActive() ? "true" : "false"}>
                                <div class="clm-profile-top">
                                  <div class="clm-profile-ident">
                                    <div class="clm-profile-title-row">
                                      <span class="clm-profile-name">{p().name}</span>
                                      <span class="clm-chip clm-mono">{p().id}</span>
                                      <span class="clm-badge" data-tone={badge().tone}>
                                        {badge().label}
                                      </span>
                                      <Show when={sourceLabel()}>
                                        {(src) => <span class="clm-chip">{src()}</span>}
                                      </Show>
                                      <span class="clm-chip">
                                        {formatAutoCompactChip(p().autoCompactWindow)}
                                      </span>
                                    </div>

                                    <Show when={auth()?.accountEmail || auth()?.subscriptionType}>
                                      <p class="clm-field-hint">
                                        {[auth()?.accountEmail, auth()?.subscriptionType]
                                          .filter(Boolean)
                                          .join(" · ")}
                                      </p>
                                    </Show>

                                    <div class="clm-profile-dir-row">
                                      <span class="clm-profile-dir" title={p().configDir}>
                                        {p().configDir}
                                      </span>
                                      <Show when={ctx.desktop}>
                                        <ctx.ui.Tooltip value="Reveal folder">
                                          <ctx.ui.IconButton
                                            icon="folder"
                                            label={`Reveal folder for ${p().name}`}
                                            size="small"
                                            variant="ghost-muted"
                                            onClick={() => void handleRevealFolder(p().configDir)}
                                          />
                                        </ctx.ui.Tooltip>
                                      </Show>
                                    </div>
                                  </div>

                                  <div class="clm-profile-actions">
                                    <ctx.ui.Button
                                      size="small"
                                      variant={isActive() ? "neutral" : "contrast"}
                                      icon={isActive() ? "check-small" : undefined}
                                      busy={switchingId() === p().id}
                                      disabled={isActive() || !ctx.screen.current()}
                                      onClick={() => void handleUseProfile(p().id)}
                                    >
                                      {isActive() ? "In use" : "Use"}
                                    </ctx.ui.Button>
                                    <ctx.ui.Button
                                      size="small"
                                      variant="neutral"
                                      icon="lock"
                                      disabled={Boolean(login()?.active)}
                                      onClick={() => void startLogin(p().id, directory)}
                                    >
                                      {auth()?.status === "authenticated" ? "Re-auth" : "Sign in"}
                                    </ctx.ui.Button>
                                    <ctx.ui.Button
                                      size="small"
                                      variant="danger"
                                      icon="outline-trash"
                                      disabled={removeDisabled()}
                                      onClick={() => openRemoveProfileDialog(p(), directory)}
                                    >
                                      Remove
                                    </ctx.ui.Button>
                                  </div>
                                </div>

                                <Show when={removeDisabled()}>
                                  <p class="clm-field-hint">
                                    {isConfigSource()
                                      ? "Defined in opencode.jsonc — edit your OpenCode config to remove."
                                      : "This profile cannot be removed."}
                                  </p>
                                </Show>

                                <Show when={hasInlineLogin()}>
                                  <ProfileAuthBlock profileId={p().id} directory={directory} />
                                </Show>
                              </div>
                            )}
                          </Show>
                        )
                      }}
                    </For>
                  </div>
                </Show>
              </Show>

              <ChatDefaultsSettings directory={directory} />
            </div>
          </ctx.ui.Dialog>
        )
      })
    }

    function ClaudeControlsPopover(input: ComposerPillMenuProps) {
      const uid = createUniqueId()
      const [modeSaving, setModeSaving] = createSignal<ClaudeApprovalMode | null>(null)
      const [codeModeSaving, setCodeModeSaving] = createSignal<boolean | null>(null)
      const [resetting, setResetting] = createSignal(false)
      const [actionError, setActionError] = createSignal<string | null>(null)
      const [now, setNow] = createSignal(Date.now())

      let lastProfileId = untrack(() => {
        const pid = input.screen.composer.model()?.providerID
        return isMatchedProfile(pid) ? pid : ""
      })
      const profileId = () => {
        const pid = input.screen.composer.model()?.providerID
        if (isMatchedProfile(pid)) {
          lastProfileId = pid
          return pid
        }
        return lastProfileId
      }

      const sessionID = () => input.session.id
      const directory = () => input.session.directory

      // Running subagents (live, in place) with an elapsed time that ticks only while any run.
      const running = (): readonly ClaudeSubagentActivity[] => {
        const pid = profileId()
        return pid ? getActivitySignal(sessionID(), pid)[0]() : []
      }
      const [clock, setClock] = createSignal(Date.now())
      createEffect(() => {
        const pid = profileId()
        const sid = sessionID()
        const dir = directory()
        if (pid) untrack(() => fetchActivity(sid, pid, dir, true))
      })
      // Agents first, then background commands; the list is folded until opened.
      const ordered = createMemo(() => [...running()].sort((a, b) => Number(a.kind === "task") - Number(b.kind === "task")))
      const [runningOpen, setRunningOpen] = createSignal(false)
      // The clock runs while the open list shows anything; list updates don't restart it.
      const anyRunning = createMemo(() => running().length > 0 && runningOpen())
      createEffect(() => {
        if (!anyRunning()) return
        setClock(Date.now())
        const timer = setInterval(() => setClock(Date.now()), 1_000)
        onCleanup(() => clearInterval(timer))
      })
      const state = () => {
        const pid = profileId()
        return pid ? getSessionSignal(sessionID(), pid)[0]() : undefined
      }
      const usage = () => {
        const pid = profileId()
        return pid ? getUsageSignal(pid)[0]() : undefined
      }
      const usageLoading = () => {
        const pid = profileId()
        return pid ? getUsageLoadingSignal(pid)[0]() : false
      }
      const auth = () => {
        const pid = profileId()
        return pid ? getAuthSignal(pid)[0]() : undefined
      }
      const login = () => {
        const pid = profileId()
        return pid ? getLoginSignal(pid)[0]() : undefined
      }

      // Refresh live state, auth status & cached usage each time the popover opens or switches session/profile
      createEffect(() => {
        const sid = sessionID()
        const pid = profileId()
        const dir = directory()
        if (!pid) return
        untrack(() => {
          void ensureProfilesLoaded(dir)
          void fetchState(sid, pid, dir, true)
          void refreshAuthStatus(pid, dir, false)
          void loadUsage(pid, dir, false).then(() => {
            if (!ctx.signal.aborted) setNow(Date.now())
          })
        })
      })

      const activeMode = (): ClaudeApprovalMode => state()?.mode ?? knownChatDefaults()?.mode ?? "auto"
      const activeModeMeta = () => MODE_OPTIONS.find((m) => m.id === activeMode()) ?? MODE_OPTIONS[1]

      const profileMeta = () => {
        const pid = profileId()
        return pid ? resolveProfileInfo(pid) : undefined
      }

      const profileName = () => {
        const pid = profileId()
        if (!pid) return "Claude"
        return resolveProfileName(pid, state())
      }

      const autoCompactChip = () =>
        formatAutoCompactChip(state()?.autoCompactWindow ?? profileMeta()?.autoCompactWindow)

      const needsSignIn = () => {
        const s = auth()?.status
        return s === "unauthenticated" || s === "expired"
      }

      const dotState = () => {
        const st = state()
        if (st?.busy) return "busy"
        if (login()?.active || needsSignIn()) return "warning"
        if (st?.lastError) return "error"
        if (st?.connected) return "connected"
        return "idle"
      }

      const statusText = () => {
        const st = state()
        if (st?.busy) return "Running"
        if (login()?.active) return "Signing in"
        if (needsSignIn()) return "Sign in required"
        if (st?.lastError) return "Error"
        if (st?.connected) return "Connected"
        return "Standby"
      }

      const statusTitle = () => {
        const dir = profileMeta()?.configDir
        const email = auth()?.accountEmail
        return `${profileName()} — ${statusText()}${email ? ` · ${email}` : ""}${dir ? ` (${dir})` : ""}`
      }

      const errorText = (): string | null => actionError() ?? state()?.lastError ?? null
      const expiryWarning = (): string | null => {
        if (needsSignIn() || login()?.active) return null
        return formatExpiryWarning(
          usage()?.credentialExpiresAt ?? auth()?.credentialExpiresAt,
          now(),
        )
      }

      const selectMode = async (mode: ClaudeApprovalMode) => {
        const pid = profileId()
        if (!pid || modeSaving() !== null || activeMode() === mode) return
        const sid = sessionID()
        const dir = directory()
        setActionError(null)
        setModeSaving(mode)
        const key = stateKey(sid, pid)
        const gen = nextGen(key)
        try {
          const next = await getRpc().setMode(
            { sessionID: sid, profileId: pid, mode },
            buildOpts(dir),
          )
          updateSessionState(sid, pid, next, gen)
          if (knownChatDefaults()?.remember) void refreshKnownChatDefaults(dir)
        } catch (err) {
          setActionError(fmtErr(err))
        } finally {
          setModeSaving(null)
        }
      }

      const chromeEnabled = (): boolean => state()?.chrome ?? false
      const codeModeEnabled = (): boolean => state()?.codeModeEnabled ?? knownChatDefaults()?.codeMode ?? true
      const relayedToolCount = (): number => state()?.relayedToolCount ?? 0

      const selectCodeMode = async (enabled: boolean) => {
        const pid = profileId()
        if (!pid || codeModeSaving() !== null || codeModeEnabled() === enabled) return
        const sid = sessionID()
        const dir = directory()
        setActionError(null)
        setCodeModeSaving(enabled)
        const key = stateKey(sid, pid)
        const gen = nextGen(key)
        try {
          const next = await getRpc().setCodeMode({ sessionID: sid, profileId: pid, enabled }, buildOpts(dir))
          updateSessionState(sid, pid, next, gen)
          // With "Remember my last choice" on, this pick is the new default.
          if (knownChatDefaults()?.remember) void refreshKnownChatDefaults(dir)
        } catch (err) {
          setActionError(fmtErr(err))
        } finally {
          setCodeModeSaving(null)
        }
      }

      const handleResetSession = async () => {
        const pid = profileId()
        if (!pid || resetting()) return
        const sid = sessionID()
        const dir = directory()
        setActionError(null)
        setResetting(true)
        const key = stateKey(sid, pid)
        const gen = nextGen(key)
        try {
          const next = await getRpc().resetSession(
            { sessionID: sid, profileId: pid },
            buildOpts(dir),
          )
          updateSessionState(sid, pid, next, gen)
          ctx.toast.show({
            title: `${resolveProfileName(pid, next)} session reset`,
            description: "Next turn will start a fresh Claude Code session.",
            variant: "success",
          })
        } catch (err) {
          setActionError(fmtErr(err))
        } finally {
          setResetting(false)
        }
      }

      const handleStopTask = async (taskId: string) => {
        const pid = profileId()
        if (!pid) return
        setActionError(null)
        try {
          await getRpc().stopBackgroundTask({ sessionID: sessionID(), profileId: pid, taskId }, buildOpts(directory()))
        } catch (err) {
          setActionError(fmtErr(err))
        }
      }

      const handleBackgroundTask = async (taskId: string) => {
        const pid = profileId()
        if (!pid) return
        setActionError(null)
        try {
          await getRpc().backgroundTask({ sessionID: sessionID(), profileId: pid, taskId }, buildOpts(directory()))
        } catch (err) {
          setActionError(fmtErr(err))
        }
      }

      const handleRefreshUsage = () => {
        const pid = profileId()
        if (!pid || usageLoading()) return
        void loadUsage(pid, directory(), true).then(() => {
          if (!ctx.signal.aborted) setNow(Date.now())
        })
      }

      const modeHeadingId = `${uid}-mode`
      const modeHintId = `${uid}-mode-hint`
      const codeModeHintId = `${uid}-codemode-hint`

      return (
        <div class="clm-pop">
          <div class="clm-status" title={statusTitle()}>
            <div class="clm-status-main">
              <span class="clm-dot" data-state={dotState()} aria-hidden="true" />
              <span class="clm-status-text">{profileName()}</span>
            </div>
            <div class="clm-meta-chips">
              <Show when={auth()?.subscriptionType}>
                {(sub) => <span class="clm-chip">{sub()}</span>}
              </Show>
              <span class="clm-chip">{autoCompactChip()}</span>
            </div>
          </div>

          <Show when={profileId()}>
            {(pid) => <ProfileAuthBlock profileId={pid()} directory={directory()} />}
          </Show>

          <Show when={errorText()}>
            {(err) => (
              <div role="alert" class="clm-alert" title={err()}>
                <span class="clm-alert-icon" aria-hidden="true">
                  <ctx.ui.Icon name="circle-exclamation" size="small" />
                </span>
                <span class="clm-alert-body clm-alert-clamp">{err()}</span>
              </div>
            )}
          </Show>

          <Show when={expiryWarning()}>
            {(warn) => (
              <div role="alert" class="clm-alert" data-tone="warning" title={warn()}>
                <span class="clm-alert-icon" aria-hidden="true">
                  <ctx.ui.Icon name="warning" size="small" />
                </span>
                <span class="clm-alert-body clm-alert-clamp">{warn()}</span>
              </div>
            )}
          </Show>

          <div class="clm-sec">
            <div class="clm-sec-head">
              <span id={modeHeadingId} class="clm-sec-title">
                Approval mode
              </span>
            </div>
            <div role="group" aria-labelledby={modeHeadingId} class="clm-mode-grid">
              <For each={MODE_OPTIONS}>
                {(opt) => {
                  const selected = () => activeMode() === opt.id
                  const saving = () => modeSaving() === opt.id
                  return (
                    <button
                      type="button"
                      class="clm-seg-btn"
                      aria-pressed={selected()}
                      aria-describedby={modeHintId}
                      disabled={modeSaving() !== null}
                      onClick={() => void selectMode(opt.id)}
                    >
                      <span>{opt.label}</span>
                      <Show when={!saving()} fallback={<ctx.ui.Loader size="small" />}>
                        <Show when={selected()}>
                          <span class="clm-check-icon" aria-hidden="true">
                            <ctx.ui.Icon name="check-small" size="small" />
                          </span>
                        </Show>
                      </Show>
                    </button>
                  )
                }}
              </For>
            </div>
            <p id={modeHintId} class="clm-hint">
              {activeModeMeta().detail}
            </p>
          </div>

          <div class="clm-sec">
            <div class="clm-switch-group">
              <ctx.ui.Switch
                label={relayedToolCount() > 0 && codeModeEnabled() ? `OpenCode tools (${relayedToolCount()})` : "OpenCode tools"}
                description="Subagents, questions, MCP"
                checked={codeModeEnabled()}
                onChange={(v: boolean) => void selectCodeMode(v)}
                disabled={codeModeSaving() !== null}
              />
            </div>
            <p id={codeModeHintId} class="clm-hint">
              Switching mid-chat costs a small cache rebuild. More in Manage &gt; Settings.
            </p>
            <Show when={chromeEnabled()}>
              <p class="clm-hint clm-chrome-note">
                <ctx.ui.Icon name="check-small" size="small" /> Claude in Chrome: on in this chat
              </p>
            </Show>
          </div>

          <Show when={running().length > 0}>
            <div class="clm-sec">
              <button
                type="button"
                class="clm-sec-head clm-sec-toggle"
                aria-expanded={runningOpen()}
                onClick={() => setRunningOpen(!runningOpen())}
              >
                <span class="clm-sec-title">
                  <span class="clm-caret" data-open={runningOpen()} aria-hidden="true">▸</span> Running now
                </span>
                <span class="clm-sec-title">{runningSummary(running())}</span>
              </button>
              <Show when={runningOpen()}>
              <div class="clm-activity-list">
                <For each={ordered()}>
                  {(item) => (
                    <div class="clm-activity-row">
                      <div class="clm-activity-top">
                        <ctx.ui.Loader size="small" />
                        <span class="clm-activity-label" title={item.description ?? item.label}>
                          {item.kind === "task" ? item.description ?? "Background task" : item.label}
                        </span>
                        <span class="clm-activity-stats">
                          {formatElapsed(clock() - item.startedAt)}
                          {item.tools > 0 ? ` · ${item.tools} ${item.tools === 1 ? "tool" : "tools"}` : ""}
                        </span>
                        <Show when={item.backgroundable}>
                          <button
                            type="button"
                            class="clm-usage-refresh"
                            title={item.kind === "task"
                              ? "Move this command to the background: Claude is free again and the command keeps running"
                              : "Move this subagent to the background: Claude is free again and the subagent keeps working"}
                            onClick={() => void handleBackgroundTask(item.id)}
                          >
                            Background
                          </button>
                        </Show>
                        <Show when={item.stoppable}>
                          <button type="button" class="clm-usage-refresh" title={item.kind === "task" ? "Stop this command" : "Stop this subagent"} onClick={() => void handleStopTask(item.id)}>
                            Stop
                          </button>
                        </Show>
                      </div>
                      <Show when={item.lastAction}>
                        {(action) => (
                          <span class="clm-activity-action clm-mono" title={action()}>
                            {action()}
                          </span>
                        )}
                      </Show>
                    </div>
                  )}
                </For>
              </div>
              </Show>
            </div>
          </Show>

          <div class="clm-sec">
            <div class="clm-sec-head">
              <span class="clm-sec-title">Quota &amp; resets</span>
              <button
                type="button"
                class="clm-usage-refresh"
                disabled={usageLoading()}
                onClick={handleRefreshUsage}
              >
                <Show when={usageLoading()} fallback={<ctx.ui.Icon name="refresh" size="small" />}>
                  <ctx.ui.Loader size="small" />
                </Show>
                <span>Refresh</span>
              </button>
            </div>
            <div class="clm-usage-card">
              <Show
                when={usage()}
                fallback={
                  <p class="clm-hint">
                    {usageLoading() ? "Loading quota..." : "Click Refresh to load quota."}
                  </p>
                }
              >
                {(u) => (
                  <Show
                    when={!u().error && u().buckets.length > 0}
                    fallback={<p class="clm-hint">{u().error ?? "No quota data available."}</p>}
                  >
                    <For each={u().buckets}>
                      {(bucket) => {
                        // Usage, like the pill's circle: the bar fills as the limit is used.
                        const used = Math.max(0, Math.min(100, Math.round(bucket.usedPercent)))
                        const tone = usedBarTone(used)
                        const resetText = formatResetText(bucket.resetLabel)
                        return (
                          <div class="clm-usage-bucket">
                            <div class="clm-usage-row">
                              <span class="clm-usage-label">
                                {bucket.label}
                                <span class="clm-usage-pct">{`${used}% used`}</span>
                              </span>
                              <Show when={resetText}>
                                <span class="clm-usage-reset">{resetText}</span>
                              </Show>
                            </div>
                            <div class="clm-usage-track">
                              <div
                                class="clm-usage-fill"
                                data-tone={tone}
                                style={{ width: `${used}%` }}
                              />
                            </div>
                          </div>
                        )
                      }}
                    </For>
                    <Show when={u().activity.length > 0}>
                      <div class="clm-usage-footer">
                        <For each={u().activity}>
                          {(entry) => <span>{formatActivityEntry(entry)}</span>}
                        </For>
                      </div>
                    </Show>
                  </Show>
                )}
              </Show>
            </div>
          </div>

          <div class="clm-actions">
            <ctx.ui.Button
              size="small"
              variant="neutral"
              icon="reset"
              busy={resetting()}
              class="clm-action-btn"
              onClick={() => void handleResetSession()}
            >
              Reset session
            </ctx.ui.Button>
            <div class="clm-actions-row">
              <ctx.ui.Button
                size="small"
                variant="neutral"
                icon="plus"
                class="clm-action-btn"
                onClick={() => {
                  input.close()
                  openAddProfileDialog()
                }}
              >
                Add profile
              </ctx.ui.Button>
              <ctx.ui.Button
                size="small"
                variant="neutral"
                icon="sliders"
                class="clm-action-btn"
                onClick={() => {
                  input.close()
                  openManageProfilesDialog()
                }}
              >
                Manage
              </ctx.ui.Button>
            </div>
          </div>
        </div>
      )
    }

    /** Highest percent used across a profile's limits, and one hover line per limit. */
    const quotaView = (profileId: string): { readonly percent: number; readonly lines: readonly string[] } | undefined => {
      // Signals are created untracked (like the pill's other signals) but read tracked, so the
      // pill updates when new numbers arrive.
      const [readLive] = untrack(() => getLiveQuotaSignal(profileId))
      const [readUsage] = untrack(() => getUsageSignal(profileId))
      const live = readLive()
      const usage = readUsage()
      // `/usage` data (with the stream's newer numbers overlaid by the server) has every
      // bucket; the stream alone has the session and weekly windows.
      // A snapshot without windows (an allowed SDK shape) carries no numbers: it never hides /usage.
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
      if (live && live.windows.length > 0) {
        return {
          percent: Math.max(...live.windows.map((w) => w.usedPercent)),
          lines: live.windows.map((w) => {
            const name = LIVE_WINDOW_LABELS[w.name] ?? w.name.replace(/_/g, " ")
            const reset = w.resetLabel ? formatResetText(w.resetLabel) : ""
            return `${name}: ${w.usedPercent}% used${reset ? `, ${reset}` : ""}`
          }),
        }
      }
      return undefined
    }
    ctx.add(ComposerPill, {
      id: "controls",
      order: 1000,
      show(input): ComposerPillView | undefined {
        const providerID = input.screen.composer.model()?.providerID
        if (!isMatchedProfile(providerID)) return undefined

        const sessionID = input.session.id
        const directory = input.session.directory
        const [readState] = untrack(() => getSessionSignal(sessionID, providerID))
        const [readAuth] = untrack(() => getAuthSignal(providerID))
        const [readLogin] = untrack(() => getLoginSignal(providerID))
        scheduleInitialFetch(sessionID, providerID, directory)

        const state = readState()
        const auth = readAuth()
        const login = readLogin()
        const activeMode: ClaudeApprovalMode = state?.mode ?? knownChatDefaults()?.mode ?? "auto"
        const profileName = resolveProfileName(providerID, state)
        const needsSignIn = auth?.status === "unauthenticated" || auth?.status === "expired"

        // Running subagents: "3 agents · Auto" (live status; the chat only has start/finish lines).
        const [readActivity] = untrack(() => getActivitySignal(sessionID, providerID))
        untrack(() => fetchActivity(sessionID, providerID, directory))
        // Background commands aren't agents: they count only when no agent runs.
        const summary = pillSummary(readActivity())
        const label = summary ? `${summary} · ${MODE_LABELS[activeMode]}` : MODE_LABELS[activeMode]
        let tone: ComposerPillTone | undefined
        let status = "Standby"
        if (state?.busy) {
          tone = "success"
          status = "Running"
        } else if (login?.active) {
          tone = "warning"
          status = "Signing in..."
        } else if (needsSignIn) {
          tone = "warning"
          status = "Sign in required"
        } else if (state?.lastError) {
          tone = "danger"
          status = "Error"
        } else if (state?.connected) {
          tone = "success"
          status = "Connected"
        }

        // Quota circle (like Claude Desktop): fills with the most-used limit, yellow from 75%,
        // red from 90%; the hover text lists every limit. Without data yet: the plain icon.
        const baseTitle = `${profileName} — ${status}`
        const quota = quotaView(providerID)
        if (!quota) {
          return { icon: "brain", label, title: baseTitle, tone }
        }
        const step = Math.min(100, Math.max(0, Math.round(quota.percent / QUOTA_STEP) * QUOTA_STEP))
        const quotaTone: ComposerPillTone | undefined =
          quota.percent >= 90 ? "danger" : quota.percent >= 75 ? "warning" : undefined
        return {
          icon: (ctx.icons as Readonly<Record<string, NonNullable<ComposerPillView["icon"]>>>)[`quota${step}`] ?? "brain",
          // From 75% the number is in the pill itself: "82% · Auto" (pills have no hover text).
          label: quota.percent >= 75 ? `${Math.round(quota.percent)}% · ${label}` : label,
          title: `${baseTitle}\n${quota.lines.join("\n")}`,
          tone: quotaTone ?? tone,
        }
      },      menu: (input) => ClaudeControlsPopover(input),
    })

    const resolveTargetProfileId = async (directory?: string): Promise<string | undefined> => {
      const composerProvider = ctx.screen.current()?.composer.model()?.providerID
      if (isMatchedProfile(composerProvider)) return composerProvider

      const list = (await ensureProfilesLoaded(directory)) ?? profiles() ?? []
      if (list.length === 0) return undefined
      if (list.length === 1) return list[0].id

      return runWithOwner(pluginOwner, () =>
        ctx.dialogs.select({
          title: "Claude Multiuser: Select Profile",
          options: list.map((p) => ({
            title: p.name,
            description: p.configDir,
            value: p.id,
          })),
        }),
      )
    }

    ctx.add(
      Command,
      (): Command => ({
        id: "add-profile",
        title: "Claude Multiuser: Add Profile",
        description: "Create and sign in to an isolated Claude Code profile",
        keywords: "claude profile account login add new setup",
        section: "model",
        slash: { name: "claude-add-profile", arguments: true },
        run: (input) => {
          const initialName = typeof input === "string" ? input.trim() : ""
          openAddProfileDialog(initialName || undefined)
        },
      }),
    )

    ctx.add(
      Command,
      (): Command => ({
        id: "profiles",
        title: "Claude Multiuser: Manage Profiles",
        description: "View, switch, sign in, or remove Claude Code profiles",
        keywords: "claude profiles accounts manage login remove",
        section: "model",
        slash: { name: "claude-profiles" },
        run: () => {
          openManageProfilesDialog()
        },
      }),
    )

    ctx.add(
      Command,
      (): Command => ({
        id: "reset",
        title: "Claude Multiuser: Reset Session",
        section: "session",
        slash: { name: "claude-reset" },
        run: async () => {
          const target = currentSessionTarget()
          if (!target) {
            ctx.toast.show({ title: "No active session to reset", variant: "default" })
            return
          }
          const profileId = await resolveTargetProfileId(target.directory)
          if (!profileId) return

          const key = stateKey(target.sessionID, profileId)
          const gen = nextGen(key)
          try {
            const next = await getRpc().resetSession(
              { sessionID: target.sessionID, profileId },
              buildOpts(target.directory),
            )
            updateSessionState(target.sessionID, profileId, next, gen)
            ctx.toast.show({
              title: `${resolveProfileName(profileId, next)} session reset`,
              variant: "success",
            })
          } catch (err) {
            ctx.toast.show({
              title: "Failed to reset Claude session",
              description: fmtErr(err),
              variant: "error",
            })
          }
        },
      }),
    )

    ctx.add(
      Command,
      (): Command => ({
        id: "usage",
        title: "Claude Multiuser: Show Quota & Resets",
        section: "session",
        slash: { name: "claude-usage" },
        run: async () => {
          const target = currentSessionTarget()
          const profileId = await resolveTargetProfileId(target?.directory)
          if (!profileId) {
            ctx.toast.show({ title: "No Claude profile selected", variant: "default" })
            return
          }

          const profileName = resolveProfileName(profileId, undefined)
          const loadingToast = ctx.toast.show({
            title: `Fetching ${profileName} quota...`,
            variant: "loading",
            persistent: true,
          })

          try {
            const summary = await loadUsage(profileId, target?.directory, true)
            if (!summary || ctx.signal.aborted) return
            ctx.toast.show({
              title: summary.error ? `${profileName} quota error` : `${profileName} Quota & Resets`,
              description: fmtUsageToastBody(summary),
              variant: summary.error ? "error" : "default",
              duration: 10_000,
            })
          } catch (err) {
            ctx.toast.show({
              title: `${profileName} quota error`,
              description: fmtErr(err),
              variant: "error",
            })
          } finally {
            loadingToast.dismiss()
          }
        },
      }),
    )

    ctx.add(
      Command,
      (): Command => ({
        id: "refresh-models",
        title: "Claude Multiuser: Refresh Models",
        section: "model",
        slash: { name: "claude-refresh-models" },
        run: async () => {
          const loadingToast = ctx.toast.show({ title: "Refreshing Claude models...", variant: "loading", persistent: true })
          try {
            const { profiles } = await getRpc().refreshModels({}, buildOpts(currentSessionTarget()?.directory))
            if (ctx.signal.aborted) return
            ctx.toast.show({
              title: profiles.some((p) => !p.updated) ? "Some Claude models weren't refreshed" : "Claude models refreshed",
              description: fmtModelsToastBody(profiles),
              variant: "default",
              duration: 10_000,
            })
          } catch (err) {
            ctx.toast.show({ title: "Couldn't refresh the models", description: fmtErr(err), variant: "error" })
          } finally {
            loadingToast.dismiss()
          }
        },
      }),
    )

    return () => {
      for (const unsub of eventUnsubs) {
        try {
          unsub()
        } catch {}
      }
      for (const toast of activeLoginToasts.values()) {
        try {
          toast.dismiss()
        } catch {}
      }
      activeLoginToasts.clear()
      localLoginPromises.clear()
      sessionSignals.clear()
      loaded.clear()
      inFlight.clear()
      failedAt.clear()
      requestGen.clear()
      appliedGen.clear()
      fetchStatePromises.clear()
      usageSignals.clear()
      usageLoadingSignals.clear()
      usagePromises.clear()
      authSignals.clear()
      authCheckingSignals.clear()
      authLoaded.clear()
      authInFlight.clear()
      authFailedAt.clear()
      loginSignals.clear()
    }
  },
})
