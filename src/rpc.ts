import { Rpc } from "@opencode/plugin/rpc"

export type ClaudeApprovalMode = "auto" | "accept-edits" | "default" | "plan"

export type ClaudeProfileSource = "default" | "discovered" | "config" | "custom"

export type ClaudeProfileAuthState = "authenticated" | "unauthenticated" | "expired" | "unknown"

export interface ClaudeProfileAuthInfo {
  readonly status: ClaudeProfileAuthState
  readonly accountEmail: string | null
  readonly subscriptionType: string | null
  readonly credentialExpiresAt: string | null
  readonly checkedAt: number | null
  readonly message: string | null
}

export interface ClaudeProfileInfo {
  readonly id: string
  readonly name: string
  readonly configDir: string
  readonly autoCompactWindow: number
  readonly source?: ClaudeProfileSource
  readonly removable?: boolean
  readonly auth?: ClaudeProfileAuthInfo
}

export type ClaudeLoginPhase =
  | "starting"
  | "awaiting_browser"
  | "awaiting_code"
  | "tty_required"
  | "verifying"
  | "authenticated"
  | "cancelled"
  | "timeout"
  | "error"

export interface ClaudeLoginResult {
  readonly profileId: string
  readonly status: "authenticated" | "cancelled" | "timeout" | "tty_required" | "error"
  readonly auth: ClaudeProfileAuthInfo
  readonly authUrl: string | null
  readonly commandHint: string | null
  readonly message: string | null
}

export interface ClaudeAddProfileInput {
  readonly name: string
  readonly id?: string
  readonly configDir?: string
  readonly autoCompactWindow?: number
}

export interface ClaudeAddProfileOutput {
  readonly profile: ClaudeProfileInfo
  readonly profiles: readonly ClaudeProfileInfo[]
  readonly auth: ClaudeProfileAuthInfo
}

export interface ClaudeRemoveProfileInput {
  readonly profileId: string
  readonly deleteConfigDir?: boolean
  readonly logout?: boolean
}

export interface ClaudeRemoveProfileOutput {
  readonly removedId: string
  readonly deletedConfigDir: boolean
  readonly profiles: readonly ClaudeProfileInfo[]
}

export interface ClaudeGetAuthStatusInput {
  readonly profileId?: string
  readonly force?: boolean
}

export interface ClaudeProfileAuthStatusEntry {
  readonly profileId: string
  readonly auth: ClaudeProfileAuthInfo
}

export interface ClaudeGetAuthStatusOutput {
  readonly statuses: readonly ClaudeProfileAuthStatusEntry[]
}

export interface ClaudeLoginProfileInput {
  readonly profileId: string
  readonly email?: string
  readonly sso?: boolean
  readonly noBrowser?: boolean
  readonly timeoutMs?: number
}

export interface ClaudeSubmitLoginCodeInput {
  readonly profileId: string
  readonly code: string
}

export interface ClaudeSubmitLoginCodeOutput {
  readonly profileId: string
  readonly submitted: boolean
}

export interface ClaudeCancelLoginInput {
  readonly profileId: string
}

export interface ClaudeCancelLoginOutput {
  readonly profileId: string
  readonly cancelled: boolean
}

export interface ClaudeProfilesChangedEvent {
  readonly profiles: readonly ClaudeProfileInfo[]
  readonly reason: "added" | "removed" | "updated"
  readonly profileId: string
}

export interface ClaudeLoginProgressEvent {
  readonly profileId: string
  readonly phase: ClaudeLoginPhase
  readonly authUrl: string | null
  readonly commandHint: string | null
  readonly message: string | null
}

export interface ClaudeAuthChangedEvent {
  readonly profileId: string
  readonly auth: ClaudeProfileAuthInfo
}

/** One rate-limit window Claude Code reported in its stream, e.g. `five_hour`, `seven_day`. */
export interface ClaudeLiveQuotaWindow {
  readonly name: string
  readonly usedPercent: number
  /** Epoch seconds. */
  readonly resetsAt: number | null
  /** `/usage`-style reset text. */
  readonly resetLabel: string | null
}

/** The latest rate-limit data a turn reported for a profile (free: no `/usage` run). */
export interface ClaudeLiveQuota {
  /** When the plugin received it (ms). */
  readonly at: number
  readonly windows: readonly ClaudeLiveQuotaWindow[]
}

