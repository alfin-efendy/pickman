# Components of wave 1

Everything that a component contract needs and that the pictures cannot say: options, sizes, colours, motion, keys, roles and cases.

`components/button.json` and `components/switch.json` are finished contracts and show the form. The other 24 stand here as tables. The builder writes `design/components/<name>.json` for each of them from its section, in the form of `component.schema.json`, before writing the component. Where a picture in `../mockups/` and this file differ, this file wins. Where `../spec.md` and this file differ, this file wins for what happens inside a component, and the spec for the screens, the tools and everything else.

Contents:

1. Rules for every component
2. Shared behaviour
3. Actions and choices: Toggle, Toggle Group, Checkbox, Radio Group, Tabs
4. Display: Badge, Spinner, Card, Item, Separator, Label, Typography
5. Text: Input, Textarea, Input Group, Field
6. Panels: Dialog, Alert Dialog, Popover, Dropdown Menu, Tooltip, Toast
7. Lists: Select, Combobox
8. Roles on each platform
9. One interface in three languages

## 1. Rules for every component

A section below only names what it adds to these rules or changes in them.

### Sizes

- A number is a CSS pixel on the web, a logical pixel in Flutter and a point in egui.
- `control.pointer.*` heights are for the web and egui, `control.touch.*` heights for Flutter. A table writes `control.md` for the pair. A phone's browser gets the web's sizes.
- A height is a minimum. It grows when the user's text is larger.
- On the web, text sizes, line heights and control heights are written in `rem`, with 16 px to 1 rem. All other sizes are in px, except those of icons and Spinners.
- An icon, and a Spinner with its ring, grow with the user's text size as the text beside them does: in `rem` on the web, by the text scale in Flutter, and by the zoom factor in egui. A size in a contract is the size at 100%.
- The press area is at least 24 by 24 on the web and in egui, and at least 48 by 48 in Flutter. It may be larger than what is drawn. Two press areas do not overlap.
- "Start" and "end" follow the reading direction on the web and in Flutter. In egui, start is left and end is right.
- A line is drawn inside the edge of its part and takes no extra room. It is 1 wide where no width is given.
- Input, Textarea, Input Group, Select, Combobox, Field, Card, Item, Separator and the panel of Tabs are as wide as their parent allows. Where the parent sets no limit, the first five are 208 wide. Everything else is as wide as its content, and at most as wide as its parent.

### Text

- One-line texts do not wrap: Button, Toggle, Toggle Group, Tabs, Badge, menu rows and the closed Select. When the room is too small, the text ends with an ellipsis. Screen readers still get the whole text.
- On the web and in egui, the component measures whether its text is cut. Only then it shows the whole text as a Tooltip, on hover and on keyboard focus. A plain text, such as a Typography with `maxLines`, takes no focus and shows it on hover only.
- Labels, descriptions, error texts, dialog texts and the rows of an open list wrap.
- Numbers that change in place use figures of equal width. The kit does so in Badge and in the description and the error of a Field. egui cannot ask a font for them, so it gives each digit a cell of fixed width.
- Plain texts can be selected and copied where the platform offers it by itself: on the web and in egui, not in Flutter.

### States

- **Hover** exists for a mouse and a pen. Touch shows none.
- **Pressed** follows the pointer: it starts on the way down, ends when the pointer leaves the part or lets go, and the action happens on letting go inside the part. A key acts at once and need not show the pressed look.
- **Focus** is a `ring` line, 2 wide, with a gap of 2 outside the edge. Its corner radius is the part's radius plus 4. It shows only when the focus came from the keyboard. Text fields are the exception: they show their own focus line whenever they have the focus. The rows of an open menu or list show their highlight instead of the line. The panel of Tabs and a Toast show the line when they have the focus themselves. A card from the bottom does not, because it takes the focus without a key.
- **Disabled** draws the whole control at `opacity.disabled`. It reacts to nothing, Tab skips it, and a screen reader announces it as disabled. What stands inside a disabled part is not dimmed a second time.
- Several states can hold at once. A value in a contract names the states in which it changes, and only those compete. The last one in this order wins: rest, hover, active, pressed, focus, error, loading, disabled. So a Button with the keyboard focus keeps its hover fill and its press scale, because neither of them names focus.
- A part that is filled with `primary.fill` also has a line in `primary.outline` and uses `primary.on` for what stands on it. Only Button and Toggle turn to `primary.hover` and `primary.pressed`. A chosen box, track or pill keeps its fill.

### Motion

- Colour changes take `d160` on `standard`, unless a section says otherwise. When the application changes `mode` or `primary`, every part takes its new colours at once.
- "Press scale 0.97" means that the part shrinks to that size while it is pressed, on the spring `press`.
- A spring that gets a new target continues from its present position and speed. A change with a duration starts from the present value and takes its whole duration.
- Under reduced motion, whatever changes a position, a size or a scale jumps to its end. Opacity and colour keep their motion. A loop stops, except the Spinner's pulse.
- A loop that goes there and back runs its curve once for each half.
- Dropdown Menu, Select and Combobox are there at once when a key opens them. All other panels move then too.
- When nothing moves, nothing is drawn again.

### Options and events

- A value and its event belong together: `checked` and `onCheckedChange`, `value` and `onValueChange`, `open` and `onOpenChange`. The event fires only when the user changes the value, never when the application sets it.
- When a choice closes a panel, the events come in this order: the new value, `onQueryChange` with the empty text, `onOpenChange` with no.
- `value` is null when nothing is chosen.
- Every control has a `label`. Without a visible place for it, it is only announced.
- "Required outside a Field" means that a Field around the control gives its own label to it. A Label that names the control does the same, and its text wins over `label`. Without any of the three, development builds report it. In the contract, `required` is then `outsideField`.
- An icon option takes one of the kit's icons or the platform's own content: a snippet in Svelte, a widget in Dart, a closure that draws in Rust. Icons take the colour of the text beside them.
- On the web, a component passes attributes that it does not know, among them `class` and `style`, to its outermost element. An option of its contract is never passed on: the generated types refuse a component that forgets one. The kit's styles stand in a cascade layer, so the application's own CSS wins. Dart and Rust have no such way in wave 1.
- On the web, a control with the option `name` takes part in the `<form>` around it: it sends its value, and a reset brings back the value it started with.

### Words of the kit

All built-in words stand in one list, `design/words.json`. The application can replace the whole list, and then gives every word:

| Key | Word |
|---|---|
| `close` | "Close" |
| `back` | "Back" |
| `noResults` | "No results" |
| `oneResult` | "1 result" |
| `results` | "{count} results", with the number in place of `{count}` |
| `loading` | "Loading" |
| `notifications` | "Notifications" |
| `cut`, `copy`, `paste`, `selectAll` | "Cut", "Copy", "Paste", "Select all" |

### Icons

