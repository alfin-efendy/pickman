# The web platform

The root `AGENTS.md` holds the rules that all three platforms share. Read it first.

## The theme and the gallery of the web

- `<Theme>` writes every token as a variable into the head of the page. A stylesheet reads
  `var(--pm-color-primary-text)`; `getTheme()` is for what a stylesheet cannot reach: `mode`,
  `reduced`, `colors` and `words`. The theme stands in the context of Svelte, so nothing of it stands
  in a module, where two pages of one server would share it.
- Colours fade with a CSS transition. A change of `mode` or `primary` brings every fade of a colour to
  its end, so a component does nothing for it. What changes a position, a size or a scale never uses
  a CSS transition, which does not know `reduced`: it uses `moving(start, "place")` or `looping(…)`
  of `web/svelte/src/theme/`. A component calls these and `getTheme()` while it starts, never later.
- `web/svelte/src/tokens/values.ts` holds the tokens for TypeScript, with the springs, the curves and
  the durations that `moving` and `looping` take.
- A page of the gallery is one folder in `web/gallery/src/pages/`, whose `index.ts` gives its
  examples; one that moves for ever says so with `moves: true`. The server of the gallery renders each
  page before the browser takes it over, so a page may not need JavaScript to show its texts.
- A browser test takes `test` from `web/gallery/tests/gallery-server.ts`, and gets the address of a
  running gallery as `gallery`. `IN_EACH` in `web/gallery/playwright.config.ts` names the tests that run
  in three browsers; the others run in Chromium.
- Stack blocks with margins in the gallery, not with grids inside grids: WebKit took 17 seconds for a
  page of seven levels.

## Svelte components and their contracts

`tools/generate/writers/look-svelte.ts` writes three files from the contracts that have `"web": true`.
Its helpers, and what its tests share, stand in `tools/generate/look/svelte/`.

- `web/svelte/src/<component>/look.ts` holds `ButtonOptions`, the types of the choices and of the
  entries, such as `ButtonVariant` and `DropdownMenuAction`, and `buttonDefaults`, `buttonMotion` and
  `buttonNumbers`. The defaults within an entry or a group have the name of its type, such as
  `dropdownMenuActionDefaults`. The `transition` of a movement goes to the behaviour layer as it
  stands. `reduced` says what stays of it under reduced motion.
- `look.css` beside it holds every value of the parts, in the cascade layer `pickman`. The component
  imports it with `import "./look.css"` and gives a part the class `pm-button-control`. The outermost
  element also gets the class `pm-button`; without it, the outermost part counts as that element, and
  one component inside another of its kind takes the values of the outer one.
- The outermost element carries the attributes: `data-variant="outline"`, `data-pressed="true"`,
  `data-state-pressed`, `data-choice-selected`. An option that is neither a choice nor yes or no is
  `data-icon="set"`, or has no attribute. A state counts as soon as its attribute is there, and Svelte
  writes `data-state-pressed="false"` for `false`, so give `undefined` instead.
- The part of an entry in a list carries `data-entry` with its kind, `item` where a list has only one
  kind, and the attributes of its own fields, states and choices. Inside it, only these count. The
  options of the component still come from the outermost element. No entry stands inside another one.
- Code reads a scale and an `offset` from a variable, such as `--pm-button-control-scale`, and the
  smallest press area from `--pm-button-press-area`. Neither the line nor the shadow of a part takes
  room: both are its `box-shadow`. `look.css` has no transitions; the component starts them.
- A component takes `Props<ButtonOptions>` and writes `{...rest satisfies Rest<ButtonOptions>}` on its
  outermost element, both from `shared/rest.ts`. An option that it forgets is then an error that names
  the option. `28-web-options.ts` fails for a component without that line.
- `web/gallery/src/every-option.svelte` uses every option of every built component. A content is a
  component of its own there, such as `<CardFooter>`, and stands in `CardOptions` as `footer?: never`.
  The main content stands between the tags, beside a trigger as `<DialogContent>`. `wayOf` in
  `types.ts` settles which is which.

## The cases on the web

