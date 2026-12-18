import { expect, test } from "bun:test"
import { providerDisplayName } from "../src/bridge-shared.js"

test("the model picker shows the family in front of a profile name that doesn't say it", () => {
  // Two plugins' profiles named alike stay apart.
  expect(providerDisplayName("Claude", "work-masamune")).toBe("Claude · work-masamune")
  expect(providerDisplayName("Claude", "  personal-max ")).toBe("Claude · personal-max")
  // A name that already says the family is shown as it is.
  expect(providerDisplayName("Claude", "claude1")).toBe("claude1")
  expect(providerDisplayName("Claude", "Work Claude")).toBe("Work Claude")
  expect(providerDisplayName("Claude", "CLAUDE 2 (WSL)")).toBe("CLAUDE 2 (WSL)")
  expect(providerDisplayName("Claude", "")).toBe("Claude")
})
