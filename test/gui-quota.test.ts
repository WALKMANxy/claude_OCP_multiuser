// The 2.6 GUI (gui/init.ts) run against a fake OpenCode host: the Claude Controls popover's
// "Quota & resets" card must show what the pill shows, and load quota when it opens.
import { beforeEach, describe, expect, mock, test } from "bun:test"

type Call = { method: string; input: Record<string, any> }
type Handler = (input: Record<string, any>) => unknown | Promise<unknown>

// Any property is a function that returns another such proxy: covers host APIs the test doesn't model.
const anything = (): any =>
  new Proxy(function () {}, {
    get: (_t, prop) => (prop === "then" ? undefined : anything()),
    apply: () => anything(),
  })

// ui.text(...) keeps its string; every other ui call keeps its children so the tree can be searched.
const uiProxy = new Proxy(
  {},
  {
    get: (_t, name: string) =>
      (...args: any[]) =>
        name === "text" ? { t: "text", text: String(args[0]) } : { t: name, args },
  },
)
mock.module("@opencode/ui", () => ({ default: uiProxy }))
mock.module("@opencode/plugin", () => ({ default: { defineWindow: (fn: any) => fn } }))

const texts = (node: any, out: string[] = []): string[] => {
  if (Array.isArray(node)) for (const n of node) texts(n, out)
  else if (node && typeof node === "object") {
    if (node.t === "text") out.push(node.text)
    else if (node.args) texts(node.args, out)
  }
  return out
}

const PID = "claude-work"
const SID = "ses_1"
const DIR = "D:/proj"

interface Host {
  calls: Call[]
  handlers: Record<string, Handler>
  emit(name: string, data: unknown): void
  now: number
  renderMenu(): string[]
  menuTree(): any
  pillTitle(): string | undefined
  pillLabel(): string | undefined
}

async function boot(handlers: Record<string, Handler>): Promise<Host> {
  const calls: Call[] = []
  const listeners: ((evt: any) => void)[] = []
  let pill: any
  const host: Host = {
    calls,
    handlers,
    now: 1_000_000,
    emit: (name, data) => listeners.forEach((l) => l({ type: `rpc.claude-multiuser.${name}`, data })),
    renderMenu: () => texts(pill.renderMenu({}, { sessionId: SID, directory: DIR })),
    menuTree: () => pill.renderMenu({}, { sessionId: SID, directory: DIR }),
    pillTitle: () => pill.show({ sessionId: SID, directory: DIR })?.title,
    pillLabel: () => pill.show({ sessionId: SID, directory: DIR })?.label,
  }
  const services: Record<string, any> = {
    Server: {
      RpcAsync: async (_id: string, method: string, input: Record<string, any>) => {
        calls.push({ method, input })
        const h = handlers[method]
        if (!h) return { ok: false, status: 500, json: { message: `no ${method}` } }
        try {
          return { ok: true, status: 200, json: { output: await h(input) } }
        } catch (err) {
          return { ok: false, status: 500, json: { message: String(err) } }
        }
      },
      RequestAsync: async () => ({ ok: false, status: 500, json: {} }),
      EncodeUri: encodeURIComponent,
      OnEvent: () => ({ Connect: (cb: any) => listeners.push(cb) }),
    },
    Composer: { Model: () => ({ providerId: PID, modelId: "sonnet" }), Directory: () => DIR, SetModel: () => {} },
    Sessions: { Routed: () => ({ id: SID, directory: DIR }), RoutedChanged: { Connect: () => {} } },
    Models: { Changed: { Connect: () => {} } },
    System: { Now: () => host.now },
  }
  const ctx = new Proxy(
    {
      GetService: (name: string) => services[name] ?? anything(),
      CreateSignal: () => {
        let v = 0
        return { Fire: () => v++, Version: () => v }
      },
      AddComposerPill: (opts: any) => {
        pill = opts
        return { Refresh: () => {} }
      },
      Disposing: { Connect: () => {} },
    } as Record<string, any>,
    { get: (t, p: string) => (p in t ? t[p] : anything()) },
  )
  const mod = await import(`../gui/init.ts?boot=${Math.random()}`)
  mod.default(ctx)
  await settle()
  return host
}