`web/gallery/tests/cases.spec.ts` runs every case of every contract with `"web": true`, straight from
`design/components/`, in Chromium and with both Sveltes of `versions.json`. In `web/gallery`,
`bun run playwright test cases --grep Button` runs one component. `bun run check web` names each case,
and `build/cases/web/<component>.json` holds what became of it.

- A component gives each part `data-part="control"` or `data-part="row/large"`, on the element that is
  drawn, takes the focus and is announced. `data-part` stands before `{...rest}`, so that a component
  that brings another one of the kit along can call it by a part of its own:
  `<Button data-part="close" />`. A name counts for the first element that has it.
- The nearest part around the focus has it, but not for an element that stands around only some of the
  parts in there: that one belongs to none. What stands in a part that the contract names, or in another
  component of a fixture, never counts for the part or the component around it.
- In a contract, a case names the part that takes the focus: a part of its own around the ring and the
  label of a radio, or the ring where that is the control itself. The focus on a button around both is not
  that of the ring here. In Flutter it is.
- `web/gallery/src/components/<component>/` makes a component a page of the gallery. `example.svelte`
  holds the first example between `<!-- example -->` and `<!-- end of example -->`. The others are
  mounted from `design/gallery/`, before their steps and in the text size of the page.
- `<fixture>.svelte` beside it is a fixture. It takes the options and the events of the component as its
  properties and hands them on. It writes `bind:checked` for each value that changes, because the runner
  reads an option only from its binding and an event only from its function. Every other component stands
  in an element with `data-use="field"`.
- An application calls a Toast and does not place it. So `components/toast/toast.svelte` stands in for the
  component: it takes the same properties and calls `toast(…)` with them.
- The page of a case has a clock of its own, which stands still between the steps. It drives timers,
  frames and CSS transitions. After the last step it goes on only while something moves. A movement
  that never ends has to be one of `looping()`, whose running loops do not count.
- A component that is gone leaves no timer and no frame behind, or the case fails.
- A live region has to stand on the page before its text comes; only an alert is heard at once.
- `test` from `web/gallery/tests/runner/kit-test.ts` is for what a case cannot say: `run` takes a case of
  one's own, and `open` gives the page, in which `stage.wait(350)` lets time go on.
- Without a colour for its line, a part is a drawing. Its `lineWidth` is also a variable, such as
  `--pm-spinner-track-line-width`.

## The pictures and the sweeps of the web

`web/gallery/tests/sweeps.spec.ts` takes every example of every page and finds one that does not rest,
that has no room for text at 200%, that cannot be read without JavaScript, or that its window does not
hold. In `web/gallery`, `bun run playwright test sweeps.spec --grep "spinner,"` runs one page and says
why. `tools/pictures/web.ts` pictures them all, in Chromium. A new page is found by both, and neither has
a list to change.

- Each looks at one example alone, through `openAlone` in `tests/sweeps/alone.ts`: in the page of the
  cases and on its clock, in a window of 1200 by 800 or its own, before its steps and after them. When
  the last step is a `hold`, the mouse stays down. An example that is larger than its window after its
  steps gets no picture and is named, until its `window` is large enough.
- An example with `moves` is pictured before any time has passed. When something has to enter first, such
  as a toast that is loading, a step `wait` lets it. A step `set` does not reach the first example of a
  page, because that is written by hand.
- To rest is to have no timer, no frame callback and no animation for a second. What comes once, such as
  the end of a toast, may take 30 seconds before that. An `<animate>` in an SVG counts when it has no
  end. All that moves for ever goes through `looping(…)`: the picture shows the start of another loop too,
  but not of one on a `::before`.
- A text and its lines have to grow with the text size, so both are in `rem`. It ends with an ellipsis only
  where section 1 of `components.md` lets it. The list stands in `tests/sweeps/texts.ts`, by the classes
  `pm-<component>` and `pm-<component>-<part>`: a text in the open list of a Select has to wrap. A
  Typography with `maxLines` may end with one on its last line. A second copy of a label may be cut, as in
  the pill of Tabs, when it is `aria-hidden`. The sweep knows `maxLines` by `data-max-lines="set"` on the
  outermost element.
