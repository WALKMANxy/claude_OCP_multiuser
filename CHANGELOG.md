# Changelog

## 0.5.7 (2027-01-01)

### Changed
- Claude now compacts just before OpenCode would (at 328k for a 400k profile), whatever the profile's `autoCompactWindow`, and OpenCode then compacts its copy of the chat at once, without a model call. Long turns go on through it, and your next message rarely has to wait for a compaction.
- When you switch to another model or Claude profile after a compaction, it also gets the summary Claude wrote itself, not only the digest of the newest turns.

### Fixed
- A message with files or images sent while Claude works now reaches it during its turn, like a text message. It used to wait until Claude and all its background work were done.
- Messages that couldn't go to Claude at once (with files, or sent while it compacts) no longer wait for background commands to end, and are no longer lost when the turn ends first: the next turn gets them.
- OpenCode 2.7 treats a reply step that showed nothing as an empty answer and asks for a visible one. With a message just sent, that stopped the running Claude, cut off what it was starting, and lost messages still waiting. Steps no longer end empty, and that request no longer stops a running turn.
- `/compact` sent while Claude Code was already in a run of its own (background work just ended) was taken as done when that run ended. That showed "compaction timed out" and kept your messages out meanwhile.
- In a long turn, OpenCode compacted the chat after every step, over and over, without freeing anything. OpenCode compacts a 400k profile at 340k, but Claude only compacted at 367k, and it can't be asked to in the middle of a turn. Claude now goes first (see Changed), and a compaction by OpenCode that it hasn't followed yet no longer sets off another.
- Claude was made to compact a second time, minutes after it had compacted by itself in a turn.
- Chats were compacted too early after long turns: all of a turn's output was added to a context size that already held most of it (397k reported for a real 324k, in one case).
- When OpenCode compacted the chat in the middle of a turn, the answers of OpenCode tools that had just run (a subagent's result, your reply to a question) could be lost, and Claude was told they couldn't be recovered. OpenCode often prepares its summary ahead of time, so the plugin never saw them. They are now kept as soon as each tool ends.
- A switch to this plugin's models right after a compaction could lose the whole summary when the recent messages OpenCode keeps were long. The summary now keeps part of the room.
- When Claude took over a chat from another model and OpenCode compacted it during that first turn, your next message started a new Claude session from the digest, without what Claude had just done.
- A chat could stay busy after Claude had answered, when it finished just before OpenCode asked for the next step and background work was still running.
- A slash command sent while background work used an OpenCode tool in an idle chat was left unanswered.
- Several slash commands sent while Claude works now run one after the other, in the same reply, and each shows its answer. Later ones could be dropped, and an answer could stay hidden when background work had just reported.
- The context size could drop too low after a slash command that needs no model call (`/context`), so a compaction came late.
- A long handoff to this plugin's models could drop the newest part of the summary, and an emoji cut in two could end up in it.

## 0.5.6 (2026-12-31)

### Fixed
- When OpenCode compacted the chat because of a wake-up (background work ended), Claude compacted at once and was sent the whole checkpoint as if you had written it: a paid turn, answering nothing. The wake-up now only shows what Claude Code did, without a turn.
- When a subagent's result or another session's message set off the compaction, Claude got the whole checkpoint with it. It now gets just that message.

## 0.5.5 (2026-12-29)

### Added
- `session_send` can message sessions of other projects, by ID or title, not only the current project's. Sessions the chat isn't linked to still ask you first, and the prompt names the other project's folder. The receiving model is told the message comes from another project.
- `session_list` can list every project's sessions (`all_projects`) and search titles (`search`).
- `session_spawn` takes a reasoning effort with the model, as `provider/model#effort` (for example `codex-default/gpt-6.2-sol#high`). It used to fail with "Model unavailable".

### Fixed
- A workflow vanished from the pill and Running now as soon as it had launched, and its agents were never shown. It now stays listed until it ends (with a Stop button), and each of its running agents has its own row and is counted.
- An agent woken again with a message showed twice in Running now.
- `session_send` by title could pick the wrong chat, or the calling chat itself, when a title only contained the name. An exact title now always wins, and the calling chat is never a partial match.
- The pill could miss what was running in a chat opened while the plugins were still loading: its first request failed and wasn't made again. It is now retried.
- The pill left out running commands whenever agents ran too. It now says "3 running"; an older answer can no longer replace newer live status.
- A handoff that had to shorten a long checkpoint from another model cut its end, where OpenCode keeps the recent messages, your newest request among them. The summary is cut instead, and the recent messages are kept.
- Claude's report after a wake-up counted as Claude having seen the chat, so another model's turn just before it was never handed over.
- The compaction digest kept only the last section of a summary another model had written, losing its decisions and work state. All of it now carries over, within the size limit.
- When a wake-up arrived together with your message, Claude's next turn could hand over another model's turn a second time, in a new session that ended the background work. A message left unsent at a usage limit could also be skipped for good after a wake-up.
- A late event of a subagent's earlier run could take over its current one, which then stayed listed or lost its result.
- A workflow started by a subagent was hidden as if it were a command.
- An OpenCode tool call over the relay's 8 MB limit could end in a connection reset instead of a "too large" reply, mostly on Windows.

## 0.5.4 (2026-12-26)

### Fixed
- The popover's Quota & resets card could go blank, or show older figures than the pill, when a refresh failed or answers arrived out of order.
- OpenCode's plugin consent dialog showed an old version number for the plugin.
- On OpenCode 2.6+, Claude could answer twice: a step the plugin ends itself without showing anything (a message sent with Send now, one Claude already had, a side question, Claude finishing just after Send now) made OpenCode ask Claude again for a "visible response". Such a step now ends the turn quietly.
- Every message started a new Claude session that got the whole chat again as text (more tokens, no prompt cache, no memory of earlier tool use) once a crash or power cut had left the profile's chat records blank: the plugin wouldn't write over a file it couldn't read, so it could no longer save which Claude session a chat uses, nor any chat setting. A blank file is now written afresh, and the plugin flushes its files to disk before replacing them, so a crash can no longer blank them.
- On OpenCode 2.6+, the plugin couldn't tell which of a chat's messages Claude already had, nor what a compaction left undelivered: OpenCode 2.6 no longer passes a message's details on to the model. A message could be given to Claude again, or left out. Each message's tag now travels in a hidden marker the plugin removes before Claude sees the prompt.
- On OpenCode 2.6+, a subagent's result, or a message from another session, reached Claude only once its whole answer had ended. It now arrives mid-answer, like a message sent with Send now.

## 0.5.3 (2026-12-22)

### Added
- `/claude-refresh-models`, and Refresh models in Manage: asks for every profile's model list now instead of after up to 6 hours. A profile that gives no answer keeps its list.

### Fixed
- On OpenCode 2.6+, the quota message stayed on screen until dismissed; it now closes after 10 seconds.
- Checking the quota of a signed-out profile says to sign in to it, instead of Claude Code's "Please run /login", which isn't an OpenCode command.
- A model list that arrived while the plugin was still starting could fail to reach the model selector.
- The credentials expiry warning could show the date as an ISO timestamp.

## 0.5.2 (2026-12-21)

### Added
- Chats can start and message other OpenCode sessions of the same project, on any model (three tools shared with the Codex and Antigravity plugins, registered once). `session_spawn` starts a session, by default a child of the chat, so it shows under that chat and its reply comes back; asked for a separate session, it starts a top-level one in your session list, which answers you. `session_send` messages another session by ID or title, naming the sender: the chat's parent, children, siblings, the sessions it started and those that wrote to it need no approval, any other session asks you first. `session_list` lists the project's sessions. Only sessions of the same project can be reached (outside git, of the same folder), a fork gets none of the original's links, and a chat that takes in 20 messages from other sessions without you stops sending until you write. OpenCode's own session create and move calls are refused: new sessions go through `session_spawn`.
- In Claude chats, Claude is told its OpenCode session and what "session" means there. Claude Code's `ListAgents`, which lists Claude Code sessions outside OpenCode, is off; Claude Code sessions outside OpenCode can't message the chat; and every `SendMessage` is checked by the plugin, so it only continues the chat's own subagents.

## 0.5.1 (2026-12-20)

### Added
- A `subagents` tool, for any model in OpenCode: it lists the subagent sessions the chat started, newest first, with each one's state (running, succeeded, failed, interrupted), agent, description, session ID and when it started and ended (`running_only` to see just the running ones). A chat that lost track of its subagents, after a compaction for example, can check instead of guessing. If another plugin already registered a `subagents` tool, that one is kept.

### Fixed
- Messages Claude never got were lost. When the plugin answered a request itself (a usage-limit notice, for example), the next turn sent Claude only the newest message, so everything in between was dropped: in a real chat, four subagents finished while the profile was at its limit, their results never reached Claude, and it reported them as still running for an hour. With 0.5.0's usage-limit guard every message during a limit would have been lost this way. The plugin now keeps a record of which messages it gave Claude Code (kept in the profile's folder, so a restart doesn't forget it) and every turn sends, before the new message and in order, each message since Claude's last real reply that Claude hasn't had. A local notice no longer counts as a reply. A message sent into a running turn, or with a follow-up, counts as given only once it is written to Claude Code; if that write fails, the next turn sends it. A Claude Code command (`/context`, `/compact`) still runs on its own, and what waited is sent with the next message.
- An OpenCode compaction after a plugin or service restart, or one OpenCode prepared in the background and applied minutes later, started a new Claude session from the plugin's digest instead of continuing Claude's own, which has the whole conversation: the plugin couldn't prove the summary was Claude's own, because the proof was kept in memory. The compaction now also records, in OpenCode's own record of it, that only Claude's turns were summarized, the Claude session they belong to, and the messages Claude hadn't been given. When the checkpoint comes back, that is enough: Claude compacts its own session in place and gets those messages with the next one. A checkpoint after another model's turns, or from before a reset, is handed over as before.
- The compaction digest (kept for other models, and given to a new Claude session after a handoff) nested the previous digest in its objective, cut to 300 characters, so after a few compactions it held a summary of a summary and little else. It now carries the previous digest's objective forward and keeps the newest part of its context under "Earlier (from the previous summary)", ahead of what was said since.

## 0.5.0 (2026-12-19)

### Added
- OpenCode Desktop 2.6+ support for the desktop GUI. 2.6 replaced Electron with Rune and no longer loads the `dist/gui-experimental.cjs` bundle (OpenCode logged "legacy Electron .cjs GUI bundle is no longer supported" and the composer pill and Claude Controls popover were gone). The package now also ships a Psychoscript GUI in `gui/` (`plugin.toml` + `init.ts`, no build step): the composer pill (mode, running agents, quota circle), the Claude Controls popover (status, sign-in, approval mode, Running now with Stop/Background, quota & resets, Reset session), the profile manager with settings for new chats (OpenCode tools is set there), the Add profile dialog, and the `/claude-add-profile`, `/claude-profiles`, `/claude-reset` and `/claude-usage` commands.
- Both GUIs ship in one package and the plugin picks the one the running OpenCode loads. OpenCode reads a GUI from a single `./gui-experimental` export, and no target serves both versions, so the package ships the 2.6+ GUI (`gui/plugin.toml`) and the server half asks the running OpenCode's own resolver which format it loads. On OpenCode 2.5 and older it points the installed package's export at the legacy bundle and, because OpenCode only re-reads that export when its server starts, restarts the background service (`opencode service restart`) once: only within a minute of the service starting, so no session is interrupted, and once per plugin version. Turn the restart off with `"guiAutoRestart": false` (then restart OpenCode yourself once), or the whole switch with `"guiAutoSwitch": false`. A git checkout used as a `file://` plugin switches too.
- Each profile in Manage has a Check usage fold that shows its quota & resets, so you can check the other profiles without switching to them.

### Changed
- On OpenCode 2.6+, profiles whose `autoCompactWindow` is above 432k report 432k and Claude Code compacts there. OpenCode 2.6 caps every Claude model at 432k whatever we report, so a 1M profile showed 1M in the popover while OpenCode compacted near 367k, and Claude Code never reached its own threshold. The plugin asks OpenCode whether its `opencode.provider.claude-context-caps` plugin is active (it isn't on 2.5 and older, or when you opt out), so the cap applies only where OpenCode applies it.

### Fixed
- A profile that hit its usage limit no longer starts new turns until the limit resets: the chat gets the limit notice at once, instead of Claude Code being started again and rejected each time. Some Claude Code versions report the limit only as their final message ("You've hit your 5-hour limit · resets ..."); that is now recognised too, and only that exact message, so Claude's own replies are never mistaken for it. A usage refresh that shows quota left again lifts the block early. A subagent that hits the limit ends with an error, so the main chat knows it failed.

## 0.4.15 (2026-12-18)

### Changed
- Each profile lists the models its account has in OpenCode's model picker, instead of a fixed Opus 5.5 and Sonnet 5.5: the plugin asks the profile's Claude Code for its list (no model call), in the background, keeps it in the profile's folder and asks again every 6 hours. That adds Fable and Haiku, and the older versions Claude Code offers the account (for example Opus 4.6 to 5, Sonnet 5, Haiku 4.5). Each model gets the effort levels Claude Code reports for it. Until the first answer, and if Claude Code can't be asked, the list is Opus 5.5 and Sonnet 5.5 as before. Claude Code lists the older versions only with its feature flags, so this one call runs with telemetry on; chats keep it off.

## 0.4.14 (2026-12-18)

### Changed
- Profiles show their family in OpenCode's model picker: a profile named "work" now appears as "Claude · work", so profiles of the Claude and Codex plugins with the same name are told apart. A name that already says it ("claude1", "Work Claude") is shown as it is. Only the displayed name changes: provider IDs, and so existing chats and settings, stay the same.

## 0.4.13 (2026-12-18)

### Fixed
- After an automatic compaction that kept several recent messages word for word (OpenCode keeps the latest stretch of a chat when it compacts), Claude could get an old message it had already answered instead of your new one, and act on it again. The plugin took the last message of what OpenCode summarized as the one still to be answered; OpenCode had kept that message's answer, and your new message, outside the summary. The plugin now remembers each message as you send it, and when the kept stretch goes past what it recorded, it gives Claude the messages Claude hasn't had, checked against the kept stretch: Claude compacts in place and gets your new message. If another model replied in the kept stretch, or a message can't be rebuilt (attachments, or a plugin restart in between), the chat is handed over as before. Checked live: Claude stayed in its session through the compaction and answered the new question.
- The plugin's record of which messages Claude has already been given was never filled in real use (the model request carries no message IDs), so after a compaction the plugin couldn't tell an answered message from a new one. It is now taken from the request's context, where the IDs are.
- Reminders and wake-ups Claude set for itself never fired: Claude Code's own CronCreate and ScheduleWakeup only run inside a running Claude Code, and the plugin ends it once a turn has nothing left running (a "durable" cron is only noticed by the next Claude Code, after the time has passed). Of 21 such timers in real use, none fired. Those tools are now unavailable, and in Code Mode Claude is told to use OpenCode's automations instead, which OpenCode runs and which wake the chat by themselves. Checked live: Claude set a 2-minute reminder through OpenCode, Claude Code exited, and the reminder woke the chat on time and Claude did the task.

## 0.4.12 (2026-12-15)

### Fixed
- A subagent run on Claude (an OpenCode subagent chat) counted as finished while Claude Code still ran its background work: since 0.4.5 a turn ends once only background commands are left, and in a subagent's chat each end hands the parent another "completed" result, while each wake starts the subagent again. A subagent's turn now stays open until its background work and Claude's reaction to it are done, so its result means done, and nothing wakes it afterwards. Stopping (or cancelling) a subagent now stops its background work too, instead of keeping Claude Code alive for it.

## 0.4.11 (2026-12-15)

### Fixed
- When a Code Mode turn ended while OpenCode was running one of Claude's tools (you stopped it, the long tool wait ran out, or the plugin reloaded), the tool's result resumed Claude Code with your last message again, so Claude redid what you'd asked. The result now ends with a short note, Claude gets nothing until you send a message, and nothing running is stopped.
- One OpenCode event handler failing (Stop, steer, delete) ended event handling for the rest of the plugin's life, so later Stops and deletes were ignored. Each event is handled on its own now, and a failure is logged.
- Live reload of the profile registry stopped for good after a file-watcher error (for example when its folder was briefly removed), until a profile was added or removed. The watcher is now started again after 5 seconds.
- Sending the sign-in code to a sign-in process that had already exited could crash the plugin. The sign-in now ends as failed instead.

## 0.4.10 (2026-12-14)

### Fixed
- OpenCode's automatic compaction still stopped Claude Code's background work in 0.4.9, every time. Checked against a real OpenCode compaction: the summary OpenCode asks for includes the new message that triggered it, which Claude hasn't had yet, so the plugin never marked the summary as Claude's own. And the request after the compaction has only the checkpoint, with that message folded into its recent context as text. The plugin now keeps its own record of the summaries it makes, with the messages since Claude's last reply, and when the checkpoint comes back puts those messages back after it. The running Claude Code compacts in place and gets your message as it would have; its background work goes on. After a plugin restart between the compaction and the next request, the chat is handed over as before.

## 0.4.9 (2026-12-14)

### Fixed
- OpenCode's compaction still stopped background work in 0.4.8, in the way it really happens. OpenCode keeps the newest messages as they are and summarizes the older part, which then ends with the message the first kept reply answers (often a wake-up), not with a reply. The plugin read that as turns Claude had never seen and handed the chat to a new Claude Code, stopping everything the running one did. A user message the plugin already gave Claude Code now counts as seen, so the running Claude Code compacts in place and its background work goes on. After a plugin restart, or for messages Claude never got, the chat is handed over as before.
- Sending a file or image while Claude Code ran background work (a dev server, a subagent) stopped that work, and the next message without a file stopped it again. Only a turn with a file gave Claude Code the folder where attachments are saved, and that folder can only be given when Claude Code starts, so each change started a new Claude Code. The folder is now given on every chat turn, and attachments no longer restart anything.

## 0.4.8 (2026-12-13)

### Fixed
- Background subagents were stopped, without asking, when OpenCode compacted the chat while they worked (most often when a finished subagent woke the chat just as OpenCode auto-compacted). The plugin started a new Claude Code to apply the compaction. The running Claude Code now compacts its own conversation and then answers, and its background work runs on.
- When a reply that follows another model's turn has to restart Claude Code, its notice says so, instead of blaming a settings change.
- A background subagent that ends its turn to wait for its own background command (a long test run, say) disappeared from Running now, and its commands are never listed on their own, so for the whole wait nothing showed it was alive. Claude Code reports such a pause as "completed". The subagent now stays in Running now as "Waiting for its own background work" until Claude Code resumes it, the chat gets a "waiting" line instead of a "completed" one, and when Claude Code answers the pause on its own, the chat is woken with "A subagent Claude Code started is waiting on its own background work" rather than "Background work … has finished".

## 0.4.7 (2026-12-12)

### Fixed
- Chats started on a Claude profile get a real title. The plugin named them from the text of OpenCode's title request, which starts with OpenCode's own instructions, so every such chat was called "Here is the first message of the conversation: <message> ...", and regenerating gave the same. Titles now come from Haiku.
- Title and other one-off runs get OpenCode's instructions for them, and skip Claude Code's agent prompt, tools, MCP servers, skills and CLAUDE.md files (which could also steer the title), so a title costs well under a thousand tokens instead of a full agent start.

## 0.4.6 (2026-12-12)

### Added
- `/btw <question>` asks Claude a side question without touching the conversation, using Claude Code's own `/btw`. Sent with send now while Claude works, even during a hung command, the answer shows in the running reply at once. While the chat is idle, the live process answers it as a short local reply. With no live process, a one-off copy of the session with no tools, not saved, answers. Neither the question nor the answer reaches Claude's conversation.
- Running now has a Background button next to Stop for a foreground command or subagent. It moves just that task to the background (Claude Code's own Ctrl+B), so Claude is free to answer again while it keeps running. New chats also ask Claude to run long or hang-prone commands in the background from the start.
- An OpenCode tool call made by background work while the chat is idle wakes the chat, runs there like any other OpenCode tool call, and the chat goes idle again with the same process. It used to fail.

### Changed
- Background subagents no longer hold the chat. Once Claude has replied, the request ends and your next message goes to the same process, which answers while the subagents keep working. When one finishes, Claude's report wakes the chat.
- Stop ends only Claude's current answer whenever background work is running, and that work carries on. Claude Code's plain interrupt would kill every background subagent.
- A change that needs a new Claude Code process while background work runs (effort, Ask or Accept edits, OpenCode tools, an attached file) now asks first, listing the work it would stop. Declined or left unanswered, the running process answers with its current settings and keeps the work; the new settings apply once it ends.
- A run silent for 30 minutes is no longer stopped. The reply shows a notice naming what is still running and how to get Claude back (Background, `/btw`, Stop). Only a run silent for two hours is stopped, sparing background work.
- The two-hour limit for a process kept for background work counts only time without output, so a subagent at work is never stopped by it.

### Fixed
- Rejecting an approval request from background work while the chat is idle only denies it, instead of stopping Claude Code.
- Stop, or OpenCode ending its run, while background work's OpenCode tool call is in progress fails that call and keeps Claude Code running, instead of killing it.

## 0.4.5 (2026-12-11)

### Changed
- A command Claude leaves running in the background (a dev server, a test run) no longer holds the chat busy. When Claude has finished its reply and only standalone background commands are still running, the request ends and the chat is free; Claude Code stays alive for the command, and your next message goes to the same process. When the command finishes and Claude reacts on its own, the chat wakes and shows it. A subagent Claude is still waiting on keeps the turn open as before.
- The model is switched on the process kept for a background command, and so is the switch from Auto to Plan (Claude Code only enters Auto on a process started in it, so Plan to Auto starts a new one). Changing the effort, the Ask or Accept edits modes, the OpenCode tools or attaching a file starts a new process and stops the command; the chat says so. Reset, deleting the chat and closing OpenCode stop it too, and so does two hours without the chat. When every command has ended and Claude doesn't react, the process exits by itself.
- Running now has a Stop button for each background command and subagent (foreground or background): it stops just that one through Claude Code, without a model turn, and Claude carries on.
- Stopping a request while only background commands are left running interrupts Claude's current run and keeps the process and its commands, instead of killing everything.

## 0.4.4 (2026-12-11)

### Added
- Send now: a text message sent while Claude is working goes to Claude Code at once and is answered in the same turn, with or without OpenCode tools. The message shows in the chat where Claude read it, even when it arrives during a long command. Switching it to queue after Claude took it continues the same turn.
- Claude Code compacts its own session where OpenCode compacted: once OpenCode applies its checkpoint, the next turn first runs `/compact` (shown as "Compacting context…"), once per checkpoint. If that fails or times out, your message still goes ahead.

### Changed
- Each profile reports its `autoCompactWindow` as the model's context window, so OpenCode's meter and compaction trigger follow Claude Code's own compaction point, and the meter uses the size after a compaction.

### Fixed
- OpenCode tool results are no longer lost when a compaction hides them while Claude waits for them. They are recovered from the chat's history, failures stay failures, and Claude is warned before any lost result is retried.
- An OpenCode tool call made while Claude's own tool is still running goes to OpenCode at once. Before, it waited and failed after two minutes, so a subagent started next to a long command never ran.
- After a plugin reload, the plugin recovers from storage which chat a compaction checkpoint belongs to, and Stop still works while that is being read.

## 0.4.3 (2026-12-06)

### Fixed
- The 30-minute silence limit introduced in 0.4.2 no longer stops a turn while an approval prompt is open. Previously, waiting on an Ask-mode prompt counted as silence and withdrew the prompt; it now pauses the timer while any approval prompt for the chat is open, matching OpenCode tool calls.

## 0.4.2 (2026-12-05)

### Fixed
- Background work is no longer cut off when the main agent finishes. Prompts are now sent to Claude Code as streaming input that stays open until Claude Code reports no running background tasks, then exits cleanly. A turn whose background work goes silent for 30 minutes still ends, and Stop works as before.

## 0.4.1 (2026-12-05)

### Changed
- Subagent output in chat is limited to one start line and one finish line per subagent (a resumed background agent says "resumed"). Live progress stays unsaved in the pill (`3 agents · Auto`) and the popover's Running now list, folded by default (`Running now · 3 agents · 2 tasks`).
- Background commands are no longer counted as agents: a subagent's own background commands count toward its tool total with no separate lines or entries, and user-initiated background commands get only a finish line and appear as tasks rather than agents in the pill.
- Running now tracks Claude Code's own list of running background tasks so entries whose finish notice never arrived do not linger.

## 0.4.0 (2026-12-05)

### Added
- Settings in Manage Claude Profiles for new-chat defaults (OpenCode tools, default on; approval mode, default Auto) and "Remember my last choice" (default off), shared across all profiles. New chats follow these until their first message or an explicit pick; existing chats keep their own settings.
- Claude in Chrome on request: browser tools are no longer loaded by default. Claude gets a `use_browser` tool that triggers a one-time `claude.browser` approval prompt when you ask for your real browser or a task needs one. Once allowed, the chat uses Chrome from the next message on, and Claude checks for a connected browser if none is open. `/chrome on|off` still works in chat, the popover shows a read-only "Claude in Chrome: on in this chat" line, and profiles whose Claude Code setting enables Chrome by default are respected.
- PDF attachments are now forwarded to Claude profiles (saved in the profile's private folder and opened with Claude Code's Read tool).

### Changed
- Renamed "Code Mode / Pure Claude" to OpenCode tools ("Subagents, questions, MCP" switch in the popover) and removed the Claude in Chrome toggle and `/claude-chrome` command.
- Each chat's approval mode is stored with the chat so a plugin reload never falls back to Auto; settings that fail to save now report the error and make no partial change.

## 0.3.0 (2026-12-05)

### Added
- Code Mode: Claude can call OpenCode's own tools (subagents, other models, the question form, MCP tools, ...) over a loopback MCP relay. Relayed calls run as regular OpenCode tool calls while the same Claude process waits and continues with the result, and a message sent while tools run becomes a real follow-up turn. Toggleable per thread in the popover.
- Approvals through OpenCode in Ask and Accept edits under Claude-specific actions (`claude.execute`, `claude.edit`, `claude.read`, `claude.fetch`, `claude.search`, `claude.<tool>`). OpenCode asks by default, remembers "Always" for the exact command or path, and honors your `permission` rules. Rejecting with feedback sends it back to Claude; a plain Reject stops the turn.
- Live quota from Claude Code's stream after every turn: a filling circle in the pill (yellow from 75%, red from 90%, with percentage), "% used" bars in the popover, and usage-limit stops showing which limit was hit and when it resets.
- Local handling for OpenCode compaction, plus title and generate requests (throwaway runs use a 5-minute cache TTL instead of paying the 1-hour cache-write rate).
- Notice when a turn is cut short by a plugin reload, and an opt-in stream debug log (`CLAUDE_MULTIUSER_DEBUG_STREAM=1`).
- Note on the Chrome toggle that enabling it mid-thread rebuilds the prompt cache.

### Security
- Prompts are sent to `claude -p` over stdin instead of the command line (avoiding process listings, the Windows command-length limit, and `cmd.exe` parsing through `.cmd` wrappers, which now reject `"`, `%`, `!`, and newlines in arguments).
- Every profile spawn, `/usage` call, sign-in, and terminal shim scrubs a shared list of foreign auth and routing variables (API keys, auth tokens, `ANTHROPIC_BASE_URL`, custom headers, Bedrock/Vertex/Foundry switches) so a profile's subscription token cannot leak to another provider's endpoint.
- Attachments are stored in the profile's own folder (owner-only, hashed per thread, deleted with the thread) rather than a shared temp folder.
- Approval requests are only answered for tool calls Claude Code itself started, with the exact streamed input, once; the model cannot fabricate a prompt.
- Removing or moving a profile revokes its relay tokens and deletes its relay config files.
- Plugin-written files are owner-only; on Windows, new plugin folders on a drive outside your user folder drop inherited access.
- UI errors and debug logs mask tokens, keys, emails, your home path, and pasted sign-in codes.

### Speed and cost
- Follow-up turns match the Claude Code CLI on the same prompts: same cache write/read tokens, one model call per turn, same 1-hour cache TTL.
- Opening the popover caches `/usage` for 10 minutes (session and weekly bars stay live from the stream) and waits 60 seconds after a failure; Refresh always fetches.
- Thread-to-session maps and per-thread settings use atomic read-merge-write so plugin instances for different OpenCode locations do not overwrite each other's entries and cause cold cache writes.
- Resets fence turns still starting (including across plugin instances) and fail loudly if they cannot be saved; quota from before a sign-in or from a profile's previous folder is never shown.
- The `claude` binary is resolved once per configured path instead of on every turn, and Pure Claude skips tool-snapshot work.

### Fixed
- Compaction handling for persisted handoff records, raw slash commands over history, and superseded results.
