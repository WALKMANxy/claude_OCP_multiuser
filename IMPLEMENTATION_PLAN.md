# Cross-Platform Multi-Profile Setup — Implementation Plan (`claude_opencode_multiuser`)

**Scope:** Automated setup, authentication, and lifecycle management for **additional** Claude Code CLI profiles (`claude1`, `claude2`, `claude-work`, ...) across **Windows, Linux, and macOS** (including headless Linux VPS over SSH). Built-in `claude-agent` and `~/.claude` are **never** touched.

---

## 1. Architecture & Data Flow

- **Single source of truth:** `~/.config/opencode/claude-multiuser.json` (respecting `OPENCODE_CONFIG_DIR` and `XDG_CONFIG_HOME` across Windows, macOS, and Linux).
- **Live sync:** Changes made via either the OpenCode Desktop GUI or the CLI helper (`fs.watch` on the registry parent directory) trigger dynamic hook registration/disposal + `ctx.provider.reload()`—new profiles appear in the model selector with **zero restart**.

---

## 2. Phase 1 — Profile Registry & Validation (`src/registry.ts`)

- **Path resolution (`resolveRegistryPath`):**
  1. Explicit `registryPath` override → `OPENCODE_CONFIG_DIR` → absolute `XDG_CONFIG_HOME/opencode` → `~/.config/opencode/claude-multiuser.json`.
  2. Test-safe isolation when `homeDir` is injected without `env`.
- **Schema (`version: 1`):**
  - `profiles[]`: `{ id, name?, configDir, autoCompactWindow?, source?, createdAt?, updatedAt? }` (stores `~/.claude-<slug>` portably when inside `HOME`).
  - `disabledIds[]`: suppresses auto-discovered `~/.claudeN` profiles when removed without deleting their folder on disk.
  - `claudePath?`, `defaultAutoCompactWindow?`.
- **Strict guardrails:**
  - Valid slug: `/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/` (2–48 chars).
  - Always reject `"claude"`, `"claude-agent"`, built-in OpenCode provider IDs, `~/.claude` (including symlink/realpath and Windows case-insensitive checks), `HOME`, `/`, `tmpdir()`, OpenCode config dir, and overlapping parent/child profile directories.
- **3-tier deterministic merge precedence:**
  1. `opencode.jsonc` plugin `options.profiles` (highest; marked immutable/non-removable in GUI)
  2. `claude-multiuser.json` registry entries
  3. `~/.claudeN` auto-discovery (only when `options.profiles` is empty; skips `disabledIds`; synthesizes default `claude1` on fresh install)
- **Safe writes:** In-process mutex + lockfile (`O_CREAT | O_EXCL`), atomic temp-file + `fsync` + `rename` (with Windows `EPERM`/`EBUSY` retry), `0o600` file / `0o700` dir on POSIX (no POSIX mode assertions on Windows).

---

## 3. Phase 2 — Cross-Platform Binary & Auth Orchestration (`src/claude-binary.ts`, `src/auth.ts`)

### A. Cross-Platform `claude` Binary Resolution (`src/claude-binary.ts`)
- **Explicit override:** `options.claudePath` → `CLAUDE_CODE_BIN`.
- **Windows (`win32`):**
  - Scans `PATH` (case-insensitive) respecting `PATHEXT` (`claude.exe` wins over `claude.cmd`), plus fallback locations (`~/.local/bin/claude.exe`, WinGet Links, `%LOCALAPPDATA%\Programs\claude`, `%APPDATA%\npm\claude.cmd`, Scoop shims).
  - **`.cmd` shim handling without `EINVAL`:** Unwraps npm `claude.cmd` shims to `[node.exe, cli.js]` with `shell: false, windowsHide: true` (never using `OpenCode.exe`/`bun.exe` as Node); falls back to `ComSpec /d /s /c` with `windowsVerbatimArguments: true` only for custom non-npm `.cmd` wrappers.
- **macOS (`darwin`) & Linux (`linux`):**
  - Scans `PATH` for executable (`mode & 0o111`) plus standard GUI/systemd fallback paths (`~/.local/bin/claude`, `/opt/homebrew/bin/claude`, `/usr/local/bin/claude`, `/usr/bin/claude`, `~/.claude/local/claude`, `~/.npm-global/bin/claude`, Volta/asdf/Snap).
- Preserves `"claude"` fallback when tests inject mocked `spawnFn`.

### B. Auth Isolation & Login Flows (`src/auth.ts`)
- **Env builder (`buildClaudeAuthEnv`):** Case-insensitively strips `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`, `CLAUDE_CODE_OAUTH_TOKEN`, `CLAUDE_CONFIG_DIR`, `DISABLE_TELEMETRY`, `DISABLE_ERROR_REPORTING`; sets `CLAUDE_CONFIG_DIR`, `DISABLE_TELEMETRY=1`, `DISABLE_ERROR_REPORTING=1`.
- **`getAuthStatus(profile)`:** Fast-paths non-existent `configDir` as unauthenticated without spawning; otherwise runs `claude auth status --json` (`windowsHide: true`, 10s timeout, 30s cache / `force` refresh).
- **`loginProfile` / `AuthLoginManager`:**
  - Runs `claude auth login --claudeai` (plus optional `--email` / `--sso`) with 180s timeout and cancellation (`taskkill /PID ... /T /F` with `windowsHide: true` on Windows; `SIGTERM`→`SIGKILL` on POSIX).
  - **Desktop & Headless/SSH resilience:** Streams stdout/stderr (ANSI-stripped) to detect OAuth URL (`awaiting_browser` → GUI shows clickable **Open link** + **Copy** fallback) and paste-code prompts (`awaiting_code` → `submitLoginCode` writes to stdin). On POSIX headless/non-TTY where Ink rejects raw mode, attempts PTY wrapper (`script`) or transitions cleanly to `tty_required` with the exact copyable terminal command (`claude-multiuser login <id>`).
  - Always runs `getAuthStatus` after exit `0`, invalidates usage cache, and triggers `ctx.provider.reload()`.