- An ellipsis shows only in the element whose own lines hold the text, not in a flex box around it.
- A text stays inside whatever holds it, also where one sees no edge: a height is a `min-height`, or a
  second line lies over what stands below. Only in an area that scrolls may a row be longer than its box.
  No text lies on another one, unless something filled stands between them, as an open panel does. Look
  for yourself at a text near an icon or over a field: the sweep knows only where other texts lie.
- What is open in the top layer or `fixed` stands in the window as a whole, also at 200%: what is too long
  scrolls inside.
- What scrolls does not centre its content, or does so with `safe center`: when that is too long, nobody can
  scroll to its start.
- Without JavaScript an example has to show the same texts, names and colours as with it, before its
  steps, from a server with the newest Svelte and with the oldest. So a server renders what is open at the start, and no text waits for a script to fade in. A
  stylesheet may fade it in. The copy of a label in a pill, which is `aria-hidden`, may come from a script:
  a label counts in the colours that one sees, so the chosen one has to look chosen from the start. What
  only a script puts behind a text, such as the highlight of a row, may be missing when the text can be
  read without it. Clip the copy with `clip-path: inset(…)` or a box that cuts it off. The sweeps know no
  other shape.
- A trial page that breaks one rule stands beside each sweep, in `rest.spec.ts` and the others.

## The shared parts of a control on the web

They stand in `web/svelte/src/shared/`. Button and Switch show how they go together. Each is called while
the component starts.

- `pressable({ … })` in `press.svelte.ts` is every control that is pressed. `{...press.control}` goes to the
  element that takes the focus, before `{...rest}`. It writes `data-state-hover`, `-pressed` and `-focus` and
  listens by itself, so an `onclick` of the application comes beside it and not in its place. `disabled` and
  `busy` are getters. Dimming with `data-state-disabled` is up to the control, because a Field dims once for
  all that stands in it.
- The press is the browser's `click`, which also comes from a key, a label and a screen reader, so a control
  is a `<button>` or a link. `keys: ["Space"]` is for what is not pressed with Enter.
- A press that was cancelled does not come back, even when a fieldset is disabled and enabled in one turn.
  `pressable` refuses the click, so a form is not sent either. A separate click of a script, a screen reader or a
  label still counts on a control that can be pressed. A trial for each control stands in `held-press.spec.ts`.
- The focus line shows only when a key brought the focus. A press or a script that moves the focus does
  nothing for it. A `tabindex` stands on every enabled control, because Safari then gives it the focus on a click.
  A disabled link has none, whatever the application gave it.
  Before its scripts run, a control has the line from `:focus-visible` of the browser, in `press.css`. Where the
  line stands on a part inside the control, that rule has to go to the part too.
- `shrink` names the variable of `look.css` with the scale. `{@attach press.shrinks}` goes to what shrinks: all of
  a Button, only the thumb of a Switch. `press.scale` is its scale now. Where the control itself shrinks, write it
  into `--pm-press-scale`, which keeps the press area as it is.
- `--pm-press-area` is the smallest press area, from `--pm-button-press-area`. A control that is drawn smaller
  can be pressed beside it, and steps back from everything there that it does not stand on.
- `cutText(() => label)` in `cut-text.ts` ends a text of one line with an ellipsis: `{...cut.attributes}` on the
  element that holds nothing but the text. The box around it is a grid with the column `minmax(0, max-content)`,
  or a long text makes a grid of the application wider than its parent.
- `fieldScope({ … })` in `field-scope.ts` is what a Field around the control sets, and is empty without one. The
  control says with it what it is: its own `id`, whether the label names it in `for` (`takesFor`) and whether that is
  its name (`takesLabel`). What only asks calls it without anything. `label`, `description` and `error` are ids of
  elements. `{...describedBy(field, rest)}` behind `{...rest}` announces them and marks the control for its Field, and
  `namedBy(field, rest)` is its `aria-labelledby`. Whoever holds a second control beside the one of the Field calls
  `setFieldScope` for it.
