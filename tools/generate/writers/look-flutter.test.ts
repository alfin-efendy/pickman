import { afterEach, describe, expect, test } from "bun:test"

import { testNeeding } from "../../check/needs"
import { removeSandboxes, runCheck } from "../../check/sandbox"
import { SLOW } from "../../check/slow"
import { COMPONENTS } from "../../contracts/names"
import type { Contract } from "../../contracts/types"
import {
  mountTests,
  tabs,
  tabsContract,
  toast,
  toastContract,
  toggleGroup,
} from "../look/flutter/test/components"
import { lookTests, movementTests, pairTests } from "../look/flutter/test/expected"
import {
  contractOf,
  everyForm,
  EXPORTS,
  flutterCopy,
  kit,
  LIBRARY,
  MOUNTS,
  page,
  small,
  written,
} from "../look/flutter/test/trial"
import { GENERATED_BY } from "../types"

afterEach(removeSandboxes)

const testWithFlutter = testNeeding("flutter")

/** `bun run check flutter` in a copy with these files. */
const check = (files: Record<string, string>) => runCheck(flutterCopy(files), "flutter")
const passes = (files: Record<string, string>) => {
  const ran = check(files)
  expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
}

const look = (contract: Contract, folder: string) => written([contract])[`${LIBRARY}/${folder}/look.g.dart`]!

/** The two lists without anything in them, for a copy that proves the look files alone. */
const noLists = { [EXPORTS]: "library;\n", [MOUNTS]: "library;\n" }

/** What stands between the two marks of a component, once for each list of a file. */
const sectionsOf = (text: string, title: string): string[] =>
  [...text.matchAll(new RegExp(`^ *// ${title}\\n([^]*?)^ *// end of ${title}$`, "gm"))].map(
    ([, inside]) => inside!,
  )

describe("the files of the contract with every form", () => {
  testWithFlutter(
    "compile without a warning, give every branch, movement and number, and take every option",
    () => {
      const contract = everyForm()
      passes({
        ...written([contract, toastContract, tabsContract]),
        [`${LIBRARY}/toggle_group/toggle_group.dart`]: toggleGroup(),
        [`${LIBRARY}/toast/toast.dart`]: toast,
        [`${LIBRARY}/tabs/tabs.dart`]: tabs,
        ...page("toggle_group", "menu"),
        ...page("toast"),
        ...page("tabs"),
        "flutter/pickman/test/look_test.dart": lookTests(contract),
        "flutter/pickman/test/movements_test.dart": movementTests,
        "flutter/gallery/test/mounts_test.dart": mountTests(contract),
      })
    },
    SLOW,
  )

  test("say when a movement plays, and hold no number and no movement that Flutter does not have", () => {
    const text = look(everyForm(), "toggle_group")
    expect(text).toContain("/// `mark.x`. When value changes. Only while multiple is false.")
    expect(text).toContain(" dragSpeed ")
    expect(text).not.toMatch(/faceHeight|faceOpacity|opensAfter/)
  })
})

describe("the look of a part in which several states hold", () => {
  testWithFlutter(
    "is that of the last state it names, and a state it does not name changes nothing",
    () =>
      passes({
        ...written([everyForm()]),
        ...noLists,
        "flutter/pickman/test/pairs_test.dart": pairTests,
      }),
    SLOW,
  )
})

describe("each contract of design/components/, turned on for Flutter", () => {
  test("has a look file in the folder of its component", () => {
    const files = Object.keys(written(kit()))
    for (const { name } of kit()) {
      const { file } = COMPONENTS.find((component) => component.name === name)!
      expect(files).toContain(`${LIBRARY}/${file.replaceAll("-", "_")}/look.g.dart`)
    }
  })

  testWithFlutter(
    "has a look file that compiles without the code of its component",
    () => passes({ ...written(kit()), ...noLists }),
    SLOW,
  )
})

describe("a component that leaves out an option of its contract", () => {
  const files = (parameters: string) => ({
    ...written([contractOf("Spinner")]),
    ...page("spinner"),
    [`${LIBRARY}/spinner/spinner.dart`]: `
      import 'package:flutter/widgets.dart';
      import 'look.g.dart';
      class PmSpinner extends StatelessWidget {
        const PmSpinner({super.key, this.size = SpinnerDefaults.size, ${parameters}});
        final PmSpinnerSize size;
        ${parameters.includes("label") ? "final String? label;" : ""}
        @override
        Widget build(BuildContext context) => const SizedBox.shrink();
      }
    `,
  })

  testWithFlutter("passes the check while it leaves out none", () => passes(files("this.label")), SLOW)

  testWithFlutter(
    "fails the check, which names the option",
    () => {
      const ran = check(files(""))
      expect(ran.code).toBe(1)
      expect(ran.text).toMatch(/flutter\/gallery\/lib\/mounts\.g\.dart:\d+:\d+: error: .*'label'/)
    },
    SLOW,
  )
})

