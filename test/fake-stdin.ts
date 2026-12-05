/**
 * Fake-process stdin for tests: the bridge sends the prompt over stdin (never argv). When the
 * prompt is written, it is put back into the recorded spawn arguments right after `-p`
 * (synchronously), so tests can keep reading `args[args.indexOf("-p") + 1]`.
 */
export function capturePrompt<P extends Record<string, any>>(proc: P, args?: string[]): P {
  let text = ""
  const add = (chunk: unknown) => {
    if (chunk == null || typeof chunk === "function") return
    text += typeof chunk === "string" ? chunk : Buffer.from(chunk as Uint8Array).toString("utf8")
  }
  ;(proc as any).stdin = {
    on() {
      return this
    },
    write(chunk: unknown) {
      add(chunk)
      return true
    },
    end(chunk?: unknown) {
      add(chunk)
      if (!args) return
      const i = args.indexOf("-p")
      if (i >= 0) args.splice(i + 1, 0, text)
    },
  }
  return proc
}