- `fade(…)` in `fade.ts` is the time and the curve of a CSS transition for a colour, d160 without an argument.
- No `<svelte:element>` stands where the focus or a selection can be: the oldest Svelte puts it in once more when
  the scripts take over a page from a server, and both are lost. Button, Typography and Card write their elements.
- A control keeps its size where a parent stretches what stands in it: `fit-content`, and not `align-self`, which
  would take the place in the row from the application.
- `test` from `web/gallery/tests/controls/controls.ts` opens a component, or a composition of that folder such as
  a form, also for a user with a touch screen. What every control owes is tried in `controls.spec.ts`, in three
  browsers.

## The shared parts of a group, a choice and a content on the web

They stand in `web/svelte/src/shared/` too. Toggle Group, Tabs, Checkbox, Radio Group, Badge and Card show
how they go together.

- `gliding({ … })` in `glide.svelte.ts` moves the pill, the mark or the dot from one entry to the next. At rest
  it lies in the chosen entry and nobody measures it, so a server draws it and a new window size moves
  nothing. `glide.from(value)` tells where it is in the box of an entry, on its way only. When the entries
  change their places meanwhile, it goes on to where its own one is now.
- `<Pill>` in `pill.svelte` holds the content of an entry and draws the pill behind it. At rest the content has the
  colour `chosenText`. While the pill passes, it lies below the pill, and a copy of what is on the page shows as
  much of it as lies inside the pill. An icon of the application is mounted once: the copy has no ids, no state
  and no place in the tree for screen readers. An entry that is dimmed may be no layer of its own for that long:
  it dims its two texts instead.
- `<ScrollRow>` in `scroll-row.svelte` holds the entries. It brings one into view on a new focus, a key and a new
  choice, the latest of them, and keeps it there when a size changes. Nothing else moves the row, so what the
  user has scrolled away stays away. It reaches out of the list by as much as a focus line does, and the list
  cuts it off again while no line is there. An entry is never wider than the room, and ends with an ellipsis.
- `keepsFocus(instead)` in `keep-focus.ts` is an attachment for an area. When a change of the page takes the focus
  from what has it in there, that element has it back, or `instead` gets it: the entry in the order of Tab, or the
  first thing in a panel that `canHaveFocus`. It never takes the focus from where the application has put it.
- `tabStop({ … })` in `tab-stop.svelte.ts` is the one entry of a group in the order of Tab: the one with the focus
  while the focus is in the group, and else the chosen one or the first.
- `fieldsetAround()` in `fieldset.svelte.ts` tells whether a `<fieldset disabled>` disables the control. Take it
  together with `disabled`, so that the control is dimmed and shows neither hover nor press. The attribute `disabled`
  is written without it: the browser knows of the fieldset by itself, also when the control has been moved. All
  controls of a document or a shadow root share one `MutationObserver`, which looks only at what was added, taken out
  or turned. While a control is off the page, a shared `ResizeObserver` sees it return even in another shadow root.
  A link without its styles may have no size to observe, so an `IntersectionObserver` sees it come into view, and
  the link checks its fieldsets again before a click, which a script can give it before either observer runs.
- A Label looks after the `aria-labelledby` that it gives to its control, as long as both are there. A control does
  nothing for it. While the control has that name, the Label itself is `aria-hidden`: each name and each
  description is heard once.
- An entry of a group is a component of its own, because each one calls `pressable`. `withoutRepeats` and
  `reportEntries` in `entries.ts` treat two entries with one value.
- `<ChoiceRow>` in `choice-row.svelte` is a square or a ring with its texts. The control inside is a small
  button, whose press area is the whole row. So the states stand on the row as well, where `look.css` reads them.
  The button announces the label and the description, so the two texts are `aria-hidden`.
- `<Exchange>` in `exchange.svelte` lets one content give way to the next. The component that holds it measures
  its own width in `$effect.pre`, before the page changes.
- A content that is a component of its own, such as `<CardAction>`, calls `handOver` from `content-scope.ts`
  while it starts, and its owner draws its children in `<Contents bind:found>`. The binding makes a server draw
  the owner once more, now with that content. An effect would come too late for it. What is handed over is a
  snippet of the component itself, so that another snippet of the application shows too.
