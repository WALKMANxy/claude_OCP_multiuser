# claude-opencode-multiuser

Native OpenCode 2.4+ plugin and cross-platform CLI for running multiple isolated Claude Code CLI subscriptions (`claude1`, `claude2`, `claude-work`, ...) side by side inside OpenCode Desktop, CLI, and terminal shells — with strict per-profile isolation, zero automatic cross-account fallback, persistent `--resume` prompt-cache session resumption, in-app sign-in and live hot-reload, and a custom GUI popover with live Quota & resets tracking.

> Built-in `claude-agent` (`~/.claude`) is never touched. All multiuser profiles live in isolated directories (e.g. `~/.claude1`, `~/.claude-work`) and `claude` / `claude-agent` / `~/.claude` are always rejected by validation guardrails.

---

## Prerequisites & Installation

1. OpenCode 2.4+ (`@opencode/plugin` 2.4.1+)
2. Official Claude Code CLI (`claude`) installed
3. Node.js >= 20 (for running the `claude-multiuser` CLI helper)
4. Clone the repository, install dependencies, and build both the GUI bundle and CLI bundle:

```bash
git clone https://github.com/WALKMANxy/claude_OCP_multiuser.git
cd claude_OCP_multiuser
npm install
npm run build
```

`npm run build` compiles:
- `src/gui.tsx` -> `dist/gui-experimental.cjs` (loaded automatically by OpenCode Desktop)
- `src/cli.ts` -> `dist/cli.mjs` (zero-dependency Node ESM bundle exposed via `bin/cli.mjs` as `claude-multiuser`)

To put `claude-multiuser` on your global `PATH`, run `npm link` in the repository directory (or invoke `node ./bin/cli.mjs` directly).

---

## OpenCode Configuration (`opencode.jsonc`)

### Option A: Quick Install from npm (OpenCode CLI)

```bash
opencode plugin add claude-opencode-multiuser
opencode service restart
```

You can also install directly from GitHub (`opencode plugin add github:WALKMANxy/claude_OCP_multiuser`) or run the standalone CLI via `npx -p claude-opencode-multiuser claude-multiuser --help` (or `npm install -g claude-opencode-multiuser`).

### Option B: Local Checkout (`opencode.jsonc`)

Add your local checkout to `~/.config/opencode/opencode.jsonc`:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": [
    "file:///path/to/claude_OCP_multiuser"
  ]
}
```

On Windows, use a forward-slash file URL such as `"file:///C:/path/to/claude_OCP_multiuser"`.

Then restart OpenCode's background service and reload (`Ctrl+R`) or reopen OpenCode Desktop:

```bash
# macOS / Linux
opencode service restart
```

```powershell
# Windows (using OpenCode Desktop's bundled CLI)
$oc = (Get-ChildItem "$env:APPDATA\ai.opencode.desktop\cli\*\*.exe" | Select-Object -First 1).FullName
& $oc service restart
```

### Profile Resolution & Live Hot-Reload

Effective profiles are resolved in 3-tier precedence:
1. `opencode.jsonc` `options.profiles` (optional static overrides; marked read-only in the GUI)
2. `~/.config/opencode/claude-multiuser.json` (single source of truth managed by both the GUI and `claude-multiuser` CLI, respecting `OPENCODE_CONFIG_DIR` and `XDG_CONFIG_HOME`)
3. Auto-discovery of `~/.claudeN` directories when `options.profiles` is empty (synthesizing default `claude1` on fresh install; removed auto-discovered profiles are suppressed via `disabledIds` without deleting their folder unless requested)

OpenCode watches the registry directory (`fs.watch`) so profiles added, authenticated, or removed from either the GUI or the `claude-multiuser` CLI hot-reload into the model selector with zero restart.

<details>
<summary>Optional explicit plugin options in opencode.jsonc</summary>

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": [
    {
      "package": "file:///path/to/claude_OCP_multiuser",
      "options": {
        "autoCompactWindow": 400000,
        "profiles": [
          { "id": "claude1", "name": "Claude 1", "configDir": "~/.claude1" },
          { "id": "claude2", "name": "Claude 2", "configDir": "~/.claude2" }
        ]
      }
    }
  ]
}
```

</details>

---

## In-App GUI Setup & Management

All profile management commands work from any OpenCode session (including Codex or built-in `claude-agent`), as well as from the Claude Controls popover:

### 1. Create & Sign In (`/claude-add-profile [name]`)
- Run `/claude-add-profile` (or click Add profile in the popover/manager).
- Enter a Display Name (e.g. `Work` or `Claude 2`), review the auto-slugged Profile ID (with live duplicate and reserved-ID validation), and choose or browse for an isolated Config Folder (defaults to `~/.claude-work` / `~/.claude2`).
- Toggle Sign in with Claude in browser and Select in current composer — the new provider appears immediately via live hot-reload and walks you through OAuth sign-in inside the dialog.

