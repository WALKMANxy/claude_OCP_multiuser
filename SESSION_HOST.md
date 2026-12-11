# Session host: a chat that is always reachable

Goal: a Claude chat in OpenCode behaves like Claude Code's own terminal. You can always type,
ask "is everything okay?", stop the current answer without losing background work, and move
a hung command out of the way. Nothing is refused while background work runs.

## 1. What Claude Code gives us (Phase 0 probes, Claude Code 2.1.332, 11 Dec 2026)

Probed on `claude-work-masamune` with `-p --input-format stream-json --output-format stream-json`.
Scripts and logs: `D:\coding\wt\probes` (not part of the repo).

| # | Probe | Result |
|---|---|---|
| A | User message written while only a background subagent runs (after the result) | A new run starts at once (~0.1 s, own `system/init` and `result`), answered in ~1 s. The subagent keeps running. When it finishes, Claude Code starts a run by itself to report it. |
| B | User message written during a foreground command | Read at the next tool boundary and folded into the **same** run: one result ("slept\n\nBANANA"). |
| C, E | Plain `interrupt` while a background subagent runs | Result in ~50–100 ms, **and every background subagent is killed**, also ones launched in earlier runs. Background shell commands survive. |
| G | `interrupt` with `spare_background_tasks: true`, a background subagent mid-command | Result in 27 ms; only the main run's foreground command is stopped. The subagent and its own command carry on. |
| F | `side_question` `{question}` during a foreground command | Answered in 1.7 s from the live conversation (knew the foreground command and the subagent were running). The main loop and its work are untouched. |
| F | `background_tasks` `{}` (Ctrl+B) during a foreground command | The command moves to the background; the run ends ~2.3 s later and Claude is free. Without `tool_use_id` it also backgrounds **subagents' own** foreground commands (the subagent then ends early, its command lives on), so the host always passes `tool_use_id`. |
| D | `--resume <id> --fork-session` on a **live** session | Works in ~2 s, sees the transcript, the original process is unaffected. |
| A | Closing stdin while background shells run | Claude Code kills them and exits (known; why 0.4.5 parks). |

