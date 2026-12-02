#!/usr/bin/env node
import { spawn } from "node:child_process"
import { homedir } from "node:os"
import { join } from "node:path"
import { createInterface } from "node:readline"

const ORCHESTRATOR_PREFIX = [
  "Act as an orchestrator for this task.",
  "Break non-trivial work down and delegate to focused subagents/subsessions as needed:",
  "- research: codebase exploration, docs/API lookup, dependency discovery",
  "- analysis: architecture trade-offs, root-cause debugging, design specs",
  "- worker: focused code edits, refactors, test writing",
  "- reviewer: diff review, edge-case checks, test/lint verification",
  "Synthesize the results concisely for the calling agent.",
].join("\n")

const TOOL_SCHEMA = {
  name: "claude_delegate",
  description:
    "Delegate a task to a local Claude Code CLI orchestrator session (Opus 5.5, medium effort, 400k autocompact). " +
    "Use profile 'claude' (primary account) or 'claude1' (secondary account). Never switch profiles unless the user asks. " +
    "Pass sessionId from a previous call to resume the same session and reuse prompt cache.",
  inputSchema: {
    type: "object",
    properties: {
      profile: {
        type: "string",
        enum: ["claude", "claude1"],
        description: "Isolated Claude subscription profile ('claude' = ~/.claude, 'claude1' = ~/.claude1)",
      },
      task: {
        type: "string",
        description: "Clear task description for the Claude orchestrator session",
      },
      mode: {
        type: "string",
        enum: ["readonly", "edit"],
        default: "readonly",
        description: "'readonly' for research/analysis/reviews (plan mode); 'edit' when file modifications are needed (acceptEdits)",
      },
      cwd: {
        type: "string",
        description: "Project directory to run in (defaults to current working directory)",
      },
      sessionId: {
        type: "string",
        description: "Optional session_id from a previous claude_delegate call to resume the session and hit prompt cache",
      },
      effort: {
        type: "string",
        enum: ["low", "medium", "high", "max"],
        default: "medium",
        description: "Reasoning effort level (defaults to 'medium')",
      },
    },
    required: ["profile", "task"],
    additionalProperties: false,
  },
}

function runClaude(args, cwd, env) {
  return new Promise((resolve, reject) => {
    const child = spawn("claude", args, {
      cwd,
      env,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    })

    let stdout = ""
    let stderr = ""

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString("utf8")
    })
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString("utf8")
    })
    child.on("error", reject)
    child.on("close", (code) => resolve({ stdout, stderr, code }))
  })
}

async function handleToolCall(args) {
  const profile = args?.profile
  const task = args?.task
  const mode = args?.mode === "edit" ? "edit" : "readonly"
  const effort = args?.effort || "medium"
  const sessionId = args?.sessionId
  const cwd = args?.cwd || process.cwd()

  if (profile !== "claude" && profile !== "claude1") {
    return { isError: true, content: [{ type: "text", text: "Invalid profile: must be 'claude' or 'claude1'." }] }
  }
  if (typeof task !== "string" || !task.trim()) {
    return { isError: true, content: [{ type: "text", text: "Invalid task: must be a non-empty string." }] }
  }

  const configDir = join(homedir(), profile === "claude1" ? ".claude1" : ".claude")
  const permissionMode = mode === "edit" ? "acceptEdits" : "plan"
  const prompt = sessionId ? task : `${ORCHESTRATOR_PREFIX}\n\nTask:\n${task}`

  const cliArgs = [
    "-p",
    prompt,
    "--output-format",
    "json",
    "--model",
    "claude-opus-5-5",
    "--effort",
    effort,
    "--permission-mode",
    permissionMode,
  ]

  if (sessionId) {
    cliArgs.push("--resume", sessionId)
  }

  const env = {
    ...process.env,
    CLAUDE_CONFIG_DIR: configDir,
    CLAUDE_CODE_AUTO_COMPACT_WINDOW: "400000",
    DISABLE_TELEMETRY: "1",
    DISABLE_ERROR_REPORTING: "1",
  }
  // Always use subscription auth, never accidentally burn API credits
  delete env.ANTHROPIC_API_KEY

  try {
    const { stdout, stderr, code } = await runClaude(cliArgs, cwd, env)
    if (code !== 0) {
      const msg = [
        `claude_delegate (${profile}) failed with exit code ${code}.`,
        stderr.trim() ? `stderr:\n${stderr.trim()}` : "",
        stdout.trim() ? `stdout:\n${stdout.trim()}` : "",
      ]
        .filter(Boolean)
        .join("\n\n")
      return { isError: true, content: [{ type: "text", text: msg }] }
    }

    try {
      const parsed = JSON.parse(stdout)
      const header = [
        `[profile=${profile} mode=${mode} effort=${effort}]`,
        parsed.session_id ? `session_id: ${parsed.session_id}` : "",
        parsed.duration_ms ? `duration: ${(parsed.duration_ms / 1000).toFixed(1)}s` : "",
      ]
        .filter(Boolean)
        .join(" | ")
      const text = `${header}\n\n${String(parsed.result ?? stdout).trim()}`
      return { content: [{ type: "text", text }] }
    } catch {
      return { content: [{ type: "text", text: `[profile=${profile} mode=${mode}]\n\n${stdout.trim()}` }] }
    }
  } catch (err) {
    return { isError: true, content: [{ type: "text", text: `Failed to spawn claude: ${err.message}` }] }
  }
}

function send(msg) {
  process.stdout.write(`${JSON.stringify(msg)}\n`)
}

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity })

rl.on("line", async (line) => {
  const trimmed = line.trim()
  if (!trimmed) return

  let req
  try {
    req = JSON.parse(trimmed)
  } catch {
    return
  }

  const { id, method, params } = req

  // Notifications have no id
  if (id === undefined || id === null) {
    return
  }

  try {
    if (method === "initialize") {
      send({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: params?.protocolVersion || "2024-11-05",
          capabilities: { tools: {} },
          serverInfo: { name: "claude-delegate", version: "1.0.0" },
        },
      })
    } else if (method === "ping") {
      send({ jsonrpc: "2.0", id, result: {} })
    } else if (method === "tools/list") {
      send({ jsonrpc: "2.0", id, result: { tools: [TOOL_SCHEMA] } })
    } else if (method === "tools/call") {
      if (params?.name !== "claude_delegate") {
        send({ jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown tool: ${params?.name}` } })
        return
      }
      const result = await handleToolCall(params?.arguments || {})
      send({ jsonrpc: "2.0", id, result })
    } else {
      send({ jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } })
    }
  } catch (err) {
    send({ jsonrpc: "2.0", id, error: { code: -32603, message: err?.message || String(err) } })
  }
})