### 2. Manage Profiles (`/claude-profiles`)
- Run `/claude-profiles` (or click Manage in the popover) to view every configured/discovered profile, its config folder (with a Reveal shortcut on Desktop), and its live auth badge (`Signed in`, `Not signed in`, `Expired`).
- Click Use to switch the active composer to that profile, Sign in / Re-auth to authenticate, or Remove to open the safe removal dialog (folder deletion on disk is opt-in and unchecked by default).

### 3. Inline Sign-In & Composer Pill
- Whenever a multiuser Claude profile is selected, the Composer Pill (`order: 1000`) shows the active approval mode (`Auto`, `Accept edits`, `Ask`, `Plan`) and switches to a warning tone (`Sign in required`) if credentials are missing or expired.
- Opening the Claude Controls popover reveals an inline auth card with Sign in, clickable Open link and Copy buttons, a paste-code input when Claude prompts for an authorization code, Cancel, or a copyable terminal command (`claude-multiuser login <id>`) when running in a non-TTY headless environment.
- Below the auth status bar, the popover provides the 2x2 Approval mode selector, an **OpenCode tools** switch, a "Claude in Chrome: in use in this chat" line once Chrome is connected, a live Quota & resets card (percent used per limit, yellow from 75% and red from 90%, plus a `24h`/`7d` activity footer), and Reset session.
- The pill's icon is a circle that fills with your most-used limit (yellow from 75%, red from 90%); from 75% the percent also shows in the pill, e.g. `82% · Auto`. It updates from each turn's own rate-limit report, without running `/usage`.
- New chats start with the defaults from **Manage > Settings** (OpenCode tools on and `Auto` unless you change them; with **Remember my last choice** on, your latest pick in a chat becomes the default). Existing chats keep the settings they started with. `Auto` is Claude Code `bypassPermissions`; the profile's own `settings.json` deny rules still apply. `Plan` is used automatically for OpenCode's plan agent unless you pick a mode explicitly. In `Ask` (Claude Code's `manual` mode) and `Accept edits`, each action Claude Code wants approved shows OpenCode's own permission prompt (Claude Code's `--permission-prompt-tool`, through the plugin's loopback MCP relay), requests use Claude's own permission actions (like the Antigravity plugin's `antigravity.*`): `claude.execute` for shell commands, `claude.edit`, `claude.read`, `claude.fetch`, `claude.search`, else `claude.<tool>`. OpenCode prompts for them by default and remembers "Always" per command or path; add rules for these actions in your OpenCode `permission` config to allow or deny them up front. A rejection with feedback (or a deny rule) goes back to Claude; a plain Reject stops the turn.

> Tip: Set Background activity alignment -> Right in OpenCode Desktop Settings to align the pill on the right edge above the composer.

### Slash Commands

| Command | Palette Title | Behavior |
| --- | --- | --- |
| `/claude-add-profile [name]` | `Claude Multiuser: Add Profile` | Opens the Add Claude Profile modal from any session and hot-reloads the new provider. |
| `/claude-profiles` | `Claude Multiuser: Manage Profiles` | Lists profiles with live auth status, Use / Sign in / Remove actions, and folder reveal. |
| `/claude-usage` | `Claude Multiuser: Show Quota & Resets` | Forces a live `getUsage` refresh for the active profile and displays a summary toast. |
| `/claude-reset` | `Claude Multiuser: Reset Session` | Resets the underlying Claude CLI `--resume` session for the active OpenCode thread. |

### Claude in Chrome and CLI Slash Commands

Every turn runs a fresh `claude -p` process, so interactive CLI toggles don't persist. The plugin keeps them per OpenCode session instead:

- **Claude in Chrome, on request**: like Claude Code itself, browser tools aren't loaded by default (they add context to every turn). Instead Claude has one small `use_browser` tool: when you ask for your real browser (for example "run the e2e tests in my real browser, not headless") or a task needs one, Claude calls it (at most once per turn) and OpenCode asks you (`claude.browser`, a one-time approval: nothing is saved for other chats). Once you allow it, the chat uses `--chrome` from your next message on and keeps it (Claude Code loads browser tools when a turn starts, so Claude asks you to send any message to begin); Claude then checks which browsers are connected and tells you if none is (open Chrome with the Claude extension signed in to that profile's account). An unanswered request counts as "not now" after 5 minutes. A rule of yours that allows `claude.*` (or `claude.browser`) also allows it without a prompt; the tool is only offered once the plugin's "ask for claude.* actions" default is in place. If the profile's own Claude Code setting enables Chrome by default, that is respected. You can also send `/chrome on`, `/chrome off` or `/chrome` (toggle) as a chat message; it is answered locally and kept per chat (in `<configDir>/opencode-session-settings.json`). Connecting Chrome mid-chat costs one partial prompt-cache rebuild (about 2,400 tokens, once).
- **Other slash commands**: a message that starts with `/name` (for example `/review src` or a custom skill like `/my-plugin:skill`) is sent to `claude -p` as-is, without the orchestrator prefix or handoff history, so Claude Code's own commands and skills run. Interactive-only CLI commands don't work in `-p` mode. Commands that OpenCode itself handles (like `/claude-reset`) never reach Claude.

