import http from "node:http"
import crypto from "node:crypto"

/** OpenCode's internal Code Mode namespace (session moves, worktrees): never advertised to Claude. */
const UNSAFE_INTERNAL_SIGNATURE = /\bsession_move\b|tools\.opencode\./i

export function stripUnsafeInternalLines(text: string): string {
  return text
    .split(/\r?\n/)
    .filter((line) => !UNSAFE_INTERNAL_SIGNATURE.test(line))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

export interface McpToolDescriptor {
  readonly name: string
  readonly description: string
  readonly inputSchema: Record<string, any>
}

export interface McpCallToolResult {
  readonly content: ReadonlyArray<{ readonly type: "text"; readonly text: string }>
  readonly isError?: boolean
}

export interface McpRelayHandlers {
  readonly getTools: (sessionID: string) => McpToolDescriptor[]
  readonly callTool: (
    sessionID: string,
    toolName: string,
    args: unknown,
    signal: AbortSignal,
  ) => Promise<McpCallToolResult>
  /** Claude Code's PreToolUse HTTP hook for the session (POST /hook/<key>): the hook's JSON answer. */
  readonly preToolUse?: (sessionID: string, body: unknown) => Promise<Record<string, unknown>> | Record<string, unknown>
}

export function normalizeMcpInputSchema(schema: any): Record<string, any> {
  if (!schema || typeof schema !== "object") {
    return { type: "object", properties: {} }
  }
  const copy = { ...schema }
  if (!copy.type && copy.properties) {
    copy.type = "object"
  }
  if (copy.type === "object" && !copy.properties) {
    copy.properties = {}
  }
  delete copy.$schema
  return copy
}

/** The PreToolUse hook's answer when the plugin can't decide: the call doesn't run. */
const HOOK_DENIED: Record<string, unknown> = {
  hookSpecificOutput: {
    hookEventName: "PreToolUse",
    permissionDecision: "deny",
    permissionDecisionReason: "The OpenCode plugin couldn't check this call, so it didn't run.",
  },
}

/** Largest JSON-RPC request body the relay accepts (tool arguments can carry file contents). */
export const MAX_RELAY_BODY_BYTES = 8 * 1024 * 1024
/** How long the rest of a too-large request body is read and dropped before the connection closes. */
const OVERSIZED_DRAIN_MS = 5_000

function tokensMatch(given: string, expected: string): boolean {
  const a = Buffer.from(given, "utf8")
  const b = Buffer.from(expected, "utf8")
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

export class McpRelayServer {
  /** Per-session bearer tokens: a token only works for its own session and is revocable. */
  private readonly tokens = new Map<string, string>()
  /** tools/call requests in flight, by session and JSON-RPC id (for notifications/cancelled). */
  private readonly inFlight = new Map<string, AbortController>()
  private server?: http.Server
  private port = 0
  private started = false
  private generation = 0
  private startPromise?: Promise<void>
  /** The relay only ever listens on loopback (WSL agy reaches it through its stdio bridge). */
  private readonly host = "127.0.0.1"

  constructor(private readonly handlers: McpRelayHandlers) {}

  /** Bound host while started (the interface the relay listens on). */
  get boundHost(): string {
    return this.host
  }

  /** Invalidates a session's token (session reset, deleted, or no longer in Code Mode). */
  revokeSession(sessionID: string): void {
    this.tokens.delete(sessionID)
  }

  /** Invalidates every token whose key matches (e.g. all threads of a removed profile). */
  revokeWhere(match: (sessionID: string) => boolean): void {
    for (const key of [...this.tokens.keys()]) if (match(key)) this.tokens.delete(key)
  }

  private tokenFor(sessionID: string): string {
    let token = this.tokens.get(sessionID)
    if (!token) {
      token = crypto.randomBytes(24).toString("hex")
      this.tokens.set(sessionID, token)
    }
    return token
  }

  /** Bound port while started, else 0. */
  get boundPort(): number {
    return this.started ? this.port : 0
  }

  /** Starts the relay on loopback. Every request still needs its session's bearer token. */
  async start(): Promise<void> {
    if (this.started && this.port > 0) return
    if (this.startPromise) return this.startPromise

    const gen = ++this.generation
    const server = http.createServer((req, res) => {
      void this.handleHttp(req, res)
    })
    // Bound slow or abusive clients: headers and the request body must arrive promptly
    // (the response to a tool call may still take as long as the tool runs).
    server.headersTimeout = 15_000
    server.requestTimeout = 60_000
    server.maxConnections = 64
    this.server = server

    this.startPromise = new Promise<void>((resolve, reject) => {
      let settled = false
      const cleanup = () => {
        server.off("error", onError)
        server.off("close", onClose)
      }
      const onError = (err: Error) => {
        if (settled) return
        settled = true
        cleanup()
        this.startPromise = undefined
        if (this.server === server) {
          this.server = undefined
        }
        try {
          ;(server as any).closeAllConnections?.()
          server.close()
        } catch {}
        reject(err)
      }
      const onClose = () => {
        if (settled) return
        settled = true
        cleanup()
        this.startPromise = undefined
        if (this.server === server) {
          this.server = undefined
        }
        reject(new Error("McpRelayServer stopped during startup"))
      }
      server.once("error", onError)
      server.once("close", onClose)
      server.listen(0, this.host, () => {
        if (settled) return
        settled = true
        cleanup()
        this.startPromise = undefined

        if (this.generation !== gen) {
          if (this.server === server) {
            this.server = undefined
          }
          try {
            ;(server as any).closeAllConnections?.()
            server.close()
          } catch {}
          reject(new Error("McpRelayServer stopped during startup"))
          return
        }

        const addr = server.address()
        if (!addr || typeof addr === "string") {
          if (this.server === server) {
            this.server = undefined
          }
          try {
            ;(server as any).closeAllConnections?.()
            server.close()
          } catch {}
          reject(new Error("McpRelayServer failed to bind an ephemeral TCP port"))
          return
        }

        this.port = addr.port
        this.started = true
        resolve()
      })
    })
    return this.startPromise
  }

  urlForSession(sessionID: string): string {
    if (!this.started || !this.port) {
      throw new Error("McpRelayServer has not started")
    }
    return `http://${this.host}:${this.port}/mcp/${encodeURIComponent(sessionID)}`
  }

  /** Where the session's Claude Code sends its PreToolUse hook (same token as its MCP endpoint). */
  hookUrlForSession(sessionID: string): string {
    if (!this.started || !this.port) {
      throw new Error("McpRelayServer has not started")
    }
    return `http://${this.host}:${this.port}/hook/${encodeURIComponent(sessionID)}`
  }

  authHeaders(sessionID: string): ReadonlyArray<{ readonly name: string; readonly value: string }> {
    return [{ name: "Authorization", value: `Bearer ${this.tokenFor(sessionID)}` }]
  }

  async stop(): Promise<void> {
    this.generation++
    const server = this.server
    this.started = false
    this.port = 0
    this.startPromise = undefined
    this.server = undefined
    if (!server) return

    try {
      ;(server as any).closeIdleConnections?.()
      ;(server as any).closeAllConnections?.()
    } catch {}

    await new Promise<void>((resolve) => {
      let done = false
      const finish = () => {
        if (done) return
        done = true
        clearTimeout(timer)
        resolve()
      }
      const timer = setTimeout(finish, 1_500)
      timer.unref?.()
      try {
        server.close(() => finish())
      } catch {
        finish()
      }
    })
  }

  private async handleHttp(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    try {
      // Only requests addressed to the bound endpoint (no DNS-rebinding style Host values).
      const hostHeader = String(req.headers["host"] ?? "")
      const allowedHosts = new Set([`${this.host}:${this.port}`])
      if (this.host === "127.0.0.1") allowedHosts.add(`localhost:${this.port}`)
      if (!allowedHosts.has(hostHeader)) {
        res.writeHead(421, { "Content-Type": "application/json" })
        res.end(JSON.stringify({ error: "Misdirected request" }))
        return
      }

      const rawUrl = req.url ?? "/"
      const pathname = new URL(rawUrl, "http://127.0.0.1").pathname
      const match = /^\/(mcp|hook)\/([^/]+)$/.exec(pathname)
      const isHook = match?.[1] === "hook"
      let sessionID = ""
      try {
        sessionID = match ? decodeURIComponent(match[2]) : ""
      } catch {}
      const expected = sessionID ? this.tokens.get(sessionID) : undefined
      const auth = String(req.headers["authorization"] ?? "")
      if (!expected || !tokensMatch(auth, `Bearer ${expected}`)) {
        res.writeHead(401, { "Content-Type": "application/json" })
        res.end(JSON.stringify({ error: "Unauthorized" }))
        return
      }

      if (req.method === "DELETE" || req.method === "GET") {
        // Session teardown / unsupported SSE GET -> 200/405 clean response
        res.writeHead(req.method === "DELETE" ? 200 : 405, { "Content-Type": "application/json" })
        res.end("{}")
        return
      }

      if (req.method !== "POST") {
        res.writeHead(405, { "Content-Type": "application/json" })
        res.end(JSON.stringify({ error: "Method not allowed" }))
        return
      }

      // Too large: answer 413 at once, then read and drop the rest for a moment before closing.
      // Closing while the client still sends resets the connection, and on Windows the client
      // then gets the reset instead of the 413. A client that keeps sending is cut off.
      const tooLarge = () => {
        // Not "Connection: close": Node would then close the socket as soon as the reply is out.
        res.writeHead(413, { "Content-Type": "application/json" })
        res.end(JSON.stringify({ error: "Request body too large" }))
        const cutOff = setTimeout(() => req.destroy(), OVERSIZED_DRAIN_MS)
        cutOff.unref?.()
        req.once("end", () => clearTimeout(cutOff))
        req.once("close", () => clearTimeout(cutOff))
      }
      const declared = Number(req.headers["content-length"] ?? 0)
      if (declared > MAX_RELAY_BODY_BYTES) {
        tooLarge()
        req.resume()
        return
      }
      const chunks: Buffer[] = []
      let received = 0
      let rejected = false
      for await (const chunk of req) {
        // Leaving the loop early would destroy the request: keep reading, and drop the rest.
        if (rejected) continue
        const buf = typeof chunk === "string" ? Buffer.from(chunk) : chunk
        received += buf.byteLength
        if (received > MAX_RELAY_BODY_BYTES) {
          rejected = true
          chunks.length = 0
          tooLarge()
          continue
        }
        chunks.push(buf)
      }
      if (rejected) return
      // The token may have been revoked while the body was arriving: check again.
      const stillValid = this.tokens.get(sessionID)
      if (!stillValid || !tokensMatch(auth, `Bearer ${stillValid}`)) {
        res.writeHead(401, { "Content-Type": "application/json" })
        res.end(JSON.stringify({ error: "Unauthorized" }))
        return
      }
      const rawBody = Buffer.concat(chunks).toString("utf8")
      if (isHook) {
        let body: unknown
        try {
          body = JSON.parse(rawBody)
        } catch {
          body = undefined
        }
        // Claude Code lets a call run when its hook fails: a failure here denies it instead.
        let answer: Record<string, unknown> = HOOK_DENIED
        try {
          if (this.handlers.preToolUse) answer = await this.handlers.preToolUse(sessionID, body)
        } catch {
          answer = HOOK_DENIED
        }
        const payload = Buffer.from(JSON.stringify(answer ?? {}), "utf8")
        res.writeHead(200, { "Content-Type": "application/json", "Content-Length": String(payload.byteLength) })
        res.end(payload)
        return
      }
      let msg: any
      try {
        msg = JSON.parse(rawBody)
      } catch {
        res.writeHead(400, { "Content-Type": "application/json" })
        res.end(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }))
        return
      }

      const id = msg.id
      const method = String(msg.method ?? "")
      const params = msg.params ?? {}

      // Notification
      if (id === undefined || id === null) {
        if (method === "notifications/cancelled") {
          // The client gave up on a request: abort that tool call.
          this.inFlight.get(`${sessionID}\0${JSON.stringify(params.requestId ?? null)}`)?.abort()
        }
        res.writeHead(202)
        res.end()
        return
      }

      let result: any
      if (method === "server/discover" || method === "ping") {
        result = {}
      } else if (method === "initialize") {
        result = {
          protocolVersion: params.protocolVersion ?? "2025-03-26",
          capabilities: { tools: { listChanged: true } },
          serverInfo: {
            name: "opencode-relay",
            title: "OpenCode Code Mode & Tool Relay",
            version: "0.2.2",
          },
          instructions:
            "OpenCode tools for Claude Code: `subagent` runs a real OpenCode subagent (agents such as `explore`, `general`, `build`, `plan`; optional `model` as `<provider>/<modelID>`), `question` asks the user through OpenCode, and `execute` runs JavaScript in OpenCode Code Mode (`tools.<namespace>.<tool>(...)`, `search(...)`).",
        }
      } else if (method === "tools/list") {
        const tools = this.handlers.getTools(sessionID).map((t) => ({
          name: t.name,
          description: stripUnsafeInternalLines(t.description || "") || `Tool: ${t.name}`,
          inputSchema: normalizeMcpInputSchema(t.inputSchema),
        }))
        result = { tools }
      } else if (method === "tools/call") {
        const ac = new AbortController()
        const inFlightKey = `${sessionID}\0${JSON.stringify(id)}`
        this.inFlight.set(inFlightKey, ac)
        const onClose = () => {
          if (!res.writableFinished) ac.abort()
        }
        res.on("close", onClose)
        try {
          result = await this.handlers.callTool(
            sessionID,
            String(params.name ?? ""),
            params.arguments ?? {},
            ac.signal,
          )
        } finally {
          res.off("close", onClose)
          if (this.inFlight.get(inFlightKey) === ac) this.inFlight.delete(inFlightKey)
        }
      } else {
        this.sendJsonRpc(res, {
          jsonrpc: "2.0",
          id,
          error: { code: -32601, message: `Method not found: ${method}` },
        })
        return
      }

      if (!res.writableEnded) {
        this.sendJsonRpc(res, { jsonrpc: "2.0", id, result })
      }
    } catch (err) {
      if (!res.headersSent) {
        res.writeHead(500, { "Content-Type": "application/json" })
      }
      if (!res.writableEnded) {
        res.end(
          JSON.stringify({
            jsonrpc: "2.0",
            id: null,
            error: {
              code: -32603,
              message: err instanceof Error ? err.message : String(err),
            },
          }),
        )
      }
    }
  }

  private sendJsonRpc(res: http.ServerResponse, payload: unknown): void {
    const body = Buffer.from(JSON.stringify(payload), "utf8")
    res.writeHead(200, {
      "Content-Type": "application/json",
      "Content-Length": String(body.byteLength),
    })
    res.end(body)
  }
}
