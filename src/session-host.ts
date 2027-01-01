import type {
  LanguageModelV3CallOptions,
  LanguageModelV3Prompt,
  LanguageModelV3StreamPart,
  LanguageModelV3Usage,
  SharedV3ProviderMetadata,
} from "@ai-sdk/provider"
import type { ChildProcess } from "node:child_process"
import { randomUUID } from "node:crypto"
import { createInterface } from "node:readline"
import type { ClaudeProfileInfo } from "./rpc.js"
import { ClaudeStreamTranslator, formatDuration } from "./stream-translator.js"
import { redactSecrets, type StreamDebugLog } from "./debug-stream.js"
import type { McpCallToolResult } from "./mcp-relay.js"
import {
  RELAY_TOOL_PREFIX,
  RELAY_TOOL_TIMEOUT_MS,
  nextFollowUp,
  extractToolResultsFromPrompt,
  relayKey,
} from "./code-mode.js"
import { parseRateLimitInfo, type ClaudeRateLimitSnapshot } from "./usage.js"
import type { ClaudeBridgeManager } from "./claude-bridge.js"
import {
  formatLateRelayResults,
  type ManagedSession,
  type RelayTurnHandle,
  COMPACTION_FAILED_NOTICE,
  COMPACTION_TIMEOUT_NOTICE,
  MAX_STEER_IDS,
  type PendingRelayCall,
  argsKeyOf,
  relayError,
  taggedUserId,
  latestUserId,
  isVisiblePart,
  stepEnd,
  isEmptyStepNudge,
  isWakeText,
  isCliSlashCommand,
  readWithin,
  LIVE_PERMISSION_MODES,
  controlLine,
  BACKGROUND_WAKE_TEXT,
  RELAY_WAKE_TEXT,
  WAITING_WAKE_TEXT,
  buildTurnUsage,
  plainMessageText,
  isCheckpointMessage,
  PLUGIN_RELOAD_NOTICE,
  silenceNotice,
  saveCompactedCheckpoint,
  sameCheckpoint,
  withCarriedOutput,
  emptyUsage,
  extractCurrentUserPromptText,
  createAttachmentSaver,
  PARA,
  SIDE_QUESTION_MS,
  parseSideQuestion,
  sideAnswerText,
  userInputLine,
} from "./bridge-shared.js"

/** Everything a Claude process's turn needs from the request that started it (see ClaudeSessionHost). */
export interface SessionHostLaunch {
  readonly bridge: ClaudeBridgeManager
  /** Runs a follow-up request through the language model (its `doStream`). */
  readonly runFollowUp: (options: LanguageModelV3CallOptions) => PromiseLike<{ stream: ReadableStream<LanguageModelV3StreamPart> }>
  readonly profileMeta: SharedV3ProviderMetadata
  readonly localStatusMeta: SharedV3ProviderMetadata
  readonly activeProfile: ClaudeProfileInfo
  readonly sessionID: string
  readonly session: ManagedSession
  readonly agent: string
  readonly ephemeral: boolean
  /** A subagent's chat: its turn waits for background work, and Stop ends that work too. */
  readonly subagent?: boolean
  /** The first request's options (later steps' are `latestOptions`). */
  readonly initialOptions: LanguageModelV3CallOptions
  readonly cliArgs: string[]
  readonly env: NodeJS.ProcessEnv
  readonly promptText: string
  /** The OpenCode IDs of the user messages promptText hands over: recorded as given once written. */
  readonly givenIds: readonly string[]
  readonly compactFirst: boolean
  readonly toCompact: string | undefined
  readonly compactPath: string | undefined
  /** The model and permission mode the process runs with now: switched (mutated) by the host. */
  readonly liveSettings: { model: string; mode: string }
  readonly spawnKey: string
  readonly approvalsNeeded: boolean
  readonly relayActive: boolean
  readonly handoffCheckpoint: string | undefined
  readonly attachmentDir: string
  /** Why a new process replaced the one running background work (its reply says so), if it did. */
  readonly restartNotice: false | "settings" | "handoff"
  readonly debugLog: StreamDebugLog | null
}

/**
 * One Claude Code process and the turn (or turns, when it parks) it runs: the stream of the
 * request that started it, Code Mode steps, steering, parking for background work.
 */
export class ClaudeSessionHost implements RelayTurnHandle {
  firstStep!: ReadableStreamDefaultController<LanguageModelV3StreamPart>
  cancelStep: ((owner: ReadableStreamDefaultController<LanguageModelV3StreamPart>) => void) | undefined
  child!: ChildProcess
  /** The turn is over: no more output from this Claude process. */
  closed = false
  finished = false
  terminatedExternally = false
  blockCounter = 0
  stderrBuf = ""
  rl: ReturnType<typeof createInterface> | undefined
  /** Last successful `result` line; the turn ends when the process exits. */
  pendingResult: any = null
  awaitingCompactResult!: boolean
  promptSent!: boolean
  sawCompactBoundary = false
  /** The main agent is in a run: it printed output, and the run's result hasn't come yet. */
  runActive = false
  /** A run Claude Code was already in when it got /compact: its result comes first, and isn't /compact's. */
  runBeforeCompact = false
  compactTimer: ReturnType<typeof setTimeout> | undefined
  /** The message a parked process gets once its compaction ends (see resumeParked). */
  compactPrompt: string | undefined
  /** The message IDs that message carries (see markGiven). */
  compactIds: readonly string[] | undefined
  /** The rate-limit snapshot this turn's own process reported last. */
  turnRateLimit: ClaudeRateLimitSnapshot | null = null
  resultGraceTimer: ReturnType<typeof setTimeout> | undefined
  /** Claude Code's input is closed: it exits once it has nothing left to do. */
  inputClosed = false
  /** Ends a turn whose Claude Code went silent for long (no output, no OpenCode tool running). */
  silenceTimer: ReturnType<typeof setTimeout> | undefined
  /** Closes input once Claude Code has stayed idle briefly (an empty task list can be momentary). */
  closeTimer: ReturnType<typeof setTimeout> | undefined
  /**
   * The reply is done and Claude Code stays alive for background work: the OpenCode
   * request has ended, the chat is idle. The next request (or Claude Code's own reaction
   * to a finished command, which wakes the chat) attaches to this same process.
   */
  parkedFlag = false
  parkedTimer: ReturnType<typeof setTimeout> | undefined
  wakeRequested = false
  /**
   * The chat was woken only to run OpenCode tools a background subagent called: no main
   * run is going on, so once those calls are answered the chat goes idle again.
   */
  relayWake = false
  /** The main agent started a run of its own since the process parked. */
  runSinceParked = false
  parkedIdleTimer: ReturnType<typeof setTimeout> | undefined
  /** Switch requests sent to the running process, by id, so a refusal can be shown. */
  readonly controlNotes = new Map<string, { readonly what: string; readonly undo: () => void }>()
  /** Side questions (/btw) waiting for Claude Code's answer, by request id. */
  readonly sideQuestions = new Map<string, { resolve: (answer: string) => void; reject: (err: Error) => void }>()
  /** Claude Code only switches to bypass mode when it was started in it. */
  launchedBypass!: boolean
  /** An interrupt was sent: the next result is the interrupted run's own, not an answer. */
  interruptPending = false
  interruptTimer: ReturnType<typeof setTimeout> | undefined
  // A Code Mode turn can span several OpenCode steps: each relayed OpenCode tool round
  // ends the current step's stream, and the next step attaches a new one.
  /** The current step's stream; undefined between steps (OpenCode is running tools). */
  ctrl: ReadableStreamDefaultController<LanguageModelV3StreamPart> | undefined
  cancelOwner: ReadableStreamDefaultController<LanguageModelV3StreamPart> | undefined
  cancelFollowUp: (() => void) | undefined
  /** The current step's abort signal. */
  stepSignal: AbortSignal | undefined
  /** Output produced between steps, delivered at the start of the next one. */
  readonly buffered: LanguageModelV3StreamPart[] = []
  bufferSize = 0
  readonly relayPending = new Map<string, PendingRelayCall>()
  readonly dispatched = new Set<string>()
  readonly capturedResults = new Map<string, { text: string; isError: boolean }>()
  readonly stopped = new AbortController()
  readonly awaitingDelivery = new Set<string>()
  readonly queuedUsers = new Set<string>()
  detachedForSteer = false
  recovering = false
  steerDeadline = 0
  detachTimer: ReturnType<typeof setTimeout> | undefined
  readonly mutations: Array<() => void> = []
  draining = false
  flushTimer: ReturnType<typeof setTimeout> | undefined
  /** When this step first emitted a relayed call (bounds its wait for Claude's own tools). */
  relayStepSince: number | undefined
  /** Output tokens already reported in earlier steps' finish parts. */
  reportedOutput = 0
  /** The context size the last step reported. */
  reportedSize = 0
  /**
   * The most a step reports as its context size, from a compaction by OpenCode that Claude Code
   * couldn't follow (a run is going) until its own: OpenCode would compact after every step again.
   */
  sizeCap: number | undefined
  /** Claude Code compacted since a step last reported the context size: OpenCode still has the old one. */
  compactedSinceReport = false
  handedOff = false
  /** Claude Code compacted: the next synthetic message has its summary. */
  summaryDue = false
  stepsEnded = 0
  /** Whether the current step (or the output buffered for the next) showed anything: OpenCode 2.6 nudges an empty "stop" step. */
  stepShown = false
  /** Whether the current step is the one OpenCode attached after a hand-over (Send now). */
  stepAfterSteer = false
  /** False once OpenCode's step limit is reached (toolChoice none): no more relayed calls. */
  toolsAllowedFlag!: boolean
  /**
   * Messages OpenCode delivered into this turn that Claude Code hasn't had: written to it at once
   * (see sendQueued), or held while it compacts. A slash command waits for the end of the run.
   */
  readonly steerMessages: any[] = []
  /** The latest step's request options (the follow-up reuses them). */
  latestOptions!: LanguageModelV3CallOptions
  /** The turn ended normally (a result or a clean exit), not by an error or a signal. */
  cleanEnd = false
  activityKey!: string
  translator!: ClaudeStreamTranslator

  constructor(readonly ctx: SessionHostLaunch) {}

  // The RelayTurnHandle registered in relayTurns: this host itself, one object for its life.
  get profileId(): string {
    return this.ctx.activeProfile.id
  }

  get agent(): string {
    return this.ctx.agent
  }

  get spawnKey(): string {
    return this.ctx.spawnKey
  }

  isContinuation(nextOptions: LanguageModelV3CallOptions): boolean {
    // Handed over while Claude works on: whatever OpenCode asks next (the message it was handed over
    // for, its own "no visible output" one) belongs to that run, which must not be stopped for it.
    if (this.detachedForSteer && !this.closed) return true
    const prompt = nextOptions.prompt
    const latest = latestUserId(nextOptions)
    if ((latest && this.awaitingDelivery.has(latest)) ||
        prompt.some((message) => this.awaitingDelivery.has(taggedUserId(message) ?? ""))) return true
    if (!this.dispatched.size) return false
    if (latest && latest === latestUserId(this.latestOptions)) return true
    return prompt.some((message) =>
      Array.isArray(message.content) && message.content.some((part: any) =>
        part.type === "tool-call" && this.dispatched.has(part.toolCallId),
      ),
    ) || this.hasNewCheckpoint(prompt)
  }

