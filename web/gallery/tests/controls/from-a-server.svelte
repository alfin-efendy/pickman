<script lang="ts">
  // Controls that a server renders, and that the scripts of the page take over later.
  import { Button } from "@pickman/svelte/button"
  import { Card } from "@pickman/svelte/card"
  import { Checkbox } from "@pickman/svelte/checkbox"
  import { Input } from "@pickman/svelte/input"
  import { RadioGroup } from "@pickman/svelte/radio-group"
  import { Switch } from "@pickman/svelte/switch"
  import { Tabs } from "@pickman/svelte/tabs"
  import { Textarea } from "@pickman/svelte/textarea"
  import { Theme } from "@pickman/svelte/theme"
  import { Toggle } from "@pickman/svelte/toggle"
  import { ToggleGroup } from "@pickman/svelte/toggle-group"
  import { Typography } from "@pickman/svelte/typography"

  import InputInAGroup from "./input-in-a-group.svelte"
  import OwnDrawing from "./own-drawing.svelte"

  let name = $state("Alfina")
  let notes = $state("\none\ntwo\nthree")
  let old = $state("\rfirst\rsecond")
  const told = $state<string[]>([])
  const tell = (value: string) => void told.push(value)

  const items = [
    { value: "one", label: "One" },
    { value: "two", label: "Two" },
  ]
</script>

{#snippet inside()}Inside{/snippet}
{#snippet drawn()}<svg id="fixed" viewBox="0 0 16 16">
    <path d="M0 0H16V16H0" fill="currentColor" />
  </svg>{/snippet}
{#snippet component()}<OwnDrawing />{/snippet}

<Theme>
  <p><Button id="button" label="Save changes" /></p>
  <p><Button id="link" label="Help" href="#help" /></p>
  <p><Switch id="switch" label="Reduce motion" /></p>
  <div id="toggle-group"><ToggleGroup label="Theme" {items} value="two" /></div>
  <div id="tabs"><Tabs label="Settings" items={items.map((item) => ({ ...item, content: inside }))} /></div>
  <div id="icons">
    <Tabs label="Fixed" items={items.map((item, at) => ({ ...item, icon: at === 0 ? drawn : undefined }))} />
    <Tabs label="Its own" items={items.map((item) => ({ ...item, icon: component }))} />
    <ToggleGroup
      label="Several"
      items={items.map((item) => ({ ...item, icon: component }))}
      multiple
      value={["one"]}
    />
  </div>
  <div id="line"><Tabs label="Lines" {items} value="two" variant="line" /></div>
  <div id="checkbox"><Checkbox label="Read files" checked /></div>
  <div id="radio-group"><RadioGroup label="Where" {items} value="two" /></div>
  <form id="texts">
    <Input id="input" label="Name" bind:value={name} onValueChange={tell} />
    <Input id="invalid" label="Limit" value="-5" invalid />
    <Textarea id="textarea" label="Notes" bind:value={notes} onValueChange={tell} />
    <Textarea id="hint" label="More" placeholder={"one\ntwo\nthree"} />
    <output>{JSON.stringify({ name, notes, told })}</output>
    <button type="reset">Reset</button>
  </form>
  <form id="old-lines">
    <Textarea id="old" label="From an old file" bind:value={old} />
    <output>{JSON.stringify(old)}</output>
    <Textarea id="long-hint" label="An example" placeholder={Array(15).fill("ab").join("\n")} />
  </form>
  <div id="group"><InputInAGroup own={{ invalid: true, disabled: true }} /></div>
  <fieldset disabled>
    <Toggle id="off-toggle" label="Bold" />
    <Button id="off-button" label="Save changes" />
    <Button id="off-link" label="Help" href="#help" />
    <Switch id="off-switch" label="Reduce motion" />
  </fieldset>
  <Card id="card" title="Account">
    <Button id="in-a-card" label="Sign out" />
    <Typography id="text" text="Shown in shared sessions." />
  </Card>
</Theme>
