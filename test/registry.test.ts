import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, parse } from "node:path"
import {
  DEFAULT_AUTO_COMPACT_WINDOW,
  RESERVED_PROFILE_SLUGS,
  addProfileToRegistry,
  assertSafeToDeleteConfigDir,
  deriveDefaultConfigDir,
  ensureSecureProfileDir,
  readRegistry,
  removeProfileFromRegistry,
  resolveEffectiveProfiles,
  resolveRegistryPath,
  suggestProfileSlug,
  toPortableConfigDir,
  validateProfileConfigDir,
  validateProfileSlug,
  writeRegistryAtomic,
} from "../src/registry.js"

let tempRoot: string
let prevOpenCodeConfigDir: string | undefined
let prevXdgConfigHome: string | undefined

beforeEach(() => {
  tempRoot = mkdtempSync(join(tmpdir(), "claude-multiuser-reg-"))
  prevOpenCodeConfigDir = process.env.OPENCODE_CONFIG_DIR
  prevXdgConfigHome = process.env.XDG_CONFIG_HOME
})

afterEach(() => {
  if (prevOpenCodeConfigDir === undefined) delete process.env.OPENCODE_CONFIG_DIR
  else process.env.OPENCODE_CONFIG_DIR = prevOpenCodeConfigDir
  if (prevXdgConfigHome === undefined) delete process.env.XDG_CONFIG_HOME
  else process.env.XDG_CONFIG_HOME = prevXdgConfigHome
  rmSync(tempRoot, { recursive: true, force: true })
})

describe("resolveRegistryPath", () => {
  test("follows precedence: registryPath > OPENCODE_CONFIG_DIR > absolute XDG_CONFIG_HOME > default", () => {
    const xdgDir = join(tempRoot, "xdg")
    const customOpenCodeDir = join(tempRoot, "custom-opencode")
    const explicitFile = join(tempRoot, "explicit", "reg.json")

    expect(
      resolveRegistryPath({
        homeDir: tempRoot,
        env: { OPENCODE_CONFIG_DIR: customOpenCodeDir, XDG_CONFIG_HOME: xdgDir },
        registryPath: explicitFile,
      }),
    ).toBe(explicitFile)

    expect(
      resolveRegistryPath({
        homeDir: tempRoot,
        env: { OPENCODE_CONFIG_DIR: customOpenCodeDir, XDG_CONFIG_HOME: xdgDir },
      }),
    ).toBe(join(customOpenCodeDir, "claude-multiuser.json"))

    expect(
      resolveRegistryPath({
        homeDir: tempRoot,
        env: { XDG_CONFIG_HOME: xdgDir },
      }),
    ).toBe(join(xdgDir, "opencode", "claude-multiuser.json"))

    expect(
      resolveRegistryPath({
        homeDir: tempRoot,
        env: {},
      }),
    ).toBe(join(tempRoot, ".config", "opencode", "claude-multiuser.json"))
  })

  test("ignores relative XDG_CONFIG_HOME and isolates homeDir when env is omitted", () => {
    process.env.OPENCODE_CONFIG_DIR = join(tempRoot, "host-opencode-dir")
    process.env.XDG_CONFIG_HOME = join(tempRoot, "host-xdg")

    // homeDir without env ignores host OPENCODE_CONFIG_DIR / XDG_CONFIG_HOME
    expect(resolveRegistryPath({ homeDir: tempRoot })).toBe(
      join(tempRoot, ".config", "opencode", "claude-multiuser.json"),
    )

    // Relative XDG_CONFIG_HOME is ignored per XDG spec
    expect(
      resolveRegistryPath({
        homeDir: tempRoot,
        env: { XDG_CONFIG_HOME: "relative/xdg" },
      }),
    ).toBe(join(tempRoot, ".config", "opencode", "claude-multiuser.json"))

    expect(
      resolveRegistryPath({
        homeDir: tempRoot,
        env: { XDG_CONFIG_HOME: "~/.xdg" },
      }),
    ).toBe(join(tempRoot, ".config", "opencode", "claude-multiuser.json"))
  })
})