describe("the names of Button", () => {
  const files = () => written([contractOf("Button")])
  const button = () => files()[`${LIBRARY}/button/look.g.dart`] ?? ""

  test("are those of Dart, with Pm before what an application writes", () => {
    const enumOf = (name: string) =>
      new RegExp(`^enum ${name} \\{([^}]*)\\}`, "m").exec(button())?.[1]!.match(/\w+/g)
    expect(enumOf("PmButtonVariant")).toEqual([
      "primary",
      "secondary",
      "outline",
      "ghost",
      "destructive",
      "link",
    ])
    expect(enumOf("PmButtonSize")).toEqual(["sm", "md", "lg", "iconSm", "icon", "iconLg"])
    expect(button()).toContain("class ButtonLook {")
    for (const method of ["controlFill", "controlPaddingX", "labelText", "labelUnderline", "spinnerSize"])
      expect(button()).toContain(` ${method}(`)
  })

  test("are the options and the events of the contract, once each, without those of the web", () => {
    const mount = sectionsOf(files()[MOUNTS] ?? "", "Button").find((text) => text.includes("mountButton("))
    expect([...(mount ?? "").matchAll(/^ {4}(\w+):/gm)].map(([, name]) => name)).toEqual([
      "label",
      "accessibleName",
      "variant",
      "size",
      "icon",
      "iconEnd",
      "loading",
      "disabled",
      "onPress",
    ])
  })

  test("give an icon and the ring of a Spinner sizes that grow with the text, and nothing else", () => {
    const files = written(["Button", "Spinner", "Switch"].map(contractOf))
    const growing = (component: string) =>
      [
        ...(files[`${LIBRARY}/${component}/look.g.dart`] ?? "").matchAll(
          /^ {2}double\?? (\w+)\([^)]*\) => ([^;]*);/gm,
        ),
      ].flatMap(([, name, body]) => (body!.includes("iconScale") ? [name] : []))
    expect(growing("button")).toEqual(["iconSize", "spinnerSize"])
    expect(growing("spinner")).toEqual(["spinnerSize", "trackLineWidth", "arcLineWidth"])
    expect(growing("switch")).toEqual([])
    expect(files[`${LIBRARY}/button/look.g.dart`]).toContain("PmButtonSize.sm => 14.0 * iconScale,")
  })

  test("hold no type and no value of an option that only the web has", () => {
    expect(button()).toContain("abstract final class ButtonDefaults {")
    expect(button()).not.toMatch(/href|submit|ButtonType|static const \w+ type\b/)
  })
})

describe("a component whose value is a list while multiple is on", () => {
  const files = (component: string, call: string) => ({
    ...written([everyForm()]),
    ...page("toggle_group", "menu"),
    [`${LIBRARY}/toggle_group/toggle_group.dart`]: component,
    "flutter/gallery/lib/use.dart": `
      import 'package:flutter/widgets.dart';
      import 'package:pickman/pickman.dart';
      const Widget it = SizedBox.shrink();
      List<Widget> use() => [${call}];
    `,
  })

  testWithFlutter(
    "has two forms: one takes a text or null, the other a list",
    () =>
      passes(
        files(
          toggleGroup(),
          `
            PmToggleGroup(trigger: it, items: const [], value: null, onValueChange: (String value) {}),
            PmToggleGroup(trigger: it, items: const [], value: 'one'),
            PmToggleGroup.multiple(
              trigger: it,
              items: const [],
              value: const ['one', 'two'],
              onValueChange: (List<String> value) {},
            ),
          `,
        ),
      ),
    SLOW,
  )

  testWithFlutter(
    "fails the check with only one form",
    () => {
      const ran = check(files(toggleGroup({ multiple: false }), ""))
      expect(ran.code).toBe(1)
      expect(ran.text).toMatch(/mounts\.g\.dart:\d+:\d+: error: .*'multiple'/)
    },
    SLOW,
  )

  testWithFlutter(
    "fails the check when a form is given the value of the other",
    () => {
      const ran = check(
        files(
          toggleGroup(),
          `
            PmToggleGroup(trigger: it, items: const [], value: const ['one']),
            PmToggleGroup.multiple(trigger: it, items: const [], value: 'one'),
          `,
        ),
      )
      expect(ran.code).toBe(1)
      expect(ran.text).toMatch(/use\.dart:\d+:\d+: error: .*'List<String>'.*'String\?'/)
      expect(ran.text).toMatch(/use\.dart:\d+:\d+: error: .*'String'.*'List<String>'/)
    },
    SLOW,
  )
})