const settle = async () => {
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0))
}

const bucket = (id: string, label: string, usedPercent: number, resetLabel = "Dec 27, 5pm") => ({
  id,
  label,
  usedPercent,
  remainingPercent: 100 - usedPercent,
  resetLabel,
})
const usage = (fetchedAt: number, buckets: ReturnType<typeof bucket>[]) => ({
  profileId: PID,
  fetchedAt,
  buckets,
  activity: [],
  credentialExpiresAt: null,
  error: null,
})
const EMPTY_CACHE = usage(0, [])
const live = (at: number, session: number, week: number) => ({
  at,
  windows: [
    { name: "five_hour", usedPercent: session, resetsAt: 1, resetLabel: "Dec 26, 9pm" },
    { name: "seven_day", usedPercent: week, resetsAt: 2, resetLabel: "Jan 1, 8am" },
  ],
})

const baseHandlers = (): Record<string, Handler> => ({
  listProfiles: () => ({
    profiles: [{ id: PID, name: "Work", configDir: "x", autoCompactWindow: 400_000, auth: { status: "authenticated", accountEmail: null, subscriptionType: null, credentialExpiresAt: null, checkedAt: 1 } }],
  }),
  getState: () => ({ sessionID: SID, profileId: PID, profileName: "Work", mode: "auto", busy: false, connected: true, lastError: null }),
  getActivity: () => ({ items: [] }),
  getAuthStatus: () => ({ statuses: [] }),
  getChatDefaults: () => ({ codeMode: false, mode: "auto", remember: false }),
  getLiveQuota: () => ({ live: null }),
})

const usageCalls = (h: Host) => h.calls.filter((c) => c.method === "getUsage").map((c) => c.input)