---

## 4. Phase 3 — Dynamic Runtime Hot-Reload & RPC (`src/rpc.ts`, `src/index.ts`)

- **New RPC methods on `ClaudeMultiuserRpc`** (keeping all 5 existing methods backwards-compatible):
  - `addProfile({ name, id?, configDir?, autoCompactWindow? })`
  - `removeProfile({ profileId, deleteConfigDir?, logout? })` (`deleteConfigDir` defaults to `false`)
  - `getAuthStatus({ profileId?, force? })`
  - `loginProfile` / `startLogin`, `submitLoginCode`, `cancelLogin`
- **New SSE RPC events:** `profilesChanged`, `loginProgress`, `authChanged`.
- **Dynamic lifecycle in `src/index.ts`:**
  - Serialized `syncRuntimeProfiles()` registers/disposes per-profile `aisdk` + `session` hook `Registration` handles **before** calling `ctx.provider.reload()`, bumps per-profile generation marker to bust OpenCode's `LanguageModelV3` cache, and emits `profilesChanged`.
  - Watches `dirname(registryPath)` via debounced `fs.watch` so CLI `add`/`remove` updates running OpenCode Desktop live.

---

## 5. Phase 4 — In-App GUI Setup Flows (`src/gui.tsx`)

- **Dialog lifetime safety:** Capture `const pluginOwner = getOwner()` in `setup(ctx)` and open all modals via `runWithOwner(pluginOwner, () => ctx.dialogs.open(...))` so closing the popover never kills an open modal.
- **Universal Slash Commands (work from any session, including Codex or built-in `claude-agent`):**
  - `/claude-add-profile [name]` → opens **Add Claude Profile** `<ctx.ui.Dialog>` with Display Name, auto-slugged Profile ID (live duplicate/reserved validation), Config Folder preview + `ctx.desktop?.pick({ directory: true })` folder picker, `"Sign in in browser"` switch (default on), and `"Select in current composer"` switch (default on).
  - `/claude-profiles` → opens **Manage Claude Profiles** `<ctx.ui.Dialog>` listing every profile, its config dir (with `ctx.desktop?.reveal` folder button), live auth badge (`Signed in` / `Not signed in` / `Expired`), and per-row **Use**, **Sign in / Re-auth**, and **Remove** actions.
- **Inline Sign-In inside `ClaudeControlsPopover`:**
  - Shows a warning banner + **Sign in** button when a profile is unauthenticated/expired, switching to an inline spinner + **Open link** / **Copy** / **Cancel** controls during OAuth, paired with a persistent loading toast.
  - On `ComposerPill`, sets `tone: "warning"` and tooltip `"<Profile> — Sign in required"` when unauthenticated.
- **Safe Removal Confirmation Dialog:**
  - Custom `<ctx.ui.Dialog>` with **Cancel** autofocused and an opt-in switch (`default: false`): *"Also delete profile folder on disk"*.
- **Error formatting:** Update `fmtErr(e)` to read `.message` on plain RPC error objects (`{ type, message, data }`).

---

## 6. Phase 5 — Bundled Cross-Platform CLI (`bin/cli.mjs`, `src/cli.ts`)

- Exposed via `"bin": { "claude-multiuser": "./bin/cli.mjs" }` (LF line endings enforced via `.gitattributes`, `#!/usr/bin/env node`, bundled to `dist/cli.mjs` in `npm run build` so it runs on plain Node.js ≥20 with zero external deps).
- **Subcommands:** `add`, `login`, `list`, `status`, `remove`, `shim` (`.cmd` on Windows; `0o755` `#!/bin/sh` wrapper on macOS/Linux).

---

## 7. Phase 6 — Cross-Platform Verification & Tests

- `test/registry.test.ts` — Windows/macOS/Linux path resolution, `XDG_CONFIG_HOME`, slug/`~/.claude` guardrails, 3-tier merge, `disabledIds`, atomic writes.
- `test/binary.test.ts` — `win32`/`darwin`/`linux` discovery, npm `.cmd` unwrapping vs custom batch fallback, live `win32` `.cmd` smoke test.
- `test/auth.test.ts` — case-insensitive env scrubbing, `getAuthStatus`, `AuthLoginManager` URL/code/Ink-TTY/cancel/timeout flows.
- `test/plugin-reload.test.ts` — dynamic `addProfile`/`removeProfile`, hook lifecycle, `ctx.provider.reload()`, SSE events.
- `test/cli.test.ts` — `runCli` + real `node bin/cli.mjs` subprocess smoke tests, shim generation, LF shebang verification.