The kit draws these icons itself: `check`, `chevron`, `close`, `more`, `search`, `eye`, `eyeOff`, `pencil`, `copy`, `trash`, `info`, `warning`, `error`, `plus`. They stand on a grid of 16, with lines of 1.5 and round ends. Each is one SVG file in `design/icons/`, and the generator turns it into a form for each platform.

### Names in cases

A part that exists several times is named with the value of its entry: `row/large`, `item/light`, `tab/model`. Every row of a menu, also a radio row, takes its label in lower case with hyphens: `row/copy-path`. The event of a group of radio rows carries the row that was pressed: `row/compact.onValueChange`.

### Fixtures

Many cases need more than one component: a Label needs an Input, a Dialog needs a trigger and a field. The contract describes such a composition once, under `fixtures`, with every text in it. Each platform builds it once, under the same name. In a case, the parts of the other components carry the name that the fixture gives them: `field.control`.

A case whose fixture needs a component of a later step of the rollout is added in that step.

### Cases that every control has

A control is a component that takes the focus. The contracts of all controls hold these cases; the sections below do not repeat them.

- It is announced with its role and its label.
- Disabled, it ignores the pointer and the keyboard, fires nothing, and Tab skips it.
- Setting its value from the application shows the new value and fires nothing.

Tabs have no `disabled` of their own: there, a disabled tab counts. In an Input Group it is a disabled Input. A control without a value, such as a Button, leaves out the third case.

## 2. Shared behaviour

Each of these is written once per platform, in the behaviour layer, and knows nothing about drawing.

### Moving in a group

One entry of the group is in the order of Tab: the chosen one, else the first that is not disabled. Where several can be chosen, it is the one that had the focus last, else the first chosen one, else the first. The arrow keys move between the entries, Home and End go to the first and the last. Disabled entries are skipped. With `loop`, the arrow at the last entry goes to the first one, and the other way round. A group that lies in a row uses ArrowLeft and ArrowRight, a group that stands uses ArrowUp and ArrowDown.

### Type-ahead

In an open list or menu, letters that follow each other within 500 ms form a word. The active row moves to the next row that starts with it. One letter typed several times steps through the rows that start with it. Text is compared as in the next section.

### Comparing text

Before two texts are compared, both are changed to lower case and lose their accents. An accent is what the Unicode decomposition of a letter separates from it, for Latin letters from U+00C0 to U+024F and from U+1E00 to U+1EFF. The generator writes the table, because Dart and Rust cannot decompose a letter with their standard libraries. "é" equals "e"; "ø" stays "ø".

### Placing a panel

- `side` is `top`, `right`, `bottom` or `left`, `align` is `start`, `center` or `end`.
- The panel stands 8 from its trigger and at least 8 from every edge of the window.
- When it does not fit on its side and the opposite side has more room, it goes there.
- It slides along the trigger until it keeps its distance to the window's edges.
- When it is still too high, it takes the room there is and scrolls inside.
- It follows its trigger while the page scrolls or the window changes.
- On a phone, the on-screen keyboard counts as the lower edge of the window.

### Being there and leaving

A panel is added when it opens, plays its entrance, plays its exit when it closes, and is then removed. While it leaves, it takes no input and is hidden from screen readers. When it opens again during its exit, it turns round from where it is.

### Panels in a stack

- Escape closes the topmost panel only. On Android, Back does the same.
- From the bottom to the top: the page, dialogs, other panels, tooltips, toasts. A panel that opens from inside a dialog stands above that dialog.
- A panel that is not modal closes when the user presses outside it. On the web and in egui that press also reaches what was pressed. In Flutter it only closes the panel.
- One press closes one panel, the topmost. When a Select is open inside a Dialog, a press on the scrim closes the Select, and the Dialog stays. For a press outside, a menu and its submenus count as one panel. Escape and Back close the submenu first.
- A press on the trigger of an open panel closes the panel and does not open it again. In a Combobox only the chevron does so; a press on the text moves the caret.

### Modal panels

- The rest of the page takes no input, does not scroll and is hidden from screen readers. Toasts are part of that rest: they stay visible, but cannot be pressed, and F6 does not reach them.
- Tab and Shift+Tab stay inside and go round.
- On closing, the focus returns to where it was before. When that control is gone, the kit leaves the focus alone and the application sets it.

### Cards from the bottom, in Flutter

Dialog, Alert Dialog, Select and Combobox are cards that come from the lower edge of the screen, modal and with a scrim.

- The card keeps 8 from the left, right and lower edge, and stands above the on-screen keyboard. It is at most 416 wide and stands in the middle. Its radius is `container`, its shadow `shadow.dialog`.
- It rises from below the screen on the spring `sheet`, and its scrim fades in with `d200` on `out`. It leaves the same way, its scrim in `d160`.
- The user can drag it down from any place on it. On the part that scrolls, the drag moves the card only while that part is at its top. The card closes when the drag passes 110 or ends faster than 900 per second. Otherwise it returns on `sheet`. An Alert Dialog cannot be dragged.
- It is at most as high as the screen minus the safe areas and 16. What does not fit scrolls, with the title and the actions in place.

## 3. Actions and choices

Button and Switch: see their contracts.

### Toggle

A button that stays on or off. Instead of a Switch when it stands in a toolbar.

| Option | Type | Default | Notes |
|---|---|---|---|
| `label` | text | required | |
| `labelHidden` | yes or no | no | Shows only the icon, 16 in every size; the control is then as wide as it is high. Without an `icon`, development builds report it. |
| `pressed` | yes or no | no | with `onPressedChange` |
| `variant` | `ghost`, `outline` | `ghost` | |
| `size` | `sm`, `md`, `lg` | `md` | |
| `icon` | icon | none | |
| `disabled` | yes or no | no | |

- Off, it has the sizes, texts, fills and lines of the Button variant of the same name.
- On, it is filled with `primary.fill`.
- Press scale 0.97.
- Enter and Space change it.
- Role: button, with the state pressed.

Cases:

- Space on a Toggle that is off gives `pressed` yes and `onPressedChange` yes.
- A second press gives no again.

### Toggle Group

A row of options that share one pill. With one choice it stands for a short Radio Group, with several for a row of Toggles.

| Option | Type | Default | Notes |
|---|---|---|---|
| `label` | text | required outside a Field | The group's name, announced only. |
| `items` | list | required | `value`, `label`, `icon`, `labelHidden`, `disabled` |
| `multiple` | yes or no | no | In Dart and Rust a form of its own: `PmToggleGroup.multiple` and `ToggleGroup::multiple`. |
| `value` | text or null; with `multiple` a list, in the order of `items` | null | with `onValueChange` |
| `stretch` | yes or no | no | Takes the whole width, all items equally wide. |
| `disabled` | yes or no | no | |

| Part | Look |
|---|---|
| list | fill `card`, padding 2, gap 0, radius `full` |
| item | height `control.tab`, padding 14, gap 6, icon 16, text `label` in `mutedForeground`, `foreground` under the pointer, radius `full` |
| pill, behind the chosen item | fill `primary.fill` |
| chosen item | text `primary.on` |