describe("2.6 GUI quota card", () => {
  let handlers: Record<string, Handler>
  beforeEach(() => {
    handlers = baseHandlers()
  })

  test("opening the popover fetches quota instead of only reading an empty cache", async () => {
    handlers.getUsage = (input) => (input.cachedOnly ? EMPTY_CACHE : usage(5, [bucket("current-session", "Current session", 19)]))
    const h = await boot(handlers)
    h.pillTitle() // first sight of the pill: a cache read only, never `claude -p /usage`
    await settle()
    expect(usageCalls(h)).toEqual([{ profileId: PID, force: false, cachedOnly: true }])

    h.renderMenu() // the popover opens
    await settle()
    expect(usageCalls(h).at(-1)).toEqual({ profileId: PID, force: false, cachedOnly: false })
    const shown = h.renderMenu()
    expect(shown).toContain("Current session")
    expect(shown).toContain("19% used")
    expect(shown).not.toContain("No quota data available.")
  })

  test("while /usage hasn't answered, the card shows the pill's live limits, not a blank", async () => {
    handlers.getLiveQuota = () => ({ live: live(10, 42, 7) })
    let release!: () => void
    handlers.getUsage = (input) =>
      input.cachedOnly ? EMPTY_CACHE : new Promise((r) => (release = () => r(usage(20, [bucket("current-session", "Current session", 43)]))))
    const h = await boot(handlers)
    h.pillTitle()
    await settle()
    expect(h.pillTitle()).toContain("42% used")

    h.renderMenu()
    await settle()
    const pending = h.renderMenu()
    expect(pending).toContain("42% used")
    expect(pending).toContain("7% used")
    expect(pending).not.toContain("No quota data available.")
    expect(pending).not.toContain("Click Refresh to load quota.")

    release()
    await settle()
    expect(h.renderMenu()).toContain("43% used")
  })

  test("a failed fetch is reported in the card, next to the live limits", async () => {
    handlers.getLiveQuota = () => ({ live: live(10, 42, 7) })
    handlers.getUsage = (input) => {
      if (input.cachedOnly) return EMPTY_CACHE
      throw new Error("usage exploded")
    }
    const h = await boot(handlers)
    h.pillTitle()
    await settle()
    h.renderMenu()
    await settle()
    const shown = h.renderMenu().join("\n")
    expect(shown).toContain("42% used")
    expect(shown).toContain("usage exploded")
  })

  test("a new turn's numbers reach figures already shown, from the server cache only", async () => {
    let cached = usage(5, [bucket("current-session", "Current session", 19)])
    handlers.getUsage = (input) => (input.cachedOnly ? cached : usage(5, [bucket("current-session", "Current session", 19)]))
    const h = await boot(handlers)
    h.renderMenu()
    await settle()
    expect(h.renderMenu()).toContain("19% used")

    cached = usage(30, [bucket("current-session", "Current session", 55)])
    const before = usageCalls(h).length
    h.emit("usageChanged", { profileId: PID, live: live(30, 55, 8) })
    await settle()
    expect(usageCalls(h).slice(before)).toEqual([{ profileId: PID, force: false, cachedOnly: true }])
    expect(h.renderMenu()).toContain("55% used")
  })

  test("an older answer never replaces newer figures", async () => {
    let cached: ReturnType<typeof usage> = EMPTY_CACHE
    handlers.getUsage = (input) => (input.cachedOnly ? cached : usage(50, [bucket("current-session", "Current session", 60)]))
    const h = await boot(handlers)
    h.renderMenu()
    await settle()
    expect(h.renderMenu()).toContain("60% used")

    cached = usage(40, [bucket("current-session", "Current session", 10)])
    h.emit("usageChanged", { profileId: PID, live: live(40, 10, 1) })
    await settle()
    const shown = h.renderMenu()
    expect(shown).toContain("60% used")
    expect(shown).not.toContain("10% used")
  })

  test("Refresh forces a fetch", async () => {
    handlers.getUsage = () => usage(5, [bucket("current-session", "Current session", 19)])
    const h = await boot(handlers)
    h.renderMenu()
    await settle()
    const before = usageCalls(h).length
    // The node whose own text is "Refresh" and that can be pressed.
    const find = (node: any): any => {
      if (Array.isArray(node)) {
        for (const n of node) {
          const hit = find(n)
          if (hit) return hit
        }
        return undefined
      }
      if (!node || typeof node !== "object" || !node.args) return undefined
      const opts = node.args.find((a: any) => a && typeof a === "object" && !Array.isArray(a) && typeof a.onPress === "function")
      if (opts && JSON.stringify(texts(node.args)) === JSON.stringify(["Refresh"])) return opts
      return find(node.args)
    }
    const refresh = find(h.menuTree())
    expect(refresh).toBeDefined()
    refresh.onPress()
    await settle()
    expect(usageCalls(h).slice(before)).toEqual([{ profileId: PID, force: true, cachedOnly: false }])
  })

  test("newer reply limits win over an older /usage in both the card and the pill", async () => {
    handlers.getUsage = (input) =>
      input.cachedOnly
        ? EMPTY_CACHE
        : usage(5, [bucket("current-session", "Current session", 19), bucket("current-week-opus", "Current week (Opus)", 3)])
    const h = await boot(handlers)
    h.renderMenu()
    await settle()
    expect(h.renderMenu()).toContain("19% used")

    // The server's cache didn't pick the reply up (here: the cache read answers empty).
    h.emit("usageChanged", { profileId: PID, live: live(30, 64, 8) })
    await settle()
    const card = h.renderMenu()
    expect(card).toContain("64% used")
    expect(card).not.toContain("19% used")
    expect(card).toContain("3% used") // buckets the reply doesn't cover stay
    expect(h.pillTitle()).toContain("Current session: 64% used")
  })

  test("a late live-quota answer doesn't replace a newer reply's limits", async () => {
    let release!: () => void
    handlers.getLiveQuota = () => new Promise((r) => (release = () => r({ live: live(10, 11, 1) })))
    handlers.getUsage = () => EMPTY_CACHE
    const h = await boot(handlers)
    h.pillTitle()
    await settle()
    h.emit("usageChanged", { profileId: PID, live: live(30, 64, 8) })
    release()
    await settle()
    expect(h.pillTitle()).toContain("64% used")
    expect(h.pillTitle()).not.toContain("11% used")
  })

  test("an earlier request's late failure doesn't hide a later success", async () => {
    let fail!: () => void
    let n = 0
    handlers.getUsage = (input) => {
      if (input.cachedOnly) return EMPTY_CACHE
      n++
      if (n === 1) return new Promise((_r, reject) => (fail = () => reject(new Error("slow failure"))))
      return usage(20, [bucket("current-session", "Current session", 33)])
    }
    const h = await boot(handlers)
    h.renderMenu() // normal fetch, slow and doomed
    await settle()
    const refresh = (node: any): any => {
      if (Array.isArray(node)) {
        for (const x of node) {
          const hit = refresh(x)
          if (hit) return hit
        }
        return undefined
      }
      if (!node || typeof node !== "object" || !node.args) return undefined
      const opts = node.args.find((a: any) => a && typeof a === "object" && !Array.isArray(a) && typeof a.onPress === "function")
      if (opts && JSON.stringify(texts(node.args)) === JSON.stringify(["Refresh"])) return opts
      return refresh(node.args)
    }
    refresh(h.menuTree()).onPress() // forced fetch, answers first
    await settle()
    fail()
    await settle()
    const shown = h.renderMenu().join("\n")
    expect(shown).toContain("33% used")
    expect(shown).not.toContain("slow failure")
  })
})

