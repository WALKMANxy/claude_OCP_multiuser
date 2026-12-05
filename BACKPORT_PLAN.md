# Backport plan: features from the Antigravity plugin

Status (5 Dec 2026): items 1 to 6 are **done** and merged on `dev` (item 4 verified live, see HANDOFF.md). Item 5 (approval prompts) is **done**. Each item waits for its own go-ahead.

Source of the ideas: `D:\coding\opencode-antigravity-acp_471` (see its `PARITY_PLAN.md`).

## Ground rules

- OpenCode loads this plugin live from this folder. Editing `src/`, `package.json` or rebuilding `dist/` reloads it and ends running Claude turns (`rawFinish=plugin_unloaded`). Work in a worktree (for example `D:\coding\claude_OCP_multiuser-wt\<item>`, branch `feat/<item>` from `dev`). Fast-forward `dev` only when tests pass and no Claude sessions are running, then restart the service.
- Commits use the user's git identity, with no co-author or "Generated with" lines. Make one logical change per commit. Push only when asked; publish to npm only when asked (bump the version and rebuild `dist/cli.mjs`, which embeds it).
- Checks: `npx tsc --noEmit`, `npm run build`, `bun test`. If `bun` isn't on PATH, use a copy of `~\.bun\bin\bunx.exe` renamed to `bun.exe`.
- Live checks run in a throwaway OpenCode subagent session on a secondary profile, then read the stored messages (`opencode-cli api get /api/session/<id>/message`) and the Claude transcript (`<configDir>/projects/<cwd>/<claudeSessionId>.jsonl`). Every live check also confirms that prompt caching is intact: the same `opencode-sessions.json` entry, and each turn's first call reads the previous context from cache.

## Item 1: visible message when a reload interrupts a turn (small): done

**Problem:** when the plugin reloads mid-turn, `teardownTurn("disposed")` kills the CLI and ends the turn with only a `finish` part (`plugin_unloaded`). The user sees Claude stop silently, as in the "Why did you stop?" case on 4 Dec 2026.

**Plan:**
1. In `teardownTurn("disposed")` (`src/claude-bridge.ts`), after `translator.finalize("interrupted")`, emit a text block marked `localStatusMeta` (excluded from handoff history and foreign-history checks) before the `finish`: "Interrupted: the Claude multiuser plugin was reloaded (for example after a file change or update). Your Claude session is kept; send a message to continue."
2. Use the same wording for the `bridge.disposed` path in `doStream` (an existing local reply), and say there that the session is kept.
3. Tests: disposing during a turn emits the local text before `finish`; the next turn still resumes (`--resume` with the stored ID) and is not treated as a handoff.

## Item 2: live quota from the stream, and clear quota messages (small): done (plus the pill's quota circle)

**Background:** Claude Code emits `rate_limit_event` lines on every turn, for example:
`{"type":"rate_limit_event","rate_limit_info":{"status":"allowed","resetsAt":…,"rateLimitType":"five_hour","overageStatus":"rejected","unifiedWindows":{"five_hour":{"utilization":0.01,"resetsAt":…,"status":"allowed"},"seven_day":{"utilization":0.41,"resetsAt":…,"status":"allowed"}}}}`

**Plan:**
1. Have the translator, or the bridge's line handler, read `rate_limit_event` and keep the latest snapshot per profile in the bridge: utilization and `resetsAt` per window, plus status.
2. Merge it into the quota data the GUI already shows (`getUsage` in `src/usage.ts` and `src/rpc.ts`):
   - when a fresh stream snapshot exists, use it for the 5-hour and weekly bars and skip spawning `claude -p /usage`
   - keep `/usage` for the parts the stream doesn't carry (per-model weekly buckets, activity footer) and for manual Refresh
3. Emit an RPC event (for example `usageChanged`) so the popover updates live during a turn.
4. When a window's `status` is `rejected` or the CLI result is a rate-limit error, end the turn with a clear local message: "Claude <profile>: 5-hour limit reached, resets at HH:MM (in 1h 12m). Switch profile to continue." Use the same `localStatusMeta` marking.
5. Tests: snapshot parsing; the merge prefers a fresh stream snapshot; the rejected status produces the local message; an event fires on change.

## Item 3: opt-in stream debug log (small): done

