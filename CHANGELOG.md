# Changelog

## 0.4.3 (2026-12-06)

### Fixed
- **A turn waiting on your approval is no longer stopped.** 0.4.2's 30-minute silence limit counted an open approval prompt as silence: in Ask mode it stopped the turn and withdrew the prompt when nobody answered in time. The limit now waits while any approval prompt of the chat is open, as it already did for OpenCode tools.

## 0.4.2 (2026-12-05)

### Fixed
- **Background work is no longer cut off.** The prompt now goes to Claude Code as streaming input, kept open until Claude Code reports no background task running; it then exits by itself. Before, closed input made Claude Code stop a subagent's own background command once the main agent was done, so its result was lost. A turn whose background work goes silent for 30 minutes ends; Stop works as always.

## 0.4.1 (2026-12-05)

### Changed
- **Subagents, kept lean:** the chat gets one start line and one finish line per subagent (a woken background agent says "resumed"); what it is doing shows live and unsaved in the pill (`3 agents · Auto`) and the popover's **Running now** list, folded by default (`Running now · 3 agents · 2 tasks`).
- **Background commands aren't agents:** a subagent's own background commands count as its tools, with no lines or entries of their own; yours get only an end line and are listed as tasks, not counted as agents in the pill.
- **No leftovers in Running now:** the list follows Claude Code's own list of running background tasks, so an entry whose end notice never arrived no longer lingers.

## 0.4.0 (2026-12-05)

### Added
- **Settings** in Manage Claude Profiles: defaults for new chats (OpenCode tools, default on; approval mode, default Auto) and "Remember my last choice" (default off), one set for all profiles. A new chat follows them until its first message or a picked setting; existing chats keep their own.
- **Claude in Chrome on request:** browser tools are no longer loaded by default (like Claude Code itself). Claude has one small `use_browser` tool; when you ask for your real browser (e.g. e2e tests in a real browser) or a task needs one, OpenCode asks you (`claude.browser`, a one-time approval). Once allowed, the chat uses Chrome from your next message on; Claude checks for a connected browser and tells you how to connect one if none is. `/chrome on|off` still works in chat; the popover shows a read-only "Claude in Chrome: on in this chat" line. A profile whose own Claude Code setting enables Chrome by default is respected.
- **PDF attachments** now reach the Claude profiles (saved in the profile's private folder, opened with Claude Code's Read tool).

### Changed
- "Code Mode / Pure Claude" is now called **OpenCode tools**: one switch in the popover ("Subagents, questions, MCP"); the Claude in Chrome toggle and `/claude-chrome` command are removed.
- Each chat's approval mode is stored with the chat, so a plugin reload never falls back to Auto; picked settings that can't be saved fail visibly and change nothing.
## 0.3.0 (2026-12-05)

### Added
- **Code Mode:** Claude can use OpenCode's own tools (subagents, other models, the question form, MCP tools, ...) through a loopback MCP relay. A relayed call runs as a regular OpenCode tool call, and the same Claude process continues with its result. A message you send while tools run becomes a real follow-up turn. Toggle it per thread in the pill popover.
- **Approvals through OpenCode:** in Ask and Accept edits, every action Claude Code wants approved shows OpenCode's own permission prompt, under Claude's own actions (`claude.execute`, `claude.edit`, `claude.read`, `claude.fetch`, `claude.search`, `claude.<tool>`). OpenCode asks by default, remembers "Always" for the exact command or path, and honours your `permission` rules for these actions. A rejection with feedback goes back to Claude; a plain Reject stops the turn.
- **Live quota:** usage comes from Claude Code's own stream after every turn. The pill shows a circle that fills with usage (yellow from 75%, red from 90%, with the percent shown), the popover shows "% used" bars, and a usage-limit stop says which limit was hit and when it resets.
- OpenCode compaction, title and generate requests are handled (throwaway runs use a 5-minute cache TTL so they don't pay the one-hour cache-write rate).
- A notice when a turn is cut short by a plugin reload; an opt-in stream debug log (`CLAUDE_MULTIUSER_DEBUG_STREAM=1`).
- The Chrome toggle mentions that turning it on mid-thread rebuilds the prompt cache.

### Security
- The prompt is sent to `claude -p` over stdin, never on the command line (process listings, the Windows length limit, and cmd.exe parsing through `.cmd` wrappers, which now refuse `"`, `%`, `!` and newlines in arguments).
- Every profile spawn, `/usage`, sign-in and both terminal shims scrub one shared list of foreign auth/routing variables (API keys, auth tokens, `ANTHROPIC_BASE_URL`, custom headers, Bedrock/Vertex/Foundry switches), so a profile's subscription token never goes to another provider's endpoint.
- Attachments are stored in the profile's own folder (owner-only, hashed per thread, deleted with the thread) instead of a shared temp folder.
- Approval requests are only answered for a tool call Claude Code itself started, with exactly the input it streamed, once; the model can't put a prompt of its choosing in front of you.
- Removing or moving a profile revokes its relay tokens and deletes its relay config files.
- Plugin-written files are owner-only; on Windows, new plugin folders on a drive outside your user folder drop inherited access.
- Error text shown in the UI (and the debug log) masks tokens, keys, emails, your home path and a pasted sign-in code.

### Speed and cost
- Measured against the Claude Code CLI on the same prompts: follow-up turns write and read exactly the same cache tokens, one model call per turn, same 1-hour cache TTL.
- Opening the popover reuses a `/usage` result for 10 minutes (the session and weekly bars stay live from Claude Code's own stream) and waits 60 seconds after a failed one; Refresh always fetches.
- Thread-to-Claude-session links and per-thread settings are read from and merged into the profile's files (atomic writes), so plugin instances for different OpenCode locations never drop each other's entries: a lost link would mean a cold, full-price cache write.
- A reset fences turns still starting (also across plugin instances), and fails loudly if it couldn't be saved; quota from before a sign-in or from a profile's previous folder is never shown.
- The `claude` binary is resolved once per configured path instead of on every turn; Pure Claude skips the tool snapshot work.

### Fixed
- Compaction: persisted handoff records, no raw slash command over history, superseded results.
