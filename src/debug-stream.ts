import { appendFileSync, mkdirSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

/** Opt-in: CLAUDE_MULTIUSER_DEBUG_STREAM=1 logs each turn's raw stream for diagnosis. */
export const DEBUG_STREAM_ENV = "CLAUDE_MULTIUSER_DEBUG_STREAM"
const MAX_STRING = 2_000

/** Drops thinking signatures and caps long strings; never includes environment variables. */
export function redactForDebug(value: unknown, depth = 0): unknown {
  if (depth > 12) return "[depth]"
  if (typeof value === "string") {
    return value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}… [${value.length - MAX_STRING} more chars]` : value
  }
  if (Array.isArray(value)) return value.map((v) => redactForDebug(v, depth + 1))
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {}
    for (const [key, v] of Object.entries(value)) {
      if (key === "signature" || key === "env") continue
      out[key] = redactForDebug(v, depth + 1)
    }
    return out
  }
  return value
}

export interface StreamDebugLog {
  readonly path: string
  spawn(args: readonly string[]): void
  line(raw: string): void
  exit(code: number | null): void
}

/**
 * Returns a per-session JSONL writer under `<tmp>/claude-multiuser-debug/` when the env var
 * is "1", otherwise null. Failures to write are ignored (diagnostics must never break a turn).
 */
export function openStreamDebugLog(
  sessionID: string,
  env: NodeJS.ProcessEnv = process.env,
  baseDir: string = tmpdir(),
): StreamDebugLog | null {
  if (env[DEBUG_STREAM_ENV] !== "1") return null
  const dir = join(baseDir, "claude-multiuser-debug")
  const path = join(dir, `${sessionID.replace(/[^\w.-]+/g, "_")}.jsonl`)
  const write = (entry: Record<string, unknown>) => {
    try {
      mkdirSync(dir, { recursive: true, mode: 0o700 })
      appendFileSync(path, `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`, { mode: 0o600 })
    } catch {}
  }
  return {
    path,
    spawn(args) {
      // The prompt text after -p is capped like any other string.
      write({ kind: "spawn", args: redactForDebug([...args]) })
    },
    line(raw) {
      let parsed: unknown = raw
      try {
        parsed = JSON.parse(raw)
      } catch {}
      write({ kind: "line", data: redactForDebug(parsed) })
    },
    exit(code) {
      write({ kind: "exit", code })
    },
  }
}
