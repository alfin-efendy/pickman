<script lang="ts">
  import { textStyle } from "../../text-style"

  // The signs that neither font would have by its letters and its punctuation.
  const signs = "− ™ № ← ↑ → ↓ ↔ ↕ ↖ ↗ ↘ ↙"
  const fonts = [
    { name: "Inter", style: "body" },
    { name: "JetBrains Mono", style: "code" },
  ]
</script>

{#each fonts as { name, style } (name)}
  <div class="font">
    <div style={textStyle(style)}>{signs}</div>
    <div class="name" style={textStyle("caption")}>{name}</div>
  </div>
{/each}

<style>
  .font + .font {
    margin-top: var(--pm-space-s16);
  }

  .name {
    margin-top: var(--pm-space-s2);
    color: var(--pm-color-muted-foreground);
  }
</style>