- One choice: the pill glides to the new item on the spring `pill`. The text changes its colour exactly at the pill's edge while the pill passes. A press on the chosen item changes nothing. Keys as in a group in a row, with `loop`; moving also chooses. Role radiogroup with radios.
- Several choices: every chosen item has its own pill, which fades in and out in `d160`. The arrow keys only move, Space and Enter change the item. Role group with buttons that have the state pressed.
- When nothing is chosen yet, the first pill fades in at its place instead of gliding.
- With one choice, Space and Enter choose the item that has the focus. That matters only while nothing is chosen.
- An item that shows only its icon keeps its padding. In Flutter it is at least 48 wide.
- When the items do not fit, the list scrolls sideways, as in Tabs.

Cases:

- ArrowRight on "System" chooses "Light".
- ArrowRight on the last item chooses the first.
- A press on the chosen item fires nothing.
- With `multiple`, ArrowRight moves the focus and fires nothing, and Space adds the item to the list.

### Checkbox

One choice that is on, off or mixed.

| Option | Type | Default | Notes |
|---|---|---|---|
| `label` | text | required | |
| `labelHidden` | yes or no | no | Announced only. |
| `description` | text | none | Under the label. |
| `checked` | yes or no | no | with `onCheckedChange` |
| `mixed` | yes or no | no | with `onMixedChange`. Shows a line instead of the check. A press ends it and sets `checked` to yes: `onMixedChange` fires with no, then `onCheckedChange` with yes, unless `checked` was yes already. |
| `invalid` | yes or no | no | |
| `disabled` | yes or no | no | |
| `name`, `value` | text | none | web only, for forms |

| Part | Look |
|---|---|
| square | 20 by 20, radius `mark`, line 2 wide in `outline`; checked or mixed: fill `primary.fill`, line in `primary.outline`; error: line in `destructive.outline`, also when it is checked or mixed |
| mark | 12 by 12, in `primary.on`, line 1.75 wide, round ends; mixed: a line 8 long |
| label | text `label`, 12 beside the square, its first line centred on the square |
| description | text `caption` in `mutedForeground`, 2 below the label |

- The part is called `square` because `box` is a reserved word in Rust.
- The whole row is the press area, label and description included. In Flutter a row is at least 32 high. With the gap of 16 in a Card, two neighbouring rows then stand 48 apart from top to top.
- Press scale 0.92, on the square only. The focus line stands around the square.
- The mark enters with opacity and scale 0.5 to 1 in `d160` on `out`, and draws itself in `d300` on `out` after 40 ms. It leaves with opacity and scale back to 0.5 in `d160`.
- Space changes it. Enter does nothing.
- Role checkbox, with the states checked or mixed, and invalid. The description is announced with it.

Cases:

- Space on an unchecked box checks it.
- Enter does nothing.
- A press on the label checks it.
- A press on a mixed box gives `mixed` no and `checked` yes, with one event for each.

### Radio Group

One choice of a few, all visible. Instead of a Select for up to about five options.

| Option | Type | Default | Notes |
|---|---|---|---|
| `label` | text | required outside a Field | Drawn by a Field around it, else announced only. |
| `items` | list | required | `value`, `label`, `description`, `disabled` |
| `value` | text or null | null | with `onValueChange` |
| `invalid`, `disabled` | yes or no | no | |
| `name` | text | none | web only |

| Part | Look |
|---|---|
| list | gap 12 |
| ring | 20 by 20, radius `full`, line 2 wide in `outline`; chosen: `primary.outline`; error: `destructive.outline` on every ring, the chosen one too |
| dot | 8 by 8, in `primary.outline` |
| label, description | as in Checkbox |

- The dot glides from the old ring to the new one on `glide`. The first dot appears with scale 0.5 to 1 in `d160`.
- Press scale 0.92, on the ring only. The focus line stands around the ring.
- In Flutter an item is at least 36 high, which makes 48 from top to top with the gap.
- Tab goes to the chosen item, or to the first one when nothing is chosen, without choosing it. The arrow keys move and choose, with `loop`. All four arrow keys work. Space chooses the item that has the focus. Enter does nothing.
- Role radiogroup with radios.

Cases:

- ArrowDown on "Quick" chooses "Balanced".
- ArrowDown on the last item chooses the first.
- ArrowDown skips a disabled item.
- Tab into a group without a choice fires nothing, and Space then chooses the first item.

### Tabs

Switches between parts of one page.

| Option | Type | Default | Notes |
|---|---|---|---|
| `label` | text | required | Name of the list, announced only. |
| `items` | list | required | `value`, `label`, `icon`, `disabled`, and `content`, the inside of its panel |
| `value` | text | first item | with `onValueChange` |
| `variant` | `pill`, `line` | `pill` | |
| `stretch` | yes or no | no | All tabs equally wide. |

| Part | `pill` | `line` |
|---|---|---|
| list | fill `card`, padding 4, gap 4, radius `full` | line in `border` along the lower edge |
| tab | height `control.tab`, padding 14, gap 6, icon 16, text `label` in `mutedForeground`, `foreground` under the pointer | the same, but 44 high (48 in Flutter) and padding 12 |
| mark of the chosen tab | a pill in `primary.fill`, text `primary.on` | a line 1 high in `primary.outline` on the lower edge, text `foreground` |

- The mark glides on the spring `pill`. In `pill`, the text changes its colour exactly at its edge.
- The panel stands 24 below the list, and 16 below the breakpoint `compact` and in Flutter.
- The new panel enters with opacity and 4 to 0 from below, in `d200` on `out`. The old one goes at once.
- When the tabs do not fit, the list scrolls sideways and keeps the chosen tab in view.
- Keys as in a group in a row, with `loop`. Moving also chooses. Tab goes from the list into the panel.
- Roles tablist, tab with the state selected, and tabpanel named by its tab. A panel without anything to focus takes the focus itself.
- A panel that is not shown is not drawn. Its state is the application's to keep.

Cases:

- ArrowRight on "General" chooses "Model" and shows its panel only.
- ArrowLeft on the first tab chooses the last.
- End chooses the last tab.

## 4. Display

### Badge

A short status or a category. It takes no focus and no press.

| Option | Type | Default |
|---|---|---|
| `label` | text | required |
| `variant` | `primary`, `secondary`, `outline`, `success`, `warning`, `destructive` | `secondary` |
| `icon` | icon | none |
| `loading` | yes or no | no |
| `live` | yes or no | no |

It is 24 high, with padding 8, gap 6, icon 12, radius `full` and text `micro`.

| Variant | Fill | Line | Text and icon |
|---|---|---|---|
| `primary` | `primary.fill` | `primary.outline` | `primary.on` |
| `secondary` | `card` | `border` | `mutedForeground` |
| `outline` | none | `borderStrong` | `foreground` |
| `success`, `warning`, `destructive` | `tint` of the family | `tintHover` of the family | `text` of the family |