- A part of an entry carries the value of that entry, as in `icon/light`, `chosenText/light` and `label/light`. The
  one pill of a row is `pill`, and with several choices each is `pill/light`.

## The panels of the web

`web/svelte/src/shared/panel.svelte` is the base of everything that opens over the page. Popover shows how a component
uses it.

- What is special about a panel comes from its caller: the class with the look, the role and the label, the movement,
  `firstFocus` and `onTabOut`. Without `firstFocus` a panel leaves the focus where it is, and without `onTabOut` nothing
  happens when Tab leads out of it. `kind` is its place in the stack, and so also on the screen.
- `<Panel {open} … onClose={(why) => …}>` never closes itself. It asks, and the caller changes `open` and tells its event.
  `why` is `escape`, `outside`, or `gone` when the panel around it leaves or its trigger cannot be seen.
- `Presence` in `behavior/presence.ts` says `entering`, `open`, `leaving` or `gone`. It has no state but the values of
  its movements, so it turns round by itself. Start each `moving(…)` at `startOf(passage, open)`, and call `follow()`
  when `open` has changed.
- A panel that is open from the start does not move and does not take the focus. A server renders it like that.
- The outermost element of `Panel` is the layer. With scripts it is a `popover="manual"`, which lies in the top layer
  exactly over the trigger, and the box in it is anchored to it. Do not anchor a panel to an element that scrolls: a
  browser works out the room beside it once, and Firefox 162 does so as if the page had not scrolled.
- `whereabouts(element, own, look)` in `whereabouts.ts` hears of everything that may move, hide or take away the
  trigger: scrolling, sizes, the tree, attributes, transitions and animations. One `look` at the real bounds follows on
  all of them, in the frame that is drawn next, and works out the whole place. Add an event there, and never a second
  look or a loop. Frames are asked for only while the trigger moves, or while an animation runs that may take it along.
- `placed.css` says all of the place. The caller sets `--pm-panel-offset` on the panel and `--pm-panel-edge` around it.
  Which side it really is only a script can tell: `place.growth(box)`. A panel that stands beside nothing, such as a
  Dialog, gives `Panel` a `place` of its own, without `follow` and `settle`.
- A panel is as wide as its content, and a text field or a Field asks it for all the room there is. How much that is says
  `--pm-panel-room`, which the caller sets on the panel, as Popover does; without it a text field asks for its own 208.
  A new component that is as wide as its parent allows asks in the same way. `panel-room.spec.ts` holds the widths, and
  Flutter and egui have a test with the same numbers.
  - A Field needs none of that room. An Input, a Textarea and an Input Group do, because no browser lets them want a
    width without needing it. So whatever holds one of them in a panel gets `min-width: 0`, and two in a row share the
    room. A limit: a box as wide as its content, such as an `inline-block`, is wider than a panel that has less room
    than that beside its trigger. An application gives it `max-width: 100%`.
- Whatever changes the room of a panel or its content ends in `settle()` of `Panel`. A panel that is too long for both
  sides keeps its side and its height in between. Otherwise Chromium and WebKit draw it in its full height for a
  moment, and the user is at its start again.
- A panel moves along its trigger to stay in the window, but never past it: with a trigger out of the window it
  leaves too. A trigger that a bar of the device or the keyboard only covers is still in the window: the panel then
  stays at the free edge. `--pm-hold-…` in `placed.css` does so, once a script has set `data-trigger-in-window`.
- `--pm-safe-top`, `-right`, `-bottom` and `-left` are what a device takes of the window, from `env(safe-area-inset-…)`.
- The offset of a panel counts at the end that `data-stands` names, and `--pm-panel-edge` at the other end. A browser
  finds the side by itself, and the script writes it there afterwards.
- A length that comes from `getBoundingClientRect` is one of the window, and one in a style is one of its element, which
  a `zoom` makes longer. `zoomOf(layer)` in `lengths.ts` lies between the two, and `windowAround(layer)` is the window
  without its scroll bars: `100dvw` and `innerWidth` count those too.
