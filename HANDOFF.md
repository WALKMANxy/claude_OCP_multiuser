# Handoff — `claude_OCP_multiuser` (`dev` branch)

## 1. Current Work Completed

This repository implements an OpenCode 2.4+ native multiuser plugin + cross-platform CLI for managing **additional** isolated Claude Code CLI subscriptions (`claude1`, `claude2`, `claude-work`, ...) across **Windows, macOS, and Linux** (including headless VPS over SSH). Built-in `claude-agent` and `~/.claude` are strictly untouched.

### Implemented Modules
- **Profile Registry (`src/registry.ts`):**
  - Persists profiles in `~/.config/opencode/claude-multiuser.json` (respecting `OPENCODE_CONFIG_DIR` and absolute `XDG_CONFIG_HOME`).
  - Deterministic 3-tier merge precedence: `opencode.jsonc` plugin options > `claude-multiuser.json` > `~/.claudeN` auto-discovery (with `disabledIds` suppression and default `claude1` synthesis).
  - Strict guardrails rejecting `"claude"`, `"claude-agent"`, built-in OpenCode provider IDs, `~/.claude` (including symlinks & Windows case-insensitive paths), `HOME`, `/`, `tmpdir()`, and overlapping directories.
  - Atomic writes (`O_CREAT | O_EXCL` lockfile + temp/fsync/rename with Windows retry, `0o600`/`0o700` on POSIX).
- **Cross-Platform Binary Resolver (`src/claude-binary.ts`):**
  - Resolves `claude` across `win32` (`PATH`/`PATHEXT`, WinGet, `.local/bin`, Scoop, npm), `darwin` (Homebrew, `.local/bin`), and `linux`.
  - Unwraps Windows npm `claude.cmd` shims directly to `[node.exe, cli.js]` with `shell: false, windowsHide: true` (avoiding Node `EINVAL` and never using `OpenCode.exe`/`bun.exe`), with `ComSpec` fallback for custom `.cmd` wrappers.
- **Auth Orchestration (`src/auth.ts`):**
  - Case-insensitively scrubs `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`, and `CLAUDE_CODE_OAUTH_TOKEN` while isolating `CLAUDE_CONFIG_DIR`.
  - `getProfileAuthStatus` (`claude auth status --json`, fast-paths missing `configDir`, 30s cache) + `AuthLoginManager` (`claude auth login --claudeai`, ANSI-stripped OAuth URL extraction, paste-code stdin submission, POSIX `script` PTY fallback / `tty_required` guidance, `noBrowser` support, cancellation & 180s timeout).
- **Streaming Bridge, Quota & Hot-Reload (`src/claude-bridge.ts`, `src/usage.ts`, `src/rpc.ts`, `src/index.ts`):**
  - Native `LanguageModelV3` streaming (`--output-format stream-json --verbose --include-partial-messages`), effort variants (`medium`, `low`, `high`, `xhigh`, `max`), `CLAUDE_CODE_AUTO_COMPACT_WINDOW=400000`, persistent `--resume` prompt caching (`<configDir>/opencode-sessions.json`), cross-model plain-text handoff, and safe stream cancellation/teardown (`taskkill /T /F` with `windowsHide: true` on Windows).
  - Live **Quota & Resets** (`claude -p /usage --output-format json`, 60s TTL cache per profile + `.invalidate()`).
  - Dynamic `addProfile`, `removeProfile`, `getAuthStatus`, `loginProfile`, `submitLoginCode`, `cancelLogin` RPCs + SSE events (`profilesChanged`, `loginProgress`, `authChanged`), dynamic hook registration/disposal before `ctx.provider.reload()`, and debounced `fs.watch` on the registry folder.
- **Custom OpenCode Desktop GUI (`src/gui.tsx` → `dist/gui-experimental.cjs`):**
  - Compact `ComposerPill` (`order: 1000`, status-colored icon + title-case mode).
  - Popover with status dot + `400k` chip, inline **Sign in** / OAuth progress banner, 2×2 **Approval mode** selector (`Auto`, `Accept edits`, `Ask`, `Plan`), **Quota & resets** card with progress bars + Refresh, and **Reset session** button.
  - Universal slash commands: `/claude-add-profile [name]`, `/claude-profiles`, `/claude-usage`, `/claude-reset`.
- **Bundled Cross-Platform CLI (`src/cli.ts`, `bin/cli.mjs` → `dist/cli.mjs`):**
  - Zero-dependency Node.js CLI (`add`, `login`, `list`, `status`, `remove`, `shim`), LF shebang enforced via `.gitattributes`, Windows `.cmd` and POSIX `0o755` `#!/bin/sh` shims with marker protection.

