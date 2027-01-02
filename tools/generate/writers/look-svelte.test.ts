// What the look files of Svelte say. What their stylesheets do is tried in three browsers, in
// web/gallery/tests/look.spec.ts.

import { afterEach, describe, expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"

import { removeSandboxes, runCheck, sandbox } from "../../check/sandbox"
import { SLOW } from "../../check/slow"
import { COMPONENTS } from "../../contracts/names"
import type { Contract } from "../../contracts/types"
import {
  everyDefault,
  everyDefaultWithin,
  everyMovement,
  everyNumber,
  everyType,
} from "../look/svelte/test/expected"
import {
  contractOf,
  EVERY_OPTION,
  everyForm,
  kit,
  LIBRARY,
  lookOf,
  small,
  unbuilt,
  written,
} from "../look/svelte/test/trial"
import { GENERATED_BY } from "../types"

afterEach(removeSandboxes)

/** `bun run check web`, types and options only, in a copy of the web packages with these files. */
function check(files: Record<string, string>) {
  const place = sandbox({
    checks: ["22-web-types.ts", "28-web-options.ts"],
    folders: ["design", ...["tokens", "behavior", "theme", "shared"].map((name) => `${LIBRARY}/${name}`)],
    files: ["web/css.d.ts", "web/svelte/package.json", "web/gallery/package.json"],
    write: { ...unbuilt(), ...files },
    git: true,
  })
  // As `bun install` links the one package into the other.
  const link = join(place, "web", "gallery", "node_modules", "@pickman")
  mkdirSync(link, { recursive: true })
  symlinkSync(join(place, "web", "svelte"), join(link, "svelte"), "junction")
  return runCheck(place, "web")
}
const passes = (files: Record<string, string>) => {
  const { code, text } = check(files)
  expect({ code, text }).toMatchObject({ code: 0 })
  expect(text).not.toMatch(/look\.ts|every-option/)
}

/** What a look file exports while it runs. */
async function exportsOf(contract: Contract): Promise<Record<string, unknown>> {
  const folder = mkdtempSync(join(tmpdir(), "pickman-look-"))
  try {
    const file = join(folder, "look.ts")
    writeFileSync(file, lookOf(contract, "look.ts"))
    return { ...((await import(pathToFileURL(file).href)) as object) }
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
}

/** A component of the kit in one file, with the index that an application imports it from. */
const component = (folder: string, name: string, svelte: string, more: Record<string, string> = {}) => ({
  [`${LIBRARY}/${folder}/${name}.svelte`]: svelte,
  [`${LIBRARY}/${folder}/index.ts`]: [
    `export { default as ${name} } from "./${name}.svelte"`,
    ...Object.keys(more).map((piece) => `export { default as ${piece} } from "./${piece}.svelte"`),
    "",
  ].join("\n"),
  ...Object.fromEntries(
    Object.entries(more).map(([piece, text]) => [`${LIBRARY}/${folder}/${piece}.svelte`, text]),
  ),
})

const PIECE = `
<script lang="ts">
  import type { Snippet } from "svelte"
  let { children }: { children: Snippet } = $props()
</script>
{@render children()}
`

/** The component of the contract with every form, whose code takes each option of it. */
const toggleGroup = `
<script lang="ts">
  import type { Props, Rest } from "../shared/rest"
  import { toggleGroupDefaults as defaults, type ToggleGroupOptions } from "./look"
  import "./look.css"

  let {
    label, children, items, multiple = defaults.multiple, value = $bindable(defaults.value),
    onValueChange, pressed = $bindable(defaults.pressed), onPressedChange, variant = defaults.variant,
    icon, rows = defaults.rows, undo, control, loading = defaults.loading,
    disabled = defaults.disabled, name, onSubmit, ...rest
  }: Props<ToggleGroupOptions> = $props()
</script>

<div {...rest satisfies Rest<ToggleGroupOptions>} class={["pm-toggle-group", rest.class]} data-variant={variant}>
  {@render children?.()}
  {[label, items, multiple, value, onValueChange, pressed, onPressedChange, icon, rows, undo].length}
  {[control, loading, disabled, name, onSubmit].length}
</div>
`

describe("the look file of the contract with every form", () => {
  test(
    "holds the type of every option, and compiles without a warning",
    () =>
      passes({
        ...written([everyForm()]),
        ...component("toggle-group", "ToggleGroup", toggleGroup, { ToggleGroupTrigger: PIECE }),
        [`${LIBRARY}/toggle-group/types.ts`]: everyType,
      }),
    SLOW,
  )

  test("holds every movement of the web, with the numbers of its tokens", async () => {
    expect((await exportsOf(everyForm()))["toggleGroupMotion"]).toEqual(everyMovement)
  })

  test("holds every number of the web, and none of another platform", async () => {
    expect((await exportsOf(everyForm()))["toggleGroupNumbers"]).toEqual(everyNumber)
  })

  test("holds every default", async () => {
    expect((await exportsOf(everyForm()))["toggleGroupDefaults"]).toEqual(everyDefault)
  })

  test("holds every default within an entry, under the name of its type", async () => {
    const { toggleGroupDefaults: _own, ...others } = await exportsOf(everyForm())
    const within = Object.entries(others).filter(([name]) => name.endsWith("Defaults"))
    expect(Object.fromEntries(within)).toEqual(everyDefaultWithin)
  })

  test("says when a movement plays", () => {
    expect(lookOf(everyForm(), "look.ts")).toContain("`mark.x`, when value changes")
  })
})

describe("the defaults within a group", () => {
  test("stand under the name of its type, without those of another platform", async () => {
    const contract = small("Toast", {
      options: {
        action: {
          type: "group",
          fields: {
            label: { type: "string", required: true },
            tone: { type: "enum", values: ["loud", "quiet"], default: "quiet" },
            closes: { type: "boolean", default: true },
            row: { type: "number", default: 2, only: ["egui"] },
          },
        },
      },
    })
    expect(await exportsOf(contract)).toEqual({ toastActionDefaults: { tone: "quiet", closes: true } })
  })
})

describe("movements of one property", () => {
  test("each carry when they play, and those of another platform are left out", async () => {
    const spring = "{motion.spring.panel}" as const
    const contract = small("Popover", {
      motion: [
        { what: "control.y", when: "it opens", from: 8, to: 0, spring },
        { what: "control.y", when: "it closes", to: 8, spring },
        { what: "control.x", when: "a drag ends", to: 0, spring, only: ["flutter"] },
      ],
    })
    const motion = (await exportsOf(contract))["popoverMotion"]
    expect(Object.keys(motion ?? {})).toEqual(["controlYWhenItOpens", "controlYWhenItCloses"])
  })
})

describe("each contract of design/components/, turned on for the web", () => {
  test("has a look file and a stylesheet in the folder of its component", () => {
    const files = written(kit())
    for (const { name } of kit()) {
      const { file } = COMPONENTS.find((component) => component.name === name)!
      expect(files[`${LIBRARY}/${file}/look.ts`]?.split("\n")[0]).toBe(`// ${GENERATED_BY}`)
      expect(files[`${LIBRARY}/${file}/look.css`]?.split("\n")[0]).toBe(`/* ${GENERATED_BY} */`)
    }
  })

  test(
    "has a look file that compiles without the code of its component",
    () => {
      const looks = Object.entries(written(kit())).filter(([path]) => path.endsWith("/look.ts"))
      expect(looks.length).toBe(kit().length)
      // The options are looked for in the components, and none stands here.
      const { text } = check(Object.fromEntries(looks))
      expect(text).not.toMatch(/look\.ts|tsc|svelte-check/)
    },
    SLOW,
  )
})

describe("a component that leaves out an option of its contract", () => {
  const HELD = "{...rest satisfies Rest<SpinnerOptions>}"
  /** A Spinner that takes these options, typed as this, and hands on the rest. */
  const files = (taken: string, type: string, attributes = HELD, more = "") => ({
    ...written([contractOf("Spinner")]),
    "design/components/spinner.json": JSON.stringify(contractOf("Spinner")),
    ...component(
      "spinner",
      "Spinner",
      `
<script lang="ts">
  import type { Props, Rest } from "../shared/rest"
  import type { SpinnerOptions, SpinnerSize } from "./look"
  type Own = { size?: SpinnerSize; class?: string }
  type Handed = [Own, Props<SpinnerOptions>, Rest<SpinnerOptions>]
  export const handed: Handed | undefined = undefined
  let { ${taken}, ...rest }: ${type} = $props()
  ${more}
</script>
<span ${attributes} data-size={size}></span>
`,
    ),
  })

  test(
    "passes the check while it leaves out none",
    () => passes(files("size, label", "Props<SpinnerOptions>")),
    SLOW,
  )

  test(
    "passes the check too when its attributes have a type of their own and its lines are broken",
    () => {
      const within = `<
    SpinnerOptions,
    { id?: string }
  >`
      const taken = `
    size,
    label`
      passes(files(taken, `Props${within}`, `{...rest satisfies Rest${within}}`))
    },
    SLOW,
  )

  test(
    "fails the check, which names the option, when it hands the option on",
    () => {
      const { code, text } = check(files("size", "Props<SpinnerOptions>"))
      expect(code).toBe(1)
      expect(text).toMatch(/spinner\/Spinner\.svelte:\d+:\d+: .*'label'/s)
    },
    SLOW,
  )

  test(
    "fails the check, which names the option, when its type does not have the option",
    () => {
      const { code, text } = check(files("size", "Own"))
      expect(code).toBe(1)
      expect(text).toMatch(/every-option\.svelte:\d+:\d+: .*'\W*label\W*' does not exist/)
    },
    SLOW,
  )

  test(
    "fails the check when nothing holds its attributes against the contract",
    () => {
      const { code, text } = check({
        ...files("size", "Props<SpinnerOptions>", "{...rest}"),
        [`${LIBRARY}/spinner/note.ts`]: "// Rest<SpinnerOptions> in a comment is no use of it.\nexport {}\n",
      })
      expect(code).toBe(1)
      expect(text).toContain("Rest<SpinnerOptions>")
    },
    SLOW,
  )

  // The compiler takes this cast: `string | undefined` and `undefined` can be compared.
  test(
    "fails the check when a cast stands in for the comparison with the contract",
    () => {
      const cast = "{...rest as Rest<SpinnerOptions>}"
      const { code, text } = check(files("size", "Props<SpinnerOptions>", cast))
      expect(code).toBe(1)
      expect(text).toContain("satisfies Rest<SpinnerOptions>")
    },
    SLOW,
  )

  // In each of these the comparison is there, but not with what the component was given.
  const CAST = "rest as Rest<SpinnerOptions>"
  test.each([
    ["a cast stands before the comparison", `{...${CAST} satisfies Rest<SpinnerOptions>}`, ""],
    [
      "a variable is compared that holds a cast",
      "{...given satisfies Rest<SpinnerOptions>}",
      `const given = $derived(${CAST})`,
    ],
    [
      "a variable of that type holds a cast",
      "{...given}",
      `const given: Rest<SpinnerOptions> = $derived(${CAST})`,
    ],
  ])(
    "fails the check when %s",
    (_how, attributes, more) => {
      const { code, text } = check(files("size", "Props<SpinnerOptions>", attributes, more))
      expect(code).toBe(1)
      expect(text).toContain("rest satisfies Rest<SpinnerOptions>")
    },
    SLOW,
  )

  test.each([
    ["of one line", "{...rest}", `// ${HELD}`],
    ["of several lines", "{...rest}", `/*\n  ${HELD}\n  */`],
    ["of HTML", `{...rest}></span>\n<!-- ${HELD} -->\n<span`, ""],
  ])(
    "fails the check when the comparison stands in a comment %s",
    (_kind, attributes, more) => {
      const { code, text } = check(files("size, label", "Props<SpinnerOptions>", attributes, more))
      expect(code).toBe(1)
      expect(text).toContain("rest satisfies Rest<SpinnerOptions>")
    },
    SLOW,
  )

  test(
    "passes the check too when a comment of one line holds the start of a longer one",
    () => {
      const note = "// The rest is held against the contract, as in every file of src/*."
      passes(files("size, label", "Props<SpinnerOptions>", `${HELD} title={undefined /* none */}`, note))
    },
    SLOW,
  )

  test(
    "fails the check when what it is given has no type of the contract",
    () => {
      const { code, text } = check(files("size", "any"))
      expect(code).toBe(1)
      expect(text).toContain("Props<SpinnerOptions>")
    },
    SLOW,
  )
})

describe("an attribute that a component hands on", () => {
  /** A Button that forgets `disabled`, or not, and hands on whatever it is given. */
  const files = (taken: string) => ({
    ...written([contractOf("Button")]),
    [EVERY_OPTION]: "<p>Nothing here.</p>\n",
    ...component(
      "button",
      "Button",
      `
<script lang="ts">
  import type { HTMLButtonAttributes } from "svelte/elements"
  import type { Props, Rest } from "../shared/rest"
  import { type ButtonOptions } from "./look"
  let {
    label, accessibleName, variant, size, icon, iconEnd, loading, href, type, onPress, ${taken} ...rest
  }: Props<ButtonOptions, HTMLButtonAttributes> = $props()
</script>
<button {...rest satisfies Rest<ButtonOptions, HTMLButtonAttributes>}>
  {[label, accessibleName, variant, size, icon, iconEnd, loading, href, type, onPress].length}
</button>
`,
    ),
    "web/gallery/src/use.svelte": `
<script lang="ts">
  import { Button } from "@pickman/svelte/button"
</script>
<Button label="Save" class="mine" style="margin: 0" id="save" data-mine="yes" aria-describedby="why" form="one" />
`,
  })

  test("may be any attribute of HTML that is no option", () => passes(files("disabled: _disabled,")), SLOW)

  test(
    "fails the check when it is an option, although HTML has it too",
    () => {
      const { code, text } = check(files(""))
      expect(code).toBe(1)
      expect(text).toMatch(/button\/Button\.svelte:\d+:\d+: .*'disabled'/s)
    },
    SLOW,
  )
})

describe("the names of Button", () => {
  const button = () => lookOf(contractOf("Button"), "look.ts")

  test("are the options and the events of the contract, once each, with href and type", () => {
    const options = /^export type ButtonOptions = \{\n([^]*?)^\}/m.exec(button())?.[1] ?? ""
    expect([...options.matchAll(/^ {2}(\w+)\??:/gm)].map(([, name]) => name)).toEqual([
      "label",
      "accessibleName",
      "variant",
      "size",
      "icon",
      "iconEnd",
      "loading",
      "disabled",
      "href",
      "type",
      "onPress",
    ])
  })

  test("are those of TypeScript for its types and values", () => {
    const exported = [...button().matchAll(/^export (?:type|const) (\w+)/gm)].map(([, name]) => name)
    expect(exported.sort()).toEqual(
      ["ButtonOptions", "ButtonSize", "ButtonType", "ButtonVariant", "buttonDefaults", "buttonMotion"].sort(),
    )
    expect(button()).toContain('export type ButtonType = "button" | "submit" | "reset"')
  })

  test("are those of CSS for its parts, its choices and its values", () => {
    const css = lookOf(contractOf("Button"), "look.css")
    for (const name of [".pm-button-control", ".pm-button-label", ".pm-button-icon", ".pm-button-spinner"])
      expect(css).toContain(name)
    expect(css).toContain('[data-variant="outline"]')
    expect(css).toContain('[data-size="iconSm"]')
    expect(css).toContain("[data-state-pressed]")
    expect(css).toContain("var(--pm-color-primary-fill)")
    expect(css).not.toMatch(/touch|undefined/)
  })

  test("give an icon and the ring of a Spinner sizes that grow with the text, and nothing else", () => {
    const sizes = (name: string, part: string) => {
      const rules = lookOf(contractOf(name), "look.css").split("}")
      const own = rules.filter((rule) => rule.includes(`.pm-${part}:where(`)).join()
      return [
        ...new Set([...own.matchAll(/(?:^|[ -])(?:width|gap|padding-inline): (.*?);/gm)].map((at) => at[1])),
      ]
    }
    expect(sizes("Button", "button-icon")).toEqual(["unset", "0.875rem", "1rem"])
    expect(sizes("Button", "button-spinner")).toEqual(["unset", "0.875rem", "1rem"])
    expect(sizes("Spinner", "spinner-spinner")).toEqual(["unset", "0.875rem", "1rem", "1.5rem"])
    expect(sizes("Spinner", "spinner-track")).toContain("0.125rem")
    expect(sizes("Switch", "switch-thumb")).toEqual(["20px"])
  })

  test("take the size of an icon from a token too, and leave a box and a mark in it as they are", () => {
    const parts = {
      startIcon: { size: "{space.s16}" },
      chevron: { size: 16 },
      close: { size: 24, radius: "{radius.full}" },
      mark: { size: 12 },
    } as const
    const css = lookOf(small("Badge", { parts }), "look.css")
    const width = (part: string) => /[^-]width: (.*?);/.exec(css.split(`.pm-badge-${part}:where(`)[1]!)?.[1]
    expect(["start-icon", "chevron", "close", "mark"].map(width)).toEqual(["1rem", "1rem", "24px", "12px"])
  })

  test("leave out an option, with its type and its default, that only another platform has", () => {
    const contract = small("Badge", {
      options: {
        label: { type: "string", required: true },
        tone: { type: "enum", values: ["loud", "quiet"], default: "loud", only: ["egui"] },
      },
      parts: { control: { width: { tone: { loud: 30, quiet: 20 } } } },
    })
    expect(lookOf(contract, "look.ts")).toContain("BadgeOptions")
    expect(lookOf(contract, "look.ts")).not.toMatch(/tone|loud/i)
    expect(lookOf(contract, "look.css")).not.toMatch(/tone|loud|30px|20px/)
  })
})

describe("the file that uses every option", () => {
  /** What stands between the two marks of a component, once for its imports and once for its use. */
  const sectionsOf = (text: string, title: string): string[] =>
    [
      ...text.matchAll(
        new RegExp(
          `^ *(?://|<!--) ${title}(?: -->)?\\n([^]*?)^ *(?://|<!--) end of ${title}(?: -->)?$`,
          "gm",
        ),
      ),
    ].map(([, inside]) => inside!.trim())
  const file = (...contracts: Contract[]) => written(contracts)[EVERY_OPTION] ?? ""

  test("opens with the generated line and has a section for each of the 26 components", () => {
    const text = file(contractOf("Button"))
    expect(text.split("\n")[0]).toBe(`<!-- ${GENERATED_BY} -->`)
    for (const { title } of COMPONENTS)
      expect({ title, sections: sectionsOf(text, title).length }).toEqual({ title, sections: 2 })
    expect(sectionsOf(text, "Badge")).toEqual(["// not built yet", "<!-- not built yet -->"])
  })

  test("gives a built component each option and each event once", () => {
    const [imports, use] = sectionsOf(file(contractOf("Button"), contractOf("Switch")), "Button")
    expect(imports).toBe('import { Button } from "@pickman/svelte/button"')
    expect([...use!.matchAll(/^ {2}(\w+)=/gm)].map(([, name]) => name)).toEqual([
      "label",
      "accessibleName",
      "variant",
      "size",
      "icon",
      "iconEnd",
      "loading",
      "disabled",
      "href",
      "type",
      "onPress",
    ])
  })

  test("binds a value that has an event", () => {
    const [, use] = sectionsOf(file(contractOf("Switch")), "Switch")
    expect(use).toContain("bind:checked=")
    expect(use).toContain("onCheckedChange=")
  })

  test("writes a content as a component, and the main one between the tags", () => {
    const text = { type: "string" } as const
    const content = { type: "content" } as const
    const card = small("Card", {
      options: { title: text, content: { ...content, required: true }, footer: content },
    })
    const [cardImports, cardUse] = sectionsOf(file(card), "Card")
    expect(cardImports).toBe('import { Card, CardFooter } from "@pickman/svelte/card"')
    expect(cardUse).toMatch(
      /<Card\n {2}title="[^"]+"\n>\n {2}\S.*\n {2}<CardFooter>.*<\/CardFooter>\n<\/Card>/,
    )

    const dialog = small("Dialog", {
      options: { title: { ...text, required: true }, content, actions: content, trigger: content },
    })
    const [dialogImports] = sectionsOf(file(dialog), "Dialog")
    expect(dialogImports).toBe(
      'import { Dialog, DialogTitle, DialogContent, DialogActions, DialogTrigger } from "@pickman/svelte/dialog"',
    )
    expect(lookOf(dialog, "look.ts")).toContain("title?: never")
  })

  test("calls toast and places its Toaster", () => {
    const toast = small("Toast", {
      options: {
        title: { type: "string", required: true },
        action: {
          type: "group",
          fields: { label: { type: "string", required: true }, onPress: { type: "event" } },
        },
      },
    })
    const [script, use] = sectionsOf(file(toast), "Toast")
    expect(script).toContain('import { toast, Toaster } from "@pickman/svelte/toast"')
    expect(script).toMatch(/^ *toast\(\{$[^]*title: "[^]*action: \{ label: "[^]*onPress: /m)
    expect(use).toBe("<Toaster />")
  })

  test("is the only file while no component is built for the web", () => {
    expect(Object.keys(written([]))).toEqual([EVERY_OPTION])
  })
})

describe("a contract that TypeScript or CSS cannot take", () => {
  test("is refused when two of its types would have one name", () => {
    const contract = small("Tabs", {
      options: {
        item: { type: "group", fields: { text: { type: "string" } } },
        items: { type: "list", entries: { item: { value: { type: "string", required: true } } } },
      },
    })
    expect(() => written([contract])).toThrow("TabsItem")
  })

  test("is refused when a part would have the class of another component", () => {
    const input = small("Input", { parts: { group: {} } })
    expect(() => written([input, small("InputGroup", {})])).toThrow("pm-input-group")
  })
})