describe("running agents and commands on the pill", () => {
  const item = (id: string, kind: string, label = "x") => ({ id, kind, label, startedAt: 1, tools: 0 })

  test("a first request that failed (plugins still loading) is made again", async () => {
    const handlers = baseHandlers()
    let asked = 0
    handlers.getActivity = () => {
      if (++asked === 1) throw new Error("not loaded yet")
      return { items: [item("a", "subagent"), item("b", "subagent")] }
    }
    const h = await boot(handlers)
    h.pillLabel()
    await settle()
    expect(h.pillLabel()).not.toContain("agents")
    await new Promise((r) => setTimeout(r, 1_600))
    await settle()
    expect(asked).toBe(2)
    expect(h.pillLabel()).toContain("2 agents")
  })

  test("an older answer doesn't replace a newer push", async () => {
    const handlers = baseHandlers()
    let release!: () => void
    handlers.getActivity = () => new Promise((r) => (release = () => r({ items: [] })))
    const h = await boot(handlers)
    h.pillLabel()
    await settle()
    h.emit("activityChanged", { profileId: PID, sessionID: SID, items: [item("a", "subagent")] })
    release()
    await settle()
    expect(h.pillLabel()).toContain("1 agent")
  })

  test("the popover's newer answer wins over the pill's older one, whichever comes first", async () => {
    const handlers = baseHandlers()
    const release: ((items: unknown[]) => void)[] = []
    handlers.getActivity = () => new Promise((r) => release.push((items) => r({ items })))
    const h = await boot(handlers)
    h.pillLabel()
    await settle()
    h.renderMenu()
    await settle()
    expect(release).toHaveLength(2)
    release[0]([])
    await settle()
    release[1]([item("a", "subagent")])
    await settle()
    expect(h.pillLabel()).toContain("1 agent")
  })

  test("agents and tasks are both counted; a workflow counts as its agents", async () => {
    const h = await boot(baseHandlers())
    const title = async (...items: ReturnType<typeof item>[]) => {
      h.emit("activityChanged", { profileId: PID, sessionID: SID, items })
      await settle()
      return h.pillLabel()
    }
    expect(await title(item("a", "subagent"), item("t", "task"))).toContain("2 running")
    expect(await title(item("a", "subagent"), item("b", "subagent"), item("w", "task", "Workflow"))).toContain("3 running")
    expect(await title(item("w:1", "subagent"), item("w:2", "subagent"), item("w", "task", "Workflow"))).toContain("2 agents")
    expect(await title(item("w", "task", "Workflow"))).toContain("1 task")
  })
})