describe("a value along device or window", () => {
  test("takes touch, and compact in every window", () => {
    const text = look(
      small("Card", {
        parts: {
          control: {
            height: { device: { pointer: 31, touch: 47 } },
            paddingX: { window: { compact: 17, wide: 23 } },
          },
        },
      }),
      "card",
    )
    expect(text).toContain("double controlHeight() => 47.0;")
    expect(text).toContain("double controlPaddingX() => 17.0;")
    expect(text).not.toMatch(/31|23/)
  })
})

describe("the generated lists", () => {
  test("open with the generated line, and name each of the 26 components once in each list", () => {
    const files = written([contractOf("Button"), contractOf("Spinner")])
    for (const [path, lists] of [
      [EXPORTS, 1],
      [MOUNTS, 3],
    ] as const) {
      const text = files[path]!
      expect(text.split("\n")[0]).toBe(`// ${GENERATED_BY}`)
      for (const { title } of COMPONENTS)
        expect({ title, lists: sectionsOf(text, title).length }).toEqual({ title, lists })
      expect(sectionsOf(text, "Badge").map((section) => section.trim())).toEqual(
        Array(lists).fill("// not built yet"),
      )
    }
  })

  test("export every built component, and only names that start with Pm", () => {
    const text = written([contractOf("Button"), everyForm(), toastContract])[EXPORTS]!
    expect(sectionsOf(text, "Button")).toEqual([
      "export 'button/button.dart' show PmButton;\n" +
        "export 'button/look.g.dart' show PmButtonVariant, PmButtonSize;\n",
    ])
    const shown = [...text.matchAll(/ show ([^;]+);/g)].flatMap(([, names]) => names!.trim().split(/,\s*/))
    expect(shown).toContain("PmToaster")
    expect(shown.filter((name) => !name.startsWith("Pm"))).toEqual([])
    expect(text.match(/^export /gm)?.length).toBe(text.match(/ show /g)?.length)
  })

  test("hold nothing of a contract that Flutter has not built yet, and neither does a look file", () => {
    const off = {
      ...contractOf("Button"),
      platforms: { web: true, flutter: "Not built yet.", egui: true },
    } as Contract
    const files = written([off])
    expect(Object.keys(files).sort()).toEqual([MOUNTS, EXPORTS].sort())
    expect(files[MOUNTS]).not.toContain("mountButton")
  })

  test("name only the fixtures that a case or an example of Flutter stands in", () => {
    const fixture = (about: string) => ({ about, uses: {} })
    const contract = small("Label", {
      fixtures: {
        pair: fixture("A case."),
        "in-a-form": fixture("Only the web."),
        "beside-it": fixture("An example."),
      },
      cases: [
        { it: "stands", fixture: "pair", do: [], expect: { focus: null } },
        { it: "is sent", fixture: "in-a-form", do: [], expect: { focus: null }, only: ["web"] },
      ],
    })
    const gallery = { examples: [{ name: "beside", fixture: "beside-it" }] }
    const text = sectionsOf(written([contract], { Label: gallery })[MOUNTS]!, "Label").join("")
    expect(text).toContain("import 'components/label/example.dart' as label_page;")
    expect(text).toContain("import 'components/label/pair.dart' as label_page;")
    expect(text).toContain("import 'components/label/beside_it.dart' as label_page;")
    expect(text).toContain("'pair': label_page.pairFixture")
    expect(text).toContain("'beside-it': label_page.besideItFixture")
    expect(text).toContain("label_page.example")
    expect(text).not.toMatch(/in.?a.?form/i)
  })
})

describe("a contract that Dart cannot take", () => {
  test("is refused before a reserved word reaches a file", () => {
    const contract = small("Badge", {
      options: { variant: { type: "enum", values: ["default", "quiet"], default: "quiet" } },
    })
    expect(() => written([contract])).toThrow(/default is a reserved word in .*Dart/)
  })

  test("is refused when two of its types would have one name", () => {
    const contract = small("Tabs", {
      options: {
        item: { type: "group", fields: { text: { type: "string" } } },
        items: { type: "list", entries: { item: { value: { type: "string", required: true } } } },
      },
    })
    expect(() => written([contract])).toThrow("PmTabsItem")
  })
})
