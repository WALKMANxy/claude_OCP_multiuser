import * as childProcess from "node:child_process";
import { execFileSync } from "node:child_process";
import { readFileSync, statSync, existsSync, mkdirSync, chmodSync, readdirSync, lstatSync, realpathSync, unlinkSync, rmSync, openSync, constants, writeSync, closeSync, fsyncSync, renameSync, writeFileSync } from "node:fs";
import { homedir, userInfo, tmpdir } from "node:os";
import { win32, posix, relative, resolve, isAbsolute, join, normalize, dirname, parse, basename } from "node:path";
import * as process$1 from "node:process";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import "node:crypto";
const DISALLOWED_NODE_HOSTS = /* @__PURE__ */ new Set([
  "opencode",
  "opencode.exe",
  "opencode-cli",
  "opencode-cli.exe",
  "bun",
  "bun.exe",
  "electron",
  "electron.exe"
]);
function getEnvCaseInsensitive(env, target) {
  if (target in env) return env[target];
  const lower = target.toLowerCase();
  for (const key of Object.keys(env)) {
    if (key.toLowerCase() === lower) {
      return env[key];
    }
  }
  return void 0;
}
function deleteEnvCaseInsensitive(env, target) {
  const lower = target.toLowerCase();
  for (const key of Object.keys(env)) {
    if (key.toLowerCase() === lower) {
      delete env[key];
    }
  }
}
const CLAUDE_FOREIGN_AUTH_ENV_KEYS = [
  "ANTHROPIC_API_KEY",
  "ANTHROPIC_AUTH_TOKEN",
  "CLAUDE_CODE_OAUTH_TOKEN",
  "ANTHROPIC_BASE_URL",
  "ANTHROPIC_CUSTOM_HEADERS",
  "CLAUDE_CODE_USE_BEDROCK",
  "CLAUDE_CODE_USE_VERTEX",
  "CLAUDE_CODE_USE_FOUNDRY",
  "ANTHROPIC_BEDROCK_BASE_URL",
  "ANTHROPIC_VERTEX_BASE_URL",
  "ANTHROPIC_FOUNDRY_BASE_URL",
  "ANTHROPIC_FOUNDRY_API_KEY",
  "ANTHROPIC_FOUNDRY_RESOURCE",
  "CLAUDE_CODE_OAUTH_TOKEN_FILE_DESCRIPTOR",
  "CLAUDE_CODE_API_KEY_FILE_DESCRIPTOR"
];
function scrubForeignAuthEnv(env) {
  for (const key of CLAUDE_FOREIGN_AUTH_ENV_KEYS) deleteEnvCaseInsensitive(env, key);
}
function isAllowedNodeBasename(filePath, pathApi) {
  const base = pathApi.basename(filePath).toLowerCase();
  if (DISALLOWED_NODE_HOSTS.has(base)) return false;
  return base === "node" || base === "node.exe";
}
function defaultStat(filePath) {
  return statSync(filePath);
}
function defaultReadFile(filePath) {
  return readFileSync(filePath, "utf8");
}
function isRegularFile(filePath, statFn) {
  try {
    return statFn(filePath).isFile();
  } catch {
    return false;
  }
}
function isExecutablePosixFile(filePath, statFn, hasCustomStatFn) {
  try {
    const st = statFn(filePath);
    if (!st.isFile()) return false;
    if (hasCustomStatFn || process.platform !== "win32") {
      return (st.mode & 73) !== 0;
    }
    return true;
  } catch {
    return false;
  }
}
function expandOverrideHome(rawPath, home, pathApi) {
  const trimmed = rawPath.trim();
  if (trimmed === "~") return pathApi.resolve(home);
  if (trimmed.startsWith("~/") || trimmed.startsWith("~\\")) {
    return pathApi.resolve(home, trimmed.slice(2));
  }
  return trimmed;
}
function splitPathEnv(pathValue, platform) {
  if (!pathValue) return [];
  const delimiter = platform === "win32" ? ";" : ":";
  return pathValue.split(delimiter).map((entry) => entry.trim().replace(/^"(.*)"$/, "$1")).filter((entry) => entry.length > 0);
}
function buildWin32Extensions(env) {
  const raw = getEnvCaseInsensitive(env, "PATHEXT") ?? ".COM;.EXE;.BAT;.CMD";
  const parsed = raw.split(";").map((ext) => ext.trim().toLowerCase()).filter((ext) => ext.startsWith(".") && ext.length > 1);
  const all = new Set(parsed.length > 0 ? parsed : [".com", ".exe", ".bat", ".cmd"]);
  all.add(".exe");
  all.add(".cmd");
  const ordered = [".exe"];
  if (all.has(".com")) ordered.push(".com");
  ordered.push(".cmd");
  if (all.has(".bat")) ordered.push(".bat");
  for (const ext of all) {
    if (!ordered.includes(ext)) ordered.push(ext);
  }
  return ordered;
}
function findNodeExecutableWin32(cmdDir, env, home, options, statFn) {
  const candidates = [];
  const seen = /* @__PURE__ */ new Set();
  const pushCandidate = (p) => {
    if (!p) return;
    const normalized = win32.normalize(p);
    const key = normalized.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push(normalized);
  };
  if (options?.nodePath && isAllowedNodeBasename(options.nodePath, win32)) {
    pushCandidate(options.nodePath);
  }
  pushCandidate(win32.join(cmdDir, "node.exe"));
  const hostExecPath = options?.execPath ?? process.execPath;
  if (isAllowedNodeBasename(hostExecPath, win32)) {
    pushCandidate(hostExecPath);
  }
  for (const dir of splitPathEnv(getEnvCaseInsensitive(env, "PATH"), "win32")) {
    pushCandidate(win32.join(dir, "node.exe"));
  }
  const programFiles = getEnvCaseInsensitive(env, "ProgramFiles") || "C:\\Program Files";
  const programW6432 = getEnvCaseInsensitive(env, "ProgramW6432");
  const programFilesX86 = getEnvCaseInsensitive(env, "ProgramFiles(x86)");
  const localAppData = getEnvCaseInsensitive(env, "LOCALAPPDATA") || win32.join(home, "AppData", "Local");
  const scoopRoot = getEnvCaseInsensitive(env, "SCOOP") || win32.join(home, "scoop");
  const nvmSymlink = getEnvCaseInsensitive(env, "NVM_SYMLINK");
  pushCandidate(win32.join(programFiles, "nodejs", "node.exe"));
  if (programW6432) pushCandidate(win32.join(programW6432, "nodejs", "node.exe"));
  if (programFilesX86) pushCandidate(win32.join(programFilesX86, "nodejs", "node.exe"));
  pushCandidate(win32.join(localAppData, "Programs", "nodejs", "node.exe"));
  pushCandidate(win32.join(scoopRoot, "shims", "node.exe"));
  if (nvmSymlink) pushCandidate(win32.join(nvmSymlink, "node.exe"));
  for (const candidate of candidates) {
    if (!isAllowedNodeBasename(candidate, win32)) continue;
    if (isRegularFile(candidate, statFn)) {
      return candidate;
    }
  }
  return null;
}
function isPureNpmShimContent(content) {
  const lines = content.split(/\r?\n/).map((line) => line.trim()).filter((line) => line.length > 0 && !line.startsWith("::") && !/^rem\b/i.test(line));
  for (const line of lines) {
    if (/^@?set\s+/i.test(line)) {
      if (!/^@?set\s+(?:"?(?:dp0|_prog|pathext)=)/i.test(line)) {
        return false;
      }
    }
  }
  return true;
}
function unwrapNpmCmdShim(cmdPath, options) {
  const statFn = options?.statFn ?? defaultStat;
  const readFileFn = options?.readFileFn ?? defaultReadFile;
  const env = options?.env ?? process.env;
  const home = options?.homeDir || getEnvCaseInsensitive(env, "USERPROFILE") || homedir();
  let content;
  try {
    content = readFileFn(cmdPath);
  } catch {
    return null;
  }
  if (!content || content.length > 64e3) return null;
  if (!isPureNpmShimContent(content)) return null;
  const cmdInvokeRe = /(?:^|[&\s])(?:"%_prog%"|"(?:%dp0%|%~dp0)[/\\]?node(?:\.exe)?"|node(?:\.exe)?)\s+"?(%dp0%|%~dp0)[/\\]?([^\r\n"]+)"?\s+%\*\s*$/im;
  const match = cmdInvokeRe.exec(content);
  if (!match) return null;
  const relScript = match[2].trim().replace(/\//g, "\\");
  if (!relScript) return null;
  const lowerScript = relScript.toLowerCase();
  if (lowerScript.endsWith(".exe") || lowerScript.endsWith(".cmd") || lowerScript.endsWith(".bat") || lowerScript.endsWith(".ps1")) {
    return null;
  }
  const cmdDir = win32.dirname(cmdPath);
  const scriptPath = win32.resolve(cmdDir, relScript);
  if (!isRegularFile(scriptPath, statFn)) {
    return null;
  }
  const nodeExe = findNodeExecutableWin32(cmdDir, env, home, options, statFn);
  if (!nodeExe) {
    return null;
  }
  return { nodeExe, scriptPath };
}
function classifyWin32Binary(filePath, env, home, options, statFn) {
  const ext = win32.extname(filePath).toLowerCase();
  if (ext === ".cmd" || ext === ".bat") {
    const unwrapped = unwrapNpmCmdShim(filePath, {
      env,
      homeDir: home,
      nodePath: options?.nodePath,
      execPath: options?.execPath,
      statFn,
      readFileFn: options?.readFileFn
    });
    if (unwrapped) {
      return {
        command: unwrapped.nodeExe,
        prefixArgs: [unwrapped.scriptPath],
        kind: "cmd-unwrapped",
        resolvedPath: filePath
      };
    }
    const comSpec = getEnvCaseInsensitive(env, "ComSpec") || "cmd.exe";
    return {
      command: comSpec,
      prefixArgs: ["/d", "/s", "/c", filePath],
      kind: "cmd-shell",
      resolvedPath: filePath
    };
  }
  return {
    command: filePath,
    prefixArgs: [],
    kind: "exe",
    resolvedPath: filePath
  };
}
function resolveWin32Candidates(commandName, env, home, includeFallbacks) {
  const exts = buildWin32Extensions(env);
  const hasExplicitExt = win32.extname(commandName).length > 0;
  const candidates = [];
  const seen = /* @__PURE__ */ new Set();
  const push = (p) => {
    const normalized = win32.normalize(p);
    const key = normalized.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push(normalized);
  };
  for (const dir of splitPathEnv(getEnvCaseInsensitive(env, "PATH"), "win32")) {
    if (hasExplicitExt) {
      push(win32.join(dir, commandName));
    } else {
      for (const ext of exts) {
        push(win32.join(dir, `${commandName}${ext}`));
      }
    }
  }
  if (includeFallbacks) {
    const localAppData = getEnvCaseInsensitive(env, "LOCALAPPDATA") || win32.join(home, "AppData", "Local");
    const appData = getEnvCaseInsensitive(env, "APPDATA") || win32.join(home, "AppData", "Roaming");
    const scoopRoot = getEnvCaseInsensitive(env, "SCOOP") || win32.join(home, "scoop");
    push(win32.join(home, ".local", "bin", `${commandName}.exe`));
    push(win32.join(home, ".local", "bin", `${commandName}.cmd`));
    push(win32.join(localAppData, "Microsoft", "WinGet", "Links", `${commandName}.exe`));
    push(win32.join(localAppData, "Programs", "claude", `${commandName}.exe`));
    push(win32.join(localAppData, "Programs", "claude-code", `${commandName}.exe`));
    push(win32.join(appData, "npm", `${commandName}.cmd`));
    push(win32.join(scoopRoot, "shims", `${commandName}.exe`));
    push(win32.join(scoopRoot, "shims", `${commandName}.cmd`));
  }
  return candidates;
}
function resolvePosixCandidates(commandName, platform, env, home, includeFallbacks) {
  const candidates = [];
  const seen = /* @__PURE__ */ new Set();
  const push = (p) => {
    const normalized = posix.normalize(p);
    if (seen.has(normalized)) return;
    seen.add(normalized);
    candidates.push(normalized);
  };
  for (const dir of splitPathEnv(getEnvCaseInsensitive(env, "PATH"), platform)) {
    push(posix.join(dir, commandName));
  }
  if (includeFallbacks) {
    const voltaHome = getEnvCaseInsensitive(env, "VOLTA_HOME") || posix.join(home, ".volta");
    const asdfDir = getEnvCaseInsensitive(env, "ASDF_DATA_DIR") || posix.join(home, ".asdf");
    push(posix.join(home, ".local", "bin", commandName));
    if (platform === "darwin") {
      push(posix.join("/opt/homebrew/bin", commandName));
    }
    push(posix.join("/usr/local/bin", commandName));
    push(posix.join("/usr/bin", commandName));
    push(posix.join(home, ".claude", "local", commandName));
    push(posix.join(home, ".npm-global", "bin", commandName));
    push(posix.join(voltaHome, "bin", commandName));
    push(posix.join(asdfDir, "shims", commandName));
    if (platform === "linux") {
      push(posix.join("/snap/bin", commandName));
    }
  }
  return candidates;
}
function isPathLikeOverride(value) {
  return value.includes("/") || value.includes("\\") || value.startsWith(".") || value.startsWith("~") || /^[a-zA-Z]:/.test(value);
}
function resolveClaudeBinary(options) {
  const env = options?.env ?? process.env;
  const platform = options?.platform ?? process.platform;
  const pathApi = platform === "win32" ? win32 : posix;
  const home = options?.homeDir ?? (getEnvCaseInsensitive(env, platform === "win32" ? "USERPROFILE" : "HOME") || getEnvCaseInsensitive(env, "HOME") || homedir());
  const statFn = options?.statFn ?? defaultStat;
  const hasCustomStatFn = Boolean(options?.statFn);
  const rawOverride = typeof options?.claudePath === "string" && options.claudePath.trim() || getEnvCaseInsensitive(env, "CLAUDE_CODE_BIN")?.trim() || "";
  if (rawOverride) {
    const expanded = expandOverrideHome(rawOverride, home, pathApi);
    if (isPathLikeOverride(rawOverride)) {
      const resolvedOverride = pathApi.resolve(expanded);
      if (platform === "win32") {
        const probePaths = pathApi.extname(resolvedOverride) ? [resolvedOverride] : buildWin32Extensions(env).map((ext) => `${resolvedOverride}${ext}`).concat(resolvedOverride);
        for (const p of probePaths) {
          if (isRegularFile(p, statFn)) {
            return classifyWin32Binary(p, env, home, options, statFn);
          }
        }
      } else if (isExecutablePosixFile(resolvedOverride, statFn, hasCustomStatFn)) {
        return {
          command: resolvedOverride,
          prefixArgs: [],
          kind: "posix-bin",
          resolvedPath: resolvedOverride
        };
      }
      if (options?.requireExists) {
        throw new Error(`Claude binary not found at configured path: ${resolvedOverride}`);
      }
      return {
        command: resolvedOverride,
        prefixArgs: [],
        kind: "fallback",
        resolvedPath: null
      };
    }
    if (platform === "win32") {
      for (const candidate of resolveWin32Candidates(expanded, env, home, false)) {
        if (isRegularFile(candidate, statFn)) {
          return classifyWin32Binary(candidate, env, home, options, statFn);
        }
      }
    } else {
      for (const candidate of resolvePosixCandidates(expanded, platform, env, home, false)) {
        if (isExecutablePosixFile(candidate, statFn, hasCustomStatFn)) {
          return {
            command: candidate,
            prefixArgs: [],
            kind: "posix-bin",
            resolvedPath: candidate
          };
        }
      }
    }
    if (options?.requireExists) {
      throw new Error(`Claude binary "${expanded}" was not found on PATH`);
    }
    return {
      command: expanded,
      prefixArgs: [],
      kind: "fallback",
      resolvedPath: null
    };
  }
  if (platform === "win32") {
    const candidates = resolveWin32Candidates("claude", env, home, true);
    for (const candidate of candidates) {
      if (isRegularFile(candidate, statFn)) {
        return classifyWin32Binary(candidate, env, home, options, statFn);
      }
    }
    if (options?.requireExists) {
      throw new Error(
        `Claude CLI binary not found on PATH or standard Windows locations (${candidates.slice(0, 5).join(", ")})`
      );
    }
  } else {
    const candidates = resolvePosixCandidates("claude", platform, env, home, true);
    for (const candidate of candidates) {
      if (isExecutablePosixFile(candidate, statFn, hasCustomStatFn)) {
        return {
          command: candidate,
          prefixArgs: [],
          kind: "posix-bin",
          resolvedPath: candidate
        };
      }
    }
    if (options?.requireExists) {
      throw new Error(
        `Claude CLI binary not found on PATH or standard locations (${candidates.slice(0, 5).join(", ")})`
      );
    }
  }
  return {
    command: "claude",
    prefixArgs: [],
    kind: "fallback",
    resolvedPath: null
  };
}
function quoteCmdExeToken(value) {
  if (value === "") return '""';
  if (/[\s"&|<>^()%!,;=]/.test(value)) {
    return `"${value.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, "$1$1")}"`;
  }
  return value;
}
function assertNoCmdNewlines(values) {
  for (const val of values) {
    if (/[\r\n\0"%!]/.test(val)) {
      throw new Error(
        'Arguments containing ", %, !, newline or null characters cannot be passed safely to a Windows .cmd wrapper'
      );
    }
  }
}
function spawnResolvedClaude(resolved, args, spawnOptions = {}, spawnFn = childProcess.spawn) {
  if (resolved.kind === "cmd-shell") {
    const targetCmd = resolved.resolvedPath ?? resolved.prefixArgs[3] ?? resolved.command;
    assertNoCmdNewlines([targetCmd, ...args]);
    const inner = [quoteCmdExeToken(targetCmd), ...args.map(quoteCmdExeToken)].join(" ");
    const cmdLine = `"${inner}"`;
    return spawnFn(resolved.command, ["/d", "/s", "/c", cmdLine], {
      ...spawnOptions,
      shell: false,
      windowsHide: true,
      windowsVerbatimArguments: true
    });
  }
  return spawnFn(resolved.command, [...resolved.prefixArgs, ...args], {
    ...spawnOptions,
    shell: false,
    windowsHide: true
  });
}
const SECRET_PATTERNS = [
  /\b(?:Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{6,}/gi,
  /\bsk-[A-Za-z0-9_-]{16,}/g,
  /\bgh[pousr]_[A-Za-z0-9]{20,}/g,
  /\bAIza[0-9A-Za-z_-]{20,}/g,
  /\bya29\.[0-9A-Za-z_-]+/g,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]+/g,
  // key=value / "key": "value" where the key names a secret, also inside longer names
  // (access_token, client_secret, ANTHROPIC_API_KEY). Short or plain-word values ("token: expired",
  // "authorization: required") stay.
  /(?<![A-Za-z0-9])((?:[A-Za-z0-9]+[_.-])*(?:api[_-]?key|token|secret|password|passwd|credentials?|authorization)["']?\s*[:=]\s*["']?)(?!<redacted>)(?=[^\s"',;&]*\d|[^\s"',;&]{16})[^\s"',;&]{8,}/gi
];
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}\b/g;
function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function homePattern(home, platform) {
  if (!home || home.length <= 3) return null;
  if (platform !== "win32") return new RegExp(`${escapeRegExp(home)}(?![A-Za-z0-9])`, "g");
  const parts = home.split(/[\\/]+/).filter(Boolean).map(escapeRegExp);
  return new RegExp(`${parts.join("[\\\\/]+")}(?![A-Za-z0-9])`, "gi");
}
function redactSecrets(text, home = homedir(), platform = process.platform) {
  const homeRe = homePattern(home, platform);
  let out = homeRe ? text.replace(homeRe, "~") : text;
  for (const re of SECRET_PATTERNS) {
    out = out.replace(re, (match, prefix) => typeof prefix === "string" && match.startsWith(prefix) ? `${prefix}<redacted>` : "<redacted>");
  }
  return out.replace(EMAIL_RE, "<email>");
}
function createPrivateDir(dir, opts = {}) {
  const platform = opts.platform ?? process.platform;
  const existed = existsSync(dir);
  mkdirSync(dir, { recursive: true, mode: 448 });
  if (platform !== "win32") {
    try {
      chmodSync(dir, 448);
    } catch {
    }
    return;
  }
  if (existed || isInside(opts.home ?? homedir(), dir)) return;
  const user = windowsAccount();
  if (!user) return;
  try {
    ;
    (opts.exec ?? execFileSync)("icacls", [dir, "/inheritance:r", "/grant:r", `${user}:(OI)(CI)F`], {
      stdio: "ignore",
      windowsHide: true,
      timeout: 1e4
    });
  } catch {
  }
}
function isInside(parent, child) {
  const rel = relative(resolve(parent).toLowerCase(), resolve(child).toLowerCase());
  return rel === "" || !!rel && !rel.startsWith("..") && !isAbsolute(rel);
}
function windowsAccount() {
  try {
    const bad = /[\u0000-\u001f":\\/*?<>|]/;
    const name = userInfo().username;
    if (!name || bad.test(name)) return null;
    const domain = process.env.USERDOMAIN;
    return domain && !bad.test(domain) ? `${domain}\\${name}` : name;
  } catch {
    return null;
  }
}
function isBlankFileText(text) {
  return /^[\s\0]*$/.test(text);
}
const DEFAULT_AUTO_COMPACT_WINDOW = 4e5;
const PROFILE_SLUG_REGEX = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const PROFILE_SLUG_MIN_LENGTH = 2;
const PROFILE_SLUG_MAX_LENGTH = 48;
const RESERVED_PROFILE_SLUGS = /* @__PURE__ */ new Set([
  "claude",
  "claude-agent",
  "opencode",
  "anthropic",
  "openai",
  "google",
  "google-vertex",
  "github-copilot",
  "amazon-bedrock",
  "azure",
  "openrouter",
  "mistral",
  "gitlab"
]);
const APPROVAL_MODES = ["auto", "accept-edits", "default", "plan"];
function normalizeChatDefaults(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return void 0;
  const v = raw;
  const out = {};
  if (typeof v.codeMode === "boolean") out.codeMode = v.codeMode;
  if (typeof v.mode === "string" && APPROVAL_MODES.includes(v.mode)) out.mode = v.mode;
  if (typeof v.remember === "boolean") out.remember = v.remember;
  return Object.keys(out).length > 0 ? out : void 0;
}
const REGISTRY_FILENAME = "claude-multiuser.json";
const LOCK_STALE_MS = 15e3;
const LOCK_TIMEOUT_MS = 5e3;
const LOCK_POLL_MS = 15;
const WIN32_RENAME_RETRIES = 8;
const inProcessMutexes = /* @__PURE__ */ new Map();
function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}
function getEnvValue(env, key) {
  if (key in env) return env[key];
  const lower = key.toLowerCase();
  for (const k of Object.keys(env)) {
    if (k.toLowerCase() === lower) return env[k];
  }
  return void 0;
}
function normalizeCompactWindow(value, fallback) {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.round(value) : fallback;
}
function formatDefaultProfileName(id) {
  const match = /^claude([1-9]\d*)$/i.exec(id);
  if (match) return `Claude ${match[1]}`;
  return id;
}
function expandHomeDir(rawPath, home) {
  const trimmed = rawPath.trim();
  if (trimmed === "~") return resolve(home);
  if (trimmed.startsWith("~/") || trimmed.startsWith("~\\")) {
    return resolve(home, trimmed.slice(2));
  }
  return resolve(trimmed);
}
function toPortableConfigDir(absDir, homeDir) {
  const resolvedHome = resolve(homeDir);
  const resolvedDir = resolve(absDir);
  const rel = relative(resolvedHome, resolvedDir);
  if (rel && !rel.startsWith("..") && !isAbsolute(rel)) {
    return `~/${rel.replace(/\\/g, "/")}`;
  }
  return resolvedDir;
}
function resolveRegistryPath(options) {
  const home = options?.homeDir ? resolve(options.homeDir) : homedir();
  if (typeof options?.registryPath === "string" && options.registryPath.trim()) {
    return expandHomeDir(options.registryPath, home);
  }
  const effectiveEnv = options?.env !== void 0 ? options.env : options?.homeDir !== void 0 ? {} : process.env;
  const openCodeConfigDir = getEnvValue(effectiveEnv, "OPENCODE_CONFIG_DIR")?.trim();
  if (openCodeConfigDir) {
    return join(expandHomeDir(openCodeConfigDir, home), REGISTRY_FILENAME);
  }
  const xdgConfigHome = getEnvValue(effectiveEnv, "XDG_CONFIG_HOME")?.trim();
  if (xdgConfigHome && isAbsolute(xdgConfigHome)) {
    return normalize(join(xdgConfigHome, "opencode", REGISTRY_FILENAME));
  }
  return join(home, ".config", "opencode", REGISTRY_FILENAME);
}
function suggestProfileSlug(displayName) {
  const trimmed = displayName.trim();
  const numericMatch = /^claude[\s_-]*([1-9]\d*)$/i.exec(trimmed);
  if (numericMatch) {
    return `claude${numericMatch[1]}`.slice(0, PROFILE_SLUG_MAX_LENGTH);
  }
  const normalized = trimmed.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  let slug;
  if (!normalized || normalized === "claude") {
    slug = "claude-profile";
  } else if (/^claude([1-9]\d*)$/.test(normalized)) {
    slug = normalized;
  } else if (normalized.startsWith("claude-")) {
    slug = normalized;
  } else {
    slug = `claude-${normalized}`;
  }
  if (slug.length > PROFILE_SLUG_MAX_LENGTH) {
    slug = slug.slice(0, PROFILE_SLUG_MAX_LENGTH).replace(/-+$/g, "");
  }
  if (RESERVED_PROFILE_SLUGS.has(slug)) {
    const suffix = "-profile";
    const maxPrefix = PROFILE_SLUG_MAX_LENGTH - suffix.length;
    slug = `${slug.slice(0, maxPrefix).replace(/-+$/g, "")}${suffix}`;
  }
  if (!PROFILE_SLUG_REGEX.test(slug) || slug.length < PROFILE_SLUG_MIN_LENGTH) {
    return "claude-profile";
  }
  return slug;
}
function validateProfileSlug(rawId) {
  const id = typeof rawId === "string" ? rawId.trim() : "";
  if (!id) {
    return { ok: false, error: "Profile ID is required" };
  }
  if (id.length < PROFILE_SLUG_MIN_LENGTH || id.length > PROFILE_SLUG_MAX_LENGTH) {
    return {
      ok: false,
      error: `Profile ID must be between ${PROFILE_SLUG_MIN_LENGTH} and ${PROFILE_SLUG_MAX_LENGTH} characters`
    };
  }
  if (RESERVED_PROFILE_SLUGS.has(id.toLowerCase())) {
    return { ok: false, error: `Profile ID "${id}" is reserved` };
  }
  if (!PROFILE_SLUG_REGEX.test(id)) {
    return {
      ok: false,
      error: "Profile ID must start with a lowercase letter and contain only a-z, 0-9, and single hyphens"
    };
  }
  return { ok: true, id };
}
function deriveDefaultConfigDir(id, homeDir) {
  const numericMatch = /^claude([1-9]\d*)$/.exec(id);
  if (numericMatch) {
    return join(homeDir, `.claude${numericMatch[1]}`);
  }
  if (id.startsWith("claude-")) {
    return join(homeDir, `.${id}`);
  }
  return join(homeDir, `.claude-${id}`);
}
function isCaseInsensitivePlatform(platform) {
  return platform === "win32" || platform === "darwin";
}
function resolveDeepestRealPath(targetPath) {
  const resolved = resolve(targetPath);
  const pending = [];
  let cursor = resolved;
  while (true) {
    try {
      const real = realpathSync(cursor);
      return pending.length > 0 ? resolve(real, ...pending.reverse()) : real;
    } catch {
      const parent = dirname(cursor);
      if (parent === cursor) {
        return resolved;
      }
      pending.push(basename(cursor));
      cursor = parent;
    }
  }
}
function canonicalizeForCompare(targetPath, platform) {
  const real = resolveDeepestRealPath(targetPath);
  const root = parse(real).root;
  const stripped = real.length > root.length ? real.replace(/[\\/]+$/, "") : real;
  return isCaseInsensitivePlatform(platform) ? stripped.toLowerCase() : stripped;
}
function isSameOrDescendant(candidate, ancestor, platform) {
  if (candidate === ancestor) return true;
  const root = parse(ancestor).root;
  const cmpRoot = isCaseInsensitivePlatform(platform) ? root.toLowerCase() : root;
  if (ancestor === cmpRoot) {
    return candidate.startsWith(ancestor);
  }
  return candidate.startsWith(`${ancestor}\\`) || candidate.startsWith(`${ancestor}/`);
}
function pathsOverlap(a, b, platform) {
  return isSameOrDescendant(a, b, platform) || isSameOrDescendant(b, a, platform);
}
function isFilesystemRoot(resolvedPath) {
  const { root } = parse(resolvedPath);
  return resolvedPath === root || resolvedPath.replace(/[\\/]+$/, "") === root.replace(/[\\/]+$/, "");
}
function checkProtectedConfigDir(rawDir, options) {
  const trimmed = typeof rawDir === "string" ? rawDir.trim() : "";
  if (!trimmed) {
    return { ok: false, error: "Profile config directory is required" };
  }
  const platform = options.platform ?? process.platform;
  const home = resolve(options.homeDir);
  const expanded = expandHomeDir(trimmed, home);
  if (isFilesystemRoot(expanded)) {
    return { ok: false, error: "Profile config directory cannot be a filesystem root" };
  }
  const canonicalTarget = canonicalizeForCompare(expanded, platform);
  const canonicalHome = canonicalizeForCompare(home, platform);
  const canonicalTmp = canonicalizeForCompare(tmpdir(), platform);
  const canonicalClaudeZero = canonicalizeForCompare(join(home, ".claude"), platform);
  const effectiveRegistryPath = options.registryPath ? expandHomeDir(options.registryPath, home) : resolveRegistryPath({ homeDir: home });
  const canonicalOpenCodeDir = canonicalizeForCompare(dirname(effectiveRegistryPath), platform);
  if (isSameOrDescendant(canonicalHome, canonicalTarget, platform)) {
    return { ok: false, error: "Profile config directory cannot be or contain your home directory" };
  }
  if (isSameOrDescendant(canonicalTmp, canonicalTarget, platform)) {
    return { ok: false, error: "Profile config directory cannot be or contain the system temp directory" };
  }
  if (pathsOverlap(canonicalTarget, canonicalClaudeZero, platform)) {
    return { ok: false, error: "Profile config directory cannot use or overlap ~/.claude" };
  }
  if (pathsOverlap(canonicalTarget, canonicalOpenCodeDir, platform)) {
    return { ok: false, error: "Profile config directory cannot overlap the OpenCode config directory" };
  }
  return { ok: true, expanded, canonical: canonicalTarget, platform };
}
function validateProfileConfigDir(rawDir, options) {
  const baseCheck = checkProtectedConfigDir(rawDir, options);
  if (!baseCheck.ok) return baseCheck;
  const { expanded, canonical, platform } = baseCheck;
  const home = resolve(options.homeDir);
  try {
    const lst = lstatSync(expanded);
    const st = lst.isSymbolicLink() ? statSync(expanded) : lst;
    if (!st.isDirectory()) {
      return { ok: false, error: `Config path already exists and is not a directory: ${expanded}` };
    }
  } catch (err) {
    if (err?.code && err.code !== "ENOENT") {
      return { ok: false, error: `Cannot inspect config path ${expanded}: ${err.message}` };
    }
    try {
      const lst = lstatSync(expanded);
      if (lst.isSymbolicLink()) {
        return { ok: false, error: `Config path is a broken symbolic link: ${expanded}` };
      }
    } catch {
    }
  }
  for (const existing of options.existingDirs ?? []) {
    if (options.selfId && existing.id === options.selfId) continue;
    const otherExpanded = expandHomeDir(existing.configDir, home);
    const canonicalOther = canonicalizeForCompare(otherExpanded, platform);
    if (pathsOverlap(canonical, canonicalOther, platform)) {
      return {
        ok: false,
        error: `Config directory overlaps with existing profile "${existing.id}" (${otherExpanded})`
      };
    }
  }
  return { ok: true, configDir: expanded };
}
function assertSafeToDeleteConfigDir(rawDir, options) {
  const check = checkProtectedConfigDir(rawDir, options);
  if (!check.ok) {
    throw new Error(`Refusing to delete unsafe directory: ${check.error}`);
  }
  const { expanded, canonical, platform } = check;
  const home = resolve(options.homeDir);
  for (const existing of options.existingDirs ?? []) {
    if (options.selfId && existing.id === options.selfId) continue;
    const otherExpanded = expandHomeDir(existing.configDir, home);
    const canonicalOther = canonicalizeForCompare(otherExpanded, platform);
    if (pathsOverlap(canonical, canonicalOther, platform)) {
      throw new Error(
        `Refusing to delete directory overlapping profile "${existing.id}": ${otherExpanded}`
      );
    }
  }
  try {
    const lst = lstatSync(expanded);
    if (lst.isSymbolicLink()) {
      const resolvedTarget = realpathSync(expanded);
      const targetCheck = checkProtectedConfigDir(resolvedTarget, options);
      if (!targetCheck.ok) {
        throw new Error(`Refusing to delete symlink targeting protected directory: ${targetCheck.error}`);
      }
    } else if (!lst.isDirectory()) {
      throw new Error(`Refusing to delete non-directory path: ${expanded}`);
    }
  } catch (err) {
    if (err?.code !== "ENOENT") {
      throw err;
    }
  }
  return expanded;
}
function emptyRegistry() {
  return {
    version: 1,
    profiles: [],
    disabledIds: []
  };
}
function normalizeRegistry(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("Invalid claude-multiuser registry: expected a JSON object");
  }
  const obj = raw;
  if (obj.version !== void 0 && obj.version !== 1) {
    throw new Error(`Unsupported claude-multiuser registry version: ${String(obj.version)}`);
  }
  const profiles = [];
  if (Array.isArray(obj.profiles)) {
    const seen = /* @__PURE__ */ new Set();
    for (const item of obj.profiles) {
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;
      const rec = item;
      const id = typeof rec.id === "string" ? rec.id.trim() : "";
      const configDir = typeof rec.configDir === "string" ? rec.configDir.trim() : "";
      if (!id || !configDir || seen.has(id)) continue;
      seen.add(id);
      const entry = {
        id,
        ...typeof rec.name === "string" && rec.name.trim() ? { name: rec.name.trim() } : {},
        configDir,
        ...typeof rec.autoCompactWindow === "number" && Number.isFinite(rec.autoCompactWindow) && rec.autoCompactWindow > 0 ? { autoCompactWindow: Math.round(rec.autoCompactWindow) } : {},
        ...rec.source === "config" || rec.source === "custom" || rec.source === "discovered" || rec.source === "default" ? { source: rec.source } : {},
        ...typeof rec.createdAt === "string" ? { createdAt: rec.createdAt } : {},
        ...typeof rec.updatedAt === "string" ? { updatedAt: rec.updatedAt } : {}
      };
      profiles.push(entry);
    }
  }
  const disabledIds = [];
  if (Array.isArray(obj.disabledIds)) {
    const seenDisabled = /* @__PURE__ */ new Set();
    for (const id of obj.disabledIds) {
      if (typeof id !== "string") continue;
      const trimmed = id.trim();
      if (!trimmed || seenDisabled.has(trimmed)) continue;
      seenDisabled.add(trimmed);
      disabledIds.push(trimmed);
    }
  }
  return {
    version: 1,
    profiles,
    disabledIds,
    ...typeof obj.claudePath === "string" && obj.claudePath.trim() ? { claudePath: obj.claudePath.trim() } : {},
    ...typeof obj.defaultAutoCompactWindow === "number" && Number.isFinite(obj.defaultAutoCompactWindow) && obj.defaultAutoCompactWindow > 0 ? { defaultAutoCompactWindow: Math.round(obj.defaultAutoCompactWindow) } : {},
    ...normalizeChatDefaults(obj.chatDefaults) ? { chatDefaults: normalizeChatDefaults(obj.chatDefaults) } : {}
  };
}
function readRegistry(registryPath) {
  const resolved = resolve(registryPath);
  let rawText;
  try {
    rawText = readFileSync(resolved, "utf8");
  } catch (err) {
    if (err?.code === "ENOENT") {
      return emptyRegistry();
    }
    throw err;
  }
  if (isBlankFileText(rawText)) {
    return emptyRegistry();
  }
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`Malformed JSON in registry ${resolved}: ${msg}`);
  }
  return normalizeRegistry(parsed);
}
function ensureSecureProfileDir(configDir) {
  const resolved = resolve(configDir);
  createPrivateDir(resolved);
  const st = statSync(resolved);
  if (!st.isDirectory()) {
    throw new Error(`Profile config path is not a directory: ${resolved}`);
  }
  if (process.platform !== "win32") {
    chmodSync(resolved, 448);
  }
}
async function withInProcessMutex(key, fn) {
  const previous = inProcessMutexes.get(key) ?? Promise.resolve();
  let release;
  const current = new Promise((res) => {
    release = res;
  });
  const tail = previous.then(() => current, () => current);
  inProcessMutexes.set(key, tail);
  await previous.catch(() => {
  });
  try {
    return await fn();
  } finally {
    release();
    if (inProcessMutexes.get(key) === tail) {
      inProcessMutexes.delete(key);
    }
  }
}
async function acquireLockfile(lockPath) {
  const deadline = Date.now() + LOCK_TIMEOUT_MS;
  while (true) {
    try {
      const fd = openSync(lockPath, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY, 384);
      try {
        writeSync(fd, `${process.pid}
`);
      } finally {
        closeSync(fd);
      }
      return;
    } catch (err) {
      if (err?.code !== "EEXIST") {
        throw err;
      }
      try {
        const st = statSync(lockPath);
        if (Date.now() - st.mtimeMs > LOCK_STALE_MS) {
          unlinkSync(lockPath);
          continue;
        }
      } catch {
        continue;
      }
      if (Date.now() >= deadline) {
        throw new Error(`Timed out waiting for registry lock: ${lockPath}`);
      }
      await sleep(LOCK_POLL_MS);
    }
  }
}
async function withRegistryLock(registryPath, fn) {
  const resolved = resolve(registryPath);
  const mutexKey = process.platform === "win32" || process.platform === "darwin" ? resolved.toLowerCase() : resolved;
  return withInProcessMutex(mutexKey, async () => {
    const parent = dirname(resolved);
    mkdirSync(parent, { recursive: true, mode: 448 });
    if (process.platform !== "win32") {
      try {
        chmodSync(parent, 448);
      } catch {
      }
    }
    const lockPath = `${resolved}.lock`;
    await acquireLockfile(lockPath);
    try {
      return await fn();
    } finally {
      try {
        unlinkSync(lockPath);
      } catch {
      }
    }
  });
}
async function writeRegistryAtomicUnlocked(registryPath, data) {
  const resolved = resolve(registryPath);
  const normalized = normalizeRegistry(data);
  const payload = `${JSON.stringify(normalized, null, 2)}
`;
  const parent = dirname(resolved);
  mkdirSync(parent, { recursive: true, mode: 448 });
  const tmpPath = `${resolved}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`;
  let fd;
  try {
    fd = openSync(tmpPath, constants.O_WRONLY | constants.O_CREAT | constants.O_TRUNC, 384);
    const buf = Buffer.from(payload, "utf8");
    let offset = 0;
    while (offset < buf.length) {
      offset += writeSync(fd, buf, offset, buf.length - offset);
    }
    fsyncSync(fd);
    closeSync(fd);
    fd = void 0;
    let lastErr;
    for (let attempt = 0; attempt <= WIN32_RENAME_RETRIES; attempt++) {
      try {
        renameSync(tmpPath, resolved);
        lastErr = void 0;
        break;
      } catch (err) {
        lastErr = err;
        const retryable = process.platform === "win32" && (err?.code === "EPERM" || err?.code === "EBUSY" || err?.code === "EACCES");
        if (!retryable || attempt === WIN32_RENAME_RETRIES) {
          throw err;
        }
        await sleep(15 * (attempt + 1));
      }
    }
    if (lastErr) throw lastErr;
    if (process.platform !== "win32") {
      chmodSync(resolved, 384);
    }
  } catch (err) {
    if (fd !== void 0) {
      try {
        closeSync(fd);
      } catch {
      }
    }
    try {
      unlinkSync(tmpPath);
    } catch {
    }
    throw err;
  }
}
function isDirectoryEntry(parentDir, entryName, isDir, isSymlink) {
  if (isDir) return true;
  if (!isSymlink) return false;
  try {
    return statSync(join(parentDir, entryName)).isDirectory();
  } catch {
    return false;
  }
}
function tryAcceptTierEntry(candidate, home, regPath, platform, accepted, metadataById, seenIds) {
  const slugRes = validateProfileSlug(candidate.id);
  if (!slugRes.ok || seenIds.has(slugRes.id)) return;
  const dirRes = validateProfileConfigDir(candidate.rawConfigDir, {
    homeDir: home,
    registryPath: regPath,
    existingDirs: accepted,
    platform
  });
  if (!dirRes.ok) return;
  seenIds.add(slugRes.id);
  accepted.push({
    id: slugRes.id,
    name: candidate.name,
    configDir: dirRes.configDir,
    autoCompactWindow: candidate.autoCompactWindow
  });
  metadataById[slugRes.id] = {
    source: candidate.source,
    removable: candidate.removable
  };
}
function resolveEffectiveProfiles(options) {
  const home = options?.homeDir ? resolve(options.homeDir) : homedir();
  const platform = options?.platform ?? process.platform;
  const regPath = resolveRegistryPath({
    homeDir: options?.homeDir,
    env: options?.env,
    registryPath: options?.registryPath
  });
  const registry = options?.registry ?? readRegistry(regPath);
  const defaultWindow = normalizeCompactWindow(
    options?.autoCompactWindow ?? registry.defaultAutoCompactWindow,
    DEFAULT_AUTO_COMPACT_WINDOW
  );
  const optionProfiles = options?.optionProfiles ?? options?.profiles ?? [];
  const hasOptionProfiles = Array.isArray(optionProfiles) && optionProfiles.length > 0;
  const profiles = [];
  const metadataById = {};
  const seenIds = /* @__PURE__ */ new Set();
  if (hasOptionProfiles) {
    for (let i = 0; i < optionProfiles.length; i++) {
      const opt = optionProfiles[i];
      if (!opt || typeof opt.configDir !== "string" || !opt.configDir.trim()) continue;
      const id = typeof opt.id === "string" && opt.id.trim() || `claude${i + 1}`;
      const name = typeof opt.name === "string" && opt.name.trim() || formatDefaultProfileName(id);
      tryAcceptTierEntry(
        {
          id,
          name,
          rawConfigDir: opt.configDir,
          autoCompactWindow: normalizeCompactWindow(opt.autoCompactWindow, defaultWindow),
          source: "config",
          removable: false
        },
        home,
        regPath,
        platform,
        profiles,
        metadataById,
        seenIds
      );
    }
  }
  for (const entry of registry.profiles) {
    const name = entry.name?.trim() || formatDefaultProfileName(entry.id);
    const source = entry.source === "discovered" || entry.source === "default" ? entry.source : "custom";
    tryAcceptTierEntry(
      {
        id: entry.id,
        name,
        rawConfigDir: entry.configDir,
        autoCompactWindow: normalizeCompactWindow(entry.autoCompactWindow, defaultWindow),
        source,
        removable: true
      },
      home,
      regPath,
      platform,
      profiles,
      metadataById,
      seenIds
    );
  }
  const disabledSet = new Set(registry.disabledIds);
  if (!hasOptionProfiles) {
    const discoveredIndices = [];
    try {
      const entries = readdirSync(home, { withFileTypes: true });
      for (const entry of entries) {
        const match = /^\.claude([1-9]\d*)$/.exec(entry.name);
        if (!match) continue;
        if (!isDirectoryEntry(home, entry.name, entry.isDirectory(), entry.isSymbolicLink())) {
          continue;
        }
        discoveredIndices.push(Number(match[1]));
      }
    } catch {
    }
    discoveredIndices.sort((a, b) => a - b);
    for (const n of discoveredIndices) {
      const id = `claude${n}`;
      if (disabledSet.has(id) || seenIds.has(id)) continue;
      tryAcceptTierEntry(
        {
          id,
          name: `Claude ${n}`,
          rawConfigDir: join(home, `.claude${n}`),
          autoCompactWindow: defaultWindow,
          source: "discovered",
          removable: true
        },
        home,
        regPath,
        platform,
        profiles,
        metadataById,
        seenIds
      );
    }
    if (profiles.length === 0 && !disabledSet.has("claude1")) {
      tryAcceptTierEntry(
        {
          id: "claude1",
          name: "Claude 1",
          rawConfigDir: join(home, ".claude1"),
          autoCompactWindow: defaultWindow,
          source: "default",
          removable: true
        },
        home,
        regPath,
        platform,
        profiles,
        metadataById,
        seenIds
      );
    }
  }
  return {
    profiles,
    metadataById,
    registry,
    registryPath: regPath
  };
}
async function addProfileToRegistry(options) {
  const home = options.homeDir ? resolve(options.homeDir) : homedir();
  const platform = options.platform ?? process.platform;
  const regPath = resolveRegistryPath({
    homeDir: options.homeDir,
    env: options.env,
    registryPath: options.registryPath
  });
  const rawName = typeof options.name === "string" ? options.name.trim() : "";
  const rawExplicitId = typeof options.id === "string" ? options.id.trim() : "";
  if (!rawName && !rawExplicitId) {
    throw new Error("Profile display name or ID is required");
  }
  const candidateId = rawExplicitId || suggestProfileSlug(rawName);
  const slugRes = validateProfileSlug(candidateId);
  if (!slugRes.ok) {
    throw new Error(slugRes.error);
  }
  const id = slugRes.id;
  const displayName = rawName || formatDefaultProfileName(id);
  return withRegistryLock(regPath, async () => {
    const registry = readRegistry(regPath);
    const effective = resolveEffectiveProfiles({
      homeDir: options.homeDir,
      env: options.env,
      registryPath: regPath,
      optionProfiles: options.optionProfiles,
      registry,
      platform
    });
    if (effective.profiles.some((p) => p.id === id) || registry.profiles.some((p) => p.id === id)) {
      throw new Error(`Profile "${id}" already exists`);
    }
    const rawConfigDir = options.configDir?.trim() || deriveDefaultConfigDir(id, home);
    const dirRes = validateProfileConfigDir(rawConfigDir, {
      homeDir: home,
      registryPath: regPath,
      existingDirs: effective.profiles,
      platform
    });
    if (!dirRes.ok) {
      throw new Error(dirRes.error);
    }
    ensureSecureProfileDir(dirRes.configDir);
    const defaultWindow = normalizeCompactWindow(
      registry.defaultAutoCompactWindow,
      DEFAULT_AUTO_COMPACT_WINDOW
    );
    const explicitWindow = options.autoCompactWindow !== void 0 ? normalizeCompactWindow(options.autoCompactWindow, defaultWindow) : void 0;
    const effectiveWindow = explicitWindow ?? defaultWindow;
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const newEntry = {
      id,
      name: displayName,
      configDir: toPortableConfigDir(dirRes.configDir, home),
      ...explicitWindow !== void 0 ? { autoCompactWindow: explicitWindow } : {},
      source: "custom",
      createdAt: nowIso,
      updatedAt: nowIso
    };
    const nextRegistry = {
      ...registry,
      version: 1,
      profiles: [...registry.profiles, newEntry],
      disabledIds: registry.disabledIds.filter((disabledId) => disabledId !== id)
    };
    await writeRegistryAtomicUnlocked(regPath, nextRegistry);
    return {
      profile: {
        id,
        name: displayName,
        configDir: dirRes.configDir,
        autoCompactWindow: effectiveWindow
      },
      registry: nextRegistry,
      registryPath: regPath
    };
  });
}
function isAutoDiscoveredSlot(id, configDir, home, platform) {
  const m = /^claude([1-9]\d*)$/.exec(id);
  if (!m) return false;
  const defaultDir = join(home, `.claude${m[1]}`);
  return canonicalizeForCompare(configDir, platform) === canonicalizeForCompare(defaultDir, platform);
}
async function removeProfileFromRegistry(options) {
  const home = options.homeDir ? resolve(options.homeDir) : homedir();
  const platform = options.platform ?? process.platform;
  const profileId = typeof options.profileId === "string" ? options.profileId.trim() : "";
  if (!profileId) {
    throw new Error("Profile ID is required");
  }
  const regPath = resolveRegistryPath({
    homeDir: options.homeDir,
    env: options.env,
    registryPath: options.registryPath
  });
  return withRegistryLock(regPath, async () => {
    const registry = readRegistry(regPath);
    const effective = resolveEffectiveProfiles({
      homeDir: options.homeDir,
      env: options.env,
      registryPath: regPath,
      optionProfiles: options.optionProfiles,
      registry,
      platform
    });
    const targetProfile = effective.profiles.find((p) => p.id === profileId);
    const meta = effective.metadataById[profileId];
    const registryEntry = registry.profiles.find((p) => p.id === profileId);
    if (!targetProfile && !registryEntry) {
      throw new Error(`Unknown Claude profile: ${profileId}`);
    }
    if (meta && !meta.removable) {
      throw new Error(`Profile "${profileId}" is defined in opencode.jsonc and cannot be removed`);
    }
    const targetConfigDir = targetProfile ? targetProfile.configDir : expandHomeDir(registryEntry.configDir, home);
    let deletedConfigDir = false;
    if (options.deleteConfigDir) {
      const safeDir = assertSafeToDeleteConfigDir(targetConfigDir, {
        homeDir: home,
        registryPath: regPath,
        existingDirs: effective.profiles,
        selfId: profileId,
        platform
      });
      if (existsSync(safeDir)) {
        rmSync(safeDir, { recursive: true, force: true });
        deletedConfigDir = true;
      }
    }
    const nextProfiles = registry.profiles.filter((p) => p.id !== profileId);
    const keepAutoFolder = !options.deleteConfigDir && (meta?.source === "discovered" || meta?.source === "default" || isAutoDiscoveredSlot(profileId, targetConfigDir, home, platform) && existsSync(targetConfigDir));
    const nextDisabled = new Set(registry.disabledIds);
    let disabledAutoDiscovery = false;
    if (keepAutoFolder) {
      nextDisabled.add(profileId);
      disabledAutoDiscovery = true;
    } else if (options.deleteConfigDir) {
      nextDisabled.delete(profileId);
    }
    const nextRegistry = {
      ...registry,
      version: 1,
      profiles: nextProfiles,
      disabledIds: [...nextDisabled]
    };
    await writeRegistryAtomicUnlocked(regPath, nextRegistry);
    return {
      removedId: profileId,
      deletedConfigDir,
      disabledAutoDiscovery,
      registry: nextRegistry,
      registryPath: regPath
    };
  });
}
const DEFAULT_AUTH_STATUS_TIMEOUT_MS = 1e4;
const DEFAULT_LOGIN_TIMEOUT_MS = 18e4;
const STRIPPED_AUTH_ENV_KEYS = [
  ...CLAUDE_FOREIGN_AUTH_ENV_KEYS,
  "CLAUDE_CONFIG_DIR",
  "DISABLE_TELEMETRY",
  "DISABLE_ERROR_REPORTING"
];
const ANSI_ESCAPE_RE = /[\u001B\u009B][[\]()#;?]*(?:(?:(?:[a-zA-Z\d]*(?:;[-a-zA-Z\d/#&.:=?%@~_]*)*)?\u0007)|(?:(?:\d{1,4}(?:;\d{0,4})*)?[\dA-PR-TZcf-nq-uy=><~]))/g;
const OAUTH_URL_RE = /https:\/\/[^\s"'<>)\]]+/gi;
const CODE_PROMPT_RE = /(?:paste|enter)\s+(?:the\s+)?(?:auth(?:orization|entication)?\s+)?code\b[^\n]*[:>?]?|paste\s+code\s+here\b|(?:^|\n)\s*(?:code|verification code)\s*[:>]\s*$/im;
const INK_TTY_ERROR_RE = /raw mode is not supported|setrawmode|stdin is not a tty|not a tty|err_tty_init_failed|requires a tty/i;
function stripAnsi(text) {
  return text.replace(ANSI_ESCAPE_RE, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}
function killProcessTree(proc, platform, execFileFn) {
  if (!proc.pid) return;
  if (proc.exitCode !== null || proc.signalCode !== null) return;
  if (platform === "win32") {
    execFileFn("taskkill", ["/PID", String(proc.pid), "/T", "/F"], { windowsHide: true }, () => {
    });
    return;
  }
  try {
    proc.kill("SIGTERM");
  } catch {
  }
  const escalate = setTimeout(() => {
    if (proc.exitCode === null && proc.signalCode === null) {
      try {
        proc.kill("SIGKILL");
      } catch {
      }
    }
  }, 1500);
  escalate.unref?.();
}
function buildClaudeAuthEnv(configDir, baseEnv = process.env, opts) {
  const env = {
    ...baseEnv,
    ...opts?.extraEnv ?? {}
  };
  for (const key of STRIPPED_AUTH_ENV_KEYS) {
    deleteEnvCaseInsensitive(env, key);
  }
  if (typeof opts?.autoCompactWindow === "number" && Number.isFinite(opts.autoCompactWindow) && opts.autoCompactWindow > 0) {
    deleteEnvCaseInsensitive(env, "CLAUDE_CODE_AUTO_COMPACT_WINDOW");
    env.CLAUDE_CODE_AUTO_COMPACT_WINDOW = String(Math.round(opts.autoCompactWindow));
  }
  env.CLAUDE_CONFIG_DIR = configDir;
  env.DISABLE_TELEMETRY = "1";
  env.DISABLE_ERROR_REPORTING = "1";
  return env;
}
function normalizeOptionalString(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}
function normalizeExpiryValue(value) {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return new Date(value).toISOString();
  }
  return null;
}
function tryParseJsonPayload(stdout) {
  const cleaned = stripAnsi(stdout).trim();
  if (!cleaned) return void 0;
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        return void 0;
      }
    }
    return void 0;
  }
}
function parseClaudeAuthStatusOutput(stdout, stderr, code, _profileId, checkedAt = Date.now()) {
  const parsed = tryParseJsonPayload(stdout);
  const cleanErr = stripAnsi(stderr).trim();
  const cleanOut = stripAnsi(stdout).trim();
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    const combined = redactSecrets(cleanErr || cleanOut);
    if (/\bexpired\b/i.test(combined)) {
      return {
        status: "expired",
        accountEmail: null,
        subscriptionType: null,
        credentialExpiresAt: null,
        checkedAt,
        message: combined || "Claude credentials expired"
      };
    }
    if (/not logged in|unauthenticated|login required|not signed in/i.test(combined)) {
      return {
        status: "unauthenticated",
        accountEmail: null,
        subscriptionType: null,
        credentialExpiresAt: null,
        checkedAt,
        message: combined || "Not signed in"
      };
    }
    return {
      status: "unknown",
      accountEmail: null,
      subscriptionType: null,
      credentialExpiresAt: null,
      checkedAt,
      message: combined || `claude auth status exited with code ${code ?? "null"}`
    };
  }
  const accountEmail = normalizeOptionalString(parsed.email) ?? normalizeOptionalString(parsed.accountEmail) ?? normalizeOptionalString(parsed.account?.email);
  const subscriptionType = normalizeOptionalString(parsed.subscriptionType) ?? normalizeOptionalString(parsed.subscription_type) ?? normalizeOptionalString(parsed.plan);
  const credentialExpiresAt = normalizeExpiryValue(parsed.loginExpiresAt) ?? normalizeExpiryValue(parsed.credentialExpiresAt) ?? normalizeExpiryValue(parsed.credential_expires_at) ?? normalizeExpiryValue(parsed.expiresAt);
  const rawMessage = normalizeOptionalString(parsed.message) ?? normalizeOptionalString(parsed.error) ?? (cleanErr ? redactSecrets(cleanErr) : null);
  const expiresMs = credentialExpiresAt ? Date.parse(credentialExpiresAt) : NaN;
  const isTimestampExpired = Number.isFinite(expiresMs) && expiresMs <= checkedAt;
  const isMessageExpired = Boolean(rawMessage && /\bexpired\b/i.test(rawMessage));
  let status;
  if (parsed.expired === true || isTimestampExpired || isMessageExpired) {
    status = "expired";
  } else if (parsed.loggedIn === true) {
    status = "authenticated";
  } else if (parsed.loggedIn === false) {
    status = "unauthenticated";
  } else {
    status = "unknown";
  }
  let message = rawMessage;
  if (!message) {
    if (status === "expired") message = "Session expired — sign in again";
    else if (status === "unauthenticated") message = "Not signed in";
  }
  return {
    status,
    accountEmail,
    subscriptionType,
    credentialExpiresAt,
    checkedAt,
    message
  };
}
async function getProfileAuthStatus(profile, opts) {
  const now = opts?.now ?? (() => Date.now());
  const exists = (opts?.existsFn ?? existsSync)(profile.configDir);
  if (!exists) {
    return {
      status: "unauthenticated",
      accountEmail: null,
      subscriptionType: null,
      credentialExpiresAt: null,
      checkedAt: now(),
      message: "Not signed in"
    };
  }
  const platform = opts?.platform ?? process.platform;
  const timeoutMs = opts?.timeoutMs ?? DEFAULT_AUTH_STATUS_TIMEOUT_MS;
  const execFileFn = opts?.execFileFn ?? childProcess.execFile;
  const resolved = opts?.resolvedBinary ?? resolveClaudeBinary({
    claudePath: opts?.claudePath,
    env: opts?.env,
    platform,
    homeDir: opts?.homeDir
  });
  const env = buildClaudeAuthEnv(profile.configDir, opts?.env ?? process.env);
  return new Promise((resolvePromise) => {
    let child;
    try {
      child = spawnResolvedClaude(
        resolved,
        ["auth", "status", "--json"],
        {
          cwd: opts?.cwd ?? process.cwd(),
          env,
          stdio: ["ignore", "pipe", "pipe"],
          windowsHide: true
        },
        opts?.spawnFn
      );
    } catch (err) {
      resolvePromise({
        status: "unknown",
        accountEmail: null,
        subscriptionType: null,
        credentialExpiresAt: null,
        checkedAt: now(),
        message: err instanceof Error ? err.message : String(err)
      });
      return;
    }
    let stdout = "";
    let stderr = "";
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      killProcessTree(child, platform, execFileFn);
      resolvePromise({
        status: "unknown",
        accountEmail: null,
        subscriptionType: null,
        credentialExpiresAt: null,
        checkedAt: now(),
        message: `Timed out checking Claude auth status after ${Math.round(timeoutMs / 1e3)}s`
      });
    }, timeoutMs);
    child.stdout?.on("data", (chunk) => {
      stdout += typeof chunk === "string" ? chunk : chunk.toString("utf8");
    });
    child.stderr?.on("data", (chunk) => {
      stderr += typeof chunk === "string" ? chunk : chunk.toString("utf8");
    });
    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolvePromise({
        status: "unknown",
        accountEmail: null,
        subscriptionType: null,
        credentialExpiresAt: null,
        checkedAt: now(),
        message: err instanceof Error ? err.message : String(err)
      });
    });
    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolvePromise(parseClaudeAuthStatusOutput(stdout, stderr, code, profile.id, now()));
    });
  });
}
function extractOAuthUrl(text) {
  OAUTH_URL_RE.lastIndex = 0;
  let match;
  let fallbackUrl = null;
  while ((match = OAUTH_URL_RE.exec(text)) !== null) {
    const cleaned = match[0].replace(/[.,;:]+$/, "");
    if (/claude\.ai|anthropic\.com/i.test(cleaned)) {
      return cleaned;
    }
    if (!fallbackUrl) fallbackUrl = cleaned;
  }
  return fallbackUrl;
}
function quotePosixShellArgs(argv) {
  return argv.map((arg) => `'${arg.replace(/'/g, "'\\''")}'`).join(" ");
}
function findPosixScriptBinary() {
  for (const candidate of ["/usr/bin/script", "/bin/script"]) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}
