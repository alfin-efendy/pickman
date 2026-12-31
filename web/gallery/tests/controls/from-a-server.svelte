<script lang="ts">
  // Controls that a server renders, and that the scripts of the page take over later.
  import { Button } from "@pickman/svelte/button"
  import { Card } from "@pickman/svelte/card"
  import { Checkbox } from "@pickman/svelte/checkbox"
  import { Field } from "@pickman/svelte/field"
  import { Input } from "@pickman/svelte/input"
  import { InputGroup, InputGroupEndButtons, InputGroupStartButtons } from "@pickman/svelte/input-group"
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
  <div id="enters">
    <Input id="sends" label="Message" onSubmit={() => {}} />
    <Input id="finds" label="Find" kind="search" onSubmit={() => {}} />
    <Input id="goes-on" label="Go on" kind="search" />
  </div>
  <div id="group"><InputInAGroup own={{ invalid: true, disabled: true }} /></div>
  <div id="fields">
    <div id="limit">
      <Field label="Limit" description="Sessions stop here." error="Enter an amount.">
        <InputGroup start="$" end="per day" startIcon="search" endIcon="info">
          <Input value="25.00" />
          <InputGroupStartButtons><Button label="Look" size="sm" /></InputGroupStartButtons>
          <InputGroupEndButtons><Button label="Reset" size="sm" /></InputGroupEndButtons>
        </InputGroup>
      </Field>
    </div>
    <div id="empty">
      <InputGroup start="$" end="per day" style="width: 200px">
        <Input label="Nothing beside" />
        <InputGroupStartButtons>
          {#each [] as label}<Button {label} size="sm" />{/each}
        </InputGroupStartButtons>
        <InputGroupEndButtons>
          {#each [] as label}<Button {label} size="sm" />{/each}
        </InputGroupEndButtons>
      </InputGroup>
    </div>
    <div id="several">
      <InputGroup start="$" style="width: 220px">
        <Input label="Little room" />
        <InputGroupStartButtons>
          {#each ["Look it up", "Go on"] as label}<Button {label} size="sm" />{/each}
        </InputGroupStartButtons>
        <InputGroupEndButtons>
          {#each ["Replace it", "Wipe it"] as label}<Button {label} size="sm" />{/each}
        </InputGroupEndButtons>
      </InputGroup>
    </div>
    <div id="own"><Field label="Own id" description="Help"><Input id="with-its-own" /></Field></div>
    <div id="where"><Field label="Where"><RadioGroup {items} value="two" /></Field></div>
    <div id="sounds"><Field label="Sounds"><Switch label="On" /></Field></div>
    <div id="off"><Field label="Off" description="Not now" disabled required><Input /></Field></div>
  </div>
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
