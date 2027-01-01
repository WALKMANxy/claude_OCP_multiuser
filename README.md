# claude-opencode-multiuser

An OpenCode 2.4+ plugin and cross-platform CLI for running multiple Claude Code accounts (`claude1`, `claude2`, `claude-work`, ...) side by side through the official `claude` CLI. It works in OpenCode Desktop, the OpenCode CLI, and terminal shells.

It lets you use several Claude Code subscriptions inside OpenCode without signing in and out or switching between separate windows. Each account stays in its own config directory with its own credentials and session history, with no automatic cross-account fallback. Because `claude` itself handles in-app sign-in, turns, compaction, and `--resume` session resumption, you keep Claude Code's prompt caching and behavior while still getting OpenCode's approval prompts, OpenCode tools such as subagents and questions, live hot-reload when profiles change, and quota tracking in the composer pill and popover.

> Built-in `claude-agent` (`~/.claude`) is never touched. Multiuser profiles live in separate directories (such as `~/.claude1` or `~/.claude-work`), and `claude`, `claude-agent`, and `~/.claude` are rejected by validation guardrails.

## Requirements

- OpenCode 2.4+ (`@opencode/plugin` 2.4.1+)
- Official Claude Code CLI (`claude`)
- Node.js >= 20 (for the `claude-multiuser` CLI helper)

## Installation

### From npm or GitHub

```bash
opencode plugin add claude-opencode-multiuser
opencode service restart
```

You can also install from GitHub (`opencode plugin add github:WALKMANxy/claude_OCP_multiuser`) or run the CLI standalone via `npx -p claude-opencode-multiuser claude-multiuser --help` (or `npm install -g claude-opencode-multiuser`).

### From a local checkout

Clone the repository, install dependencies, and build the GUI and CLI bundles:

```bash
git clone https://github.com/WALKMANxy/claude_OCP_multiuser.git
cd claude_OCP_multiuser
npm install
npm run build
```

The package carries two desktop GUIs: `dist/gui-experimental.cjs` (built from `src/gui.tsx`) for OpenCode 2.5 and older, and `gui/` (a Psychoscript plugin, `gui/plugin.toml` + `gui/init.ts`, no build step) for OpenCode 2.6 and newer. `./gui-experimental` ships pointing at `gui/plugin.toml`; on OpenCode 2.5 and older the plugin points it at the bundle and restarts OpenCode's background service once (only within a minute of the service starting, once per plugin version; off with `"guiAutoRestart": false`, after which `opencode service restart` applies it). This also applies to a git checkout used as a `file://` plugin, whose `package.json` then shows as changed while it runs on OpenCode 2.5 or older. `npm run build` compiles `src/gui.tsx` to `dist/gui-experimental.cjs` and `src/cli.ts` to `dist/cli.mjs` (a zero-dependency Node ESM bundle exposed through `bin/cli.mjs` as `claude-multiuser`). Run `npm link` to put `claude-multiuser` on your global `PATH`, or invoke `node ./bin/cli.mjs` directly.

