<script lang="ts">
  // The square of a Checkbox or the ring of a radio, with a label and a description beside it. All of the
  // row is the press area of the control, so a press on the label shrinks the square and is one press: no
  // <label> stands around it, with which Firefox and Safari would press twice.
  import type { Snippet } from "svelte"
  import type { Attachment } from "svelte/attachments"
  import type { HTMLAttributes, HTMLButtonAttributes } from "svelte/elements"

  import type { Pressable } from "./press.svelte"

  type Props = {
    /** For the outermost element: its classes, the choices and the rest that it carries. */
    row: HTMLAttributes<HTMLElement>
    /** For the button that takes the focus and is announced. */
    control: HTMLButtonAttributes
    press: Pressable
    label: string
    labelHidden?: boolean
    description?: string | undefined
    /** The beginning of the classes of `look.css`, such as `pm-checkbox`. */
    name: string
    /** The part that is drawn: `square` or `ring`. */
    part: string
    /** What stands on that part and shrinks with it. */
    mark?: Snippet | undefined
    /** What stands over it and does not. */
    over?: Snippet | undefined
    /** The time and the curve of its colours. */
    fades: string
    /** The value of the entry, where several rows stand in a group. */
    value?: string | undefined
    /** For the button. */
    attach?: Attachment<HTMLElement> | undefined
  }

  let {
    row,
    control,
    press,
    label,
    labelHidden = false,
    description,
    name,
    part,
    mark,
    over,
    fades,
    value,
    attach = () => {},
  }: Props = $props()

  const uid = $props.id()
  /** A part by its name, or by that and its entry. */
  const partOf = (part: string) => (value === undefined ? part : `${part}/${value}`)
  const states = $derived.by(() => {
    const {
      "data-state-hover": hover,
      "data-state-pressed": pressed,
      "data-state-focus": focus,
    } = press.control
    return { "data-state-hover": hover, "data-state-pressed": pressed, "data-state-focus": focus }
  })
  /** Its own description first, then what the Field and the application say. */
  const described = $derived(
    [description && `${uid}-description`, control["aria-describedby"]].filter(Boolean).join(" "),
  )
</script>

<div {...row} {...states} class={["row", { alone: labelHidden }, row.class]} style:--pm-choice-fade={fades}>
  <span class={["place", { line: !labelHidden }]}>
    {#if labelHidden && description}
      <!-- A line of the description, in whose middle the square stands. -->
      <span class={["strut", `${name}-description`]} aria-hidden="true">&#8203;</span>
    {/if}
    <button
      {...press.control}
      type="button"
      {...control}
      class="control"
      style:--pm-press-area="var(--{name}-press-area)"
      aria-label={label}
      aria-describedby={described || undefined}
      {@attach attach}
    >
      <span class={["drawn", `${name}-${part}`]} style:scale={press.scale} {@attach press.shrinks}>
        {@render mark?.()}
      </span>
      {@render over?.()}
    </button>
  </span>
  {#if !labelHidden || description}
    <span data-part={partOf("texts")} class={["texts", `${name}-texts`]}>
      <!-- The control says both, and nobody hears them a second time. -->
      {#if !labelHidden}
        <span data-part={partOf("label")} class="{name}-label" aria-hidden="true">{label}</span>
      {/if}
      {#if description}
        <span
          id="{uid}-description"
          data-part={partOf("description")}
          class="{name}-description"
          aria-hidden="true"
        >
          {description}
        </span>
      {/if}
    </span>
  {/if}
</div>

<style>
  @layer pickman {
    .row {
      display: flex;
      position: relative;
      flex: none;
      align-items: flex-start;
      width: fit-content;
      max-width: 100%;
      height: fit-content;
      text-align: start;
    }

    /* Without a label, the first line of the description meets the middle. */
    .row.alone {
      align-items: baseline;
    }

    .strut {
      grid-area: 1 / 1;
    }

    .place {
      display: grid;
      flex: none;
      place-items: center;
    }

    /* As high as the first line of the label, so that the middles of both meet, whatever the text size. */
    .place.line {
      min-height: var(--pm-text-label-line);
    }

    /* Its press area is that of the row, which is the next positioned element around it. */
    .control {
      display: grid;
      grid-area: 1 / 1;
      place-items: center;
      position: static;
      margin: 0;
      border: 0;
      padding: 0;
      background: none;
      color: inherit;
      outline: none;
    }

    /* The focus line stands around what is drawn, and before the scripts run too. */
    .control:not([data-listens]):focus-visible {
      outline-style: none;
    }

    .control:not([data-listens]):focus-visible > .drawn {
      outline-style: solid;
      outline-color: var(--pm-color-ring);
    }

    .drawn {
      display: grid;
      grid-area: 1 / 1;
      place-items: center;
      transition:
        background-color var(--pm-choice-fade),
        box-shadow var(--pm-choice-fade);
    }

    /* The press goes to the control that lies over them. */
    .texts {
      display: flex;
      flex-direction: column;
      min-width: 0;
      overflow-wrap: break-word;
      pointer-events: none;
    }
  }
</style>