### OpenCode Tools for Claude

On by default for new chats (popover: **OpenCode tools** switch; default in Manage > Settings). Claude gets OpenCode's own tools next to Claude Code's, as `mcp__oc__<tool>`:

- **`subagent`**: runs a real OpenCode subagent: it appears in OpenCode's subagent list, can use any model (`model: "<provider>/<modelID>"`), and its result returns to the same Claude turn.
- **`question`**: asks you through OpenCode's question prompt (Claude Code's own `AskUserQuestion` can't reach you under `claude -p`, so it is turned off while `question` is relayed).
- **`execute`** (OpenCode Code Mode) and any other OpenCode tool that Claude Code doesn't already have. OpenCode's file, shell, search and web tools are not relayed, since Claude Code has its own.

How it works: a loopback-only MCP server in the plugin (a token per profile and thread, given to Claude Code with `--mcp-config` from a file in the profile's own folder, `<configDir>/opencode-mcp/`). When Claude calls one of these tools, the plugin ends the current OpenCode step with a regular tool call; OpenCode runs it (its own permissions apply) and calls the model again with the result, which goes back to the waiting `claude -p` process, and the same turn continues. A message you send while the tool runs reaches Claude as a real follow-up message on the same session once its current turn ends, in the same reply (Claude treats instructions inside tool results as untrusted, so it isn't passed that way). At OpenCode's step limit the tools refuse new calls so Claude wraps up. Relayed calls may run up to six hours (the server's own `timeout`, which also lifts Claude Code's 60-second request and 5-minute idle limits for it). The relayed tool set is kept stable per session for prompt caching; switching Code Mode mid-thread changes Claude's tools, which costs one partial cache rebuild. Switching the approval mode between Auto/Plan and Ask/Accept edits adds or removes the approval tool the same way (measured: about 200 cache-write tokens for Code Mode off, about 2,000 for Auto to Ask; the earlier conversation is still read from cache). Pick the modes you want early in a thread to avoid both.

### Tool Calls, Subagents and Model Switching

- **Tool cards**: Claude Code's own tool calls (`Bash`, `Read`, `Edit`, `Agent`, MCP tools, ...) appear in OpenCode as completed tool cards with their input and result. They are marked provider-executed, so OpenCode never runs them itself.
- **Subagent progress**: when a Claude Code subagent or background task starts and finishes, one short line each appears in the reasoning area (`▸ Subagent general-purpose started in background: …`, `✓ Subagent general-purpose completed in 4m 12s · 37 tools: …`). What it is doing meanwhile shows live, without being saved in the chat: the pill counts running agents (`3 agents · Auto`) and the popover's **Running now** list shows each one's elapsed time, tool count and latest action. Claude Code's own subagents run inside the CLI, so they don't appear in OpenCode's subagent list; with OpenCode tools on, `mcp__oc__subagent` runs real OpenCode subagents instead.
- **Switching models mid-thread**: when another model continues a thread that a Claude profile worked in, Claude's tool calls and results are rewritten as plain text for that model. Switching back to a Claude profile starts a new Claude session with a plain-text handoff of the history.

### Troubleshooting

- **Plugin reloads**: OpenCode reloads a `file://` plugin when its files change. A turn running at that moment stops with a short note ("Interrupted: the Claude multiuser plugin was reloaded…"); the Claude session is kept, so just send a message to continue.
- **Stream debug log**: set `CLAUDE_MULTIUSER_DEBUG_STREAM=1` for the OpenCode service to write each turn's spawn arguments, raw `stream-json` lines and exit code to `<temp>/claude-multiuser-debug/<session>.jsonl` (thinking signatures dropped, long strings capped, no environment variables, tokens, keys, emails and your home path masked; the prompt itself is sent over stdin and is not in the spawn arguments).

### Turns, Context and Quota

