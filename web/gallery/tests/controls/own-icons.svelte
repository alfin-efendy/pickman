<script lang="ts">
  // Icons that an application draws, in a Button of each size, and icons of the kit by themselves.
  import { Button } from "@pickman/svelte/button"
  import { Icon } from "@pickman/svelte/theme"

  const picture =
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='48' height='48'%3E%3Crect width='48' height='48'/%3E%3C/svg%3E"
</script>

{#snippet sized()}
  <svg data-own="sized" width="16" height="16" viewBox="0 0 16 16"><path d="M0 0H16V16H0" /></svg>
{/snippet}
{#snippet large()}
  <svg data-own="large" width="24" height="24" viewBox="0 0 24 24"><path d="M0 0H24V24H0" /></svg>
{/snippet}
{#snippet loaded()}<img data-own="loaded" src={picture} alt="" />{/snippet}
{#snippet kept()}
  <svg data-own="kept" class="kept" viewBox="0 0 16 16"><path d="M0 0H16V16H0" /></svg>
{/snippet}

<Button label="Sized" icon={sized} />
<Button label="Large" size="sm" iconEnd={large} />
<Button label="Loaded" size="icon" icon={loaded} />
<Button label="Kept" icon={kept} />
<Icon name="plus" data-own="alone" />
<Icon name="plus" width={24} height="24" data-own="number" />
<Icon name="plus" width="24px" height="24px" data-own="px" />

<style>
  .kept {
    width: 8px;
    height: 8px;
  }
</style>
