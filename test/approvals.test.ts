import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { EventEmitter } from "node:events"
import { mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { PassThrough } from "node:stream"
import { ClaudeBridgeManager } from "../src/claude-bridge.js"
import { permissionAnswer, permissionRequestsFor } from "../src/code-mode.js"

function makeFakeProc() {
  const proc = new EventEmitter() as any
  proc.pid = 4242
  proc.exitCode = null
  proc.signalCode = null
  proc.stdout = new PassThrough()
  proc.stderr = new PassThrough()
  proc.kill = () => {
    proc.signalCode = "SIGTERM"
    return true
  }
  return proc
}
const exit = (proc: any) => {
  proc.stdout.end()
  proc.stderr.end()
  proc.exitCode = 0
  proc.emit("close", 0)
}
async function readAll(stream: ReadableStream<any>) {
  const reader = stream.getReader()
  const parts: any[] = []
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    parts.push(value)
  }
  return parts
}
const user = (t: string) => ({ role: "user", content: [{ type: "text", text: t }] })
const tick = (ms = 10) => new Promise((r) => setTimeout(r, ms))

let root: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "claude-approvals-"))
  mkdirSync(join(root, ".claude1"))
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

function makeBridge(assertPermission?: (input: any) => Promise<void>) {
  const procs: any[] = []
  const spawns: string[][] = []
  const asked: any[] = []
  const bridge = new ClaudeBridgeManager({
    homeDir: root,
    cwd: root,
    platform: "linux",
    execFileFn: (() => {}) as any,
    assertPermission: assertPermission
      ? async (input) => {
          asked.push(input)
          await assertPermission(input)
        }
      : undefined,
    spawnFn: ((_cmd: string, args: string[]) => {
      const proc = makeFakeProc()
      procs.push(proc)
      spawns.push(args)
      return proc
    }) as any,
  })
  return { bridge, procs, spawns, asked }
}

describe("approval mapping", () => {
  test("Claude tools map to OpenCode's own permission checks", () => {
    const sh = permissionRequestsFor("Bash", { command: "git status && rm -rf build" }, "/repo", "linux")
    expect(sh).toEqual([{ action: "shell", resources: ["git status && rm -rf build", "git status", "rm -rf build"], metadata: { claudeTool: "Bash" } }])
    expect(permissionRequestsFor("Edit", { file_path: "/repo/a.ts" }, "/repo", "linux").map((r) => r.action)).toEqual(["edit"])
    expect(permissionRequestsFor("Write", { file_path: "/etc/x.conf" }, "/repo", "linux")).toMatchObject([
      { action: "external_directory", resources: ["/etc"] },
      { action: "edit", resources: ["/etc/x.conf"] },
    ])
    expect(permissionRequestsFor("Edit", { file_path: "D:\\Repo\\a.ts" }, "d:\\repo", "win32").map((r) => r.action)).toEqual(["edit"])
    expect(permissionRequestsFor("Grep", { pattern: "foo", path: "/repo/src" }, "/repo", "linux")).toMatchObject([{ action: "grep", resources: ["foo"] }])
    expect(permissionRequestsFor("WebFetch", { url: "https://x" }, "/repo", "linux")).toMatchObject([{ action: "webfetch", resources: ["https://x"] }])
  })

  test("answers are the single JSON text Claude Code expects; large inputs are not echoed", () => {
    expect(JSON.parse(permissionAnswer(true, { command: "ls" }))).toEqual({ behavior: "allow", updatedInput: { command: "ls" } })
    expect(JSON.parse(permissionAnswer(true, { content: "x".repeat(50_000) }))).toEqual({ behavior: "allow" })
    expect(JSON.parse(permissionAnswer(false, {}, "no"))).toEqual({ behavior: "deny", message: "no" })
  })
})

