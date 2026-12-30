<script lang="ts">
  import "./look.css"

  import { untrack } from "svelte"
  import type { HTMLTextareaAttributes } from "svelte/elements"

  import type { Props, Rest } from "../shared/rest"
  import { inRem, textField } from "../shared/text-field.svelte"
  import TextFrame from "../shared/text-frame.svelte"
  import { textareaDefaults, textareaMotion, textareaNumbers, type TextareaOptions } from "./look"
  import { countRows, growsByItself, linesOf, onNewSize } from "./rows"

  /** `minRows` and `maxRows` stand for `rows`, and `readOnly` for the attribute of that name. */
  type Attributes = Omit<
    HTMLTextareaAttributes,
    "rows" | "cols" | "readonly" | "defaultValue" | "defaultvalue"
  >

  let {
    id,
    label,
    value = $bindable(textareaDefaults.value),
    onValueChange,
    placeholder,
    mono = textareaDefaults.mono,
    minRows = textareaDefaults.minRows,
    maxRows = textareaDefaults.maxRows,
    readOnly = textareaDefaults.readOnly,
    invalid = textareaDefaults.invalid,
    disabled = textareaDefaults.disabled,
    name,
    ...rest
  }: Props<TextareaOptions, Attributes> = $props()

  const { controlX: x, controlLine: line, controlRing: ring } = textareaMotion
  const { ownWidth, fingerTextSize, fingerLineHeight } = textareaNumbers

  /** The rows of its text, where the browser does not give it that height by itself. */
  let counted = $state(untrack(() => linesOf(value)))
  const most = $derived(Math.max(minRows, maxRows))
  const rows = $derived(Math.min(most, Math.max(minRows, counted)))

  const count = (element: HTMLTextAreaElement) => void (counted = countRows(element))

  const text = textField({
    component: "Textarea",
    get id() {
      return id
    },
    get label() {
      return label
    },
    get value() {
      return value
    },
    set value(next) {
      value = next
    },
    get onValueChange() {
      return onValueChange
    },
    get invalid() {
      return invalid
    },
    get disabled() {
      return disabled
    },
    get rest() {
      return rest
    },
    onText(element) {
      if (!growsByItself(element as HTMLTextAreaElement)) count(element as HTMLTextAreaElement)
    },
  })

  const sizes = onNewSize(count)

  /** A server writes the text between the tags, where HTML drops one line end at the start. */
  const between = typeof document === "undefined" ? text.start.replace(/^(?=\r?\n)/, "\n") : undefined
</script>

<TextFrame
  motion={{ x, line, ring }}
  {ownWidth}
  padding="2 * var(--pm-space-s16)"
  isFocused={text.isFocused}
  isInvalid={text.isInvalid}
  isOff={text.isOff}
  style={rest.style}
>
  {#snippet children(frame)}
    <textarea
      data-part="control"
      {...rest satisfies Rest<TextareaOptions, Attributes>}
      {...text.control as HTMLTextareaAttributes}
      {...frame}
      class={["pm-textarea pm-textarea-control pm-textarea-text", rest.class]}
      data-mono={mono || undefined}
      value={between}
      defaultValue={text.start}
      {rows}
      {placeholder}
      readonly={readOnly}
      {name}
      style:--pm-textarea-min-rows={minRows}
      style:--pm-textarea-max-rows={most}
      style:--pm-text-field-finger-size={inRem(fingerTextSize)}
      style:--pm-text-field-finger-line={inRem(fingerLineHeight)}
      {@attach sizes}></textarea>
  {/snippet}
</TextFrame>

<style>
  @layer pickman {
    .pm-textarea {
      /* A browser that does not know this takes the height of `rows`. */
      field-sizing: content;
      min-height: calc(var(--pm-textarea-min-rows) * 1lh + 2 * var(--pm-space-s12));
      max-height: calc(var(--pm-textarea-max-rows) * 1lh + 2 * var(--pm-space-s12));
      overflow: hidden auto;
      /* The line of the frame and its corners show below the scroll bar. */
      scrollbar-color: var(--pm-color-outline) transparent;
      resize: none;
    }
  }
</style>
