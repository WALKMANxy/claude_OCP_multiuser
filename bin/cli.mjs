#!/usr/bin/env node
import { existsSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const binDir = dirname(fileURLToPath(import.meta.url))
const distCliPath = resolve(binDir, "../dist/cli.mjs")

if (!existsSync(distCliPath)) {
  process.stderr.write(
    "claude-multiuser CLI bundle is missing (dist/cli.mjs not found).\n" +
      "Run `npm run build` in the claude-opencode-multiuser package directory and try again.\n",
  )
  process.exitCode = 1
} else {
  try {
    const { runCli } = await import(pathToFileURL(distCliPath).href)
    const exitCode = await runCli(process.argv.slice(2))
    if (typeof exitCode === "number" && exitCode !== 0) {
      process.exitCode = exitCode
    }
  } catch (err) {
    const msg = err instanceof Error ? err.stack || err.message : String(err)
    process.stderr.write(`claude-multiuser failed: ${msg}\n`)
    process.exitCode = 1
  }
}