describe("suggestProfileSlug & validateProfileSlug", () => {
  test("suggests claudeN for numeric Claude names and claude-<slug> for others", () => {
    expect(suggestProfileSlug("Claude 2")).toBe("claude2")
    expect(suggestProfileSlug("claude 3")).toBe("claude3")
    expect(suggestProfileSlug("Work")).toBe("claude-work")
    expect(suggestProfileSlug("Client B")).toBe("claude-client-b")
    expect(suggestProfileSlug("Claude Work")).toBe("claude-work")
    expect(suggestProfileSlug("Claude")).toBe("claude-profile")
    expect(suggestProfileSlug("Claude Agent")).toBe("claude-agent-profile")
    expect(suggestProfileSlug("123 Team")).toBe("claude-123-team")
    expect(suggestProfileSlug("A".repeat(80)).length).toBeLessThanOrEqual(48)
  })

  test("validates slug syntax, length 2..48, and rejects reserved provider IDs case-insensitively", () => {
    expect(validateProfileSlug("claude1")).toEqual({ ok: true, id: "claude1" })
    expect(validateProfileSlug("claude-work-2")).toEqual({ ok: true, id: "claude-work-2" })
    expect(validateProfileSlug("a1")).toEqual({ ok: true, id: "a1" })
    expect(validateProfileSlug("a".repeat(48))).toEqual({ ok: true, id: "a".repeat(48) })

    expect(validateProfileSlug("a").ok).toBe(false)
    expect(validateProfileSlug("a".repeat(49)).ok).toBe(false)
    expect(validateProfileSlug("Work").ok).toBe(false)
    expect(validateProfileSlug("2work").ok).toBe(false)
    expect(validateProfileSlug("work_2").ok).toBe(false)
    expect(validateProfileSlug("work--2").ok).toBe(false)
    expect(validateProfileSlug("-work").ok).toBe(false)
    expect(validateProfileSlug("work-").ok).toBe(false)

    for (const reserved of RESERVED_PROFILE_SLUGS) {
      expect(validateProfileSlug(reserved).ok).toBe(false)
      expect(validateProfileSlug(reserved.toUpperCase()).ok).toBe(false)
    }
  })
})

describe("deriveDefaultConfigDir", () => {
  test("derives ~/.claudeN, ~/.claude-<slug>, and ~/.claude-<id>", () => {
    expect(deriveDefaultConfigDir("claude1", tempRoot)).toBe(join(tempRoot, ".claude1"))
    expect(deriveDefaultConfigDir("claude12", tempRoot)).toBe(join(tempRoot, ".claude12"))
    expect(deriveDefaultConfigDir("claude-work", tempRoot)).toBe(join(tempRoot, ".claude-work"))
    expect(deriveDefaultConfigDir("work", tempRoot)).toBe(join(tempRoot, ".claude-work"))
  })
})