Other native requests found in the binary: `interrupt` `{send_now: true, for_user_message_uuids}`
(the terminal's send-now key: not a stop, cancels nothing; advertised as `interrupt_send_now_v1`),
`cancel_async_message` `{message_uuid}`, `stop_task`, `end_session`, `get_context_usage`.
`system/init` lists `capabilities`; the host reads them instead of assuming a version.

**Consequences**
- Case "Claude waiting on a background subagent" is fully solvable: input while idle starts a run at once.
- Case "Claude blocked in a foreground command" is solvable too: `side_question` answers without
  waiting, and `background_tasks` frees Claude without killing the command.
- Our Stop must never send a plain `interrupt` while subagents run (0.4.5's `tryInterrupt` only
  does it when only shell commands are left, so it never hit this). Always send
  `spare_background_tasks: true`.
- A `/btw` via `--fork-session` is unnecessary: `side_question` is native, cheaper (same process,
  same prompt cache) and sees the live turn. Fork stays as the fallback when the process is gone.

## 2. Architecture

### 2.1 One host per chat
`ClaudeSessionHost`, keyed by profile + OpenCode session, owns:
- the `claude` process, its stdin/stdout, `ClaudeStreamTranslator`, task list and live settings
  (model, permission mode, `spawnKey`);
- the **run state**: `idle` or `running` (with the OpenCode request currently attached, if any);
- an output buffer for runs no request is attached to (wake-ups);
- the Code Mode relay state of the current run (today's `relayPending`, `dispatched`, steps).

It starts on a chat's first request and ends on Reset, chat delete, profile removal, plugin
dispose, a settings change that needs a new process, the idle cap, or a crash (the next request
starts a new one with `--resume`, as today).

### 2.2 Requests and runs
- **One Claude run = one OpenCode turn.** A turn ends at that run's `result`, never at process
  exit. Background agents and shells never hold a turn; they live on the host.
- **A request while idle** writes the prompt; the run it starts is attached to the request.
- **Send now while running** (OpenCode inbox `steer`): written to stdin at once; Claude Code
  folds it into the current run at the next tool boundary (probe B). The existing step handover
  keeps the reply placed after the message. No `pendingResult` refusal: once the run's result
  is out, the turn ends and the inbox delivers the message as a normal request, which starts the
  next run on the same process at once (probe A).
- **Queued messages** need nothing special: OpenCode delivers them after the turn, i.e. right
  after the result.
- **A run Claude Code starts by itself** (a task finished, probe A) with no request attached:
  output is buffered and the chat is woken (`wakeSession`), exactly as 0.4.5's parked wake-ups,
  now for subagents too.
- **Code Mode relay** is unchanged in substance: a relayed call ends a step; the run continues
  across steps; the host keeps the run's relay state instead of a closure.

### 2.3 Stop and hung work
- **Stop (OpenCode's stop)**: `interrupt` with `spare_background_tasks: true`. The turn ends with
  the interrupted run's result. If no result arrives within ~5 s, the process is killed (the
  only kill path besides dispose/reset).
- **Running now** lists foreground commands and foreground subagents too, each with:
  - **Background** (`background_tasks` with its `tool_use_id`): frees Claude, keeps the work;
  - **Stop** (`stop_task`): ends that task only;
  - **last activity** ("no output for 6 min").
- **Ask without interrupting**: a message starting with `/btw ` goes to `side_question`; the
  answer shows as a local reply and is not added to Claude's conversation (native semantics).
  With no live process, it uses `--resume --fork-session` (probe D).
- **Watchdog**: a run silent for long is no longer killed. The chat gets a notice with the
  silent task named and the Background / Stop actions; only a process that ignores a spare
  interrupt is killed.

### 2.4 Settings
- Model and plain permission modes: switched live (`set_model`, `set_permission_mode`), as today.
- A change that needs a new process (Code Mode tools, Chrome, bypass when not started in it,
  Plan → Auto): with background work running, the chat says what will be stopped and asks first
  (`question`); otherwise it restarts as today.

### 2.5 Prompt
One line in the orchestrator prefix: run tests, builds and servers that may take long or hang
in the background and poll them. Fewer foreground hangs to begin with.

## 3. Phases

Each phase: its own commits on `feat/session-host`, tests that fail on the old code where
behaviour changes, a fresh reviewer before merging into `dev`.

0. **Probes and this doc.** Done.
2a. **Subagents park too** (done first: small, targeted, on 0.4.5's parking, which already lets
   a process outlive its request): after the reply, background subagents no longer hold the
   turn; Stop sends the spare interrupt; the parked cap counts quiet time, not total time.
   Done, with review fixes: rejecting a background approval while idle only denies it; output
   of background subagents still counts during an interrupt.
4a. **`/btw`** (done early: it is the direct answer to "is everything okay?"): `side_question`
   on the live process, from send now during a run (the answer shows in the running reply at
   once) or as a normal message while parked; a one-off `--fork-session --no-session-persistence
   --tools ""` run when no process is live (verified for real).
3. **Hung work.** Done:
   - Running now lists foreground commands and subagents, with Background (`background_tasks` +
     `tool_use_id`) and Stop.
   - The prompt line asks Claude to run long or hang-prone work in the background.
   - Watchdog: after 30 min without output, the reply gets a notice naming what runs and the way
     out (Background, `/btw`, Stop). Nothing is killed. Only a run silent for 2 h in all is
     stopped, with the spare interrupt when background work runs, so that work survives.
   - Restart question: a message that needs a new process while background work runs shows
     OpenCode's permission prompt (`claude.restart`, the work listed). Declined or unanswered
     (5 min), the running process answers with its current settings and a notice, and it is
     kept for later messages until it ends.
2c. **Code Mode while idle.** Done: a background subagent's relayed OpenCode tool call wakes the
   chat (`RELAY_WAKE_TEXT`). The woken turn runs the call as a regular tool step, hands the
   result back, and parks again (`finish` raw `background_relay`) unless the main agent started
   a run meanwhile, in which case the turn ends with that run's result as usual.
2b. **Native turns.** Reached without a separate step. A turn ends at its run's `result`: it
   parks when background work runs, else input closes after `IDLE_CLOSE_MS` (1.5 s) of an empty
   task list. Steer is refused only inside that 1.5 s window, and OpenCode then delivers the
   message as a normal request to the next run. Wake-ups cover every self-started run.
1. **Extract the host** (no behaviour change). Deferred. Every behaviour above works on the
   existing closure, which 280 tests cover. Moving roughly 1,500 lines of closure state into a
   class is pure risk for the plugin in daily use. It is worth doing only when a feature needs
   one host to outlive its request's closure, for example keeping an idle process for
   start-up speed (see the open questions).
5. **Codex and Antigravity**: same model on their APIs (`turn/steer`, background terminals, ACP
   sessions), after their own probes. Each on its own `feat/session-host` branch and worktree
   (`D:\coding\wt\codex-session-host`, `D:\coding\wt\agy-session-host`), with its own
   `SESSION_HOST.md`.

## 4. Open questions
- How OpenCode shows a turn whose request ended while Claude Code went on (a self-started run):
  today's wake-up text, or a quieter synthetic turn.
- Idle cap for a host with no background work: today the process exits after the result
  (stdin closed). Keeping it alive saves start-up time (~0.5 s) but holds memory; proposal:
  close after 10 min idle with no tasks.
- A kept process (restart declined) runs with its old approval mode. If the change was Auto to
  Ask, its tools still run without prompts until it ends. The notice says so; a stricter
  option is to refuse "keep" when the change tightens approvals.