- A trigger cannot be seen when it is hidden, made invisible or out of the page. The panel then asks once to be closed,
  and leaves the focus alone. A trigger that is only moved in the tree is not gone. The browser takes a moved panel out of
  the top layer, so `comeBack()` of `Panel` shows it again in the same turn, the outer one first, with the focus.
- What opens or turns round on its way out is the topmost: in the stack, on the screen and for the focus. The stack
  remembers in which order the layers were shown, and calls `raise` where that differs from its own.
- `panelStack` in `panel-stack.ts` knows the open panels, and `hasModal`. It alone listens for Escape and for a press
  outside, and gives each to the topmost that takes it. A panel without `onEscape` or `onPressOutside` lets it through. A
  key that something in the panel has used (`preventDefault`), or that an input method uses, closes nothing.
- A press is outside only when the shadow root says so in which the panel stands: the window does not see what a closed
  root holds. A press on a scroll bar is none (`scroll-bar.ts`), and one into an `<iframe>` beside the panel is one.
- `setTriggerScope({ … })` around a trigger is all that a Button needs: `pressable` reads it with `triggerScope()`, writes
  `aria-expanded`, `aria-haspopup` and `aria-controls`, and tells of each press whether a key made it. A scope hides the one
  around it. Whoever wants both, such as a Tooltip around the Button of a Popover, reads the outer one first and hands it on.
- `Panel` empties the scope of a Field, of an Input Group and of a trigger for what stands in it. A new scope around
  a control gets its line there too. A `<fieldset disabled>` around the trigger still reaches the panel, because HTML does
  that.
- What no browser tells, or what a page without scripts cannot do, is a limit. An application has to know these:
  - Before the scripts run, an open panel that a server has rendered stands in the page and not over it. An element of
    the application with `overflow: hidden` and a `transform`, or whatever else holds what is `fixed`, then cuts it off.
    And in a window that is narrower than the panel, a scroll bar covers as much of the panel as it is wide.
  - A page whose Content-Security-Policy refuses style attributes gets the right place only once the scripts run.
  - The panel does not follow a trigger that an area hides completely, or that is out of the window, when it is moved by
    a rule such as `:hover`, by a change of a stylesheet from a script, by a font that comes late or by the start of
    `animate(…)`. It does as soon as anything else happens on the page. While some of the trigger can be seen, it follows
    one frame later. A trigger that a rule makes invisible by `visibility` alone is always found that late.
  - A press into an `<iframe>` is only heard as the focus that the page loses to it. So it closes nothing when that frame
    had the focus already, and a script that gives a frame the focus closes the panel.
  - A scroll bar that lies over the content and takes no room cannot be told from the content, nor one in a closed shadow
    root in which the panel does not stand. A press there is one outside.
- `scroll-bars.spec.ts` runs with scroll bars that take room. Playwright hides them in all other tests.
- On its live page in the gallery an example starts closed, because several open panels would cover each other. Alone,
  for a case, a picture or a sweep, it is as `design/gallery/` says. `live` in `pages.ts` does so. The first example
  takes the property `startsOpen` for it, and not `open`: alone, it would be given the default of that option.
- `sweeps/leaks.ts` opens the first example of a page that a step can set, if its contract has `open`, 200 times. It takes
  about half a minute. What it counts has to be the same afterwards, to the last one.
## The text fields of the web

Input and Textarea stand on two parts of `web/svelte/src/shared/`, and so do Input Group, Select and Combobox.

- `<TextFrame>` in `text-frame.svelte` is the frame: the line, the ring, the width, and the movement when an error
  appears. It draws no element. Its snippet gets `frame`, which goes behind `{...rest}` on the element that is the
  frame. The class of that element brings the look, such as `pm-input-control`, and `look` names it once more,
  because the frame reads `--pm-input-control-line` and `-line-width`. The caller says `isFocused`, `isInvalid` and
  `isOff`. The pointer it finds itself, and whether a Field dims already too.
- The ring is an `outline` that is there all the time, clear without an error, so that it can fade both ways. Of the
  line, the colour alone fades: it is a registered variable, and its width is there at once.