describe("validateProfileConfigDir & assertSafeToDeleteConfigDir", () => {
  test("rejects ~/.claude, homeDir, root, tmpdir(), OpenCode dir, files, and overlaps", () => {
    const regPath = resolveRegistryPath({ homeDir: tempRoot })
    const rootPath = parse(tempRoot).root

    expect(validateProfileConfigDir("~/.claude", { homeDir: tempRoot, registryPath: regPath }).ok).toBe(false)
    expect(validateProfileConfigDir("~/.claude/nested", { homeDir: tempRoot, registryPath: regPath }).ok).toBe(false)
    expect(validateProfileConfigDir("~", { homeDir: tempRoot, registryPath: regPath }).ok).toBe(false)
    expect(validateProfileConfigDir(tempRoot, { homeDir: tempRoot, registryPath: regPath }).ok).toBe(false)
    expect(validateProfileConfigDir(rootPath, { homeDir: tempRoot, registryPath: regPath }).ok).toBe(false)
    expect(validateProfileConfigDir(tmpdir(), { homeDir: tempRoot, registryPath: regPath }).ok).toBe(false)
    expect(validateProfileConfigDir(dirname(regPath), { homeDir: tempRoot, registryPath: regPath }).ok).toBe(false)
    expect(
      validateProfileConfigDir(join(tempRoot, ".config"), { homeDir: tempRoot, registryPath: regPath }).ok,
    ).toBe(false)

    // Existing regular file
    const filePath = join(tempRoot, ".claude-file")
    writeFileSync(filePath, "not-a-dir", "utf8")
    expect(validateProfileConfigDir(filePath, { homeDir: tempRoot, registryPath: regPath }).ok).toBe(false)

    // Overlapping parent/child with existing profiles
    const existingDirs = [{ id: "claude-work", configDir: join(tempRoot, ".claude-work") }]
    expect(
      validateProfileConfigDir(join(tempRoot, ".claude-work", "sub"), {
        homeDir: tempRoot,
        registryPath: regPath,
        existingDirs,
      }).ok,
    ).toBe(false)
    expect(
      validateProfileConfigDir(join(tempRoot, ".claude-work"), {
        homeDir: tempRoot,
        registryPath: regPath,
        existingDirs,
        selfId: "claude-work",
      }),
    ).toEqual({ ok: true, configDir: join(tempRoot, ".claude-work") })

    // Case-insensitive collision on win32 and darwin, distinct on linux
    expect(
      validateProfileConfigDir(join(tempRoot, ".CLAUDE-WORK"), {
        homeDir: tempRoot,
        registryPath: regPath,
        existingDirs,
        platform: "win32",
      }).ok,
    ).toBe(false)
    expect(
      validateProfileConfigDir(join(tempRoot, ".CLAUDE-WORK"), {
        homeDir: tempRoot,
        registryPath: regPath,
        existingDirs,
        platform: "darwin",
      }).ok,
    ).toBe(false)
    if (process.platform === "linux") {
      expect(
        validateProfileConfigDir(join(tempRoot, ".CLAUDE-WORK"), {
          homeDir: tempRoot,
          registryPath: regPath,
          existingDirs,
          platform: "linux",
        }).ok,
      ).toBe(true)
    }
  })

  test("rejects symlinks targeting ~/.claude when symlinks are supported", () => {
    const claudeZero = join(tempRoot, ".claude")
    mkdirSync(claudeZero, { recursive: true })
    const linkPath = join(tempRoot, ".claude-link")
    try {
      symlinkSync(claudeZero, linkPath, "dir")
    } catch {
      return
    }
    expect(validateProfileConfigDir(linkPath, { homeDir: tempRoot }).ok).toBe(false)
    expect(() => assertSafeToDeleteConfigDir(linkPath, { homeDir: tempRoot })).toThrow()
  })

  test("assertSafeToDeleteConfigDir refuses protected paths and allows valid profile dir", () => {
    const regPath = resolveRegistryPath({ homeDir: tempRoot })
    expect(() => assertSafeToDeleteConfigDir(join(tempRoot, ".claude"), { homeDir: tempRoot })).toThrow()
    expect(() => assertSafeToDeleteConfigDir(tempRoot, { homeDir: tempRoot })).toThrow()
    expect(() => assertSafeToDeleteConfigDir(tmpdir(), { homeDir: tempRoot })).toThrow()
    expect(() => assertSafeToDeleteConfigDir(dirname(regPath), { homeDir: tempRoot })).toThrow()

    const safeProfile = join(tempRoot, ".claude-work")
    mkdirSync(safeProfile, { recursive: true })
    expect(assertSafeToDeleteConfigDir(safeProfile, { homeDir: tempRoot })).toBe(safeProfile)
  })
})

