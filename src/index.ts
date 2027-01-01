import * as childProcess from "node:child_process"
import { CLAUDE_APPROVAL_ACTIONS, endedToolMessage, insertDefaultAsk, isRelayedTool } from "./code-mode.js"
import { SUBAGENTS_TOOL_DESCRIPTION, SUBAGENTS_TOOL_INPUT, SUBAGENTS_TOOL_NAME, formatSubagents, listSubagents } from "./subagents-tool.js"
import { blockedSessionTool, insertSessionLinkAsk, sessionLinkTools } from "./session-link.js"
import { redactSecrets } from "./debug-stream.js"
import { createHash } from "node:crypto"
import { existsSync, readFileSync, watch, type FSWatcher } from "node:fs"
import { basename, dirname, resolve } from "node:path"
import { Plugin } from "@opencode/plugin"
import {
  AuthLoginManager,
  DEFAULT_AUTH_STATUS_TTL_MS,
  buildClaudeAuthEnv,
  createAuthStatusCache,
  type AuthProfileTarget,
  type ClaudeProfileAuthInfo as AuthModuleProfileAuthInfo,
  type LoginJobStatus,
  type LoginProgressEvent,
} from "./auth.js"
import {
  resolveClaudeBinary,
  spawnResolvedClaude,
  type ResolveClaudeBinaryOptions,
  type ResolvedClaudeBinary,
} from "./claude-binary.js"
import {
  ClaudeBridgeManager,
  CLAUDE_COMPACTION_METADATA_KEY,
  CLAUDE_UNDELIVERED_METADATA_KEY,
  annotateForeignCheckpoint,
  buildCompactionSummary,
  claudeContextWindow,
  setClaudeContextCap,
  findForeignCheckpoint,
  flattenClaudeToolPartsForForeignModel,
  hasUnseenForeignAssistantHistory,
  summaryTailForClaude,
  sanitizeForClaudeModel,
  type ClaudeProfileOption,
} from "./claude-bridge.js"
import { isCheckpointMessage, providerDisplayName, withMessageTagMarker } from "./bridge-shared.js"
import { claudeModelRunner, createModelCatalog, type CatalogModel, type ModelCatalogRunner } from "./model-catalog.js"
import {
  addProfileToRegistry,
  readRegistry,
  removeProfileFromRegistry,
  resolveChatDefaults,
  resolveEffectiveProfiles,
  SHIPPED_CHAT_DEFAULTS,
  updateChatDefaults,
  type ClaudeChatDefaults,
} from "./registry.js"
import {
  ClaudeMultiuserRpc,
  type ClaudeAddProfileInput,
  type ClaudeAddProfileOutput,
  type ClaudeApprovalMode,
  type ClaudeAuthChangedEvent,
  type ClaudeCancelLoginInput,
  type ClaudeCancelLoginOutput,
  type ClaudeGetAuthStatusInput,
  type ClaudeGetAuthStatusOutput,
  type ClaudeLoginPhase,
  type ClaudeLoginProfileInput,
  type ClaudeLoginProgressEvent,
  type ClaudeLoginResult,
  type ClaudeProfileAuthInfo,
  type ClaudeProfileInfo,
  type ClaudeProfilesChangedEvent,
  type ClaudeRemoveProfileInput,
  type ClaudeRemoveProfileOutput,
  type ClaudeSubmitLoginCodeInput,
  type ClaudeSubmitLoginCodeOutput,
} from "./rpc.js"
import { applyRateLimitSnapshot, createClaudeUsageFetcher, liveQuotaFromSnapshot, type ClaudeUsageRunner } from "./usage.js"
import { ensureGuiExport } from "./gui-compat.js"
import { detectClaudeContextCap } from "./context-caps.js"

const PACKAGE_ID = "aisdk:claude-multiuser"
const DEFAULT_WATCH_DEBOUNCE_MS = 150
/** How long after a registry watcher fails a new one is started. */
const REGISTRY_WATCH_RETRY_MS = 5_000

/** Output limit declared for every model (Claude Code manages the real one). */
const MODEL_OUTPUT = 64_000

/** The order OpenCode lists a model's effort levels in (medium, Claude Code's default, first). */
const VARIANT_ORDER = ["medium", "low", "high", "xhigh", "max"]

function variantsFor(efforts: readonly string[]): { id: string }[] {
  const known = VARIANT_ORDER.filter((id) => efforts.includes(id))
  return [...known, ...efforts.filter((id) => !VARIANT_ORDER.includes(id))].map((id) => ({ id }))
}

interface HookRegistrationLike {
  readonly dispose?: () => Promise<void> | void
}

function buildModelEntries(providerID: string, bridgeGeneration: string, autoCompactWindow: number, models: readonly CatalogModel[]): any[] {
  return models.map((m) => ({
    id: m.id,
    modelID: m.id,
    providerID,
    type: "chat",
    family: m.id,
    name: m.name,
    package: PACKAGE_ID,
    // Per-profile-generation marker busts OpenCode's LanguageModelV3 cache on plugin reload.
    settings: { claudeMultiuserBridgeGeneration: bridgeGeneration },
    capabilities: {
      tools: true,
      // "pdf": OpenCode only passes PDF attachments to models that declare it; the bridge saves
      // them in the profile's folder and Claude Code's Read tool opens them.
      input: ["text", "image", "pdf"],
      output: ["text"],
    },
    variants: variantsFor(m.efforts),
    time: { released: 0 },
    cost: [],
    status: "active",
    enabled: true,
    limit: {
      context: claudeContextWindow(autoCompactWindow),
      output: MODEL_OUTPUT,
    },
  }))
}

function computeRegistryFileHash(filePath: string): string | null {
  try {
    const content = readFileSync(filePath)
    return createHash("sha256").update(content).digest("hex")
  } catch {
    return null
  }
}

function mapLoginPhase(status: LoginJobStatus, message: string | null): ClaudeLoginPhase {
  switch (status) {
    case "starting":
      return "starting"
    case "awaiting_browser":
      return "awaiting_browser"
    case "awaiting_code":
      return "awaiting_code"
    case "tty_required":
      return "tty_required"
    case "verifying":
      return "verifying"
    case "succeeded":
      return "authenticated"
    case "cancelled":
      return "cancelled"
    case "failed":
      return message && /\btimed?\s*out\b/i.test(message) ? "timeout" : "error"
  }
}

function mapLoginResultStatus(
  status: LoginJobStatus,
  message: string | null,
): ClaudeLoginResult["status"] {
  switch (status) {
    case "succeeded":
      return "authenticated"
    case "cancelled":
      return "cancelled"
    case "tty_required":
      return "tty_required"
    case "failed":
      return message && /\btimed?\s*out\b/i.test(message) ? "timeout" : "error"
    default:
      return "error"
  }
}

function mapLoginProgressEvent(event: LoginProgressEvent): ClaudeLoginProgressEvent {
  return {
    profileId: event.profileId,
    phase: mapLoginPhase(event.status, event.message),
    authUrl: event.authUrl,
    commandHint: event.cliCommand || null,
    message: event.message,
  }
}

function hasAuthChanged(
  prev: ClaudeProfileAuthInfo,
  next: ClaudeProfileAuthInfo,
): boolean {
  return (
    prev.status !== next.status ||
    prev.accountEmail !== next.accountEmail ||
    prev.subscriptionType !== next.subscriptionType ||
    prev.credentialExpiresAt !== next.credentialExpiresAt
  )
}