Add the checkout to `~/.config/opencode/opencode.jsonc`:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": [
    "file:///path/to/claude_OCP_multiuser"
  ]
}
```

On Windows, use a forward-slash file URL such as `"file:///C:/path/to/claude_OCP_multiuser"`.

Restart OpenCode's background service and reload (`Ctrl+R`) or reopen OpenCode Desktop:

```bash
# macOS / Linux
opencode service restart
```

```powershell
# Windows (using OpenCode Desktop's bundled CLI)
$oc = (Get-ChildItem "$env:APPDATA\ai.opencode.desktop\cli\*\*.exe" | Select-Object -First 1).FullName
& $oc service restart
```

## Profiles and Setup

Profile commands work from any OpenCode session (including Codex or built-in `claude-agent`) and from the Claude Controls popover.

To add a profile, run `/claude-add-profile [name]` or click Add profile in the popover or manager. Enter a Display Name (such as `Work` or `Claude 2`), check the auto-slugged Profile ID (validated against duplicates and reserved IDs), and pick or browse for an isolated Config Folder (defaults to `~/.claude-work` or `~/.claude2`). Toggle Sign in with Claude in browser and Select in current composer to hot-reload the new provider and complete OAuth sign-in in the dialog.

To manage existing profiles, run `/claude-profiles` or click Manage in the popover. The list shows each configured or discovered profile, its config folder (with a Reveal shortcut on Desktop), and its auth badge (`Signed in`, `Not signed in`, `Expired`). From there you can switch the composer to a profile (Use), sign in or re-authenticate, or remove it. Deleting the folder on disk is opt-in and unchecked by default.

### How profiles are resolved

Effective profiles are resolved in three layers:

1. `opencode.jsonc` `options.profiles` (optional static overrides, shown read-only in the GUI).
2. `~/.config/opencode/claude-multiuser.json` (shared by the GUI and `claude-multiuser`, respecting `OPENCODE_CONFIG_DIR` and `XDG_CONFIG_HOME`).
3. Auto-discovery of `~/.claudeN` directories when `options.profiles` is empty. On a fresh install this synthesizes a default `claude1`. Removing an auto-discovered profile suppresses it via `disabledIds` without deleting its folder unless requested.

OpenCode watches the registry directory with `fs.watch`, so adding, authenticating, or removing profiles from the GUI or CLI updates the model selector without a restart.

### Models

Each profile's models are the ones its Claude Code lists for the account, asked for again every 6 hours. To ask now, for all profiles, run `/claude-refresh-models` or click Refresh models in Manage. A profile that gives no answer (signed out, for example) keeps its list.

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

## Controls, Modes, and Permissions

When a multiuser Claude profile is active, the composer pill (`order: 1000`) shows the current approval mode (`Auto`, `Accept edits`, `Ask`, `Plan`) or switches to a warning (`Sign in required`) when credentials are missing or expired. Its icon is a circle that fills with your most-used limit (yellow from 75%, red from 90%); at 75% and above the pill also shows the percentage, e.g. `82% · Auto`. It updates from each turn's rate-limit report without running `/usage`.

> Tip: Set Background activity alignment -> Right in OpenCode Desktop Settings to align the pill on the right edge above the composer.

Opening the Claude Controls popover shows:

- An inline auth card with Sign in, clickable Open link and Copy buttons, a paste-code field when Claude prompts for an authorization code, Cancel, or a copyable `claude-multiuser login <id>` command in non-TTY headless environments.
- A 2x2 Approval mode selector and an OpenCode tools switch.
- A "Claude in Chrome: in use in this chat" line once Chrome is connected.
- A Quota & resets card (percent used per limit, yellow from 75% and red from 90%, with a `24h`/`7d` activity footer) and Reset session.

New chats start with the defaults from Manage > Settings: OpenCode tools on and `Auto` unless you change them. With Remember my last choice enabled, your latest pick in a chat becomes the default for future chats. Existing chats keep the settings they started with.

Approval modes behave as follows:

- `Auto` maps to Claude Code's `bypassPermissions`. The profile's own `settings.json` deny rules still apply.
- `Plan` is selected automatically for OpenCode's plan agent unless you pick another mode explicitly.
- `Ask` (Claude Code's `manual` mode) and `Accept edits` route each action Claude Code wants approved to OpenCode's permission prompt using `--permission-prompt-tool` and the plugin's loopback MCP relay. Requests use Claude-specific permission actions (matching the Antigravity plugin's `antigravity.*` pattern): `claude.execute` for shell commands, `claude.edit`, `claude.read`, `claude.fetch`, `claude.search`, and `claude.<tool>` for everything else. OpenCode prompts by default and remembers "Always" per command or path; you can allow or deny them ahead of time in your OpenCode `permission` config. A rejection with feedback (or a deny rule) is sent back to Claude, while a plain Reject stops the turn.

### Slash commands

| Command | Palette Title | Behavior |
| --- | --- | --- |
| `/claude-add-profile [name]` | `Claude Multiuser: Add Profile` | Opens the Add Claude Profile modal from any session and hot-reloads the new provider. |
| `/claude-profiles` | `Claude Multiuser: Manage Profiles` | Lists profiles with live auth status, Use / Sign in / Remove actions, and folder reveal. |
| `/claude-refresh-models` | `Claude Multiuser: Refresh Models` | Asks Claude Code for every profile's model list now and shows the result per profile. |
| `/claude-usage` | `Claude Multiuser: Show Quota & Resets` | Forces a live `getUsage` refresh for the active profile and displays a summary toast. |
| `/claude-reset` | `Claude Multiuser: Reset Session` | Resets the underlying Claude CLI `--resume` session for the active OpenCode thread. |

## OpenCode Tools for Claude

With OpenCode tools enabled (the default for new chats, configurable in the popover and in Manage > Settings), Claude gets OpenCode's tools alongside its own as `mcp__oc__<tool>`:

- `subagent` runs a real OpenCode subagent that appears in OpenCode's subagent list, can target any model (`model: "<provider>/<modelID>"`), and returns its result to the same Claude turn.
- `question` prompts you through OpenCode's question UI. Claude Code's `AskUserQuestion` cannot reach you under `claude -p`, so it is disabled while `question` is relayed.
- `execute` (OpenCode Code Mode) and any other OpenCode tool that Claude Code does not already provide. OpenCode's file, shell, search, and web tools are not relayed.

The relay runs as a loopback-only MCP server inside the plugin, using a per-profile, per-thread token passed to Claude Code via `--mcp-config` from `<configDir>/opencode-mcp/`. When Claude calls a relayed tool, the plugin ends the current OpenCode step with a normal tool call, OpenCode runs it under its own permissions, and the result is returned to the waiting `claude -p` process so the same turn continues. A message sent while a tool is running is delivered to Claude as a real follow-up message on the same session once the current turn ends, in the same reply (rather than inside the tool result, which Claude treats as untrusted). At OpenCode's step limit, relayed tools refuse new calls so Claude wraps up. Relayed calls can run up to six hours (the server's own `timeout`, which also lifts Claude Code's 60-second request and 5-minute idle limits for it).

The relayed tool set stays fixed per session to preserve prompt caching. Toggling Code Mode mid-thread changes Claude's tools and triggers one partial cache rebuild, and switching between Auto/Plan and Ask/Accept edits adds or removes the approval tool in the same way (measured at about 200 cache-write tokens for turning Code Mode off, and about 2,000 for Auto to Ask, while earlier conversation still reads from cache). Pick your modes early in a thread to avoid both.

## Other Sessions

Every model in OpenCode gets these session tools (shared by the Claude, Codex and Antigravity plugins and registered once). They are regular tools, so they work with OpenCode tools off too:

- `session_spawn` starts a session in the same project. By default it is a child of the chat that started it: it shows under that chat, and its reply comes back to it. Ask for a separate session to get a top-level one in your session list instead; it answers you, not the chat that started it.
- `session_send` sends a message to another session, in this project or any other, named by ID or title, saying which session it comes from. The chat's parent, its children, their siblings, sessions it started and sessions that wrote to it need no approval; any other session asks you first. After 20 messages from other sessions without one from you, a chat stops sending until you write.
- `session_list` lists the project's sessions, or every project's, and can search their titles.
- `subagents` lists the subagent sessions the chat started, with each one's state.

A title is looked up in the same project first (outside git, the same folder), then in all of them. A fork gets none of the original's links. OpenCode's own session create and move calls are refused: new sessions go through `session_spawn`.

In Claude chats, Claude is told its OpenCode session and what "session" means there. Claude Code's `ListAgents` (which lists Claude Code sessions outside OpenCode) is off, Claude Code sessions outside OpenCode can't message the chat, and Claude's `SendMessage` only continues the chat's own subagents (the plugin checks each call).

## Claude in Chrome and CLI Slash Commands

Because each turn runs a fresh `claude -p` process, interactive CLI toggles do not carry over on their own; the plugin tracks them per OpenCode session.

Browser tools are not loaded by default since they add context to every turn. Instead, Claude gets a small `use_browser` tool. When you ask for your real browser (for example, "run the e2e tests in my real browser, not headless") or a task requires one, Claude calls it at most once per turn and OpenCode prompts you under `claude.browser` (a one-time approval not saved for other chats). Once approved, the chat passes `--chrome` starting on your next message and keeps it on; because Claude Code loads browser tools at turn start, Claude asks you to send any message to begin, then checks for connected browsers and tells you if none are open (open Chrome with the Claude extension signed in to that profile's account). An unanswered request counts as "not now" after 5 minutes. A rule allowing `claude.*` or `claude.browser` approves it without prompting, and the tool is only offered once the plugin's default ask rule for `claude.*` actions is active. If the profile's own Claude Code setting enables Chrome by default, that setting is respected. You can also send `/chrome on`, `/chrome off`, or `/chrome` (toggle) in chat; it is handled locally and saved per chat in `<configDir>/opencode-session-settings.json`. Connecting Chrome mid-chat costs one partial prompt-cache rebuild (about 2,400 tokens, once).

Any other chat message starting with `/name` (such as `/review src` or `/my-plugin:skill`) is sent directly to `claude -p` without the orchestrator prefix or handoff history, so Claude Code's own commands and skills work. Interactive-only CLI commands do not work in `-p` mode, and commands owned by OpenCode (like `/claude-reset`) never reach Claude.

## Tool Cards, Subagents, and Model Switching

Claude Code's own tool calls (`Bash`, `Read`, `Edit`, `Agent`, MCP tools, ...) appear in OpenCode as completed tool cards with their input and result, marked provider-executed so OpenCode never runs them itself.

When a Claude Code subagent or background task starts and finishes, one short line each is written to the reasoning area (`▸ Subagent general-purpose started in background: …`, `✓ Subagent general-purpose completed in 4m 12s · 37 tools: …`). Live progress is shown without being saved in the chat: the pill counts running agents (`3 agents · Auto`) and the popover's Running now list shows each agent's elapsed time, tool count, and latest action. Background work that Claude leaves running (a dev server, a test run, a background subagent) does not keep the chat busy: once Claude has finished its reply and only background work remains, the request ends and Claude Code stays alive for it. Your next message goes to the same process, which answers while the work goes on, and when the work finishes and Claude reports on it, the chat wakes to show it. If background work calls an OpenCode tool while the chat is idle, the chat wakes, runs the call, and goes idle again. The model, and a switch from Auto to Plan, are applied to that process. A change that needs a new process (the effort, the Ask or Accept edits modes, the OpenCode tools, an attached file) asks first, listing the work it would stop; declined, the running process answers with its current settings and the change applies once the work ends. Stop ends only Claude's current answer and keeps the background work. Running now has a Stop button for each background command and subagent, and a Background button for a foreground one: it moves that command or subagent to the background (Claude Code's own Ctrl+B), so Claude is free again while it keeps running. New chats also ask Claude to run long or hang-prone commands in the background from the start. Reset, deleting the chat, closing OpenCode, or every task having ended with nothing from Claude stops the process; so does two hours without any output from it. Claude Code's own subagents run inside the CLI and do not appear in OpenCode's subagent list; with OpenCode tools on, `mcp__oc__subagent` runs real OpenCode subagents instead.

If another model continues a thread after a Claude profile, Claude's tool calls and results are rewritten as plain text for that model. Switching back to a Claude profile starts a new Claude session with a plain-text handoff of the history.

## Turns, Context, and Quota

Each OpenCode thread maps to one Claude Code session per profile in `<configDir>/opencode-sessions.json` and resumes it with `--resume` on every turn so prompt caching keeps hitting. The mapping survives plugin reloads and service restarts; `/claude-reset` or a cross-model handoff starts a new session.

Each turn reports the last API call's input as the context size. Claude Code's own `result` usage sums every call in a turn, which inflated tool-heavy turns and could trigger unnecessary OpenCode compactions.

Each profile reports its `autoCompactWindow` to OpenCode as the model's context window (kept between 100k and 1M, as Claude Code does), so OpenCode's meter and its compaction trigger (340k for 400k) follow it, and Claude Code compacts just below that trigger (by 3% of the window). OpenCode 2.6 and newer cap Claude models at 432k (unless you opt out with `"-opencode.provider.claude-context-caps"` in `plugins`); the plugin asks OpenCode whether that cap is on and, if so, reports and compacts at no more than 432k.

Claude Code keeps the full context in its resumable session and compacts it itself (`autoCompactWindow`), normally before OpenCode would. OpenCode then compacts its copy of the chat right after, between two steps of the turn. OpenCode's compaction requests are answered locally with a plain-text digest of recent turns, without a model call. If you switch to another model, or another Claude profile, it reads that digest with the summary Claude Code wrote itself in front.

OpenCode can still compact first: when you run `/compact`, or when one large tool result passes both triggers. The next turn then first has Claude Code compact its session (`/compact`, shown as "Compacting context…"), once per checkpoint, then sends your message. In the middle of a turn Claude Code can't be asked: it compacts by itself as it goes on, and the next turn then doesn't compact again. Until it has, OpenCode is told a size below its trigger, or it would compact after every step. A Claude Code still running background work compacts in place, so that work runs on. If Claude Code can't confirm the compaction, your message goes ahead anyway. A turn waiting for OpenCode tool results keeps them when a compaction hides them from the chat.

Send now: a text message you send while Claude is working goes to Claude Code at once, and Claude answers it in the same turn. This works with or without OpenCode tools. The reply step ends at the next point where no tool call is open, so your message shows where Claude read it, and Claude's answer continues after it. A message with files, skills or agents goes to Claude at that same point, when OpenCode hands it over.

`/btw <question>` asks Claude a side question without touching the conversation (Claude Code's own `/btw`). Sent with send now while Claude works, even during a command that hangs, the answer appears in the running reply at once; sent while the chat is idle, it is answered by the live process as a short local reply. With no live process, a one-off copy of the session answers with no tools and is not saved. Neither the question nor the answer becomes part of Claude's conversation.

A run with no output for 30 minutes gets a notice in the reply naming what is still running and how to get Claude back (Background, `/btw`, Stop). Only a run silent for two hours is stopped, sparing background work.

Titles and one-off generations run in a separate, non-persisted `claude -p` process (titles on Haiku) with a 5-minute prompt-cache TTL, so they never enter or interrupt the resumable session and never pay the 1-hour cache-write rate.

Files and images attached to a message are saved in `<configDir>/opencode-attachments/` (readable only by you, deleted with the thread) and passed to Claude by path via `--add-dir` so it can read them with its Read tool.

New sessions are instructed to work directly and use subagents only for large, parallelizable work, since each subagent starts with a fresh context and uses extra quota.

## CLI Helper (`claude-multiuser`)

`claude-multiuser` runs on Windows, macOS, and Linux (including headless VPS over SSH) and shares the same `claude-multiuser.json` registry as OpenCode Desktop.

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

Open the printed `https://claude.ai/...` URL in a browser on your laptop or phone, sign in, and paste the verification code back into the SSH terminal. `claude-multiuser` verifies credentials with `claude auth status --json`.

