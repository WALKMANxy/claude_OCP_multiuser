import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { EventEmitter } from "node:events"
import { mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { PassThrough } from "node:stream"
import { QUIET_TEXT } from "../src/bridge-shared.js"
import { BACKGROUND_WAKE_TEXT, CLAUDE_COMPACTION_METADATA_KEY, ClaudeBridgeManager, RELAY_WAKE_TEXT, WAITING_WAKE_TEXT, parseSideQuestion } from "../src/claude-bridge.js"

function makeProc() {
  const proc = new EventEmitter() as any
  proc.pid = 4242
  proc.exitCode = null
  proc.signalCode = null
  proc.stdout = new PassThrough()
  proc.stderr = new PassThrough()
  proc.stdin = new PassThrough()
  proc.written = [] as string[]
  proc.stdinEnded = false
  proc.stdin.on("data", (c: Buffer) => proc.written.push(c.toString("utf8")))
  const end = proc.stdin.end.bind(proc.stdin)
  proc.stdin.end = (...args: any[]) => {
    proc.stdinEnded = true
    return end(...args)
  }
  proc.kill = () => {
    proc.signalCode = "SIGTERM"
    return true
  }
  return proc
}

const line = (proc: any, obj: unknown) => proc.stdout.write(`${JSON.stringify(obj)}\n`)
const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms))
const userPrompt = (text: string) => [{ role: "user", content: [{ type: "text", text }] }]
const server = { type: "system", subtype: "background_tasks_changed", tasks: [{ task_id: "B", task_type: "local_bash" }] }
const text = (value: string) => [
  { type: "stream_event", parent_tool_use_id: null, event: { type: "content_block_start", index: 0, content_block: { type: "text" } } },
  { type: "stream_event", parent_tool_use_id: null, event: { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: value } } },
  { type: "stream_event", parent_tool_use_id: null, event: { type: "content_block_stop", index: 0 } },
]
const result = (value: string) => ({ type: "result", subtype: "success", is_error: false, result: value })

async function drain(stream: ReadableStream<any>) {
  const reader = stream.getReader()
  const parts: any[] = []
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    parts.push(value)
  }
  return parts
}
const textOf = (parts: any[]) => parts.filter((p) => p.type === "text-delta").map((p) => p.delta).join("")

let root: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "claude-park-"))
  mkdirSync(join(root, ".claude1"))
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

function setup(extra: Record<string, unknown> = {}) {
  const procs: any[] = []
  const killed: any[] = []
  const wakes: Array<[string, string]> = []
  const bridge = new ClaudeBridgeManager({
    homeDir: root,
    cwd: root,
    resultGraceMs: 50,
    idleCloseMs: 30,
    wakeSession: async (sessionID: string, text: string) => {
      wakes.push([sessionID, text])
    },
    execFileFn: ((_cmd: string, args: string[]) => {
      killed.push(args)
    }) as any,
    spawnFn: ((_cmd: string, args: string[]) => {
      const proc = makeProc()
      proc.args = args
      procs.push(proc)
      return proc
    }) as any,
    ...extra,
  })
  const model = (id = "claude-opus-5-5") => bridge.createLanguageModel("claude1", id)
  const request = (prompt: string, variant = "medium") => ({
    headers: { "x-opencode-session-id": "s-park", "x-opencode-variant": variant },
    prompt: userPrompt(prompt),
  }) as any
  return { bridge, procs, killed, wakes, model, request }
}