async function bestEffortClaudeLogout(
  profile: { readonly configDir: string },
  opts: {
    readonly cwd: string
    readonly env?: NodeJS.ProcessEnv
    readonly platform?: NodeJS.Platform
    readonly homeDir?: string
    readonly claudePath?: string
    readonly spawnFn?: typeof childProcess.spawn
    readonly execFileFn?: typeof childProcess.execFile
    readonly resolveBinaryFn?: (options?: ResolveClaudeBinaryOptions) => ResolvedClaudeBinary
  },
): Promise<void> {
  if (!existsSync(profile.configDir)) return
  const authEnv = buildClaudeAuthEnv(profile.configDir, opts.env ?? process.env)

  await new Promise<void>((resolvePromise) => {
    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolvePromise()
    }

    let child: childProcess.ChildProcess
    try {
      const args = ["auth", "logout"]
      const spawnOpts = {
        cwd: opts.cwd,
        env: authEnv,
        stdio: ["ignore", "ignore", "ignore"] as ("ignore")[],
        windowsHide: true,
      }
      if (opts.spawnFn && !opts.claudePath && !opts.resolveBinaryFn) {
        child = opts.spawnFn("claude", args, spawnOpts)
      } else {
        const resolveFn = opts.resolveBinaryFn ?? resolveClaudeBinary
        const resolved = resolveFn({
          claudePath: opts.claudePath,
          env: opts.env ?? process.env,
          platform: opts.platform,
          homeDir: opts.homeDir,
        })
        child = spawnResolvedClaude(resolved, args, spawnOpts, opts.spawnFn)
      }
    } catch {
      resolvePromise()
      return
    }

    const timer = setTimeout(() => {
      try {
        if ((opts.platform ?? process.platform) === "win32" && child.pid) {
          ;(opts.execFileFn ?? childProcess.execFile)(
            "taskkill",
            ["/PID", String(child.pid), "/T", "/F"],
            { windowsHide: true },
            () => {},
          )
        } else {
          child.kill("SIGTERM")
        }
      } catch {}
      finish()
    }, 5_000)

    child.on("error", finish)
    child.on("close", finish)
  })
}