### Subcommands and flags

| Command | Description | Key Flags |
| --- | --- | --- |
| `add [slug]` | Create a profile (interactive TTY wizard if `[slug]` omitted) | `--name`, `--dir`, `--auto-compact`, `--login` / `--no-login`, `--no-browser`, `--email`, `--sso`, `--shim`, `--shim-dir`, `--force` |
| `login [slug]` | Run isolated `claude auth login --claudeai` (`stdio: "inherit"`) & verify status | `--no-browser`, `--email`, `--sso`, `--timeout` |
| `list` (`ls`) | Show `ID`, `Name`, `Source`, `Config Dir`, `Auto-Compact` | `--check-auth`, `--json` |
| `status [slug]` | Verify auth status & resolved `claude` binary path | `--usage`, `--strict` (exit 1 if unauthenticated), `--json` |
| `remove [slug]` (`rm`) | Remove profile from registry (refuses `claude` / `claude-agent` / `~/.claude`) | `-y` / `--yes`, `--delete-dir` / `--purge`, `--logout`, `--remove-shim`, `--shim-dir`, `--force` |
| `shim <slug>` | Install or remove standalone `claude-<slug>` wrapper | `--shim-dir`, `--remove`, `--force` |

Global flags: `--home <dir>`, `--registry <path>`, `--claude-bin <path>`, `--json`, `-h` / `--help`, `-v` / `--version`.

