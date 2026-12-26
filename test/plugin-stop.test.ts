import { expect, test } from "bun:test"
import { isVisiblePart, pluginStop } from "../src/bridge-shared.js"

test("a step the plugin ends itself finishes \"stop\" only when it showed something (OpenCode 2.6 asks again after an empty one)", () => {
  expect(pluginStop(true, "steer")).toEqual({ unified: "stop", raw: "steer" })
  expect(pluginStop(false, "steer")).toEqual({ unified: "tool-calls", raw: "steer" })
  // What OpenCode counts as shown: text that isn't blank, or a tool call. Reasoning isn't.
  expect(isVisiblePart({ type: "text-delta", id: "t", delta: "hi" })).toBe(true)
  expect(isVisiblePart({ type: "text-delta", id: "t", delta: " \n" })).toBe(false)
  expect(isVisiblePart({ type: "reasoning-delta", id: "r", delta: "thinking" })).toBe(false)
  expect(isVisiblePart({ type: "tool-input-start", id: "c", toolName: "bash" })).toBe(true)
  expect(isVisiblePart({ type: "tool-call", toolCallId: "c", toolName: "bash", input: "{}" })).toBe(true)
  expect(isVisiblePart({ type: "text-start", id: "t" })).toBe(false)
})