### Automated Verification Status (Windows 11)
- `npm run typecheck` (`tsc --noEmit`): **0 errors**
- `npm run build`: **Passed** (`dist/gui-experimental.cjs` 64.18 kB, `dist/cli.mjs` 138.36 kB)
- `bun test` (Bun v1.4.4): **60 pass, 0 fail** (600 assertions across 7 test suites: `auth`, `binary`, `cli`, `plugin-reload`, `provider`, `registry`, `usage`)

---

## 2. Needed Manual & Integration Testing

### A. OpenCode Desktop Live GUI Flows (Windows 11)
- [ ] Run `/claude-add-profile Work` from a non-Claude session (e.g., Codex or AGY): verify modal opens, auto-slugs to `claude-work` (`~/.claude-work`), creates profile, runs browser OAuth, hot-reloads provider without restarting OpenCode, and switches composer model immediately.
- [ ] Open the `ComposerPill` popover on `claude1` and `claude-work`: verify **Quota & resets** card renders `Current session`, `Current week (all models)`, `Current week (Fable)` progress bars + reset times, and **Refresh** updates live.
- [ ] Test switching **Approval mode** (`Accept edits` ↔ `Plan` ↔ `Auto` ↔ `Ask`) and verify `--permission-mode` behaves as expected (note: `Ask` maps to `manual` in Claude Code 2.1.333).
- [ ] Test **Reset session** and `/claude-reset` mid-thread, and verify multi-turn `--resume` preserves prompt cache without console windows popping up.
- [ ] Open `/claude-profiles`: test **Reveal folder**, **Use**, **Re-auth**, and **Remove** (verify default keeps folder on disk and `disabledIds` prevents re-appearance; verify toggling *"Also delete profile folder on disk"* shows red warning and removes directory).
- [ ] Test **CLI → GUI live hot-reload**: run `node bin/cli.mjs add test2 --no-login` in a terminal while OpenCode Desktop is open and confirm `claude-test2` appears in the model picker automatically.

### B. CLI & Shim Flows
- [ ] Run `node bin/cli.mjs list`, `node bin/cli.mjs status --usage`, and `node bin/cli.mjs shim claude1` on Windows; verify `claude-claude1.cmd` runs cleanly with spaces & quoted prompts (`-p "hello world"`).
- [ ] Verify `node bin/cli.mjs add claude` and `node bin/cli.mjs remove claude-agent` exit with code `2` and never touch `~/.claude`.

### C. Cross-Platform Verification (macOS & Linux / Headless VPS)
- [ ] **macOS:** Verify Finder/Dock GUI launch discovers `/opt/homebrew/bin/claude` / `~/.local/bin/claude`, `0o755` POSIX shim runs cleanly, and `0o600`/`0o700` permissions are set on registry/profile dirs.
- [ ] **Linux / Headless SSH:** Test `node bin/cli.mjs login <id> --no-browser` over SSH (copy OAuth URL + paste verification code) and verify `bun test` passes on Linux CI.

---

## 3. Install & Usage Instructions

### Prerequisites
- **OpenCode 2** (v2.4+)
- **Claude Code CLI** (`claude` v2.1+) installed on `PATH`
- **Node.js 20+** (for building and running the bundled CLI)

### Install Locally in OpenCode 2
1. Clone the repo and switch to `dev`:
   ```bash
   git clone -b dev https://github.com/WALKMANxy/claude_OCP_multiuser.git
   cd claude_OCP_multiuser
   npm install
   npm run build
   ```
2. Add the plugin to `~/.config/opencode/opencode.jsonc`:
   ```jsonc
   {
     "$schema": "https://opencode.ai/config.json",
     "plugins": [
       "file:///D:/coding/claude_opencode_multiuser"
     ]
   }
   ```
   *(On macOS/Linux use `"file:///path/to/claude_OCP_multiuser"`.)*
3. Restart OpenCode's background service and reopen OpenCode Desktop:
   ```powershell
   # Windows (bundled OpenCode Desktop CLI)
   $oc = (Get-ChildItem "$env:APPDATA\ai.opencode.desktop\cli\*\*.exe" | Select-Object -First 1).FullName
   & $oc service restart
   ```
   ```bash
   # macOS / Linux
   opencode service restart
   ```
4. Add and sign in to additional profiles via `/claude-add-profile` in OpenCode Desktop, or via the bundled CLI:
   ```bash
   node bin/cli.mjs add work --login --shim
   node bin/cli.mjs status --usage
   ```

### Development Commands
```bash
npm run typecheck   # tsc --noEmit
npm run build       # builds dist/gui-experimental.cjs + dist/cli.mjs
bun test            # runs all 7 test suites (60 tests)
```
