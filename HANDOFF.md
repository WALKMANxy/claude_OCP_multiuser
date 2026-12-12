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
  - Case-insensitively scrubs `CLAUDE_FOREIGN_AUTH_ENV_KEYS` (`src/claude-binary.ts`: API keys, auth/OAuth tokens, `ANTHROPIC_BASE_URL`, custom headers, Bedrock/Vertex/Foundry switches) while isolating `CLAUDE_CONFIG_DIR`; the same list is used for `/usage`, sign-in and both terminal shims.
  - The prompt goes to `claude -p` over stdin, never on the command line (process listings, the Windows length limit, and cmd.exe parsing through a `.cmd` wrapper, which now refuses arguments containing `"`, `%`, `!` or newlines).
  - `getProfileAuthStatus` (`claude auth status --json`, fast-paths missing `configDir`, 30s cache) + `AuthLoginManager` (`claude auth login --claudeai`, ANSI-stripped OAuth URL extraction, paste-code stdin submission, POSIX `script` PTY fallback / `tty_required` guidance, `noBrowser` support, cancellation & 180s timeout).
- **Streaming Bridge, Quota & Hot-Reload (`src/claude-bridge.ts`, `src/usage.ts`, `src/rpc.ts`, `src/index.ts`):**
  - Native `LanguageModelV3` streaming (`--output-format stream-json --verbose --include-partial-messages`), effort variants (`medium`, `low`, `high`, `xhigh`, `max`), `CLAUDE_CODE_AUTO_COMPACT_WINDOW=400000`, persistent `--resume` prompt caching (`<configDir>/opencode-sessions.json`), cross-model plain-text handoff, and safe stream cancellation/teardown (`taskkill /T /F` with `windowsHide: true` on Windows).
  - Live **Quota & Resets** (`claude -p /usage --output-format json`, 60s TTL cache per profile + `.invalidate()`), overlaid with the `rate_limit_event` data Claude Code reports on every turn (session and weekly bars update during turns without a `/usage` run; a `usageChanged` RPC event carries it to the GUI; `getLiveQuota` restores it after a GUI reload). A rejected limit ends the turn with a local message naming the limit and its reset time.
  - Dynamic `addProfile`, `removeProfile`, `getAuthStatus`, `loginProfile`, `submitLoginCode`, `cancelLogin`, `setMode`, `setChrome` RPCs + SSE events (`profilesChanged`, `loginProgress`, `authChanged`), dynamic hook registration/disposal before `ctx.provider.reload()`, and debounced `fs.watch` on the registry folder.
  - New sessions default to `auto` (`bypassPermissions`); `plan` is applied automatically for OpenCode's plan agent unless a mode was picked. In `Ask` (`manual`) and `Accept edits`, Claude Code's approval requests (`--permission-prompt-tool mcp__oc__approve`, a relay tool offered only in those modes) show OpenCode's permission prompt via the plugin API's `permission.assert`, under Claude's own actions (`claude.execute`, `claude.edit`, `claude.read`, `claude.fetch`, `claude.search`, `claude.<tool>`, like Antigravity's `antigravity.*`): OpenCode prompts by default, remembers "Always", and the user can add rules for them. A plain Reject stops the turn; a rejection with feedback goes back to Claude; a cancelled request withdraws its prompt.