describe("readRegistry, writeRegistryAtomic, ensureSecureProfileDir", () => {
  test("reads empty default when missing, throws on corrupt JSON, writes atomically and concurrently", async () => {
    const regPath = resolveRegistryPath({ homeDir: tempRoot })
    expect(readRegistry(regPath)).toEqual({ version: 1, profiles: [], disabledIds: [] })

    await Promise.all([
      writeRegistryAtomic(regPath, {
        version: 1,
        profiles: [{ id: "claude-a", name: "A", configDir: "~/.claude-a" }],
        disabledIds: [],
      }),
      writeRegistryAtomic(regPath, {
        version: 1,
        profiles: [{ id: "claude-b", name: "B", configDir: "~/.claude-b" }],
        disabledIds: ["claude1"],
      }),
    ])

    const loaded = readRegistry(regPath)
    expect(loaded.version).toBe(1)
    expect(loaded.profiles).toHaveLength(1)
    expect(["claude-a", "claude-b"]).toContain(loaded.profiles[0]!.id)

    // No stray .tmp or .lock files left behind
    const siblingFiles = readdirSync(dirname(regPath))
    expect(siblingFiles).toEqual(["claude-multiuser.json"])

    if (process.platform !== "win32") {
      expect(statSync(regPath).mode & 0o777).toBe(0o600)
    }

    const dirPath = join(tempRoot, ".claude-secure")
    ensureSecureProfileDir(dirPath)
    expect(existsSync(dirPath)).toBe(true)
    if (process.platform !== "win32") {
      expect(statSync(dirPath).mode & 0o777).toBe(0o700)
    }

    writeFileSync(regPath, "{not-valid-json", "utf8")
    expect(() => readRegistry(regPath)).toThrow()
  })
})

describe("resolveEffectiveProfiles 3-tier merge", () => {
  test("synthesizes default claude1 on fresh install when none exist", () => {
    const res = resolveEffectiveProfiles({ homeDir: tempRoot })
    expect(res.profiles).toEqual([
      {
        id: "claude1",
        name: "Claude 1",
        configDir: join(tempRoot, ".claude1"),
        autoCompactWindow: DEFAULT_AUTO_COMPACT_WINDOW,
      },
    ])
    expect(res.metadataById).toEqual({
      claude1: { source: "default", removable: true },
    })
  })

  test("merges opencode.jsonc options > claude-multiuser.json > ~/.claudeN discovery respecting disabledIds", async () => {
    mkdirSync(join(tempRoot, ".claude")) // always ignored
    mkdirSync(join(tempRoot, ".claude1"))
    mkdirSync(join(tempRoot, ".claude2"))
    mkdirSync(join(tempRoot, ".claude10"))
    writeFileSync(join(tempRoot, ".claude3"), "file-not-dir", "utf8")

    const regPath = resolveRegistryPath({ homeDir: tempRoot })
    await writeRegistryAtomic(regPath, {
      version: 1,
      profiles: [
        {
          id: "claude2",
          name: "Custom Claude Two",
          configDir: "~/.claude2",
          autoCompactWindow: 250_000,
        },
        {
          id: "claude-work",
          name: "Work",
          configDir: "~/.claude-work",
        },
      ],
      disabledIds: ["claude10"],
    })

    // Without optionProfiles: Tier 2 + Tier 3 (excluding disabled claude10)
    const mergedNoConfig = resolveEffectiveProfiles({ homeDir: tempRoot })
    expect(mergedNoConfig.profiles.map((p) => p.id)).toEqual(["claude2", "claude-work", "claude1"])
    expect(mergedNoConfig.profiles[0]?.name).toBe("Custom Claude Two")
    expect(mergedNoConfig.profiles[0]?.autoCompactWindow).toBe(250_000)
    expect(mergedNoConfig.metadataById).toEqual({
      claude2: { source: "custom", removable: true },
      "claude-work": { source: "custom", removable: true },
      claude1: { source: "discovered", removable: true },
    })

    // With optionProfiles: Tier 1 overrides Tier 2 and suppresses Tier 3 auto-discovery
    const mergedWithConfig = resolveEffectiveProfiles({
      homeDir: tempRoot,
      optionProfiles: [
        { id: "claude2", name: "Pinned Two", configDir: "~/.claude2-pinned", autoCompactWindow: 300_000 },
      ],
    })
    expect(mergedWithConfig.profiles.map((p) => p.id)).toEqual(["claude2", "claude-work"])
    expect(mergedWithConfig.profiles[0]).toEqual({
      id: "claude2",
      name: "Pinned Two",
      configDir: join(tempRoot, ".claude2-pinned"),
      autoCompactWindow: 300_000,
    })
    expect(mergedWithConfig.metadataById).toEqual({
      claude2: { source: "config", removable: false },
      "claude-work": { source: "custom", removable: true },
    })
  })
})

