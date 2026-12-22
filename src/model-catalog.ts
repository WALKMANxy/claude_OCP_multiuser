import type * as childProcess from "node:child_process"
import type { ChildProcess } from "node:child_process"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import {
  resolveClaudeBinary,
  spawnResolvedClaude,
  type ResolveClaudeBinaryOptions,
  type ResolvedClaudeBinary,
} from "./claude-binary.js"
import { writePrivateFileAtomic } from "./private-fs.js"
import { buildClaudeUsageEnv } from "./usage.js"

/** A model a profile offers in OpenCode's model picker. */
export interface CatalogModel {
  readonly id: string
  readonly name: string
  /** Claude Code's effort levels for it (OpenCode's variants); empty when it has none. */
  readonly efforts: readonly string[]
}

/** Until Claude Code has told what an account has: the current Opus and Sonnet. */
export const FALLBACK_MODELS: readonly CatalogModel[] = [
  { id: "claude-opus-5-5", name: "Claude Opus 5.5", efforts: ["low", "medium", "high", "xhigh", "max"] },
  { id: "claude-sonnet-5-5", name: "Claude Sonnet 5.5", efforts: ["low", "medium", "high", "xhigh", "max"] },
]

/** How long a profile's list is used before it is asked for again (in the background). */
export const MODEL_CATALOG_TTL_MS = 6 * 60 * 60 * 1000
const CATALOG_FILE = "opencode-models.json"
const INITIALIZE_TIMEOUT_MS = 30_000

/**
 * Claude Code's own model list (its `initialize` control response, as its SDK's supportedModels):
 * one entry per model, in Claude Code's order (the current lineup first), without its "default"
 * alias. Undefined when the answer has no usable model.
 */
export function parseClaudeModels(raw: unknown): CatalogModel[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const seen = new Set<string>()
  const models: CatalogModel[] = []
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue
    const value = (entry as any).value
    const id = (entry as any).resolvedModel ?? value
    if (value === "default" || typeof id !== "string" || !/^claude-[a-z0-9.-]+$/i.test(id) || seen.has(id)) continue
    seen.add(id)
    const display = typeof (entry as any).displayName === "string" && (entry as any).displayName.trim() ? (entry as any).displayName.trim() : id
    const efforts = (entry as any).supportsEffort && Array.isArray((entry as any).supportedEffortLevels)
      ? (entry as any).supportedEffortLevels.filter((level: unknown): level is string => typeof level === "string" && /^[a-z]+$/.test(level))
      : []
    models.push({ id, name: /^claude\b/i.test(display) ? display : `Claude ${display}`, efforts })
  }
  return models.length ? models : undefined
}

export interface ModelCatalogProfile {
  readonly id: string
  readonly configDir: string
}

/** Asks a profile's Claude Code for its models (no model call). */
export type ModelCatalogRunner = (profile: ModelCatalogProfile) => Promise<CatalogModel[] | undefined>

interface StoredCatalog {
  readonly updatedAt: number
  readonly models: CatalogModel[]
}

function readStored(configDir: string): StoredCatalog | undefined {
  try {
    const data = JSON.parse(readFileSync(join(configDir, CATALOG_FILE), "utf8"))
    const models = Array.isArray(data?.models) ? data.models.filter((m: any) =>
      typeof m?.id === "string" && typeof m?.name === "string" && Array.isArray(m?.efforts)) : []
    return typeof data?.updatedAt === "number" && models.length ? { updatedAt: data.updatedAt, models } : undefined
  } catch {
    return undefined
  }
}

/**
 * Each profile's models: Claude Code's own list, kept in the profile's folder and asked for again
 * in the background when older than the TTL; the fallback until the first answer.
 */