/** New rate-limit data arrived for a profile (a turn reported it); refresh its quota card. */
export interface ClaudeUsageChangedEvent {
  readonly profileId: string
  readonly live?: ClaudeLiveQuota
}

export interface ClaudeSessionState {
  readonly sessionID: string
  readonly profileId: string
  readonly profileName: string
  readonly mode: ClaudeApprovalMode
  /** Claude in Chrome (`claude --chrome`) enabled for this session. */
  readonly chrome: boolean
  /** Code Mode: OpenCode's tools relayed to Claude over MCP (on by default). */
  readonly codeModeEnabled: boolean
  /** How many OpenCode tools Claude gets in Code Mode (0 when off or not known yet). */
  readonly relayedToolCount: number
  readonly busy: boolean
  readonly connected: boolean
  readonly claudeSessionId: string | null
  readonly autoCompactWindow: number
  readonly lastError: string | null
}

export interface ClaudeQuotaBucket {
  readonly id: string
  readonly label: string
  readonly usedPercent: number
  readonly remainingPercent: number
  readonly resetLabel: string
}

export interface ClaudeActivityWindow {
  readonly window: string
  readonly requests: number
  readonly sessions: number
}

export interface ClaudeUsageSummary {
  readonly profileId: string
  readonly fetchedAt: number
  readonly buckets: readonly ClaudeQuotaBucket[]
  readonly activity: readonly ClaudeActivityWindow[]
  readonly credentialExpiresAt: string | null
  readonly error: string | null
}

const nullableStringSchema = { anyOf: [{ type: "string" }, { type: "null" }] } as const
const nullableNumberSchema = { anyOf: [{ type: "number" }, { type: "null" }] } as const

const liveQuotaSchema = {
  type: "object",
  properties: {
    at: { type: "number" },
    windows: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          usedPercent: { type: "number" },
          resetsAt: nullableNumberSchema,
          resetLabel: nullableStringSchema,
        },
        required: ["name", "usedPercent", "resetsAt", "resetLabel"],
        additionalProperties: false,
      },
    },
  },
  required: ["at", "windows"],
  additionalProperties: false,
} as const

const approvalModeSchema = {
  type: "string",
  enum: ["auto", "accept-edits", "default", "plan"],
} as const

const profileSourceSchema = {
  type: "string",
  enum: ["default", "discovered", "config", "custom"],
} as const

const profileAuthStateSchema = {
  type: "string",
  enum: ["authenticated", "unauthenticated", "expired", "unknown"],
} as const

const profileAuthInfoSchema = {
  type: "object",
  properties: {
    status: profileAuthStateSchema,
    accountEmail: nullableStringSchema,
    subscriptionType: nullableStringSchema,
    credentialExpiresAt: nullableStringSchema,
    checkedAt: nullableNumberSchema,
    message: nullableStringSchema,
  },
  required: [
    "status",
    "accountEmail",
    "subscriptionType",
    "credentialExpiresAt",
    "checkedAt",
    "message",
  ],
  additionalProperties: false,
} as const

const profileInfoSchema = {
  type: "object",
  properties: {
    id: { type: "string" },
    name: { type: "string" },
    configDir: { type: "string" },
    autoCompactWindow: { type: "number" },
    source: profileSourceSchema,
    removable: { type: "boolean" },
    auth: profileAuthInfoSchema,
  },
  required: ["id", "name", "configDir", "autoCompactWindow"],
  additionalProperties: false,
} as const

const loginPhaseSchema = {
  type: "string",
  enum: [
    "starting",
    "awaiting_browser",
    "awaiting_code",
    "tty_required",
    "verifying",
    "authenticated",
    "cancelled",
    "timeout",
    "error",
  ],
} as const

const loginResultStatusSchema = {
  type: "string",
  enum: ["authenticated", "cancelled", "timeout", "tty_required", "error"],
} as const

const loginResultSchema = {
  type: "object",
  properties: {
    profileId: { type: "string" },
    status: loginResultStatusSchema,
    auth: profileAuthInfoSchema,
    authUrl: nullableStringSchema,
    commandHint: nullableStringSchema,
    message: nullableStringSchema,
  },
  required: ["profileId", "status", "auth", "authUrl", "commandHint", "message"],
  additionalProperties: false,
} as const