- `loading` shows a Spinner of 12 in place of the icon, and the badge's opacity goes from 1 to 0.6 and back every 1.6 s on `inOut`. Under reduced motion the opacity stays at 1.
- On a new label, the old text leaves in `d120`, 8 upwards, and the new one enters from 8 below on `swap`. Each fades with its movement: the opacity of the old one goes from 1 to 0, and that of the new one from 0 to 1 and never above. The width follows on `glide`. On the web both texts blur by 3 while they pass. Under reduced motion the old text is gone at once, and only the new one fades in, in its place and without blur.
- On a new variant only the colours move, in `d300`. A label that stays the same stands still. When both change, both happen.
- It is announced as plain text. With `live` it has the role status, so that a new label is announced by itself. A Badge that shows the state of a connection is `live`, one that names a category is not.

Cases:

- With `live`, a new label is announced.
- `loading` is announced as busy.

### Spinner

Shows that something takes time and cannot say how long.

| Option | Type | Default |
|---|---|---|
| `size` | `sm` 14, `md` 16, `lg` 24 | `md` |
| `label` | text | the word `loading` |

- A ring in the text colour at 20% opacity, and a quarter of it at full opacity. The line is 2 wide.
- One turn per second, `linear`. Under reduced motion it stands still, and its opacity goes from 1 to 0.4 and back every 1.4 s on `inOut`.
- Role status. Inside another component it is hidden from screen readers, because that component announces itself as busy.

Case: it is announced as "Loading".

That it stands still under reduced motion is a unit test on each platform.

### Card

Groups what belongs together. It cannot be pressed in wave 1.

| Option | Type | Default | Notes |
|---|---|---|---|
| `title`, `description` | text | none | |
| `level` | 1 to 6 | 2 | The title's level as a heading. |
| `action` | content | none | At the end of the header, for example a Badge or a Button. |
| `content` | content | required | |
| `footer` | content | none | |
| `variant` | `outline`, `muted` | `outline` | |

- `outline`: fill `background`, line `border`. `muted`: fill `card`, no line.
- Radius `panel`. Padding 24; 16 in Flutter and below the breakpoint `compact`. Gap 16 between header, content and footer, and between the entries of the content.
- Title `subheading`, description `caption` in `mutedForeground`, 2 below it. The action is centred beside them, with a gap of 12.
- No role of its own. The title is a heading.

Case: the title is announced as a heading of its level.

### Item

One row: a title with a description, media before it and actions after it. It cannot be pressed in wave 1.

| Option | Type | Default | Notes |
|---|---|---|---|
| `title` | text | required | |
| `description` | text | none | |
| `media` | content | none | Before the text. |
| `actions` | content | none | After the text, or below it. |
| `variant` | `ghost`, `outline`, `muted` | `ghost` | |
| `orientation` | `horizontal`, `vertical`, `responsive` | `horizontal` | `responsive` is vertical in Flutter and below `compact`. |

- `ghost` has no fill, line or padding. `outline` has a line in `border`, `muted` a fill in `card`, both with padding 16 and radius `panel`.
- Horizontal: gap 16, everything centred, the text takes the room that is left. Vertical: the media stay beside the text, and the actions stand below both, with a gap of 8 and over the whole width.
- Title `label`, description `caption` in `mutedForeground`, 2 below it.
- No role of its own.

Case: in `responsive`, the actions stand below the text in a window of 639 and beside it at 640 (web and egui).

### Separator

A line 1 thick in `border`.

| Option | Type | Default | Notes |
|---|---|---|---|
| `orientation` | `horizontal`, `vertical` | `horizontal` | |
| `decorative` | yes or no | yes | |

Hidden from screen readers when it is decorative, else role separator.

Cases:

- A decorative one is not announced.
- One that is not decorative is announced as a separator (web and egui).

### Label

The visible name of a control.

| Option | Type | Default | Notes |
|---|---|---|---|
| `text` | text | required | |
| `control` | target | none | The control it names. A Field sets it by itself. |
| `disabled` | yes or no | no | |

- Text `label` in `foreground`.
- A press on it gives the control the focus. A Checkbox or a Switch also changes, a Radio Group gets the focus on its chosen item.
- It has no role. The control takes its text as its name.

Cases:

- A press on the label of a Checkbox checks it and gives it the focus.
- A press on the label of an Input puts the caret into the Input.

### Typography

Text in one of the kit's styles.

| Option | Type | Default | Notes |
|---|---|---|---|
| `text` | text | required | |
| `variant` | `display`, `title`, `heading`, `subheading`, `body`, `label`, `caption`, `captionStrong`, `micro`, `code` | `body` | the text tokens |
| `tone` | `neutral`, `muted`, `primary`, `success`, `warning`, `destructive` | `neutral` | `foreground`, `mutedForeground`, or `text` of the family |
| `level` | 1 to 6 | none | Makes it a heading for screen readers. |
| `maxLines` | number | none | Then an ellipsis. |

Case: with `level` 1 it is announced as a heading of level 1, without `level` as plain text.

## 5. Text

### Input

One line of text.

| Option | Type | Default | Notes |
|---|---|---|---|
| `label` | text | required outside a Field | A Field around it draws it. |
| `value` | text | empty | with `onValueChange` |
| `placeholder` | text | none | An example, never the only label. |
| `kind` | `text`, `password`, `email`, `url`, `search`, `tel`, `decimal` | `text` | Chooses the on-screen keyboard. `decimal` stays text: the application reads the number. |
| `mono` | yes or no | no | Text style `code`. |
| `readOnly`, `invalid`, `disabled` | yes or no | no | |
| `name` | text | none | web only |

Event: `onSubmit`, on Enter. It carries no value, and it does not fire while the Input is `readOnly`.

| Part | Look |
|---|---|
| control | height `control.md`, padding 16, radius `full`, no fill |
| line | `border`; `borderStrong` under the pointer; focus: 2 wide in `ring`; error: 1 wide in `destructive.outline`, plus a ring of 2 outside it in `destructive.tintHover`; focus and error: 2 wide in `destructive.outline`, plus that ring |
| text | `body` in `foreground`, placeholder in `mutedForeground`, caret 1 wide in `foreground`, selected text on `selection` |