describe("a Claude Code left running for a background command", () => {
  test("the request ends when the reply is done, and the next request talks to the same process", async () => {
    const { bridge, procs, killed, model, request } = setup()
    const first = drain((await model().doStream(request("start the dev server"))).stream)
    await tick()
    for (const part of text("Server is up.")) line(procs[0], part)
    line(procs[0], server)
    line(procs[0], result("Server is up."))
    const parts = await first
    expect(textOf(parts)).toBe("Server is up.")
    expect(parts.at(-1).type).toBe("finish")
    expect(procs[0].stdinEnded).toBe(false)
    expect(killed).toHaveLength(0)
    expect(bridge.getState("s-park", "claude1").busy).toBe(false)

    const second = drain((await model().doStream(request("what port is it on?"))).stream)
    await tick()
    expect(procs).toHaveLength(1)
    expect(procs[0].written.join("")).toContain("what port is it on?")
    for (const part of text("Port 8765.")) line(procs[0], part)
    line(procs[0], result("Port 8765."))
    expect(textOf(await second)).toBe("Port 8765.")
    bridge.disposeAll()
  })

  test("a message with an attachment, and the next one without, go to the same process", async () => {
    const { bridge, procs, killed, model, request } = setup()
    const first = drain((await model().doStream(request("start the dev server"))).stream)
    await tick()
    line(procs[0], server)
    line(procs[0], result("Server is up."))
    await first
    expect(procs[0].args).toContain("--add-dir")

    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])
    const withImage = drain((await model().doStream({
      headers: { "x-opencode-session-id": "s-park", "x-opencode-variant": "medium" },
      prompt: [{ role: "user", content: [{ type: "text", text: "what's on this screen?" }, { type: "file", data: png, mediaType: "image/png", filename: "shot.png" }] }],
    } as any)).stream)
    await tick()
    expect(procs).toHaveLength(1)
    expect(procs[0].written.join("")).toContain("shot.png")
    for (const part of text("A login form.")) line(procs[0], part)
    line(procs[0], result("A login form."))
    expect(textOf(await withImage)).toBe("A login form.")

    const plain = drain((await model().doStream(request("make the column wider"))).stream)
    await tick()
    expect(procs).toHaveLength(1)
    expect(procs[0].written.join("")).toContain("make the column wider")
    line(procs[0], result("Done."))
    await plain
    expect(killed).toHaveLength(0)
    bridge.disposeAll()
  })

  test("a background subagent still working doesn't hold the request: the chat is free to talk to", async () => {
    const { bridge, procs, killed, wakes, model, request } = setup()
    const first = drain((await model().doStream(request("go"))).stream)
    await tick()
    line(procs[0], { type: "system", subtype: "background_tasks_changed", tasks: [{ task_id: "A", task_type: "local_agent" }, { task_id: "B", task_type: "local_bash" }] })
    for (const part of text("Launched.")) line(procs[0], part)
    line(procs[0], result("Launched."))
    const parts = await first
    expect(parts.at(-1).type).toBe("finish")
    expect(procs[0].stdinEnded).toBe(false)
    expect(bridge.getState("s-park", "claude1").busy).toBe(false)

    // "Is everything okay?" reaches the same process while the subagent works.
    const check = drain((await model().doStream(request("is everything okay?"))).stream)
    await tick()
    expect(procs).toHaveLength(1)
    expect(procs[0].written.join("")).toContain("is everything okay?")
    line(procs[0], { type: "system", subtype: "init" })
    for (const part of text("Yes, the subagent is still working.")) line(procs[0], part)
    line(procs[0], result("Yes, the subagent is still working."))
    expect(textOf(await check)).toBe("Yes, the subagent is still working.")

    // The subagent finishes: Claude Code reports it in a run of its own, which wakes the chat.
    line(procs[0], { type: "system", subtype: "background_tasks_changed", tasks: [] })
    line(procs[0], { type: "system", subtype: "init" })
    for (const part of text("The subagent is done.")) line(procs[0], part)
    line(procs[0], result("The subagent is done."))
    await tick()
    expect(wakes).toEqual([["s-park", BACKGROUND_WAKE_TEXT]])
    expect(killed).toHaveLength(0)
    bridge.disposeAll()
  })

  test("a command a subagent owns also leaves the chat free", async () => {
    const { bridge, procs, model, request } = setup()
    const first = drain((await model().doStream(request("go"))).stream)
    await tick()
    line(procs[0], { type: "system", subtype: "background_tasks_changed", tasks: [{ task_id: "S", task_type: "local_bash", parent_task_id: "A" }] })
    line(procs[0], result("waiting"))
    const parts = await first
    expect(parts.at(-1).type).toBe("finish")
    expect(procs[0].stdinEnded).toBe(false)
    bridge.disposeAll()
  })

  test("a subagent at work keeps a parked process past the quiet limit; quiet work doesn't", async () => {
    const { bridge, procs, killed, model, request } = setup({ parkedIdleMs: 80 })
    const first = drain((await model().doStream(request("go"))).stream)
    await tick()
    line(procs[0], { type: "system", subtype: "background_tasks_changed", tasks: [{ task_id: "A", task_type: "local_agent" }] })
    line(procs[0], result("Launched."))
    await first
    for (let i = 0; i < 4; i++) {
      await tick(40)
      line(procs[0], { type: "system", subtype: "task_progress", task_id: "A", tool_use_id: "tu-a", description: `step ${i}` })
    }
    await tick(20)
    expect(killed).toHaveLength(0)
    await tick(150)
    expect(killed.length).toBeGreaterThan(0)
    bridge.disposeAll()
  })

  test("Claude Code reacting on its own wakes the chat once, and the woken request shows that output", async () => {
    const { bridge, procs, wakes, model, request } = setup()
    const first = drain((await model().doStream(request("run the tests in the background"))).stream)
    await tick()
    line(procs[0], server)
    line(procs[0], result("Started."))
    await first

    // The command finishes; Claude Code starts a run on its own.
    line(procs[0], { type: "system", subtype: "background_tasks_changed", tasks: [] })
    line(procs[0], { type: "system", subtype: "init" })
    for (const part of text("Tests passed.")) line(procs[0], part)
    line(procs[0], result("Tests passed."))
    await tick()
    expect(wakes).toEqual([["s-park", BACKGROUND_WAKE_TEXT]])

    const woken = drain((await model().doStream({
      headers: { "x-opencode-session-id": "s-park", "x-opencode-variant": "medium" },
      prompt: userPrompt(BACKGROUND_WAKE_TEXT),
    } as any)).stream)
    const parts = await woken
    expect(textOf(parts)).toBe("Tests passed.")
    expect(procs).toHaveLength(1)
    // The wake-up itself isn't sent to Claude Code as a message.
    expect(procs[0].written.join("")).not.toContain(BACKGROUND_WAKE_TEXT)
    bridge.disposeAll()
  })

  test("Claude Code reacting to a subagent that waits on its own command wakes the chat as waiting, not finished", async () => {
    const { bridge, procs, wakes, model, request } = setup()
    const first = drain((await model().doStream(request("fix it in the background"))).stream)
    await tick()
    line(procs[0], { type: "system", subtype: "task_started", task_id: "A", run_id: "r1", tool_use_id: "ag", task_type: "local_agent", subagent_type: "general-purpose", is_backgrounded: true })
    line(procs[0], { type: "system", subtype: "background_tasks_changed", tasks: [{ task_id: "A", run_id: "r1", task_type: "local_agent" }, { task_id: "S", task_type: "local_bash", parent_task_id: "A" }] })
    line(procs[0], result("Launched."))
    await first

    // The agent ends its turn to wait for its test run; Claude Code's model answers the notice.
    line(procs[0], { type: "system", subtype: "task_notification", task_id: "A", run_id: "r1", tool_use_id: "ag", status: "completed", summary: "WAITING" })
    line(procs[0], { type: "system", subtype: "background_tasks_changed", tasks: [{ task_id: "S", task_type: "local_bash", parent_task_id: "A" }] })
    line(procs[0], { type: "system", subtype: "init" })
    for (const part of text("Only an interim status.")) line(procs[0], part)
    line(procs[0], result("Only an interim status."))
    await tick()
    expect(wakes).toEqual([["s-park", WAITING_WAKE_TEXT]])

    const woken = drain((await model().doStream({
      headers: { "x-opencode-session-id": "s-park", "x-opencode-variant": "medium" },
      prompt: userPrompt(WAITING_WAKE_TEXT),
    } as any)).stream)
    expect(textOf(await woken)).toBe("Only an interim status.")
    expect(procs).toHaveLength(1)
    expect(procs[0].written.join("")).not.toContain(WAITING_WAKE_TEXT)
    bridge.disposeAll()
  })

  test("a request with other settings starts a new process and stops the parked one", async () => {
    const { bridge, procs, killed, model, request } = setup()
    const first = drain((await model().doStream(request("go"))).stream)
    await tick()
    line(procs[0], server)
    line(procs[0], result("up"))
    await first
    const second = await model().doStream(request("again", "high"))
    expect(procs).toHaveLength(2)
    expect(killed.length).toBeGreaterThan(0)
    bridge.disposeAll()
    void second
  })

  test("a parked process nobody comes back to is stopped after the idle limit", async () => {
    const { bridge, procs, killed, model, request } = setup({ parkedIdleMs: 60 })
    const first = drain((await model().doStream(request("go"))).stream)
    await tick()
    line(procs[0], server)
    line(procs[0], result("up"))
    await first
    expect(killed).toHaveLength(0)
    await tick(150)
    expect(killed.length).toBeGreaterThan(0)
    bridge.disposeAll()
  })

  test("a process that exits while parked leaves the next request to start a new one", async () => {
    const { bridge, procs, model, request } = setup()
    const first = drain((await model().doStream(request("go"))).stream)
    await tick()
    line(procs[0], server)
    line(procs[0], result("up"))
    await first
    procs[0].stdout.end()
    procs[0].exitCode = 0
    procs[0].emit("close", 0)
    await tick()
    const second = drain((await model().doStream(request("next"))).stream)
    await tick()
    expect(procs).toHaveLength(2)
    line(procs[1], result("ok"))
    procs[1].stdout.end()
    procs[1].emit("close", 0)
    await second
    bridge.disposeAll()
  })

  test("a wake that arrives after the user's own message already took over never touches the process", async () => {
    const { bridge, procs, killed, wakes, model, request } = setup()
    const first = drain((await model().doStream(request("go"))).stream)
    await tick()
    line(procs[0], server)
    line(procs[0], result("up"))
    await first
    line(procs[0], { type: "system", subtype: "init" })
    await tick()
    expect(wakes).toHaveLength(1)
    // The user's message reaches the process first and is answered.
    const second = drain((await model().doStream(request("and now?"))).stream)
    await tick()
    for (const part of text("Both done.")) line(procs[0], part)
    line(procs[0], result("Both done."))
    expect(textOf(await second)).toBe("Both done.")
    // The stale wake: an empty reply, no kill, no new process, nothing written.
    const stale = await drain((await model().doStream({
      headers: { "x-opencode-session-id": "s-park", "x-opencode-variant": "medium" },
      prompt: userPrompt(BACKGROUND_WAKE_TEXT),
    } as any)).stream)
    expect(textOf(stale)).toBe(QUIET_TEXT)
    expect(killed).toHaveLength(0)
    expect(procs).toHaveLength(1)
    expect(procs[0].written.join("")).not.toContain(BACKGROUND_WAKE_TEXT)
    bridge.disposeAll()
  })

  test("a wake delivered together with the user's message sends only the user's message", async () => {
    const { bridge, procs, model } = setup()
    const first = drain((await model().doStream(({ headers: { "x-opencode-session-id": "s-park", "x-opencode-variant": "medium" }, prompt: userPrompt("go") } as any))).stream)
    await tick()
    line(procs[0], server)
    line(procs[0], result("up"))
    await first
    const merged = drain((await model().doStream({
      headers: { "x-opencode-session-id": "s-park", "x-opencode-variant": "medium" },
      prompt: [
        { role: "user", content: [{ type: "text", text: "what is the port?" }] },
        { role: "user", content: [{ type: "text", text: BACKGROUND_WAKE_TEXT }] },
      ],
    } as any)).stream)
    await tick()
    const written = procs[0].written.join("")
    expect(written).toContain("what is the port?")
    expect(written).not.toContain(BACKGROUND_WAKE_TEXT)
    line(procs[0], result("ok"))
    await merged
    bridge.disposeAll()
  })

  test("a wake with no process left ends empty and starts nothing", async () => {
    const { bridge, procs, model } = setup()
    const parts = await drain((await model().doStream({
      headers: { "x-opencode-session-id": "s-gone", "x-opencode-variant": "medium" },
      prompt: userPrompt(BACKGROUND_WAKE_TEXT),
    } as any)).stream)
    expect(textOf(parts)).toBe(QUIET_TEXT)
    expect(procs).toHaveLength(0)
    bridge.disposeAll()
  })

  test("changing settings says that the background work was stopped", async () => {
    const { bridge, procs, model, request } = setup()
    const first = drain((await model().doStream(request("go"))).stream)
    await tick()
    line(procs[0], server)
    line(procs[0], result("up"))
    await first
    const second = drain((await model().doStream(request("again", "high"))).stream)
    await tick()
    line(procs[1], result("ok"))
    procs[1].stdout.end()
    procs[1].emit("close", 0)
    expect(textOf(await second)).toContain("background work was stopped")
    bridge.disposeAll()
  })

  test("a settings change asks before stopping background work; declined, the running process answers", async () => {
    const asked: any[] = []
    const { bridge, procs, killed, model, request } = setup({
      assertPermission: async (input: any) => {
        asked.push(input)
        throw new Error("rejected")
      },
    })
    const first = drain((await model().doStream(request("go"))).stream)
    await tick()
    line(procs[0], { type: "system", subtype: "task_started", task_id: "B", tool_use_id: "tu-srv", task_type: "local_bash", is_backgrounded: true, description: "npm run dev" })
    line(procs[0], server)
    line(procs[0], result("up"))
    await first
    const second = drain((await model().doStream(request("again", "high"))).stream)
    await tick()
    expect(asked).toHaveLength(1)
    expect(asked[0].action).toBe("claude.restart")
    expect(asked[0].resources.join(" ")).toContain("npm run dev")
    // No new process, nothing killed: the message went to the running one.
    expect(procs).toHaveLength(1)
    expect(killed).toHaveLength(0)
    expect(procs[0].written.join("")).toContain("again")
    line(procs[0], result("ok"))
    const parts = await second
    expect(textOf(parts)).toContain("Answered by the Claude Code that is running your background work")
    expect(textOf(parts)).not.toContain("background work was stopped")
    // Asked once per process: the next message with the same change goes there too.
    const third = drain((await model().doStream(request("and again", "high"))).stream)
    await tick()
    expect(asked).toHaveLength(1)
    expect(procs).toHaveLength(1)
    line(procs[0], result("ok2"))
    await third
    bridge.disposeAll()
  })

  test("a settings change the user allows restarts Claude Code and says what was stopped", async () => {
    const asked: any[] = []
    const { bridge, procs, killed, model, request } = setup({
      assertPermission: async (input: any) => {
        asked.push(input)
      },
    })
    const first = drain((await model().doStream(request("go"))).stream)
    await tick()
    line(procs[0], server)
    line(procs[0], result("up"))
    await first
    const second = drain((await model().doStream(request("again", "high"))).stream)
    await tick()
    expect(asked).toHaveLength(1)
    expect(procs).toHaveLength(2)
    expect(killed.length).toBeGreaterThan(0)
    line(procs[1], result("ok"))
    procs[1].stdout.end()
    procs[1].emit("close", 0)
    expect(textOf(await second)).toContain("background work was stopped")
    bridge.disposeAll()
  })

  test("the first request's abort signal firing after the park doesn't stop the process", async () => {
    const { bridge, procs, killed, model } = setup()
    const abort = new AbortController()
    const first = drain((await model().doStream({
      headers: { "x-opencode-session-id": "s-park", "x-opencode-variant": "medium" },
      prompt: userPrompt("go"),
      abortSignal: abort.signal,
    } as any)).stream)
    await tick()
    line(procs[0], server)
    line(procs[0], result("up"))
    await first
    abort.abort()
    await tick()
    expect(killed).toHaveLength(0)
    expect(procs[0].signalCode).toBeNull()
    bridge.disposeAll()
  })

  test("Reset stops a parked process", async () => {
    const { bridge, procs, killed, model, request } = setup()
    const first = drain((await model().doStream(request("go"))).stream)
    await tick()
    line(procs[0], server)
    line(procs[0], result("up"))
    await first
    bridge.resetSession("s-park", "claude1")
    expect(killed.length).toBeGreaterThan(0)
    bridge.disposeAll()
  })
  test("Stop while only a background command is left interrupts the run and keeps the process", async () => {
    const { bridge, procs, killed, model, request } = setup()
    const abort = new AbortController()
    const first = drain((await model().doStream({ ...request("go"), abortSignal: abort.signal })).stream)
    await tick()
    line(procs[0], server)
    for (const part of text("Working")) line(procs[0], part)
    await tick()
    abort.abort()
    const parts = await first
    expect(parts.at(-1)).toMatchObject({ type: "finish", finishReason: { raw: "interrupted" } })
    expect(procs[0].written.join("")).toContain('"subtype":"interrupt","spare_background_tasks":true')
    expect(killed).toHaveLength(0)
    // Claude Code's own interrupted run ends with an error result: nobody is waiting for it.
    line(procs[0], { type: "result", subtype: "error_during_execution", is_error: true, result: "" })
    await tick()
    expect(killed).toHaveLength(0)
    const next = drain((await model().doStream(request("still there?"))).stream)
    await tick()
    expect(procs).toHaveLength(1)
    expect(procs[0].written.join("")).toContain("still there?")
    line(procs[0], result("yes"))
    await next
    bridge.disposeAll()
  })

  test("Stop while a background subagent works ends only the run: the subagent is spared", async () => {
    const { bridge, procs, killed, model, request } = setup()
    const first = drain((await model().doStream(request("go"))).stream)
    await tick()
    line(procs[0], { type: "system", subtype: "background_tasks_changed", tasks: [{ task_id: "A", task_type: "local_agent" }] })
    line(procs[0], result("Launched."))
    await first
    const abort = new AbortController()
    const second = drain((await model().doStream({ ...request("run the slow tests"), abortSignal: abort.signal })).stream)
    await tick()
    for (const part of text("Running")) line(procs[0], part)
    await tick()
    abort.abort()
    const parts = await second
    expect(parts.at(-1)).toMatchObject({ type: "finish", finishReason: { raw: "interrupted" } })
    const interrupts = procs[0].written.join("").split("\n").filter((l: string) => l.includes('"subtype":"interrupt"'))
    // A plain interrupt would also kill the subagent.
    expect(interrupts).toHaveLength(1)
    expect(JSON.parse(interrupts[0]).request).toEqual({ subtype: "interrupt", spare_background_tasks: true })
    line(procs[0], { type: "result", subtype: "error_during_execution", is_error: true, result: "" })
    await tick()
    expect(killed).toHaveLength(0)
    expect(procs[0].stdinEnded).toBe(false)
    bridge.disposeAll()
  })

  test("Stop with no background command still stops the process", async () => {
    const { bridge, procs, killed, model, request } = setup()
    const abort = new AbortController()
    void drain((await model().doStream({ ...request("go"), abortSignal: abort.signal })).stream)
    await tick()
    abort.abort()
    await tick()
    expect(killed.length).toBeGreaterThan(0)
    bridge.disposeAll()
    void procs
  })

  test("a parked process whose commands all ended, with no reaction, exits by itself", async () => {
    const { bridge, procs, model, request } = setup({ parkedSettleMs: 40 })
    const first = drain((await model().doStream(request("go"))).stream)
    await tick()
    line(procs[0], server)
    line(procs[0], result("up"))
    await first
    expect(procs[0].stdinEnded).toBe(false)
    line(procs[0], { type: "system", subtype: "background_tasks_changed", tasks: [] })
    await tick(120)
    expect(procs[0].stdinEnded).toBe(true)
    bridge.disposeAll()
  })
  test("a different model or plain permission mode is switched on the running process", async () => {
    const { bridge, procs, killed, model } = setup()
    const req = (prompt: string, extra: Record<string, unknown> = {}) => ({
      headers: { "x-opencode-session-id": "s-park", "x-opencode-variant": "medium" },
      prompt: userPrompt(prompt),
      ...extra,
    }) as any
    const first = drain((await model("claude-opus-5-5").doStream(req("go"))).stream)
    await tick()
    line(procs[0], server)
    line(procs[0], result("up"))
    await first
    const second = drain((await model("claude-sonnet-5-5").doStream(req("switch"))).stream)
    await tick()
    expect(procs).toHaveLength(1)
    expect(killed).toHaveLength(0)
    const written = procs[0].written.join("")
    expect(written).toContain('"subtype":"set_model","model":"claude-sonnet-5-5"')
    expect(written.indexOf("set_model")).toBeLessThan(written.indexOf("switch"))
    line(procs[0], result("ok"))
    await second
    bridge.disposeAll()
  })
  test("a background command can be stopped by itself, from Running now", async () => {
    const { bridge, procs, killed, model, request } = setup()
    const first = drain((await model().doStream(request("go"))).stream)
    await tick()
    line(procs[0], { type: "system", subtype: "task_started", task_id: "B", tool_use_id: "tu1", task_type: "local_bash", description: "dev server", is_backgrounded: true })
    line(procs[0], server)
    line(procs[0], result("up"))
    await first
    expect(bridge.getActivity("s-park", "claude1").map((a) => a.id)).toEqual(["tu1"])
    expect(bridge.stopBackgroundTask("s-park", "claude1", "tu1")).toBe(true)
    expect(procs[0].written.join("")).toContain('"subtype":"stop_task","task_id":"B"')
    expect(bridge.stopBackgroundTask("s-park", "claude1", "unknown")).toBe(false)
    expect(killed).toHaveLength(0)
    bridge.disposeAll()
  })
  test("OpenCode's own stop event interrupts instead of killing, and leaves a parked process alone", async () => {
    const { bridge, procs, killed, model, request } = setup()
    const first = drain((await model().doStream(request("go"))).stream)
    await tick()
    line(procs[0], server)
    for (const part of text("Working")) line(procs[0], part)
    await tick()
    bridge.stopSession("s-park")
    expect((await first).at(-1)).toMatchObject({ type: "finish", finishReason: { raw: "interrupted" } })
    expect(procs[0].written.join("")).toContain('"subtype":"interrupt"')
    // The stop event can arrive again once parked: nothing more to stop.
    bridge.stopSession("s-park")
    expect(killed).toHaveLength(0)
    bridge.disposeAll()
  })

  test("OpenCode's stop event kills a Claude Code that has no background command", async () => {
    const { bridge, procs, killed, model, request } = setup()
    void drain((await model().doStream(request("go"))).stream)
    await tick()
    bridge.stopSession("s-park")
    expect(killed.length).toBeGreaterThan(0)
    bridge.disposeAll()
    void procs
  })
  test("a request that reaches the process after its input was closed starts a clean new one", async () => {
    const { bridge, procs, model, request } = setup({ parkedSettleMs: 30 })
    const first = drain((await model().doStream(request("go"))).stream)
    await tick()
    line(procs[0], server)
    line(procs[0], result("up"))
    await first
    line(procs[0], { type: "system", subtype: "background_tasks_changed", tasks: [] })
    await tick(100)
    expect(procs[0].stdinEnded).toBe(true)
    const second = drain((await model().doStream(request("next"))).stream)
    await tick()
    expect(procs).toHaveLength(2)
    line(procs[1], result("ok"))
    procs[1].stdout.end()
    procs[1].emit("close", 0)
    const parts = await second
    expect(parts.some((p) => p.type === "error")).toBe(false)
    bridge.disposeAll()
  })

  test("Plan to Auto restarts (Claude Code only switches to bypass when started in it), Auto to Plan switches live", async () => {
    const { bridge, procs, killed, model } = setup()
    const req = (agent: string, prompt: string) => ({
      headers: { "x-opencode-session-id": "s-park", "x-opencode-variant": "medium", "x-opencode-agent": agent },
      prompt: userPrompt(prompt),
    }) as any
    const first = drain((await model().doStream(req("plan", "plan it"))).stream)
    await tick()
    line(procs[0], server)
    line(procs[0], result("up"))
    await first
    const second = drain((await model().doStream(req("build", "now build"))).stream)
    await tick()
    expect(procs).toHaveLength(2)
    expect(killed.length).toBeGreaterThan(0)
    line(procs[1], server)
    line(procs[1], result("up2"))
    expect(textOf(await second)).toContain("background work was stopped")
    const third = drain((await model().doStream(req("plan", "plan again"))).stream)
    await tick()
    expect(procs).toHaveLength(2)
    expect(procs[1].written.join("")).toContain('"subtype":"set_permission_mode","mode":"plan"')
    line(procs[1], result("ok"))
    await third
    bridge.disposeAll()
  })

  test("a late error result of an interrupted run doesn't take the process down", async () => {
    const { bridge, procs, killed, model, request } = setup()
    const first = drain((await model().doStream(request("go"))).stream)
    await tick()
    line(procs[0], server)
    line(procs[0], result("up"))
    await first
    line(procs[0], { type: "result", subtype: "error_during_execution", is_error: true, result: "" })
    await tick()
    expect(killed).toHaveLength(0)
    const next = drain((await model().doStream(request("still there?"))).stream)
    await tick()
    expect(procs).toHaveLength(1)
    line(procs[0], result("yes"))
    await next
    bridge.disposeAll()
  })

  test("Claude Code refusing a switch is shown in the chat", async () => {
    const { bridge, procs, model } = setup()
    const req = (prompt: string) => ({ headers: { "x-opencode-session-id": "s-park", "x-opencode-variant": "medium" }, prompt: userPrompt(prompt) }) as any
    const first = drain((await model("claude-opus-5-5").doStream(req("go"))).stream)
    await tick()
    line(procs[0], server)
    line(procs[0], result("up"))
    await first
    const second = drain((await model("claude-sonnet-5-5").doStream(req("switch"))).stream)
    await tick()
    const id = JSON.parse(procs[0].written.join("").split("\n").find((l: string) => l.includes("set_model"))!).request_id
    line(procs[0], { type: "control_response", response: { subtype: "error", request_id: id, error: "model not available" } })
    line(procs[0], result("ok"))
    expect(textOf(await second)).toContain("Claude Code refused to switch the model: model not available")
    bridge.disposeAll()
  })

  test("a request already stopped before it reaches the parked process changes nothing", async () => {
    const { bridge, procs, killed, model, request } = setup()
    const first = drain((await model().doStream(request("go"))).stream)
    await tick()
    line(procs[0], server)
    line(procs[0], result("up"))
    await first
    const abort = new AbortController()
    abort.abort()
    await expect(model().doStream({ ...request("hello"), abortSignal: abort.signal })).rejects.toBeDefined()
    expect(procs[0].written.join("")).not.toContain("hello")
    expect(procs[0].written.join("")).not.toContain('"subtype":"interrupt"')
    expect(killed).toHaveLength(0)
    expect(bridge.getState("s-park", "claude1").busy).toBe(false)
    bridge.disposeAll()
  })
  test("a run that fails on its own while the chat is idle keeps the process and shows the error when woken", async () => {
    const { bridge, procs, killed, wakes, model, request } = setup()
    const first = drain((await model().doStream(request("go"))).stream)
    await tick()
    line(procs[0], server)
    line(procs[0], result("up"))
    await first
    line(procs[0], { type: "system", subtype: "init" })
    line(procs[0], { type: "result", subtype: "success", is_error: true, result: "API Error: overloaded" })
    await tick()
    expect(killed).toHaveLength(0)
    expect(wakes).toHaveLength(1)
    const woken = await drain((await model().doStream({
      headers: { "x-opencode-session-id": "s-park", "x-opencode-variant": "medium" },
      prompt: userPrompt(BACKGROUND_WAKE_TEXT),
    } as any)).stream)
    expect(textOf(woken)).toContain("API Error: overloaded")
    expect(woken.at(-1).type).toBe("finish")
    expect(killed).toHaveLength(0)
    bridge.disposeAll()
  })

  test("a woken run that ends interrupted doesn't leave the woken turn waiting", async () => {
    const { bridge, procs, killed, model, request } = setup()
    const first = drain((await model().doStream(request("go"))).stream)
    await tick()
    line(procs[0], server)
    line(procs[0], result("up"))
    await first
    line(procs[0], { type: "system", subtype: "init" })
    line(procs[0], { type: "result", subtype: "error_during_execution", is_error: true, result: "" })
    await tick()
    const started = Date.now()
    const woken = await drain((await model().doStream({
      headers: { "x-opencode-session-id": "s-park", "x-opencode-variant": "medium" },
      prompt: userPrompt(BACKGROUND_WAKE_TEXT),
    } as any)).stream)
    expect(woken.at(-1).type).toBe("finish")
    expect(Date.now() - started).toBeLessThan(2_000)
    expect(killed).toHaveLength(0)
    bridge.disposeAll()
  })

  test("a refused switch is asked for again with the next message", async () => {
    const { bridge, procs, model } = setup()
    const req = (prompt: string) => ({ headers: { "x-opencode-session-id": "s-park", "x-opencode-variant": "medium" }, prompt: userPrompt(prompt) }) as any
    const first = drain((await model("claude-opus-5-5").doStream(req("go"))).stream)
    await tick()
    line(procs[0], server)
    line(procs[0], result("up"))
    await first
    const second = drain((await model("claude-sonnet-5-5").doStream(req("switch"))).stream)
    await tick()
    const id = JSON.parse(procs[0].written.join("").split("\n").find((l: string) => l.includes("set_model"))!).request_id
    line(procs[0], { type: "control_response", response: { subtype: "error", request_id: id, error: "busy" } })
    line(procs[0], server)
    line(procs[0], result("ok"))
    await second
    const third = drain((await model("claude-sonnet-5-5").doStream(req("again"))).stream)
    await tick()
    expect(procs[0].written.join("").split("\n").filter((l: string) => l.includes("set_model"))).toHaveLength(2)
    line(procs[0], result("ok"))
    await third
    bridge.disposeAll()
  })
  test("a running subagent can be stopped from Running now, foreground ones too", async () => {
    const { bridge, procs, killed, model, request } = setup()
    const turn = drain((await model().doStream(request("go"))).stream)
    await tick()
    // A foreground subagent is never in Claude Code's background task list.
    line(procs[0], { type: "system", subtype: "task_started", task_id: "A1", tool_use_id: "tu-agent", task_type: "local_agent", subagent_type: "general-purpose", description: "research" })
    await tick()
    const [entry] = bridge.getActivity("s-park", "claude1")
    expect(entry).toMatchObject({ id: "tu-agent", kind: "subagent", stoppable: true })
    expect(bridge.stopBackgroundTask("s-park", "claude1", "tu-agent")).toBe(true)
    expect(procs[0].written.join("")).toContain('"subtype":"stop_task","task_id":"A1"')
    line(procs[0], { type: "system", subtype: "task_notification", task_id: "A1", tool_use_id: "tu-agent", status: "stopped" })
    await tick()
    // Ended: nothing to stop any more.
    expect(bridge.stopBackgroundTask("s-park", "claude1", "tu-agent")).toBe(false)
    expect(killed).toHaveLength(0)
    line(procs[0], result("done"))
    procs[0].stdout.end()
    procs[0].emit("close", 0)
    await turn
    bridge.disposeAll()
  })

  test("an OpenCode tool call from background work wakes the idle chat, runs there, and the chat goes idle again", async () => {
    const { bridge, procs, killed, wakes, model, request } = setup()
    bridge.updateToolSnapshot("claude1", "s-park", { subagent: { description: "Run an OpenCode subagent.", input: { type: "object", properties: { prompt: { type: "string" } } } } })
    const first = drain((await model().doStream(request("go"))).stream)
    await tick()
    line(procs[0], { type: "system", subtype: "background_tasks_changed", tasks: [{ task_id: "A", task_type: "local_agent" }] })
    line(procs[0], result("Launched."))
    await first
    let answered: any
    const pending = (bridge as any).handleRelayCall("claude1|s-park", "subagent", { prompt: "x" }, new AbortController().signal)
    pending.then((value: any) => (answered = value))
    await tick()
    expect(answered).toBeUndefined()
    expect(wakes).toEqual([["s-park", RELAY_WAKE_TEXT]])
    // The woken turn carries the call as a regular OpenCode tool call.
    const woken = await drain((await model().doStream(request(RELAY_WAKE_TEXT))).stream)
    const call = woken.find((p) => p.type === "tool-call")
    expect(call).toMatchObject({ toolName: "subagent" })
    expect(woken.at(-1)).toMatchObject({ type: "finish", finishReason: { unified: "tool-calls" } })
    expect(procs[0].written.join("")).not.toContain(RELAY_WAKE_TEXT)
    // OpenCode ran it: the result goes back to the background subagent, and the turn ends.
    const next = await drain((await model().doStream({
      headers: { "x-opencode-session-id": "s-park", "x-opencode-variant": "medium" },
      prompt: [
        ...userPrompt(RELAY_WAKE_TEXT),
        { role: "assistant", content: [{ type: "tool-call", toolCallId: call.toolCallId, toolName: "subagent", input: { prompt: "x" } }] },
        { role: "tool", content: [{ type: "tool-result", toolCallId: call.toolCallId, toolName: "subagent", output: { type: "text", value: "subagent answer" } }] },
      ],
    } as any)).stream)
    expect(await pending).toMatchObject({ isError: false, content: [{ text: "subagent answer" }] })
    // Nothing to show in that step: an invisible text, or OpenCode would ask Claude again.
    expect(next.filter((p) => p.type === "text-delta").map((p) => p.delta)).toEqual([QUIET_TEXT])
    expect(next.at(-1)).toMatchObject({ type: "finish", finishReason: { unified: "stop", raw: "background_relay" } })
    // Idle again, same process: the next message goes to it.
    expect(procs).toHaveLength(1)
    expect(killed).toHaveLength(0)
    const later = drain((await model().doStream(request("status?"))).stream)
    await tick()
    expect(procs).toHaveLength(1)
    expect(procs[0].written.join("")).toContain("status?")
    line(procs[0], result("all good"))
    await later
    bridge.disposeAll()
  })

  const SUBAGENT_TOOL = { subagent: { description: "Run an OpenCode subagent.", input: { type: "object", properties: { prompt: { type: "string" } } } } }
  /** A parked chat with a background subagent; Code Mode tools available. */
  const parkedWithAgent = async () => {
    const ctx = setup()
    ctx.bridge.updateToolSnapshot("claude1", "s-park", SUBAGENT_TOOL)
    const first = drain((await ctx.model().doStream(ctx.request("go"))).stream)
    await tick()
    line(ctx.procs[0], { type: "system", subtype: "background_tasks_changed", tasks: [{ task_id: "A", task_type: "local_agent" }] })
    line(ctx.procs[0], result("Launched."))
    await first
    return ctx
  }
  const continuation = (callId: string, extra: any[] = []) => ({
    headers: { "x-opencode-session-id": "s-park", "x-opencode-variant": "medium" },
    prompt: [
      ...userPrompt(RELAY_WAKE_TEXT),
      { role: "assistant", content: [{ type: "tool-call", toolCallId: callId, toolName: "subagent", input: { prompt: "x" } }] },
      { role: "tool", content: [{ type: "tool-result", toolCallId: callId, toolName: "subagent", output: { type: "text", value: "subagent answer" } }] },
      ...extra,
    ],
  }) as any

  test("a slash command sent while background work's OpenCode tool runs is run, not left behind", async () => {
    const { bridge, procs, model, request } = await parkedWithAgent()
    const pending = (bridge as any).handleRelayCall("claude1|s-park", "subagent", { prompt: "x" }, new AbortController().signal)
    await tick()
    const woken = await drain((await model().doStream(request(RELAY_WAKE_TEXT))).stream)
    const call = woken.find((p) => p.type === "tool-call")
    const step: any = continuation(call.toolCallId, [
      { role: "user", content: [{ type: "text", text: "/context" }], providerOptions: { claudeMultiuser: { messageId: "u2" } } },
    ])
    step.prompt[1].providerOptions = { claude1: { claudeMultiuser: true } }
    const next = drain((await model().doStream(step)).stream)
    expect(await pending).toMatchObject({ isError: false })
    await tick()
    expect(procs[0].written.join("")).toContain('"/context"')
    line(procs[0], result("Context: 10%"))
    expect(textOf(await next)).toContain("Context: 10%")
    expect(procs).toHaveLength(1)
    bridge.disposeAll()
  })

  test("an OpenCode tool call during Claude's own run after a wake doesn't cut that run short", async () => {
    const { bridge, procs, wakes, model, request } = await parkedWithAgent()
    // The subagent finished: Claude Code reacts on its own, and that run calls an OpenCode tool.
    line(procs[0], { type: "system", subtype: "init" })
    await tick()
    const pending = (bridge as any).handleRelayCall("claude1|s-park", "subagent", { prompt: "x" }, new AbortController().signal)
    await tick()
    expect(wakes).toEqual([["s-park", BACKGROUND_WAKE_TEXT]])
    const woken = await drain((await model().doStream(request(BACKGROUND_WAKE_TEXT))).stream)
    const call = woken.find((p) => p.type === "tool-call")
    expect(call).toBeDefined()
    const next = drain((await model().doStream(continuation(call.toolCallId))).stream)
    expect(await pending).toMatchObject({ isError: false })
    await tick()
    for (const part of text("Report: all done.")) line(procs[0], part)
    line(procs[0], result("Report: all done."))
    const parts = await next
    expect(parts.at(-1)?.finishReason?.raw).not.toBe("background_relay")
    expect(textOf(parts)).toContain("Report: all done.")
    expect(wakes).toHaveLength(1)
    bridge.disposeAll()
  })

  test("a call withdrawn before the chat woke leaves a woken turn that ends at once", async () => {
    const { bridge, procs, killed, model, request } = await parkedWithAgent()
    const cancel = new AbortController()
    const pending = (bridge as any).handleRelayCall("claude1|s-park", "subagent", { prompt: "x" }, cancel.signal)
    await tick()
    cancel.abort()
    expect((await pending).isError).toBe(true)
    const started = Date.now()
    const woken = await drain((await model().doStream(request(RELAY_WAKE_TEXT))).stream)
    expect(Date.now() - started).toBeLessThan(1_000)
    expect(woken.at(-1)).toMatchObject({ type: "finish", finishReason: { raw: "background_relay" } })
    expect(woken.some((p) => p.type === "tool-call")).toBe(false)
    expect(killed).toHaveLength(0)
    expect(procs).toHaveLength(1)
    bridge.disposeAll()
  })

  test("Stop on a turn woken for background work's tool call keeps the process and its work", async () => {
    const { bridge, procs, killed, model } = await parkedWithAgent()
    const pending = (bridge as any).handleRelayCall("claude1|s-park", "subagent", { prompt: "x" }, new AbortController().signal)
    await tick()
    const stop = new AbortController()
    const woken = drain((await model().doStream({
      headers: { "x-opencode-session-id": "s-park", "x-opencode-variant": "medium" },
      prompt: userPrompt(RELAY_WAKE_TEXT),
      abortSignal: stop.signal,
    } as any)).stream)
    stop.abort()
    const parts = await woken
    expect(parts.at(-1)).toMatchObject({ type: "finish", finishReason: { raw: "interrupted" } })
    const answer = await pending
    expect(answer.isError).toBe(true)
    expect(answer.content[0].text).toContain("stopped")
    expect(killed).toHaveLength(0)
    expect(procs[0].written.join("")).not.toContain('"subtype":"interrupt"')
    // Still parked: the next message goes to the same process.
    const later = drain((await model().doStream({ headers: { "x-opencode-session-id": "s-park", "x-opencode-variant": "medium" }, prompt: userPrompt("status?") } as any)).stream)
    await tick()
    expect(procs).toHaveLength(1)
    expect(procs[0].written.join("")).toContain("status?")
    line(procs[0], result("fine"))
    await later
    bridge.disposeAll()
  })

  test("a user message that comes with the woken tool's result reaches Claude", async () => {
    const { bridge, procs, model, request } = await parkedWithAgent()
    const pending = (bridge as any).handleRelayCall("claude1|s-park", "subagent", { prompt: "x" }, new AbortController().signal)
    await tick()
    const woken = await drain((await model().doStream(request(RELAY_WAKE_TEXT))).stream)
    const call = woken.find((p) => p.type === "tool-call")
    const next = drain((await model().doStream(continuation(call.toolCallId, userPrompt("also check the logs")))).stream)
    expect(await pending).toMatchObject({ isError: false })
    await tick()
    expect(procs[0].written.join("")).toContain("also check the logs")
    line(procs[0], result("Logs are clean."))
    const parts = await next
    expect(parts.at(-1)?.finishReason?.raw).not.toBe("background_relay")
    expect(textOf(parts)).toContain("Logs are clean.")
    bridge.disposeAll()
  })

  test("a new message while OpenCode runs background work's tool call releases it instead of killing Claude Code", async () => {
    const { bridge, procs, killed, model } = await parkedWithAgent()
    const pending = (bridge as any).handleRelayCall("claude1|s-park", "subagent", { prompt: "x" }, new AbortController().signal)
    await tick()
    const woken = await drain((await model().doStream({ headers: { "x-opencode-session-id": "s-park", "x-opencode-variant": "medium" }, prompt: userPrompt(RELAY_WAKE_TEXT) } as any)).stream)
    expect(woken.some((p) => p.type === "tool-call")).toBe(true)
    // The user stopped the tool and writes something else (no tool result in this prompt).
    const later = drain((await model().doStream({ headers: { "x-opencode-session-id": "s-park", "x-opencode-variant": "medium" }, prompt: userPrompt("never mind, status?") } as any)).stream)
    await tick()
    expect((await pending).isError).toBe(true)
    expect(killed).toHaveLength(0)
    expect(procs).toHaveLength(1)
    expect(procs[0].written.join("")).toContain("never mind, status?")
    line(procs[0], result("fine"))
    await later
    bridge.disposeAll()
  })

  /** A parked chat whose woken turn has emitted background work's call: OpenCode is running it. */
  const toolRunning = async () => {
    const ctx = await parkedWithAgent()
    const pending = (ctx.bridge as any).handleRelayCall("claude1|s-park", "subagent", { prompt: "x" }, new AbortController().signal)
    await tick()
    const woken = await drain((await ctx.model().doStream(ctx.request(RELAY_WAKE_TEXT))).stream)
    expect(woken.some((p) => p.type === "tool-call")).toBe(true)
    return { ...ctx, pending, call: woken.find((p) => p.type === "tool-call") }
  }

  test("Stop while OpenCode runs background work's tool call parks again, nothing is killed", async () => {
    const { bridge, procs, killed, pending } = await toolRunning()
    bridge.stopSession("s-park")
    expect((await pending).isError).toBe(true)
    expect(killed).toHaveLength(0)
    expect(procs[0].written.join("")).not.toContain('"subtype":"interrupt"')
    expect((bridge as any).relayTurns.get("claude1|s-park")?.parked).toBe(true)
    bridge.disposeAll()
  })

  test("OpenCode ending its run without continuing background work's tool call parks again", async () => {
    const { bridge, killed, pending } = await toolRunning()
    bridge.endWaitingRelayTurns("s-park")
    expect((await pending).isError).toBe(true)
    expect(killed).toHaveLength(0)
    expect((bridge as any).relayTurns.get("claude1|s-park")?.parked).toBe(true)
    bridge.disposeAll()
  })

  test("an image sent with the woken tool's result reaches Claude as a saved file", async () => {
    const { bridge, procs, model, pending, call } = await toolRunning()
    const image = { role: "user", content: [{ type: "file", data: new Uint8Array([0x89, 0x50, 0x4e, 0x47]), mediaType: "image/png", filename: "shot.png" }] }
    const next = drain((await model().doStream(continuation(call.toolCallId, [image]))).stream)
    expect((await pending).isError).toBe(false)
    await tick()
    expect(procs[0].written.join("")).toContain("Attached file: shot.png")
    line(procs[0], result("Seen."))
    const parts = await next
    expect(parts.at(-1)?.finishReason?.raw).not.toBe("background_relay")
    bridge.disposeAll()
  })

  test("Accept edits to Ask is never kept: the running process can't switch to it", async () => {
    const asked: any[] = []
    const { bridge, procs, killed, model, request } = setup({
      assertPermission: async (input: any) => {
        asked.push(input)
        throw new Error("rejected")
      },
    })
    bridge.setMode("s-park", "claude1", "accept-edits")
    const first = drain((await model().doStream(request("go"))).stream)
    await tick()
    line(procs[0], server)
    line(procs[0], result("up"))
    await first
    bridge.setMode("s-park", "claude1", "default")
    const second = drain((await model().doStream(request("careful now"))).stream)
    await tick()
    expect(asked.filter((a) => a.action === "claude.restart")).toHaveLength(0)
    expect(procs).toHaveLength(2)
    expect(killed.length).toBeGreaterThan(0)
    line(procs[1], result("ok"))
    procs[1].stdout.end()
    procs[1].emit("close", 0)
    await second
    bridge.disposeAll()
  })

  test("a change to Ask mode is never kept on a process that can't show approval prompts", async () => {
    const asked: any[] = []
    const { bridge, procs, killed, model, request } = setup({
      assertPermission: async (input: any) => {
        asked.push(input)
        throw new Error("rejected")
      },
    })
    const first = drain((await model().doStream(request("go"))).stream)
    await tick()
    line(procs[0], server)
    line(procs[0], result("up"))
    await first
    bridge.setMode("s-park", "claude1", "default")
    const second = drain((await model().doStream(request("careful now"))).stream)
    await tick()
    expect(asked.filter((a) => a.action === "claude.restart")).toHaveLength(0)
    expect(procs).toHaveLength(2)
    expect(killed.length).toBeGreaterThan(0)
    line(procs[1], result("ok"))
    procs[1].stdout.end()
    procs[1].emit("close", 0)
    await second
    bridge.disposeAll()
  })

  test("without a way to wake the chat, background work's OpenCode tool call is answered at once", async () => {
    const { bridge, procs, killed, model, request } = setup({ wakeSession: undefined })
    bridge.updateToolSnapshot("claude1", "s-park", { subagent: { description: "Run an OpenCode subagent.", input: { type: "object", properties: { prompt: { type: "string" } } } } })
    const first = drain((await model().doStream(request("go"))).stream)
    await tick()
    line(procs[0], { type: "system", subtype: "background_tasks_changed", tasks: [{ task_id: "A", task_type: "local_agent" }] })
    line(procs[0], result("Launched."))
    await first
    const answer = await (bridge as any).handleRelayCall("claude1|s-park", "subagent", { prompt: "x" }, new AbortController().signal)
    expect(answer.isError).toBe(true)
    expect(answer.content[0].text).toContain("while the chat is idle")
    expect(killed).toHaveLength(0)
    bridge.disposeAll()
  })
})

