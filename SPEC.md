# OpenCode Multiuser Claude Plugin — Technical Specification

## Goal
Provide a native OpenCode 2.4+ plugin for running **multiple isolated Claude Code CLI subscriptions** (e.g., `claude`, `claude1`, `claude2`) side by side inside OpenCode Desktop, CLI, and OpenCode Mobile—with zero automatic cross-account fallback, zero Windows console popups, persistent session resumption (prompt caching), and a custom GUI popover featuring live **Quota & Resets** cards backed by `claude -p /usage --output-format json`.

---

## 1. Architecture Overview

- **SDK:** `@opencode/plugin` (OpenCode 2.4+ Promise API) + `@opencode/plugin/gui` (SolidJS GUI bundle compiled via Vite to `dist/gui-experimental.cjs`) + `@opencode/plugin/rpc`.
- **Execution:** Spawns the unmodified official `claude` binary directly via `node:child_process.spawn("claude", ..., { windowsHide: true })` (100% compliant; never scrapes OAuth tokens).
- **Strict Account Isolation:**
  - Each configured profile registers its own distinct OpenCode provider ID (e.g., `claude1`, `claude2`) via `ctx.provider.transform(...)`, alongside OpenCode's built-in `claude-agent` (Profile 0 / `~/.claude`).
  - Each spawned child process receives:
    - `CLAUDE_CONFIG_DIR`: profile-specific folder (e.g., `~/.claude1`)
    - `CLAUDE_CODE_AUTO_COMPACT_WINDOW`: `"400000"` (configurable per profile)
    - `DISABLE_TELEMETRY`: `"1"`
    - `DISABLE_ERROR_REPORTING`: `"1"`
    - `ANTHROPIC_API_KEY`: explicitly **deleted** from child `env` so subscription auth is always used.
- **Streaming & Prompt Caching:**
  - Uses `-p <prompt> --output-format stream-json --verbose --include-partial-messages --model <modelID> --effort <variant> --permission-mode <plan|acceptEdits>`.
  - Persists `openCodeSessionID -> claudeSessionId` in `<CLAUDE_CONFIG_DIR>/opencode-sessions.json` and passes `--resume <claudeSessionId>` on follow-up turns to reuse prompt cache.

---

## 2. Live Quota & Resets Integration (`claude -p /usage --output-format json`)

### Verified CLI Command
```powershell
$env:CLAUDE_CONFIG_DIR = "$HOME\.claude1"
claude -p /usage --output-format json
```
- **Cost:** `0` tokens (`num_turns: 0`, `total_cost_usd: 0`, `local_command: "usage"`).
- **Latency:** ~4–7 seconds per cold invocation; cache for **60 seconds** per profile in memory with in-flight deduplication and a manual `force: true` refresh option.

### Verified Output Shape
```json
{
  "is_error": false,
  "local_command": "usage",
  "subtype": "success",
  "result": "You are currently using your subscription to power your Claude Code usage\n\nCurrent session: 74% used · resets Dec 2, 3:39am (Europe/Rome)\nCurrent week (all models): 12% used · resets Dec 8, 3:59pm (Europe/Rome)\nCurrent week (Fable): 0% used · resets Dec 8, 3:59pm (Europe/Rome)\n\nWhat's contributing to your usage?\n...\nLast 24h · 2337 requests · 29 sessions\n...\nLast 7d · 15273 requests · 178 sessions\n...",
  "credential_expires_at": "2026-12-31T13:55:23.099Z"
}
```

### Parser Specification (`src/usage.ts`)
Parse `parsed.result` into structured `ClaudeUsageSummary`:
1. **Quota buckets** — match each line with:
   ```ts
   /^(.+?):\s*(\d+)%\s*used\s*·\s*resets\s*(.+)$/gm
   ```
   Extracts:
   - `label`: `"Current session"` | `"Current week (all models)"` | `"Current week (Fable)"`
   - `usedPercent`: `0..100`
   - `remainingPercent`: `100 - usedPercent`
   - `resetLabel`: `"Dec 2, 3:39am (Europe/Rome)"` (displayed cleanly as `resets Dec 2, 3:39am`, stripping redundant timezone suffix when it matches local TZ)
2. **Activity summary (optional footer)** — match:
   ```ts
   /^Last (24h|7d)\s*·\s*(\d+)\s*requests\s*·\s*(\d+)\s*sessions$/gm
   ```
3. **Credential expiry** — surface `parsed.credential_expires_at` if within 7 days as a subtle warning banner.

---

## 3. Custom GUI Popover Specification (`src/gui.tsx`)

Follows the exact `ComposerPill` + `AcpControlsPopover` pattern from `opencode-antigravity-acp`:

### Composer Pill
- Shown whenever the active composer model belongs to a registered Claude profile provider (`claude1`, `claude2`, etc.).
- `order: 1000`
- **Label:** Profile + mode (e.g., `Claude 1 · Accept edits` or compact `Accept edits` / `Plan`) with status-colored icon (`tone`: `"success"` active, `"warning"` >85% session used, `"danger"` rate-limited/error).
- **Tooltip (`title`):** `"Claude 1 — 26% session left · resets Dec 2, 3:39am"`.

### Popover Sections
1. **Header Bar:**
   - Status dot + active profile label (`Claude 1 (~/.claude1)`) + `400k` autocompact chip.
2. **Quota & Resets Card:**
   - Header: `Quota & resets` + `Refresh` button (`getUsage({ profile, force: true })`).
   - Progress bar per bucket (`Session`, `Week (all models)`, `Week (Fable)`):
     - Shows `% left` (or `% used`) + exact reset timestamp (`resets Dec 2, 3:39am`).
     - Color-coded bar: green (> 40% left), amber (15–40% left), red (< 15% left).
   - Compact footer line: `24h: 2,337 req · 29 sessions` (when present).
3. **Approval Mode Toggle:**
   - `Accept edits` (`--permission-mode acceptEdits`) vs. `Plan` (`--permission-mode plan`).
4. **Session Actions:**
   - `Reset session` button (clears stored `--resume` ID for the current OpenCode thread so the next turn starts fresh).
5. **Slash Commands:**
   - `/claude-usage` — fetches fresh quota for the active Claude profile and shows a summary toast.
   - `/claude-reset` — resets the underlying Claude CLI session for the active thread.

---

## 4. Planned Repository Layout (`D:\coding\claude_opencode_multiuser`)

```text
claude_opencode_multiuser/
├── package.json              # exports "." -> ./src/index.ts, "./gui-experimental" -> ./dist/gui-experimental.cjs
├── vite.config.ts            # SolidJS GUI bundle build
├── tsconfig.json
├── SPEC.md                   # This specification
├── src/
│   ├── index.ts              # Multi-profile v2 plugin entrypoint + RPC registration
│   ├── claude1-provider.ts   # Existing working single-profile prototype (to be generalized)
│   ├── usage.ts              # `claude -p /usage --output-format json` runner, parser & 60s cache
│   ├── rpc.ts                # Typed RPC definitions (getState, setMode, resetSession, getUsage)
│   └── gui.tsx               # ComposerPill + Quota & Resets popover + slash commands
├── mcp/
│   └── claude-delegate.mjs   # Optional MCP subagent delegation tool (also works from Android)
└── test/
    ├── provider.test.ts
    └── usage.test.ts
```