describe("addProfileToRegistry & removeProfileFromRegistry", () => {
  test("adds custom profile portably, rejects duplicates, and handles safe removal + disabledIds", async () => {
    mkdirSync(join(tempRoot, ".claude"))
    mkdirSync(join(tempRoot, ".claude2"))

    expect(toPortableConfigDir(join(tempRoot, ".claude-work"), tempRoot)).toBe("~/.claude-work")

    const added = await addProfileToRegistry({
      homeDir: tempRoot,
      name: "Work",
      autoCompactWindow: 320_000,
    })
    expect(added.profile).toEqual({
      id: "claude-work",
      name: "Work",
      configDir: join(tempRoot, ".claude-work"),
      autoCompactWindow: 320_000,
    })
    expect(existsSync(join(tempRoot, ".claude-work"))).toBe(true)

    const persisted = JSON.parse(readFileSync(added.registryPath, "utf8"))
    expect(persisted.profiles[0].configDir).toBe("~/.claude-work")

    // Duplicate ID rejected
    await expect(
      addProfileToRegistry({
        homeDir: tempRoot,
        name: "Work Again",
        id: "claude-work",
      }),
    ).rejects.toThrow()

    // Removing auto-discovered ~/.claude2 without deleteConfigDir preserves folder and records disabledIds
    const removedAuto = await removeProfileFromRegistry({
      homeDir: tempRoot,
      profileId: "claude2",
      deleteConfigDir: false,
    })
    expect(removedAuto.deletedConfigDir).toBe(false)
    expect(removedAuto.disabledAutoDiscovery).toBe(true)
    expect(existsSync(join(tempRoot, ".claude2"))).toBe(true)
    expect(removedAuto.registry.disabledIds).toContain("claude2")

    const afterAutoRemove = resolveEffectiveProfiles({ homeDir: tempRoot })
    expect(afterAutoRemove.profiles.map((p) => p.id)).toEqual(["claude-work"])

    // Re-adding previously disabled auto-discovered slot clears disabledIds
    const reAdded = await addProfileToRegistry({
      homeDir: tempRoot,
      name: "Claude 2",
    })
    expect(reAdded.profile.id).toBe("claude2")
    expect(reAdded.registry.disabledIds).not.toContain("claude2")

    // Removing custom profile with deleteConfigDir: true removes folder safely
    const removedCustom = await removeProfileFromRegistry({
      homeDir: tempRoot,
      profileId: "claude-work",
      deleteConfigDir: true,
    })
    expect(removedCustom.deletedConfigDir).toBe(true)
    expect(existsSync(join(tempRoot, ".claude-work"))).toBe(false)
    expect(existsSync(join(tempRoot, ".claude"))).toBe(true)

    // Config-sourced profile cannot be removed
    await expect(
      removeProfileFromRegistry({
        homeDir: tempRoot,
        profileId: "pinned",
        optionProfiles: [{ id: "pinned", name: "Pinned", configDir: "~/.claude-pinned" }],
      }),
    ).rejects.toThrow()
  })
})