describe("Background: moving a hung foreground command out of Claude's way", () => {
  test("a foreground command can be moved to the background; then it's a background task with Stop only", async () => {
    const { bridge, procs, killed, model, request } = setup()
    const turn = drain((await model().doStream(request("run the tests"))).stream)
    await tick()
    line(procs[0], { type: "system", subtype: "task_started", task_id: "b1", tool_use_id: "tu-bash", task_type: "local_bash", is_backgrounded: false, description: "npm test" })
    await tick()
    const [entry] = bridge.getActivity("s-park", "claude1")
    expect(entry).toMatchObject({ id: "tu-bash", kind: "task", stoppable: true, backgroundable: true })
    expect(bridge.backgroundTask("s-park", "claude1", "tu-bash")).toBe(true)
    const sent = procs[0].written.join("").split("\n").filter((l: string) => l.includes("background_tasks"))
    expect(sent.map((l: string) => JSON.parse(l).request)).toEqual([{ subtype: "background_tasks", tool_use_id: "tu-bash" }])
    // Claude Code moves it and says so.
    line(procs[0], { type: "system", subtype: "background_tasks_changed", tasks: [{ task_id: "b1", task_type: "local_bash" }] })
    line(procs[0], { type: "system", subtype: "task_updated", task_id: "b1", patch: { is_backgrounded: true } })
    line(procs[0], { type: "user", parent_tool_use_id: null, message: { content: [{ type: "tool_result", tool_use_id: "tu-bash", content: "Command was manually backgrounded by user with ID: b1." }] } })
    await tick()
    const [moved] = bridge.getActivity("s-park", "claude1")
    expect(moved).toMatchObject({ id: "tu-bash", background: true, stoppable: true })
    expect(moved.backgroundable).toBeUndefined()
    expect(bridge.backgroundTask("s-park", "claude1", "tu-bash")).toBe(false)
    expect(bridge.backgroundTask("s-park", "claude1", "nope")).toBe(false)
    // Claude is free: it replies, and the request ends with the command still running.
    line(procs[0], result("Moved the tests to the background."))
    await turn
    expect(procs[0].stdinEnded).toBe(false)
    expect(killed).toHaveLength(0)
    bridge.disposeAll()
  })
})