- **Session resumption**: each OpenCode thread maps to one Claude Code session per profile (`<configDir>/opencode-sessions.json`), resumed with `--resume` on every turn so the prompt cache keeps hitting. The map survives plugin reloads and service restarts; `/claude-reset` or a cross-model handoff starts a new session.
- **Real context size**: each turn reports the last API call's input as the context size. Claude Code's own `result` usage sums every call of the turn, which made tool-heavy turns look many times larger and could trigger needless OpenCode compactions.
- **Compaction**: Claude Code keeps the full context in its own resumable session and compacts it itself (`autoCompactWindow`). OpenCode compaction requests are answered locally with a plain-text digest of recent turns (used if you later switch the thread to another model); they never spend quota or touch the Claude session.
- **Titles and one-off generations** run in a separate, non-persisted `claude -p` (titles on Haiku) with a five-minute prompt-cache TTL, so they never interrupt or enter the resumable session and never pay the one-hour cache-write rate.
- **Attachments**: files and images attached to a message are saved in the profile's own folder (`opencode-attachments/`, readable only by you, deleted with the thread) and passed to Claude by path (with `--add-dir`), so it can open them with its Read tool.
- **Subagents**: new sessions are told to work directly and use subagents only for large, parallelizable work, since each subagent starts with a fresh context and costs extra usage.

---

## Cross-Platform CLI Helper (`claude-multiuser`)

The `claude-multiuser` CLI works on Windows, macOS, and Linux (including headless VPS over SSH) and shares the exact same `claude-multiuser.json` registry as OpenCode Desktop.

### Quick Examples

Windows (PowerShell):
```powershell
claude-multiuser add claude-work --name "Work" --login --shim
claude-multiuser status --usage
```

macOS / Linux:
```bash
claude-multiuser add claude-work --name "Work" --login --shim
claude-multiuser list --check-auth
```

Headless Linux VPS (over SSH):
```bash
# 1. Create the profile without opening a local browser
claude-multiuser add claude-work --name "Work" --no-login

# 2. Start interactive SSH login (prints OAuth URL + prompts for verification code)
claude-multiuser login claude-work --no-browser
```

Open the printed `https://claude.ai/...` URL in your local laptop/phone browser, complete sign-in, and paste the verification code back into the SSH terminal. `claude-multiuser` automatically verifies credentials via `claude auth status --json`.

### Subcommands & Flags

| Command | Description | Key Flags |
| --- | --- | --- |
| `add [slug]` | Create a profile (interactive TTY wizard if `[slug]` omitted) | `--name`, `--dir`, `--auto-compact`, `--login` / `--no-login`, `--no-browser`, `--email`, `--sso`, `--shim`, `--shim-dir`, `--force` |
| `login [slug]` | Run isolated `claude auth login --claudeai` (`stdio: "inherit"`) & verify status | `--no-browser`, `--email`, `--sso`, `--timeout` |
| `list` (`ls`) | Show `ID`, `Name`, `Source`, `Config Dir`, `Auto-Compact` | `--check-auth`, `--json` |
| `status [slug]` | Verify auth status & resolved `claude` binary path | `--usage`, `--strict` (exit 1 if unauthenticated), `--json` |
| `remove [slug]` (`rm`) | Remove profile from registry (refuses `claude` / `claude-agent` / `~/.claude`) | `-y` / `--yes`, `--delete-dir` / `--purge`, `--logout`, `--remove-shim`, `--shim-dir`, `--force` |
| `shim <slug>` | Install or remove standalone `claude-<slug>` wrapper | `--shim-dir`, `--remove`, `--force` |

Global flags: `--home <dir>`, `--registry <path>`, `--claude-bin <path>`, `--json`, `-h` / `--help`, `-v` / `--version`.

### Terminal Shims (`claude-<slug>`)

Running `claude-multiuser shim <slug>` (or passing `--shim` to `add`) creates an isolated wrapper outside OpenCode:
- Windows: `%USERPROFILE%\.local\bin\claude-<slug>.cmd`
- macOS / Linux: `~/.local/bin/claude-<slug>` (`chmod 0o755`, `#!/bin/sh`)

Each shim strips API keys, auth tokens and anything that would send the profile's login elsewhere (`ANTHROPIC_BASE_URL`, custom headers, Bedrock/Vertex/Foundry switches), exports `CLAUDE_CONFIG_DIR` for that profile, and forwards all CLI arguments to `claude`. Shims include a `Managed by claude-opencode-multiuser` marker so existing user scripts are never overwritten or deleted without `--force`.

---

## Development, Build & Test

```bash
npm run typecheck   # tsc --noEmit
npm run build       # compile src/gui.tsx -> dist/gui-experimental.cjs and src/cli.ts -> dist/cli.mjs
bun test            # run unit, bridge, stream-translator, binary, auth, reload & CLI test suites
```
