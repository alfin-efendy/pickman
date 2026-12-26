import { afterEach, describe, expect, test } from "bun:test"

import { removeSandboxes, runCheck, sandbox } from "../sandbox"
import { SLOW } from "../slow"

afterEach(removeSandboxes)

const place = (write: Record<string, string> = {}) =>
  sandbox({
    checks: ["22-web-types.ts"],
    // The generator reads the accent rule from the Svelte package, so the types need it.
    files: ["web/svelte/src/behavior/accent.ts"],
    write,
    git: true,
  })

describe("the check for the types of the web", () => {
  test(
    "passes while every file holds its types",
    () => {
      const ran = runCheck(place(), "web")
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
    },
    SLOW,
  )

  test(
    "a type error in a TypeScript file fails the check and names the file and the error",
    () => {
      const ran = runCheck(
        place({ "web/svelte/src/behavior/crooked.ts": "export const many: number = 'two'\n" }),
        "web",
      )
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("web/svelte/src/behavior/crooked.ts")
      expect(ran.text).toContain("not assignable")
    },
    SLOW,
  )

  test(
    "a type error in a Svelte component fails the check and names the component",
    () => {
      const component = [
        '<script lang="ts">',
        "  const many: number = 'two'",
        "</script>",
        "",
        "<p>{many}</p>",
        "",
      ].join("\n")
      const ran = runCheck(place({ "web/svelte/src/trial/Trial.svelte": component }), "web")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("Trial.svelte")
    },
    SLOW,
  )

  test(
    "a well-typed Svelte component passes",
    () => {
      const component = [
        '<script lang="ts">',
        "  const many: number = 2",
        "</script>",
        "",
        "<p>{many}</p>",
        "",
      ].join("\n")
      const ran = runCheck(place({ "web/svelte/src/trial/Trial.svelte": component }), "web")
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
    },
    SLOW,
  )
})