describe("/btw: a side question beside the conversation", () => {
  const sideRequests = (proc: any) => proc.written.join("").split("\n").filter(Boolean).map((l: string) => JSON.parse(l))
    .filter((m: any) => m.type === "control_request" && m.request.subtype === "side_question")
  const answerSide = (proc: any, id: string, answer: string) =>
    line(proc, { type: "control_response", response: { subtype: "success", request_id: id, response: { response: answer, synthetic: false } } })
  const tagged = (id: string, value: string) => ({ role: "user", content: [{ type: "text", text: value }], providerOptions: { claudeMultiuser: { messageId: id } } })

  test("parseSideQuestion", () => {
    expect(parseSideQuestion("/btw is it ok?")).toBe("is it ok?")
    expect(parseSideQuestion("  /BTW\n multi\nline ")).toBe("multi\nline")
    expect(parseSideQuestion("/btw")).toBe("")
    expect(parseSideQuestion("/btwx no")).toBeNull()
    expect(parseSideQuestion("by the way /btw")).toBeNull()
  })

  test("while background work runs, the live process answers and nothing is sent as a message", async () => {
    const { bridge, procs, model, request } = setup()
    const first = drain((await model().doStream(request("go"))).stream)
    await tick()
    line(procs[0], { type: "system", subtype: "background_tasks_changed", tasks: [{ task_id: "A", task_type: "local_agent" }] })
    line(procs[0], result("Launched."))
    await first
    const btw = drain((await model().doStream(request("/btw is the subagent stuck?"))).stream)
    await tick()
    const [ask] = sideRequests(procs[0])
    expect(ask.request).toEqual({ subtype: "side_question", question: "is the subagent stuck?" })
    answerSide(procs[0], ask.request_id, "No, it's running the tests.")
    expect(textOf(await btw)).toBe("No, it's running the tests.")
    expect(procs).toHaveLength(1)
    expect(procs[0].written.join("")).not.toContain('"type":"user","message":{"role":"user","content":"/btw')
    expect(procs[0].stdinEnded).toBe(false)
    bridge.disposeAll()
  })

  test("sent with send now during a hung command: answered in the running reply at once", async () => {
    const { bridge, procs, model, request } = setup()
    const turn = drain((await model().doStream({ ...request("run the tests"), prompt: [tagged("u1", "run the tests")] })).stream)
    await tick()
    // A foreground command that doesn't return.
    line(procs[0], { type: "stream_event", parent_tool_use_id: null, event: { type: "content_block_start", index: 0, content_block: { type: "tool_use", id: "tu-bash", name: "Bash", input: {} } } })
    line(procs[0], { type: "stream_event", parent_tool_use_id: null, event: { type: "content_block_stop", index: 0 } })
    await tick()
    expect(bridge.steerSession("s-park", "u2", "/btw is everything okay?")).toBe(true)
    const [ask] = sideRequests(procs[0])
    expect(ask.request.question).toBe("is everything okay?")
    answerSide(procs[0], ask.request_id, "The test run hasn't printed anything for 5 minutes.")
    await tick()
    line(procs[0], result("Tests done."))
    const parts = await turn
    expect(textOf(parts)).toContain("/btw is everything okay?")
    expect(textOf(parts)).toContain("The test run hasn't printed anything for 5 minutes.")
    // OpenCode delivers the message after the reply: shown already, so nothing more.
    const delivered = await drain((await model().doStream({ ...request(""), prompt: [tagged("u1", "run the tests"), { role: "assistant", content: [{ type: "text", text: "Tests done." }] }, tagged("u2", "/btw is everything okay?")] })).stream)
    expect(textOf(delivered)).toBe(QUIET_TEXT)
    expect(procs[0].written.join("")).not.toContain("\"content\":\"/btw")
    // Delivered after the reply: no new process for it either.
    expect(procs).toHaveLength(1)
    bridge.disposeAll()
  })

  test("with no live process, a one-off copy of the session answers, with no tools and not saved", async () => {
    const { bridge, procs, model, request } = setup()
    const first = drain((await model().doStream(request("hello"))).stream)
    await tick()
    line(procs[0], { type: "system", subtype: "init", session_id: "claude-sess-1" })
    line(procs[0], result("hi"))
    await tick(80)
    procs[0].stdout.end()
    procs[0].emit("close", 0)
    await first
    const btw = drain((await model().doStream(request("/btw what did I say?"))).stream)
    await tick()
    expect(procs).toHaveLength(2)
    const args = procs[1].args as string[]
    expect(args).toEqual(expect.arrayContaining(["--resume", "claude-sess-1", "--fork-session", "--no-session-persistence"]))
    expect(args[args.indexOf("--tools") + 1]).toBe("")
    expect(procs[1].written.join("")).toContain("what did I say?")
    line(procs[1], result("You said hello."))
    expect(textOf(await btw)).toBe("You said hello.")
    bridge.disposeAll()
  })

  test("queued together with a real message: the message goes to Claude, the /btw never does, both are answered", async () => {
    const { bridge, procs, model, request } = setup()
    const first = drain((await model().doStream({ ...request("go"), prompt: [tagged("q0", "go")] })).stream)
    await tick()
    line(procs[0], server)
    line(procs[0], result("Server up."))
    await first
    for (const order of [["/btw is it up?", "now add a route"], ["now add a test", "/btw which port?"]]) {
      const before = procs[0].written.length
      const reply = drain((await model().doStream({ ...request(""), prompt: [
        tagged("q0", "go"), { role: "assistant", content: [{ type: "text", text: "Server up." }], providerOptions: { claude1: { claudeMultiuser: true } } },
        tagged(`${order[0]}-id`, order[0]), tagged(`${order[1]}-id`, order[1]),
      ] })).stream)
      await tick()
      const written = procs[0].written.slice(before).join("")
      const real = order.find((t) => !t.startsWith("/btw"))!
      const side = order.find((t) => t.startsWith("/btw"))!
      expect(written).toContain(real)
      expect(written).not.toContain('"content":"/btw')
      const ask = sideRequests(procs[0]).at(-1)
      expect(ask.request.question).toBe(side.slice(5))
      answerSide(procs[0], ask.request_id, `side answer for ${side}`)
      for (const part of text(`did: ${real}`)) line(procs[0], part)
      line(procs[0], result(`did: ${real}`))
      const shown = textOf(await reply)
      expect(shown).toContain(`did: ${real}`)
      expect(shown).toContain(`side answer for ${side}`)
    }
    expect(procs).toHaveLength(1)
    bridge.disposeAll()
  })

  test("input stays open until a pending side question is answered", async () => {
    const { bridge, procs, model, request } = setup()
    const turn = drain((await model().doStream({ ...request("quick one"), prompt: [tagged("q1", "quick one")] })).stream)
    await tick()
    for (const part of text("Thinking")) line(procs[0], part)
    expect(bridge.steerSession("s-park", "q2", "/btw are you there?")).toBe(true)
    const [ask] = sideRequests(procs[0])
    // The run ends with nothing in the background before the answer arrives.
    line(procs[0], result("Done."))
    await tick(80)
    expect(procs[0].stdinEnded).toBe(false)
    answerSide(procs[0], ask.request_id, "Yes.")
    await tick(80)
    expect(procs[0].stdinEnded).toBe(true)
    procs[0].stdout.end()
    procs[0].emit("close", 0)
    await turn
    bridge.disposeAll()
  })

  test("a bare /btw explains itself and starts nothing", async () => {
    const { bridge, procs, model, request } = setup()
    const parts = await drain((await model().doStream(request("/btw"))).stream)
    expect(textOf(parts)).toContain("Ask with /btw")
    expect(procs).toHaveLength(0)
    bridge.disposeAll()
  })
})

