import { expect, test } from "bun:test"
import { QUIET_TEXT, isVisiblePart, stepEnd } from "../src/bridge-shared.js"

test("a step the plugin ends itself is never empty for OpenCode (2.7 asks the model again after an empty \"stop\" or \"tool-calls\")", () => {
  const rest = { usage: {} as any, providerMetadata: { claude1: { claudeMultiuser: true } } }
  const local = { claude1: { localStatus: true } }
  expect(stepEnd(true, "steer", rest, local)).toEqual([{ type: "finish", finishReason: { unified: "stop", raw: "steer" }, ...rest }])
  const quiet = stepEnd(false, "steer", rest, local)
  expect(quiet.map((part) => part.type)).toEqual(["text-start", "text-delta", "text-end", "finish"])
  expect(quiet.at(-1)).toMatchObject({ finishReason: { unified: "stop", raw: "steer" } })
  // OpenCode's own rule (publish-stream-event.ts): text that isn't blank once trimmed. Ours, never the model's.
  expect(quiet.some(isVisiblePart)).toBe(true)
  expect(QUIET_TEXT.trim()).not.toBe("")
  expect(quiet.slice(0, 3).every((part: any) => part.providerMetadata === local)).toBe(true)
  // What OpenCode counts as shown: text that isn't blank, or a tool call. Reasoning isn't.
  expect(isVisiblePart({ type: "text-delta", id: "t", delta: "hi" })).toBe(true)
  expect(isVisiblePart({ type: "text-delta", id: "t", delta: " \n" })).toBe(false)
  expect(isVisiblePart({ type: "reasoning-delta", id: "r", delta: "thinking" })).toBe(false)
  expect(isVisiblePart({ type: "tool-input-start", id: "c", toolName: "bash" })).toBe(true)
  expect(isVisiblePart({ type: "tool-call", toolCallId: "c", toolName: "bash", input: "{}" })).toBe(true)
  expect(isVisiblePart({ type: "text-start", id: "t" })).toBe(false)
})
