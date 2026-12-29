<script lang="ts">
  import "./look.css"

  import { untrack } from "svelte"
  import type { Attachment } from "svelte/attachments"
  import { on } from "svelte/events"

  import { fade } from "../shared/fade"
  import { describedBy, fieldScope } from "../shared/field-scope"
  import { pressable } from "../shared/press.svelte"
  import type { Props, Rest } from "../shared/rest"
  import { report } from "../theme/report"
  import { checkboxDefaults, checkboxMotion, type CheckboxOptions } from "./look"

  let {
    id,
    label,
    labelHidden = checkboxDefaults.labelHidden,
    description,
    checked = $bindable(checkboxDefaults.checked),
    onCheckedChange,
    mixed = $bindable(checkboxDefaults.mixed),
    onMixedChange,
    invalid = checkboxDefaults.invalid,
    disabled = checkboxDefaults.disabled,
    name,
    value,
    ...rest
  }: Props<CheckboxOptions> = $props()

  const { squareScale } = checkboxMotion

  const field = fieldScope()
  const isOff = $derived(disabled || field.disabled === true)

  function toggle(): void {
    if (mixed) {
      mixed = false
      onMixedChange?.(false)
      if (!checked) {
        checked = true
        onCheckedChange?.(true)
      }
    } else {
      checked = !checked
      onCheckedChange?.(checked)
    }
  }

  const press = pressable({
    get disabled() {
      return isOff
    },
    keys: ["Space"],
    onPress: toggle,
    shrink: { variable: "--pm-checkbox-square-scale", transition: squareScale.transition },
  })

  const isMarked = $derived(checked || mixed)

  // Track when the mark state has ever changed, so we can animate only transitions, not the initial state.
  // Without JS, the mark shows at full opacity and scale.
  let hasChanged = $state(false)
  let previousMarked = untrack(() => isMarked)
  $effect(() => {
    if (isMarked !== previousMarked) {
      hasChanged = true
      previousMarked = isMarked
    }
  })

  $effect(() => {
    if (labelHidden && !label) report("Checkbox", "labelHidden is true, and there is no label.")
  })

  /** A reset of the form brings this back. */
  const startChecked = untrack(() => checked)
  const startMixed = untrack(() => mixed)
  const resets: Attachment<HTMLButtonElement> = (element) => {
    const root = element.getRootNode()
    return on("host" in root ? root : element.ownerDocument, "reset", (event) => {
      if (event.target === element.form && !event.defaultPrevented) {
        checked = startChecked
        mixed = startMixed
      }
    })
  }
</script>

<!-- The row is a <button> so that the whole area is the press area, label and description included.
     Not inside a <label>: Firefox and Safari would fire click twice. -->
<button
  id={id ?? field.id}
  data-part="square"
  {...press.control}
  {...rest satisfies Rest<CheckboxOptions>}
  {...describedBy(field, rest)}
  type="button"
  role="checkbox"
  disabled={isOff}
  class={["pm-checkbox", rest.class]}
  data-choice-checked={checked || undefined}
  data-choice-mixed={(mixed && !checked) || undefined}
  data-state-error={invalid || undefined}
  data-state-disabled={(disabled && !field.disabled) || undefined}
  aria-checked={mixed ? "mixed" : checked}
  aria-label={label}
  aria-invalid={invalid || rest["aria-invalid"] || undefined}
  style:--pm-checkbox-fade={fade()}
  {@attach resets}
>
  <span class="pm-checkbox-square square" style:scale={press.scale} {@attach press.shrinks}>
    {#if isMarked}
      <svg
        class="mark-svg"
        class:entering={hasChanged}
        viewBox="0 0 12 12"
        fill="none"
        stroke="currentColor"
        stroke-width="1.75"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        {#if mixed && !checked}
          <line x1="2" y1="6" x2="10" y2="6" />
        {:else}
          <path d="M2.5 6.5L5 9L9.5 3.5" class="check-path" class:entering={hasChanged} />
        {/if}
      </svg>
    {/if}
  </span>
  {#if !labelHidden}
    <span class="texts">
      <span data-part="label" class="pm-checkbox-label">{label}</span>
      {#if description}
        <span data-part="description" class="pm-checkbox-description">{description}</span>
      {/if}
    </span>
  {/if}
  {#if name !== undefined && checked}
    <input type="hidden" {name} value={value ?? "on"} disabled={isOff} />
  {/if}
</button>

<style>
  @layer pickman {
    .pm-checkbox {
      display: inline-flex;
      flex: none;
      align-items: flex-start;
      width: fit-content;
      max-width: 100%;
      height: fit-content;
      margin: 0;
      padding-block: 0;
      border: 0;
      vertical-align: middle;
      text-align: start;
      cursor: pointer;
      background: transparent;
      /* The focus outline goes on the square, not the row. */
      outline-style: none;
      transition:
        background-color var(--pm-checkbox-fade),
        box-shadow var(--pm-checkbox-fade);
      --pm-press-area: var(--pm-checkbox-press-area);
    }

    .pm-checkbox[disabled] {
      cursor: default;
    }

    .square {
      display: grid;
      place-items: center;
      flex: none;
      /* Centre on the first line of text. */
      margin-top: calc((var(--pm-text-label-line) - 20px) / 2);
    }

    .mark-svg {
      width: 12px;
      height: 12px;
    }

    /* The check path draws itself when entering. Without the class, it shows at full length. */
    .check-path {
      stroke-dasharray: 14;
      stroke-dashoffset: 0;
    }

    @media (prefers-reduced-motion: no-preference) {
      /* Animate only when the mark enters after JS has loaded, not on the initial render. */
      .mark-svg.entering {
        animation:
          pm-mark-enter-opacity 160ms cubic-bezier(0.16, 1, 0.3, 1) both,
          pm-mark-enter-scale 160ms cubic-bezier(0.16, 1, 0.3, 1) both;
      }

      .check-path.entering {
        animation: pm-check-draw 300ms cubic-bezier(0.16, 1, 0.3, 1) 40ms both;
      }
    }

    @keyframes pm-check-draw {
      from {
        stroke-dashoffset: 14;
      }
      to {
        stroke-dashoffset: 0;
      }
    }

    @keyframes pm-mark-enter-opacity {
      from {
        opacity: 0.5;
      }
      to {
        opacity: 1;
      }
    }

    @keyframes pm-mark-enter-scale {
      from {
        scale: 0.5;
      }
      to {
        scale: 1;
      }
    }

    .texts {
      display: flex;
      flex-direction: column;
      min-width: 0;
      gap: 2px;
      margin-inline-start: var(--pm-space-s12);
    }

    .pm-checkbox-label {
      display: block;
    }

    .pm-checkbox-description {
      display: block;
    }
  }
</style>