class AuthLoginManager {
  cwd;
  env;
  claudePath;
  platform;
  homeDir;
  timeoutMs;
  now;
  spawnFn;
  execFileFn;
  resolvedBinary;
  onProgress;
  onAuthVerified;
  checkAuthStatus;
  ptyAvailable;
  jobsByProfile = /* @__PURE__ */ new Map();
  jobsById = /* @__PURE__ */ new Map();
  jobCounter = 0;
  disposed = false;
  constructor(options) {
    this.cwd = options?.cwd ?? process.cwd();
    this.env = options?.env ?? process.env;
    this.claudePath = options?.claudePath;
    this.platform = options?.platform ?? process.platform;
    this.homeDir = options?.homeDir;
    this.timeoutMs = options?.timeoutMs ?? DEFAULT_LOGIN_TIMEOUT_MS;
    this.now = options?.now ?? (() => Date.now());
    this.spawnFn = options?.spawnFn;
    this.execFileFn = options?.execFileFn ?? childProcess.execFile;
    this.resolvedBinary = options?.resolvedBinary;
    this.onProgress = options?.onProgress;
    this.onAuthVerified = options?.onAuthVerified;
    this.ptyAvailable = options?.ptyAvailable;
    this.checkAuthStatus = options?.checkAuthStatus ?? ((profile) => getProfileAuthStatus(profile, {
      cwd: this.cwd,
      env: this.env,
      claudePath: this.claudePath,
      platform: this.platform,
      homeDir: this.homeDir,
      now: this.now,
      spawnFn: this.spawnFn,
      execFileFn: this.execFileFn,
      resolvedBinary: this.resolvedBinary
    }));
  }
  snapshot(job) {
    return {
      jobId: job.jobId,
      profileId: job.profile.id,
      status: job.status,
      authUrl: job.authUrl,
      needsCode: job.needsCode,
      cliCommand: job.cliCommand,
      message: job.message,
      ...job.authInfo ? { authInfo: job.authInfo } : {}
    };
  }
  emit(job) {
    const snap = this.snapshot(job);
    try {
      job.onProgress?.(snap);
    } catch {
    }
    try {
      this.onProgress?.(snap);
    } catch {
    }
    return snap;
  }
  cleanupJobRefs(job) {
    if (job.timer) {
      clearTimeout(job.timer);
      job.timer = void 0;
    }
    if (this.jobsByProfile.get(job.profile.id) === job) {
      this.jobsByProfile.delete(job.profile.id);
    }
    if (this.jobsById.get(job.jobId) === job) {
      this.jobsById.delete(job.jobId);
    }
  }
  finalizeJob(job, status, message, authInfo) {
    if (job.settled) return;
    job.settled = true;
    job.status = status;
    job.needsCode = false;
    job.message = message;
    if (authInfo) {
      job.authInfo = authInfo;
    }
    this.cleanupJobRefs(job);
    const snap = this.emit(job);
    job.resolveCompletion(snap);
  }
  buildLoginArgs(input) {
    const args = ["auth", "login", "--claudeai"];
    if (typeof input.email === "string" && input.email.trim()) {
      args.push("--email", input.email.trim());
    }
    if (input.sso) {
      args.push("--sso");
    }
    return args;
  }
  canAttemptPtyFallback() {
    if (this.platform === "win32") return false;
    if (this.ptyAvailable === false) return false;
    if (this.ptyAvailable === true) return true;
    if (this.spawnFn) return false;
    return findPosixScriptBinary() !== null;
  }
  spawnLoginProcess(job, resolved, loginArgs, env, usePtyWrapper) {
    let child;
    try {
      if (usePtyWrapper) {
        const scriptBin = findPosixScriptBinary() ?? "script";
        const spawnFn = this.spawnFn ?? childProcess.spawn;
        const fullCmd = [resolved.command, ...resolved.prefixArgs, ...loginArgs];
        const scriptArgs = this.platform === "darwin" ? ["-q", "/dev/null", ...fullCmd] : ["-q", "-e", "-f", "-c", quotePosixShellArgs(fullCmd), "/dev/null"];
        child = spawnFn(scriptBin, scriptArgs, {
          cwd: this.cwd,
          env,
          stdio: ["pipe", "pipe", "pipe"],
          windowsHide: true
        });
      } else {
        child = spawnResolvedClaude(
          resolved,
          loginArgs,
          {
            cwd: this.cwd,
            env,
            stdio: ["pipe", "pipe", "pipe"],
            windowsHide: true
          },
          this.spawnFn
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.finalizeJob(job, "failed", msg);
      return;
    }
    job.proc = child;
    const handleChunk = (rawChunk) => {
      if (job.settled || job.cancelled || this.disposed) return;
      const text = stripAnsi(typeof rawChunk === "string" ? rawChunk : rawChunk.toString("utf8"));
      if (!text) return;
      job.rollingOutput += text;
      if (job.rollingOutput.length > 16384) {
        const drop = job.rollingOutput.length - 16384;
        job.rollingOutput = job.rollingOutput.slice(drop);
        job.codeScanCursor = Math.max(0, job.codeScanCursor - drop);
      }
      let changed = false;
      const foundUrl = extractOAuthUrl(job.rollingOutput);
      if (foundUrl && job.authUrl !== foundUrl) {
        job.authUrl = foundUrl;
        if (job.status === "starting") {
          job.status = "awaiting_browser";
          job.message = "Open the sign-in link in your browser to continue";
        }
        changed = true;
      }
      const tailForCode = job.rollingOutput.slice(job.codeScanCursor);
      if (CODE_PROMPT_RE.test(tailForCode) && !job.needsCode) {
        job.needsCode = true;
        job.status = "awaiting_code";
        job.message = "Paste the authorization code shown in your browser";
        changed = true;
      }
      if (changed) {
        this.emit(job);
      }
    };
    child.stdout?.on("data", handleChunk);
    child.stderr?.on("data", handleChunk);
    child.on("error", (err) => {
      if (job.settled || job.cancelled || this.disposed) return;
      this.finalizeJob(job, "failed", err instanceof Error ? err.message : String(err));
    });
    child.stdin?.on("error", (err) => {
      if (job.settled || job.cancelled || this.disposed) return;
      if (child.exitCode === null && child.signalCode === null) killProcessTree(child, this.platform, this.execFileFn);
      this.finalizeJob(job, "failed", `The sign-in process stopped accepting input: ${err instanceof Error ? err.message : String(err)}`);
    });
    child.on("close", (code) => {
      if (job.settled || job.cancelled || this.disposed) return;
      if (code === 0) {
        job.status = "verifying";
        job.needsCode = false;
        job.message = "Verifying Claude credentials...";
        this.emit(job);
        void this.checkAuthStatus(job.profile).then(async (authInfo) => {
          if (job.settled || job.cancelled || this.disposed) return;
          if (authInfo.status === "authenticated") {
            try {
              await this.onAuthVerified?.(job.profile.id, authInfo);
            } catch {
            }
            if (job.settled || job.cancelled || this.disposed) return;
            const okMsg = authInfo.accountEmail ? `Signed in as ${authInfo.accountEmail}` : "Signed in";
            this.finalizeJob(job, "succeeded", okMsg, authInfo);
            return;
          }
          this.finalizeJob(
            job,
            "failed",
            authInfo.message || "Login completed without valid credentials",
            authInfo
          );
        }).catch((err) => {
          if (job.settled || job.cancelled || this.disposed) return;
          const msg = err instanceof Error ? err.message : String(err);
          this.finalizeJob(job, "failed", `Failed to verify auth status: ${msg}`);
        });
        return;
      }
      if (INK_TTY_ERROR_RE.test(job.rollingOutput)) {
        if (!job.ptyAttempted && this.canAttemptPtyFallback()) {
          job.ptyAttempted = true;
          job.rollingOutput = "";
          job.codeScanCursor = 0;
          this.spawnLoginProcess(job, resolved, loginArgs, env, true);
          return;
        }
        this.finalizeJob(
          job,
          "tty_required",
          `Interactive terminal required to sign in. Run in a terminal: ${job.cliCommand}`
        );
        return;
      }
      const unechoed = job.submittedCodes.reduce((text, code2) => text.split(code2).join("<code>"), job.rollingOutput);
      const lastLines = redactSecrets(unechoed).trim().split("\n").filter((line) => line.trim().length > 0).slice(-3).join(" | ");
      this.finalizeJob(
        job,
        "failed",
        lastLines || `claude auth login exited with code ${code ?? "null"}`
      );
    });
  }
  /** Starts a per-profile `claude auth login --claudeai` job, replacing any prior active job for that profile. */
  startLogin(input) {
    if (this.disposed) {
      throw new Error("AuthLoginManager has been disposed");
    }
    const existing = this.jobsByProfile.get(input.profile.id);
    if (existing) {
      this.cancelLogin(existing.jobId);
    }
    const jobId = `login-${++this.jobCounter}-${this.now()}`;
    const cliCommand = `claude-multiuser login ${input.profile.id}`;
    let resolveCompletion;
    const completion = new Promise((res) => {
      resolveCompletion = res;
    });
    const job = {
      jobId,
      profile: input.profile,
      cliCommand,
      onProgress: input.onProgress,
      completion,
      resolveCompletion,
      status: "starting",
      authUrl: null,
      needsCode: false,
      message: "Starting Claude sign-in...",
      submittedCodes: [],
      cancelled: false,
      settled: false,
      rollingOutput: "",
      codeScanCursor: 0,
      ptyAttempted: false
    };
    this.jobsByProfile.set(input.profile.id, job);
    this.jobsById.set(jobId, job);
    this.emit(job);
    try {
      ensureSecureProfileDir(input.profile.configDir);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.finalizeJob(job, "failed", `Failed to prepare profile directory: ${msg}`);
      return this.makeHandle(job);
    }
    let resolved;
    try {
      resolved = this.resolvedBinary ?? resolveClaudeBinary({
        claudePath: this.claudePath,
        env: this.env,
        platform: this.platform,
        homeDir: this.homeDir
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.finalizeJob(job, "failed", msg);
      return this.makeHandle(job);
    }
    const env = buildClaudeAuthEnv(input.profile.configDir, this.env);
    if (input.noBrowser) {
      deleteEnvCaseInsensitive(env, "DISPLAY");
      deleteEnvCaseInsensitive(env, "WAYLAND_DISPLAY");
      deleteEnvCaseInsensitive(env, "BROWSER");
      env.BROWSER = "false";
    }
    const loginArgs = this.buildLoginArgs(input);
    const effectiveTimeoutMs = typeof input.timeoutMs === "number" && Number.isFinite(input.timeoutMs) && input.timeoutMs > 0 ? input.timeoutMs : this.timeoutMs;
    job.timer = setTimeout(() => {
      if (job.settled || job.cancelled) return;
      if (job.proc) {
        killProcessTree(job.proc, this.platform, this.execFileFn);
      }
      this.finalizeJob(
        job,
        "failed",
        `Claude sign-in timed out after ${Math.round(effectiveTimeoutMs / 1e3)}s`
      );
    }, effectiveTimeoutMs);
    this.spawnLoginProcess(job, resolved, loginArgs, env, false);
    return this.makeHandle(job);
  }
  makeHandle(job) {
    return {
      jobId: job.jobId,
      profileId: job.profile.id,
      cliCommand: job.cliCommand,
      completion: job.completion,
      getState: () => this.snapshot(job),
      submitCode: (code) => this.submitLoginCode(job.jobId, code),
      cancel: () => {
        this.cancelLogin(job.jobId);
      }
    };
  }
  getJob(profileIdOrJobId) {
    const job = this.jobsById.get(profileIdOrJobId) ?? this.jobsByProfile.get(profileIdOrJobId);
    return job ? this.makeHandle(job) : void 0;
  }
  getActiveJobs() {
    return [...this.jobsByProfile.values()].map((job) => this.makeHandle(job));
  }
  /** Submits an authorization code to an active login job's stdin. */
  submitLoginCode(profileIdOrJobId, code) {
    const job = this.jobsById.get(profileIdOrJobId) ?? this.jobsByProfile.get(profileIdOrJobId);
    if (!job || job.settled || job.cancelled) {
      throw new Error(`No active login job for "${profileIdOrJobId}"`);
    }
    const trimmed = typeof code === "string" ? code.trim() : "";
    if (!trimmed) {
      throw new Error("Authorization code cannot be empty");
    }
    if (!job.proc?.stdin || job.proc.stdin.destroyed || !job.proc.stdin.writable) {
      throw new Error(`Login process stdin is not writable for "${job.profile.id}"`);
    }
    job.codeScanCursor = job.rollingOutput.length;
    job.needsCode = false;
    job.status = "verifying";
    job.message = "Submitting authorization code...";
    job.submittedCodes.push(trimmed);
    job.proc.stdin.write(`${trimmed}
`);
    this.emit(job);
  }
  /** Cancels an active login job cleanly and kills its process tree. */
  cancelLogin(profileIdOrJobId) {
    const job = this.jobsById.get(profileIdOrJobId) ?? this.jobsByProfile.get(profileIdOrJobId);
    if (!job || job.settled) return false;
    job.cancelled = true;
    if (job.proc) {
      killProcessTree(job.proc, this.platform, this.execFileFn);
    }
    this.finalizeJob(job, "cancelled", "Sign-in cancelled");
    return true;
  }
  /** Disposes the manager and terminates any active login child processes. */
  disposeAll() {
    this.disposed = true;
    for (const job of [...this.jobsByProfile.values()]) {
      this.cancelLogin(job.jobId);
    }
  }
}
const USAGE_CACHE_TTL_MS = 10 * 6e4;
const USAGE_ERROR_BACKOFF_MS = 6e4;
const USAGE_TIMEOUT_MS = 2e4;
const QUOTA_LINE_RE = /^(.+?):\s*(\d+)%\s*used\s*·\s*resets\s*(.+)$/gm;
const ACTIVITY_LINE_RE = /^Last (24h|7d)\s*·\s*(\d+)\s*requests\s*·\s*(\d+)\s*sessions$/gm;
function clampPercent(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}
function makeBucketId(label, seenIds) {
  const base = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "bucket";
  let id = base;
  let suffix = 2;
  while (seenIds.has(id)) {
    id = `${base}-${suffix++}`;
  }
  seenIds.add(id);
  return id;
}
function makeErrorSummary(profileId, fetchedAt, error, credentialExpiresAt = null) {
  return {
    profileId,
    fetchedAt,
    buckets: [],
    activity: [],
    credentialExpiresAt,
    error
  };
}
function killUsageChild(proc, platform = process.platform) {
  if (!proc.pid) return;
  if (platform === "win32") {
    childProcess.execFile(
      "taskkill",
      ["/PID", String(proc.pid), "/T", "/F"],
      { windowsHide: true },
      () => {
      }
    );
    return;
  }
  try {
    proc.kill("SIGTERM");
  } catch {
  }
}
function buildClaudeUsageEnv(configDir, baseEnv = process.env) {
  const env = { ...baseEnv };
  scrubForeignAuthEnv(env);
  deleteEnvCaseInsensitive(env, "CLAUDE_CONFIG_DIR");
  deleteEnvCaseInsensitive(env, "DISABLE_TELEMETRY");
  deleteEnvCaseInsensitive(env, "DISABLE_ERROR_REPORTING");
  env.CLAUDE_CONFIG_DIR = configDir;
  env.DISABLE_TELEMETRY = "1";
  env.DISABLE_ERROR_REPORTING = "1";
  return env;
}
function parseClaudeUsageOutput(stdout, profileId, fetchedAt = Date.now()) {
  const trimmed = stdout.trim();
  if (!trimmed) {
    return makeErrorSummary(profileId, fetchedAt, "Empty output from claude /usage");
  }
  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return makeErrorSummary(profileId, fetchedAt, "Invalid JSON from claude /usage");
  }
  if (!parsed || typeof parsed !== "object") {
    return makeErrorSummary(profileId, fetchedAt, "Invalid payload from claude /usage");
  }
  const credentialExpiresAt = typeof parsed.credential_expires_at === "string" && parsed.credential_expires_at.trim() ? parsed.credential_expires_at.trim() : null;
  const rawResult = typeof parsed.result === "string" ? parsed.result.replace(/\r\n/g, "\n") : "";
  if (parsed.is_error === true) {
    const signedOut = parsed.api_error === "no_credential" || /^not logged in\b/i.test(rawResult.trim());
    return makeErrorSummary(
      profileId,
      fetchedAt,
      signedOut ? "Not signed in. Sign in to this profile to see its quota." : rawResult.trim() || "claude /usage reported an error",
      credentialExpiresAt
    );
  }
  const buckets = [];
  const seenIds = /* @__PURE__ */ new Set();
  const quotaRe = new RegExp(QUOTA_LINE_RE.source, QUOTA_LINE_RE.flags);
  let match;
  while ((match = quotaRe.exec(rawResult)) !== null) {
    const label = match[1].trim();
    const usedPercent = clampPercent(Number(match[2]));
    const resetLabel = match[3].trim();
    buckets.push({
      id: makeBucketId(label, seenIds),
      label,
      usedPercent,
      remainingPercent: 100 - usedPercent,
      resetLabel
    });
  }
  const activity = [];
  const activityRe = new RegExp(ACTIVITY_LINE_RE.source, ACTIVITY_LINE_RE.flags);
  while ((match = activityRe.exec(rawResult)) !== null) {
    activity.push({
      window: match[1],
      requests: Number(match[2]),
      sessions: Number(match[3])
    });
  }
  if (buckets.length === 0) {
    return makeErrorSummary(
      profileId,
      fetchedAt,
      rawResult.trim() || "No quota buckets returned by claude /usage",
      credentialExpiresAt
    );
  }
  return {
    profileId,
    fetchedAt,
    buckets,
    activity,
    credentialExpiresAt,
    error: null
  };
}
function runClaudeUsageProcess(input, timeoutMs, options) {
  return new Promise((resolve2, reject) => {
    const args = ["-p", "/usage", "--output-format", "json"];
    const spawnOpts = {
      cwd: input.cwd,
      env: input.env,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true
    };
    let child;
    try {
      if (options.spawnFn && !options.claudePath && !options.resolveBinaryFn) {
        child = options.spawnFn("claude", args, spawnOpts);
      } else {
        const resolveFn = options.resolveBinaryFn ?? resolveClaudeBinary;
        const resolved = resolveFn({
          claudePath: options.claudePath,
          env: options.env ?? process.env,
          platform: options.platform,
          homeDir: options.homeDir
        });
        child = spawnResolvedClaude(resolved, args, spawnOpts, options.spawnFn);
      }
    } catch (err) {
      reject(err);
      return;
    }
    let stdout = "";
    let stderr = "";
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      killUsageChild(child, options.platform ?? process.platform);
      reject(new Error(`claude /usage timed out after ${Math.round(timeoutMs / 1e3)}s`));
    }, timeoutMs);
    child.stdout?.on("data", (chunk) => {
      stdout += typeof chunk === "string" ? chunk : chunk.toString("utf8");
    });
    child.stderr?.on("data", (chunk) => {
      stderr += typeof chunk === "string" ? chunk : chunk.toString("utf8");
    });
    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve2({ stdout, stderr, code });
    });
  });
}
function createClaudeUsageFetcher(options) {
  const cwd = options?.cwd ?? process.cwd();
  const ttlMs = options?.ttlMs ?? USAGE_CACHE_TTL_MS;
  const timeoutMs = options?.timeoutMs ?? USAGE_TIMEOUT_MS;
  const now = options?.now ?? (() => Date.now());
  const profileMap = /* @__PURE__ */ new Map();
  for (const p of options?.profiles ?? []) {
    profileMap.set(p.id, p);
  }
  const resolveProfile = (profileId) => options?.resolveProfile?.(profileId) ?? profileMap.get(profileId);
  const runUsage = options?.runner ?? ((input) => runClaudeUsageProcess(input, timeoutMs, {
    spawnFn: options?.spawnFn,
    claudePath: options?.claudePath,
    env: options?.env,
    platform: options?.platform,
    homeDir: options?.homeDir,
    resolveBinaryFn: options?.resolveBinaryFn
  }));
  const cache = /* @__PURE__ */ new Map();
  const failures = /* @__PURE__ */ new Map();
  const folderOf = /* @__PURE__ */ new Map();
  const inFlight = /* @__PURE__ */ new Map();
  const generations = /* @__PURE__ */ new Map();
  const generationOf = (profileId) => generations.get(profileId) ?? 0;
  const getUsage = async function getUsage2(profileId, force = false) {
    const profile = resolveProfile(profileId);
    if (!profile) {
      return makeErrorSummary(profileId, now(), `Unknown Claude profile: ${profileId}`);
    }
    if (folderOf.get(profileId) !== profile.configDir) {
      invalidate(profileId);
      folderOf.set(profileId, profile.configDir);
    }
    const cached = cache.get(profileId);
    if (!force && cached && !cached.error && now() - cached.fetchedAt < ttlMs) {
      return cached;
    }
    const failed = failures.get(profileId);
    if (!force && failed && now() - failed.fetchedAt < USAGE_ERROR_BACKOFF_MS) {
      return cached ?? failed;
    }
    const existingInFlight = inFlight.get(profileId);
    if (existingInFlight) {
      return existingInFlight;
    }
    const startGeneration = generationOf(profileId);
    const current = () => generationOf(profileId) === startGeneration && folderOf.get(profileId) === profile.configDir;
    const fail = (summary) => {
      if (current()) failures.set(profileId, summary);
      return summary;
    };
    let promise;
    promise = (async () => {
      try {
        const env = buildClaudeUsageEnv(profile.configDir, options?.env);
        const { stdout, stderr, code } = await runUsage({
          profileId,
          configDir: profile.configDir,
          cwd,
          env
        });
        if (code !== 0) {
          const msg = redactSecrets(stderr.trim() || stdout.trim() || `claude /usage exited with code ${code}`);
          return fail(makeErrorSummary(profileId, now(), msg));
        }
        const summary = parseClaudeUsageOutput(stdout, profileId, now());
        if (!summary.error) {
          if (current()) {
            cache.set(profileId, summary);
            failures.delete(profileId);
          }
          return summary;
        }
        return fail(summary);
      } catch (err) {
        const msg = redactSecrets(err instanceof Error ? err.message : String(err));
        return fail(makeErrorSummary(profileId, now(), msg));
      } finally {
        if (inFlight.get(profileId) === promise) {
          inFlight.delete(profileId);
        }
      }
    })();
    inFlight.set(profileId, promise);
    return promise;
  };
  function invalidate(profileId) {
    if (profileId) {
      generations.set(profileId, generationOf(profileId) + 1);
      cache.delete(profileId);
      failures.delete(profileId);
      inFlight.delete(profileId);
    } else {
      for (const id of /* @__PURE__ */ new Set([...generations.keys(), ...cache.keys(), ...inFlight.keys()])) generations.set(id, generationOf(id) + 1);
      cache.clear();
      failures.clear();
      inFlight.clear();
    }
  }
  const peek = (profileId) => {
    const folder = resolveProfile(profileId)?.configDir;
    if (folder === void 0 || folderOf.get(profileId) !== folder) return void 0;
    const cached = cache.get(profileId);
    return cached && !cached.error ? cached : void 0;
  };
  return Object.assign(getUsage, { invalidate, peek });
}
const SHIM_MANAGED_MARKER = "Managed by claude-opencode-multiuser";
const EXIT_OK = 0;
const EXIT_FAIL = 1;
const EXIT_USAGE = 2;
const GLOBAL_VALUE_FLAGS = /* @__PURE__ */ new Set(["--home", "--registry", "--claude-bin"]);
const GLOBAL_OPTIONS = {
  home: { type: "string" },
  registry: { type: "string" },
  "claude-bin": { type: "string" },
  json: { type: "boolean" },
  help: { type: "boolean", short: "h" },
  version: { type: "boolean", short: "v" }
};
const SUBCOMMAND_OPTIONS = {
  add: {
    ...GLOBAL_OPTIONS,
    name: { type: "string" },
    dir: { type: "string" },
    "auto-compact": { type: "string" },
    login: { type: "boolean" },
    "no-login": { type: "boolean" },
    "no-browser": { type: "boolean" },
    email: { type: "string" },
    sso: { type: "boolean" },
    shim: { type: "boolean" },
    "shim-dir": { type: "string" },
    force: { type: "boolean" }
  },
  login: {
    ...GLOBAL_OPTIONS,
    "no-browser": { type: "boolean" },
    email: { type: "string" },
    sso: { type: "boolean" },
    timeout: { type: "string" }
  },
  list: {
    ...GLOBAL_OPTIONS,
    "check-auth": { type: "boolean" }
  },
  status: {
    ...GLOBAL_OPTIONS,
    usage: { type: "boolean" },
    strict: { type: "boolean" }
  },
  remove: {
    ...GLOBAL_OPTIONS,
    yes: { type: "boolean", short: "y" },
    "delete-dir": { type: "boolean" },
    purge: { type: "boolean" },
    logout: { type: "boolean" },
    "remove-shim": { type: "boolean" },
    "shim-dir": { type: "string" },
    force: { type: "boolean" }
  },
  shim: {
    ...GLOBAL_OPTIONS,
    "shim-dir": { type: "string" },
    remove: { type: "boolean" },
    force: { type: "boolean" }
  },
  help: {
    ...GLOBAL_OPTIONS
  }
};
const SUBCOMMAND_ALIASES = {
  rm: "remove",
  ls: "list"
};
function readPackageVersion() {
  try {
    const raw = readFileSync(new URL("data:application/json;base64,ewogICJuYW1lIjogImNsYXVkZS1vcGVuY29kZS1tdWx0aXVzZXIiLAogICJ2ZXJzaW9uIjogIjAuNS40IiwKICAiZGVzY3JpcHRpb24iOiAiUnVuIG11bHRpcGxlIGlzb2xhdGVkIENsYXVkZSBDb2RlIENMSSBhY2NvdW50cyBpbiBPcGVuQ29kZSAyLCB3aXRoIHNlc3Npb24gcmVzdW1wdGlvbiwgT3BlbkNvZGUgYXBwcm92YWxzLCBhbmQgcXVvdGEgdHJhY2tpbmcuIiwKICAiYXV0aG9yIjogIldBTEtNQU54eSIsCiAgImxpY2Vuc2UiOiAiTUlUIiwKICAicmVwb3NpdG9yeSI6IHsKICAgICJ0eXBlIjogImdpdCIsCiAgICAidXJsIjogImh0dHBzOi8vZ2l0aHViLmNvbS9XQUxLTUFOeHkvY2xhdWRlX09DUF9tdWx0aXVzZXIuZ2l0IgogIH0sCiAgImhvbWVwYWdlIjogImh0dHBzOi8vZ2l0aHViLmNvbS9XQUxLTUFOeHkvY2xhdWRlX09DUF9tdWx0aXVzZXIjcmVhZG1lIiwKICAiYnVncyI6IHsKICAgICJ1cmwiOiAiaHR0cHM6Ly9naXRodWIuY29tL1dBTEtNQU54eS9jbGF1ZGVfT0NQX211bHRpdXNlci9pc3N1ZXMiCiAgfSwKICAiZW5naW5lcyI6IHsKICAgICJub2RlIjogIj49MjAiCiAgfSwKICAia2V5d29yZHMiOiBbCiAgICAib3BlbmNvZGUiLAogICAgIm9wZW5jb2RlLXBsdWdpbiIsCiAgICAiY2xhdWRlIiwKICAgICJjbGF1ZGUtY29kZSIsCiAgICAibXVsdGl1c2VyIgogIF0sCiAgInR5cGUiOiAibW9kdWxlIiwKICAiYmluIjogewogICAgImNsYXVkZS1tdWx0aXVzZXIiOiAiLi9iaW4vY2xpLm1qcyIKICB9LAogICJleHBvcnRzIjogewogICAgIi4iOiAiLi9zcmMvaW5kZXgudHMiLAogICAgIi4vcnBjIjogIi4vc3JjL3JwYy50cyIsCiAgICAiLi9ndWktZXhwZXJpbWVudGFsIjogIi4vZ3VpL3BsdWdpbi50b21sIgogIH0sCiAgImZpbGVzIjogWwogICAgInNyYyIsCiAgICAiZGlzdCIsCiAgICAiZ3VpIiwKICAgICJiaW4iLAogICAgIlJFQURNRS5tZCIsCiAgICAiTElDRU5TRSIKICBdLAogICJzY3JpcHRzIjogewogICAgImJ1aWxkIjogInZpdGUgYnVpbGQgJiYgdml0ZSBidWlsZCAtLWNvbmZpZyB2aXRlLmNsaS5jb25maWcudHMiLAogICAgInByZXB1Ymxpc2hPbmx5IjogIm5wbSBydW4gdHlwZWNoZWNrICYmIGJ1biB0ZXN0IHRlc3QvZ3VpLW1hbmlmZXN0LnRlc3QudHMgJiYgbnBtIHJ1biBidWlsZCIsCiAgICAidGVzdCI6ICJidW4gdGVzdCIsCiAgICAidHlwZWNoZWNrIjogInRzYyAtLW5vRW1pdCAmJiB0c2MgLS1ub0VtaXQgLXAgZ3VpL3RzY29uZmlnLmpzb24iCiAgfSwKICAicGVlckRlcGVuZGVuY2llcyI6IHsKICAgICJAb3BlbmNvZGUvcGx1Z2luIjogIl4yLjMuMiIKICB9LAogICJkZXZEZXBlbmRlbmNpZXMiOiB7CiAgICAiQGFpLXNkay9wcm92aWRlciI6ICJeMy4wLjAiLAogICAgIkBvcGVuY29kZS9wbHVnaW4iOiAiMi40LjEiLAogICAgIkB0eXBlcy9ub2RlIjogIl4yMi4wLjAiLAogICAgInNvbGlkLWpzIjogIl4xLjkuMCIsCiAgICAidHlwZXNjcmlwdCI6ICJeNS44LjAiLAogICAgInZpdGUiOiAiXjcuMC4wIiwKICAgICJ2aXRlLXBsdWdpbi1zb2xpZCI6ICJeMi4xMS4wIiwKICAgICJAb3BlbmNvZGUvcGx1Z2luLXBzeWNob3NjcmlwdCI6ICJucG06QG9wZW5jb2RlL3BsdWdpbkAyLjYuNCIKICB9Cn0K", import.meta.url), "utf8");
    const parsed = JSON.parse(raw);
    if (typeof parsed.version === "string" && parsed.version.trim()) {
      return parsed.version.trim();
    }
  } catch {
  }
  return "0.1.0";
}
function resolveUserPath(rawPath, baseHome, cwd) {
  const trimmed = rawPath.trim();
  if (trimmed === "~") return resolve(baseHome);
  if (trimmed.startsWith("~/") || trimmed.startsWith("~\\")) {
    return resolve(baseHome, trimmed.slice(2));
  }
  return resolve(cwd, trimmed);
}
function resolveBaseHome(platform, env, ioHomeDir) {
  if (ioHomeDir?.trim()) return resolve(ioHomeDir);
  const envHome = platform === "win32" ? getEnvCaseInsensitive(env, "USERPROFILE") || getEnvCaseInsensitive(env, "HOME") : getEnvCaseInsensitive(env, "HOME");
  return resolve(envHome || homedir());
}
function isBuiltInTarget(rawSlug) {
  const normalized = rawSlug.trim().toLowerCase();
  return normalized === "claude" || normalized === "claude-agent" || normalized === "~/.claude" || normalized === "~\\.claude" || normalized === ".claude";
}
function isValidationOrProtectedError(message) {
  return /reserved|profile id|already exists|cannot use or overlap|cannot be or contain|cannot overlap|not a directory|symbolic link|unsafe directory/i.test(
    message
  );
}
function writeOut(stream, text) {
  stream.write(text.endsWith("\n") ? text : `${text}
`);
}
function writeJson(stream, payload) {
  stream.write(`${JSON.stringify(payload, null, 2)}
`);
}
function emitError(ctx, json, message) {
  if (json) {
    writeJson(ctx.stderr, { ok: false, error: message });
  } else {
    writeOut(ctx.stderr, `Error: ${message}`);
  }
}
function parseTimeoutMs(raw) {
  if (raw === void 0) return DEFAULT_LOGIN_TIMEOUT_MS;
  const trimmed = raw.trim().toLowerCase();
  const match = /^(\d+(?:\.\d+)?)\s*(ms|s|m)?$/.exec(trimmed);
  if (!match) {
    throw new Error(`Invalid --timeout value "${raw}". Use seconds (e.g. 180) or ms/s/m suffix (e.g. 500ms, 3m).`);
  }
  const value = Number(match[1]);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`Invalid --timeout value "${raw}": must be positive.`);
  }
  const unit = match[2] ?? "s";
  const mult = unit === "ms" ? 1 : unit === "m" ? 6e4 : 1e3;
  return Math.max(1, Math.round(value * mult));
}
function assertNoBatchControlChars(value, label) {
  if (/[\r\n\0"]/.test(value)) {
    throw new Error(`${label} contains characters not allowed in a Windows .cmd shim: ${value}`);
  }
}
function escapeBatchPercent(value) {
  return value.replace(/%/g, "%%");
}
function quotePosixShellArg(value) {
  if (value.includes("\0")) {
    throw new Error(`Value contains null byte not allowed in POSIX shell shim: ${value}`);
  }
  return `'${value.replace(/'/g, "'\\''")}'`;
}
function resolveDefaultShimDir(options) {
  const platform = options?.platform ?? process$1.platform;
  const env = options?.env ?? process$1.env;
  const home = resolveBaseHome(platform, env, options?.homeDir);
  return join(home, ".local", "bin");
}
function getProfileShimFileName(slug, platform = process$1.platform) {
  const cleanSlug = slug.trim();
  return platform === "win32" ? `claude-${cleanSlug}.cmd` : `claude-${cleanSlug}`;
}
function renderWindowsShim(options) {
  const configDir = options.configDir.trim();
  if (!configDir) {
    throw new Error("configDir is required to render a Windows shim");
  }
  assertNoBatchControlChars(configDir, "configDir");
  const claudeCommand = options.claudeCommand?.trim() || "claude";
  assertNoBatchControlChars(claudeCommand, "claudeCommand");
  const prefixArgs = options.claudePrefixArgs ?? [];
  for (const arg of prefixArgs) {
    assertNoBatchControlChars(arg, "claudePrefixArg");
  }
  const commentSuffix = options.slug?.trim() ? ` (profile: ${options.slug.trim()})` : "";
  const lines = [
    "@echo off",
    `@REM ${SHIM_MANAGED_MARKER}${commentSuffix}`,
    "setlocal",
    ...CLAUDE_FOREIGN_AUTH_ENV_KEYS.map((key) => `set "${key}="`),
    `set "CLAUDE_CONFIG_DIR=${escapeBatchPercent(configDir)}"`
  ];
  if (typeof options.autoCompactWindow === "number" && Number.isFinite(options.autoCompactWindow) && options.autoCompactWindow > 0) {
    lines.push(
      `set "CLAUDE_CODE_AUTO_COMPACT_WINDOW=${Math.round(options.autoCompactWindow)}"`
    );
  }
  lines.push('set "DISABLE_TELEMETRY=1"', 'set "DISABLE_ERROR_REPORTING=1"');
  if (prefixArgs.length > 0) {
    const quotedArgs = prefixArgs.map((a) => `"${escapeBatchPercent(a)}"`).join(" ");
    lines.push(`"${escapeBatchPercent(claudeCommand)}" ${quotedArgs} %*`);
  } else {
    const lowerCmd = claudeCommand.toLowerCase();
    const needsCall = lowerCmd.endsWith(".cmd") || lowerCmd.endsWith(".bat") || !claudeCommand.includes("\\") && !claudeCommand.includes("/");
    const invoke = needsCall ? `call "${escapeBatchPercent(claudeCommand)}" %*` : `"${escapeBatchPercent(claudeCommand)}" %*`;
    lines.push(invoke);
  }
  lines.push('set "CLAUDE_MULTIUSER_EXIT=%ERRORLEVEL%"', "endlocal & exit /b %CLAUDE_MULTIUSER_EXIT%");
  return `${lines.join("\r\n")}\r
`;
}
function renderPosixShim(options) {
  const configDir = options.configDir.trim();
  if (!configDir) {
    throw new Error("configDir is required to render a POSIX shim");
  }
  const claudeCommand = options.claudeCommand?.trim() || "claude";
  const prefixArgs = options.claudePrefixArgs ?? [];
  const commentSuffix = options.slug?.trim() ? ` (profile: ${options.slug.trim()})` : "";
  const lines = [
    "#!/bin/sh",
    `# ${SHIM_MANAGED_MARKER}${commentSuffix}`,
    `unset ${CLAUDE_FOREIGN_AUTH_ENV_KEYS.join(" ")}`,
    `export CLAUDE_CONFIG_DIR=${quotePosixShellArg(configDir)}`
  ];
  if (typeof options.autoCompactWindow === "number" && Number.isFinite(options.autoCompactWindow) && options.autoCompactWindow > 0) {
    lines.push(
      `export CLAUDE_CODE_AUTO_COMPACT_WINDOW=${quotePosixShellArg(String(Math.round(options.autoCompactWindow)))}`
    );
  }
  lines.push(
    "export DISABLE_TELEMETRY='1'",
    "export DISABLE_ERROR_REPORTING='1'",
    `exec ${[claudeCommand, ...prefixArgs].map(quotePosixShellArg).join(" ")} "$@"`
  );
  return `${lines.join("\n")}
`;
}
function assertValidShimSlug(rawSlug) {
  const trimmed = rawSlug.trim();
  if (isBuiltInTarget(trimmed) || RESERVED_PROFILE_SLUGS.has(trimmed.toLowerCase())) {
    throw new Error(
      `Profile ID "${trimmed}" is reserved; built-in "claude-agent" (~/.claude) cannot be modified.`
    );
  }
  const valid = validateProfileSlug(trimmed);
  if (!valid.ok) {
    throw new Error(valid.error);
  }
  return valid.id;
}
function inspectExistingShimTarget(shimPath) {
  let lst;
  try {
    lst = lstatSync(shimPath);
  } catch (err) {
    if (err?.code === "ENOENT") {
      return { exists: false, isManaged: false };
    }
    throw err;
  }
  if (lst.isDirectory()) {
    throw new Error(`Shim path is a directory, not a file: ${shimPath}`);
  }
  const content = readFileSync(shimPath, "utf8");
  return {
    exists: true,
    isManaged: content.includes(SHIM_MANAGED_MARKER)
  };
}
function installProfileShim(options) {
  const platform = options.platform ?? process$1.platform;
  const env = options.env ?? process$1.env;
  const home = resolveBaseHome(platform, env, options.homeDir);
  const slug = assertValidShimSlug(options.slug);
  const shimDir = options.shimDir?.trim() ? resolveUserPath(options.shimDir, home, process$1.cwd()) : resolveDefaultShimDir({ homeDir: home, env, platform });
  const fileName = getProfileShimFileName(slug, platform);
  const shimPath = join(shimDir, fileName);
  const existing = inspectExistingShimTarget(shimPath);
  if (existing.exists && !existing.isManaged && !options.force) {
    throw new Error(
      `Refusing to overwrite unmanaged file at ${shimPath} (missing "${SHIM_MANAGED_MARKER}" marker). Re-run with --force to overwrite.`
    );
  }
  const resolvedBinary = options.resolvedBinary ?? resolveClaudeBinary({
    claudePath: options.claudePath,
    env,
    platform,
    homeDir: home
  });
  const isCmdShell = resolvedBinary.kind === "cmd-shell" && Boolean(resolvedBinary.resolvedPath);
  const claudeCommand = isCmdShell ? resolvedBinary.resolvedPath : resolvedBinary.resolvedPath ? resolvedBinary.command : options.claudePath?.trim() || "claude";
  const claudePrefixArgs = isCmdShell ? [] : resolvedBinary.resolvedPath ? resolvedBinary.prefixArgs : [];
  const content = platform === "win32" ? renderWindowsShim({
    slug,
    configDir: options.configDir,
    claudeCommand,
    claudePrefixArgs,
    autoCompactWindow: options.autoCompactWindow
  }) : renderPosixShim({
    slug,
    configDir: options.configDir,
    claudeCommand,
    claudePrefixArgs,
    autoCompactWindow: options.autoCompactWindow
  });
  mkdirSync(shimDir, { recursive: true });
  writeFileSync(shimPath, content, "utf8");
  if (platform !== "win32" || process$1.platform !== "win32") {
    try {
      chmodSync(shimPath, 493);
    } catch {
    }
  }
  return {
    shimPath,
    shimDir,
    fileName,
    platform,
    overwritten: existing.exists
  };
}
function removeProfileShim(options) {
  const platform = options.platform ?? process$1.platform;
  const env = options.env ?? process$1.env;
  const home = resolveBaseHome(platform, env, options.homeDir);
  const slug = assertValidShimSlug(options.slug);
  const shimDir = options.shimDir?.trim() ? resolveUserPath(options.shimDir, home, process$1.cwd()) : resolveDefaultShimDir({ homeDir: home, env, platform });
  const fileName = getProfileShimFileName(slug, platform);
  const shimPath = join(shimDir, fileName);
  const existing = inspectExistingShimTarget(shimPath);
  if (!existing.exists) {
    return {
      removed: false,
      shimPath,
      fileName,
      reason: "not_found"
    };
  }
  if (!existing.isManaged && !options.force) {
    throw new Error(
      `Refusing to remove unmanaged file at ${shimPath} (missing "${SHIM_MANAGED_MARKER}" marker). Re-run with --force to remove.`
    );
  }
  unlinkSync(shimPath);
  return {
    removed: true,
    shimPath,
    fileName
  };
}
function isDirOnPath(targetDir, env, platform) {
  const pathVal = getEnvCaseInsensitive(env, "PATH");
  if (!pathVal) return false;
  const delim = platform === "win32" ? ";" : ":";
  const normalizedTarget = resolve(targetDir);
  const cmpTarget = platform === "win32" ? normalizedTarget.toLowerCase() : normalizedTarget;
  return pathVal.split(delim).map((entry) => entry.trim().replace(/^"(.*)"$/, "$1")).filter(Boolean).some((entry) => {
    const resolved = resolve(entry);
    return (platform === "win32" ? resolved.toLowerCase() : resolved) === cmpTarget;
  });
}
function renderGlobalHelp(version) {
  return [
    `claude-multiuser v${version} — Manage isolated Claude Code CLI profiles for OpenCode & terminals`,
    "",
    "Usage:",
    "  claude-multiuser <command> [options]",
    "",
    "Commands:",
    "  add [slug]      Create a new isolated Claude profile (interactive TTY wizard if slug omitted)",
    "  login [slug]    Sign in to a Claude profile via interactive CLI (desktop & headless SSH)",
    "  list            List all configured/discovered profiles (aliases: ls)",
    "  status [slug]   Check authentication status, Claude binary path, and optional usage",
    "  remove [slug]   Remove a profile from OpenCode registry (alias: rm)",
    "  shim <slug>     Install or remove a terminal wrapper (claude-<slug> / claude-<slug>.cmd)",
    "",
    "Global Options:",
    "  --home <dir>         Override user home directory",
    "  --registry <path>    Override claude-multiuser.json registry path",
    "  --claude-bin <path>  Override Claude Code CLI binary path",
    "  --json               Output machine-readable JSON",
    "  -h, --help           Show help",
    "  -v, --version        Show version",
    "",
    'Built-in "claude-agent" (~/.claude) is never modified.'
  ].join("\n");
}
function renderCommandHelp(command) {
  switch (command) {
    case "add":
      return [
        "Usage: claude-multiuser add [slug] [options]",
        "",
        "Creates an isolated Claude Code profile in claude-multiuser.json.",
        "When [slug] is omitted in an interactive TTY, launches guided prompts.",
        "",
        "Options:",
        "  --name <name>           Display name (defaults to formatted slug)",
        "  --dir <path>            Config directory (defaults to ~/.claude-<slug> or ~/.claudeN)",
        "  --auto-compact <tokens> Override auto-compact window (default 400000)",
        "  --login / --no-login    Run claude auth login after creation",
        "  --no-browser            Print OAuth URL instead of auto-opening a browser during login",
        "  --email <email>         Pre-fill email during login",
        "  --sso                   Use SSO login",
        "  --shim                  Also install a claude-<slug> terminal shim",
        "  --shim-dir <dir>        Override shim output directory",
        "  --force                 Overwrite existing unmanaged shim file"
      ].join("\n");
    case "login":
      return [
        "Usage: claude-multiuser login [slug] [options]",
        "",
        "Runs isolated `claude auth login --claudeai` for the profile and verifies credentials.",
        "Works in desktop terminals and over headless SSH (copy URL + paste code).",
        "",
        "Options:",
        "  --no-browser            Hint Claude not to launch a local browser (BROWSER=false)",
        "  --email <email>         Pre-fill email address",
        "  --sso                   Sign in via SSO",
        "  --timeout <duration>    Timeout (seconds by default, or suffix e.g. 180s, 3m, 5000ms)"
      ].join("\n");
    case "list":
      return [
        "Usage: claude-multiuser list [options]",
        "",
        "Lists all effective Claude profiles (opencode.jsonc, registry, ~/.claudeN auto-discovery).",
        "",
        "Options:",
        "  --check-auth            Check live authentication status for each profile",
        "  --json                  Output JSON"
      ].join("\n");
    case "status":
      return [
        "Usage: claude-multiuser status [slug] [options]",
        "",
        "Inspects authentication status and resolved Claude CLI binary path.",
        "",
        "Options:",
        "  --usage                 Fetch live Quota & resets summary (claude -p /usage)",
        "  --strict                Exit with code 1 if any checked profile is not authenticated",
        "  --json                  Output JSON"
      ].join("\n");
    case "remove":
      return [
        "Usage: claude-multiuser remove [slug] [options]  (alias: rm)",
        "",
        "Removes a profile from claude-multiuser.json. Built-in ~/.claude is always refused.",
        "",
        "Options:",
        "  -y, --yes               Skip confirmation prompt (required in non-TTY)",
        "  --delete-dir, --purge   Also permanently delete the profile folder on disk",
        "  --logout                Run `claude auth logout` for the profile before removal",
        "  --remove-shim           Also remove the installed claude-<slug> terminal shim",
        "  --shim-dir <dir>        Override shim directory when removing shim",
        "  --force                 Force shim removal if unmanaged"
      ].join("\n");
    case "shim":
      return [
        "Usage: claude-multiuser shim <slug> [options]",
        "",
        "Creates `claude-<slug>.cmd` (Windows) or `claude-<slug>` (macOS/Linux, 0o755)",
        "that sets CLAUDE_CONFIG_DIR and strips API key env vars before exec'ing claude.",
        "",
        "Options:",
        "  --shim-dir <dir>        Target directory (default ~/.local/bin or %USERPROFILE%\\.local\\bin)",
        "  --remove                Remove the installed shim",
        "  --force                 Overwrite or remove an existing unmanaged file"
      ].join("\n");
    default:
      return renderGlobalHelp(readPackageVersion());
  }
}
function splitCommandAndRest(argv) {
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--") {
      return { subcommand: null, rest: argv };
    }
    if (GLOBAL_VALUE_FLAGS.has(arg)) {
      i += 1;
      continue;
    }
    if (arg.startsWith("-")) {
      continue;
    }
    const canonical = SUBCOMMAND_ALIASES[arg] ?? arg;
    return {
      subcommand: canonical,
      rest: [...argv.slice(0, i), ...argv.slice(i + 1)]
    };
  }
  return { subcommand: null, rest: argv };
}
function createPromptHelper(ctx) {
  if (ctx.io?.prompt) {
    const customPrompt = ctx.io.prompt;
    const promptFn2 = async (question, defaultValue) => {
      const answer = await customPrompt(question, defaultValue);
      const trimmed = typeof answer === "string" ? answer.trim() : "";
      return trimmed || (defaultValue ?? "");
    };
    const confirmFn2 = ctx.io.confirm ?? (async (question, defaultYes = false) => {
      const suffix = defaultYes ? " [Y/n]: " : " [y/N]: ";
      const answer = (await customPrompt(`${question}${suffix}`, defaultYes ? "y" : "n")).trim().toLowerCase();
      if (!answer) return defaultYes;
      return answer === "y" || answer === "yes";
    });
    return { prompt: promptFn2, confirm: confirmFn2, close: () => {
    } };
  }
  let rl;
  const getRl = () => {
    if (!rl) {
      rl = createInterface({
        input: ctx.stdin,
        output: ctx.stderr
      });
    }
    return rl;
  };
  const promptFn = async (question, defaultValue) => {
    const suffix = defaultValue !== void 0 ? ` [${defaultValue}]: ` : ": ";
    const answer = await getRl().question(`${question}${suffix}`);
    const trimmed = answer.trim();
    return trimmed || (defaultValue ?? "");
  };
  const confirmFn = ctx.io?.confirm ?? (async (question, defaultYes = false) => {
    const suffix = defaultYes ? " [Y/n]: " : " [y/N]: ";
    const answer = (await getRl().question(`${question}${suffix}`)).trim().toLowerCase();
    if (!answer) return defaultYes;
    return answer === "y" || answer === "yes";
  });
  return {
    prompt: promptFn,
    confirm: confirmFn,
    close: () => {
      try {
        rl?.close();
      } catch {
      }
    }
  };
}
function killLoginChild(proc, platform, execFileFn) {
  if (!proc.pid) return;
  if (proc.exitCode !== null || proc.signalCode !== null) return;
  if (platform === "win32") {
    execFileFn("taskkill", ["/PID", String(proc.pid), "/T", "/F"], { windowsHide: true }, () => {
    });
    return;
  }
  try {
    proc.kill("SIGTERM");
  } catch {
  }
  const timer = setTimeout(() => {
    if (proc.exitCode === null && proc.signalCode === null) {
      try {
        proc.kill("SIGKILL");
      } catch {
      }
    }
  }, 1500);
  timer.unref?.();
}
async function runProfileLoginFlow(ctx, global, profile, opts) {
  ensureSecureProfileDir(profile.configDir);
  const resolved = resolveClaudeBinary({
    claudePath: opts.effectiveClaudePath,
    env: ctx.env,
    platform: ctx.platform,
    homeDir: global.homeDir
  });
  if (!ctx.io?.spawnFn && resolved.resolvedPath === null) {
    return {
      ok: false,
      exitCode: EXIT_FAIL,
      message: "Claude Code CLI binary (`claude`) was not found on PATH or standard install locations. Install Claude Code CLI or pass --claude-bin <path>."
    };
  }
  const loginEnv = buildClaudeAuthEnv(profile.configDir, ctx.env, {
    autoCompactWindow: profile.autoCompactWindow
  });
  if (opts.noBrowser) {
    loginEnv.BROWSER = "false";
  }
  if (ctx.isTTY) {
    const loginArgs = ["auth", "login", "--claudeai"];
    if (opts.email?.trim()) {
      loginArgs.push("--email", opts.email.trim());
    }
    if (opts.sso) {
      loginArgs.push("--sso");
    }
    if (!global.json) {
      writeOut(
        ctx.stderr,
        `Signing in to "${profile.name}" (${profile.id}) [CLAUDE_CONFIG_DIR=${profile.configDir}]...`
      );
      if (opts.noBrowser) {
        writeOut(
          ctx.stderr,
          "No-browser mode: copy the URL printed below into any browser and paste the verification code here."
        );
      }
    }
    const execFileFn = ctx.io?.execFileFn ?? childProcess.execFile;
    const runResult = await new Promise(
      (resolvePromise) => {
        let child;
        try {
          child = spawnResolvedClaude(
            resolved,
            loginArgs,
            {
              cwd: ctx.cwd,
              env: loginEnv,
              stdio: "inherit"
            },
            ctx.io?.spawnFn
          );
        } catch (err) {
          resolvePromise({
            code: 1,
            error: err instanceof Error ? err.message : String(err)
          });
          return;
        }
        let settled = false;
        const timer = setTimeout(() => {
          if (settled) return;
          settled = true;
          killLoginChild(child, ctx.platform, execFileFn);
          resolvePromise({
            code: 1,
            timedOut: true,
            error: `Claude sign-in timed out after ${Math.round(opts.timeoutMs / 1e3)}s`
          });
        }, opts.timeoutMs);
        child.on("error", (err) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolvePromise({
            code: 1,
            error: err instanceof Error ? err.message : String(err)
          });
        });
        child.on("close", (code) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolvePromise({ code });
        });
      }
    );
    if (runResult.error || runResult.code !== 0) {
      return {
        ok: false,
        exitCode: EXIT_FAIL,
        message: runResult.error || `claude auth login exited with code ${runResult.code ?? "null"}`
      };
    }
    const auth = await getProfileAuthStatus(profile, {
      cwd: ctx.cwd,
      env: ctx.env,
      claudePath: opts.effectiveClaudePath,
      platform: ctx.platform,
      homeDir: global.homeDir,
      resolvedBinary: ctx.io?.spawnFn ? void 0 : resolved,
      spawnFn: ctx.io?.spawnFn,
      execFileFn: ctx.io?.execFileFn,
      now: ctx.io?.now
    });
    if (auth.status !== "authenticated") {
      return {
        ok: false,
        exitCode: EXIT_FAIL,
        auth,
        message: auth.message || `claude auth login exited 0, but profile "${profile.id}" status is ${auth.status}`
      };
    }
    return {
      ok: true,
      exitCode: EXIT_OK,
      auth,
      message: auth.accountEmail ? `Signed in to "${profile.name}" (${profile.id}) as ${auth.accountEmail}` : `Signed in to "${profile.name}" (${profile.id})`
    };
  }
  let printedUrl = null;
  let codePromptPending = false;
  const prompter = ctx.io?.prompt ? createPromptHelper(ctx) : void 0;
  const manager = new AuthLoginManager({
    cwd: ctx.cwd,
    env: loginEnv,
    claudePath: opts.effectiveClaudePath,
    platform: ctx.platform,
    homeDir: global.homeDir,
    timeoutMs: opts.timeoutMs,
    now: ctx.io?.now,
    spawnFn: ctx.io?.spawnFn,
    execFileFn: ctx.io?.execFileFn,
    resolvedBinary: ctx.io?.spawnFn ? void 0 : resolved
  });
  try {
    const job = manager.startLogin({
      profile,
      email: opts.email,
      sso: opts.sso,
      timeoutMs: opts.timeoutMs,
      onProgress: (ev) => {
        if (ev.authUrl && ev.authUrl !== printedUrl) {
          printedUrl = ev.authUrl;
          if (!global.json) {
            writeOut(ctx.stderr, `Open this URL in your browser to sign in:
  ${ev.authUrl}`);
          }
        }
        if (ev.status === "awaiting_code" && ev.needsCode && !codePromptPending && prompter) {
          codePromptPending = true;
          void prompter.prompt("Paste authorization code").then((code) => {
            if (code.trim()) {
              job.submitCode(code);
            }
          }).catch(() => {
          });
        }
      }
    });
    const final = await job.completion;
    if (final.status === "succeeded") {
      return {
        ok: true,
        exitCode: EXIT_OK,
        auth: final.authInfo,
        authUrl: final.authUrl,
        message: final.authInfo?.accountEmail ? `Signed in to "${profile.name}" (${profile.id}) as ${final.authInfo.accountEmail}` : `Signed in to "${profile.name}" (${profile.id})`
      };
    }
    return {
      ok: false,
      exitCode: EXIT_FAIL,
      auth: final.authInfo,
      authUrl: final.authUrl,
      message: final.message || `Sign-in failed (${final.status})`
    };
  } finally {
    prompter?.close();
    manager.disposeAll();
  }
}
async function runLogoutBestEffort(ctx, global, profile, effectiveClaudePath) {
  if (!existsSync(profile.configDir)) {
    return { attempted: false, ok: true };
  }
  const resolved = resolveClaudeBinary({
    claudePath: effectiveClaudePath,
    env: ctx.env,
    platform: ctx.platform,
    homeDir: global.homeDir
  });
  if (!ctx.io?.spawnFn && resolved.resolvedPath === null) {
    return { attempted: false, ok: false, message: "Claude binary not found for logout" };
  }
  const env = buildClaudeAuthEnv(profile.configDir, ctx.env);
  const execFileFn = ctx.io?.execFileFn ?? childProcess.execFile;
  return new Promise((resolvePromise) => {
    let child;
    try {
      child = spawnResolvedClaude(
        resolved,
        ["auth", "logout"],
        {
          cwd: ctx.cwd,
          env,
          stdio: ["ignore", "pipe", "pipe"],
          windowsHide: true
        },
        ctx.io?.spawnFn
      );
    } catch (err) {
      resolvePromise({
        attempted: true,
        ok: false,
        message: err instanceof Error ? err.message : String(err)
      });
      return;
    }
    let stderr = "";
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      killLoginChild(child, ctx.platform, execFileFn);
      resolvePromise({ attempted: true, ok: false, message: "claude auth logout timed out" });
    }, 1e4);
    child.stderr?.on("data", (chunk) => {
      stderr += typeof chunk === "string" ? chunk : chunk.toString("utf8");
    });
    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolvePromise({
        attempted: true,
        ok: false,
        message: err instanceof Error ? err.message : String(err)
      });
    });
    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolvePromise({
        attempted: true,
        ok: code === 0,
        ...code !== 0 && stderr.trim() ? { message: stderr.trim() } : {}
      });
    });
  });
}
async function handleAdd(ctx, global, values, positionals, tokens) {
  if (positionals.length > 1) {
    emitError(ctx, global.json, `Unexpected extra arguments: ${positionals.slice(1).join(" ")}`);
    return EXIT_USAGE;
  }
  const effective = resolveEffectiveProfiles({
    homeDir: global.homeDir,
    env: ctx.env,
    registryPath: global.registryPath,
    platform: ctx.platform
  });
  const effectiveClaudePath = global.claudeBin ?? effective.registry.claudePath;
  let explicitLogin;
  for (const tok of tokens) {
    if (tok.kind === "option") {
      if (tok.name === "login") explicitLogin = true;
      else if (tok.name === "no-login") explicitLogin = false;
    }
  }
  const rawAutoCompact = values["auto-compact"];
  let autoCompactWindow;
  if (rawAutoCompact !== void 0) {
    const n = Number(rawAutoCompact);
    if (!Number.isFinite(n) || n <= 0) {
      emitError(ctx, global.json, `Invalid --auto-compact value "${rawAutoCompact}": expected positive integer.`);
      return EXIT_USAGE;
    }
    autoCompactWindow = Math.round(n);
  }
  let slug = positionals[0]?.trim() ?? "";
  let displayName = typeof values.name === "string" ? values.name.trim() : "";
  let configDir = typeof values.dir === "string" && values.dir.trim() ? resolveUserPath(values.dir, global.homeDir, ctx.cwd) : "";
  let wantLogin = explicitLogin;
  let wantShim = Boolean(values.shim);
  const shimDir = typeof values["shim-dir"] === "string" && values["shim-dir"].trim() ? resolveUserPath(values["shim-dir"], global.homeDir, ctx.cwd) : void 0;
  const force = Boolean(values.force);
  if (slug) {
    if (isBuiltInTarget(slug)) {
      emitError(
        ctx,
        global.json,
        `Profile ID "${slug}" is reserved; built-in "claude-agent" (~/.claude) is never modified.`
      );
      return EXIT_USAGE;
    }
    const slugRes = validateProfileSlug(slug);
    if (!slugRes.ok) {
      emitError(ctx, global.json, slugRes.error);
      return EXIT_USAGE;
    }
    slug = slugRes.id;
    if (!displayName) {
      displayName = formatDefaultProfileName(slug);
    }
    wantLogin = wantLogin ?? false;
  } else {
    if (!ctx.isTTY) {
      emitError(
        ctx,
        global.json,
        "Missing profile slug in non-interactive mode. Usage: claude-multiuser add <slug> [options]"
      );
      return EXIT_USAGE;
    }
    const prompter = createPromptHelper(ctx);
    try {
      if (!displayName) {
        displayName = (await prompter.prompt("Display name (e.g. Work, Claude 2)", "")).trim();
      }
      const existingIds = new Set(effective.profiles.map((p) => p.id));
      let defaultSlug = displayName ? suggestProfileSlug(displayName) : "claude2";
      if (!displayName) {
        let idx = 2;
        while (existingIds.has(`claude${idx}`)) idx += 1;
        defaultSlug = `claude${idx}`;
      }
      while (true) {
        const enteredSlug = (await prompter.prompt("Profile ID (slug)", defaultSlug)).trim();
        if (isBuiltInTarget(enteredSlug)) {
          writeOut(
            ctx.stderr,
            `ID "${enteredSlug}" is reserved so built-in ~/.claude remains untouched.`
          );
          continue;
        }
        const check = validateProfileSlug(enteredSlug);
        if (!check.ok) {
          writeOut(ctx.stderr, check.error);
          continue;
        }
        if (existingIds.has(check.id)) {
          writeOut(ctx.stderr, `Profile "${check.id}" already exists.`);
          continue;
        }
        slug = check.id;
        break;
      }
      if (!displayName) {
        displayName = formatDefaultProfileName(slug);
      }
      if (!configDir) {
        const defaultDir = deriveDefaultConfigDir(slug, global.homeDir);
        while (true) {
          const rawDir = await prompter.prompt("Config directory", defaultDir);
          const resolvedDir = resolveUserPath(rawDir, global.homeDir, ctx.cwd);
          const dirCheck = validateProfileConfigDir(resolvedDir, {
            homeDir: global.homeDir,
            registryPath: effective.registryPath,
            existingDirs: effective.profiles,
            platform: ctx.platform
          });
          if (!dirCheck.ok) {
            writeOut(ctx.stderr, dirCheck.error);
            continue;
          }
          configDir = dirCheck.configDir;
          break;
        }
      }
      if (wantLogin === void 0) {
        wantLogin = await prompter.confirm("Sign in to Claude now?", true);
      }
      if (!values.shim) {
        wantShim = await prompter.confirm(`Install terminal shim command (claude-${slug})?`, false);
      }
    } finally {
      prompter.close();
    }
  }
  let added;
  try {
    added = await addProfileToRegistry({
      name: displayName,
      id: slug,
      ...configDir ? { configDir } : {},
      ...autoCompactWindow !== void 0 ? { autoCompactWindow } : {},
      homeDir: global.homeDir,
      env: ctx.env,
      registryPath: global.registryPath,
      platform: ctx.platform
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    emitError(ctx, global.json, msg);
    return isValidationOrProtectedError(msg) ? EXIT_USAGE : EXIT_FAIL;
  }
  let shimResult;
  if (wantShim) {
    try {
      shimResult = installProfileShim({
        slug: added.profile.id,
        configDir: added.profile.configDir,
        shimDir,
        claudePath: effectiveClaudePath,
        autoCompactWindow: added.profile.autoCompactWindow,
        force,
        homeDir: global.homeDir,
        env: ctx.env,
        platform: ctx.platform
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      emitError(ctx, global.json, `Profile added, but failed to install shim: ${msg}`);
      return EXIT_FAIL;
    }
  }
  let loginResult;
  if (wantLogin) {
    loginResult = await runProfileLoginFlow(ctx, global, added.profile, {
      noBrowser: Boolean(values["no-browser"]),
      email: typeof values.email === "string" ? values.email : void 0,
      sso: Boolean(values.sso),
      timeoutMs: DEFAULT_LOGIN_TIMEOUT_MS,
      effectiveClaudePath
    });
  }
  if (global.json) {
    writeJson(ctx.stdout, {
      ok: loginResult ? loginResult.ok : true,
      profile: added.profile,
      registryPath: added.registryPath,
      ...shimResult ? { shim: shimResult } : {},
      ...loginResult ? { login: loginResult } : {}
    });
  } else {
    writeOut(ctx.stdout, `Added profile "${added.profile.name}" (${added.profile.id})`);
    writeOut(ctx.stdout, `  Config Dir:   ${added.profile.configDir}`);
    writeOut(ctx.stdout, `  Auto-Compact: ${added.profile.autoCompactWindow}`);
    writeOut(ctx.stdout, `  Registry:     ${added.registryPath}`);
    if (shimResult) {
      writeOut(ctx.stdout, `  Shim:         ${shimResult.shimPath}`);
      if (!isDirOnPath(shimResult.shimDir, ctx.env, ctx.platform)) {
        writeOut(
          ctx.stdout,
          `  Tip: Add ${shimResult.shimDir} to PATH to run "${shimResult.fileName}" directly.`
        );
      }
    }
    if (loginResult) {
      writeOut(loginResult.ok ? ctx.stdout : ctx.stderr, `  Login:        ${loginResult.message}`);
    } else {
      writeOut(ctx.stdout, `  Next step:    claude-multiuser login ${added.profile.id}`);
    }
    writeOut(ctx.stdout, 'Note: Built-in "claude-agent" (~/.claude) was not modified.');
  }
  return loginResult && !loginResult.ok ? loginResult.exitCode : EXIT_OK;
}
async function handleLogin(ctx, global, values, positionals) {
  if (positionals.length > 1) {
    emitError(ctx, global.json, `Unexpected extra arguments: ${positionals.slice(1).join(" ")}`);
    return EXIT_USAGE;
  }
  let timeoutMs;
  try {
    timeoutMs = parseTimeoutMs(values.timeout);
  } catch (err) {
    emitError(ctx, global.json, err instanceof Error ? err.message : String(err));
    return EXIT_USAGE;
  }
  const effective = resolveEffectiveProfiles({
    homeDir: global.homeDir,
    env: ctx.env,
    registryPath: global.registryPath,
    platform: ctx.platform
  });
  const effectiveClaudePath = global.claudeBin ?? effective.registry.claudePath;
  let targetSlug = positionals[0]?.trim() ?? "";
  if (targetSlug) {
    if (isBuiltInTarget(targetSlug)) {
      emitError(
        ctx,
        global.json,
        `Refusing to manage "${targetSlug}": built-in "claude-agent" (~/.claude) is untouched.`
      );
      return EXIT_USAGE;
    }
  } else {
    if (!ctx.isTTY) {
      emitError(ctx, global.json, "Missing profile slug. Usage: claude-multiuser login <slug>");
      return EXIT_USAGE;
    }
    if (effective.profiles.length === 0) {
      emitError(ctx, global.json, "No profiles configured. Create one first with: claude-multiuser add");
      return EXIT_FAIL;
    }
    if (effective.profiles.length === 1) {
      targetSlug = effective.profiles[0].id;
    } else {
      const prompter = createPromptHelper(ctx);
      try {
        writeOut(ctx.stderr, "Select a Claude profile to sign in:");
        effective.profiles.forEach((p, idx) => {
          writeOut(ctx.stderr, `  ${idx + 1}. ${p.id} (${p.name}) — ${p.configDir}`);
        });
        const choice = await prompter.prompt("Profile ID or number", effective.profiles[0].id);
        const num = Number(choice);
        if (Number.isInteger(num) && num >= 1 && num <= effective.profiles.length) {
          targetSlug = effective.profiles[num - 1].id;
        } else {
          targetSlug = choice.trim();
        }
      } finally {
        prompter.close();
      }
    }
  }
  const profile = effective.profiles.find((p) => p.id === targetSlug);
  if (!profile) {
    emitError(
      ctx,
      global.json,
      `Unknown Claude profile "${targetSlug}". Run "claude-multiuser list" or "claude-multiuser add ${targetSlug}".`
    );
    return EXIT_FAIL;
  }
  const res = await runProfileLoginFlow(ctx, global, profile, {
    noBrowser: Boolean(values["no-browser"]),
    email: typeof values.email === "string" ? values.email : void 0,
    sso: Boolean(values.sso),
    timeoutMs,
    effectiveClaudePath
  });
  if (global.json) {
    writeJson(ctx.stdout, {
      ok: res.ok,
      profileId: profile.id,
      configDir: profile.configDir,
      message: res.message,
      ...res.auth ? { auth: res.auth } : {},
      ...res.authUrl ? { authUrl: res.authUrl } : {}
    });
  } else {
    writeOut(res.ok ? ctx.stdout : ctx.stderr, res.message);
  }
  return res.exitCode;
}
function formatTable(headers, rows) {
  const widths = headers.map(
    (h, i) => Math.max(h.length, ...rows.map((r) => (r[i] ?? "").length))
  );
  const formatRow = (cols) => cols.map((c, i) => c.padEnd(widths[i] ?? c.length)).join("  ").trimEnd();
  const sep = widths.map((w) => "-".repeat(w)).join("  ");
  return [formatRow(headers), sep, ...rows.map(formatRow)];
}
function formatAuthShort(auth) {
  switch (auth.status) {
    case "authenticated": {
      const details = [auth.accountEmail, auth.subscriptionType].filter(Boolean).join(" · ");
      return details ? `authenticated (${details})` : "authenticated";
    }
    case "expired":
      return auth.accountEmail ? `expired (${auth.accountEmail})` : "expired";
    case "unauthenticated":
      return "unauthenticated";
    default:
      return auth.message ? `unknown (${auth.message})` : "unknown";
  }
}
async function handleList(ctx, global, values, positionals) {
  if (positionals.length > 0) {
    emitError(ctx, global.json, `Unexpected arguments for list: ${positionals.join(" ")}`);
    return EXIT_USAGE;
  }
  const checkAuth = Boolean(values["check-auth"]);
  const effective = resolveEffectiveProfiles({
    homeDir: global.homeDir,
    env: ctx.env,
    registryPath: global.registryPath,
    platform: ctx.platform
  });
  const effectiveClaudePath = global.claudeBin ?? effective.registry.claudePath;
  let authById;
  if (checkAuth && effective.profiles.length > 0) {
    const resolved = resolveClaudeBinary({
      claudePath: effectiveClaudePath,
      env: ctx.env,
      platform: ctx.platform,
      homeDir: global.homeDir
    });
    const entries = await Promise.all(
      effective.profiles.map(async (p) => {
        const auth = await getProfileAuthStatus(p, {
          cwd: ctx.cwd,
          env: ctx.env,
          claudePath: effectiveClaudePath,
          platform: ctx.platform,
          homeDir: global.homeDir,
          resolvedBinary: ctx.io?.spawnFn ? void 0 : resolved,
          spawnFn: ctx.io?.spawnFn,
          execFileFn: ctx.io?.execFileFn,
          now: ctx.io?.now
        });
        return [p.id, auth];
      })
    );
    authById = new Map(entries);
  }
  const enriched = effective.profiles.map((p) => {
    const meta = effective.metadataById[p.id] ?? {
      source: "custom",
      removable: true
    };
    const auth = authById?.get(p.id);
    return {
      ...p,
      source: meta.source,
      removable: meta.removable,
      ...auth ? { auth } : {}
    };
  });
  if (global.json) {
    writeJson(ctx.stdout, {
      registryPath: effective.registryPath,
      untouchedBuiltIn: {
        id: "claude-agent",
        configDir: join(global.homeDir, ".claude")
      },
      profiles: enriched
    });
    return EXIT_OK;
  }
  if (enriched.length === 0) {
    writeOut(ctx.stdout, "No multiuser Claude profiles configured.");
  } else {
    const headers = checkAuth ? ["ID", "Name", "Source", "Config Dir", "Auto-Compact", "Auth"] : ["ID", "Name", "Source", "Config Dir", "Auto-Compact"];
    const rows = enriched.map((p) => {
      const base = [
        p.id,
        p.name,
        p.source,
        p.configDir,
        String(p.autoCompactWindow)
      ];
      if (checkAuth) {
        base.push(p.auth ? formatAuthShort(p.auth) : "unknown");
      }
      return base;
    });
    for (const line of formatTable(headers, rows)) {
      writeOut(ctx.stdout, line);
    }
  }
  writeOut(ctx.stdout, "");
  writeOut(ctx.stdout, `Registry: ${effective.registryPath}`);
  writeOut(
    ctx.stdout,
    `Note: Built-in "claude-agent" (${join(global.homeDir, ".claude")}) is untouched.`
  );
  return EXIT_OK;
}
function createResolvedUsageRunner(resolvedBinary, timeoutMs, platform, execFileFn) {
  return (input) => new Promise((resolvePromise, reject) => {
    let child;
    try {
      child = spawnResolvedClaude(resolvedBinary, ["-p", "/usage", "--output-format", "json"], {
        cwd: input.cwd,
        env: input.env,
        stdio: ["ignore", "pipe", "pipe"],
        windowsHide: true
      });
    } catch (err) {
      reject(err);
      return;
    }
    let stdout = "";
    let stderr = "";
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      killLoginChild(child, platform, execFileFn);
      reject(new Error(`claude /usage timed out after ${Math.round(timeoutMs / 1e3)}s`));
    }, timeoutMs);
    child.stdout?.on("data", (chunk) => {
      stdout += typeof chunk === "string" ? chunk : chunk.toString("utf8");
    });
    child.stderr?.on("data", (chunk) => {
      stderr += typeof chunk === "string" ? chunk : chunk.toString("utf8");
    });
    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolvePromise({ stdout, stderr, code });
    });
  });
}
async function handleStatus(ctx, global, values, positionals) {
  if (positionals.length > 1) {
    emitError(ctx, global.json, `Unexpected extra arguments: ${positionals.slice(1).join(" ")}`);
    return EXIT_USAGE;
  }
  const slug = positionals[0]?.trim();
  if (slug && isBuiltInTarget(slug)) {
    emitError(
      ctx,
      global.json,
      `Refusing to inspect "${slug}": built-in "claude-agent" (~/.claude) is untouched by claude-multiuser.`
    );
    return EXIT_USAGE;
  }
  const wantUsage = Boolean(values.usage);
  const strict = Boolean(values.strict);
  const effective = resolveEffectiveProfiles({
    homeDir: global.homeDir,
    env: ctx.env,
    registryPath: global.registryPath,
    platform: ctx.platform
  });
  const effectiveClaudePath = global.claudeBin ?? effective.registry.claudePath;
  let targets;
  if (slug) {
    const match = effective.profiles.find((p) => p.id === slug);
    if (!match) {
      emitError(ctx, global.json, `Unknown Claude profile "${slug}".`);
      return EXIT_FAIL;
    }
    targets = [match];
  } else {
    targets = effective.profiles;
  }
  const resolvedBinary = resolveClaudeBinary({
    claudePath: effectiveClaudePath,
    env: ctx.env,
    platform: ctx.platform,
    homeDir: global.homeDir
  });
  const usageFetcher = wantUsage ? createClaudeUsageFetcher({
    cwd: ctx.cwd,
    profiles: targets,
    ...ctx.io?.usageRunner ? { runner: ctx.io.usageRunner } : ctx.io?.spawnFn ? { spawnFn: ctx.io.spawnFn } : {
      runner: createResolvedUsageRunner(
        resolvedBinary,
        2e4,
        ctx.platform,
        ctx.io?.execFileFn ?? childProcess.execFile
      )
    },
    now: ctx.io?.now
  }) : void 0;
  const results = await Promise.all(
    targets.map(async (profile) => {
      const auth = await getProfileAuthStatus(profile, {
        cwd: ctx.cwd,
        env: ctx.env,
        claudePath: effectiveClaudePath,
        platform: ctx.platform,
        homeDir: global.homeDir,
        resolvedBinary: ctx.io?.spawnFn ? void 0 : resolvedBinary,
        spawnFn: ctx.io?.spawnFn,
        execFileFn: ctx.io?.execFileFn,
        now: ctx.io?.now
      });
      let usage;
      if (usageFetcher && (auth.status === "authenticated" || Boolean(ctx.io?.usageRunner))) {
        usage = await usageFetcher(profile.id, true);
      }
      const meta = effective.metadataById[profile.id];
      return {
        id: profile.id,
        name: profile.name,
        source: meta?.source ?? "custom",
        configDir: profile.configDir,
        autoCompactWindow: profile.autoCompactWindow,
        auth,
        ...usage ? { usage } : {}
      };
    })
  );
  const allAuthenticated = results.length > 0 && results.every((r) => r.auth.status === "authenticated");
  if (global.json) {
    writeJson(ctx.stdout, {
      registryPath: effective.registryPath,
      claudeBinary: {
        command: resolvedBinary.command,
        resolvedPath: resolvedBinary.resolvedPath,
        kind: resolvedBinary.kind
      },
      authenticated: allAuthenticated,
      profiles: results
    });
  } else {
    const binDisplay = resolvedBinary.resolvedPath ? `${resolvedBinary.resolvedPath} (${resolvedBinary.kind})` : `${resolvedBinary.command} (not found on PATH)`;
    writeOut(ctx.stdout, `Claude CLI: ${binDisplay}`);
    writeOut(ctx.stdout, `Registry:   ${effective.registryPath}`);
    writeOut(ctx.stdout, "");
    if (results.length === 0) {
      writeOut(ctx.stdout, "No multiuser Claude profiles configured.");
    } else {
      for (const item of results) {
        writeOut(
          ctx.stdout,
          `${item.id} (${item.name}) [${item.source}] — ${formatAuthShort(item.auth)}`
        );
        writeOut(ctx.stdout, `  Config Dir: ${item.configDir}`);
        if (item.auth.credentialExpiresAt) {
          writeOut(ctx.stdout, `  Expires:    ${item.auth.credentialExpiresAt}`);
        }
        if (item.auth.message && item.auth.status !== "authenticated") {
          writeOut(ctx.stdout, `  Detail:     ${item.auth.message}`);
        }
        if (item.usage) {
          if (item.usage.error) {
            writeOut(ctx.stdout, `  Usage:      error: ${item.usage.error}`);
          } else {
            for (const b of item.usage.buckets) {
              writeOut(
                ctx.stdout,
                `  Usage:      ${b.label}: ${b.remainingPercent}% left (resets ${b.resetLabel})`
              );
            }
            if (item.usage.activity.length > 0) {
              writeOut(
                ctx.stdout,
                `  Activity:   ${item.usage.activity.map((a) => `${a.window}: ${a.requests} req / ${a.sessions} sessions`).join(" · ")}`
              );
            }
          }
        }
      }
    }
    writeOut(ctx.stdout, "");
    writeOut(
      ctx.stdout,
      `Note: Built-in "claude-agent" (${join(global.homeDir, ".claude")}) is untouched.`
    );
  }
  if (strict && !allAuthenticated) {
    return EXIT_FAIL;
  }
  return EXIT_OK;
}
async function handleRemove(ctx, global, values, positionals) {
  if (positionals.length > 1) {
    emitError(ctx, global.json, `Unexpected extra arguments: ${positionals.slice(1).join(" ")}`);
    return EXIT_USAGE;
  }
  const effective = resolveEffectiveProfiles({
    homeDir: global.homeDir,
    env: ctx.env,
    registryPath: global.registryPath,
    platform: ctx.platform
  });
  const effectiveClaudePath = global.claudeBin ?? effective.registry.claudePath;
  let slug = positionals[0]?.trim() ?? "";
  if (!slug) {
    if (!ctx.isTTY) {
      emitError(
        ctx,
        global.json,
        "Missing profile slug. Usage: claude-multiuser remove <slug> --yes"
      );
      return EXIT_USAGE;
    }
    const removableProfiles = effective.profiles.filter(
      (p) => effective.metadataById[p.id]?.removable !== false
    );
    if (removableProfiles.length === 0) {
      emitError(ctx, global.json, "No removable Claude profiles found.");
      return EXIT_FAIL;
    }
    const prompter = createPromptHelper(ctx);
    try {
      writeOut(ctx.stderr, "Removable Claude profiles:");
      removableProfiles.forEach((p, idx) => {
        writeOut(ctx.stderr, `  ${idx + 1}. ${p.id} (${p.name}) — ${p.configDir}`);
      });
      const choice = await prompter.prompt("Profile ID or number to remove");
      const num = Number(choice);
      if (Number.isInteger(num) && num >= 1 && num <= removableProfiles.length) {
        slug = removableProfiles[num - 1].id;
      } else {
        slug = choice.trim();
      }
    } finally {
      prompter.close();
    }
  }
  if (isBuiltInTarget(slug) || RESERVED_PROFILE_SLUGS.has(slug.toLowerCase())) {
    emitError(
      ctx,
      global.json,
      `Refusing to remove "${slug}": built-in "claude-agent" (~/.claude) can never be removed.`
    );
    return EXIT_USAGE;
  }
  const profile = effective.profiles.find((p) => p.id === slug);
  const meta = effective.metadataById[slug];
  const regEntry = effective.registry.profiles.find((p) => p.id === slug);
  if (!profile && !regEntry) {
    emitError(ctx, global.json, `Unknown Claude profile "${slug}".`);
    return EXIT_FAIL;
  }
  if (meta && !meta.removable) {
    emitError(
      ctx,
      global.json,
      `Profile "${slug}" is defined in opencode.jsonc and cannot be removed via CLI.`
    );
    return EXIT_USAGE;
  }
  const targetConfigDir = profile ? profile.configDir : resolveUserPath(regEntry.configDir, global.homeDir, ctx.cwd);
  const targetName = profile?.name ?? regEntry?.name ?? formatDefaultProfileName(slug);
  const deleteConfigDir = Boolean(values["delete-dir"] || values.purge);
  const wantLogout = Boolean(values.logout);
  const wantRemoveShim = Boolean(values["remove-shim"]);
  const yes = Boolean(values.yes);
  const shimDir = typeof values["shim-dir"] === "string" && values["shim-dir"].trim() ? resolveUserPath(values["shim-dir"], global.homeDir, ctx.cwd) : void 0;
  const force = Boolean(values.force);
  if (!yes) {
    if (!ctx.isTTY) {
      emitError(
        ctx,
        global.json,
        `Confirmation required in non-interactive mode. Pass --yes (-y) to confirm removing "${slug}".`
      );
      return EXIT_USAGE;
    }
    const prompter = createPromptHelper(ctx);
    try {
      const promptMsg = deleteConfigDir ? `Remove profile "${targetName}" (${slug}) and PERMANENTLY DELETE ${targetConfigDir}?` : `Remove profile "${targetName}" (${slug}) from OpenCode registry?`;
      const ok = await prompter.confirm(promptMsg, false);
      if (!ok) {
        if (global.json) {
          writeJson(ctx.stdout, { ok: false, cancelled: true, profileId: slug });
        } else {
          writeOut(ctx.stderr, "Removal cancelled.");
        }
        return EXIT_FAIL;
      }
    } finally {
      prompter.close();
    }
  }
  let logoutResult;
  if (wantLogout) {
    logoutResult = await runLogoutBestEffort(
      ctx,
      global,
      {
        configDir: targetConfigDir,
        autoCompactWindow: profile?.autoCompactWindow ?? DEFAULT_AUTO_COMPACT_WINDOW
      },
      effectiveClaudePath
    );
  }
  let removed;
  try {
    removed = await removeProfileFromRegistry({
      profileId: slug,
      deleteConfigDir,
      homeDir: global.homeDir,
      env: ctx.env,
      registryPath: global.registryPath,
      platform: ctx.platform
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    emitError(ctx, global.json, msg);
    return isValidationOrProtectedError(msg) ? EXIT_USAGE : EXIT_FAIL;
  }
  let shimRemoveResult;
  if (wantRemoveShim) {
    try {
      shimRemoveResult = removeProfileShim({
        slug,
        shimDir,
        force,
        homeDir: global.homeDir,
        env: ctx.env,
        platform: ctx.platform
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      emitError(ctx, global.json, `Profile removed, but failed to remove shim: ${msg}`);
      return EXIT_FAIL;
    }
  }
  if (global.json) {
    writeJson(ctx.stdout, {
      ok: true,
      removedId: removed.removedId,
      deletedConfigDir: removed.deletedConfigDir,
      disabledAutoDiscovery: removed.disabledAutoDiscovery,
      registryPath: removed.registryPath,
      ...logoutResult ? { logout: logoutResult } : {},
      ...shimRemoveResult ? { shim: shimRemoveResult } : {}
    });
  } else {
    writeOut(ctx.stdout, `Removed profile "${removed.removedId}".`);
    if (removed.deletedConfigDir) {
      writeOut(ctx.stdout, `  Deleted folder: ${targetConfigDir}`);
    } else {
      writeOut(ctx.stdout, `  Kept folder:    ${targetConfigDir}`);
    }
    if (removed.disabledAutoDiscovery) {
      writeOut(ctx.stdout, `  Suppressed auto-discovery in ${removed.registryPath}`);
    }
    if (logoutResult?.attempted) {
      writeOut(
        ctx.stdout,
        logoutResult.ok ? "  Logged out of Claude credentials." : `  Logout warning: ${logoutResult.message ?? "failed"}`
      );
    }
    if (shimRemoveResult) {
      writeOut(
        ctx.stdout,
        shimRemoveResult.removed ? `  Removed shim:   ${shimRemoveResult.shimPath}` : `  Shim not found: ${shimRemoveResult.shimPath}`
      );
    }
    writeOut(ctx.stdout, 'Note: Built-in "claude-agent" (~/.claude) was not modified.');
  }
  return EXIT_OK;
}
async function handleShim(ctx, global, values, positionals) {
  if (positionals.length !== 1) {
    emitError(ctx, global.json, "Missing profile slug. Usage: claude-multiuser shim <slug> [options]");
    return EXIT_USAGE;
  }
  const rawSlug = positionals[0].trim();
  if (isBuiltInTarget(rawSlug) || RESERVED_PROFILE_SLUGS.has(rawSlug.toLowerCase())) {
    emitError(
      ctx,
      global.json,
      `Refusing to create/remove shim for "${rawSlug}": built-in "claude-agent" (~/.claude) is untouched.`
    );
    return EXIT_USAGE;
  }
  const slugCheck = validateProfileSlug(rawSlug);
  if (!slugCheck.ok) {
    emitError(ctx, global.json, slugCheck.error);
    return EXIT_USAGE;
  }
  const slug = slugCheck.id;
  const remove = Boolean(values.remove);
  const force = Boolean(values.force);
  const shimDir = typeof values["shim-dir"] === "string" && values["shim-dir"].trim() ? resolveUserPath(values["shim-dir"], global.homeDir, ctx.cwd) : void 0;
  if (remove) {
    try {
      const res = removeProfileShim({
        slug,
        shimDir,
        force,
        homeDir: global.homeDir,
        env: ctx.env,
        platform: ctx.platform
      });
      if (global.json) {
        writeJson(ctx.stdout, { ok: true, action: "remove", ...res });
      } else {
        writeOut(
          ctx.stdout,
          res.removed ? `Removed terminal shim: ${res.shimPath}` : `No terminal shim found at ${res.shimPath}`
        );
      }
      return EXIT_OK;
    } catch (err) {
      emitError(ctx, global.json, err instanceof Error ? err.message : String(err));
      return EXIT_FAIL;
    }
  }
  const effective = resolveEffectiveProfiles({
    homeDir: global.homeDir,
    env: ctx.env,
    registryPath: global.registryPath,
    platform: ctx.platform
  });
  const profile = effective.profiles.find((p) => p.id === slug);
  if (!profile) {
    emitError(
      ctx,
      global.json,
      `Unknown Claude profile "${slug}". Create it first with: claude-multiuser add ${slug}`
    );
    return EXIT_FAIL;
  }
  const effectiveClaudePath = global.claudeBin ?? effective.registry.claudePath;
  try {
    const res = installProfileShim({
      slug: profile.id,
      configDir: profile.configDir,
      shimDir,
      claudePath: effectiveClaudePath,
      autoCompactWindow: profile.autoCompactWindow,
      force,
      homeDir: global.homeDir,
      env: ctx.env,
      platform: ctx.platform
    });
    if (global.json) {
      writeJson(ctx.stdout, {
        ok: true,
        action: "install",
        profileId: profile.id,
        configDir: profile.configDir,
        onPath: isDirOnPath(res.shimDir, ctx.env, ctx.platform),
        ...res
      });
    } else {
      writeOut(ctx.stdout, `Installed terminal shim for "${profile.name}" (${profile.id}):`);
      writeOut(ctx.stdout, `  Path:       ${res.shimPath}`);
      writeOut(ctx.stdout, `  Config Dir: ${profile.configDir}`);
      if (!isDirOnPath(res.shimDir, ctx.env, ctx.platform)) {
        writeOut(
          ctx.stdout,
          `  Tip: Add ${res.shimDir} to PATH to run "${res.fileName}" directly.`
        );
      }
    }
    return EXIT_OK;
  } catch (err) {
    emitError(ctx, global.json, err instanceof Error ? err.message : String(err));
    return EXIT_FAIL;
  }
}
async function runCli(argv, io) {
  const stdout = io?.stdout ?? process$1.stdout;
  const stderr = io?.stderr ?? process$1.stderr;
  const stdin = io?.stdin ?? process$1.stdin;
  const platform = io?.platform ?? process$1.platform;
  const env = io?.env ?? process$1.env;
  const cwd = io?.cwd ?? process$1.cwd();
  const isTTY = io?.isTTY ?? Boolean(stdin?.isTTY);
  const version = io?.version ?? readPackageVersion();
  const ctx = {
    stdout,
    stderr,
    stdin,
    isTTY,
    env,
    cwd,
    platform,
    io
  };
  const { subcommand, rest } = splitCommandAndRest(argv);
  if (!subcommand) {
    let parsed2;
    try {
      parsed2 = parseArgs({
        args: [...argv],
        options: GLOBAL_OPTIONS,
        strict: true,
        allowPositionals: true
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const wantJson = argv.includes("--json");
      emitError(ctx, wantJson, msg);
      return EXIT_USAGE;
    }
    if (parsed2.values.version) {
      if (parsed2.values.json) {
        writeJson(stdout, { version });
      } else {
        writeOut(stdout, version);
      }
      return EXIT_OK;
    }
    writeOut(stdout, renderGlobalHelp(version));
    return EXIT_OK;
  }
  if (subcommand === "help") {
    let parsedHelp;
    try {
      parsedHelp = parseArgs({
        args: [...rest],
        options: GLOBAL_OPTIONS,
        strict: true,
        allowPositionals: true
      });
    } catch (err) {
      emitError(ctx, rest.includes("--json"), err instanceof Error ? err.message : String(err));
      return EXIT_USAGE;
    }
    const topicRaw = parsedHelp.positionals[0];
    const topic = topicRaw ? SUBCOMMAND_ALIASES[topicRaw] ?? topicRaw : void 0;
    if (topic && !SUBCOMMAND_OPTIONS[topic]) {
      emitError(ctx, Boolean(parsedHelp.values.json), `Unknown command "${topicRaw}".`);
      return EXIT_USAGE;
    }
    writeOut(stdout, topic ? renderCommandHelp(topic) : renderGlobalHelp(version));
    return EXIT_OK;
  }
  const optionSchema = SUBCOMMAND_OPTIONS[subcommand];
  if (!optionSchema) {
    const wantJson = argv.includes("--json");
    emitError(ctx, wantJson, `Unknown command "${subcommand}". Run "claude-multiuser --help" for usage.`);
    return EXIT_USAGE;
  }
  let parsed;
  try {
    parsed = parseArgs({
      args: [...rest],
      options: optionSchema,
      strict: true,
      allowPositionals: true,
      tokens: true
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    emitError(ctx, rest.includes("--json"), msg);
    return EXIT_USAGE;
  }
  const rawValues = parsed.values;
  const json = Boolean(rawValues.json);
  if (rawValues.version) {
    if (json) writeJson(stdout, { version });
    else writeOut(stdout, version);
    return EXIT_OK;
  }
  if (rawValues.help) {
    writeOut(stdout, renderCommandHelp(subcommand));
    return EXIT_OK;
  }
  const baseHome = resolveBaseHome(platform, env, io?.homeDir);
  const homeDir = typeof rawValues.home === "string" && rawValues.home.trim() ? resolveUserPath(rawValues.home, baseHome, cwd) : baseHome;
  const registryPath = typeof rawValues.registry === "string" && rawValues.registry.trim() ? resolveUserPath(rawValues.registry, homeDir, cwd) : void 0;
  const claudeBin = typeof rawValues["claude-bin"] === "string" && rawValues["claude-bin"].trim() ? rawValues["claude-bin"].trim() : void 0;
  const globalArgs = {
    homeDir,
    registryPath,
    claudeBin,
    json,
    help: false,
    version: false
  };
  switch (subcommand) {
    case "add":
      return handleAdd(
        ctx,
        globalArgs,
        rawValues,
        parsed.positionals,
        parsed.tokens
      );
    case "login":
      return handleLogin(ctx, globalArgs, rawValues, parsed.positionals);
    case "list":
      return handleList(ctx, globalArgs, rawValues, parsed.positionals);
    case "status":
      return handleStatus(ctx, globalArgs, rawValues, parsed.positionals);
    case "remove":
      return handleRemove(ctx, globalArgs, rawValues, parsed.positionals);
    case "shim":
      return handleShim(ctx, globalArgs, rawValues, parsed.positionals);
    default:
      emitError(ctx, json, `Unknown command "${subcommand}".`);
      return EXIT_USAGE;
  }
}
export {
  SHIM_MANAGED_MARKER,
  getProfileShimFileName,
  installProfileShim,
  removeProfileShim,
  renderPosixShim,
  renderWindowsShim,
  resolveDefaultShimDir,
  runCli
};