describe("approvals through OpenCode", () => {
  test("Ask mode (Code Mode off): the spawn uses the approval tool and the relay offers only it", async () => {
    const { bridge, procs, spawns } = makeBridge(async () => {})
    bridge.setCodeMode("a1", "claude1", false)
    bridge.setMode("a1", "claude1", "default")
    const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
    const reading = readAll((await lm.doStream({ headers: { "x-opencode-session-id": "a1" }, prompt: [user("go")] } as any)).stream)
    await tick()
    const args = spawns[0]
    expect(args[args.indexOf("--permission-prompt-tool") + 1]).toBe("mcp__oc__approve")
    expect(args).toContain("--mcp-config")
    expect((bridge as any).relayToolsFor("claude1|a1").map((t: any) => t.name)).toEqual(["approve"])
    exit(procs[0])
    await reading
    bridge.disposeAll()
  })

  test("OpenCode's prompt decides: allowed, then denied with its reason", async () => {
    let allow = true
    const { bridge, procs, asked } = makeBridge(async () => {
      if (!allow) throw Object.assign(new Error("not now"), { _tag: "Tool.Error" })
    })
    bridge.setMode("a2", "claude1", "accept-edits")
    const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
    const reading = readAll((await lm.doStream({ headers: { "x-opencode-session-id": "a2" }, prompt: [user("go")] } as any)).stream)
    await tick()
    const approve = (input: unknown) =>
      (bridge as any).handleRelayCall("claude1|a2", "approve", { tool_name: "Bash", input }, new AbortController().signal)
    const ok = await approve({ command: "npm test" })
    expect(JSON.parse(ok.content[0].text)).toEqual({ behavior: "allow", updatedInput: { command: "npm test" } })
    expect(asked[0]).toMatchObject({ sessionID: "a2", action: "shell", resources: ["npm test"] })
    allow = false
    const no = await approve({ command: "rm -rf x" })
    expect(JSON.parse(no.content[0].text)).toEqual({ behavior: "deny", message: "Denied in OpenCode: not now" })
    exit(procs[0])
    await reading
    // No running turn: nothing is approved.
    const late = await approve({ command: "ls" })
    expect(JSON.parse(late.content[0].text).behavior).toBe("deny")
    bridge.disposeAll()
  })

  test("Auto mode has no approval tool", async () => {
    const { bridge, procs, spawns } = makeBridge(async () => {})
    const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
    const reading = readAll((await lm.doStream({ headers: { "x-opencode-session-id": "a3" }, prompt: [user("go")] } as any)).stream)
    await tick()
    expect(spawns[0]).not.toContain("--permission-prompt-tool")
    expect((bridge as any).relayToolsFor("claude1|a3")).toEqual([])
    exit(procs[0])
    await reading
    bridge.disposeAll()
  })
})

describe("approval review fixes", () => {
  async function askTurn(assert: (input: any) => Promise<void>, sid: string) {
    const env = makeBridge(assert)
    env.bridge.setMode(sid, "claude1", "default")
    const lm = env.bridge.createLanguageModel("claude1", "claude-opus-5-5")
    const reading = readAll((await lm.doStream({ headers: { "x-opencode-session-id": sid }, prompt: [user("go")] } as any)).stream)
    await tick()
    const approve = (input: unknown, signal = new AbortController().signal) =>
      (env.bridge as any).handleRelayCall(`claude1|${sid}`, "approve", { tool_name: "Bash", input }, signal)
    return { ...env, lm, reading, approve }
  }

  test("a plain rejection stops the turn", async () => {
    const { bridge, procs, reading, approve } = await askTurn(async () => {
      throw new Error("rejected")
    }, "r1")
    const res = await approve({ command: "ls" })
    expect(JSON.parse(res.content[0].text).behavior).toBe("deny")
    await tick(20)
    expect(procs[0].signalCode).toBe("SIGTERM")
    await reading
    bridge.disposeAll()
  })

  test("a cancelled request withdraws OpenCode's prompt", async () => {
    const withdrawn: string[] = []
    const env = makeBridge(() => new Promise(() => {}))
    ;(env.bridge as any).cancelPermission = async (_sid: string, id: string) => {
      withdrawn.push(id)
    }
    env.bridge.setMode("r2", "claude1", "default")
    const lm = env.bridge.createLanguageModel("claude1", "claude-opus-5-5")
    const reading = readAll((await lm.doStream({ headers: { "x-opencode-session-id": "r2" }, prompt: [user("go")] } as any)).stream)
    await tick()
    const ac = new AbortController()
    const pending = (env.bridge as any).handleRelayCall("claude1|r2", "approve", { tool_name: "Bash", input: { command: "ls" } }, ac.signal)
    await tick()
    ac.abort()
    expect(JSON.parse((await pending).content[0].text).behavior).toBe("deny")
    expect(withdrawn).toHaveLength(1)
    exit(env.procs[0])
    await reading
    env.bridge.disposeAll()
  })

  test("a title/generate run, or turning Code Mode off, keeps the running turn's approvals", async () => {
    const { bridge, procs, lm, reading, approve } = await askTurn(async () => {}, "r3")
    const gen = readAll(
      (await lm.doStream({ headers: { "x-opencode-session-id": "r3", "x-opencode-request-kind": "generate" }, prompt: [user("t")] } as any)).stream,
    )
    await tick()
    exit(procs[1])
    await gen
    bridge.setCodeMode("r3", "claude1", false)
    expect(JSON.parse((await approve({ command: "ls" })).content[0].text).behavior).toBe("allow")
    exit(procs[0])
    await reading
    bridge.disposeAll()
  })
})