- **Stream Translation (`src/stream-translator.ts`):**
  - `ClaudeStreamTranslator` turns Claude Code `stream-json` into AI SDK parts: main-thread `tool_use` blocks become provider-executed `tool-input-*` / `tool-call` / `tool-result` parts (rendered by OpenCode as completed tool cards, never executed locally); subagent messages (`parent_tool_use_id`) and `task_started` / `task_progress` / `task_notification` events become one start and one finish reasoning line per subagent or background task (queued while a text block streams so replies are never split); everything in between only updates the translator's `activity`, which the bridge sends to the GUI as `activityChanged` (at most once a second per chat; `getActivity` for a GUI opened mid-run) for the pill count and the popover's Running now list. Thinking blocks with no visible text emit no reasoning part.
  - Handles results that arrive before `content_block_stop`, inputs abandoned by a restarted message, partial inputs of interrupted calls, and labels non-agent background tasks (e.g. shell) separately.
  - Tracks the last main-thread API call's usage: that call's input is the real context size (Claude Code's `result.usage` sums every call of a turn).
- **Turn Handling, Quota & Sessions (`src/claude-bridge.ts`, `src/session-host.ts`, `src/bridge-shared.ts`, `src/index.ts`):**
  - Turns end when the CLI exits, not at the first `result` line (Claude Code re-runs the main agent after background subagents); a 15s grace timer ends and kills a CLI that stays alive after its result.
  - Compaction is answered in OpenCode's `compaction` hook (`result.summary`, no model call, skips OpenCode's summary-template validation) with a summary in OpenCode's section template; the checkpoint is marked as the profile's own only when Claude had seen everything compacted. A checkpoint made by another model or profile is annotated per request in the `context` hook and handed off once (recorded in `opencode-session-settings.json` only after a completed turn). `title` / `generate` run in a separate `--no-session-persistence` process (titles on Haiku, five-minute cache TTL) that never interrupts or enters the resumable session.
  - When a non-Claude model continues a thread, Claude's provider-executed tool parts (and their results, wherever stored) are flattened to text in the `context` hook so Anthropic/OpenAI protocols can replay them.
  - Attachments in the latest user message are saved under `<configDir>/opencode-attachments/<sha256(session)>/` (content-addressed, owner-only, deleted with the thread) and passed by path with `--add-dir`.
  - Claude in Chrome on request: by default Claude gets one relay tool, `use_browser` (`BROWSER_DESCRIPTOR`, `handleBrowserRequest`); it asks the user through `permission.assert` (`claude.browser`, one-shot, nothing saved; once per turn; "not now" after 5 min) and, once allowed while the asking turn is still current, stores Chrome on for the chat: the next user message runs with `--chrome`. Chat settings (OpenCode tools, approval mode) are stored per chat; a new chat follows the chat defaults until first used (`defaultsPending`, `lockChatDefaults`). A profile whose own Claude Code setting loads Chrome is detected from the init tools (`chromeByDefault`). `/chrome`, `/chrome on|off` chat messages remain as a manual switch, answered locally. The popover shows a read-only "in use" line. Other `/name ...` messages are sent to `claude -p` raw so Claude Code commands and skills trigger.
  - Orchestrator prefix (new sessions only) tells Claude to work directly and use subagents only for large, parallelizable work; in Code Mode it also names the relayed tools.
  - A plugin reload during a turn ends it with a local notice; `CLAUDE_MULTIUSER_DEBUG_STREAM=1` writes each turn's raw stream to `<tmp>/claude-multiuser-debug/<session>.jsonl` (tokens, keys, emails and the home path masked; refuses a folder or file it does not own, or a symlink).
- **Code Mode: OpenCode's tools for Claude (`src/mcp-relay.ts`, `src/code-mode.ts`, `src/claude-bridge.ts`, `src/session-host.ts`):**
  - A loopback-only HTTP MCP server (token per profile and thread; `--mcp-config` file in `<configDir>/opencode-mcp/` with a six-hour server `timeout`, `--allowedTools mcp__oc`) offers OpenCode's tools that Claude Code doesn't have (`subagent`, `question`, `execute`, ...) as `mcp__oc__<tool>`; OpenCode's file/shell/search/web tools and internal session tools are not relayed, and `AskUserQuestion` is disallowed while `question` is relayed.
  - A relayed call ends the current OpenCode step with a regular (non provider-executed) tool call and `finish: tool-calls` without killing `claude -p`; the next `doStream` carrying OpenCode's result hands it to the waiting MCP call and streams on from the same process (output between steps is buffered). Claude's own parallel tools finish within the step first (up to two minutes, then they are closed in the step).
  - A user message sent while tools run becomes a real follow-up turn on the same Claude session once the turn ends cleanly, streamed into the same reply (messages from every round, files included; Claude distrusts instructions inside tool results). A new message otherwise supersedes the turn; OpenCode's step limit (`toolChoice: none`) and `session.execution.succeeded` end waiting turns; cancelled calls stay parked so a retry doesn't run the tool twice.
  - Per-chat OpenCode tools setting (internally Code Mode; stored explicitly per chat), popover **OpenCode tools** switch. Defaults for new chats (`chatDefaults` in the registry: OpenCode tools, approval mode, remember last choice) are edited in Manage > Settings (`getChatDefaults` / `setChatDefaults` RPCs); only chats the profile has never seen take them.
- **Custom OpenCode Desktop GUI (`src/gui.tsx` → `dist/gui-experimental.cjs`):**
  - Compact `ComposerPill` (`order: 1000`): a quota circle (plugin-declared SVG icons, fills with the most-used limit, yellow from 75%, red from 90%, percent in the label from 75%, e.g. `82% · Auto`), else the status-colored icon, plus the mode.
  - Popover with status dot + `400k` chip, inline **Sign in** / OAuth progress banner, 2×2 **Approval mode** selector (`Auto`, `Accept edits`, `Ask`, `Plan`; `Auto` while state loads), **Tools** (Pure Claude / Code Mode) and **Claude in Chrome** Off/On toggles, **Quota & resets** card (percent used per limit, same colors as the circle) + Refresh, and **Reset session** button.
  - Universal slash commands: `/claude-add-profile [name]`, `/claude-profiles`, `/claude-usage`, `/claude-reset`.
- **Bundled Cross-Platform CLI (`src/cli.ts`, `bin/cli.mjs` → `dist/cli.mjs`):**
  - Zero-dependency Node.js CLI (`add`, `login`, `list`, `status`, `remove`, `shim`), LF shebang enforced via `.gitattributes`, Windows `.cmd` and POSIX `0o755` `#!/bin/sh` shims with marker protection.

