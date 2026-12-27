// Thirteen contracts of components to come, for the tests of the documentation pages. Each is made from the
// tables of its section in docs/specs/2026-12-26-ui-kit-foundation/contracts/components.md, with its
// options, roles, states and events whole and with only a few of its parts and movements. They never
// stand for the real contract: that one is written with the component and may say more.

import type { Loose } from "../../../contracts/test/trial"

const text = { type: "string" }
const needed = { type: "string", required: true }
const content = { type: "content" }
const neededContent = { type: "content", required: true }
const no = { type: "boolean", default: false }
const choice = (fallback: string, ...values: string[]) => ({ type: "enum", values, default: fallback })
const open = { type: "boolean", default: false, event: "onOpenChange" }
const place = (side: string, align: string) => ({
  side: choice(side, "top", "right", "bottom", "left"),
  align: choice(align, "start", "center", "end"),
})
const row = { device: { pointer: "{control.pointer.row}", touch: "{control.touch.row}" } }
const panel = {
  fill: "{color.background}",
  line: "{color.border}",
  radius: "{radius.panel}",
  shadow: "{shadow.panel}",
}
const out = "{motion.curve.out}"

const contract = (fields: Loose): Loose => ({
  platforms: { web: "Not built yet.", flutter: "Not built yet.", egui: "Not built yet." },
  cases: [{ it: "rests", do: [], expect: { moving: false } }],
  ...fields,
})

