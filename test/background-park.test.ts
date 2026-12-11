import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { EventEmitter } from "node:events"
import { mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { PassThrough } from "node:stream"
import { BACKGROUND_WAKE_TEXT, ClaudeBridgeManager } from "../src/claude-bridge.js"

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

  test("a subagent still working keeps the request open", async () => {
    const { bridge, procs, model, request } = setup()
    let done = false
    const first = drain((await model().doStream(request("go"))).stream).then((p) => ((done = true), p))
    await tick()
    line(procs[0], { type: "system", subtype: "background_tasks_changed", tasks: [{ task_id: "A", task_type: "local_agent" }, { task_id: "B", task_type: "local_bash" }] })
    line(procs[0], result("waiting"))
    await tick(150)
    expect(done).toBe(false)
    bridge.disposeAll()
    await first
  })

  test("a command a subagent owns doesn't count as standalone", async () => {
    const { bridge, procs, model, request } = setup()
    let done = false
    const first = drain((await model().doStream(request("go"))).stream).then((p) => ((done = true), p))
    await tick()
    line(procs[0], { type: "system", subtype: "background_tasks_changed", tasks: [{ task_id: "S", task_type: "local_bash", parent_task_id: "A" }] })
    line(procs[0], result("waiting"))
    await tick(150)
    expect(done).toBe(false)
    bridge.disposeAll()
    await first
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
})