### Automated Verification Status (Windows 11)
- `npm run typecheck` (`tsc --noEmit`): **0 errors**
- `npm run build`: **Passed** (`dist/gui-experimental.cjs` 66.85 kB, `dist/cli.mjs` 138.93 kB)
- `bun test` (Bun v1.4.5): **140 pass, 0 fail** (970 assertions across 12 test suites, including `code-mode`, `live-quota` and `b1-small`)
- Windows note: if `bun` is not on `PATH` and the npm `bun` package refuses to run, copy `~\.bun\bin\bunx.exe` to a scratch folder as `bun.exe` and run `bun.exe test` (same binary, dispatches on its file name).

### Live Verification (OpenCode Desktop 2.4.4, Claude Code 2.1.332, Windows 11, 4 Dec 2026)
Run on a signed-in secondary profile in one OpenCode thread across two service restarts:
- Tool and subagent turn: OpenCode stored `Bash` and `Agent` tool cards (`executed`, profile marker kept) plus subagent progress lines.
- `/chrome on` answered locally without spawning Claude; the next turn used the `claude-in-chrome` tools to open example.com.
- Prompt caching: the same Claude session (`opencode-sessions.json`) was resumed on every turn, including after both restarts; each turn's first call read the previous turn's full context from cache (e.g. 30,635 read / 1,078 written) and later calls only wrote ~100 tokens.
- Context size: a turn with three `Bash` calls recorded ~32k input tokens in OpenCode (last call), not the ~125k sum Claude Code reports in `result.usage`.

### Live Verification of Code Mode (`claude1`, 5 Dec 2026)
One thread, one Claude session throughout, every step after the first reading the previous context from cache (22k to 34k tokens):
- `mcp__oc__subagent` (agent `explore`): a real OpenCode child session (`parentID` = the thread) found the file; Claude answered correctly from the background result.
- The same with `model: "openai/gpt-6.2-sol"`: the child ran on GPT.
- `mcp__oc__question`: OpenCode's question form appeared; the answer reached Claude in the same turn.
- A message sent while a question was pending ran as a follow-up turn in the same reply ("Winter", then "WINTER").
- Pure Claude / Code Mode toggle: Claude saw no `mcp__oc__` tools when off and 4 when on, with no cache rebuild (Claude Code defers MCP tools behind tool search).
- `/compact` was accepted via the hook and the next turn resumed the same session (a secondary profile, earlier the same day).

---

## 2. Needed Manual & Integration Testing

### A. OpenCode Desktop Live GUI Flows (Windows 11)
- [ ] Run `/claude-add-profile Work` from a non-Claude session (e.g., Codex or AGY): verify modal opens, auto-slugs to `claude-work` (`~/.claude-work`), creates profile, runs browser OAuth, hot-reloads provider without restarting OpenCode, and switches composer model immediately.
- [ ] Open the `ComposerPill` popover on `claude1` and `claude-work`: verify **Quota & resets** card renders `Current session`, `Current week (all models)`, `Current week (Fable)` progress bars + reset times, and **Refresh** updates live.
- [ ] Test switching **Approval mode** (`Accept edits` ↔ `Plan` ↔ `Auto` ↔ `Ask`) and verify `--permission-mode` behaves as expected (note: `Ask` maps to `manual`; under `claude -p` it refuses anything needing approval).
- [ ] Test **Reset session** and `/claude-reset` mid-thread (multi-turn `--resume` prompt caching itself is verified live, see above).
- [ ] Paste a screenshot into a Claude chat and ask what is in it (attachment saved to the temp folder and read via path).
- [ ] Turn Claude in Chrome on with the popover toggle and `/claude-chrome`, restart the service, and confirm it is still on (persistence is unit-tested; the GUI toggle has not been seen rendered yet).
- [ ] Check whether OpenCode Desktop passes typed `/chrome on` and other unknown `/name` messages to the model or intercepts them as its own commands (via the subagent tool they reach the plugin).
- [ ] Switch a thread from a Claude profile to a non-Claude model after a tool-using Claude turn and confirm the request succeeds (tool parts flattened to text).
- [ ] Watch for any OpenCode compaction on a Claude thread: it should now be answered locally (`compaction_local`) and leave the Claude session id unchanged.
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
       "file:///path/to/claude_OCP_multiuser"
     ]
   }
   ```
   *(On Windows, use e.g. `"file:///C:/path/to/claude_OCP_multiuser"`.)*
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

### Known Limitations & Ideas
- Claude Code's own subagents run inside the CLI (an `Agent` tool card plus progress lines); real OpenCode subagents are available through Code Mode (`mcp__oc__subagent`), which OpenCode runs in the background and reports back as a new message.
- Approval prompts need Claude Code's `--permission-prompt-tool` support; an action Claude Code itself marks as requiring user interaction can't be approved this way.
- A `/name ...` message is sent raw only when there is no history to hand off; otherwise it goes as plain text after the handoff.

### Development Commands
```bash
npm run typecheck   # tsc --noEmit
npm run build       # builds dist/gui-experimental.cjs + dist/cli.mjs
bun test            # runs all 12 test suites (140 tests)
```