**Plan:**
1. Environment variable `CLAUDE_MULTIUSER_DEBUG_STREAM=1` (or a plugin option): append every raw stream-json line, the spawn arguments (with prompt text truncated) and the exit code to `<tmpdir>/claude-multiuser-debug/<sessionID>.jsonl`.
2. Redact before writing: drop `signature` fields from thinking blocks, cap text and tool content at 2,000 characters, and never write environment variables.
3. Files are created with user-only permissions on POSIX; on Windows rely on the user's temp folder.
4. Tests: off by default; redaction; file per session.

## Item 4: OpenCode tool relay ("Code Mode"): real OpenCode subagents and questions for Claude (medium to large): done

Implemented as planned, with these differences: the MCP server is named `oc` (tools `mcp__oc__<tool>`); the config file lives in `<configDir>/opencode-mcp/` and sets the server's own `timeout` (six hours) instead of `MCP_TOOL_TIMEOUT`, which also lifts Claude Code's 60-second request and 5-minute idle limits for HTTP servers; a message sent while tools run becomes a follow-up turn (Claude distrusts instructions inside tool results). OpenCode's `subagent` runs in the background and reports back as a new message.

**Goal:** Claude can call OpenCode's own `subagent` (real child sessions in OpenCode's subagent list, on any model), `question` (asks the user through OpenCode's question prompt) and `execute` (Code Mode). Later the same relay can carry approval prompts so Ask mode works.

**How the Antigravity plugin does it:** a local HTTP MCP server per session. When agy calls a relayed tool, the bridge ends the current step with a regular tool call (`providerExecuted: false`, finish reason `tool-calls`). OpenCode runs the tool and calls the model again with the result. The bridge returns that result to the waiting MCP call, and the same agy turn continues.

**Plan:**
1. **Relay server** (`src/mcp-relay.ts`, port adapted from the agy plugin):
   - HTTP MCP on `127.0.0.1`, random port, one per plugin instance, with a per-session URL path and a random token
   - exposes the tools from the OpenCode `context` hook snapshot (`subagent`, `question`, `execute`, and optionally others), sanitized names, enriched descriptions
   - instead of clearing `input.tools`, snapshot it per session first, then clear it
2. **Spawn:** add `--mcp-config '{"mcpServers":{"opencode":{"type":"http","url":"…/mcp/<session>?token=…"}}}'`, and set `MCP_TOOL_TIMEOUT` high enough for long subagents (hours), so Claude waits on the call.
3. **Turn spanning several steps** (the core change):
   - When the relay receives a call: close open blocks, emit `tool-input-*` and `tool-call` with `providerExecuted: false` under the OpenCode tool name, then `finish` with `tool-calls`, and close the stream **without** killing the CLI. Keep the process, translator state and pending MCP request on the session (`session.pendingRelay`).
   - The next `doStream` for that session whose prompt ends with the matching tool result: don't spawn and don't interrupt. Answer the pending MCP request with the result, attach a new stream controller to the same process and translator, and continue.
   - Any other `doStream` while a relay call is pending (a user message, an abort): reply to the MCP request with a cancellation error and continue as a normal new turn (interrupt as today).
   - Timeouts: if OpenCode never returns, the MCP request expires with an error and the CLI turn continues.
4. **Translator:** Claude reports the relayed call as its own `tool_use` (named `mcp__opencode__<tool>`). Suppress those blocks in `ClaudeStreamTranslator`, so there is no duplicate provider-executed card, and their `tool_result`.
5. **Questions:** with `question` relayed, add a line to the orchestrator prefix: "To ask the user something, use the `question` tool." Claude Code's own `AskUserQuestion` can't reach the user under `-p`.
6. **Per-session toggle:** "Code Mode" On/Off in the popover, persisted like the Chrome setting in `opencode-session-settings.json`. Default on.
7. **Prompt caching:** the MCP tool list changes the CLI's tool definitions, so the first turn after toggling rebuilds the cache once. Keep the relayed tool set stable per session (sorted, deterministic descriptions) so it doesn't change between turns.
8. **Tests:**
   - the relay call ends the step with a regular tool call and the process stays alive
   - the continuation resumes the same process and returns the result to MCP
   - a user message while pending cancels cleanly
   - an abort while pending
   - relayed `tool_use` blocks are suppressed
   - deterministic descriptors
9. **Live checks:**
   - Claude calls `subagent` (agent `explore`), and a child session appears in OpenCode's subagent list with the result back in Claude's turn
   - `subagent` with `model: "openai/gpt-6.2-sol"`
   - `question`: OpenCode shows the prompt, and the answer reaches Claude
   - the session map and cache stay intact across the steps

## Item 5 (follow-up to item 4): approval prompts, making Ask mode work (medium): done (no step split needed: the plugin API's `permission.assert` shows OpenCode's prompt and waits; also active in Accept edits)

**Plan:**
1. With the relay in place, start the CLI with `--permission-prompt-tool mcp__opencode__approve` when the mode is `default` (Ask).
2. The relay's `approve` tool turns Claude's permission request into OpenCode's permission prompt, through the same step-split mechanism or the plugin permission API if one exists (check the docs first), and returns `{"behavior":"allow"}` or `{"behavior":"deny","message":…}`.
3. Update the README (Ask is no longer read-only) and the GUI hint.
4. Tests and a live check: a `Bash` call in Ask mode shows OpenCode's approval prompt; allow and deny both work.

## Item 6: prompt-cache hygiene (small): done (the attachment and five-minute-TTL live checks are still open)

Checked against https://code.claude.com/docs/en/prompt-caching on 4 Dec 2026, using the live test transcripts.

**Already compliant (keep it that way):**
- Main-conversation `-p --resume` turns write `ephemeral_1h` (subscription within plan usage) and read the previous context from cache.
- Subagents write `ephemeral_5m`, the documented default.
- No `--append-system-prompt` or other system-prompt flags: a resumed conversation keeps its original system prompt, so Claude Code upgrades don't invalidate running threads.
- `--permission-mode` and `--effort` change per turn without invalidating the cache (Opus 5.5 and Sonnet 5.5 on a subscription).
- The spawn environment only scrubs auth variables; it never sets `FORCE_PROMPT_CACHING_5M`, `DISABLE_PROMPT_CACHING*` or `*_PROMPT_CACHE_TTL`.

**Plan:**
1. **Five-minute TTL for throwaway runs.** Title and `generate` requests run as separate `-p --no-session-persistence` processes. Claude Code treats them as main-conversation runs and writes their cache at the one-hour rate, although the conversation is never reused. In the bridge, set `CLAUDE_CODE_PROMPT_CACHE_TTL=5m` in the spawn environment for ephemeral runs only. Leave the main conversation and the user's own settings untouched.
   - Test: ephemeral spawns carry `CLAUDE_CODE_PROMPT_CACHE_TTL=5m`; primary turns don't set it.
   - Live check: a forced `generate` request writes `ephemeral_5m` in its transcript (run without `--no-session-persistence` once to inspect, or read the result's `usage.cache_creation`).
2. **Attachment turns and `--add-dir`.** Turns with attachments add `--add-dir <attachment dir>`. Per the doc a resumed conversation keeps its system prompt, so this should be cache-neutral, but it hasn't been observed.
   - Live check: in a resumed thread, attach an image. That turn's first call must still read the previous context from cache, with no large write. If it does invalidate, move attachments into a fixed per-profile folder passed on every turn, so the directory list never changes.
3. **Chrome toggles mid-conversation.** In the live test, the first call after Claude in Chrome loaded its tools read 14,997 and wrote 13,919 tokens, where about 25k should have hit: a one-time partial miss each time Chrome is switched on or off in a running thread. This is documented behaviour (tool definitions changed).
   - README: under Claude in Chrome, add "Turn it on at the start of a thread; switching it mid-thread costs one partial cache rebuild."
   - GUI: the toggle's hint text says the same when the session already has turns.
4. **Relay tools (item 4).** The relay's MCP tools are deferred by tool search like Chrome's, so turning Code Mode on or off mid-conversation is expected to cost the same one-time miss. Item 4 defaults Code Mode to on from the first turn and keeps the relayed tool set stable per session; the toggle hint should warn the same way as Chrome's.

**Expected costs, by design (document only):** switching a thread between Opus and Sonnet on the same profile is a model switch, so the next turn re-reads the conversation uncached. Switching to another profile or provider starts a new Claude session with a text handoff and a new cache.

## Order

1, 2, 3 and 6 are small and independent, and can go together in one round. Item 4 is the large one and comes next. Item 5 follows item 4.
