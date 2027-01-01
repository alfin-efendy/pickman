// What an <input> and a <textarea> of the kit share: the text of the application under the hands of the user,
// the focus, and how the field is named, described and disabled. The browser does all of the editing.
//
//   const text = textField({ component: "Input", get value() { … }, set value(next) { … }, … })
//   <input {...rest} {...text.control} defaultValue={text.start} />

import "./text-field.css"

import { tick, untrack } from "svelte"
import { createAttachmentKey, type Attachment } from "svelte/attachments"
import type { HTMLAttributes, HTMLInputAttributes } from "svelte/elements"
import { on } from "svelte/events"

import { describedBy, fieldScope, namedBy } from "./field-scope"
import { fieldsetAround } from "./fieldset.svelte"
import { reportUnnamed } from "./named"
import { onReset } from "./reset"

type Field = HTMLInputElement | HTMLTextAreaElement

/** What the application itself may say to a screen reader, and to the keyboard of a phone. */
type Given = Pick<
  HTMLAttributes<HTMLElement>,
  "aria-label" | "aria-labelledby" | "aria-describedby" | "aria-invalid" | "aria-required"
> &
  Pick<HTMLInputAttributes, "autocapitalize" | "autocorrect" | "spellcheck">

export type TextFieldOptions = {
  /** Its name for a developer, such as `Input`. */
  readonly component: string
  readonly id: string | null | undefined
  readonly label: string | undefined
  /** The binding of the application. */
  value: string
  readonly onValueChange: ((value: string) => void) | undefined
  readonly invalid: boolean
  readonly disabled: boolean
  /** What the application gives the element. */
  readonly rest: Given
  /** Whether a phone may correct the text and begin it with a capital letter: no for an address or code. */
  readonly isProse?: boolean
  /** Ids of texts that are announced before that of the Field. */
  readonly description?: string | undefined
  /** Enter, unless it ends a composition or is only held down. */
  readonly onEnter?: (() => void) | undefined
  /** The field shows another text now, or its first one. */
  readonly onText?: ((element: Field) => void) | undefined
}

export type TextField = {
  /** For the element, behind `{...rest}`. */
  readonly control: Omit<HTMLInputAttributes, "value">
  /** The text at the start, for `defaultValue`: a reset of the form brings it back. */
  readonly start: string
  readonly isFocused: boolean
  readonly isInvalid: boolean
  /** Disabled by itself, by a Field or by a `<fieldset>`. */
  readonly isOff: boolean
  /** Gives it the focus with a caret where that was last, and never with a selection. */
  focus(): void
}

/** A text as the element holds it: an <input> has no line ends, and a <textarea> only those of Unix. */
const heldBy = (element: Field, text: string): string =>
  element.matches("textarea") ? text.replace(/\r\n?/g, "\n") : text.replace(/[\r\n]/g, "")

const rootOf = (element: Element) => element.getRootNode() as Document | ShadowRoot
const hasFocus = (element: Element): boolean => rootOf(element).activeElement === element

const characters = new Intl.Segmenter()

/**
 * The same place in another text, or in front of the character that lies there now, such as an emoji: the next
 * letter would split it. The end when the text is shorter.
 */
const placeIn = (text: string, at: number): number =>
  characters.segment(text).containing(at)?.index ?? text.length

/** Shows a text. The caret of the user stays, or stands at the end when the text is shorter now. */
function write(element: Field, text: string): void {
  const next = heldBy(element, text)
  // Writing the same one again would tear apart what an input method composes.
  if (element.value === next) return
  const { selectionStart, selectionEnd, selectionDirection } = element
  element.value = next
  // Safari would give the focus to a field whose selection is set.
  if (!hasFocus(element)) return
  const [from, to] = [placeIn(next, selectionStart ?? 0), placeIn(next, selectionEnd ?? 0)]
  element.setSelectionRange(from, to, selectionDirection ?? "none")
}

/** Takes the selection away from a field, and leaves one elsewhere on the page alone. Only for what is disabled. */
function deselect(element: Field): void {
  const { selectionStart, selectionEnd } = element
  if (selectionStart === selectionEnd) return
  // Safari would give the focus to a field whose selection is set, but not to one that is disabled.
  element.setSelectionRange(selectionEnd, selectionEnd)
  // Chromium does not take it over for a field without the focus, and still copies the text from before.
  const root = rootOf(element)
  const selection = "getSelection" in root ? root.getSelection() : null
  const isIts = selection?.isCollapsed && selection.anchorNode?.childNodes[selection.anchorOffset] === element
  if (isIts && selection.toString() !== "") selection.removeAllRanges()
}

/** Each document and shadow root in which an element stands. */
function rootsOf(element: Element): Node[] {
  const root = rootOf(element)
  return [root, ...("host" in root ? rootsOf(root.host) : [])]
}