- In forced colours the outline alone is the frame, in every component: thin, thicker with the focus, and double with an
  error. Nothing there may depend on a colour or on a shadow, and a clear border would be drawn.
- `textField({ … })` in `text-field.svelte.ts` is what an `<input>` and a `<textarea>` share. `{...text.control}` goes
  behind `{...rest}` and before `{...frame}`. The text is written by it alone, never with `value` or `bind:value` in
  the markup: it keeps the caret, leaves a composition alone, and takes over what the user typed before the scripts
  ran. `defaultValue={text.start}` is what a reset brings back. A server writes that text as `value`, because the oldest
  Svelte does not do so for `defaultValue`. `isProse: false` is for an address or code, which a phone does not correct.
- An Input with `onSubmit` sets `enterkeyhint`, or a phone turns Enter into a key that goes on to the next field. Chrome on
  Android tells of each repeat of a hardware key as a new press, so an Enter that is held down there submits again and again,
  and presses a Button as often: a limit.
- `onReset` in `reset.ts` is for every control with a `name`. The form that owns the control counts, also one that the
  attribute `form` names, and it asks whether the application refuses the reset once nobody else can. What the
  control sends gets `form={rest.form}` too.
- `inputGroupScope()` in `input-group-scope.ts` tells an Input that a group stands around it. The group puts the
  Input into `<GroupedInput bind:input>` and reads `input.isFocused`, `.isInvalid` and `.isOff`, also on a server.
  The frame gets `source={input}` too, so that another Input does not go on with the movement of the one before.
  `input.focus()` is for a press beside the text, and leaves a caret. A panel calls `setInputGroupScope(undefined)` for what stands in it.
- A Textarea grows by `field-sizing`. A browser without it gets the attribute `rows`, which `textarea/rows.ts`
  counts. A test tries that way in every browser with `field-sizing: fixed !important`.
  Without a text it is as high as its placeholder. Those rows are counted in every browser and give the height,
  because WebKit forgets the padding and `max-height` there. `onNewLines` counts again for another size or font.
  What is measured for a moment goes through `asIf`, which leaves the style of the application as it was.
  A test waits with `sized`: a browser tells of a new size only after it has drawn.
- A browser cuts off what scrolls at the border, not at the padding. So the padding above and below a Textarea is a
  clear border, its line is the outline and its ring the shadow. Everywhere else it is the other way round.
- Without `field-sizing`, Firefox gives a field the width of 20 letters. `margin-inline-end` of the frame mends that where
  the parent asks for a width, and is 0 everywhere else.
- `asleep` gives a page from a server, with the newest Svelte or, after `test.use({ svelte: "oldest" })`, with the oldest.
- `web/gallery/tests/text-fields.spec.ts` runs in three browsers. `text-input.spec.ts` holds what only Chromium
  lets a test do: the tree for screen readers, a composition, the clipboard, a drag and a field filled in by the browser.

## Input Group and Field on the web

- A Field finds its control by `data-field-control`, wherever it stands, and at the moment of a press or of the focus:
  another one may be there by then. What the page of a server needs, the `for` of the label and the gap, the control
  tells while it starts (`join`), and the Field is drawn once more.
- On a server, what comes from `bind:` in the markup, such as `control`, `input` or `found`, is right only when it is
  read in the markup or in a function. A `$derived` is not worked out again for the second drawing.
- `errorSaid` in `field-error.ts` decides who says an error. It waits two frames for the focus, because an application
  may move that in a callback of the next frame. What speaks is the region of `announce`, which `standBy` puts on the
  page before; the text that one sees has `aria-live="off"`. A focus counts when it comes into the control, not when it
  was there or goes from one entry to the next. In a panel on its way out it says nothing, and what nobody has heard
  waits in case the panel turns round. Whatever else calls `announce` asks `panelAround()` about that too.