  /** OpenCode compacted the chat since this process's last request. */
  private hasNewCheckpoint(prompt: LanguageModelV3Prompt): boolean {
    return prompt.some((message) => isCheckpointMessage(message) &&
      !this.latestOptions.prompt.some((previous) =>
        isCheckpointMessage(previous) && sameCheckpoint(previous, message),
      ),
    )
  }

  /** The process's next request: one OpenCode compacted before sets how its size is reported (see sizeCap). */
  private takeOptions(next: LanguageModelV3CallOptions): void {
    if (!this.ctx.ephemeral && this.hasNewCheckpoint(next.prompt)) {
      if (this.compactedSinceReport || this.ctx.session.followingCompaction) {
        this.ctx.bridge.endFollowing(this.ctx.session)
        // Set off by a size from before Claude Code compacted: there is nothing left to shrink.
        this.ctx.bridge.noteCompacted(this.ctx.activeProfile, this.ctx.sessionID, this.ctx.session, next.prompt)
      } else if (this.reportedSize > 0) {
        // Below what set it off, with room for the results and messages OpenCode adds to it.
        this.sizeCap = Math.round(this.reportedSize * 0.7)
      }
    }
    this.latestOptions = next
  }

  get detached(): boolean {
    return !this.ctrl && (this.detachedForSteer || this.dispatched.size > 0)
  }

  get awaitingSteer(): boolean {
    // Only a step handed over for a steer: its attach bound (steerAttachMs) is armed.
    // A turn waiting on relayed results OpenCode won't continue is still abandoned.
    return this.detachedForSteer && this.awaitingDelivery.size > 0
  }

  get ended(): boolean {
    return this.closed
  }

  get backgroundRunning(): boolean {
    return !this.closed && !this.translator.backgroundIdle
  }

  get parked(): boolean {
    return this.parkedFlag && !this.closed && !this.inputClosed
  }

  acceptsMode(mode: string): boolean {
    const { liveSettings } = this.ctx
    return mode === liveSettings.mode || (LIVE_PERMISSION_MODES.has(mode) && (mode !== "bypassPermissions" || this.launchedBypass))
  }

  interrupt(): boolean {
    let done = false
    this.serial(() => {
      done = this.tryInterrupt()
    })
    return done
  }

  backgroundTask(entryId: string): boolean {
    if (!this.translator.activity.some((entry) => entry.id === entryId && entry.backgroundable)) return false
    if (this.closed || this.finished || this.inputClosed || !this.child.stdin || this.child.stdin.destroyed || this.child.stdin.writableEnded) return false
    try {
      // Only this task: without tool_use_id, Claude Code also moves subagents' own commands.
      this.child.stdin.write(controlLine({ subtype: "background_tasks", tool_use_id: entryId }), "utf8")
    } catch {
      return false
    }
    return true
  }

  stopTask(entryId: string): boolean {
    const taskId = this.translator.rawTaskId(entryId)
    if (!taskId || this.closed || this.finished || this.inputClosed || !this.child.stdin || this.child.stdin.destroyed || this.child.stdin.writableEnded) return false
    try {
      this.child.stdin.write(controlLine({ subtype: "stop_task", task_id: taskId }), "utf8")
    } catch {
      return false
    }
    return true
  }

  get wakePending(): boolean {
    return this.wakeRequested
  }

  /**
   * Records user messages as given to Claude Code (the delivery record the next turns' catch-up
   * reads): called right after they are written to its input, never before.
   */
  markGiven(ids: readonly string[]): void {
    if (this.ctx.ephemeral || ids.length === 0) return
    this.ctx.bridge.markGivenToClaude(this.ctx.activeProfile.id, this.ctx.sessionID, ids)
  }

  /**
   * Writes a user message to Claude Code's input; its IDs count as given once the pipe takes it.
   * `onError`: the write failed after all (the process went away), so nothing was given.
   */
  writeGiven(line: string, ids: readonly string[], onError?: () => void): void {
    this.child.stdin!.write(line, "utf8", (err?: Error | null) => {
      if (!err) this.markGiven(ids)
      else onError?.()
    })
  }

  resumeParked(
    userText: string | undefined,
    abortSignal: AbortSignal | undefined,
    stepOptions: LanguageModelV3CallOptions,
    settings?: { readonly model: string; readonly mode?: string },
    compact?: { readonly checkpoint: string; readonly path: string; readonly first: boolean },
    givenIds: readonly string[] = [],
  ): ReadableStream<LanguageModelV3StreamPart> {
    const { localStatusMeta, liveSettings, bridge, session } = this.ctx
    let owner: ReadableStreamDefaultController<LanguageModelV3StreamPart>
    return new ReadableStream<LanguageModelV3StreamPart>({
      start: (next) => { this.serial(() => {
        owner = next
        next.enqueue({ type: "stream-start", warnings: [] })
        if (abortSignal?.aborted && !this.closed && this.parkedFlag) {
          // Stopped before it started: the parked process stays as it is.
          for (const part of stepEnd(false, "interrupted", { usage: emptyUsage(), providerMetadata: localStatusMeta }, localStatusMeta)) next.enqueue(part)
          next.close()
          return
        }
        if (this.closed || !this.parkedFlag) {
          next.enqueue({ type: "error", error: new Error("The Claude process ended before this request could reach it.") })
          next.close()
          return
        }
        this.parkedFlag = false
        this.wakeRequested = false
        // This request brought every message that was waiting: no step has to end for them any more.
        this.forgetDeliveries()
        clearTimeout(this.parkedTimer)
        this.parkedTimer = undefined
        clearTimeout(this.parkedIdleTimer)
        this.parkedIdleTimer = undefined
        this.cancelOwner = next
        this.ctrl = next
        this.takeOptions(stepOptions)
        this.toolsAllowedFlag = stepOptions.toolChoice?.type !== "none"
        for (const part of this.buffered) next.enqueue(part)
        this.buffered.length = 0
        this.bufferSize = 0
        this.stepSignal = abortSignal
        if (abortSignal?.aborted) {
          this.onAbort()
          return
        }
        abortSignal?.addEventListener("abort", this.onAbort, { once: true })
        if (userText !== undefined) this.relayWake = false
        // Calls background work made while the chat was idle run in this turn. Calls
        // withdrawn before the chat woke (the subagent was stopped) leave nothing to do.
        if ([...this.relayPending.values()].some((p) => !p.emitted && !p.resolved)) this.scheduleFlush()
        else if (userText === undefined && this.reparkAfterRelay()) return
        if (userText !== undefined) {
          try {
            if (!this.child.stdin || this.child.stdin.destroyed || this.child.stdin.writableEnded) throw new Error("Claude stdin closed")
            // The settings this request asks for, switched on the running process.
            if (settings && settings.model !== liveSettings.model) {
              const id = `oc-${randomUUID()}`
              const previous = liveSettings.model
              const wanted = settings.model
              // Refused: still the old model, so the next request asks again.
              this.controlNotes.set(id, { what: "model", undo: () => { if (liveSettings.model === wanted) liveSettings.model = previous } })
              this.child.stdin.write(controlLine({ subtype: "set_model", model: settings.model }, id), "utf8")
              liveSettings.model = settings.model
            }
            if (settings?.mode !== undefined && settings.mode !== liveSettings.mode) {
              const id = `oc-${randomUUID()}`
              const previous = liveSettings.mode
              const wanted = settings.mode
              this.controlNotes.set(id, { what: "permission mode", undo: () => { if (liveSettings.mode === wanted) liveSettings.mode = previous } })
              this.child.stdin.write(controlLine({ subtype: "set_permission_mode", mode: settings.mode }, id), "utf8")
              liveSettings.mode = settings.mode
            }
            if (!this.child.stdin || this.child.stdin.destroyed || this.child.stdin.writableEnded) throw new Error("Claude stdin closed")
            if (compact?.first && !this.compactedSinceReport) {
              // OpenCode compacted the chat: this process compacts its own conversation first and
              // gets the message after, as a new one would. Its background work runs on.
              this.child.stdin.write(userInputLine("/compact"), "utf8")
              this.awaitingCompactResult = true
              this.promptSent = false
              this.sawCompactBoundary = false
              this.compactPrompt = userText
              this.compactIds = givenIds
              // Claude Code may be in a run of its own (background work finished): that one ends first.
              this.runBeforeCompact = this.runActive
              if (!this.runBeforeCompact) this.armCompactTimer()
            } else {
              this.writeGiven(userInputLine(userText), givenIds)
            }
            if (compact) {
              // Sending /compact spends the attempt, even if Claude later fails (as at spawn).
              session.attemptedCheckpoint = compact.checkpoint
              session.compactWrite = (session.compactWrite ?? Promise.resolve()).then(() => saveCompactedCheckpoint(compact.path, compact.checkpoint))
            }
          } catch {
            this.failCompaction("Claude Code closed its input before your message could be sent.")
            return
          }
          // A new run answers it: an earlier result no longer describes the turn, nor does its text.
          if (this.pendingResult) this.translator.newAnswer()
          this.pendingResult = null
        }
        this.armSilence()
        // The run Claude Code started on its own may be over already, or waiting on a relayed tool.
        if (this.pendingResult) this.settleAfterResult()
        if (this.relayPending.size > 0) this.scheduleFlush()
      }) },
      cancel: () => {
        this.cancelStep?.(owner)
      },
    })
  }

  get toolsAllowed(): boolean {
    return this.toolsAllowedFlag
  }