describe("OpenCode compacts the chat while background work runs", () => {
  const sent = (proc: any) => proc.written.join("").split("\n").filter(Boolean).map((l: string) => JSON.parse(l)).filter((m: any) => m.type === "user").map((m: any) => m.message.content)
  const compacted = (bridge: ClaudeBridgeManager, text: string) => {
    const prompt: any[] = [
      ...userPrompt("<conversation-checkpoint>\nThe following is a summary and serialized record of earlier conversation.\n<summary>digest</summary>\n</conversation-checkpoint>"),
      ...userPrompt(text),
    ]
    Object.assign(prompt[0], { id: "cp1", metadata: { [CLAUDE_COMPACTION_METADATA_KEY]: { profileId: "claude1", claudeSessionId: "cs-park" } } })
    bridge.annotateOwnedCheckpoint("claude1", "s-park", prompt)
    return prompt
  }
  const parkWithAgent = async (setupResult: ReturnType<typeof setup>) => {
    const { procs, model, request } = setupResult
    const first = drain((await model().doStream(request("go"))).stream)
    await tick()
    line(procs[0], { type: "system", subtype: "init", session_id: "cs-park" })
    line(procs[0], { type: "system", subtype: "task_started", task_id: "A", tool_use_id: "tu-a", task_type: "local_agent", is_backgrounded: true, description: "fix the backend" })
    line(procs[0], { type: "system", subtype: "background_tasks_changed", tasks: [{ task_id: "A", task_type: "local_agent" }] })
    line(procs[0], result("Launched."))
    await first
  }

  test("the running process compacts, then answers: its background agent is never stopped", async () => {
    const it = setup({ compactWaitMs: 5_000 })
    const { bridge, procs, killed, model } = it
    await parkWithAgent(it)
    const reply = drain((await model().doStream({ headers: { "x-opencode-session-id": "s-park", "x-opencode-variant": "medium" }, prompt: compacted(bridge, "status?") } as any)).stream)
    await tick()
    expect(procs).toHaveLength(1)
    expect(killed).toHaveLength(0)
    expect(procs[0].signalCode).toBeNull()
    expect(sent(procs[0]).slice(-1)).toEqual(["/compact"])
    line(procs[0], { type: "system", subtype: "status", status: "compacting" })
    line(procs[0], { type: "system", subtype: "compact_boundary", compact_metadata: { trigger: "manual", post_tokens: 900 } })
    line(procs[0], { type: "result", subtype: "success", is_error: false, result: "" })
    await tick()
    expect(sent(procs[0]).slice(-2)).toEqual(["/compact", "status?"])
    for (const part of text("Still fixing the backend.")) line(procs[0], part)
    line(procs[0], result("Still fixing the backend."))
    const parts = await reply
    expect(textOf(parts)).toBe("Still fixing the backend.")
    expect(textOf(parts)).not.toContain("background work was stopped")
    expect(bridge.getActivity("s-park", "claude1").map((item: any) => item.description ?? item.label).join(" ")).toContain("fix the backend")
    // The next message has nothing to compact: it goes straight to the same process.
    const next = drain((await model().doStream({ headers: { "x-opencode-session-id": "s-park", "x-opencode-variant": "medium" }, prompt: compacted(bridge, "and now?") } as any)).stream)
    await tick()
    expect(procs).toHaveLength(1)
    expect(sent(procs[0]).slice(-1)).toEqual(["and now?"])
    line(procs[0], result("ok"))
    await next
    bridge.disposeAll()
  })

  test("a wake-up OpenCode compacted for shows Claude Code's output, with no turn of its own", async () => {
    const it = setup({ compactWaitMs: 5_000 })
    const { bridge, procs, wakes, model } = it
    await parkWithAgent(it)
    line(procs[0], { type: "system", subtype: "background_tasks_changed", tasks: [] })
    line(procs[0], { type: "system", subtype: "init", session_id: "cs-park" })
    for (const part of text("The backend is fixed.")) line(procs[0], part)
    line(procs[0], result("The backend is fixed."))
    await tick()
    expect(wakes).toEqual([["s-park", BACKGROUND_WAKE_TEXT]])
    const before = sent(procs[0])
    // OpenCode's request after that compaction: only the checkpoint, the wake-up folded into it.
    const prompt: any[] = [{
      ...userPrompt(`<conversation-checkpoint>\nThe following is a summary and serialized record of earlier conversation.\n\n<summary>\ndigest\n</summary>\n\n<recent-context>\n[User]: go\n\n[Assistant]: Launched.\n\n[Synthetic context]: ${BACKGROUND_WAKE_TEXT}\n</recent-context>\n</conversation-checkpoint>`)[0],
      id: "cp1", metadata: { [CLAUDE_COMPACTION_METADATA_KEY]: { profileId: "claude1", claudeSessionId: "cs-park" } },
    }]
    bridge.restoreFoldedTail("claude1", "s-park", prompt)
    bridge.annotateOwnedCheckpoint("claude1", "s-park", prompt)
    const parts = await drain((await model().doStream({ headers: { "x-opencode-session-id": "s-park", "x-opencode-variant": "medium" }, prompt } as any)).stream)
    expect(textOf(parts)).toBe("The backend is fixed.")
    expect(procs).toHaveLength(1)
    expect(sent(procs[0])).toEqual(before)
    bridge.disposeAll()
  })

  test("with a settings change kept by the user, the running process compacts too", async () => {
    const asked: any[] = []
    const it = setup({ compactWaitMs: 5_000, assertPermission: async (input: any) => { asked.push(input); throw new Error("rejected") } })
    const { bridge, procs, killed, model } = it
    await parkWithAgent(it)
    const reply = drain((await model().doStream({ headers: { "x-opencode-session-id": "s-park", "x-opencode-variant": "high" }, prompt: compacted(bridge, "status?") } as any)).stream)
    await tick()
    expect(asked.map((a) => a.action)).toEqual(["claude.restart"])
    expect(procs).toHaveLength(1)
    expect(killed).toHaveLength(0)
    expect(sent(procs[0]).slice(-1)).toEqual(["/compact"])
    line(procs[0], { type: "system", subtype: "compact_boundary", compact_metadata: { trigger: "manual", post_tokens: 900 } })
    line(procs[0], { type: "result", subtype: "success", is_error: false, result: "" })
    await tick()
    expect(sent(procs[0]).slice(-1)).toEqual(["status?"])
    line(procs[0], result("fine"))
    expect(textOf(await reply)).toContain("fine")
    bridge.disposeAll()
  })
  test("another model's turn needs a new process: the notice says so", async () => {
    const it = setup()
    const { bridge, procs, model } = it
    await parkWithAgent(it)
    const prompt: any[] = [
      ...userPrompt("go"),
      { role: "assistant", content: [{ type: "text", text: "Launched.", providerMetadata: { claude1: { claudeMultiuser: true } } }] },
      ...userPrompt("ask gpt"),
      { role: "assistant", content: [{ type: "text", text: "An answer from another model." }] },
      ...userPrompt("back to you"),
    ]
    const reply = drain((await model().doStream({ headers: { "x-opencode-session-id": "s-park", "x-opencode-variant": "medium" }, prompt } as any)).stream)
    await tick()
    procs[0].emit("close", 0)
    await tick()
    expect(procs).toHaveLength(2)
    line(procs[1], result("ok"))
    procs[1].emit("close", 0)
    const parts = await reply
    expect(textOf(parts)).toContain("background work was stopped: another model answered in this chat")
    bridge.disposeAll()
  })
})

