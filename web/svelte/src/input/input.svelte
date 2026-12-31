<script lang="ts">
  import "./look.css"

  import { onDestroy } from "svelte"
  import type { HTMLAttributes, HTMLInputAttributes } from "svelte/elements"

  import { inputGroupScope } from "../shared/input-group-scope"
  import type { Props, Rest } from "../shared/rest"
  import { inRem, textField } from "../shared/text-field.svelte"
  import TextFrame from "../shared/text-frame.svelte"
  import { inputDefaults, inputMotion, inputNumbers, type InputKind, type InputOptions } from "./look"

  /** Those of a text field. `kind` stands for `type`, and `readOnly` for the attribute of that name. */
  type Attributes = Omit<
    HTMLInputAttributes,
    "type" | "readonly" | "checked" | "defaultValue" | "defaultvalue" | "defaultChecked" | "defaultchecked"
  >

  let {
    id,
    label,
    value = $bindable(inputDefaults.value),
    onValueChange,
    placeholder,
    kind = inputDefaults.kind,
    mono = inputDefaults.mono,
    readOnly = inputDefaults.readOnly,
    invalid = inputDefaults.invalid,
    disabled = inputDefaults.disabled,
    name,
    onSubmit,
    ...rest
  }: Props<InputOptions, Attributes> = $props()

  const { controlX: x, controlLine: line, controlRing: ring } = inputMotion
  const { ownWidth, fingerTextSize, fingerLineHeight } = inputNumbers

  /** Each stays a text field: the browser checks nothing, and "1,5" stays as it is. */
  const KEYBOARDS: { [kind in InputKind]?: HTMLInputAttributes["inputmode"] } = {
    email: "email",
    url: "url",
    search: "search",
    tel: "tel",
    decimal: "decimal",
  }

  /**
   * The Enter key of a phone. A browser makes a "Next" of it while another field follows, which moves the focus and
   * sends no Enter, so an Input that submits says what it wants.
   */
  const enterKey = $derived(onSubmit && (kind === "search" ? "search" : "done"))

  const group = inputGroupScope()

  const text = textField({
    component: "Input",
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
      return !mono && (kind === "text" || kind === "search")
    },
    get description() {
      return group?.description
    },
    onEnter() {
      if (!readOnly) onSubmit?.()
    },
  })

  if (group) onDestroy(group.join(text))

  /** A server writes the text itself: only a younger Svelte does so for `defaultValue`. */
  const written = typeof document === "undefined" && { value: text.start }
</script>

{#snippet field(frame: HTMLAttributes<HTMLElement> | undefined)}
  <input
    data-part="control"
    inputmode={KEYBOARDS[kind]}
    {...rest satisfies Rest<InputOptions, Attributes>}
    enterkeyhint={rest.enterkeyhint ?? enterKey}
    {...text.control}
    {...frame}
    type={kind === "password" ? "password" : "text"}
    class={["pm-input pm-input-text", frame ? "pm-input-control" : "grouped", rest.class]}
    data-mono={mono || undefined}
    {...written}
    defaultValue={text.start}
    {placeholder}
    readonly={readOnly}
    {name}
    style:--pm-text-field-finger-size={inRem(fingerTextSize)}
    style:--pm-text-field-finger-line={inRem(fingerLineHeight)}
  />
{/snippet}

{#if group}
  {@render field(undefined)}
{:else}
  <TextFrame
    look="pm-input-control"
    motion={{ x, line, ring }}
    {ownWidth}
    padding="2 * var(--pm-space-s16)"
    isFocused={text.isFocused}
    isInvalid={text.isInvalid}
    isOff={text.isOff}
    style={rest.style}
  >
    {#snippet children(frame)}{@render field(frame)}{/snippet}
  </TextFrame>
{/if}

<style>
  @layer pickman {
    .pm-input {
      /* Firefox gives it the 208 of the frame only with this, and else the width of 20 letters. */
      field-sizing: content;
    }

    /* The group has the frame. A press above or below the text of the Input is still one on the Input. */
    .grouped {
      flex: 1;
      align-self: stretch;
      width: 100%;
      min-width: 0;
    }
  }
</style>
