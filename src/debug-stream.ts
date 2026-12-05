import { appendFileSync, closeSync, constants as fsConstants, fstatSync, lstatSync, mkdirSync, openSync } from "node:fs"
import { homedir, tmpdir } from "node:os"
import { join } from "node:path"

/** Opt-in: CLAUDE_MULTIUSER_DEBUG_STREAM=1 logs each turn's raw stream for diagnosis. */
export const DEBUG_STREAM_ENV = "CLAUDE_MULTIUSER_DEBUG_STREAM"
const MAX_STRING = 2_000

const SECRET_PATTERNS: readonly RegExp[] = [
  /\bBearer\s+\S+/gi,
  /\bsk-[A-Za-z0-9_-]{16,}/g,
  /\bgh[pousr]_[A-Za-z0-9]{20,}/g,
  /\bAIza[0-9A-Za-z_-]{20,}/g,
  /\bya29\.[0-9A-Za-z_-]+/g,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]+/g,
  /\b((?:api[_-]?key|token|secret|password|authorization)["']?\s*[:=]\s*["']?)[^\s"',;]{8,}/gi,
]
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g

/** Masks tokens, keys, emails and the home folder path in one string. */
export function redactSecrets(text: string, home: string = homedir()): string {
  let out = home && home.length > 3 ? text.split(home).join("~") : text
  for (const re of SECRET_PATTERNS) {
    out = out.replace(re, (match, prefix) => (typeof prefix === "string" && match.startsWith(prefix) ? `${prefix}<redacted>` : "<redacted>"))
  }
  return out.replace(EMAIL_RE, "<email>")
}

/** Drops thinking signatures and env, masks secrets, caps long strings. */
export function redactForDebug(value: unknown, depth = 0): unknown {
  if (depth > 12) return "[depth]"
  if (typeof value === "string") {
    const capped = value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}. [${value.length - MAX_STRING} more chars]` : value
    return redactSecrets(capped)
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

const ownerOnly = (stat: { uid: number; mode: number }): boolean =>
  process.platform === "win32" || (stat.uid === process.getuid?.() && (stat.mode & 0o077) === 0)

/**
 * Returns a per-session JSONL writer under `<tmp>/claude-multiuser-debug/` when the env var
 * is "1", otherwise null. The folder and file must be ours and owner-only, and are never
 * followed through a symlink (a shared temp folder can be pre-created by another user).
 * Failures to write are ignored (diagnostics must never break a turn).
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
      const dirStat = lstatSync(dir)
      if (!dirStat.isDirectory() || dirStat.isSymbolicLink() || !ownerOnly(dirStat)) return
      const fd = openSync(
        path,
        fsConstants.O_WRONLY | fsConstants.O_APPEND | fsConstants.O_CREAT | (fsConstants.O_NOFOLLOW ?? 0),
        0o600,
      )
      try {
        const stat = fstatSync(fd)
        if (!stat.isFile() || stat.nlink !== 1 || !ownerOnly(stat)) return
        appendFileSync(fd, `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`)
      } finally {
        closeSync(fd)
      }
    } catch {}
  }
  return {
    path,
    spawn(args) {
      // The prompt goes over stdin and is not in args.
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
