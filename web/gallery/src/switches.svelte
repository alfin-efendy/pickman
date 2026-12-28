<script lang="ts">
  import { Icon } from "@pickman/svelte/theme"

  import { accents, modes, motions, type Choices } from "./choices"
  import { textStyle } from "./text-style"

  /** They act on the whole gallery, so what they choose is written into its own `choices`. */
  let { choices = $bindable() }: { choices: Choices } = $props()
</script>

<!-- The frame stands before the controls of the kit and does not wait for them. The browser would fill
in what was chosen before the page was loaded again, but the address says it already. -->
<form autocomplete="off">
  <fieldset>
    <legend style={textStyle("caption")}>Mode</legend>
    <div class="choices">
      {#each Object.entries(modes) as [value, title] (value)}
        <label style={textStyle("label")}>
          <input type="radio" name="mode" {value} bind:group={choices.mode} />
          {title}
        </label>
      {/each}
    </div>
  </fieldset>
  <fieldset>
    <legend style={textStyle("caption")}>Reduced motion</legend>
    <div class="choices">
      {#each Object.entries(motions) as [value, title] (value)}
        <label style={textStyle("label")}>
          <input type="radio" name="motion" {value} bind:group={choices.motion} />
          {title}
        </label>
      {/each}
    </div>
  </fieldset>
  <fieldset>
    <legend style={textStyle("caption")}>Accent</legend>
    <div class="choices">
      {#each Object.entries(accents) as [value, { title, primary }] (value)}
        <label style={textStyle("label")}>
          <input type="radio" name="accent" {value} bind:group={choices.accent} />
          <span class="mark" aria-hidden="true">
            {#if choices.accent === value}
              <Icon name="check" />
            {:else}
              <span class="circle" style:background={primary}></span>
            {/if}
          </span>
          {title}
        </label>
      {/each}
    </div>
  </fieldset>
</form>

<style>
  form {
    display: flex;
    flex-wrap: wrap;
    gap: var(--pm-space-s12) var(--pm-space-s32);
  }

  fieldset {
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }

  legend {
    padding: 0 0 var(--pm-space-s6);
    color: var(--pm-color-muted-foreground);
  }

  .choices {
    display: flex;
    flex-wrap: wrap;
    gap: var(--pm-space-s8);
  }

  label {
    position: relative;
    display: flex;
    align-items: center;
    gap: var(--pm-space-s6);
    box-sizing: border-box;
    min-height: var(--pm-control-pointer-sm);
    padding: var(--pm-space-s4) var(--pm-space-s12);
    border: 1px solid var(--pm-color-border-strong);
    border-radius: var(--pm-radius-full);
    transition-property: background-color, border-color, color;
    transition-duration: var(--pm-motion-duration-d160);
    transition-timing-function: var(--pm-motion-curve-standard);
  }

  /* The control itself lies over its label and draws nothing, so that it is pressed and found there. */
  input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    opacity: 0;
  }

  label:hover {
    background: var(--pm-color-hover);
  }

  label:active {
    background: var(--pm-color-pressed);
  }

  label:has(:checked) {
    border-color: var(--pm-color-primary-outline);
    background: var(--pm-color-primary-fill);
    color: var(--pm-color-primary-on);
  }

  label:has(:focus-visible) {
    outline: 2px solid var(--pm-color-ring);
    outline-offset: var(--pm-space-s2);
  }

  /* An icon grows with the text, and so does the colour in its place. */
  .mark {
    display: grid;
    place-items: center;
    width: 1rem;
    height: 1rem;
  }

  .circle {
    width: 0.75rem;
    height: 0.75rem;
    border-radius: var(--pm-radius-full);
    background: var(--pm-color-foreground);
  }
</style>