describe("a subagent's chat (OpenCode gave it a parent)", () => {
  const subagent = () => setup({ parentOf: async (sid: string) => (sid === "s-park" ? "ses-parent" : undefined) })

  test("the reply waits for its background command and Claude's reaction to it; nothing wakes the chat", async () => {
    const { bridge, procs, killed, wakes, model, request } = subagent()
    let ended = false
    const first = drain((await model().doStream(request("run the full suite"))).stream).then((parts) => {
      ended = true
      return parts
    })
    await tick()
    for (const part of text("Started the suite.")) line(procs[0], part)
    line(procs[0], server)
    line(procs[0], result("Started the suite."))
    await tick(150)
    // A parked turn would have ended here, and the parent would count the subagent finished.
    expect(ended).toBe(false)
    expect(bridge.getState("s-park", "claude1").busy).toBe(true)
    line(procs[0], { type: "system", subtype: "background_tasks_changed", tasks: [] })
    for (const part of text(" All 325 suites passed.")) line(procs[0], part)
    line(procs[0], result("All 325 suites passed."))
    const parts = await first
    expect(textOf(parts)).toContain("All 325 suites passed.")
    expect(parts.at(-1).type).toBe("finish")
    expect(procs[0].stdinEnded).toBe(true)
    expect(wakes).toHaveLength(0)
    bridge.disposeAll()
    void killed
  })

  test("Stop ends its background work too, instead of keeping the process for it", async () => {
    const { bridge, procs, killed, wakes, model, request } = subagent()
    const abort = new AbortController()
    const first = drain((await model().doStream({ ...request("go"), abortSignal: abort.signal })).stream)
    await tick()
    line(procs[0], server)
    for (const part of text("Working")) line(procs[0], part)
    await tick()
    abort.abort()
    await first
    await tick()
    expect(procs[0].written.join("")).not.toContain('"subtype":"interrupt"')
    expect(killed.length + (procs[0].signalCode ? 1 : 0)).toBeGreaterThan(0)
    // Its command finishing later wakes nothing.
    line(procs[0], { type: "system", subtype: "background_tasks_changed", tasks: [] })
    await tick(100)
    expect(wakes).toHaveLength(0)
    bridge.disposeAll()
  })

  test("a chat with no parent still parks, and an unanswered lookup counts as no parent", async () => {
    for (const parentOf of [async () => undefined, async () => { throw new Error("offline") }]) {
      const { bridge, procs, model, request } = setup({ parentOf })
      const first = drain((await model().doStream(request("start the dev server"))).stream)
      await tick()
      line(procs[0], server)
      line(procs[0], result("Server is up."))
      await first
      expect(procs[0].stdinEnded).toBe(false)
      expect(bridge.getState("s-park", "claude1").busy).toBe(false)
      bridge.disposeAll()
    }
  })
})