- When the error appears, the control moves sideways through 0, −6, 6, −4, 4, −2, 0 in 450 ms, evenly. A change of the error text does not repeat it. Every control with the frame of an Input does the same: Textarea, Input Group, Select and Combobox.
- On the web, on devices whose main pointer is a finger, the text is 16 on a line of 24, also with `mono`, because Safari on iOS zooms the page for smaller text.
- Role textbox, with the states invalid and required. A password is announced as one, without its letters.
- **Flutter** has no text field outside Material and Cupertino. The kit builds it on `EditableText`: tap, double tap and long press, two handles, and a toolbar with "Cut", "Copy", "Paste" and "Select all". The toolbar shows only what can act: "Copy" and "Select all" while `readOnly`, neither "Cut" nor "Copy" for a password, and no "Paste" with an empty clipboard. On iOS the kit uses the system's own menu through `SystemContextMenu`. A read-only field gets the kit's toolbar there too, because the system has no menu for it. A magnifier is left out.
- The handles are drops of 20 in `primary.outline`. The toolbar is a panel like a Dropdown Menu, in one row, with text `label`.

Cases:

- Typing gives the value and the events.
- Enter fires `onSubmit` once.
- `readOnly` takes the focus, lets the text be selected and changes nothing.
- `invalid` is announced.

### Textarea

Several lines of text.

The options of Input without `kind` and `onSubmit`, and `minRows` (2) and `maxRows` (8). The look of Input, with these differences: radius `container`, padding 16 at the sides and 12 above and below.

- It grows with its text from `minRows` to `maxRows` rows, without motion, then it scrolls inside.
- Enter adds a line. Tab goes to the next control.
- Role textbox with several lines.

Cases:

- Enter adds a line.
- A third line makes it 20 higher.
- The ninth line does not.

### Input Group

An Input with something in front of or behind the text, in one frame.

| Option | Type | Default | Notes |
|---|---|---|---|
| `input` | content | required | An Input. It is drawn without its own frame. |
| `start`, `end` | text | none | A text before or behind the text of the Input. |
| `startIcon`, `endIcon` | icon | none | |
| `startButtons`, `endButtons` | content | none | Buttons of the size `sm` or `iconSm`, also inside a Tooltip. |

- The frame has the look and the states of an Input. The focus line shows when the Input inside has the focus, not when a button does.
- Text and icons: `mutedForeground`, gap 8. Text in `body`, icons 16.
- An end that holds Buttons has padding 4 instead of 16, and a gap of 4 between its entries. The Buttons stand outermost, then the icon, then the text.
- A press on a text or an icon puts the caret into the Input.
- The text in `start` and `end` is announced with the Input.
- When the Input is disabled, the Buttons are disabled too.

Cases:

- A press on "per day" focuses the Input.
- Tab goes from the Input to the button behind it.

### Field

Ties a label, a control, a help text and an error together.

| Option | Type | Default | Notes |
|---|---|---|---|
| `label` | text | required | Becomes the name of the control. Checkbox, Switch and Toggle keep their own label as their name. |
| `control` | content | required | Any control of the kit but Tabs, which switch between parts of a page and have no `disabled` of their own. |
| `description` | text | none | |
| `error` | text | none | Takes the place of the description and makes the control invalid. |
| `required` | yes or no | no | Announced only. |
| `disabled` | yes or no | no | Also for the control. The whole Field is dimmed once. |

- The parts stand below each other with a gap of 6; around a Radio Group it is 12.
- Several fields stand 20 apart. The application stacks them, in a Card or a Dialog too: a column with a gap of 20 is then one entry of its content.
- Label `label`, description `caption` in `mutedForeground`, error `caption` in `destructive.text`.
- The error enters with opacity and −4 to 0 from above, in `d200` on `out`. It leaves at once, and the description is back in the same moment.
- The error has the role status and is announced when it appears. When the focus goes to the control in the same moment, it is announced with the control only.
- Description and error are announced with the control.
- A Switch, a Toggle and a Toggle Group have no look for an error. A Field around them shows its text and announces them as invalid.
- The kit does not check values; the application sets `error`. The examples and the sample show an error when the field loses the focus, and take it away as soon as the value is right. The state Too long in S1 is the exception.
- Wording: mark the few optional fields with "(optional)" in their label, not the required ones with a star. An error says what to do: "Enter an amount of 0 or more."

Cases:

- The control is announced with the field's label and description.
- An error is announced, takes the description's place and makes the control invalid.
- Without the error the description returns.

## 6. Panels

`open` with `onOpenChange` belongs to Dialog, Alert Dialog, Popover and Dropdown Menu, and in the next section to Select and Combobox. When the application does not give `open`, the panel keeps it itself. A Tooltip and a Toast have no `open`.

### Dialog

A task that has to be finished or cancelled before the user goes on.

| Option | Type | Default | Notes |
|---|---|---|---|
| `open` | yes or no | no | with `onOpenChange` |
| `title` | text | required | |
| `description` | text | none | |
| `content` | content | none | |
| `actions` | content | none | Buttons, the main one last. |
| `trigger` | content | none | Opens it. An application can also open it by `open`. |
| `maxWidth` | number | 416 | web and egui |

| Part | Look |
|---|---|
| scrim | `scrim` over the whole window |
| card | centred, as wide as `maxWidth` and at least 16 from every edge; fill `background`, line `border`, radius `panel`, shadow `shadow.dialog`; padding 24, gap 20 |
| title | `heading`, a heading of level 2 |
| description | `body` in `mutedForeground`, 4 below the title |
| actions | in a row at the end, gap 8. When they do not fit, the row wraps and its lines stay at the end |
| close | a ghost Button in `iconSm` with the icon `close` and the word "Close", 16 from the top and from the end. The title ends 8 before it |

- It enters 20 from below and with scale 0.97, on `panel`; its opacity takes `d160` on `out`. The scrim takes `d200`.
- It leaves with opacity, scale 0.98 and 20 downwards, in `d160` on `out`, together with the scrim.
- When it is higher than the window, the content scrolls. Title and actions stay.
- The focus goes to the first control of the content. When there is none, to the first action; without actions, to the close button. Tab goes through the content, the actions and the close button, in this order.
- Escape, the close button and a press on the scrim close it. Each fires `onOpenChange` with no.
- Role dialog, modal, named by its title.
- **Flutter**: a card from the bottom with padding 24. The focus goes to the card itself, so that the on-screen keyboard does not cover it at once.

Cases:

- It opens with the focus on its first field (web and egui).
- It opens with the focus on the card (Flutter).
- Tab goes round inside.
- Escape closes it and returns the focus to the trigger.
- A press on the scrim closes it.
- A Select inside it closes on Escape without closing the dialog.
- With that Select open, a press on the scrim closes the Select only.

### Alert Dialog

A question that needs an answer, before something that cannot be undone.

| Option | Type | Default | Notes |
|---|---|---|---|
| `open` | yes or no | no | with `onOpenChange` |
| `title`, `description` | text | required | |
| `action`, `cancel` | text | required | Labels of the two buttons. |
| `destructive` | yes or no | no | The action is a destructive Button instead of a primary one. |
| `trigger` | content | none | |

Events: `onAction`. It fires before the dialog closes.