### Terminal shims (`claude-<slug>`)

Running `claude-multiuser shim <slug>` (or `add --shim`) creates a wrapper for using a profile outside OpenCode:

- Windows: `%USERPROFILE%\.local\bin\claude-<slug>.cmd`
- macOS / Linux: `~/.local/bin/claude-<slug>` (`chmod 0o755`, `#!/bin/sh`)

Each shim strips API keys, auth tokens, and routing overrides (`ANTHROPIC_BASE_URL`, custom headers, Bedrock/Vertex/Foundry switches), sets `CLAUDE_CONFIG_DIR` for that profile, and forwards all arguments to `claude`. Shims include a `Managed by claude-opencode-multiuser` marker so existing user scripts are not overwritten or deleted without `--force`.

## Troubleshooting

- If OpenCode reloads a `file://` plugin while a turn is running, the turn stops with a short note ("Interrupted: the Claude multiuser plugin was reloaded…"). The Claude session is preserved; send a message to continue.
- Set `CLAUDE_MULTIUSER_DEBUG_STREAM=1` on the OpenCode service to log each turn's spawn arguments, raw `stream-json` lines, and exit code to `<temp>/claude-multiuser-debug/<session>.jsonl`. Thinking signatures are dropped, long strings are capped, environment variables are omitted, and tokens, keys, emails, and your home path are masked. Prompts are sent over stdin and never appear in spawn arguments.

## Development

```bash
npm run typecheck   # tsc --noEmit for src/ and, against the 2.6 GUI SDK (@opencode/plugin-psychoscript/gui-experimental), for gui/
npm run build       # compile src/gui.tsx -> dist/gui-experimental.cjs (OpenCode <= 2.5) and src/cli.ts -> dist/cli.mjs; gui/ (2.6+) needs no build
bun test            # run unit, bridge, stream-translator, binary, auth, reload & CLI test suites
```
