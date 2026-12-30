<script lang="ts">
  import "./look.css"

  import { untrack } from "svelte"
  import type { HTMLTextareaAttributes } from "svelte/elements"

  import { growsByItself } from "../shared/field-sizing"
  import type { Props, Rest } from "../shared/rest"
  import { inRem, textField } from "../shared/text-field.svelte"
  import TextFrame from "../shared/text-frame.svelte"
  import { textareaDefaults, textareaMotion, textareaNumbers, type TextareaOptions } from "./look"
  import { countRows, linesOf, onNewLines } from "./rows"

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

  /** Whether its placeholder shows, which it is as high as then. */
  const isHint = $derived(value === "" && !!placeholder)
  /** The rows of what it shows, where the browser does not give it the right height by itself. */
  let counted = $state(untrack(() => linesOf(value || (placeholder ?? ""))))
  const most = $derived(Math.max(minRows, maxRows))
  const rows = $derived(Math.min(most, Math.max(minRows, counted)))
  /** Whether that is how the lines wrap. A server knows it only of a text that is too long anyway. */
  let isMeasured = $state(false)
  const isExact = $derived(isMeasured || counted >= most)

  const count = (element: HTMLTextAreaElement) => {
    counted = countRows(element)
    isMeasured = true
  }
  /** WebKit forgets the padding, and `max-height` too, when it gives a field the height of its placeholder. */
  const isCounted = (element: HTMLTextAreaElement) => isHint || !growsByItself(element)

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
    get isProse() {
      return !mono
    },
    onText(element) {
      // Another placeholder or another font has other lines.
      void [placeholder, mono, rest.class, rest.style]
      if (isCounted(element as HTMLTextAreaElement)) count(element as HTMLTextAreaElement)
    },
  })

  const lines = onNewLines(isCounted, count)

  /** A server writes the text between the tags, where HTML drops one line end at the start. */
  const between = typeof document === "undefined" ? text.start.replace(/^(?=[\r\n])/, "\n") : undefined
</script>

<TextFrame
  look="pm-textarea-control"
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
      class={["pm-textarea pm-textarea-control pm-textarea-text", { counted: isHint && isExact }, rest.class]}
      data-mono={mono || undefined}
      value={between}
      defaultValue={text.start}
      {rows}
      {placeholder}
      readonly={readOnly}
      {name}
      style:--pm-textarea-min-rows={isHint ? rows : minRows}
      style:--pm-textarea-max-rows={most}
      style:--pm-text-field-finger-size={inRem(fingerTextSize)}
      style:--pm-text-field-finger-line={inRem(fingerLineHeight)}
      {@attach lines}></textarea>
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
      /* A browser cuts off what scrolls at the border and not at the padding, where a piece of the next row would
         show. So the padding above and below is a clear border. An inset shadow would follow that border inwards,
         so the line is the outline here, inside the edge, and the ring is the shadow around it. */
      padding-block: 0;
      border-block: var(--pm-space-s12) solid transparent;
      outline-color: var(--pm-text-frame-line);
      outline-width: var(--pm-text-frame-line-width);
      outline-offset: calc(-1 * var(--pm-text-frame-line-width));
      --pm-textarea-ring: transparent;
      transition:
        --pm-text-frame-line var(--pm-text-frame-line-fade),
        box-shadow var(--pm-text-frame-ring-fade);
      /* The line of the frame and its corners show below the scroll bar. */
      scrollbar-color: var(--pm-color-outline) transparent;
      resize: none;
    }

    /* It counts more than the line that the frame draws there. */
    .pm-textarea[data-text-frame] {
      /* `ringWidth` of the contract, which look.css gives to the outline alone. */
      box-shadow: 0 0 0 var(--pm-space-s2) var(--pm-textarea-ring);
    }

    /* The system gives a colour to a clear border. It leaves the one of the page alone, and Safari, where the page
       keeps its own colours, a clear picture in the place of the border. */
    @media (forced-colors: active) {
      .pm-textarea[data-text-frame] {
        box-shadow: none;
        border-color: Canvas;
        border-image: linear-gradient(transparent, transparent) 1;
      }
    }

    .counted {
      height: calc(var(--pm-textarea-min-rows) * 1lh + 2 * var(--pm-space-s12));
    }

    .pm-textarea[data-state-error] {
      --pm-textarea-ring: var(--pm-color-destructive-tint-hover);
    }
  }
</style>