- Look and motion of a Dialog, without a close button. Cancel is a ghost Button and stands first.
- Escape cancels. A press on the scrim does nothing.
- The focus starts on cancel.
- Role alertdialog, modal, named by its title, described by its description.
- Wording: the title is the question and says how much is lost: "Delete 1,284 sessions?" The action repeats the verb: "Delete sessions". Cancel says what is kept: "Keep them".

Cases:

- The focus starts on cancel.
- Enter there closes it and fires no `onAction`.
- Escape does the same.
- A press on the scrim changes nothing.
- The action fires `onAction` once and closes it.

### Popover

A small panel with controls that belong to its trigger.

| Option | Type | Default | Notes |
|---|---|---|---|
| `open` | yes or no | no | with `onOpenChange` |
| `trigger` | content | required | A Button. |
| `label` | text | required | Announced only. |
| `content` | content | required | |
| `side`, `align` | see section 2 | `bottom`, `start` | |

- Fill `background`, line `border`, radius `panel`, shadow `shadow.panel`, padding 16, at most 320 wide.
- It enters with opacity in `d120`, and with scale 0.94 to 1 and 6 of travel away from the trigger in `d200`, both on `out`. It grows from the corner nearest to the trigger. It leaves with opacity, scale 0.97 and 3 of travel in `d120`.
- The focus goes to the first control inside, or to the panel itself when there is none. Tab past the last control closes it and goes on after the trigger. Shift+Tab before the first control closes it and goes to the trigger.
- Role dialog, not modal. The trigger has the state expanded.

Cases:

- Enter on the trigger opens it and focuses its first control.
- Escape closes it and returns the focus.
- A press outside closes it.

### Dropdown Menu

A list of actions behind a button.

| Option | Type | Default | Notes |
|---|---|---|---|
| `open` | yes or no | no | with `onOpenChange` |
| `trigger` | content | required | A Button. |
| `label` | text | required | Announced only. |
| `items` | list | required | see below |
| `side`, `align` | see section 2 | `bottom`, `start` | |

Entries of `items`:

| Kind | Fields |
|---|---|
| `action` | `label`, `icon`, `shortcut` (text, only shown), `destructive`, `disabled`, `onPress` |
| `check` | `label`, `checked` with `onCheckedChange`, `disabled` |
| `radio`, a group of rows | `value` with `onValueChange`, and `options`, each with `value`, `label`, `disabled` |
| `submenu` | `label`, `icon`, `disabled`, and its own `items` |
| `groupLabel` | `label` |
| `separator` | none |

| Part | Look |
|---|---|
| panel | as Popover, but padding 8 and at least 192 wide |
| row | height `control.row`, padding 12, gap 8, radius `row`, text `body`, icon 16 in `mutedForeground` |
| active row | a highlight in `hover` behind it |
| destructive row | text and icon in `destructive.text`; active: highlight in `destructive.tint` |
| shortcut | `caption` in `mutedForeground`, at the end |
| check | the icon `check`, 14, at the end; radio rows use it too |
| group label | `captionStrong` in `mutedForeground`, height and padding of a row |
| separator | a Separator with 4 above and below |

- It moves as a Popover does. Opened from the keyboard, it is there at once.
- The highlight glides on `glide` after the pointer and jumps after a key. Opened with the pointer, the menu has no active row until the pointer or a key reaches one. When the pointer leaves the rows, the last one stays active.
- Enter, Space and ArrowDown on the trigger open it with the first row active, ArrowUp with the last. The arrow keys move with `loop`. Enter and Space press the active row. Type-ahead works. Tab closes the menu and moves on.
- An action closes the menu. Check rows and radio rows leave it open.
- The row of a submenu carries the icon `chevron`, 16, turned to the end. The submenu opens 100 ms after the pointer rests on that row, or with ArrowRight, Enter or Space. It stands beside the row, 8 from the panel it came from. ArrowLeft or Escape closes it. It stays open for 300 ms while the pointer moves towards it over other rows.
- **Flutter**: the menu stays at its trigger. A submenu takes the place of the list, with a row to go back that carries the submenu's name and the icon `chevron`, turned to the start. That row is announced with the word `back` and the name: "Back, Share". After ArrowRight, Enter or Space, the first row of the submenu itself is active, and not the row to go back.
- Roles menu, menuitem, menuitemcheckbox, menuitemradio. The trigger has the state expanded.

Cases:

- ArrowDown on the trigger opens it on the first row.
- "r" moves to "Remove".
- Enter fires that row's `onPress` once, closes the menu and returns the focus.
- Space on a check row changes it and leaves the menu open.
- ArrowRight opens a submenu and ArrowLeft closes only that.
- A disabled row is skipped.

### Tooltip

Names a control that shows only an icon, or shows a text that was cut. It never holds the only copy of something the user needs.

| Option | Type | Default |
|---|---|---|
| `text` | text | required |
| `trigger` | content | required |
| `side`, `align` | see section 2 | `top`, `center` |

- Fill `background`, line `borderStrong`, radius 13, shadow `shadow.panel`, padding 12 at the sides and 4 above and below, at most 320 wide, text `captionStrong`. It has no arrow.
- It shows 120 ms after the pointer came to rest on the trigger. It shows at once when the keyboard gives the trigger the focus, or when another tooltip was there less than 300 ms ago.
- It enters with opacity and scale 0.97 to 1 in `d160` on `out`, and leaves with opacity in `d120`.
- It hides 120 ms after the pointer has left both the trigger and the tooltip, when the trigger loses the focus or is pressed, and on Escape.
- **Flutter**: only a long press of 500 ms shows it. It hides 1.5 s after the finger is lifted. The long press does not press the trigger.
- Role tooltip. It describes its trigger. When its text equals the trigger's label, it is not announced twice.

Cases:

- Focus by Tab shows it (web and egui).
- Escape hides it and leaves the focus (web and egui).
- Hover shows it after 120 ms and not before (web and egui).
- A long press shows it, and 1500 ms later it is gone (Flutter).

### Toast

Says that something happened, without a question. The kit has one place for toasts, `Toaster`, once at the root of the application.

`toast(…)` takes these values and returns a handle. The handle has `update` with the same values, and `dismiss`. An application calls `toast({ … })` in Svelte, `PmToaster.of(context).toast(…)` in Dart and `Toaster::toast(ctx, …)` in Rust.

| Value | Type | Default | Notes |
|---|---|---|---|
| `title` | text | required | |
| `description` | text | none | |
| `variant` | `neutral`, `success`, `info`, `warning`, `error`, `loading` | `neutral` | |
| `action` | `label` and `onPress` | none | At most one. A press also closes the toast. |
| `duration` | ms | 4000 | `loading` has none and stays until an update or `dismiss`. |

