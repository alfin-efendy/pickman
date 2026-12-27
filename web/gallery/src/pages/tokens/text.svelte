<script lang="ts">
  import { textStyle } from "../../text-style"
  import { shortName, tokensOf } from "../../token-names"

  const samples: Record<string, string> = {
    display: "1,284 sessions",
    title: "Settings",
    heading: "Delete 1,284 sessions?",
    subheading: "Allowed without asking",
    body: "Every edit can be undone from the session.",
    label: "Add command",
    caption: "Shown to the agent and in shared sessions.",
    "caption-strong": "This project",
    micro: "Everywhere",
    code: "cargo test --workspace --all-features",
  }

  const tokens = Object.fromEntries(tokensOf("text").map(({ name, value }) => [name, value]))
  const styles = Object.keys(tokens).flatMap((name) => /^--pm-text-(.+)-size$/.exec(name)?.[1] ?? [])
  const families = tokensOf("text-family")

  /** In pixels at the usual size of the browser, as DESIGN.md writes them. */
  function numbers(style: string): string {
    const part = (what: string) => parseFloat(tokens[`--pm-text-${style}-${what}`] as string)
    return [
      `${part("size") * 16} on ${part("line") * 16}`,
      `weight ${part("weight")}`,
      ...(part("tracking") === 0 ? [] : [`tracking ${part("tracking")}`]),
    ].join(", ")
  }
</script>

<div class="styles">
  {#each styles as style (style)}
    <div data-token="--pm-text-{style}">
      <div data-text-style={style} style={textStyle(style)}>{samples[style] ?? "Settings"}</div>
      <div class="numbers" style={textStyle("caption")}>text-{style}: {numbers(style)}</div>
    </div>
  {/each}
  {#each families as { name, value } (name)}
    <div data-token={name}>
      <div style="{textStyle('label')}; font-family: var({name})">{shortName(name)}</div>
      <div class="numbers" style={textStyle("caption")}>{value}</div>
    </div>
  {/each}
</div>

<style>
  .styles {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--pm-space-s16);
    overflow-wrap: anywhere;
  }

  .styles > div {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--pm-space-s2);
  }

  .numbers {
    color: var(--pm-color-muted-foreground);
  }
</style>