  sideQuestion(question: string): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      if (this.closed || this.inputClosed || !this.child.stdin || this.child.stdin.destroyed || this.child.stdin.writableEnded) {
        reject(new Error("Claude Code is not running."))
        return
      }
      const id = `oc-${randomUUID()}`
      const timer = setTimeout(() => this.serial(() => {
        if (!this.sideQuestions.delete(id)) return
        reject(new Error("Claude Code did not answer the side question in time."))
        if (this.parkedFlag && !this.ctrl) this.watchParked()
      }), SIDE_QUESTION_MS)
      timer.unref?.()
      this.sideQuestions.set(id, {
        resolve: (answer) => { clearTimeout(timer); resolve(answer) },
        reject: (err) => { clearTimeout(timer); reject(err) },
      })
      // Waiting on an answer keeps a parked process from being closed as idle.
      clearTimeout(this.parkedIdleTimer)
      this.parkedIdleTimer = undefined
      try {
        this.child.stdin.write(controlLine({ subtype: "side_question", question }, id), "utf8")
      } catch {
        this.sideQuestions.delete(id)
        clearTimeout(timer)
        reject(new Error("Claude Code closed its input."))
      }
    })
  }

  steer(id: string, text: string): boolean {
    const { bridge, localStatusMeta, session } = this.ctx
    const sideQuestion = parseSideQuestion(text)
    if (sideQuestion !== null) {
      // /btw: answered beside the run (which goes on untouched), never written as a message.
      if (!sideQuestion || this.closed || this.finished || this.inputClosed) return false
      const seen = session.steeredMessages ??= new Set()
      if (seen.has(id)) return true
      let answer: Promise<string>
      try {
        answer = this.sideQuestion(sideQuestion)
      } catch {
        return false
      }
      seen.add(id)
      if (seen.size > MAX_STEER_IDS) seen.delete(seen.values().next().value!)
      const answers = session.sideAnswers ??= new Map()
      const entry = { question: sideQuestion, answer: answer.catch((err) => `Couldn't ask Claude: ${err instanceof Error ? err.message : String(err)}`), shown: false }
      answers.set(id, entry)
      if (answers.size > MAX_STEER_IDS) answers.delete(answers.keys().next().value!)
      // Shown in the reply now if it's still streaming; otherwise when OpenCode delivers the message.
      void entry.answer.then((reply) => this.serial(() => {
        // Attached: shown now. Between steps (a Code Mode round, a send-now handover):
        // buffered for the next one. Parked (the reply is over): OpenCode's delivery shows it.
        if (entry.shown || this.closed || (!this.ctrl && this.parkedFlag)) return
        entry.shown = true
        this.translator.closeOpenBlocks()
        const blockId = `text-btw-${++this.blockCounter}`
        this.safeEnqueue({ type: "text-start", id: blockId, providerMetadata: localStatusMeta })
        this.safeEnqueue({ type: "text-delta", id: blockId, delta: sideAnswerText(sideQuestion, reply, true), providerMetadata: localStatusMeta })
        this.safeEnqueue({ type: "text-end", id: blockId, providerMetadata: localStatusMeta })
      }))
      return true
    }
    if (this.awaitingCompactResult) {
      // Nothing can go in between /compact and its message: this one follows right after.
      this.requestDelivery(id)
      return false
    }
    const waiting = this.waitingOnWork
    if (this.closed || this.finished || this.terminatedExternally || this.inputClosed || (this.pendingResult && !waiting) || this.parkedFlag) return false
    const seen = session.steeredMessages ??= new Set()
    if (seen.has(id)) return true
    let accepted = false
    this.serial(() => {
      if (this.closed || this.finished || this.inputClosed || this.awaitingCompactResult || (this.pendingResult && !waiting) ||
          !this.child.stdin || this.child.stdin.destroyed || this.child.stdin.writableEnded) return
      try {
        // Failed after all: no longer steered, so the next request sends it as a message.
        this.writeGiven(userInputLine(text), [id], () => {
          seen.delete(id)
          this.awaitingDelivery.delete(id)
        })
      } catch {
        return
      }
      accepted = true
      if (waiting) this.runAgain()
      seen.add(id)
      if (seen.size > MAX_STEER_IDS) seen.delete(seen.values().next().value!)
      this.awaitDelivery(id)
    })
    return accepted
  }

  requestDelivery(id: string): void {
    this.serial(() => {
      // Parked, or about to end: OpenCode hands the message over with its next request anyway.
      if (this.closed || this.finished || this.terminatedExternally || this.inputClosed || this.parkedFlag || (this.pendingResult && !this.waitingOnWork)) return
      // Delivered already (its event came late): another boundary would bring nothing.
      if (this.queuedUsers.has(id) || this.ctx.session.steeredMessages?.has(id) || this.latestOptions.prompt.some((message) => taggedUserId(message) === id)) return
      this.awaitDelivery(id)
    })
  }

  /** Ends the step at its next good moment, so that OpenCode delivers this message. */
  awaitDelivery(id: string) {
    this.awaitingDelivery.add(id)
    if (this.awaitingDelivery.size > MAX_STEER_IDS) this.awaitingDelivery.delete(this.awaitingDelivery.values().next().value!)
    const now = Date.now()
    if (this.steerDeadline <= now) this.steerDeadline = now + this.ctx.bridge.steerWaitMs
    this.handOver()
  }

  forgetDeliveries() {
    this.awaitingDelivery.clear()
    this.steerDeadline = 0
  }

  /** A subagent's chat whose answer is done: it can't park, so it waits for its background work. */
  get waitingOnWork(): boolean {
    return Boolean(this.ctx.subagent && this.pendingResult && !this.inputClosed && !this.translator.backgroundIdle)
  }

  /** A message was written after a result: a new run answers it, and that result no longer ends the turn. */
  runAgain() {
    this.pendingResult = null
    clearTimeout(this.closeTimer)
    this.closeTimer = undefined
  }

  /**
   * Writes the messages OpenCode delivered into this turn to the running Claude Code, which takes
   * them mid-run as it does a steered one. Files are saved and passed by path, as in any prompt.
   * True when something was written.
   */
  sendQueued(): boolean {
    const { ephemeral, attachmentDir, session } = this.ctx
    if (!this.steerMessages.length || ephemeral || this.closed || this.finished || this.terminatedExternally || this.inputClosed ||
        this.awaitingCompactResult || !this.child.stdin || this.child.stdin.destroyed || this.child.stdin.writableEnded) return false
    const batch = this.steerMessages.filter((message) => !isCliSlashCommand(plainMessageText(message)))
    if (!batch.length) return false
    const saver = createAttachmentSaver(attachmentDir, () => {})
    const text = batch
      .map((message) => (Array.isArray(message.content) ? extractCurrentUserPromptText(message.content, saver) : plainMessageText(message)))
      .filter(Boolean)
      .join(PARA)
    const ids = batch.map((message) => taggedUserId(message)).filter((id): id is string => Boolean(id))
    const seen = session.steeredMessages ??= new Set()
    if (text) {
      try {
        // Failed after all: the next turn has them.
        this.writeGiven(userInputLine(text), ids, () => {
          for (const id of ids) seen.delete(id)
          this.keepUnsent(batch)
        })
      } catch {
        return false
      }
      for (const id of ids) {
        seen.add(id)
        if (seen.size > MAX_STEER_IDS) seen.delete(seen.values().next().value!)
      }
      this.relayWake = false
      this.runAgain()
      this.armSilence()
    }
    const held = this.steerMessages.filter((message) => !batch.includes(message))
    this.steerMessages.length = 0
    this.steerMessages.push(...held)
    return Boolean(text)
  }

  /** The turn ends with messages Claude Code never got: the chat's next turn has them (see unsentMessages). */
  keepUnsent(messages: readonly any[]) {
    const { ephemeral, session } = this.ctx
    if (ephemeral) return
    for (const message of messages) {
      const id = taggedUserId(message)
      if (id && !isCliSlashCommand(plainMessageText(message))) (session.unsentMessages ??= new Map()).set(id, message)
    }
  }

  cancelSteerBoundary(id: string, unwrittenOnly = false): void {
    if (unwrittenOnly && this.ctx.session.steeredMessages?.has(id)) return
    this.serial(() => {
      this.awaitingDelivery.delete(id)
      if (!this.awaitingDelivery.size) this.steerDeadline = 0
    })
  }

  call(toolName: string, args: unknown, signal: AbortSignal): Promise<McpCallToolResult> {
    const { bridge } = this.ctx
    if (this.closed) return Promise.resolve(relayError("The Claude turn has already ended."))
    if (!this.toolsAllowedFlag) {
      return Promise.resolve(
        relayError("OpenCode's step limit for this turn is reached: finish the answer without OpenCode tools."),
      )
    }
    return new Promise<McpCallToolResult>((resolve) => {
      const argsKey = argsKeyOf(args)
      const watch = (pending: PendingRelayCall) => {
        const onCallAbort = () => {
          if (pending.resolved || !pending.waiting) return
          pending.waiting = false
          pending.cleanup?.()
          pending.cleanup = undefined
          if (!pending.emitted) {
            pending.resolved = true
            this.relayPending.delete(pending.id)
          }
          // An emitted call keeps running in OpenCode: it stays parked, so a retry of
          // the same call picks it up instead of running the tool twice.
          resolve(relayError("The tool call was cancelled."))
        }
        signal.addEventListener("abort", onCallAbort, { once: true })
        pending.cleanup = () => signal.removeEventListener("abort", onCallAbort)
      }
      for (const waitingCall of this.relayPending.values()) {
        if (waitingCall.emitted && !waitingCall.resolved && !waitingCall.waiting && waitingCall.toolName === toolName && waitingCall.argsKey === argsKey) {
          waitingCall.waiting = true
          waitingCall.resolve = resolve
          watch(waitingCall)
          return
        }
      }
      const id = `ocrelay_${randomUUID().replace(/-/g, "").slice(0, 20)}`
      const pending: PendingRelayCall = {
        id,
        toolName,
        args,
        argsKey,
        since: Date.now(),
        emitted: false,
        resolved: false,
        waiting: true,
        resolve,
      }
      watch(pending)
      this.relayPending.set(id, pending)
      if (this.parkedFlag && !this.ctrl) {
        // Background work calling while the chat is idle: the chat is woken, and the
        // woken turn runs the call like any other relayed one.
        if (!bridge.wakeSession) {
          pending.resolved = true
          pending.cleanup?.()
          this.relayPending.delete(id)
          resolve(relayError("OpenCode tools can't be used by background work while the chat is idle. Use Claude Code's own tools, or report back so the user can ask in the chat."))
          return
        }
        // A main run already going (Claude reacting on its own) ends with its result as
        // usual; only a call with no run around it makes a tool-only turn.
        if (!this.runSinceParked) this.relayWake = true
        this.requestWake(this.runSinceParked ? BACKGROUND_WAKE_TEXT : RELAY_WAKE_TEXT)
        this.armParkedTimer()
        return
      }
      this.scheduleFlush()
    })
  }

  continueWith(
    results: ReadonlyMap<string, { readonly text: string; readonly isError: boolean }>,
    abortSignal: AbortSignal | undefined,
    steers: readonly any[],
    stepOptions: LanguageModelV3CallOptions,
    allowed: boolean,
  ): ReadableStream<LanguageModelV3StreamPart> {
    const { bridge, profileMeta, localStatusMeta, sessionID, session, ephemeral, initialOptions } = this.ctx
    let owner: ReadableStreamDefaultController<LanguageModelV3StreamPart>
    const delivered = new Set(this.dispatched)
    const recovered = new Map(this.capturedResults)
    for (const [id, result] of results) recovered.set(id, result)
    this.capturedResults.clear()
    const missing = new Set([...delivered].filter((id) => !recovered.has(id)))
    const readContext = bridge.readSessionContext
    const settleRelays = () => {
      if (this.closed) return
      this.recovering = false
      for (const id of delivered) {
        const pending = this.relayPending.get(id)
        if (!pending) continue
        this.relayPending.delete(id)
        if (pending.resolved) continue
        pending.resolved = true
        pending.cleanup?.()
        if (!pending.waiting) continue
        const result = recovered.get(id)
        pending.resolve(result
          ? { content: [{ type: "text", text: result.text }], isError: result.isError }
          : relayError(`OpenCode could not recover the result for ${pending.toolName}. The tool may already have run: check its effects before running it again.`))
      }
      if (!this.toolsAllowedFlag) this.failPendingRelays("OpenCode's step limit for this turn is reached: finish the answer without OpenCode tools.")
      if ([...this.relayPending.values()].some((p) => !p.emitted && !p.resolved)) this.scheduleFlush()
      this.sendQueued()
      this.handOver()
      this.reparkAfterRelay()
      // The run may have ended while no step was open.
      this.settleAfterResult()
    }
    return new ReadableStream<LanguageModelV3StreamPart>({
      start: (next) => { this.serial(() => {
        owner = next
        this.cancelOwner = next
        this.ctrl = next
        clearTimeout(this.detachTimer)
        this.detachedForSteer = false
        this.toolsAllowedFlag = allowed
        const seen = latestUserId(stepOptions)
        const tagged = stepOptions.prompt.flatMap((message) => {
          const id = taggedUserId(message)
          return id ? [{ id, message }] : []
        })
        const previous = latestUserId(this.latestOptions) ?? latestUserId(initialOptions)
        const priorIndex = tagged.findIndex(({ id }) => id === previous)
        for (const { id } of tagged) this.awaitingDelivery.delete(id)
        if (seen) this.awaitingDelivery.delete(seen)
        if (this.awaitingDelivery.size === 0) this.steerDeadline = 0
        for (const { id, message } of tagged.slice(priorIndex + 1)) {
          if (isCheckpointMessage(message) || session.steeredMessages?.has(id) || this.queuedUsers.has(id)) continue
          this.queuedUsers.add(id)
          // OpenCode's own notes to an idle or silent chat: Claude is at work, they tell it nothing.
          if (isEmptyStepNudge(message)) {
            // It took the place of the message the step was handed over for: that one still needs a boundary.
            if (this.awaitingDelivery.size) this.steerDeadline = Date.now() + bridge.steerWaitMs
            continue
          }
          if (isWakeText(plainMessageText(message))) continue
          this.steerMessages.push(message)
        }
        this.takeOptions(stepOptions)
        this.steerMessages.push(...steers.filter((message) => !taggedUserId(message)))
        // Claude finished normally while the tools ran, and the user sent messages
        // meanwhile: its remaining output, then one follow-up turn with the late
        // results and those messages (a failed or killed turn just shows its end).
        const followUpNow = this.closed && this.cleanEnd && this.steerMessages.length > 0 && !ephemeral
        next.enqueue({ type: "stream-start", warnings: [] })
        let sawEnd = false
        /** Of the skipped finish: carried into the follow-up's. */
        let skipped = emptyUsage()
        for (const part of this.buffered) {
          if (followUpNow && part.type === "finish") {
            skipped = part.usage
            continue
          }
          if (part.type === "finish" || part.type === "error") sawEnd = true
          next.enqueue(part)
        }
        this.buffered.length = 0
        this.bufferSize = 0
        this.dispatched.clear()
        if (followUpNow) {
          const late = recovered.size ? [{ role: "user", content: [{ type: "text", text: formatLateRelayResults(stepOptions.prompt, recovered) }] }] : []
          this.unregisterRelay()
          this.pipeFollowUp(next, stepOptions.prompt, [...late, ...this.steerMessages.splice(0)], skipped)
          return
        }
        if (this.closed) {
          // The turn ended while OpenCode was running the tools.
          this.keepUnsent(this.steerMessages)
          this.steerMessages.length = 0
          if (!sawEnd) {
            for (const part of stepEnd(this.stepShown, "interrupted", { usage: emptyUsage(), providerMetadata: profileMeta }, localStatusMeta)) next.enqueue(part)
          }
          this.ctrl = undefined
          this.stepShown = false
          this.stepAfterSteer = false
          this.unregisterRelay()
          try {
            next.close()
          } catch {}
          return
        }
        this.stepSignal = abortSignal
        if (abortSignal?.aborted) {
          this.onAbort()
          return
        }
        abortSignal?.addEventListener("abort", this.onAbort, { once: true })
        if (missing.size && readContext) {
          this.recovering = true
          void readWithin(() => readContext(sessionID), bridge.historyReadMs, this.stopped.signal).then((history) => this.serial(() => {
            for (const [id, result] of extractToolResultsFromPrompt(history ?? [], missing)) recovered.set(id, result)
            settleRelays()
          }))
        } else {
          settleRelays()
        }
      }) },
      cancel: () => {
        this.cancelStep?.(owner)
      },
    })
  }

  releaseRelayWake(): boolean {
    let done = false
    this.serial(() => {
      done = this.releaseRelayWakeFor("The user moved on before this OpenCode tool call finished. Continue without its result.")
    })
    return done
  }

  abandon(reason: string, disposition: "interrupted" | "disposed" = "interrupted"): void { this.serial(() => {
    this.dispatched.clear()
    this.detachedForSteer = false
    this.awaitingDelivery.clear()
    this.failPendingRelays(reason)
    this.unregisterRelay()
    this.teardownTurn(disposition)
  }) }

  start(controller: ReadableStreamDefaultController<LanguageModelV3StreamPart>): void {
    const {
      bridge,
      profileMeta,
      localStatusMeta,
      activeProfile,
      sessionID,
      session,
      ephemeral,
      initialOptions: options,
      cliArgs,
      env,
      promptText,
      compactFirst,
      toCompact,
      compactPath,
      liveSettings,
      relayActive,
      restartNotice,
    } = this.ctx
    const host = this
    host.firstStep = controller
    try {
      host.child = bridge.spawnClaude(
        cliArgs,
        env,
        userInputLine(compactFirst ? "/compact" : promptText),
        true,
        // Written with the spawn; after /compact, once it is sent (sendAfterCompaction).
        compactFirst ? undefined : () => host.markGiven(host.ctx.givenIds),
      )
      if (host.child.stdin && toCompact && compactPath) {
        // Sending /compact spends the attempt, even if Claude later fails or exits.
        session.attemptedCheckpoint = toCompact
        const path = compactPath
        const checkpoint = toCompact
        session.compactWrite = (session.compactWrite ?? Promise.resolve()).then(() => saveCompactedCheckpoint(path, checkpoint))
      }
      if (!ephemeral) bridge.openToolUses.delete(relayKey(activeProfile.id, sessionID))
    } catch (err) {
      const errObj = err instanceof Error ? err : new Error(String(err))
      session.lastError = errObj.message
      controller.enqueue({ type: "stream-start", warnings: [] })
      controller.enqueue({ type: "error", error: errObj })
      controller.close()
      return
    }
    if (!ephemeral) {
      session.activeProc = host.child
      session.lastError = null
    }
    bridge.activeProcs.add(host.child)

    host.awaitingCompactResult = compactFirst
    host.promptSent = !compactFirst
    host.launchedBypass = liveSettings.mode === "bypassPermissions"

    host.ctrl = controller
    host.cancelOwner = host.ctrl
    host.stepSignal = options.abortSignal

    host.toolsAllowedFlag = options.toolChoice?.type !== "none"
    host.latestOptions = options

    host.activityKey = relayKey(activeProfile.id, sessionID)
    // This process's activity replaces any earlier process's (whose late updates are ignored).
    if (!ephemeral && bridge.activity.has(host.activityKey)) bridge.setActivity(host.activityKey, null, [])
    host.translator = new ClaudeStreamTranslator(host.safeEnqueue, profileMeta, {
      ...(relayActive ? { suppressTool: (name: string) => name.startsWith(RELAY_TOOL_PREFIX) } : {}),
      ...(ephemeral ? {} : { onActivity: () => bridge.setActivity(host.activityKey, host.translator, host.translator.activity) }),
    })
    if (!ephemeral) bridge.activityOwners.set(host.activityKey, host.translator)

    bridge.procTeardown.set(host.child, (reason) => host.serial(() => host.teardownTurn(reason)))

    host.cancelStep = (owner) => host.serial(() => {
      if (owner !== host.cancelOwner) return
      host.cancelOwner = undefined
      if (host.cancelFollowUp) {
        host.cancelFollowUp()
        return
      }
      if (host.tryInterrupt()) return
      host.terminatedExternally = true
      host.closed = true
      host.ctrl = undefined
      host.stepShown = false
      host.stepAfterSteer = false
      host.dispatched.clear()
      host.detachedForSteer = false
      host.cleanupProc()
      bridge.killProc(host.child)
    })

    if (!ephemeral) bridge.relayTurns.set(relayKey(activeProfile.id, sessionID), this)

    host.safeEnqueue({ type: "stream-start", warnings: [] })
    if (restartNotice) {
      const id = `text-restart-${++host.blockCounter}`
      const notice = restartNotice === "handoff"
        ? "Claude Code's background work was stopped: another model answered in this chat, so Claude Code had to start again with the conversation handed over."
        : "Claude Code's background work was stopped: this message needs a new Claude Code process (its effort, approval mode, tools or attachments changed)."
      host.safeEnqueue({ type: "text-start", id, providerMetadata: localStatusMeta })
      host.safeEnqueue({ type: "text-delta", id, delta: notice, providerMetadata: localStatusMeta })
      host.safeEnqueue({ type: "text-end", id, providerMetadata: localStatusMeta })
    }

    if (options.abortSignal) {
      if (options.abortSignal.aborted) {
        host.onAbort()
        return
      }
      options.abortSignal.addEventListener("abort", host.onAbort, { once: true })
    }
    if (host.awaitingCompactResult) {
      host.armCompactTimer()
    }

    host.child.stderr?.on("data", (chunk: Buffer | string) => host.onStderr(chunk))

    if (host.child.stdout) {
      // Armed from a microtask, after start() has returned (its timing against the start is kept).
      queueMicrotask(() => host.armSilence())
      host.rl = createInterface({ input: host.child.stdout, crlfDelay: Infinity })
      host.rl.on("line", (line) => host.serial(() => host.onLine(line)))
    }

    host.child.on("error", (err) => host.serial(() => host.onChildError(err)))

    host.child.on("close", (code) => host.serial(() => host.onChildClose(code)))
  }

  // Stream attachment, inbox admission and process output all mutate the same turn.
  // Drain synchronously; async history reads rejoin the queue once they settle.
  serial(mutation: () => void) {
    this.mutations.push(mutation)
    if (this.draining) return
    this.draining = true
    try {
      while (this.mutations.length) this.mutations.shift()!()
    } finally {
      this.draining = false
    }
  }

  safeEnqueue = (part: LanguageModelV3StreamPart) => {
    if (this.closed) return
    // Buffered output shows in the step that attaches next.
    if (isVisiblePart(part)) this.stepShown = true
    if (!this.ctrl) {
      this.bufferSize += "delta" in part && typeof part.delta === "string" ? part.delta.length : 0
      if (this.buffered.length >= 8_192 || this.bufferSize > 2_000_000) {
        // A parked Claude Code keeps its background work: output nobody could read is dropped instead.
        if (this.parkedFlag) return
        this.abandon("OpenCode did not attach before the Claude output buffer filled.")
        return
      }
      this.buffered.push(part)
      return
    }
    try {
      this.ctrl.enqueue(part)
    } catch {}
  }

  safeClose() {
    if (this.closed) return
    this.closed = true
    this.cleanupProc()
    const current = this.ctrl
    this.ctrl = undefined
    this.stepShown = false
    this.stepAfterSteer = false
    if (current) {
      try {
        current.close()
      } catch {}
    }
  }

  cleanupProc() {
    const { bridge, activeProfile, sessionID, session, ephemeral } = this.ctx
    this.keepUnsent(this.steerMessages)
    this.stopped.abort()
    for (const side of this.sideQuestions.values()) side.reject(new Error("Claude Code ended before it answered the side question."))
    this.sideQuestions.clear()
    clearTimeout(this.compactTimer)
    if (this.resultGraceTimer) {
      clearTimeout(this.resultGraceTimer)
      this.resultGraceTimer = undefined
    }
    if (this.silenceTimer) {
      clearTimeout(this.silenceTimer)
      this.silenceTimer = undefined
    }
    if (this.closeTimer) {
      clearTimeout(this.closeTimer)
      this.closeTimer = undefined
    }
    clearTimeout(this.parkedTimer)
    this.parkedTimer = undefined
    clearTimeout(this.parkedIdleTimer)
    this.parkedIdleTimer = undefined
    clearTimeout(this.interruptTimer)
    this.interruptTimer = undefined
    if (this.flushTimer) {
      clearTimeout(this.flushTimer)
      this.flushTimer = undefined
    }
    // Tool calls of an ended process can't be asked about any more (a newer process of
    // this thread has already started from a clean slate).
    if (!ephemeral && (session.activeProc === this.child || session.activeProc === undefined)) {
      bridge.openToolUses.delete(relayKey(activeProfile.id, sessionID))
    }
    // Nothing this process started is running any more (a newer process's status stays).
    this.translator.stop()
    if (!ephemeral) bridge.setActivity(this.activityKey, this.translator, [])
    if (session.activeProc === this.child) {
      session.activeProc = undefined
    }
    bridge.activeProcs.delete(this.child)
    bridge.procTeardown.delete(this.child)
    this.stepSignal?.removeEventListener("abort", this.onAbort)
    try {
      this.rl?.close()
    } catch {}
    this.failPendingRelays("The Claude turn ended before OpenCode returned this tool's result.")
    // Between steps the next step still has to collect what was buffered.
    if (this.ctrl || (!this.detachedForSteer && this.dispatched.size === 0)) this.unregisterRelay()
  }

  unregisterRelay() {
    const { bridge, activeProfile, sessionID } = this.ctx
    clearTimeout(this.detachTimer)
    const key = relayKey(activeProfile.id, sessionID)
    if (bridge.relayTurns.get(key) === this) bridge.relayTurns.delete(key)
  }

  /** Answers every relayed call still waiting (the turn ended or was superseded). */
  failPendingRelays(text: string) {
    for (const pending of this.relayPending.values()) {
      if (pending.resolved) continue
      pending.resolved = true
      pending.cleanup?.()
      if (pending.waiting) pending.resolve(relayError(text))
    }
    this.relayPending.clear()
  }

  teardownTurn(reason: "interrupted" | "disposed") {
    const { bridge, profileMeta, localStatusMeta } = this.ctx
    if (this.closed) return
    this.terminatedExternally = true
    bridge.killProc(this.child)
    this.translator.finalize("interrupted")
    if (reason === "disposed") {
      // Say why the turn stopped (a silent stop looks like Claude gave up). Local status:
      // never part of the conversation or a handoff.
      const noticeId = `text-unloaded-${++this.blockCounter}`
      this.safeEnqueue({ type: "text-start", id: noticeId, providerMetadata: localStatusMeta })
      this.safeEnqueue({
        type: "text-delta",
        id: noticeId,
        delta: PLUGIN_RELOAD_NOTICE,
        providerMetadata: localStatusMeta,
      })
      this.safeEnqueue({ type: "text-end", id: noticeId, providerMetadata: localStatusMeta })
      this.safeEnqueue({
        type: "finish",
        finishReason: { unified: "stop", raw: "plugin_unloaded" },
        usage: emptyUsage(),
        // A partly streamed reply is still Claude's: only the notice part is local.
        providerMetadata: this.translator.emittedAnyText ? profileMeta : localStatusMeta,
      })
    }
    this.safeClose()
  }

  /** Usage for the finish of the current step: later steps report only their own output. */
  stepUsage(resultUsage: unknown) {
    const total = this.translator.totalOutputTokens
    const delta = total - this.reportedOutput
    this.reportedOutput = total
    const usage = buildTurnUsage(this.translator.lastCallUsage, delta, this.stepsEnded > 0 ? undefined : resultUsage, this.stepsEnded > 0, this.sizeCap)
    if (this.translator.lastCallUsage && usage.inputTokens.total) {
      this.reportedSize = usage.inputTokens.total + (usage.outputTokens.total ?? 0)
      this.compactedSinceReport = false
    }
    return usage
  }

  onAbort = () => {
    this.serial(() => {
      if (!this.tryInterrupt()) this.teardownTurn("interrupted")
    })
  }

  /** Closes Claude Code's input; it then exits by itself (the grace timer is the fallback). */
  closeInput() {
    if (this.inputClosed) return
    this.inputClosed = true
    try {
      this.child.stdin?.end()
    } catch {}
    this.startGrace()
  }

  /** After a result with input closed: Claude Code should exit; if it doesn't, it is stopped. */
  startGrace() {
    const { bridge } = this.ctx
    if (this.resultGraceTimer) clearTimeout(this.resultGraceTimer)
    this.resultGraceTimer = setTimeout(() => this.serial(() => {
      this.resultGraceTimer = undefined
      if (this.closed || this.finished) return
      this.finishFromResult("result_timeout")
      bridge.killProc(this.child)
    }), bridge.resultGraceMs)
  }

  /**
   * After a result: input closes once Claude Code's own background task list has stayed
   * empty for a moment (it wakes agents when their work finishes, and closing its input
   * earlier makes it stop that work; a resumed agent can be listed again right after an
   * empty list). Work listed again, or the main agent running again, keeps it open.
   */
  settleAfterResult() {
    const { bridge } = this.ctx
    if (!this.pendingResult || this.closed || this.finished) return
    // A result of a run that started after input closed: the exit grace starts again.
    if (this.inputClosed) return this.startGrace()
    if (this.parkedFlag) return
    if (!this.translator.backgroundIdle && !this.parkable) {
      if (this.closeTimer) clearTimeout(this.closeTimer)
      this.closeTimer = undefined
      // A message may have waited for this answer to show.
      this.handOver()
      return
    }
    if (this.closeTimer) return
    this.closeTimer = setTimeout(() => this.serial(() => {
      this.closeTimer = undefined
      if (!this.pendingResult || this.closed || this.finished || this.inputClosed || this.parkedFlag) return
      // Closing input would leave a side question unanswered.
      if (this.sideQuestions.size > 0) return
      if (this.translator.backgroundIdle) this.closeInput()
      else if (this.canPark()) this.park()
      else if (this.parkable) this.parkForFollowUp()
    }), bridge.idleCloseMs)
  }

  /**
   * The main agent has said its piece and only background work (commands, subagents) keeps
   * Claude Code busy: the reply doesn't wait for it. Claude Code reports that work itself,
   * in a run of its own, once it finishes (that run wakes the chat).
   */
  canPark() {
    return this.parkable && this.steerMessages.length === 0
  }

  /** As canPark, with a slash command perhaps still waiting for the run to end (see parkForFollowUp). */
  get parkable(): boolean {
    const { ephemeral, subagent } = this.ctx
    // A subagent's parent takes the turn's end as the subagent's: it waits for the work instead.
    return !ephemeral && !subagent && Boolean(this.ctrl) && Boolean(this.pendingResult) && !this.translator.backgroundIdle &&
      this.relayPending.size === 0 && this.dispatched.size === 0 && !this.awaitingCompactResult
  }

  /**
   * Ends the OpenCode request but keeps Claude Code running, so the chat is free while its
   * background work lives on. Claude Code wakes itself when that work finishes.
   */
  park() {
    const current = this.ctrl
    if (!current || !this.canPark()) return
    const msg = this.pendingResult
    this.settleReply()
    this.endStep(this.stepShown, typeof msg.subtype === "string" ? msg.subtype : "parked", msg.usage)
    this.enterParked(current)
  }

  /**
   * As park, with a slash command that waited for the run to end: it runs now, as a request of its
   * own on the parked process, in the same reply. The background work doesn't hold it up.
   */
  parkForFollowUp() {
    const target = this.ctrl
    if (!target || !this.parkable || !this.steerMessages.length) return
    this.settleReply()
    this.runParked(target)
  }

  /** Parks, and runs the waiting messages on the parked process, in the reply `target` streams. */
  runParked(target: ReadableStreamDefaultController<LanguageModelV3StreamPart>) {
    const unreported = this.stepUsage(this.pendingResult?.usage)
    this.enterParked()
    this.pipeFollowUp(target, this.latestOptions.prompt, this.steerMessages.splice(0), unreported, false)
  }

  /** Claude has the other model's checkpoint this turn was started with: later ones build on it. */
  markHandedOff() {
    const { bridge, activeProfile, sessionID, handoffCheckpoint } = this.ctx
    if (handoffCheckpoint === undefined || this.handedOff) return
    this.handedOff = true
    bridge.markCheckpointHandled(activeProfile, sessionID, handoffCheckpoint)
  }

  /** The reply is complete: closes it, with the result's own text when nothing was streamed. */
  settleReply() {
    const { profileMeta, session, ephemeral } = this.ctx
    const msg = this.pendingResult
    this.translator.closeOpenBlocks()
    this.markHandedOff()
    if (!this.translator.emittedRunText && typeof msg?.result === "string" && msg.result.length > 0) {
      const id = `text-result-${++this.blockCounter}`
      this.safeEnqueue({ type: "text-start", id, providerMetadata: profileMeta })
      this.safeEnqueue({ type: "text-delta", id, delta: msg.result, providerMetadata: profileMeta })
      this.safeEnqueue({ type: "text-end", id, providerMetadata: profileMeta })
    }
    if (!ephemeral) session.lastError = null
  }

  /** Ends the current step (see stepEnd for one that showed nothing). */
  endStep(shown: boolean, raw: string, resultUsage?: unknown) {
    const { profileMeta, localStatusMeta } = this.ctx
    for (const part of stepEnd(shown, raw, { usage: this.stepUsage(resultUsage), providerMetadata: profileMeta }, localStatusMeta)) this.safeEnqueue(part)
  }

  /** `current`: the step's stream, closed here (not when a follow-up goes on in it). */
  enterParked(current?: ReadableStreamDefaultController<LanguageModelV3StreamPart>) {
    this.pendingResult = null
    this.translator.newAnswer()
    this.parkedFlag = true
    this.runSinceParked = false
    this.wakeRequested = false
    clearTimeout(this.closeTimer)
    this.closeTimer = undefined
    clearTimeout(this.resultGraceTimer)
    this.resultGraceTimer = undefined
    clearTimeout(this.silenceTimer)
    this.silenceTimer = undefined
    this.stepsEnded++
    this.stepSignal?.removeEventListener("abort", this.onAbort)
    this.stepSignal = undefined
    this.cancelOwner = undefined
    this.ctrl = undefined
    this.stepShown = false
    this.stepAfterSteer = false
    try {
      current?.close()
    } catch {}
    this.armParkedTimer()
    this.watchParked()
  }

  /** Bounds a parked process that stays quiet: any output from it (a subagent at work) restarts it. */
  armParkedTimer() {
    const { bridge, activeProfile, sessionID, ephemeral } = this.ctx
    clearTimeout(this.parkedTimer)
    this.parkedTimer = setTimeout(() => this.serial(() => {
      // Waiting on the user (an approval prompt) or on OpenCode (a relayed tool) isn't quiet.
      if (!ephemeral && (bridge.approvalsWaiting.get(relayKey(activeProfile.id, sessionID)) ?? 0) > 0) return this.armParkedTimer()
      if ([...this.relayPending.values()].some((p) => !p.resolved)) return this.armParkedTimer()
      this.abandon("Claude Code was stopped: its background work went quiet for too long.")
    }), bridge.parkedIdleMs)
    this.parkedTimer.unref?.()
  }

  /** Wakes the idle chat once to show what Claude Code produced on its own. */
  requestWake(text = BACKGROUND_WAKE_TEXT) {
    const { bridge, sessionID } = this.ctx
    if (this.wakeRequested) return
    // Without a way to wake the chat, the output waits for its next message.
    this.wakeRequested = Boolean(bridge.wakeSession)
    // A wake that failed is tried again on Claude Code's next output, not in a loop.
    void bridge.wakeSession?.(sessionID, text)?.catch(() => {
      const retry = setTimeout(() => this.serial(() => {
        if (!this.parkedFlag || this.ctrl) return
        this.wakeRequested = false
        // A relayed call is still waiting: it needs the chat, so ask again.
        if (this.relayWake && [...this.relayPending.values()].some((p) => !p.resolved)) return this.requestWake(RELAY_WAKE_TEXT)
        this.watchParked()
      }), 30_000)
      retry.unref?.()
    })
  }

  /**
   * Parked with nothing left running (the commands ended, or one was stopped) and Claude
   * Code didn't react: the process has no reason to stay, so it exits.
   */
  watchParked() {
    const { bridge } = this.ctx
    clearTimeout(this.parkedIdleTimer)
    this.parkedIdleTimer = undefined
    if (!this.parkedFlag || this.ctrl || this.closed || this.inputClosed || this.wakeRequested || !this.translator.backgroundIdle || this.sideQuestions.size > 0) return
    this.parkedIdleTimer = setTimeout(() => this.serial(() => {
      this.parkedIdleTimer = undefined
      if (this.parkedFlag && !this.ctrl && !this.closed && !this.wakeRequested && this.translator.backgroundIdle && this.sideQuestions.size === 0) this.closeInput()
    }), bridge.parkedSettleMs)
    this.parkedIdleTimer.unref?.()
  }

  finishFromResult(rawFallback: string, allowFollowUp = true) {
    const { profileMeta, session, ephemeral } = this.ctx
    if (this.finished || this.closed) return
    this.finished = true
    const msg = this.pendingResult ?? {}
    this.translator.finalize("completed")
    this.markHandedOff()

    if (!this.translator.emittedRunText && typeof msg.result === "string" && msg.result.length > 0) {
      const id = `text-result-${++this.blockCounter}`
      this.safeEnqueue({ type: "text-start", id, providerMetadata: profileMeta })
      this.safeEnqueue({ type: "text-delta", id, delta: msg.result, providerMetadata: profileMeta })
      this.safeEnqueue({ type: "text-end", id, providerMetadata: profileMeta })
    }

    if (!ephemeral) session.lastError = null
    this.cleanEnd = allowFollowUp
    if (allowFollowUp && this.chainFollowUp()) return
    // A step attached after a hand-over can hold only the turn's end: Claude already finished.
    // (An answer that is empty on its own still gets OpenCode's nudge.)
    this.endStep(this.stepShown || !this.stepAfterSteer, typeof msg.subtype === "string" ? msg.subtype : rawFallback, msg.usage)
    this.safeClose()
  }

  /**
   * Ends this turn without a finish and streams the follow-up turn (the user's message,
   * resumed on the same Claude session) into the same reply. False when there is none.
   */
  chainFollowUp(): boolean {
    const { ephemeral } = this.ctx
    const target = this.ctrl
    if (this.steerMessages.length === 0 || !target || ephemeral) return false
    // What this turn hasn't reported yet: part of the follow-up's (single) finish.
    const unreported = this.stepUsage(this.pendingResult?.usage)
    this.ctrl = undefined
    this.stepShown = false
    this.stepAfterSteer = false
    this.closed = true
    this.cleanupProc()
    this.pipeFollowUp(target, this.latestOptions.prompt, this.steerMessages.splice(0), unreported)
    return true
  }

  /**
   * Runs the follow-up turn (by now this turn has ended, so the request takes the normal,
   * resumed path) and streams it into `target`, the current step's stream. A slash command among
   * the messages runs alone: what comes after it waits for its run to end (see inherit).
   */
  pipeFollowUp(
    target: ReadableStreamDefaultController<LanguageModelV3StreamPart>,
    base: LanguageModelV3Prompt,
    messages: readonly any[],
    /** What the reply's finish would have reported without the follow-up: the follow-up's adds to it. */
    unreported: LanguageModelV3Usage,
    /** This turn ended: cancelling the step cancels the follow-up. A parked one stops by its abort signal. */
    ended = true,
  ) {
    const options = this.latestOptions
    const { bridge, activeProfile, sessionID, session } = this.ctx
    const carried = unreported.outputTokens.total ?? 0
    const { generation } = session
    const queue = [...messages]
    // They are this follow-up's to hand over now, not the next turn's.
    for (const message of queue) session.unsentMessages?.delete(taggedUserId(message) ?? "")
    let batch: any[] = []
    let reader: ReadableStreamDefaultReader<LanguageModelV3StreamPart> | undefined
    let cancelled = false
    if (ended) this.cancelFollowUp = () => {
      cancelled = true
      void reader?.cancel()
    }
    void (async () => {
      try {
        for (let turn = 1; ; turn++) {
          const waiting = [...queue]
          const prompt = nextFollowUp(base, queue)
          batch = waiting.slice(0, waiting.length - queue.length)
          const { stream: next } = await this.ctx.runFollowUp({ ...options, prompt })
          // The turn that runs now has the rest: it goes on with them when its run ends, as with
          // any message that waits for that, and drops them when it is stopped or fails.
          const host = bridge.relayTurns.get(relayKey(activeProfile.id, sessionID))
          if (host && !host.parked && !host.detached && !host.ended) host.inherit(queue.splice(0), this.queuedUsers)
          reader = next.getReader()
          if (cancelled) await reader.cancel()
          let more = false
          while (true) {
            const { done, value } = await reader.read()
            if (done) break
            if (value.type === "stream-start") continue
            if (value.type === "finish") {
              // Answered by the plugin itself (/chrome): no turn runs that could take the rest.
              more = queue.length > 0 && value.finishReason.raw === "chrome_toggle" && !cancelled && !options.abortSignal?.aborted
              if (!more) target.enqueue({ ...value, usage: value.usage.inputTokens.total ? withCarriedOutput(value.usage, carried) : unreported })
              continue
            }
            // Each turn names its blocks from one on: two in the same reply would share names.
            target.enqueue("id" in value && /^(?:text|reasoning)-/.test(value.type) ? { ...value, id: `${value.id}-f${turn}` } as typeof value : value)
          }
          if (!more) break
        }
      } catch (err) {
        void reader?.cancel().catch(() => {})
        try {
          target.enqueue({ type: "error", error: err instanceof Error ? err : new Error(String(err)) })
        } catch {}
      } finally {
        // A turn that never got as far as Claude Code leaves them to the next one (not past a reset).
        if (session.generation === generation) {
          const given = bridge.givenToClaude(activeProfile.id, sessionID)
          this.keepUnsent([...batch, ...queue].filter((message) => !given.has(taggedUserId(message) ?? "")))
        }
        try {
          target.close()
        } catch {}
      }
    })()
  }

  /** Messages that wait for this turn's run to end, from the turn before it in the same reply (see pipeFollowUp). */
  inherit(messages: readonly any[], known: ReadonlySet<string>): void {
    this.serial(() => {
      for (const id of known) this.queuedUsers.add(id)
      this.steerMessages.push(...messages)
    })
  }

  failCompaction(text: string) {
    const { bridge, session } = this.ctx
    session.lastError = text
    this.translator.finalize("failed")
    this.safeEnqueue({ type: "error", error: new Error(text) })
    this.safeClose()
    bridge.killProc(this.child)
  }

  armCompactTimer() {
    clearTimeout(this.compactTimer)
    this.compactTimer = setTimeout(() => this.serial(() => this.sendAfterCompaction(COMPACTION_TIMEOUT_NOTICE)), this.ctx.bridge.compactWaitMs)
    this.compactTimer.unref?.()
  }

  sendAfterCompaction(notice?: string) {
    const { localStatusMeta } = this.ctx
    const promptText = this.compactPrompt ?? this.ctx.promptText
    if (this.closed || this.promptSent) return
    if (notice) {
      this.translator.closeOpenBlocks()
      const id = `text-compaction-${++this.blockCounter}`
      this.safeEnqueue({ type: "text-start", id, providerMetadata: localStatusMeta })
      this.safeEnqueue({ type: "text-delta", id, delta: notice, providerMetadata: localStatusMeta })
      this.safeEnqueue({ type: "text-end", id, providerMetadata: localStatusMeta })
    }
    try {
      if (!this.child.stdin || this.child.stdin.destroyed || this.child.stdin.writableEnded) throw new Error("Claude stdin closed")
      this.writeGiven(userInputLine(promptText), this.compactIds ?? this.ctx.givenIds)
      this.promptSent = true
      this.compactPrompt = undefined
      this.compactIds = undefined
      this.armSilence()
    } catch {
      this.failCompaction("Claude Code closed its input before your message could be sent.")
    }
  }

  detachStep(forSteer: boolean) {
    const { bridge } = this.ctx
    this.stepsEnded++
    this.relayStepSince = undefined
    this.stepSignal?.removeEventListener("abort", this.onAbort)
    this.stepSignal = undefined
    this.cancelOwner = undefined
    const current = this.ctrl
    this.ctrl = undefined
    this.stepShown = false
    this.stepAfterSteer = forSteer
    this.detachedForSteer = forSteer
    this.steerDeadline = 0
    clearTimeout(this.detachTimer)
    this.detachTimer = setTimeout(() => this.serial(() => {
      if (this.releaseRelayWakeFor("OpenCode did not finish this tool call in time.")) return
      this.abandon("OpenCode did not continue the Claude turn in time.")
    }), forSteer ? bridge.steerAttachMs : RELAY_TOOL_TIMEOUT_MS)
    this.detachTimer.unref?.()
    try {
      current?.close()
    } catch {}
  }

  handOver() {
    // No deadline: a native tool that never settles keeps the step streaming as usual; the turn's
    // end delivers the message instead. (A message without files is with Claude already, so waiting
    // only delays where it shows.)
    if (this.closed || !this.ctrl || this.recovering || (this.pendingResult && !this.waitingOnWork) || !this.steerDeadline) return
    // A step that showed nothing yet isn't ended: it would leave an empty reply (see stepEnd).
    if (!this.stepShown || this.awaitingCompactResult) return
    if (this.relayPending.size || this.translator.hasOpenToolCalls) return
    this.translator.closeOpenBlocks()
    this.markHandedOff()
    this.endStep(true, "steer")
    this.detachStep(true)
  }

  /**
   * Emits the relayed calls as regular OpenCode tool calls at once (OpenCode starts a
   * tool as soon as its call is in the stream), then ends the step with them so their
   * results come back in the next request; the Claude process keeps waiting on the MCP
   * calls. While Claude's own parallel tool calls are still running the step stays open
   * (up to relayNativeWaitMs), so their results stay in this step; after that, their
   * cards are settled here and their real results reach Claude only.
   */
  flushRelay() {
    const { bridge, profileMeta } = this.ctx
    this.flushTimer = undefined
    if (this.closed || !this.ctrl || this.recovering) return
    const unsent = [...this.relayPending.values()].filter((p) => !p.emitted && !p.resolved)
    if (unsent.length > 0) {
      this.translator.closeOpenBlocks()
      this.relayStepSince ??= Date.now()
      this.emitRelayCalls(unsent)
    }
    if (this.dispatched.size === 0) return
    if (this.translator.hasOpenToolCalls) {
      if (Date.now() - (this.relayStepSince ?? Date.now()) < bridge.relayNativeWaitMs) {
        this.flushTimer = setTimeout(() => this.serial(() => this.flushRelay()), 500)
        return
      }
      this.translator.settleOpenToolCalls("Still running when Claude called an OpenCode tool; its result went to Claude directly.")
    }
    this.translator.closeOpenBlocks()
    // It answered: a compaction before the turn ends must not hand the chat over again.
    this.markHandedOff()
    this.safeEnqueue({
      type: "finish",
      finishReason: { unified: "tool-calls", raw: "tool_calls" },
      usage: this.stepUsage(undefined),
      providerMetadata: profileMeta,
    })
    this.detachStep(false)
  }

  emitRelayCalls(unsent: PendingRelayCall[]) {
    const { profileMeta } = this.ctx
    for (const pending of unsent) {
      pending.emitted = true
      this.dispatched.add(pending.id)
      let input: string
      try {
        input = JSON.stringify(pending.args ?? {})
      } catch {
        input = "{}"
      }
      this.safeEnqueue({ type: "tool-input-start", id: pending.id, toolName: pending.toolName, providerMetadata: profileMeta })
      this.safeEnqueue({ type: "tool-input-delta", id: pending.id, delta: input })
      this.safeEnqueue({ type: "tool-input-end", id: pending.id })
      this.safeEnqueue({
        type: "tool-call",
        toolCallId: pending.id,
        toolName: pending.toolName,
        input,
        providerMetadata: profileMeta,
      })
    }
  }

  /**
   * A turn woken only for background work's OpenCode tools whose calls are all answered:
   * the chat goes idle again. Not when user messages came with the results (see sendQueued): they
   * start a run, and the turn ends with its result. True when the turn was parked.
   */
  reparkAfterRelay(): boolean {
    if (!this.relayWake || !this.ctrl || this.closed || this.pendingResult) return false
    if ([...this.relayPending.values()].some((p) => !p.resolved) || this.dispatched.size > 0) return false
    this.relayWake = false
    const current = this.ctrl
    this.translator.closeOpenBlocks()
    // A slash command that came with the results: nothing else would run it.
    if (this.steerMessages.length) {
      this.runParked(current)
      return true
    }
    this.endStep(this.stepShown, "background_relay")
    this.enterParked(current)
    return true
  }

  /** A relay-only turn OpenCode left (stopped, moved on, timed out): its calls fail, the process parks. */
  releaseRelayWakeFor(reason: string): boolean {
    if (!this.relayWake || this.ctrl || this.closed || this.parkedFlag) return false
    this.failPendingRelays(reason)
    this.dispatched.clear()
    this.detachedForSteer = false
    clearTimeout(this.detachTimer)
    this.relayWake = false
    this.parkedFlag = true
    this.runSinceParked = false
    this.wakeRequested = false
    this.armParkedTimer()
    this.watchParked()
    return true
  }

  scheduleFlush() {
    if (this.flushTimer) clearTimeout(this.flushTimer)
    this.flushTimer = setTimeout(() => this.serial(() => this.flushRelay()), 60)
  }

  /**
   * The user stopped a request while background work (commands, subagents) is running:
   * Claude Code's current run is interrupted (the process and its work carry on) instead of
   * the process being killed. False when this doesn't apply.
   */
  tryInterrupt(): boolean {
    const { ephemeral } = this.ctx
    const current = this.ctrl
    if (this.relayWake && current && !this.closed && !this.finished && !this.parkedFlag && !this.pendingResult) {
      // A turn woken only for background work's OpenCode tools: no run to interrupt.
      this.failPendingRelays("The user stopped this OpenCode tool call. Continue without its result.")
      this.dispatched.clear()
      this.keepUnsent(this.steerMessages)
      this.steerMessages.length = 0
      this.relayWake = false
      this.translator.closeOpenBlocks()
      this.endStep(this.stepShown, "interrupted")
      this.enterParked(current)
      return true
    }
    // A stopped subagent is stopped with its background work (its parent cancelled it).
    if (ephemeral || this.ctx.subagent || !current || this.closed || this.finished || this.inputClosed || this.parkedFlag || this.awaitingCompactResult) return false
    if (this.translator.backgroundIdle || this.relayPending.size > 0 || this.dispatched.size > 0) return false
    if (!this.child.stdin || this.child.stdin.destroyed || this.child.stdin.writableEnded) return false
    try {
      if (!this.pendingResult) {
        // A plain interrupt also kills every background subagent (Claude Code 2.1.332):
        // this one ends only the run, as Stop does in Claude Code's own terminal.
        this.child.stdin.write(controlLine({ subtype: "interrupt", spare_background_tasks: true }), "utf8")
        // The interrupted run ends with a result of its own, which is not an answer to anything.
        this.interruptPending = true
        clearTimeout(this.interruptTimer)
        this.interruptTimer = setTimeout(() => this.serial(() => { this.interruptPending = false }), 10_000)
        this.interruptTimer.unref?.()
      }
    } catch {
      return false
    }
    this.translator.settleOpenToolCalls("Interrupted.")
    this.markHandedOff()
    this.keepUnsent(this.steerMessages)
    this.steerMessages.length = 0
    this.endStep(this.stepShown, "interrupted")
    this.enterParked(current)
    return true
  }

  /**
   * A Claude Code that produces nothing for long (while no relayed OpenCode tool or approval
   * is waiting) first gets a notice in the reply: a long test or build is not a reason to
   * kill it, and the user can move it to the background, ask with /btw or stop the
   * answer. Only a turn silent for `silenceStopMs` in all is stopped (spare interrupt
   * first, so background work survives).
   */
  armSilence(since = Date.now()) {
    const { bridge, localStatusMeta, activeProfile, sessionID, session, ephemeral } = this.ctx
    if (this.silenceTimer) clearTimeout(this.silenceTimer)
    this.silenceTimer = undefined
    // A parked Claude Code has its own bound (parkedIdleMs).
    if (this.parkedFlag) return
    const elapsed = Date.now() - since
    const noticed = elapsed >= bridge.backgroundSilenceMs
    const wait = Math.max(1, (noticed ? bridge.silenceStopMs : bridge.backgroundSilenceMs) - elapsed)
    this.silenceTimer = setTimeout(() => this.serial(() => {
      this.silenceTimer = undefined
      if (this.closed || this.finished || this.parkedFlag) return
      // Waiting on OpenCode (a relayed tool) or on the user (an approval prompt) isn't silence.
      if ([...this.relayPending.values()].some((pending) => !pending.resolved)) return this.armSilence()
      if (!ephemeral && (bridge.approvalsWaiting.get(relayKey(activeProfile.id, sessionID)) ?? 0) > 0) return this.armSilence()
      const silentMs = Date.now() - since
      if (silentMs < bridge.silenceStopMs) {
        if (!ephemeral) {
          const id = `text-silence-${++this.blockCounter}`
          this.safeEnqueue({ type: "text-start", id, providerMetadata: localStatusMeta })
          this.safeEnqueue({ type: "text-delta", id, delta: silenceNotice(this.translator.activity, silentMs), providerMetadata: localStatusMeta })
          this.safeEnqueue({ type: "text-end", id, providerMetadata: localStatusMeta })
        }
        return this.armSilence(since)
      }
      if (this.pendingResult) {
        this.finishFromResult("silence_timeout")
        bridge.killProc(this.child)
        return
      }
      // Silent for good: end the answer the way Stop does, killing only what ignores it.
      const text = `Claude Code produced no output for ${formatDuration(silentMs)}, so this answer was stopped.`
      if (!ephemeral) session.lastError = text
      const noticeId = `text-silence-${++this.blockCounter}`
      this.safeEnqueue({ type: "text-start", id: noticeId, providerMetadata: localStatusMeta })
      this.safeEnqueue({ type: "text-delta", id: noticeId, delta: text, providerMetadata: localStatusMeta })
      this.safeEnqueue({ type: "text-end", id: noticeId, providerMetadata: localStatusMeta })
      if (this.tryInterrupt()) return
      this.finished = true
      this.translator.finalize("failed")
      this.safeEnqueue({ type: "error", error: new Error(text) })
      this.safeClose()
      bridge.killProc(this.child)
    }), wait)
    this.silenceTimer.unref?.()
  }

  onStderr(chunk: Buffer | string) {
    this.stderrBuf += typeof chunk === "string" ? chunk : chunk.toString("utf8")
    // Only the tail is ever shown; a chatty long turn must not grow it without bound.
    if (this.stderrBuf.length > 64_000) this.stderrBuf = this.stderrBuf.slice(-32_000)
  }

  onLine(line: string) {
    const { bridge, profileMeta, localStatusMeta, activeProfile, sessionID, session, ephemeral, approvalsNeeded, debugLog } = this.ctx
    if (this.closed || this.terminatedExternally) return
    const trimmed = line.trim()
    if (!trimmed) return
    debugLog?.line(trimmed)

    let msg: any
    try {
      msg = JSON.parse(trimmed)
    } catch {
      return
    }

    if (!ephemeral && typeof msg?.session_id === "string" && msg.session_id.length > 0) {
      bridge.setStoredClaudeSessionId(activeProfile, sessionID, msg.session_id)
    }
    if (!ephemeral && msg?.type === "system" && msg.subtype === "init" && Array.isArray(msg.tools) && !session.chrome) {
      // The profile's own Claude Code setting ("Enabled by default") loaded the browser.
      session.chromeByDefault = msg.tools.some((t: unknown) => String(t).startsWith("mcp__claude-in-chrome__"))
    }

    if (msg?.type === "control_response") {
      const side = this.sideQuestions.get(msg.response?.request_id)
      if (side) {
        this.sideQuestions.delete(msg.response.request_id)
        if (msg.response.subtype === "error") {
          side.reject(new Error(redactSecrets(String(msg.response.error || "Claude Code could not answer the side question."))))
        } else {
          const answer = msg.response.response?.response
          side.resolve(typeof answer === "string" && answer.trim() ? answer : "Claude Code had no answer to that.")
        }
        if (this.parkedFlag && !this.ctrl) this.watchParked()
        if (this.pendingResult && !this.inputClosed) this.settleAfterResult()
        return
      }
      const note = this.controlNotes.get(msg.response?.request_id)
      if (note) {
        this.controlNotes.delete(msg.response.request_id)
        if (msg.response.subtype === "error") {
          note.undo()
          this.translator.closeOpenBlocks()
          const id = `text-control-${++this.blockCounter}`
          const notice = `Claude Code refused to switch the ${note.what}: ${String(msg.response.error ?? "no reason given")}`
          this.safeEnqueue({ type: "text-start", id, providerMetadata: localStatusMeta })
          this.safeEnqueue({ type: "text-delta", id, delta: notice, providerMetadata: localStatusMeta })
          this.safeEnqueue({ type: "text-end", id, providerMetadata: localStatusMeta })
        }
      }
      return
    }

    if (msg?.type === "rate_limit_event") {
      this.turnRateLimit = parseRateLimitInfo(msg.rate_limit_info) ?? this.turnRateLimit
      bridge.recordRateLimit(activeProfile.id, msg.rate_limit_info)
      return
    }

    const mainOutput = (msg?.type === "assistant" || msg?.type === "stream_event") && !msg?.parent_tool_use_id
    if (msg?.type === "result") this.runActive = false
    else if (mainOutput || (msg?.type === "system" && msg.subtype === "init")) this.runActive = true
    if (this.awaitingCompactResult && !this.sawCompactBoundary) {
      if (msg?.type === "system" && msg.subtype === "status" && msg.status === "compacting") {
        // /compact is running now: the next result is its own.
        this.runBeforeCompact = false
        if (!this.promptSent) this.armCompactTimer()
      } else if (msg?.type === "assistant" && mainOutput && msg.message?.model !== "<synthetic>") {
        // A run that got in just ahead of it: /compact itself has no answer from the model.
        this.runBeforeCompact = true
        clearTimeout(this.compactTimer)
      }
    }
    if (this.summaryDue && msg?.type === "user" && msg.isSynthetic && !msg.parent_tool_use_id) {
      this.summaryDue = false
      if (!this.ctx.ephemeral) this.ctx.bridge.keepClaudeSummary(this.ctx.activeProfile, this.ctx.sessionID, this.ctx.session, msg.message?.content)
    }
    if (msg?.type === "system" && msg.subtype === "compact_boundary" && !msg.parent_tool_use_id) {
      if (msg.compact_metadata?.trigger === "manual") this.sawCompactBoundary = true
      // OpenCode compacted first when the size is capped, or `/compact` was asked for its checkpoint.
      const follows = this.awaitingCompactResult || this.sizeCap !== undefined
      this.sizeCap = undefined
      this.compactedSinceReport = true
      this.summaryDue = true
      if (!this.ctx.ephemeral && !follows) this.ctx.bridge.followCompaction(this.ctx.activeProfile, this.ctx.sessionID, this.ctx.session)
      // For the checkpoint the chat is at now, too: the next turn needn't ask for it.
      if (!this.ctx.ephemeral) this.ctx.bridge.noteCompacted(this.ctx.activeProfile, this.ctx.sessionID, this.ctx.session, this.latestOptions.prompt)
    }
    if (this.awaitingCompactResult && msg?.type === "result" && this.runBeforeCompact && !this.sawCompactBoundary) {
      // That run's own result (perhaps one the user stopped): /compact comes next.
      this.runBeforeCompact = false
      this.interruptPending = false
      if (!this.promptSent) this.armCompactTimer()
      this.armSilence()
      return
    }
    if (this.awaitingCompactResult && msg?.type === "result") {
      // Even after the timeout queued the user input, this is the slash command's
      // result, not the user turn's result. Claude serializes the two inputs.
      clearTimeout(this.compactTimer)
      this.awaitingCompactResult = false
      this.sendAfterCompaction(msg.is_error || !this.sawCompactBoundary ? COMPACTION_FAILED_NOTICE : undefined)
      // Delivered while it compacted.
      this.sendQueued()
      return
    }

    if (msg?.type !== "result") {
      // What an interrupted run still sends before its result is of no interest.
      // Background subagents' lines are not part of that run: they still count.
      if (this.interruptPending && !msg?.parent_tool_use_id && (msg?.type === "assistant" || msg?.type === "stream_event" || msg?.type === "user")) return
      // Only main-session model output (or a new init) is a re-run; subagent
      // frames, replayed user messages and telemetry are not.
      const rerun =
        ((msg?.type === "assistant" || msg?.type === "stream_event") && !msg?.parent_tool_use_id) ||
        (msg?.type === "system" && msg?.subtype === "init")
      // Claude Code reacts on its own (background work finished) while the chat
      // is idle: the chat runs a turn to show it.
      if (this.parkedFlag && !this.ctrl && rerun) {
        this.runSinceParked = true
        this.requestWake(this.translator.lastNoticeWaiting ? WAITING_WAKE_TEXT : BACKGROUND_WAKE_TEXT)
      }
      // The main agent runs again: the turn ends with its result, as usual.
      if (rerun) this.relayWake = false
      if (this.pendingResult && rerun) {
        // More output after a result (e.g. the main agent re-running after a
        // background subagent finished): keep streaming until the process exits.
        // That earlier result no longer describes how the turn ends; only a later
        // result (or a clean exit) does.
        if (this.resultGraceTimer) clearTimeout(this.resultGraceTimer)
        this.resultGraceTimer = undefined
        if (this.closeTimer) clearTimeout(this.closeTimer)
        this.closeTimer = undefined
        this.pendingResult = null
      }
      if (approvalsNeeded && !ephemeral) bridge.noteToolUses(relayKey(activeProfile.id, sessionID), msg)
      this.translator.handle(msg)
      this.armSilence()
      if (this.parkedFlag && !this.ctrl) {
        this.armParkedTimer()
        this.watchParked()
      }
      // Waiting on background work after a result: a task list update may settle it.
      if (this.pendingResult && !this.inputClosed) this.settleAfterResult()
      // A relayed call may have been waiting for Claude's own tools to finish.
      if (this.relayPending.size > 0 && !this.flushTimer) this.scheduleFlush()
      this.handOver()
      return
    }

    if (this.interruptPending) {
      // The interrupted run's own result: the request it belonged to is over.
      this.interruptPending = false
      clearTimeout(this.interruptTimer)
      if (this.parkedFlag && !this.ctrl) this.watchParked()
      return
    }

    if (this.parkedFlag && !this.ctrl && msg.is_error) {
      // A run failed while the chat was idle. The process and its background work
      // stay; the woken turn shows the error and ends. A late result of an interrupted
      // run (after the wait for it ran out) ends this way too, with nothing to show.
      const ownRun = msg.subtype !== "error_during_execution"
      if (ownRun || this.wakeRequested) {
        if (ownRun) {
          const text = bridge.rateLimitMessage(activeProfile, this.turnRateLimit, msg.result) ??
            redactSecrets(String(msg.result || `${activeProfile.name} run failed`))
          if (!ephemeral) session.lastError = text
          this.translator.closeOpenBlocks()
          const id = `text-error-${++this.blockCounter}`
          this.safeEnqueue({ type: "text-start", id, providerMetadata: localStatusMeta })
          this.safeEnqueue({ type: "text-delta", id, delta: text, providerMetadata: localStatusMeta })
          this.safeEnqueue({ type: "text-end", id, providerMetadata: localStatusMeta })
        }
        this.pendingResult = { subtype: msg.subtype, usage: msg.usage }
        this.requestWake()
      }
      this.watchParked()
      return
    }

    if (msg.is_error) {
      this.finished = true
      this.translator.finalize("failed")
      const limitText = bridge.rateLimitMessage(activeProfile, this.turnRateLimit, msg.result || this.stderrBuf)
      if (limitText) {
        // A usage limit, not a failure: say which limit and when it resets.
        if (!ephemeral) session.lastError = limitText
        const noticeId = `text-limit-${++this.blockCounter}`
        this.safeEnqueue({ type: "text-start", id: noticeId, providerMetadata: localStatusMeta })
        this.safeEnqueue({ type: "text-delta", id: noticeId, delta: limitText, providerMetadata: localStatusMeta })
        this.safeEnqueue({ type: "text-end", id: noticeId, providerMetadata: localStatusMeta })
        this.safeEnqueue({
          type: "finish",
          finishReason: { unified: this.ctx.subagent ? "error" : "stop", raw: "rate_limited" },
          usage: emptyUsage(),
          providerMetadata: this.translator.emittedAnyText ? profileMeta : localStatusMeta,
        })
        this.safeClose()
        bridge.killProc(this.child)
        return
      }
      const errText = redactSecrets(String(msg.result || this.stderrBuf || `${activeProfile.name} session failed`))
      if (!ephemeral) session.lastError = errText
      this.safeEnqueue({ type: "error", error: new Error(errText) })
      this.safeClose()
      bridge.killProc(this.child)
      return
    }

    // Don't end the turn at the first result: Claude Code can emit another run
    // afterwards. Finish when the process exits, or after a grace period if it
    // stays alive with nothing more to say.
    this.pendingResult = msg
    this.armSilence()
    this.settleAfterResult()
  }

  onChildError(err: Error) {
    const { session, ephemeral } = this.ctx
    if (this.closed || this.terminatedExternally) {
      this.cleanupProc()
      return
    }
    if (!ephemeral) session.lastError = err instanceof Error ? err.message : String(err)
    this.translator.finalize("failed")
    this.safeEnqueue({ type: "error", error: err })
    this.safeClose()
  }

  onChildClose(code: number | null) {
    const { profileMeta, activeProfile, session, ephemeral, debugLog } = this.ctx
    debugLog?.exit(code)
    if (this.finished || this.closed || this.terminatedExternally) {
      this.cleanupProc()
      return
    }
    if (this.parkedFlag && !this.ctrl) {
      // It ended by itself while the chat was idle: the chat's next request starts a new one.
      this.closed = true
      this.translator.finalize("completed")
      this.buffered.length = 0
      this.bufferSize = 0
      this.cleanupProc()
      return
    }
    if (this.awaitingCompactResult) {
      this.failCompaction(this.promptSent
        ? "Claude Code exited during compaction before answering your message."
        : "Claude Code exited during compaction. Your message has not been sent.")
      return
    }
    if (this.pendingResult) {
      // No follow-up after a process killed by a signal (code null).
      this.finishFromResult("success", code === 0)
      return
    }
    this.translator.finalize(code && code !== 0 ? "failed" : "completed")
    // Only after a clean exit (a signal-killed process reports code null).
    if (code === 0) this.cleanEnd = true
    if (code === 0 && this.chainFollowUp()) return
    if (code && code !== 0) {
      const errMsg = `${activeProfile.id} exited with code ${code}: ${redactSecrets(this.stderrBuf.trim())}`
      if (!ephemeral) session.lastError = errMsg
      this.safeEnqueue({ type: "error", error: new Error(errMsg) })
    } else {
      this.endStep(this.stepShown, "eof")
    }
    this.safeClose()
  }

  cancelFirst(): void {
    this.cancelStep?.(this.firstStep)
  }
}