| Part | Look |
|---|---|
| toast | height `control.md`, radius `full` (`panel` with a description), fill `background`, line `borderStrong`, shadow `shadow.panel`; padding 12 at the start, 14 at the end, 8 at the end with an action; gap 8; at most 360 wide |
| icon | 16, `check`, `info`, `warning` or `error` in the family's `text`; `info` in `primary.text`; `loading` a Spinner; `neutral` none |
| title | `label`; a long one wraps |
| description | `caption` in `mutedForeground`, below the title |
| several lines | radius `panel`, padding 12 above and below |
| action | height 24, padding 8, radius `full`, fill `hover`, `pressed` under the pointer, text `captionStrong`; its press area follows section 1 |

- Place: at the end of the window, 24 from that side and from the lower edge. In Flutter and below `compact`: centred, 16 above the lower edge or the safe area.
- At most three are drawn. The newest stands in front. Each one behind it has the size of the front one and shows no content. It sits 6 higher and is 5% smaller, measured from its upper edge, so that 6 of it can be seen. The stack does not fan out.
- When a Toast comes forward, it takes its own size on `glide`.
- Only the front one can be read, pressed and swiped, and only its time runs. When it leaves, the next one comes forward on `glide`. The time of a Toast starts in the moment in which it becomes the front one. When it comes forward again, it has its whole time again.
- The time stops while the pointer is over the toast, while it has the focus, and while a modal panel is open. Under a modal panel, no toast can be pressed.
- It enters with opacity and 8 from below in `d200` on `out`. It leaves the same way in `d160`.
- A swipe sideways or down closes it past 48, or when it ends faster than 500 per second. It leaves in the direction of the swipe. Neither a swipe nor Escape closes a `loading` Toast.
- An update changes the content like a Badge does, with the same opacity and also under reduced motion, and starts the time again.
- F6 moves the focus to the action of the front toast, or to the toast itself when it has none. A second F6 returns it. Escape closes the toast that has the focus, and the focus returns.
- Role status, and alert for `error`. It announces its title and its description, not its action. The place is announced as "Notifications".

Cases:

- It is announced and gone after 4000 ms.
- With the pointer over it, it is still there after 10,000 ms.
- The action fires `onPress` once and closes it.
- A `loading` toast stays until it is updated.
- F6 focuses the action.

## 7. Lists

### Select

Chooses one of a list. For long lists take a Combobox.

| Option | Type | Default | Notes |
|---|---|---|---|
| `label` | text | required outside a Field | A Field around it draws it. |
| `options` | list | required | the kind `option`: `value`, `label`, `icon`, `disabled`; the kind `group`: `label` and its own `options` |
| `value` | text or null | null | with `onValueChange` |
| `placeholder` | text | none | Shown while `value` is null or `loading` holds. |
| `loading` | yes or no | no | |
| `invalid`, `disabled` | yes or no | no | |
| `open` | yes or no | no | with `onOpenChange` |
| `name` | text | none | web only |

| Part | Look |
|---|---|
| trigger | as Input, gap 8, the icon `chevron` 16 in `mutedForeground` at the end; the line stays `border` while the list is open |
| list | as wide as the trigger, 8 from it; fill `background`, line `border`, radius `panel`, shadow `shadow.panel`, padding 8 |
| row, active row, group label | as in a Dropdown Menu. A row that wraps keeps the space above and below its text: 6, in Flutter 14 |
| check | the icon `check`, 14, at the end of the chosen row |

The trigger's focus line shows only for the keyboard, unlike a text field's.

**How the list opens** (p is the spring `unroll` from 0 to 1):

- Its height goes from 8 to its full height with p, its content does not move with it.
- Its opacity goes from 0 to 1 while p goes from 0 to 0.12.
- It starts at the trigger's edge. While p goes from 0.4 to 1, it moves to its 8 of distance, and its two corners at the trigger go from 0 to 16.
- The trigger's two corners at the list go from 20 to 0 while p goes from 0 to 0.2, stay 0 until 0.4, and return to 20 at 1. In a trigger of another height, 20 is half of that height.
- The rows enter with opacity and −4 to 0 in `d120` on `out`.
- The chevron turns by 180 degrees with p.

It closes the same way back, in `d160` on `out` instead of the spring. Opened from the keyboard, the list is there at once. A new value enters from 8 below with opacity in `d200`, the old one leaves in `d120`.

- `loading` shows a Spinner of 16 instead of the chevron. The trigger keeps the focus and does not open.
- Closed: Enter, Space, ArrowDown and ArrowUp open it. The active row is the chosen one, else the first, and with ArrowUp the last. A letter opens it and moves by type-ahead.
- Open: the arrow keys move without `loop`, Home and End go to the ends, PageUp and PageDown move by ten rows. Enter and Space choose and close. Escape closes without a change. Tab closes without a change and moves on.
- The focus moves to the active row and returns to the trigger on closing. It is the real focus and not an active descendant, because VoiceOver on iOS does not read that one. On opening, the chosen row is in view. Without an option, the open list itself has the focus, and shows no focus line.
- Roles combobox with the state expanded for the trigger, listbox, and option with the state selected.
- **Flutter**: a card from the bottom with padding 8. Its first row is `label` in `subheading`, with the height and padding of a row. The rows follow.
- **egui**: the list's height is calculated from its rows and passed in. It is never read back from the popup, because egui remembers the size of the first opening (egui issue 5225).

Cases:

- Enter opens it on the chosen row.
- ArrowDown and Enter choose the next option, fire `onValueChange` once and close it.
- Escape closes it without an event.
- "l" on a closed Select with "Small", "Default" and "Large" opens it on "Large".
- While `loading` it does not open.

### Combobox

Chooses one of a long list, by typing a part of it.

The options of Select, and:

| Option | Type | Default | Notes |
|---|---|---|---|
| `query` | text | empty | with `onQueryChange`: what the user has typed |
| `filter` | yes or no | yes | No: the application sets `options` itself, for example from a server. `loading` then only shows the Spinner: the list stays open and the typed text stays. |

- The trigger is an Input with the chevron of Select. It shows the label of the chosen option. It has the focus while the list is open, so its focus line stays.
- The list looks and moves as in Select.
- A press, ArrowDown or typing opens it. When the field gets the focus, its text is selected, so typing replaces it.
- The list shows the options whose label contains what was typed, compared as in section 2, in their given order. Before the user types, it shows all of them.
- Before anything is typed, the chosen row is active, and without a choice none is. The first match becomes active as soon as something is typed. Without a match the list shows "No results" in `mutedForeground`.
- The arrow keys move the active row, without `loop`. Enter chooses it. Home and End stay with the text. Escape closes the list and brings back the label of the chosen option. Leaving the field does the same.
- Only an option can be chosen, never free text. A chosen value can be replaced, not removed.
- The focus stays in the field. The active row is announced as the active descendant only after an arrow key, so that typing is not interrupted. The number of matches is announced 500 ms after the last letter.
- Roles as in Select, on a textbox.
- **Flutter**: the closed control looks like a Select. The card has the title, then an Input, then the list. The Input has the focus and holds the label of the chosen option, all of it selected. The card keeps the height it opened with while the list gets shorter. Flutter has no active descendant, so after an arrow key the label of the active row is announced by itself.

