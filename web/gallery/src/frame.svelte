<script lang="ts">
  import { Icon } from "@pickman/svelte/theme"

  import { addressOf, type Choices } from "./choices"
  import { pages, type Page } from "./pages"
  import Switches from "./switches.svelte"
  import { textStyle } from "./text-style"

  type Props = {
    /** Without a page, this is the list of all. */
    page: Page | undefined
    choices: Choices
    /** A name that was asked for and that no page has. */
    missing: string | undefined
  }

  let { page, choices = $bindable(), missing }: Props = $props()
</script>

<div class="frame">
  <header>
    {#if page}
      <a class="back" href={addressOf("", choices)} style={textStyle("label")}>
        <!-- The chevron of the kit points down. -->
        <Icon name="chevron" style="rotate: 90deg" />
        All pages
      </a>
    {/if}
    <h1 style={textStyle("title")}>{page?.title ?? "pickman"}</h1>
    <Switches bind:choices />
  </header>

  <main>
    {#if page}
      {#each page.examples as { name, component: Shown, given, live } (name)}
        <section data-example={name} aria-labelledby="{name}-name">
          <h2 id="{name}-name" style={textStyle("heading")}>{name}</h2>
          <Shown {...given} {...live} />
        </section>
      {/each}
    {:else}
      {#if missing}
        <p>There is no page called {missing}.</p>
      {/if}
      <nav aria-label="Pages">
        <ul>
          {#each pages as { name, title } (name)}
            <li><a class="row" href={addressOf(name, choices)} style={textStyle("label")}>{title}</a></li>
          {/each}
        </ul>
      </nav>
    {/if}
  </main>
</div>

<style>
  /* One column of 720, 32 from the sides and 16 on a phone, as DESIGN.md has it for settings. */
  .frame {
    --side: var(--pm-space-s32);
    box-sizing: border-box;
    max-width: calc(720px + 2 * var(--side));
    margin: 0 auto;
    padding: var(--side);
  }

  /* A query cannot read a variable: this is --pm-breakpoint-compact. */
  @media (width < 640px) {
    .frame {
      --side: var(--pm-space-s16);
    }
  }

  h1,
  h2,
  p,
  ul {
    margin: 0;
    padding: 0;
    overflow-wrap: anywhere;
  }

  /* Blocks and margins, because WebKit needs seconds for grids that stand in each other this deep. */
  main,
  section + section,
  p + nav {
    margin-top: var(--pm-space-s32);
  }

  header > :global(* + *),
  section > :global(* + *) {
    margin-top: var(--pm-space-s16);
  }

  ul {
    display: grid;
    gap: var(--pm-space-s8);
    list-style: none;
  }

  a {
    display: flex;
    align-items: center;
    gap: var(--pm-space-s8);
    box-sizing: border-box;
    border: 1px solid var(--pm-color-border-strong);
    color: inherit;
    text-decoration: none;
    transition: background-color var(--pm-motion-duration-d160) var(--pm-motion-curve-standard);
  }

  .back {
    width: fit-content;
    min-height: var(--pm-control-pointer-sm);
    padding: var(--pm-space-s4) var(--pm-space-s12);
    border-radius: var(--pm-radius-full);
  }

  .row {
    min-height: var(--pm-control-pointer-md);
    padding: var(--pm-space-s8) var(--pm-space-s16);
    border-radius: var(--pm-radius-row);
  }

  a:hover {
    background: var(--pm-color-hover);
  }

  a:active {
    background: var(--pm-color-pressed);
  }

  a:focus-visible {
    outline: 2px solid var(--pm-color-ring);
    outline-offset: var(--pm-space-s2);
  }
</style>