- `held-press.ts` keeps one record of the gestures of each root, from the moment that a pointer or a key goes down until the
  browser has sent its click, also while Fields and groups come and go. Never listen for a pointer beside it: a holder that
  is new sees only half of a press. `heldPress(area, find)` asks it: `find` names what a press is for, first the element
  and then all that makes it that one, and `allows(event, target)` says whether the event may press that now.
  - A press is called off, and stays so until the next one, when what it is for is disabled, another one, gone, or away from
    where it was, also by scrolling. Nothing is watched while nothing is held.
  - What makes a control that one is the `id` of the application, or without one its name for a screen reader. So a Button
    whose label counts seconds keeps its press only with an `id`. An `id` on another element is another control.
  - A click that belongs to no gesture counts: that of a `<label>`, of a script and of a screen reader.
  - Before the first group, Field or Label is on the page, nobody keeps a record.
- `leadsTo(find, isDisabled)` in `label-press.ts` is the press on a label, for a Label and for the label of a Field alike. It
  asks the same record.
- In an Input Group, the Buttons of both ends stand in the row of the frame itself, with `display: contents` around them,
  so that the widest of all gets narrower first. Between them stands one box with the rest, which begins with a third of the
  room. `flex: 10000 0 0px` with `max-width: max-content` is what fills them up from nothing, all alike.
- `setTightRoom()` in `cut-text.ts` keeps room for the ellipsis of each Button in there. `cutText(text, true)` is for a
  text that may have less than a letter and the ellipsis. Both then show the ellipsis alone, which no browser does by itself.
- A press beside the Input prevents `mousedown`, or the Input would lose the focus for a moment. So a selection cannot
  begin on a text of the group; one that begins elsewhere takes it along.
- A panel on a Button of a group stands in the frame on the page, but takes nothing from it: `<Panel>` empties the scopes
  and ends the tight room of the texts, and what reads the pointer, a key or a press in the frame asks `standsIn(area, element)`
  of `roots.ts`, which leaves out what stands in `[popover]`.
- Where the Buttons need more than there is, the frame can scroll only while one of them, or what stands in a panel
  on one, has the focus (`:has([data-buttons] :focus)`), while the Input has it and is out of sight at the start of the
  row (`data-shows-input`), and while a pointer holds anything (`data-stays`). Else it clips, and the row stands at
  its start. A browser scrolls to what is out of sight and not to what is cut, so a script shows all of the Button that a
  key reaches. The Input is 1 wide there, for its caret. A frame narrower than its own paddings, which is 32 without
  Buttons, is wider than its parent: a limit.
  - A press by a pointer never moves the row, also when the focus leaves with its down: the row goes where it belongs
    when the click has come. `heldPress(area, find, hear)` tells the group so. A Button that was pressed keeps the row
    where it is. Only when nothing of it can be seen, as when the application gives the focus back to it, the row shows
    it.
  - A frame that clips keeps the place that it had scrolled to, and goes there again with the next focus. `goBack`
    puts it to 0, but not when the window loses the focus: that comes back to the same Button. No test here sees
    this, because Playwright gives every page the focus.
  - Not every browser tells when what has the focus is replaced, taken out or put in elsewhere. `isFocused` of the
    Input knows it, so the group follows that too.
- A server cannot count the elements at an end, so there each Button tells itself through the `join` of its Field scope. What
  is no control of the kit is not counted before the scripts run. A Button before the Input is drawn anew when they come, and
  the group gives its successor the focus that it had.
- Chromium on Linux draws letters in whole pixels, unless a zoom or the screen scales them. So a text is some pixels wider
  or narrower there than on Windows, and has another width under a zoom. The kit measures it as it is drawn, and a test
  measures the Button that it counts from instead of writing its width down.
- What a `ResizeObserver` does may not change the size of what it watches: the browser tells of an error of the page then.
  So the ellipsis alone lies over the letters, and asks for no room.
- `field.spec.ts` and `input-group.spec.ts` run in three browsers. `fields-told.spec.ts` holds the tree for screen readers,
  a finger and an Input that the browser has filled in, which only Chromium lets a test do. `group-presses.spec.ts` has a
  table of what may change under a press, for each way to press. `a-field.svelte`,
  `an-input-group.svelte` and `fields-in-a-list.svelte` are the applications around them. `panels-and-fields.spec.ts` tries
  both together with a Popover.