/** The contracts by the names of their files. */
export const TO_COME: Record<string, Loose> = {
  badge: contract({
    name: "Badge",
    use: "A short status or a category. It takes no focus and no press.",
    options: {
      label: needed,
      variant: choice("secondary", "primary", "secondary", "outline", "success", "warning", "destructive"),
      icon: { type: "icon" },
      loading: no,
      live: no,
    },
    parts: { badge: { height: 24, paddingX: "{space.s8}", gap: "{space.s6}", radius: "{radius.full}" } },
    motion: [
      {
        what: "badge.opacity",
        when: "while it loads",
        values: [1, 0.6, 1],
        duration: 800,
        curve: "{motion.curve.inOut}",
        loop: true,
        reduced: "jump",
      },
    ],
    access: { role: { live: { true: "status", false: "none" } }, name: "label", states: ["busy"] },
  }),

  separator: contract({
    name: "Separator",
    use: "A line between two groups.",
    options: {
      orientation: choice("horizontal", "horizontal", "vertical"),
      decorative: { type: "boolean", default: true },
    },
    parts: { line: { fill: "{color.border}", size: 1 } },
    access: { role: { decorative: { true: "none", false: "separator" } } },
  }),

  typography: contract({
    name: "Typography",
    use: "Text in one of the kit's styles.",
    options: {
      text: needed,
      variant: choice("body", "title", "body", "code"),
      level: { type: "number", about: "1 to 6. Makes it a heading for screen readers." },
      maxLines: { type: "number", about: "Then an ellipsis." },
    },
    parts: {
      text: { text: { variant: { title: "{text.title}", body: "{text.body}", code: "{text.code}" } } },
    },
    access: { role: { level: { set: "heading", unset: "none" } }, name: "text" },
  }),

  card: contract({
    name: "Card",
    use: "Groups what belongs together. It cannot be pressed in wave 1.",
    options: {
      title: text,
      description: text,
      level: { type: "number", default: 2, about: "The title's level as a heading." },
      action: { ...content, about: "At the end of the header, for example a Badge or a Button." },
      content: neededContent,
      footer: content,
      variant: choice("outline", "outline", "muted"),
    },
    parts: {
      card: { fill: { variant: { outline: "{color.background}", muted: "{color.card}" } } },
      title: { text: "{text.subheading}", color: "{color.foreground}" },
    },
    access: { role: "none", parts: { title: { role: "heading", name: "title" } } },
  }),

  "input-group": contract({
    name: "InputGroup",
    use: "An Input with something in front of or behind the text, in one frame.",
    options: {
      input: { ...neededContent, about: "An Input. It is drawn without its own frame." },
      start: text,
      end: text,
      startIcon: { type: "icon" },
      endIcon: { type: "icon" },
      startButtons: content,
      endButtons: { ...content, about: "Buttons of the size `sm` or `iconSm`, also inside a Tooltip." },
    },
    parts: { frame: { gap: "{space.s8}", radius: "{radius.full}" } },
    access: { role: "none" },
  }),

  field: contract({
    name: "Field",
    use: "Ties a label, a control, a help text and an error together.",
    options: {
      label: { ...needed, about: "Becomes the name of the control." },
      control: { ...neededContent, about: "Any control of the kit." },
      description: text,
      error: { ...text, about: "Takes the place of the description and makes the control invalid." },
      required: { ...no, about: "Announced only." },
      disabled: no,
    },
    parts: { error: { text: "{text.caption}", color: "{color.destructive.text}" } },
    access: { role: "none", parts: { error: { role: "status", name: "error" } } },
  }),

  dialog: contract({
    name: "Dialog",
    use: "A task that has to be finished or cancelled before the user goes on.",
    options: {
      open,
      title: needed,
      description: text,
      content,
      actions: { ...content, about: "Buttons, the main one last." },
      trigger: { ...content, about: "Opens it. An application can also open it by `open`." },
      maxWidth: { type: "number", default: 416, only: ["web", "egui"] },
    },
    parts: {
      scrim: { fill: "{color.scrim}" },
      card: { ...panel, paddingX: "{space.s24}" },
      title: { text: "{text.heading}" },
    },
    motion: [
      { what: "card.y", when: "it opens", from: 20, to: 0, spring: "{motion.spring.panel}" },
      { what: "card.opacity", when: "it closes", to: 0, duration: "{motion.duration.d160}", curve: out },
    ],
    keys: [{ key: "Escape", does: "Closes it." }],
    access: { role: "dialog", name: "title", parts: { title: { role: "heading", name: "title" } } },
  }),

  popover: contract({
    name: "Popover",
    use: "A small panel with controls that belong to its trigger.",
    options: {
      open,
      trigger: { ...neededContent, about: "A Button." },
      label: { ...needed, about: "Announced only." },
      content: neededContent,
      ...place("bottom", "start"),
    },
    parts: { trigger: {}, panel: { ...panel, paddingX: "{space.s16}", maxWidth: 320 } },
    motion: [
      {
        what: "panel.scale",
        when: "it opens",
        from: 0.94,
        to: 1,
        duration: "{motion.duration.d200}",
        curve: out,
      },
    ],
    keys: [{ key: "Escape", does: "Closes it and returns the focus." }],
    access: {
      role: "dialog",
      name: "label",
      parts: { trigger: { role: "button", states: ["expanded"] } },
    },
  }),

  "dropdown-menu": contract({
    name: "DropdownMenu",
    use: "A list of actions behind a button.",
    options: {
      open,
      trigger: { ...neededContent, about: "A Button." },
      label: { ...needed, about: "Announced only." },
      items: {
        type: "list",
        required: true,
        entries: {
          action: {
            label: needed,
            icon: { type: "icon" },
            shortcut: { ...text, about: "Only shown." },
            destructive: no,
            disabled: no,
            onPress: { type: "event" },
          },
          check: {
            label: needed,
            checked: { type: "boolean", default: false, event: "onCheckedChange" },
            disabled: no,
          },
          radio: {
            value: { ...text, event: "onValueChange" },
            options: { type: "list", entries: { option: { value: needed, label: needed, disabled: no } } },
          },
          submenu: {
            label: needed,
            icon: { type: "icon" },
            disabled: no,
            items: { type: "list", entries: "items" },
          },
          groupLabel: { label: needed },
          separator: {},
        },
      },
      ...place("bottom", "start"),
    },
    parts: {
      trigger: {},
      panel: { ...panel, paddingX: "{space.s8}", minWidth: 192 },
      row: { height: row, paddingX: "{space.s12}", radius: "{radius.row}", text: "{text.body}" },
    },
    keys: [{ key: "ArrowDown, ArrowUp", does: "Moves to the next or the previous row, with loop." }],
    access: {
      role: "menu",
      name: "label",
      parts: {
        trigger: { role: "button", states: ["expanded"] },
        row: {
          role: {
            entry: {
              action: "menuitem",
              check: "menuitemcheckbox",
              radio: "menuitemradio",
              submenu: "menuitem",
              groupLabel: "none",
              separator: "separator",
            },
          },
          name: "label",
          states: ["checked", "expanded", "disabled"],
        },
      },
    },
  }),

  toast: contract({
    name: "Toast",
    use: "Says that something happened, without a question.",
    options: {
      title: needed,
      description: text,
      variant: choice("neutral", "neutral", "success", "info", "warning", "error", "loading"),
      action: {
        type: "group",
        about: "At most one. A press also closes the toast.",
        fields: { label: needed, onPress: { type: "event" } },
      },
      duration: { type: "number", default: 4000, about: "In ms. `loading` has none." },
    },
    parts: { toast: { ...panel, line: "{color.borderStrong}", maxWidth: 360 } },
    keys: [{ key: "F6", does: "Moves the focus to the action of the front toast, and back." }],
    access: {
      role: {
        variant: {
          neutral: "status",
          success: "status",
          info: "status",
          warning: "status",
          error: "alert",
          loading: "status",
        },
      },
      name: "title",
    },
  }),

  "toggle-group": contract({
    name: "ToggleGroup",
    use: "A row of options that share one pill.",
    options: {
      label: { ...text, required: "outsideField", about: "The name of the group, announced only." },
      items: {
        type: "list",
        required: true,
        entries: {
          item: { value: needed, label: needed, icon: { type: "icon" }, labelHidden: no, disabled: no },
        },
      },
      multiple: no,
      value: { type: "entry", default: null, event: "onValueChange" },
      stretch: { ...no, about: "Takes the whole width, all items equally wide." },
      disabled: no,
    },
    parts: { list: { fill: "{color.card}", radius: "{radius.full}" }, item: { paddingX: 14 } },
    keys: [{ key: "ArrowLeft, ArrowRight", does: "Moves, with loop. With one choice it also chooses." }],
    access: {
      role: { multiple: { true: "group", false: "radiogroup" } },
      name: "label",
      parts: {
        item: {
          role: { multiple: { true: "button", false: "radio" } },
          name: "label",
          states: ["pressed", "checked", "disabled"],
        },
      },
    },
  }),

  tabs: contract({
    name: "Tabs",
    use: "Switches between parts of one page.",
    options: {
      label: { ...needed, about: "Name of the list, announced only." },
      items: {
        type: "list",
        required: true,
        entries: {
          item: {
            value: needed,
            label: needed,
            icon: { type: "icon" },
            disabled: no,
            content: { ...neededContent, about: "The inside of its panel." },
          },
        },
      },
      value: { type: "entry", event: "onValueChange", about: "The first item when nobody sets it." },
      variant: choice("pill", "pill", "line"),
      stretch: no,
    },
    parts: {
      list: { fill: { variant: { pill: "{color.card}", line: "none" } } },
      tab: {
        height: { device: { pointer: "{control.pointer.tab}", touch: "{control.touch.tab}" } },
        paddingX: { variant: { pill: 14, line: "{space.s12}" } },
        color: { state: { rest: "{color.mutedForeground}", hover: "{color.foreground}" } },
      },
    },
    motion: [{ what: "tab.x", when: "value changes", spring: "{motion.spring.pill}" }],
    keys: [{ key: "ArrowLeft, ArrowRight", does: "Moves and chooses, with loop." }],
    access: {
      role: "tablist",
      name: "label",
      parts: { tab: { role: "tab", name: "label", states: ["selected", "disabled"] } },
    },
  }),

  select: contract({
    name: "Select",
    use: "Chooses one of a list. For long lists take a Combobox.",
    options: {
      label: { ...text, required: "outsideField", about: "A Field around it draws it." },
      options: {
        type: "list",
        required: true,
        entries: {
          option: { value: needed, label: needed, icon: { type: "icon" }, disabled: no },
          group: { label: needed, options: { type: "list", entries: "options" } },
        },
      },
      value: { type: "entry", default: null, event: "onValueChange" },
      placeholder: { ...text, about: "Shown while `value` is null or `loading` holds." },
      loading: no,
      invalid: no,
      disabled: no,
      open,
      name: { ...text, only: ["web"] },
    },
    parts: {
      trigger: { radius: "{radius.full}" },
      list: { ...panel, offset: 8, paddingX: "{space.s8}" },
      row: { height: row, text: "{text.body}" },
    },
    motion: [
      {
        what: "list.height",
        when: "it opens",
        unit: "share",
        from: 0,
        to: 1,
        spring: "{motion.spring.unroll}",
      },
      { what: "list.opacity", when: "it opens", follows: "list.height", values: [0, 1, 1], at: [0, 0.12, 1] },
      { what: "list.y", when: "it opens", follows: "list.height", values: [0, 0, 8], at: [0, 0.4, 1] },
      {
        what: "trigger.radius",
        when: "it opens",
        follows: "list.height",
        values: [20, 0, 0, 20],
        at: [0, 0.2, 0.4, 1],
      },
    ],
    keys: [{ key: "Enter, Space, ArrowDown, ArrowUp", does: "Opens it." }],
    access: {
      role: "combobox",
      name: "label",
      states: ["expanded", "disabled", "busy", "invalid"],
      parts: {
        list: { role: "listbox" },
        row: { role: { entry: { option: "option", group: "group" } }, name: "label", states: ["selected"] },
      },
    },
  }),
}