export default Plugin.define({
  id: "claude-multiuser",
  async setup(ctx) {
    let disposed = false
    const cwd = ctx.location?.directory || process.cwd()
    const rawOptions = ctx.options ?? {}
    // Desktop GUI: point ./gui-experimental at the format this OpenCode loads (Psychoscript plugin.toml
    // from 2.6, the default; legacy .cjs before, applied with one automatic service restart, off with
    // `guiAutoRestart: false`). Off entirely with `guiAutoSwitch: false`, and under tests.
    if (rawOptions.guiAutoSwitch !== false && process.env.NODE_ENV !== "test") {
      void ensureGuiExport("claude-opencode-multiuser", { autoRestart: rawOptions.guiAutoRestart !== false })
    }

    const homeDir = typeof rawOptions.homeDir === "string" ? rawOptions.homeDir : undefined
    const registryPathOption =
      typeof rawOptions.registryPath === "string" ? rawOptions.registryPath : undefined
    const optionProfiles = Array.isArray(rawOptions.profiles)
      ? (rawOptions.profiles as readonly ClaudeProfileOption[])
      : undefined
    const autoCompactWindow =
      typeof rawOptions.autoCompactWindow === "number" ? rawOptions.autoCompactWindow : undefined
    const configuredClaudePath =
      typeof rawOptions.claudePath === "string" && rawOptions.claudePath.trim()
        ? rawOptions.claudePath.trim()
        : undefined
    const envOpt =
      rawOptions.env && typeof rawOptions.env === "object"
        ? (rawOptions.env as NodeJS.ProcessEnv)
        : undefined
    const platformOpt =
      typeof rawOptions.platform === "string"
        ? (rawOptions.platform as NodeJS.Platform)
        : undefined
    const spawnFnOpt =
      typeof rawOptions.spawnFn === "function"
        ? (rawOptions.spawnFn as typeof childProcess.spawn)
        : undefined
    const execFileFnOpt =
      typeof rawOptions.execFileFn === "function"
        ? (rawOptions.execFileFn as typeof childProcess.execFile)
        : undefined
    const resolveBinaryFnOpt =
      typeof rawOptions.resolveBinaryFn === "function"
        ? (rawOptions.resolveBinaryFn as (
            options?: ResolveClaudeBinaryOptions,
          ) => ResolvedClaudeBinary)
        : undefined
    const usageRunnerOpt =
      typeof rawOptions.usageRunner === "function"
        ? (rawOptions.usageRunner as ClaudeUsageRunner)
        : undefined
    const ptyAvailableOpt =
      typeof rawOptions.ptyAvailable === "boolean" ? rawOptions.ptyAvailable : undefined
    const authTimeoutMsOpt =
      typeof rawOptions.authTimeoutMs === "number" ? rawOptions.authTimeoutMs : undefined
    const loginTimeoutMsOpt =
      typeof rawOptions.loginTimeoutMs === "number" ? rawOptions.loginTimeoutMs : undefined
    const watchDebounceMs =
      typeof rawOptions.watchDebounceMs === "number" &&
      Number.isFinite(rawOptions.watchDebounceMs) &&
      rawOptions.watchDebounceMs >= 0
        ? rawOptions.watchDebounceMs
        : DEFAULT_WATCH_DEBOUNCE_MS
    const watchRetryMs =
      typeof rawOptions.watchRetryMs === "number" && Number.isFinite(rawOptions.watchRetryMs) && rawOptions.watchRetryMs >= 0
        ? rawOptions.watchRetryMs
        : REGISTRY_WATCH_RETRY_MS

    const bridge = new ClaudeBridgeManager({
      cwd,
      homeDir,
      registryPath: registryPathOption,
      profiles: optionProfiles,
      autoCompactWindow,
      claudePath: configuredClaudePath,
      env: envOpt,
      platform: platformOpt,
      spawnFn: spawnFnOpt,
      execFileFn: execFileFnOpt,
      resolveBinaryFn: resolveBinaryFnOpt,
      readSessionContext: ctx.session.context ? (sessionID) => ctx.session.context({ sessionID } as any) : undefined,
      // Ask / Accept edits: Claude Code's approval requests show OpenCode's permission prompt.
      assertPermission: ctx.permission?.assert
        ? (input) => ctx.permission.assert(input as any)
        : undefined,
      cancelPermission: ctx.permission?.list
        ? async (sessionID, approvalId) => {
            const pending = (await ctx.permission.list({ sessionID } as any)) as any[]
            for (const request of pending ?? []) {
              if (request?.metadata?.claudeApprovalId !== approvalId) continue
              await ctx.permission.reply({ sessionID, requestID: request.id, decision: "reject" } as any)
            }
          }
        : undefined,
      // A subagent's chat (OpenCode gave it a parent) never ends a turn ahead of its background work.
      parentOf: ctx.session.get
        ? async (sessionID) => {
            const info = (await ctx.session.get({ sessionID } as any)) as any
            return typeof info?.parentID === "string" && info.parentID ? info.parentID : undefined
          }
        : undefined,
      wakeSession: ctx.session.synthetic
        ? async (sessionID, text) => {
            await ctx.session.synthetic({ sessionID, text, delivery: "queue", resume: true } as any)
          }
        : undefined,
      compactSession: ctx.session.compact
        ? async (sessionID) => {
            await ctx.session.compact({ sessionID, delivery: "steer" })
          }
        : undefined,
      // Live quota: Claude Code reports rate-limit data on every turn; tell the GUI to refresh.
      onRateLimit: (profileId, snapshot) => {
        void emitRpcEvent("usageChanged", { profileId, live: liveQuotaFromSnapshot(snapshot) as any })
      },
      // Live subagent status for the pill and popover (throttled by the bridge; never stored).
      onActivity: (profileId, sessionID, items) => {
        void emitRpcEvent("activityChanged", { profileId, sessionID, items: items as any })
      },
    })

    const effectiveRegistryPath = bridge.getRegistryPath()
    let effectiveClaudePath = bridge.getClaudePath()
    let lastSyncedRegistryHash = computeRegistryFileHash(effectiveRegistryPath)

    /** What new chats start with (manage window > Settings), kept in the registry file. */
    let chatDefaults: ClaudeChatDefaults = SHIPPED_CHAT_DEFAULTS
    const applyChatDefaults = (next: ClaudeChatDefaults) => {
      chatDefaults = next
      bridge.setChatDefaults(next)
    }
    try {
      applyChatDefaults(resolveChatDefaults(readRegistry(effectiveRegistryPath)))
    } catch {
      // A malformed registry is reported by the profile sync; the shipped defaults apply.
    }
    /** Best effort: remembering a pick as the new default never fails the pick itself. */
    const rememberChoice = async (patch: Partial<ClaudeChatDefaults>): Promise<void> => {
      try {
        await saveChatDefaults(patch, true)
      } catch {
        // The registry is unreadable or busy: the chat's own setting stands; the defaults stay.
      }
    }
    const saveChatDefaults = async (patch: Partial<ClaudeChatDefaults>, onlyIfRemember = false): Promise<ClaudeChatDefaults> => {
      // The registry watcher sees this write like any other and reconciles the whole file
      // (profiles included), so a profile change made meanwhile is never marked as applied.
      const next = await updateChatDefaults(effectiveRegistryPath, patch, { onlyIfRemember })
      applyChatDefaults(next)
      return next
    }

    const generationSalt = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
    let generationSeq = 0
    const generationByProfile = new Map<string, string>()

    const nextProfileGeneration = (profileId: string): string => {
      const token = `${generationSalt}-${++generationSeq}`
      generationByProfile.set(profileId, token)
      return token
    }

    const getProfileGeneration = (profileId: string): string => {
      let token = generationByProfile.get(profileId)
      if (!token) {
        token = nextProfileGeneration(profileId)
      }
      return token
    }

    for (const profile of bridge.getProfiles()) {
      nextProfileGeneration(profile.id)
    }

    let syncChain: Promise<unknown> = Promise.resolve()
    const enqueueSync = <T>(fn: () => Promise<T>): Promise<T> => {
      const run = syncChain.then(fn, fn)
      syncChain = run.then(
        () => undefined,
        () => undefined,
      )
      return run
    }

    // Each profile's models: what its Claude Code offers the account (asked in the background, kept
    // in the profile's folder), the current Opus and Sonnet until then. A new list reloads the picker.
    const modelCatalogRunnerOpt =
      typeof rawOptions.modelCatalogRunner === "function" ? (rawOptions.modelCatalogRunner as ModelCatalogRunner) : undefined
    const modelCatalog = createModelCatalog({
      runner: modelCatalogRunnerOpt ?? ((profile) => claudeModelRunner({
        cwd,
        env: envOpt,
        claudePath: effectiveClaudePath,
        platform: platformOpt,
        homeDir,
        spawnFn: spawnFnOpt,
        resolveBinaryFn: resolveBinaryFnOpt,
      })(profile)),
      onChanged: () => {
        if (disposed) return
        void enqueueSync(async () => {
          if (!disposed) await ctx.provider.reload()
        }).catch(() => {})
      },
    })

    const managedProviderIds = new Set<string>()
    const transformReg = await ctx.provider.transform((editor) => {
      const currentProfiles = bridge.getProfiles()
      const currentIds = new Set(currentProfiles.map((p) => p.id))

      for (const oldId of managedProviderIds) {
        if (!currentIds.has(oldId) && editor.get(oldId)) {
          editor.remove(oldId)
        }
      }
      managedProviderIds.clear()

      for (const profile of currentProfiles) {
        managedProviderIds.add(profile.id)
        if (editor.get(profile.id)) {
          editor.remove(profile.id)
        }
        editor.add({
          info: {
            id: profile.id as any,
            name: providerDisplayName("Claude", profile.name),
            activation: "enabled",
            package: PACKAGE_ID,
          } as any,
          models: buildModelEntries(profile.id, getProfileGeneration(profile.id), profile.autoCompactWindow, modelCatalog.models(profile)) as any,
        })
      }
    })

    const ensureProfileLoadedSync = (providerID: string, isOurPackage: boolean): boolean => {
      if (bridge.hasProfile(providerID)) return true
      if (!isOurPackage || disposed) return false
      try {
        const effective = resolveEffectiveProfiles({
          homeDir,
          env: envOpt,
          registryPath: effectiveRegistryPath,
          optionProfiles,
          autoCompactWindow,
          platform: platformOpt,
        })
        if (effective.profiles.some((p) => p.id === providerID)) {
          lastSyncedRegistryHash = computeRegistryFileHash(effective.registryPath)
          effectiveClaudePath = configuredClaudePath ?? effective.registry.claudePath
          applyChatDefaults(resolveChatDefaults(effective.registry))
          bridge.setClaudePath(effectiveClaudePath)
          bridge.replaceProfiles(effective.profiles, effective.metadataById)
          nextProfileGeneration(providerID)
          return true
        }
      } catch {
        // Ignore transient registry read errors
      }
      return false
    }

    // Register unscoped hooks once during setup() so OpenCode always routes dynamically
    // added profiles (e.g. via /claude-add-profile or CLI fs.watch) without falling back
    // to npm-installing the virtual aisdk package ID.
    const hookRegs: HookRegistrationLike[] = []
    const latestUserBySession = new Map<string, string>()
    // Claude's approval actions (claude.*) ask by default; the user's rules still win.
    if (typeof ctx.agent?.transform === "function") {
      try {
        hookRegs.push(
          (await ctx.agent.transform((editor) => {
            for (const agent of editor.list()) {
              editor.update(agent.id, (a) => {
                insertDefaultAsk(a.permissions as any, CLAUDE_APPROVAL_ACTIONS)
                // Messaging a session the chat isn't linked to asks first (session_send).
                insertSessionLinkAsk(a.permissions as any)
              })
            }
            // Only now does a model-initiated browser request reach a real prompt (instead of a
            // catch-all allow): offer use_browser from here on.
            bridge.setBrowserRequestsEnabled(true)
          })) as any,
        )
        void ctx.agent.reload?.().catch(() => {})
      } catch {}
    }
    // `subagents`: the chat's subagent sessions and their state, for any model. The Codex and
    // Antigravity plugins may register the same tool: the first one registered is kept.
    if (typeof ctx.tool?.transform === "function" && typeof ctx.session?.list === "function") {
      try {
        hookRegs.push(
          (await ctx.tool.transform((editor) => {
            if (editor.get(SUBAGENTS_TOOL_NAME)) return
            editor.add({
              name: SUBAGENTS_TOOL_NAME,
              description: SUBAGENTS_TOOL_DESCRIPTION,
              input: SUBAGENTS_TOOL_INPUT as any,
              execute: async (input: any, context) => {
                const { entries, truncated } = await listSubagents((query) => ctx.session.list(query as any), String(context.sessionID))
                return { content: formatSubagents(entries, Date.now(), Boolean(input?.running_only), truncated) }
              },
            })
          })) as any,
        )
      } catch {}
    }
    // Session linking (session_spawn, session_send, session_list): for any model. The Codex and
    // Antigravity plugins register the same tools: the first one registered is kept.
    if (typeof ctx.tool?.transform === "function" && typeof ctx.session?.create === "function" && typeof ctx.session?.synthetic === "function") {
      try {
        const linkTools = sessionLinkTools({
          get: (sessionID) => ctx.session.get({ sessionID } as any),
          list: (query) => ctx.session.list(query as any),
          create: (input) => ctx.session.create(input as any),
          synthetic: (input) => ctx.session.synthetic(input as any),
          context: (sessionID) => ctx.session.context({ sessionID } as any),
          assert: (input) => ctx.permission.assert(input as any),
        })
        hookRegs.push(
          (await ctx.tool.transform((editor) => {
            for (const tool of linkTools) {
              if (editor.get(tool.name)) continue
              editor.add({
                name: tool.name,
                description: tool.description,
                input: tool.input as any,
                options: tool.options,
                execute: (input: any, context) => tool.execute(input, context as any),
              })
            }
          })) as any,
        )
      } catch {}
    }
    // OpenCode's own session create and move, refused when called (also from Code Mode): a new
    // session goes through session_spawn, which links it to the chat.
    if (typeof ctx.tool?.hook === "function") {
      try {
        hookRegs.push(
          (await ctx.tool.hook("execute.before", (event) => {
            const reason = blockedSessionTool(event.tool)
            if (reason) throw new Error(reason)
          })) as any,
        )
        hookRegs.push(
          (await ctx.tool.hook("execute.after", (event) => {
            bridge.captureToolResults(String(event.sessionID), [endedToolMessage(event)])
          })) as any,
        )
      } catch {}
    }
    hookRegs.push(
      await ctx.aisdk.hook("sdk", (input) => {
        const providerID = input.model?.providerID
        if (!providerID) return
        const isOurPackage =
          input.package === PACKAGE_ID || input.model?.package === PACKAGE_ID
        if (!ensureProfileLoadedSync(providerID, isOurPackage)) return
        input.sdk = {
          languageModel: (id: string) => bridge.createLanguageModel(providerID, id),
        }
      }),
    )
    hookRegs.push(
      await ctx.aisdk.hook("language", (input) => {
        const providerID = input.model?.providerID
        if (!providerID) return
        const isOurPackage = input.model?.package === PACKAGE_ID
        if (!ensureProfileLoadedSync(providerID, isOurPackage)) return
        const id = String(input.model.modelID ?? input.model.id)
        input.language = bridge.createLanguageModel(providerID, id)
      }),
    )
    hookRegs.push(
      await ctx.session.hook("model.request", (input) => {
        if (!bridge.hasProfile(input.model.providerID)) return
        input.headers["x-opencode-session-id"] = input.sessionID
        input.headers["x-opencode-request-kind"] = input.kind
        input.headers["x-opencode-agent"] = input.agent
        input.headers["x-opencode-variant"] = input.model.variant ?? ""
        const latestUser = latestUserBySession.get(input.sessionID)
        if (input.kind === "primary" && latestUser) input.headers["x-opencode-user-message-id"] = latestUser
      }),
    )
    // Each prompt as OpenCode receives it: after a compaction that keeps recent messages verbatim,
    // the new message reaches the plugin only as text, and this is where its ID and text are known.
    if (ctx.session.hook) {
      hookRegs.push(
        await ctx.session.hook("prompt", (input: any) => {
          const prompt = input?.prompt
          if (typeof input?.sessionID !== "string" || typeof input?.messageID !== "string" || typeof prompt?.text !== "string") return
          bridge.rememberPrompt(input.sessionID, {
            id: input.messageID,
            text: prompt.text,
            attachments: Boolean(prompt.files?.length || prompt.agents?.length || prompt.skills?.length),
          })
        }),
      )
    }
    hookRegs.push(
      await ctx.session.hook("context", async (input) => {
        if (bridge.hasProfile(input.model.providerID)) {
          // Marks an unanswered foreign compaction checkpoint inside this request's own
          // prompt, so doStream decides the handoff for exactly this request.
          const profileId = input.model.providerID
          const restoreCheckpoint = bridge.restoreCheckpointMetadata(input.sessionID, input.messages as any[], profileId)
          if (restoreCheckpoint) await restoreCheckpoint
          bridge.restoreFoldedTail(profileId, input.sessionID, input.messages as any[])
          // After the restore, which may put messages back after the checkpoint.
          sanitizeForClaudeModel(input.messages as any[], input.model.providerID)
          annotateForeignCheckpoint(input.messages as any[], profileId, (checkpointId) =>
            bridge.isCheckpointHandled(profileId, input.sessionID, checkpointId),
          )
          bridge.annotateOwnedCheckpoint(profileId, input.sessionID, input.messages as any[])
          const addedSummary = bridge.addClaudeSummary(input.sessionID, input.messages as any[], profileId)
          if (addedSummary) await addedSummary
          // A message's metadata doesn't reach the model call: what a checkpoint recorded as not
          // given to Claude Code goes with it here (read by doStream), as the message IDs do. In a
          // marker text part: OpenCode 2.6 passes only a message's text and files on to the model.
          input.messages = input.messages.map((message) => message.role === "user" && message.id ? withMessageTagMarker(message, {
            messageId: message.id,
            ...((message as any).metadata?.[CLAUDE_UNDELIVERED_METADATA_KEY] && isCheckpointMessage(message)
              ? { undelivered: (message as any).metadata[CLAUDE_UNDELIVERED_METADATA_KEY] }
              : {}),
          }) : message)
          const latestUser = input.messages.findLast((message) => message.role === "user")?.id
          if (latestUser) latestUserBySession.set(input.sessionID, latestUser)
          else latestUserBySession.delete(input.sessionID)
          // What this request gives Claude: the user messages after the last reply or checkpoint
          // (the model call itself carries no message IDs).
          const boundary = (input.messages as any[]).findLastIndex((message) => message.role === "assistant" || isCheckpointMessage(message))
          bridge.noteDelivered(profileId, input.sessionID, (input.messages as any[]).slice(boundary + 1)
            .filter((message) => message.role === "user" && typeof message.id === "string").map((message) => message.id))
          input.system = []
          // Code Mode: Claude gets OpenCode's tools over MCP, and OpenCode must still know them
          // to run the calls the bridge emits; otherwise Claude Code uses only its own tools.
          // Settings may have changed in another OpenCode location: read them before filtering.
          bridge.syncTurnSettings(profileId, input.sessionID)
          // In Pure Claude nothing is relayed: skip building the snapshot (the request that
          // follows turning Code Mode on builds it).
          if (bridge.isCodeModeEnabled(profileId, input.sessionID)) {
            bridge.updateToolSnapshot(profileId, input.sessionID, input.tools as any)
            input.tools = Object.fromEntries(Object.entries(input.tools).filter(([name]) => isRelayedTool(name)))
          } else {
            input.tools = {}
          }
        } else {
          // Another model continues a thread that Claude profiles worked in: turn Claude
          // Code's provider-executed tool parts into text that provider can replay.
          flattenClaudeToolPartsForForeignModel(
            input.messages as any[],
            new Set(bridge.getProfiles().map((p) => p.id)),
          )
          await bridge.addClaudeSummary(input.sessionID, input.messages as any[], input.model.providerID)
        }
      }),
    )

    // Claude Code keeps the full context in its own resumable session and compacts it
    // itself, so answer OpenCode's compaction locally: a summary in OpenCode's required
    // template (kept for other models), without a model call. It is marked as this profile's
    // own only when Claude had already seen everything being compacted; otherwise the next
    // turn treats it as foreign and hands off.
    hookRegs.push(
      await ctx.session.hook("compaction", async (input) => {
        bridge.captureToolResults(input.sessionID, input.messages)
        const profileId = input.model.providerID
        if (!bridge.hasProfile(profileId) || input.result) return
        const messages = input.messages as any[]
        // An earlier checkpoint in what is compacted again: Claude's own when the plugin recorded
        // it so (and Claude answered after it), as the context hook sees it.
        const restored = bridge.restoreCheckpointMetadata(input.sessionID, messages, profileId)
        if (restored) await restored
        const foreignCheckpoint = findForeignCheckpoint(messages, profileId)
        // The messages include the new one that triggered the compaction, which OpenCode then keeps
        // after the checkpoint: Claude not having it yet doesn't make the summary foreign.
        const seen =
          !hasUnseenForeignAssistantHistory(messages as any, profileId) &&
          (!foreignCheckpoint ||
            bridge.isCheckpointHandled(profileId, input.sessionID, foreignCheckpoint.replace(/[^A-Za-z0-9_-]/g, "_")))
            ? summaryTailForClaude(messages, profileId, (id) => bridge.wasDelivered(profileId, input.sessionID, id))
            : undefined
        const owner = seen ? bridge.checkpointOwner(profileId, input.sessionID) : undefined
        const summary = buildCompactionSummary(messages)
        // Whether the summary is Claude's own is settled when the checkpoint comes back (the new
        // message must follow it): the plugin keeps a record, found again by the summary's text.
        if (owner && seen) bridge.rememberOwnedSummary(profileId, input.sessionID, summary, owner.claudeSessionId, seen.pending, seen.tail)
        // Kept in OpenCode's record of the compaction, so it outlives this process: when only
        // Claude's own turns are summarized, the checkpoint stays Claude's even if the records
        // above are gone by the time it comes back, and what Claude hadn't been given goes with
        // the next turn instead of being lost inside the summary.
        const undelivered = bridge.undeliveredCheckpointRecord(profileId, input.sessionID, messages)
        const metadata = {
          // Marked here only with no messages to put back: the restore puts them back otherwise.
          ...(owner && seen?.tail.length === 0 ? { [CLAUDE_COMPACTION_METADATA_KEY]: owner } : {}),
          ...(undelivered ? { [CLAUDE_UNDELIVERED_METADATA_KEY]: undelivered } : {}),
        }
        input.result = { summary, ...(Object.keys(metadata).length ? { metadata } : {}) }
      }),
    )
    const getUsage = createClaudeUsageFetcher({
      cwd,
      claudePath: effectiveClaudePath,
      env: envOpt,
      platform: platformOpt,
      homeDir,
      resolveBinaryFn: resolveBinaryFnOpt,
      runner: usageRunnerOpt,
      spawnFn: spawnFnOpt,
      resolveProfile: (profileId) => bridge.getProfile(profileId),
    })

    const fallbackMockedBinary: ResolvedClaudeBinary | undefined =
      spawnFnOpt && !effectiveClaudePath && !resolveBinaryFnOpt
        ? { command: "claude", prefixArgs: [], kind: "fallback", resolvedPath: null }
        : undefined

    const resolvedBinaryForAuth: ResolvedClaudeBinary | undefined = resolveBinaryFnOpt
      ? resolveBinaryFnOpt({
          claudePath: effectiveClaudePath,
          env: envOpt,
          platform: platformOpt,
          homeDir,
        })
      : fallbackMockedBinary

    const authCache = createAuthStatusCache({
      cwd,
      env: envOpt,
      claudePath: effectiveClaudePath,
      platform: platformOpt,
      homeDir,
      timeoutMs: authTimeoutMsOpt,
      spawnFn: spawnFnOpt,
      execFileFn: execFileFnOpt,
      resolvedBinary: resolvedBinaryForAuth,
    })

    const cachedAuthByProfile = new Map<string, ClaudeProfileAuthInfo>()
    const getCachedAuth = (profileId: string): ClaudeProfileAuthInfo | undefined => {
      const entry = cachedAuthByProfile.get(profileId)
      if (!entry) return undefined
      if (
        typeof entry.checkedAt === "number" &&
        Date.now() - entry.checkedAt >= DEFAULT_AUTH_STATUS_TTL_MS
      ) {
        return undefined
      }
      return entry
    }

    let rpcReg: Awaited<ReturnType<typeof ctx.rpc.register<typeof ClaudeMultiuserRpc>>> | undefined

    const emitRpcEvent = async (
      name: "profilesChanged" | "loginProgress" | "authChanged" | "usageChanged" | "activityChanged",
      data: Record<string, unknown>,
    ): Promise<void> => {
      const emit = rpcReg?.events?.emit as
        | ((eventName: string, payload: Record<string, unknown>) => Promise<void>)
        | undefined
      if (typeof emit !== "function") return
      try {
        await emit(name, data)
      } catch {
        // Ignore event emission errors in minimal mocks or teardown
      }
    }

    const emitProfilesChanged = (data: ClaudeProfilesChangedEvent): Promise<void> =>
      emitRpcEvent("profilesChanged", { ...data })

    const emitLoginProgress = (data: ClaudeLoginProgressEvent): Promise<void> =>
      emitRpcEvent("loginProgress", { ...data })

    const emitAuthChanged = (data: ClaudeAuthChangedEvent): Promise<void> =>
      emitRpcEvent("authChanged", { ...data })

    const getAndCacheAuth = async (
      profile: AuthProfileTarget,
      force = false,
      emitOnChange = true,
    ): Promise<AuthModuleProfileAuthInfo> => {
      const prev = cachedAuthByProfile.get(profile.id)
      const auth = await authCache.getStatus(profile, force)
      if (auth.status !== "unknown") {
        cachedAuthByProfile.set(profile.id, auth)
      }
      if (emitOnChange && prev && hasAuthChanged(prev, auth)) {
        await emitAuthChanged({ profileId: profile.id, auth })
      }
      return auth
    }

    // OpenCode 2.6+ caps Claude models at 432k (unless the user opted out): report, and have Claude
    // Code compact at, what OpenCode allows. Asked after setup (never awaited here), so plugin
    // loading can't wait on itself; the models are re-published if the cap changes them.
    void detectClaudeContextCap(ctx.plugin?.list ? () => ctx.plugin.list() : undefined).then((cap) => {
      if (disposed || !setClaudeContextCap(cap)) return
      void enqueueSync(async () => {
        if (!disposed) await ctx.provider.reload()
      }).catch(() => {})
    })

    const loginManager = new AuthLoginManager({
      cwd,
      env: envOpt,
      claudePath: effectiveClaudePath,
      platform: platformOpt,
      homeDir,
      timeoutMs: loginTimeoutMsOpt,
      spawnFn: spawnFnOpt,
      execFileFn: execFileFnOpt,
      resolvedBinary: resolvedBinaryForAuth,
      ptyAvailable: ptyAvailableOpt,
      onProgress: (event) => {
        if (disposed) return
        void emitLoginProgress(mapLoginProgressEvent(event))
      },
      checkAuthStatus: (profile) => getAndCacheAuth(profile, true, false),
      onAuthVerified: async (profileId, authInfo) => {
        await enqueueSync(async () => {
          if (disposed || !bridge.hasProfile(profileId)) return
          cachedAuthByProfile.set(profileId, authInfo)
          // Possibly another account now: no quota from before the sign-in.
          getUsage.invalidate(profileId)
          bridge.clearRateLimit(profileId)
          nextProfileGeneration(profileId)
          await ctx.provider.reload()
          await emitAuthChanged({ profileId, auth: authInfo })
        })
      },
    })

    const syncProfilesInternal = async (
      reason: "added" | "removed" | "updated",
      changedProfileId: string,
      opts?: { readonly skipIfNoDiff?: boolean },
    ): Promise<void> => {
      if (disposed) return

      const effective = resolveEffectiveProfiles({
        homeDir,
        env: envOpt,
        registryPath: effectiveRegistryPath,
        optionProfiles,
        autoCompactWindow,
        platform: platformOpt,
      })

      lastSyncedRegistryHash = computeRegistryFileHash(effective.registryPath)
      effectiveClaudePath = configuredClaudePath ?? effective.registry.claudePath
      applyChatDefaults(resolveChatDefaults(effective.registry))
      bridge.setClaudePath(effectiveClaudePath)

      const prevIds = new Set<string>(bridge.getProfiles().map((p) => p.id))
      const nextIds = new Set(effective.profiles.map((p) => p.id))

      const removedIds = [...prevIds].filter((id) => !nextIds.has(id))
      const addedProfiles = effective.profiles.filter((p) => !prevIds.has(p.id))
      const updatedProfiles = effective.profiles.filter((nextP) => {
        if (!prevIds.has(nextP.id)) return false
        const prevP = bridge.getProfile(nextP.id)
        if (!prevP) return true
        const prevMeta = bridge.getProfileMetadata(nextP.id)
        const nextMeta = effective.metadataById[nextP.id]
        return (
          prevP.name !== nextP.name ||
          prevP.configDir !== nextP.configDir ||
          prevP.autoCompactWindow !== nextP.autoCompactWindow ||
          prevMeta?.source !== nextMeta?.source ||
          prevMeta?.removable !== nextMeta?.removable
        )
      })

      if (
        opts?.skipIfNoDiff &&
        removedIds.length === 0 &&
        addedProfiles.length === 0 &&
        updatedProfiles.length === 0
      ) {
        return
      }

      for (const id of removedIds) {
        loginManager.cancelLogin(id)
        bridge.disposeProfile(id)
        authCache.invalidate(id)
        cachedAuthByProfile.delete(id)
        getUsage.invalidate(id)
        generationByProfile.delete(id)
      }

      bridge.replaceProfiles(effective.profiles, effective.metadataById)

      for (const added of addedProfiles) {
        nextProfileGeneration(added.id)
      }
      for (const updated of updatedProfiles) {
        nextProfileGeneration(updated.id)
      }

      await ctx.provider.reload()

      let eventReason: "added" | "removed" | "updated" = reason
      let eventProfileId = changedProfileId
      if (!eventProfileId) {
        if (addedProfiles.length === 1 && removedIds.length === 0 && updatedProfiles.length === 0) {
          eventReason = "added"
          eventProfileId = addedProfiles[0]!.id
        } else if (
          removedIds.length === 1 &&
          addedProfiles.length === 0 &&
          updatedProfiles.length === 0
        ) {
          eventReason = "removed"
          eventProfileId = removedIds[0]!
        } else {
          eventReason = "updated"
          eventProfileId =
            updatedProfiles[0]?.id ?? addedProfiles[0]?.id ?? removedIds[0] ?? ""
        }
      }

      const enriched = bridge.getEnrichedProfiles((id) => getCachedAuth(id))
      await emitProfilesChanged({
        profiles: enriched,
        reason: eventReason,
        profileId: eventProfileId,
      })
    }

    const syncRuntimeProfiles = (
      reason: "added" | "removed" | "updated",
      changedProfileId: string,
      opts?: { readonly onlyIfHashChanged?: boolean; readonly skipIfNoDiff?: boolean },
    ): Promise<void> =>
      enqueueSync(async () => {
        if (disposed) return
        if (opts?.onlyIfHashChanged) {
          const currentHash = computeRegistryFileHash(effectiveRegistryPath)
          if (currentHash === lastSyncedRegistryHash) {
            return
          }
        }
        await syncProfilesInternal(reason, changedProfileId, opts)
      })

    const registryDir = dirname(effectiveRegistryPath)
    const registryBasename = basename(effectiveRegistryPath)
    const isCaseInsensitiveFs =
      (platformOpt ?? process.platform) === "win32" ||
      (platformOpt ?? process.platform) === "darwin"

    let watcher: FSWatcher | undefined
    let watchTimer: ReturnType<typeof setTimeout> | undefined
    let watchRetry: ReturnType<typeof setTimeout> | undefined
    // A watcher that failed (or couldn't start, e.g. the folder was briefly gone) is tried again.
    const retryRegistryWatcher = (): void => {
      if (disposed || watchRetry !== undefined) return
      watchRetry = setTimeout(() => {
        watchRetry = undefined
        ensureRegistryWatcher()
      }, watchRetryMs)
      watchRetry.unref?.()
    }

    const matchesRegistryFile = (filename: string | Buffer | null | undefined): boolean => {
      if (!filename) return true
      const name = typeof filename === "string" ? filename : filename.toString("utf8")
      if (!name) return true
      return isCaseInsensitiveFs
        ? name.toLowerCase() === registryBasename.toLowerCase()
        : name === registryBasename
    }

    const ensureRegistryWatcher = (): void => {
      if (disposed || watcher) return
      try {
        watcher = watch(registryDir, (_eventType, filename) => {
          if (disposed) return
          if (!matchesRegistryFile(filename)) return
          if (watchTimer !== undefined) {
            clearTimeout(watchTimer)
          }
          watchTimer = setTimeout(() => {
            watchTimer = undefined
            if (disposed) return
            void syncRuntimeProfiles("updated", "", {
              onlyIfHashChanged: true,
              skipIfNoDiff: true,
            }).catch(() => {
              // Ignore transient or malformed edits until the registry file is valid again
            })
          }, watchDebounceMs)
          watchTimer.unref?.()
        })
        const current = watcher
        current.on("error", () => {
          // An OS watcher error (e.g. the folder was deleted) ends this watcher: start a new one.
          try {
            current.close()
          } catch {}
          if (watcher === current) watcher = undefined
          retryRegistryWatcher()
        })
      } catch {
        watcher = undefined
        retryRegistryWatcher()
      }
    }

    ensureRegistryWatcher()

    rpcReg = await ctx.rpc.register(ClaudeMultiuserRpc, {
      listProfiles: async () => ({
        profiles: bridge.getEnrichedProfiles((id) => getCachedAuth(id)),
      }),

      getState: async (input) => {
        const { sessionID, profileId } = input as { sessionID: string; profileId: string }
        return bridge.getState(sessionID, profileId)
      },

      setMode: async (input) => {
        const { sessionID, profileId, mode } = input as {
          sessionID: string
          profileId: string
          mode: ClaudeApprovalMode
        }
        const state = bridge.setMode(sessionID, profileId, mode)
        // "Remember my last choice" is checked under the registry lock, against the file. The
        // chat's own setting is already saved: a failure here must not report it as failed.
        await rememberChoice({ mode })
        return state
      },

      setChrome: async (input) => {
        const { sessionID, profileId, enabled } = input as {
          sessionID: string
          profileId: string
          enabled: boolean
        }
        return bridge.setChrome(sessionID, profileId, enabled)
      },

      setCodeMode: async (input) => {
        const { sessionID, profileId, enabled } = input as { sessionID: string; profileId: string; enabled: boolean }
        const state = bridge.setCodeMode(sessionID, profileId, Boolean(enabled))
        await rememberChoice({ codeMode: Boolean(enabled) })
        return state
      },

      getChatDefaults: async () => chatDefaults,

      stopBackgroundTask: async (input) => {
        const { sessionID, profileId, taskId } = input as { sessionID: string; profileId: string; taskId: string }
        return { stopped: bridge.hasProfile(profileId) && bridge.stopBackgroundTask(sessionID, profileId, taskId) }
      },

      backgroundTask: async (input) => {
        const { sessionID, profileId, taskId } = input as { sessionID: string; profileId: string; taskId: string }
        return { moved: bridge.hasProfile(profileId) && bridge.backgroundTask(sessionID, profileId, taskId) }
      },

      getActivity: async (input) => {
        const { sessionID, profileId } = input as { sessionID: string; profileId: string }
        return { items: bridge.hasProfile(profileId) ? (bridge.getActivity(sessionID, profileId) as any) : [] }
      },

      setChatDefaults: async (input) => {
        const patch = (input ?? {}) as Partial<ClaudeChatDefaults>
        return saveChatDefaults(patch)
      },

      resetSession: async (input) => {
        const { sessionID, profileId } = input as { sessionID: string; profileId: string }
        return bridge.resetSession(sessionID, profileId)
      },

      refreshModels: async () => {
        const profiles = await Promise.all(bridge.getProfiles().map(async (profile) => {
          const updated = await modelCatalog.refresh(profile)
          return { profileId: profile.id, name: profile.name, updated, modelCount: modelCatalog.known(profile).length }
        }))
        // The picker reloads triggered by changed lists are done when this answers.
        await enqueueSync(async () => {}).catch(() => {})
        return { profiles }
      },

      getUsage: async (input) => {
        const { profileId, force, cachedOnly } = input as { profileId: string; force?: boolean; cachedOnly?: boolean }
        if (cachedOnly) {
          // Live refresh after a stream snapshot: never spawns `claude -p /usage`.
          const cached = getUsage.peek(profileId)
          if (!cached) {
            return { profileId, fetchedAt: 0, buckets: [], activity: [], credentialExpiresAt: null, error: null }
          }
          return applyRateLimitSnapshot(cached, bridge.getRateLimitSnapshot(profileId))
        }
        // Session and weekly bars from the latest stream snapshot when it is newer.
        const summary = await getUsage(profileId, Boolean(force))
        const snapshot = bridge.getRateLimitSnapshot(profileId)
        if (snapshot?.status === "rejected" && summary.fetchedAt > snapshot.at &&
            ["current-session", "current-week-all-models"].every((id) =>
              summary.buckets.some((bucket) => bucket.id === id && bucket.remainingPercent > 0))) {
          bridge.clearRateLimit(profileId)
        }
        return applyRateLimitSnapshot(summary, snapshot)
      },

      getLiveQuota: async (input) => {
        const { profileId } = input as { profileId: string }
        const snapshot = bridge.getRateLimitSnapshot(profileId)
        return { live: snapshot ? (liveQuotaFromSnapshot(snapshot) as any) : null }
      },

      addProfile: async (input): Promise<ClaudeAddProfileOutput> => {
        const { name, id, configDir, autoCompactWindow: profileWindow } =
          (input ?? {}) as ClaudeAddProfileInput

        const added = await enqueueSync(async () => {
          const res = await addProfileToRegistry({
            name,
            id,
            configDir,
            autoCompactWindow: profileWindow,
            homeDir,
            env: envOpt,
            registryPath: effectiveRegistryPath,
            optionProfiles,
            platform: platformOpt,
          })
          await syncProfilesInternal("added", res.profile.id)
          ensureRegistryWatcher()
          return res
        })

        const auth = await getAndCacheAuth(added.profile, true, false)
        const enrichedProfiles = bridge.getEnrichedProfiles((pid) => getCachedAuth(pid))
        const enrichedProfile =
          enrichedProfiles.find((p) => p.id === added.profile.id) ?? {
            ...added.profile,
            source: "custom" as const,
            removable: true,
            auth,
          }

        return {
          profile: enrichedProfile,
          profiles: enrichedProfiles,
          auth,
        }
      },

      removeProfile: async (input): Promise<ClaudeRemoveProfileOutput> => {
        const { profileId, deleteConfigDir, logout } = (input ?? {}) as ClaudeRemoveProfileInput

        return enqueueSync(async () => {
          const meta = bridge.getProfileMetadata(profileId)
          if (meta && !meta.removable) {
            throw new Error(
              `Profile "${profileId}" is defined in opencode.jsonc and cannot be removed`,
            )
          }

          const existingProfile = bridge.getProfile(profileId)
          let disposedEarly = false
          if (existingProfile) {
            loginManager.cancelLogin(profileId)
            if (logout) {
              await bestEffortClaudeLogout(existingProfile, {
                cwd,
                env: envOpt,
                platform: platformOpt,
                homeDir,
                claudePath: effectiveClaudePath,
                spawnFn: spawnFnOpt,
                execFileFn: execFileFnOpt,
                resolveBinaryFn: resolveBinaryFnOpt,
              })
            }
            if (deleteConfigDir) {
              bridge.disposeProfile(profileId)
              disposedEarly = true
            }
          }

          let removed
          try {
            removed = await removeProfileFromRegistry({
              profileId,
              deleteConfigDir: Boolean(deleteConfigDir),
              homeDir,
              env: envOpt,
              registryPath: effectiveRegistryPath,
              optionProfiles,
              platform: platformOpt,
            })
          } catch (err) {
            if (disposedEarly) {
              try {
                await syncProfilesInternal("updated", profileId, { skipIfNoDiff: false })
              } catch {}
            }
            throw err
          }

          await syncProfilesInternal("removed", removed.removedId)
          ensureRegistryWatcher()

          return {
            removedId: removed.removedId,
            deletedConfigDir: removed.deletedConfigDir,
            profiles: bridge.getEnrichedProfiles((pid) => getCachedAuth(pid)),
          }
        })
      },

      getAuthStatus: async (input): Promise<ClaudeGetAuthStatusOutput> => {
        const { profileId, force } = (input ?? {}) as ClaudeGetAuthStatusInput
        const trimmedId = typeof profileId === "string" ? profileId.trim() : ""
        if (trimmedId) {
          const profile = bridge.getProfile(trimmedId)
          if (!profile) {
            throw new Error(`Unknown Claude profile: ${trimmedId}`)
          }
          const auth = await getAndCacheAuth(profile, Boolean(force))
          return {
            statuses: [{ profileId: profile.id, auth }],
          }
        }

        const profiles = bridge.getProfiles()
        const statuses = await Promise.all(
          profiles.map(async (profile) => ({
            profileId: profile.id,
            auth: await getAndCacheAuth(profile, Boolean(force)),
          })),
        )
        return { statuses }
      },

      loginProfile: async (input): Promise<ClaudeLoginResult> => {
        const { profileId, email, sso, noBrowser, timeoutMs } = (input ?? {}) as ClaudeLoginProfileInput
        const profile = bridge.getProfile(profileId)
        if (!profile) {
          throw new Error(`Unknown Claude profile: ${profileId}`)
        }

        const job = loginManager.startLogin({
          profile,
          email,
          sso,
          noBrowser,
          timeoutMs,
        })

        const finalEvent = await job.completion
        const resultStatus = mapLoginResultStatus(finalEvent.status, finalEvent.message)
        const auth: ClaudeProfileAuthInfo =
          finalEvent.authInfo ??
          getCachedAuth(profileId) ?? {
            status:
              resultStatus === "authenticated"
                ? "authenticated"
                : existsSync(profile.configDir)
                  ? "unknown"
                  : "unauthenticated",
            accountEmail: null,
            subscriptionType: null,
            credentialExpiresAt: null,
            checkedAt: Date.now(),
            message: finalEvent.message,
          }

        return {
          profileId: finalEvent.profileId,
          status: resultStatus,
          auth,
          authUrl: finalEvent.authUrl,
          commandHint: finalEvent.cliCommand || null,
          message: finalEvent.message,
        }
      },

      submitLoginCode: async (input): Promise<ClaudeSubmitLoginCodeOutput> => {
        const { profileId, code } = (input ?? {}) as ClaudeSubmitLoginCodeInput
        const activeJob = loginManager.getJob(profileId)
        if (!activeJob) {
          return { profileId, submitted: false }
        }
        try {
          loginManager.submitLoginCode(profileId, code)
          return { profileId, submitted: true }
        } catch {
          return { profileId, submitted: false }
        }
      },

      cancelLogin: async (input): Promise<ClaudeCancelLoginOutput> => {
        const { profileId } = (input ?? {}) as ClaudeCancelLoginInput
        const cancelled = loginManager.cancelLogin(profileId)
        return { profileId, cancelled }
      },
    })

    const eventAbort = new AbortController()
    const samePath = (a: string, b: string) => isCaseInsensitiveFs
      ? resolve(a).toLowerCase() === resolve(b).toLowerCase()
      : resolve(a) === resolve(b)
    if (ctx.event?.subscribe) {
      void (async () => {
        try {
          for await (const evt of ctx.event.subscribe({
            types: [
              "session.execution.interrupted",
              "session.execution.failed",
              "session.execution.succeeded",
              "session.inbox.enqueued",
              "session.inbox.cancelled",
              "session.inbox.delivery.changed",
              "session.deleted",
            ],
            signal: eventAbort.signal,
          })) {
            // Each event on its own: a handler that throws is logged, and the next events are still
            // handled (one failure must not end the subscription for the plugin's life).
            try {
              const directory = evt.location?.directory
              if (directory && !samePath(directory, cwd)) continue
              const sid = (evt as any)?.data?.sessionID
              if (typeof sid !== "string" || sid.length === 0) {
                continue
              }
              if (evt.type === "session.inbox.enqueued") {
                const { item, inboxID } = evt.data
                // A subagent's result or another session's message (synthetic) too: Claude gets it
                // mid-answer, as Claude Code would on its own, not only once its whole answer ends.
                const payload = item.payload as { text?: unknown; files?: unknown[]; skills?: unknown[]; agents?: unknown[] }
                // These never pass the `prompt` hook (see there): remembered from here.
                if (item.type === "synthetic" && typeof payload.text === "string") {
                  bridge.rememberPrompt(sid, { id: inboxID, text: payload.text, attachments: Boolean(payload.files?.length) })
                }
                if ((item.type === "user" || item.type === "synthetic") && item.delivery === "steer" && typeof payload.text === "string") {
                  if (payload.files?.length || payload.skills?.length || payload.agents?.length) bridge.requestDelivery(sid, inboxID)
                  else bridge.steerSession(sid, inboxID, payload.text)
                }
              } else if (evt.type === "session.inbox.cancelled") {
                bridge.cancelSteerBoundary(sid, evt.data.inboxID)
              } else if (evt.type === "session.inbox.delivery.changed") {
                // A message Claude already took can't be taken back: switched to "queue", OpenCode
                // delivers it after this run and that request continues the same Claude turn.
                if ((evt.data as { delivery?: unknown }).delivery === "steer") bridge.requestDelivery(sid, evt.data.inboxID)
                else bridge.cancelSteerBoundary(sid, evt.data.inboxID, true)
              } else if (!bridge.hasSession(sid)) {
                continue
              } else if (evt.type === "session.deleted") {
                latestUserBySession.delete(sid)
                bridge.deleteSession(sid)
              } else if (evt.type === "session.execution.succeeded") {
                // A Code Mode turn still waiting between steps will never get its next step.
                bridge.endWaitingRelayTurns(sid)
              } else if (evt.type === "session.execution.interrupted") {
                bridge.stopSession(sid)
              } else {
                bridge.interruptSession(sid)
              }
            } catch (err) {
              console.warn(`claude-opencode-multiuser: handling OpenCode event ${String((evt as any)?.type)} failed: ${redactSecrets(err instanceof Error ? err.message : String(err))}`)
            }
          }
        } catch {
          // Ignore abort / teardown errors
        }
      })()
    }

    return async () => {
      disposed = true
      if (watchTimer !== undefined) {
        clearTimeout(watchTimer)
        watchTimer = undefined
      }
      if (watchRetry !== undefined) {
        clearTimeout(watchRetry)
        watchRetry = undefined
      }
      try {
        watcher?.close()
      } catch {}
      watcher = undefined
      eventAbort.abort()
      latestUserBySession.clear()
      loginManager.disposeAll()
      bridge.disposeAll()

      const hookDisposals: Array<Promise<unknown>> = []
      for (const reg of hookRegs) {
        if (reg?.dispose) hookDisposals.push(Promise.resolve(reg.dispose()))
      }
      hookRegs.length = 0
      if (transformReg?.dispose) hookDisposals.push(Promise.resolve(transformReg.dispose()))
      if (rpcReg?.dispose) hookDisposals.push(Promise.resolve(rpcReg.dispose()))
      await Promise.allSettled(hookDisposals)
    }
  },
})
