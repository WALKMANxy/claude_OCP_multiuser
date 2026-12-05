# Changelog

## Unreleased (0.3.0)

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

### Fixed
- Compaction: persisted handoff records, no raw slash command over history, superseded results.