export function createModelCatalog(options: {
  readonly runner: ModelCatalogRunner
  readonly onChanged: (profileId: string) => void
  readonly now?: () => number
  readonly ttlMs?: number
}) {
  const now = options.now ?? (() => Date.now())
  const ttlMs = options.ttlMs ?? MODEL_CATALOG_TTL_MS
  const known = new Map<string, StoredCatalog>()
  const inFlight = new Map<string, Promise<boolean>>()
  const key = (profile: ModelCatalogProfile) => `${profile.id}\0${profile.configDir}`

  const stored = (profile: ModelCatalogProfile) => {
    const k = key(profile)
    if (!known.has(k)) {
      const found = readStored(profile.configDir)
      if (found) known.set(k, found)
    }
    return known.get(k)
  }

  const refresh = (profile: ModelCatalogProfile): Promise<boolean> => {
    const k = key(profile)
    const running = inFlight.get(k)
    if (running) return running
    const task = (async () => {
      const models = await options.runner(profile).catch(() => undefined)
      if (!models?.length) return false
      const before = stored(profile)
      const entry = { updatedAt: now(), models }
      known.set(k, entry)
      try {
        writePrivateFileAtomic(join(profile.configDir, CATALOG_FILE), JSON.stringify(entry, null, 2))
      } catch {}
      if (JSON.stringify(before?.models) !== JSON.stringify(models)) options.onChanged(profile.id)
      return true
    })().finally(() => inFlight.delete(k))
    inFlight.set(k, task)
    return task
  }

  return {
    /** The profile's models now (never waits); a stale or missing list is asked for in the background. */
    models(profile: ModelCatalogProfile): readonly CatalogModel[] {
      const entry = stored(profile)
      if (!entry || now() - entry.updatedAt > ttlMs) void refresh(profile)
      return entry?.models ?? FALLBACK_MODELS
    },
    /** The same list, without asking for anything. */
    known(profile: ModelCatalogProfile): readonly CatalogModel[] {
      return stored(profile)?.models ?? FALLBACK_MODELS
    },
    /** Asks now, whatever the age of the kept list; false when there was no answer (the kept list stays). */
    refresh,
  }
}

/** The real runner: Claude Code started for the profile, asked `initialize`, then closed. */
export function claudeModelRunner(options: {
  readonly cwd: string
  readonly env?: NodeJS.ProcessEnv
  readonly claudePath?: string
  readonly platform?: NodeJS.Platform
  readonly homeDir?: string
  readonly spawnFn?: typeof childProcess.spawn
  readonly resolveBinaryFn?: (options?: ResolveClaudeBinaryOptions) => ResolvedClaudeBinary
  readonly timeoutMs?: number
}): ModelCatalogRunner {
  return (profile) => new Promise((resolve) => {
    const args = ["--output-format", "stream-json", "--input-format", "stream-json", "--verbose"]
    const env = buildClaudeUsageEnv(profile.configDir, options.env ?? process.env)
    // Claude Code lists a model's older versions only with its feature flags, which telemetry being
    // off disables (checked: 5 entries instead of 13). Just this list call has it on; chats keep it
    // off, and an older model picked there still works.
    for (const key of Object.keys(env)) if (key.toUpperCase() === "DISABLE_TELEMETRY") delete env[key]
    let child: ChildProcess
    try {
      const resolveFn = options.resolveBinaryFn ?? resolveClaudeBinary
      const resolved = resolveFn({ claudePath: options.claudePath, env, platform: options.platform, homeDir: options.homeDir })
      child = spawnResolvedClaude(resolved, args, { cwd: options.cwd, env, stdio: ["pipe", "pipe", "ignore"], windowsHide: true }, options.spawnFn)
    } catch {
      resolve(undefined)
      return
    }
    let settled = false
    let buffer = ""
    const finish = (models: CatalogModel[] | undefined) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      try {
        child.stdin?.end()
      } catch {}
      try {
        child.kill()
      } catch {}
      resolve(models)
    }
    const timer = setTimeout(() => finish(undefined), options.timeoutMs ?? INITIALIZE_TIMEOUT_MS)
    timer.unref?.()
    child.on("error", () => finish(undefined))
    child.on("close", () => finish(undefined))
    child.stdin?.on("error", () => finish(undefined))
    child.stdout?.on("data", (chunk: Buffer | string) => {
      buffer += typeof chunk === "string" ? chunk : chunk.toString("utf8")
      let newline: number
      while ((newline = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, newline)
        buffer = buffer.slice(newline + 1)
        let message: any
        try {
          message = JSON.parse(line)
        } catch {
          continue
        }
        if (message?.type === "control_response" && message.response?.request_id === "models") {
          finish(parseClaudeModels(message.response?.response?.models))
        }
      }
    })
    child.stdin?.write(`${JSON.stringify({ type: "control_request", request_id: "models", request: { subtype: "initialize" } })}\n`)
  })
}