Cases:

- Typing "kes" leaves "kestrel-3-large-2026-11-preview" and drops the others.
- "É" finds "e".
- Enter chooses the active row and fires `onValueChange` once.
- Escape brings back the old label.
- Nothing found shows "No results", and Enter then does nothing.

Every case presses the closed control first and then types, because the closed control in Flutter takes no text. The field that takes the text is the part `input`.

## 8. Roles on each platform

The left column is the name in the contracts. The runner of each platform translates it.

| Role | Web | Flutter `Semantics` | AccessKit, for egui |
|---|---|---|---|
| button | `button` | flag `button` | `Button` |
| link | `link` | flag `link` | `Link` |
| switch | `switch` | flag `toggled` | `Switch` |
| checkbox | `checkbox` | flag `checked`, `mixed` | `CheckBox` |
| radio, radiogroup | `radio`, `radiogroup` | flags `checked` and `inMutuallyExclusiveGroup`; `SemanticsRole.radioGroup` | `RadioButton`, `RadioGroup` |
| group | `group` | a container with a label | `Group` |
| tablist, tab, tabpanel | the same names | `SemanticsRole.tabBar`, `tab`, `tabPanel` | `TabList`, `Tab`, `TabPanel` |
| textbox | `textbox` | flag `textField`, with `multiline`, `obscured` | `TextInput`, `MultilineTextInput`, `PasswordInput` |
| combobox | `combobox` | flag `button` for Select and Combobox, with `expanded` and the value | `ComboBox`, `EditableComboBox` |
| listbox, option | `listbox`, `option` | `SemanticsRole.list`, `listItem`, with the flag `selected` | `ListBox`, `ListBoxOption` |
| dialog, alertdialog | the same names | `SemanticsRole.dialog`, `alertDialog` | `Dialog`, `AlertDialog` |
| menu, menuitem, menuitemcheckbox, menuitemradio | the same names | `SemanticsRole.menu`, `menuItem`, `menuItemCheckbox`, `menuItemRadio` | `Menu`, `MenuItem`, `MenuItemCheckBox`, `MenuItemRadio` |
| tooltip | `tooltip` | the property `tooltip` of the trigger | `Tooltip` |
| status, alert | `status`, `alert` | `SemanticsRole.status`, `alert` | `Status`, `Alert` |
| separator | `separator` | not announced | `Splitter` |
| heading | `heading` with `aria-level` | the flag `header` and `headingLevel` | `Heading` with its level |

`SemanticsRole.comboBox` and `SemanticsRole.tooltip` exist in Flutter 3.50 but throw in debug builds. Do not use them.

The states and texts, where the platforms differ from the name in the contracts:

| In the contracts | Web | Flutter `Semantics` | AccessKit, for egui |
|---|---|---|---|
| name | the accessible name | `label` | label |
| description | `aria-describedby` | `hint` | description |
| pressed | `aria-pressed` | the flag `selected` on a button | toggled, on a button |
| busy | `aria-busy` | the word `loading` as the value | busy |
| invalid | `aria-invalid` | `validationResult` | invalid |
| required | `aria-required` | `isRequired` | required |
| announced by itself | a live region | `liveRegion` | live |

- Flutter has no busy state. The rule for its value holds for every component with `loading`.
- A description can have several parts. They are joined by one space, in this order: `start` and `end` of an Input Group, the description or the error of a Field, the text of a Tooltip. In Flutter the last one stands in the property `tooltip`, and the runner adds it.

## 9. One interface in three languages

| | Svelte | Dart | Rust |
|---|---|---|---|
| Name | `Dialog` from `@pickman/svelte/dialog` | `PmDialog` from `package:pickman/pickman.dart` | `Dialog` from `pickman_egui` |
| Name of an option | as in the contract | as in the contract | in snake case |
| Value that changes | `bind:checked`, and `onCheckedChange` | `checked` with `onCheckedChange` | `&mut checked` |
| Event | a property, `onPress` | a parameter, `onPress` | a method of the answer, `.pressed()`, `.changed()` |
| Part with content | a component of its own, `<DialogTitle>` | a parameter, `title:` | a method, `.title(…)`, or a closure |
| Main content: `content`, `control` of a Field, `input` of an Input Group | the component's children | a parameter, `content:`, `control:`, `input:` | the closure given to `show` |
| Enum option | a string, `"outline"` | an enum, `PmButtonVariant.outline` | an enum, `ButtonVariant::Outline` |
| An icon of the kit | its name, `icon="eye"`; alone `<Icon name="eye" />` | `PmIcon(PmIcons.eye)` | `Icon::Eye` |
| Entry of a list with one kind | an object | a class, `PmTabsItem` | a struct, `TabsItem` |
| Entry of a list with several kinds | an object with `kind: "action"` | a class for each kind, `PmDropdownMenuAction` | an enum, `DropdownMenuEntry::Action` |
| Theme | `<Theme>` once at the root | `PmTheme` around the application | a `Theme` value, given to egui's context |

The same dialog three times. The names inside `…` are the application's.

```svelte
<Dialog bind:open>
  <DialogTrigger><Button variant="outline" size="sm" label="Add command" /></DialogTrigger>
  <DialogContent>
    <DialogTitle>Add a command</DialogTitle>
    <DialogDescription>The agent runs it without asking.</DialogDescription>
    <Field label="Command" description="Exactly as you would type it.">
      <Input bind:value={command} />
    </Field>
    <DialogActions>
      <Button variant="ghost" label="Cancel" onPress={() => (open = false)} />
      <Button label="Add command" onPress={add} />
    </DialogActions>
  </DialogContent>
</Dialog>
```

```dart
PmDialog(
  open: open,
  onOpenChange: (value) => setState(() => open = value),
  trigger: PmButton(label: 'Add command', variant: PmButtonVariant.outline, size: PmButtonSize.sm),
  title: 'Add a command',
  description: 'The agent runs it without asking.',
  content: PmField(
    label: 'Command',
    description: 'Exactly as you would type it.',
    control: PmInput(value: command, onValueChange: setCommand),
  ),
  actions: [
    PmButton(label: 'Cancel', variant: PmButtonVariant.ghost, onPress: close),
    PmButton(label: 'Add command', onPress: add),
  ],
)
```

```rust
if Button::new("Add command").variant(ButtonVariant::Outline).size(ButtonSize::Sm).show(ui).pressed() {
    *open = true;
}
Dialog::new("Add a command")
    .description("The agent runs it without asking.")
    .open(open)
    .actions(|ui| { /* two buttons */ })
    .show(ui.ctx(), |ui| {
        Field::new("Command")
            .description("Exactly as you would type it.")
            .show(ui, |ui| Input::new(command).show(ui));
    });
```

The shapes above bind the names of components, options, parts and events. Everything else in the examples is the builder's: closures or slices, `show` or `ui.add`, how the trigger is passed.
