import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { EventEmitter } from "node:events"
import { mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { PassThrough } from "node:stream"
import { ClaudeBridgeManager } from "../src/claude-bridge.js"
import { permissionAnswer, permissionRequestFor } from "../src/code-mode.js"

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
  test("Claude tools map to OpenCode permission actions", () => {
    expect(permissionRequestFor("Bash", { command: "npm test" })).toMatchObject({ action: "bash", resources: ["npm test"] })
    expect(permissionRequestFor("Edit", { file_path: "/a/b.ts" })).toMatchObject({ action: "edit", resources: ["/a/b.ts"] })
    expect(permissionRequestFor("WebFetch", { url: "https://x" })).toMatchObject({ action: "webfetch", resources: ["https://x"] })
    expect(permissionRequestFor("mcp__github__create_issue", { title: "t" }).action).toBe("mcp__github__create_issue")
  })

  test("answers are the single JSON text Claude Code expects", () => {
    expect(JSON.parse(permissionAnswer(true, { command: "ls" }))).toEqual({ behavior: "allow", updatedInput: { command: "ls" } })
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
      if (!allow) throw new Error("not now")
    })
    bridge.setMode("a2", "claude1", "accept-edits")
    const lm = bridge.createLanguageModel("claude1", "claude-opus-5-5")
    const reading = readAll((await lm.doStream({ headers: { "x-opencode-session-id": "a2" }, prompt: [user("go")] } as any)).stream)
    await tick()
    const approve = (input: unknown) =>
      (bridge as any).handleRelayCall("claude1|a2", "approve", { tool_name: "Bash", input }, new AbortController().signal)
    const ok = await approve({ command: "npm test" })
    expect(JSON.parse(ok.content[0].text)).toEqual({ behavior: "allow", updatedInput: { command: "npm test" } })
    expect(asked[0]).toMatchObject({ sessionID: "a2", action: "bash", resources: ["npm test"] })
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
