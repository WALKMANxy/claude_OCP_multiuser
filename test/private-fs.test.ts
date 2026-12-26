import { describe, expect, test } from "bun:test"
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createPrivateDir, isBlankFileText, writePrivateFile, writePrivateFileAtomic } from "../src/private-fs.js"

describe("private folders and files", () => {
  test("Windows: a new folder outside the user's profile drops inherited access", () => {
    const root = mkdtempSync(join(tmpdir(), "private-fs-"))
    const calls: any[] = []
    const exec = ((cmd: string, args: string[]) => calls.push([cmd, ...args])) as any
    createPrivateDir(join(root, "outside", "a"), { platform: "win32", home: "Z:\\nobody", exec })
    expect(calls).toHaveLength(1)
    expect(calls[0].slice(0, 5)).toEqual(["icacls", join(root, "outside", "a"), "/inheritance:r", "/grant:r", calls[0][4]])
    expect(calls[0][4]).toMatch(/:\(OI\)\(CI\)F$/)
    // Already there, or inside the profile folder: nothing to do.
    createPrivateDir(join(root, "outside", "a"), { platform: "win32", home: "Z:\\nobody", exec })
    createPrivateDir(join(root, "inside"), { platform: "win32", home: root, exec })
    expect(calls).toHaveLength(1)
    rmSync(root, { recursive: true, force: true })
  })

  test.skipIf(process.platform === "win32")("POSIX: folders 0700 and files 0600, also when they already existed", () => {
    const root = mkdtempSync(join(tmpdir(), "private-fs-"))
    const file = join(root, "f.json")
    writeFileSync(file, "{}", { mode: 0o644 })
    writePrivateFile(file, "{}")
    expect(statSync(file).mode & 0o777).toBe(0o600)
    createPrivateDir(join(root, "d"))
    expect(statSync(join(root, "d")).mode & 0o777).toBe(0o700)
    rmSync(root, { recursive: true, force: true })
  })
})

describe("atomic writes and blank files", () => {
  test("an atomic write replaces the file whole and leaves no temp file behind", () => {
    const root = mkdtempSync(join(tmpdir(), "private-fs-"))
    const file = join(root, "f.json")
    writeFileSync(file, Buffer.alloc(64))
    writePrivateFileAtomic(file, '{"a":"\u00e8"}')
    expect(readFileSync(file, "utf8")).toBe('{"a":"\u00e8"}')
    expect(readdirSync(root)).toEqual(["f.json"])
    rmSync(root, { recursive: true, force: true })
  })

  test("blank means nothing but whitespace or zero bytes", () => {
    expect(isBlankFileText("")).toBe(true)
    expect(isBlankFileText(" \r\n\t")).toBe(true)
    expect(isBlankFileText("\0".repeat(5550))).toBe(true)
    expect(isBlankFileText("\0\0{}")).toBe(false)
    expect(isBlankFileText("{not json")).toBe(false)
  })
})
