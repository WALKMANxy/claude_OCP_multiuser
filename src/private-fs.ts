import { execFileSync } from "node:child_process"
import { chmodSync, existsSync, mkdirSync, writeFileSync } from "node:fs"
import { homedir, userInfo } from "node:os"
import { relative, resolve, isAbsolute } from "node:path"

/**
 * Creates `dir` readable only by the current user. POSIX: mode 0700. Windows: folders inside the
 * user's profile folder are already private; elsewhere (a profile on another drive, where
 * Authenticated Users usually inherit modify rights), a newly created folder drops inherited
 * access and grants only the current user. Best effort: a failure never breaks a turn.
 */
export function createPrivateDir(
  dir: string,
  opts: { platform?: NodeJS.Platform; home?: string; exec?: typeof execFileSync } = {},
): void {
  const platform = opts.platform ?? process.platform
  const existed = existsSync(dir)
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  if (platform !== "win32") {
    try {
      chmodSync(dir, 0o700)
    } catch {}
    return
  }
  if (existed || isInside(opts.home ?? homedir(), dir)) return
  const user = windowsAccount()
  if (!user) return
  try {
    ;(opts.exec ?? execFileSync)("icacls", [dir, "/inheritance:r", "/grant:r", `${user}:(OI)(CI)F`], {
      stdio: "ignore",
      windowsHide: true,
      timeout: 10_000,
    })
  } catch {}
}

/** Writes a file readable only by the current user (also tightening an existing file on POSIX). */
export function writePrivateFile(path: string, text: string, platform: NodeJS.Platform = process.platform): void {
  writeFileSync(path, text, { encoding: "utf8", mode: 0o600 })
  if (platform !== "win32") {
    try {
      chmodSync(path, 0o600)
    } catch {}
  }
}

function isInside(parent: string, child: string): boolean {
  const rel = relative(resolve(parent).toLowerCase(), resolve(child).toLowerCase())
  return rel === "" || (!!rel && !rel.startsWith("..") && !isAbsolute(rel))
}

function windowsAccount(): string | null {
  try {
    // icacls runs without a shell (execFile), so spaces and non-ASCII letters are fine; only
    // characters that can't be in an account name, or would change the grant syntax, are refused.
    const bad = /[\u0000-\u001f":\\/*?<>|]/
    const name = userInfo().username
    if (!name || bad.test(name)) return null
    const domain = process.env.USERDOMAIN
    return domain && !bad.test(domain) ? `${domain}\\${name}` : name
  } catch {
    return null
  }
}
