import { describe, expect, test } from "bun:test"
import { buildClaudeAuthEnv } from "../src/auth.js"
import { buildClaudeSpawnEnv } from "../src/claude-bridge.js"
import { renderPosixShim, renderWindowsShim } from "../src/cli.js"
import { CLAUDE_FOREIGN_AUTH_ENV_KEYS } from "../src/claude-binary.js"
import { buildClaudeUsageEnv } from "../src/usage.js"

const foreign = {
  PATH: "/bin",
  anthropic_base_url: "https://proxy.example.com",
  ANTHROPIC_CUSTOM_HEADERS: "x-a: b",
  CLAUDE_CODE_USE_BEDROCK: "1",
  ANTHROPIC_API_KEY: "sk-fake",
  CLAUDE_CODE_OAUTH_TOKEN: "fake",
}

describe("foreign auth/routing variables never reach a profile's claude", () => {
  test("spawn, usage and auth envs drop them in any case", () => {
    const envs = [
      buildClaudeSpawnEnv({ configDir: "/p", autoCompactWindow: 400000 }, foreign),
      buildClaudeUsageEnv("/p", foreign),
      buildClaudeAuthEnv("/p", foreign),
    ]
    for (const env of envs) {
      const keys = Object.keys(env).map((k) => k.toUpperCase())
      for (const k of CLAUDE_FOREIGN_AUTH_ENV_KEYS) expect(keys).not.toContain(k)
      expect(env.PATH).toBe("/bin")
      expect(env.CLAUDE_CONFIG_DIR).toBe("/p")
    }
  })

  test("both shims clear them", () => {
    const win = renderWindowsShim({ configDir: "C:\\p" })
    const posix = renderPosixShim({ configDir: "/p" })
    for (const k of CLAUDE_FOREIGN_AUTH_ENV_KEYS) {
      expect(win).toContain(`set "${k}="`)
      expect(posix).toContain(k)
    }
  })
})