const sessionProfileInputSchema = {
  type: "object",
  properties: {
    sessionID: { type: "string" },
    profileId: { type: "string" },
  },
  required: ["sessionID", "profileId"],
  additionalProperties: false,
} as const

/** A subagent or background task running now in a chat (live status; never stored). */
export interface ClaudeSubagentActivity {
  readonly id: string
  readonly kind: "subagent" | "task"
  readonly label: string
  readonly description?: string
  /** Epoch ms. */
  readonly startedAt: number
  readonly tools: number
  readonly lastAction?: string
  readonly background?: boolean
  /** Claude Code can stop it by itself (the Stop button). */
  readonly stoppable?: boolean
  /** A foreground command or subagent that can be moved to the background (the Background button). */
  readonly backgroundable?: boolean
}

const subagentActivitySchema = {
  type: "object",
  properties: {
    id: { type: "string" },
    kind: { type: "string", enum: ["subagent", "task"] },
    label: { type: "string" },
    description: { type: "string" },
    startedAt: { type: "number" },
    tools: { type: "number" },
    lastAction: { type: "string" },
    background: { type: "boolean" },
    stoppable: { type: "boolean" },
    backgroundable: { type: "boolean" },
  },
  required: ["id", "kind", "label", "startedAt", "tools"],
  additionalProperties: false,
} as const

const activityListSchema = { type: "array", items: subagentActivitySchema } as const

/** What new chats start with (manage window > Settings). */
export interface ClaudeChatDefaultsState {
  readonly codeMode: boolean
  readonly mode: ClaudeApprovalMode
  readonly remember: boolean
}

const chatDefaultsSchema = {
  type: "object",
  properties: {
    codeMode: { type: "boolean" },
    mode: { type: "string", enum: ["auto", "accept-edits", "default", "plan"] },
    remember: { type: "boolean" },
  },
  required: ["codeMode", "mode", "remember"],
  additionalProperties: false,
} as const

const sessionStateSchema = {
  type: "object",
  properties: {
    sessionID: { type: "string" },
    profileId: { type: "string" },
    profileName: { type: "string" },
    mode: approvalModeSchema,
    chrome: { type: "boolean" },
    codeModeEnabled: { type: "boolean" },
    relayedToolCount: { type: "number" },
    busy: { type: "boolean" },
    connected: { type: "boolean" },
    claudeSessionId: nullableStringSchema,
    autoCompactWindow: { type: "number" },
    lastError: nullableStringSchema,
  },
  required: [
    "sessionID",
    "profileId",
    "profileName",
    "mode",
    "chrome",
    "codeModeEnabled",
    "relayedToolCount",
    "busy",
    "connected",
    "claudeSessionId",
    "autoCompactWindow",
    "lastError",
  ],
  additionalProperties: false,
} as const

const quotaBucketSchema = {
  type: "object",
  properties: {
    id: { type: "string" },
    label: { type: "string" },
    usedPercent: { type: "number" },
    remainingPercent: { type: "number" },
    resetLabel: { type: "string" },
  },
  required: ["id", "label", "usedPercent", "remainingPercent", "resetLabel"],
  additionalProperties: false,
} as const

const activityWindowSchema = {
  type: "object",
  properties: {
    window: { type: "string" },
    requests: { type: "number" },
    sessions: { type: "number" },
  },
  required: ["window", "requests", "sessions"],
  additionalProperties: false,
} as const

const usageSummarySchema = {
  type: "object",
  properties: {
    profileId: { type: "string" },
    fetchedAt: { type: "number" },
    buckets: {
      type: "array",
      items: quotaBucketSchema,
    },
    activity: {
      type: "array",
      items: activityWindowSchema,
    },
    credentialExpiresAt: nullableStringSchema,
    error: nullableStringSchema,
  },
  required: ["profileId", "fetchedAt", "buckets", "activity", "credentialExpiresAt", "error"],
  additionalProperties: false,
} as const