/** Call it while the component starts. */
export function textField(options: TextFieldOptions): TextField {
  const fieldAround = fieldScope({
    get id() {
      return options.id
    },
    takesFor: true,
    takesLabel: true,
  })
  const fieldset = fieldsetAround()

  const isOff = $derived(options.disabled || fieldset.isDisabled || fieldAround.disabled === true)
  const isInvalid = $derived(options.invalid || fieldAround.error !== undefined)
  const start = untrack(() => options.value)

  let element: Field | undefined
  let isFocused = $state(false)

  const change = (text: string) => {
    options.value = text
    options.onValueChange?.(text)
  }

  const edits: Attachment<Field> = (field) => {
    element = field
    const lookForFocus = () => void (isFocused = hasFocus(field))

    function input() {
      // Some browsers tell of the end of a composition although the text stays.
      if (field.value === heldBy(field, options.value)) return
      change(field.value)
      // An application may refuse the text, and nothing changes for it then.
      void tick().then(() => {
        write(field, options.value)
        options.onText?.(field)
      })
    }

    function key(event: KeyboardEvent) {
      if (event.key !== "Enter" || event.repeat) return
      // Safari tells of the key that ends a composition when that is over already, with this number.
      if (!event.isComposing && event.keyCode !== 229) options.onEnter?.()
    }

    untrack(() => {
      lookForFocus()
      // The user was here before the scripts, or the browser has filled it in.
      if (field.value !== heldBy(field, field.defaultValue)) change(field.value)
    })

    $effect(() => {
      write(field, options.value)
      options.onText?.(field)
    })
    // A browser takes the focus from what is disabled, but not all of them tell so, and it leaves the selection.
    $effect(() => {
      lookForFocus()
      if (!isOff) return
      deselect(field)
      // A mouse that is still down goes on selecting in Firefox, which tells only of the mouse then.
      const ends = (["pointermove", "pointerup"] as const).map((event) =>
        on(field.ownerDocument, event, () => deselect(field), { capture: true }),
      )
      return () => ends.forEach((end) => end())
    })
    // Nor do they when the field is put in elsewhere.
    $effect(() => {
      if (!isFocused) return
      const moves = new MutationObserver(lookForFocus)
      for (const root of rootsOf(field)) moves.observe(root, { childList: true, subtree: true })
      return () => moves.disconnect()
    })

    // Chromium and Firefox select the text of what is disabled too, whatever `user-select` says.
    const press = (event: PointerEvent) => {
      if (isOff) event.preventDefault()
    }

    const ends = [
      on(field, "input", input),
      on(field, "keydown", key as EventListener),
      on(field, "pointerdown", press as EventListener),
      on(field, "focus", lookForFocus),
      // When the user goes to another window, the field stays the active one here.
      on(field, "blur", lookForFocus),
    ]
    return () => {
      ends.forEach((end) => end())
      element = undefined
      isFocused = false
    }
  }

  /** A label of HTML names the field too. */
  const named: Attachment<Field> = (field) => {
    if (field.labels?.length) return
    const { label, rest } = options
    return reportUnnamed(options.component, () => ({
      label: label || rest["aria-label"] || undefined,
      field: fieldAround.label,
    }))(field)
  }

  /** They stay the same ones, so none of them starts again when an attribute changes. */
  const attached = {
    [createAttachmentKey()]: edits,
    [createAttachmentKey()]: (field: Field) => untrack(() => named(field)),
    [createAttachmentKey()]: fieldset.watches,
    [createAttachmentKey()]: onReset((late) => {
      // When the event was stopped, the browser has reset the text already. Keep a later edit.
      if (late && element && element.value !== heldBy(element, start)) return
      options.value = start
    }),
  }

  return {
    get control() {
      const { rest, label, description } = options
      const described = describedBy(fieldAround, {
        ...rest,
        "aria-invalid": options.invalid || rest["aria-invalid"],
      })
      const texts = [description, described["aria-describedby"]].filter(Boolean)
      const name = namedBy(fieldAround, rest)
      return {
        "data-text-field": "",
        id: options.id ?? fieldAround.id,
        disabled: options.disabled || fieldAround.disabled === true,
        "aria-label": label ?? rest["aria-label"],
        // Without one, a Label may have set its own there.
        ...(name && { "aria-labelledby": name }),
        ...(options.isProse === false && {
          autocapitalize: rest.autocapitalize ?? "none",
          autocorrect: rest.autocorrect ?? "off",
          spellcheck: rest.spellcheck ?? "false",
        }),
        ...described,
        "aria-describedby": texts.length > 0 ? texts.join(" ") : undefined,
        ...attached,
      }
    },
    start,
    get isFocused() {
      return isFocused && !isOff
    },
    get isInvalid() {
      return isInvalid
    },
    get isOff() {
      return isOff
    },
    focus() {
      if (!element) return
      // Safari selects all of the text, and every browser what was selected when the focus left.
      const caret = element.selectionEnd
      element.focus()
      if (hasFocus(element)) element.setSelectionRange(caret, caret)
    },
  }
}

/** A size of a contract in px as a text needs it, so that it grows with the size that the user has set. */
export const inRem = (px: number): string => `${px / 16}rem`