export const ClaudeMultiuserRpc = Rpc.define({
  id: "claude-multiuser",
  methods: {
    listProfiles: {
      input: {
        type: "object",
        properties: {},
        additionalProperties: false,
      } as const,
      output: {
        type: "object",
        properties: {
          profiles: {
            type: "array",
            items: profileInfoSchema,
          },
        },
        required: ["profiles"],
        additionalProperties: false,
      } as const,
    },
    getState: {
      input: sessionProfileInputSchema,
      output: sessionStateSchema,
    },
    setMode: {
      input: {
        type: "object",
        properties: {
          sessionID: { type: "string" },
          profileId: { type: "string" },
          mode: approvalModeSchema,
        },
        required: ["sessionID", "profileId", "mode"],
        additionalProperties: false,
      } as const,
      output: sessionStateSchema,
    },
    setChrome: {
      input: {
        type: "object",
        properties: {
          sessionID: { type: "string" },
          profileId: { type: "string" },
          enabled: { type: "boolean" },
        },
        required: ["sessionID", "profileId", "enabled"],
        additionalProperties: false,
      } as const,
      output: sessionStateSchema,
    },
    setCodeMode: {
      input: {
        type: "object",
        properties: {
          sessionID: { type: "string" },
          profileId: { type: "string" },
          enabled: { type: "boolean" },
        },
        required: ["sessionID", "profileId", "enabled"],
        additionalProperties: false,
      } as const,
      output: sessionStateSchema,
    },
    resetSession: {
      input: sessionProfileInputSchema,
      output: sessionStateSchema,
    },
    stopBackgroundTask: {
      input: {
        type: "object",
        properties: { sessionID: { type: "string" }, profileId: { type: "string" }, taskId: { type: "string" } },
        required: ["sessionID", "profileId", "taskId"],
        additionalProperties: false,
      } as const,
      output: {
        type: "object",
        properties: { stopped: { type: "boolean" } },
        required: ["stopped"],
        additionalProperties: false,
      } as const,
    },
    backgroundTask: {
      input: {
        type: "object",
        properties: { sessionID: { type: "string" }, profileId: { type: "string" }, taskId: { type: "string" } },
        required: ["sessionID", "profileId", "taskId"],
        additionalProperties: false,
      } as const,
      output: {
        type: "object",
        properties: { moved: { type: "boolean" } },
        required: ["moved"],
        additionalProperties: false,
      } as const,
    },
    getActivity: {
      input: sessionProfileInputSchema,
      output: {
        type: "object",
        properties: { items: activityListSchema },
        required: ["items"],
        additionalProperties: false,
      } as const,
    },
    getChatDefaults: {
      input: { type: "object", properties: {}, additionalProperties: false } as const,
      output: chatDefaultsSchema,
    },
    setChatDefaults: {
      input: {
        type: "object",
        properties: {
          codeMode: { type: "boolean" },
          mode: { type: "string", enum: ["auto", "accept-edits", "default", "plan"] },
          remember: { type: "boolean" },
        },
        additionalProperties: false,
      } as const,
      output: chatDefaultsSchema,
    },
    /** Asks every account's Claude Code for its models now, whatever the age of the kept lists. */
    refreshModels: {
      input: { type: "object", properties: {}, additionalProperties: false } as const,
      output: {
        type: "object",
        properties: {
          profiles: {
            type: "array",
            items: {
              type: "object",
              properties: {
                profileId: { type: "string" },
                name: { type: "string" },
                /** False when Claude Code gave no list: the kept one stays. */
                updated: { type: "boolean" },
                modelCount: { type: "number" },
              },
              required: ["profileId", "name", "updated", "modelCount"],
              additionalProperties: false,
            },
          },
        },
        required: ["profiles"],
        additionalProperties: false,
      } as const,
    },
    getUsage: {
      input: {
        type: "object",
        properties: {
          profileId: { type: "string" },
          force: { type: "boolean" },
          cachedOnly: { type: "boolean" },
        },
        required: ["profileId"],
        additionalProperties: false,
      } as const,
      output: usageSummarySchema,
    },
    getLiveQuota: {
      input: {
        type: "object",
        properties: { profileId: { type: "string" } },
        required: ["profileId"],
        additionalProperties: false,
      } as const,
      output: {
        type: "object",
        properties: { live: { anyOf: [liveQuotaSchema, { type: "null" }] } },
        required: ["live"],
        additionalProperties: false,
      } as const,
    },
    addProfile: {
      input: {
        type: "object",
        properties: {
          name: { type: "string" },
          id: { type: "string" },
          configDir: { type: "string" },
          autoCompactWindow: { type: "number" },
        },
        required: ["name"],
        additionalProperties: false,
      } as const,
      output: {
        type: "object",
        properties: {
          profile: profileInfoSchema,
          profiles: {
            type: "array",
            items: profileInfoSchema,
          },
          auth: profileAuthInfoSchema,
        },
        required: ["profile", "profiles", "auth"],
        additionalProperties: false,
      } as const,
    },
    removeProfile: {
      input: {
        type: "object",
        properties: {
          profileId: { type: "string" },
          deleteConfigDir: { type: "boolean" },
          logout: { type: "boolean" },
        },
        required: ["profileId"],
        additionalProperties: false,
      } as const,
      output: {
        type: "object",
        properties: {
          removedId: { type: "string" },
          deletedConfigDir: { type: "boolean" },
          profiles: {
            type: "array",
            items: profileInfoSchema,
          },
        },
        required: ["removedId", "deletedConfigDir", "profiles"],
        additionalProperties: false,
      } as const,
    },
    getAuthStatus: {
      input: {
        type: "object",
        properties: {
          profileId: { type: "string" },
          force: { type: "boolean" },
        },
        additionalProperties: false,
      } as const,
      output: {
        type: "object",
        properties: {
          statuses: {
            type: "array",
            items: {
              type: "object",
              properties: {
                profileId: { type: "string" },
                auth: profileAuthInfoSchema,
              },
              required: ["profileId", "auth"],
              additionalProperties: false,
            },
          },
        },
        required: ["statuses"],
        additionalProperties: false,
      } as const,
    },
    loginProfile: {
      input: {
        type: "object",
        properties: {
          profileId: { type: "string" },
          email: { type: "string" },
          sso: { type: "boolean" },
          noBrowser: { type: "boolean" },
          timeoutMs: { type: "number" },
        },
        required: ["profileId"],
        additionalProperties: false,
      } as const,
      output: loginResultSchema,
    },
    submitLoginCode: {
      input: {
        type: "object",
        properties: {
          profileId: { type: "string" },
          code: { type: "string" },
        },
        required: ["profileId", "code"],
        additionalProperties: false,
      } as const,
      output: {
        type: "object",
        properties: {
          profileId: { type: "string" },
          submitted: { type: "boolean" },
        },
        required: ["profileId", "submitted"],
        additionalProperties: false,
      } as const,
    },
    cancelLogin: {
      input: {
        type: "object",
        properties: {
          profileId: { type: "string" },
        },
        required: ["profileId"],
        additionalProperties: false,
      } as const,
      output: {
        type: "object",
        properties: {
          profileId: { type: "string" },
          cancelled: { type: "boolean" },
        },
        required: ["profileId", "cancelled"],
        additionalProperties: false,
      } as const,
    },
  },
  events: {
    profilesChanged: {
      schema: {
        type: "object",
        properties: {
          profiles: {
            type: "array",
            items: profileInfoSchema,
          },
          reason: {
            type: "string",
            enum: ["added", "removed", "updated"],
          },
          profileId: { type: "string" },
        },
        required: ["profiles", "reason", "profileId"],
        additionalProperties: false,
      } as const,
    },
    loginProgress: {
      schema: {
        type: "object",
        properties: {
          profileId: { type: "string" },
          phase: loginPhaseSchema,
          authUrl: nullableStringSchema,
          commandHint: nullableStringSchema,
          message: nullableStringSchema,
        },
        required: ["profileId", "phase", "authUrl", "commandHint", "message"],
        additionalProperties: false,
      } as const,
    },
    authChanged: {
      schema: {
        type: "object",
        properties: {
          profileId: { type: "string" },
          auth: profileAuthInfoSchema,
        },
        required: ["profileId", "auth"],
        additionalProperties: false,
      } as const,
    },
    activityChanged: {
      schema: {
        type: "object",
        properties: {
          profileId: { type: "string" },
          sessionID: { type: "string" },
          items: activityListSchema,
        },
        required: ["profileId", "sessionID", "items"],
        additionalProperties: false,
      } as const,
    },
    usageChanged: {
      schema: {
        type: "object",
        properties: {
          profileId: { type: "string" },
          live: liveQuotaSchema,
        },
        required: ["profileId"],
        additionalProperties: false,
      } as const,
    },
  },
})
