# The Rust and egui platform

The root `AGENTS.md` holds the rules that all three platforms share. Read it first.

## egui components and their contracts

`tools/generate/writers/look-egui.ts` writes these files from the contracts that have `"egui": true`.
Its helpers, and what its tests share, stand in `tools/generate/look/egui/`.

- `rust/crates/egui/src/components/<component>/look.rs` holds the enums, the entries such as
  `TabsItem`, the events and the answer such as `ButtonEvent` and `ButtonAnswer`, the numbers, the
  movements such as `CONTROL_SCALE_MOTION`, and one function for each property of a part, such as
  `control_fill(colors, variant, state)`. A function asks only for what its value depends on and gives
  `Option` where a value can be `none`. A text is a `TextStyle`, which the theme lays out. The component
  names the file with `#[rustfmt::skip] pub(crate) mod look;`.
- `States`, `Choices`, `Movement`, `Content` and `IconOption` stand in `shared/look.rs`. An application
  finds the last two at the root of `pickman_egui`.
  Hand a function every state that holds: it takes the last one that the value names.
- `rust/crates/egui/src/components.rs` is the list that `pickman_egui` exports.
- A component has `new(…)` with the required options in the order of the contract and then the value
  that changes as `&mut`, a method for every other option, and `show(ui)`. The main content is the
  closure of `show(ui, |ui| …)`; `open` and other contents are methods. A component whose value is a list
  while `multiple` is on also has `multiple(…)` beside `new(…)`. `show` pushes each event into the
  answer in the order in which the contract expects it; an event of an entry carries its part, such as
  `row/copy-path`.
- `rust/gallery/src/mounts.rs` calls each component with every option of its contract, so one that
  forgets an option does not compile. `47-rust-options.ts` names an option that `new` does not take,
  and a main content that `show` does not take.
  `COMPONENTS` lists the mount, the first example and the fixtures of each. Its `mount` is None when
  only a fixture can show the component. A value that changes is written back into the options; `open`
  and any further one is given to the component only when the options hold it.
- A person writes, for each built component, `rust/crates/egui/tests/it/<component>.rs`, and in
  `rust/gallery/src/components/<component>/` the file `example.rs` with `pub fn example(ui)` and one
  file for each fixture with `pub fn <fixture>(ui, options, emit)`.
- For Toast the mount gives the `ToastHandle` of `Toaster::toast(ctx, …)`. It is called once, not in
  every frame, and `emit_toast` tells its events.
- The tests of the writer build what it writes in small workspaces below `rust/target/look-egui/`.

## The theme and the gallery of egui

- A component of `pickman-egui` reads everything from `Theme::of(ctx)`: `colors`, `space`, `radius`,
  `text`, `shadow`, `motion`, `mode`, `reduced` and `words`. `format(style, color)` gives a text its
  font, its weight, its line and its tracking. It never writes to the style or the fonts of egui,
  because these belong to the application.
- What moves goes through `moving` or `looping` of the module `theme`, never through an animation of
  egui, and gives them an `Id` that stays the same from frame to frame. `Kind::Place` jumps under
  reduced motion, and `Kind::Look` does not.
- `rust/gallery` is a library with a small program. A page is one file in `rust/gallery/src/pages/`
  and one entry of `PAGES`; an example that never rests has `moves: true`.
- A page is one column of 720, as in the other two galleries. An example that is written by hand and is higher
  than 800 in it gets a window in `window_of` of `pages.rs`, so that its picture shows all of it.
- The tests of a page stand in `rust/gallery/tests/it/`. `open("tokens --mode dark")` in `window.rs`
  opens the gallery as the command line does, without a screen.

## The cases in egui

`rust/gallery/tests/it/runner/` runs every case of every contract with `"egui": true`, straight from
`design/components/`. In `rust/`, `cargo test --package pickman-gallery --test it cases::button` runs
one component. `bun run check rust` names each case, and `build/cases/egui/<component>.json` holds what
became of it. The runner's own tests stand in `rust/gallery/tests/it/trials/`.

- `part(ui, "control", &response)` from `pickman_egui::shared` marks a part, in the `ui` it is drawn in.
  Its `response` is the one that takes the press and the focus and that a screen reader gets, because
  the runner finds all three by its id. What is not drawn is not marked. An application keeps no marks. A part of
  an entry carries its value, such as `icon/general` and `chosenText/general`.
- `use_as(ui, "field", |ui| …)` from the same module stands around another component of the kit, in a
  fixture and in a component that brings one along. Its `control` is then `field.control`, and it does
  not count when a case asks for the component itself.
- Time stands still between the steps. It goes on in `wait` and `hold`, before a step whose part cannot
  be seen yet, and after the last step, there only while something moves. A request for a frame after up
  to 100 ms counts as moving. A longer one is a timer, which stands still, also in its last 100 ms. A
  movement without an end has to go through `looping`.
- The step `focus` goes there with Tab, so `focused_via` tells it from a click. What Tab leaves out, such
  as a radio that is not chosen, is given the focus behind a key and without a pointer.
- AccessKit announces nothing because of its role: a `Status` or an `Alert` needs `set_live` as well.
- `spinner_ring(ui, rect, color)` from `shared` draws the ring of Spinner, which is not announced, for a
  component that is busy.
- `tools/generate/writers/cases-egui.ts` writes the pages of the components into
  `rust/gallery/src/pages/components.rs`, from `design/gallery/`. The first example comes from
  `example.rs`, where the documentation takes what stands between `// example` and
  `// end of example`. An example with steps shows its start there, in the window and the text size of
  the gallery; its picture shows the steps.

## The pictures and the sweeps of egui

`rust/gallery/tests/it/shown.rs` opens each example of a page alone: in its own window or one of 1200 by
800, with the gaps of its page, and after its steps, which the runner of the cases takes. The pictures and
two sweeps go over every page with it, so a new page needs no line there.

- `tools/pictures/egui.ts` starts the ignored test `pictures::make`. It draws with the software renderer of
  Windows, never with a graphics card. All motion has ended, and a loop of `looping` stands at its start.
- `sweeps::every_page_comes_to_rest` leaves out what has `moves`. It lets each later frame come that was
  asked for, such as the end of a toast, and then watches for more than a second that nobody asks.
- `sweeps::every_page_holds_at_twice_the_size` opens an example at a zoom factor of 2, 16,000 pixels high,
  because a page scrolls. What stands over the page does not scroll with it, so it opens the example in its
  own height too: every panel has to stand in the window there and to scroll to what it does not show.
- A text may end with an ellipsis in Button, Toggle, Toggle Group, Badge, Input Group, a tab, a menu row and the closed
  Select, and in a Typography whose example sets `maxLines`. The sweep tells them by the name of the page, by
  `uses` of the fixture and by the role, so `part` and `use_as` have to stand where the contract says. A
  Typography in a fixture counts only when `about` of the fixture names the option behind it, before the next
  comma or full stop: "`hint` with `maxLines` 1".
- What the wheel brings into view is not cut. A text may be longer than its text field, but not higher. A
  second copy of a text in the same place, as in the pill of Tabs, counts only when screen readers get it too
  or when it ends elsewhere. egui paints no Label that is out of sight: the sweep then finds its node in the
  tree for screen readers, so a component that skips such a text itself still has to announce it.
- A text belongs to what stands around it in the same layer. A component that draws a part in a layer of its
  own, to scale it, ties the two with `ctx.set_sublayer`.
- `sweeps::every_page_that_opens_leaves_nothing_behind` takes one example of each page whose contract has the option
  `open`, opens and closes it 200 times, and counts the values of egui, those of the kit and the layers. It sets
  `open` in the options, so the example has to be one that the gallery mounts. Before the first opening and behind each
  closing nothing may stand over the page, and in between a panel has to stand in `panel_stack` and be seen as a part.
  The base of the panels sees to both. The areas that egui knows are counted for themselves, because it never forgets one.
- `49-rust-sweeps.ts` names the page and the example. In `rust/`, `cargo test --package pickman-gallery
  --test it sweeps::every` runs all of them.
- The first example of a page is written by hand, so no step of it can be `set`.

## The shared parts of a control in egui

They stand in `rust/crates/egui/src/shared/`. Button and Switch show how they go together.

- `take_room(ui, size)` first, then `pressable(ui, id, rect, options)`, and only then the drawing: its
  answer holds the states hover, pressed and focus of this very frame, `fires` when it was pressed, and
  the `scale` of the press. `options.disabled` turns it off for everything; `busy` keeps the focus and takes
  no press. A component never asks `clicked()` or `hovered()` of egui.
- `options.least` is the press area of the contract. It reaches out of a smaller control and ends where
  another widget begins that is pressed or dragged. Two small controls meet half-way. So nobody who holds
  controls has to do anything for it, but only what is drawn in the same layer is seen.
- A press gives the control the focus, without the focus line. The line shows unless the pointer brought the
  focus, so a Label or a panel that moves it with `request_focus` does nothing for the line. A control that
  is not pressed, such as the panel of Tabs, asks `focused_by_key(ctx, id)`.
- `hand_on(ctx, &press, of, takes, …)` gives a press on a Label to the control that it names. That has the focus in the
  next frame, and changes only when it sets `by_label` in its `PressOptions`, as Checkbox and Switch do. A Button never
  does. What holds the control itself, as a Field or a group does, needs `without_pointer` too: see "Input Group and
  Field of egui".
- What a component remembers from frame to frame goes through `keep(ctx, id, value)` and `kept(ctx, id)`, never
  through `ctx.data`. It counts for one window, because an application may give a control one id in two of them.
  What a frame does not keep once more is gone, so it has to be kept in every frame.
- A press belongs to its control and not to its place. It is over, and does not come back, when the control is disabled,
  has moved away from under the pointer or is gone. What the user saw in the last frame decides what a press meets. So a
  control whose id may be automatic calls `pressable_as` with `name_of(self.id, label, &field)`: another one that gets its
  id with its place has another name. That name leaves out the digits, because a label may count something while it is
  held. So two controls whose labels differ only in a number need an `.id(…)`, or the press goes from one to the other.
  What only shows behind a control ends its press with `end_press`.
- Only the first pass of a frame gets its events, and only the last one counts. So what a pass finds out about a state is
  kept beside how the last frame ended, and the next pass begins with that again. What only a discarded pass has kept is
  gone.
- The id is `self.id`, else `ui.next_auto_id()` before the room is taken. Hang every value that moves on
  it, as in `id.with("scale")`.
- `Surface` paints the fill, the line inside the edge and the focus line, and fades the first two.
  `fading` does so for any other colour. A `Movement` of the look gives its value with `toward` or, where it
  goes `from` and `to`, with `between`.
- `moved(ui, rect, way, scale, draw)` draws without taking room, and moves and scales all of it at once.
  Everything behind `pressable` is drawn in one.
- What stands on a `Surface` with an opacity takes its colour from `surface.over(ui, color)`. egui dims each
  shape alone, so the fill of a disabled Button would else shine through its label. An application's own
  icon is dimmed by egui, because nobody knows its colours. `over` takes the page to be `background`: on a
  ground far from it, such as a dark panel in light mode, the label of a disabled Button cannot be read.
  Before a component brings such a ground, `over` has to know its colour.
- `cut_text(ui, text, style, width)` is a text of one line, and takes all of `width` once it is cut. `paint`
  takes the response of the control.
- `FieldScope::of(ui)` is what a Field around the control says, and is empty without one. `announce` gives
  its texts and states to a screen reader. A component that dims itself leaves that out while the Field
  disables it. Whoever holds a second control beside the one of the Field, such as the Buttons of an Input
  Group, draws it in `FieldScope::default().show(ui, …)`, with only `disabled` taken over.
- One entry of a group stands in the order of Tab. `group_focus(ui, id, ids, disabled, home, direction)` comes
  before anything is drawn: it moves the focus with the keys and takes them out of the events. Its `of(index)`
  goes into `focus` of the `PressOptions` of each entry. A Label that names the group gives it the focus by the
  id of the group.
- The ids of the entries come from `entry_ids(id, "tab", &values)`, so the focus, the colours and the pill go with
  the value when an entry changes its place.
- `EntryRow`, `scroll_row` and `pill` are the row of Toggle Group and Tabs. `scroll_row` takes the entry with the
  focus and the chosen one, and brings into view the one that has changed. Whatever is painted in it is cut off at
  its ends, so `ring_in_row` paints the focus line behind it. `pill(ui, id, target, draw)` has its look in `target`.
- `following(ui, id, cause, target, movement)` glides when `cause` is another one, and jumps when only the target
  is, as when the window changes. `exchange(ui, id, key, draw)` lets one content give way to the next; `key` names
  the content, its place and its movements. On their way, both are cut at the edges of `ui`, so give it one that has
  the place of the content alone. When the theme changes, the old content is gone at once.
- A part whose size only the application knows is drawn with `draw_content`, and laid out before that with
  `known_size`. When both differ, egui draws the frame once more. Where it draws no further pass, the content is
  not painted and takes no press in this frame, and `is_shown` says so.
- `announce(ctx, text, role)` has a screen reader say a text once. Several in one frame are all said, in their
  order.
- `plain_text` paints a text that the user can select. `needs_a_name` reports a control without a name, unless a
  Label names it.
- The colour of a line fades in d160, and with `line_motion` of `Surface` as the contract has it.
- `Stage` in `rust/crates/egui/tests/it/stage.rs` is a window with a mouse, a keyboard and a clock for the
  tests of a control. It gives the parts, the rectangles and the texts as they are seen, with their scale.

## The panels of egui

Popover shows how the pieces in `rust/crates/egui/src/shared/` go together. `Presence` and `place_panel` stand in
`pickman-behavior`, and know nothing of egui.

- `TriggerScope::new(expanded).show(ui, trigger)` draws the trigger and gives a `Trigger`: its place, its states, and
  whether it `fires`. `pressable` tells it, so every control of the kit can be a trigger. None says that nothing was
  drawn, which closes the panel. A control tells every scope around it, so a Tooltip can stand around a Popover.
- `panel(ctx, id, &options, draw)` comes right behind it, in every frame and also while the panel is closed: the order
  of the calls is the order of Tab, and Tab past the last control goes to what the application draws next. `is_open` of
  its options is how the panel was before this frame, and `changes` of its answer is what the user did with it since, in
  that order: with `toggles`, a press on the trigger is one of them. The component takes each over and tells it.
  `closes` is the last one, for a component that only closes.
- `panel/walk.rs` is the only place that looks what the user did. Before anything is drawn it goes through the events
  of the frame, and knows behind each of them which panels are open and what has the focus. So a slow frame with a
  press on the trigger and Escape is one opening and one closing. Whether a trigger is pressed it asks the shared
  press, which gives the events by their index. What a new kind of panel does with a key or a press belongs there, and
  nowhere else.
- The walk goes by the last frame. Only when the trigger is drawn does the stack know whether it still takes a press.
  If the trigger was disabled while held, a dismissal after the release in the same frame can therefore go to the
  panel below or to the application, leaving the top panel open. `Popover::open` names this limit. Waiting to answer
  until the next pass leaves no pass for an application to refuse a close before the next hit test.
- A test of this gives the events of a frame itself, as `tests/it/panel_events.rs` does. `Stage::click` and `Stage::key`
  put quiet frames behind each step, and those hide what goes wrong between two frames.
- A panel that the user closes gets its content once more in that frame, with the input as if the frame had ended
  there (`panel/until.rs`), and is out of `panel_stack` behind it. The rest of the window gets the whole frame. The
  panel asks for a second pass so that an application that keeps it open can say so before the press or the Escape of the
  next frame. Where the application allows only one pass (`max_passes` of egui, 2 by default), that can reach the page or
  the panel below instead.
  The second pass saves nothing in the frame of the close itself: with two Escapes in one frame, the second one closes
  the panel below, also when the application refuses the first. A component that knows beforehand that it stays open says
  so with `stays_open`, so that it is in the stack without a gap. A modal one needs that.
- Where another panel is open inside one that the application closes, `draw` is called once more, without any event
  and in a pass that egui throws away: only so does the inner one tell that it is closed too.
- egui may draw each frame more than once, and only the first pass has the events. What a component keeps has to be
  right behind each pass, a no as well as a yes. A panel that only a discarded pass has shown was never there: `Unseen`
  of `panel.rs` holds how it was before. And egui calls no hook of a plugin in the frame that brings it, so in the first
  frame with a panel `panel` itself begins each pass.
- The panel takes a press where it stands at rest. Its scale, its way and its opacity change only what was painted,
  after `draw`. So `part` gives the place at rest, and a test of the movement looks at the shapes.
- One that leaves is no more than the picture of its last frame, which the kit paints at the end of the pass. `draw` is
  not called any more, so nothing in it can be pressed or announced. That holds too when the application no longer
  calls the component at all, but then nothing fires.
- The size of the content is measured in every frame. When the place changes with it, egui draws the frame once more.
  With no pass left to put it right, a panel that has just come is not painted yet, and neither is one in a panel that
  moves. One that the user sees already and that still fits is painted in its right place, and a `cover` takes a press
  there for one frame. Between `input_hook` and `begin`, the cover goes with the picture and a hidden layer goes out of
  the window, so neither takes a press from the page beside it.
- Escape and a press outside close the topmost panel. What the application lays over it, such as the list of a ComboBox,
  belongs to it. While a text field in it has an unfinished word of an input method, the first Escape cancels the word
  and the next one closes the panel.
- A panel whose component the last frame has not called is new (`is_new`). When it is open then, it stands there at once,
  whole and without the focus, unless egui has no pass left to place it, as when the application asked for the last
  one. That goes for the first frame of a window, for a page that comes back, also while its last picture still leaves,
  and for one in the content of a panel that opens: there the outer one has the focus, as on the web. A test that wants
  to see a panel open calls it closed first.
- The focus goes into a panel that opens, unless the application gives it to a control of its own in the same frame,
  or a higher panel that opens with it has taken it. Two panels may change places in one frame, in either order. What a
  closing one gives back goes through `give_back`, so the one that opens knows it for no wish of the application. It
  also keeps the focus from whatever the pointer is pressing meanwhile, until that has let go: `is_focus_held` says so
  to a text field, which would take it in every frame, and to what a Label hands on.
- `panel/view.rs`: Page Up, Page Down, Home and End scroll the panel that the focus stands in, and so do the arrows
  from a control of the kit. A control that uses a key takes it out of the events, as `group_focus` does. A text field
  is told by `Context::text_edit_focused`. A new layout that hides the control with the focus brings it back into
  view, and what the user scrolls away stays away.
- `PanelKind` gives the place in the stack: dialogs, other panels, tooltips, toasts. A panel stands above the one that
  its trigger stands in, whatever their kinds.
- What is special about a kind comes from the component: `focus` says which control gets the focus first,
  `closes_with_tab` what Tab does, `role` what it is. Closing gives the focus back to the trigger, unless that is
  disabled.
- A panel is placed in `content_rect` of egui, which leaves out what a notch or a status bar covers. A trigger below
  such a bar has not left the window, which is `viewport_rect`: `place_panel_on_screen` takes both.
- What is known of a panel is kept until it is gone, in the plugin of `panel/stack.rs`, and `remembered(ctx)` counts
  it. In `ctx.data` stands only how far egui has scrolled it, and `forget` takes that away with its last frame. The
  place of an area stays in egui for ever, one for each id.
- On the live page of the gallery everything starts closed, because open examples would take each other's presses.
  Alone, for the cases, the pictures and the sweeps, an example stands as `design/gallery/` says. `mounted` sees to
  that, and an example that a person writes asks `starts_open(ui)` from `mounted.rs` for the first value of `open`.
- egui knows an opacity only for each shape alone. So while a panel fades, a little of its shadow shines through it.
## The text fields of egui

They stand in `shared/` too: `text_frame.rs`, `text_field.rs` with its folder, and `input_group_scope.rs`.

- `text_frame(ui, state, draw)` draws the frame of Input, Textarea, Input Group, Select and Combobox. `state` has the
  id, the place, the states that are known before, and `look`, which gives the look of the caller for some states. Its
  `radius` has a value for each corner; one for all of them is `.into()`.
  `draw` gets `&mut States` and writes into them what it finds out, such as a focus that came with this very press.
  The line is painted behind it, so it is right in the same frame. The error moves all that `draw` has painted in this
  layer.
- Disabled, the frame gives `draw` a `Ui` with that opacity. What only `draw` finds out holds from the next pass on,
  which the frame asks for. Nothing in it dims itself: a control gets a `FieldScope` with `disabled`. One that has
  something on a fill calls `dimmed_with(ui, field.disabled)` on its `Surface`, as Button does. Then it is dimmed as one
  piece, and the fill does not shine through.
- `InputGroupScope::new(texts)`, then `group.show(ui, …)` around the Input, then `group.said()`: its id, focus, error
  and `disabled`, already in this frame. What is drawn before the Input knows only those of the last one.
  A press on what stands beside the Input goes to `said.id` with `hand_on`, and the Input is drawn in
  `without_pointer(ctx, hands_on(ctx, &press), …)`. That puts the caret into it.
- `TextField` is the `TextEdit` of Input and Textarea. It gets a `Style` of its own, because nothing of the style of the
  application may show, and one of its `StyleProvider`s could only make it higher. Only whether the caret blinks comes
  from there: the harness of the tests switches it off by that, so the sweep for rest sees no request of it.
- egui keeps a `TextEditState` by its id in all windows and for ever, and in its undo stands every text as it was typed,
  a password too. So `Memory` keeps it for one field in one window, and egui has it only while the field is drawn.
  `TextEditState::load(ctx, id)` finds nothing of a field of the kit. A field that is not drawn in a frame has lost it, and
  so has one that takes one line or several, becomes a password or none, has another name behind an automatic id, or
  shows another text from elsewhere in memory. One whose `label` changes while the user types needs an `.id(…)`, and
  so do two that follow each other in one place with a copy of their text.
- An application that switches accounts in place must give each account's password a distinct `.id(…)`, even
  when the passwords are equal. With the same automatic id, label, kind, `String` and text in consecutive frames,
  the editor treats them as one field. Only typing at the end of a password can then be undone: removing or
  replacing letters ends the history, even by undo. An explicit id allows full undo and redo. Setting a different
  password from the application ends the history with either kind of id, but keeps the caret.
- What the user does comes out as a list of `Step`s, in its order: egui goes through the events by itself, and `Buffer`
  notes the text behind each. `change_events` takes out what the field must not see, marks an Enter that submits,
  the place of a middle paste and what a screen reader replaces, and gives every event back afterwards. A new way
  to bring in a text goes through `on_one_line` too.
- `Composition` follows the word of an input method. It ends with a `Commit`, and also when its letters are no longer
  selected, when the application sets another text and when the field becomes read-only. Enter during a composition or
  just after its commit in the same frame belongs to the word: it submits nothing and adds no line. A letter or paste
  that replaces the word ends it instead: the next Enter belongs to the field and Escape to the panel, even in that frame.
- egui gives a `TextEdit` a pointer that is a little beside it. `Pointer` says whether it is in the press area, and hides
  it from egui when it is not. Nobody asks `hovered()` before `Pointer::correct`.
- The kit lets the caret blink itself, from the focus on, and paints that of a read-only field, which egui does not. The
  placeholder is not the `hint_text` of egui, which would stand for one frame in the place of the first letter.
- When a Textarea gets another height or follows its caret, it asks for a second pass, so nobody sees the frame
  before. A test of it draws one frame and looks, without `rest()`. It follows a caret that moves, and one that was seen
  and is not since the text has other rows. What the wheel has taken away stays away. The rows are cut at the
  padding behind the drawing, because the clip of egui is also the place that takes a press.
- egui drops the focus with Enter in a `singleline`, unless `return_key` is None.
- `TextEdit` reads its keys with the focus it has when it is drawn. In one slow frame a click elsewhere can lose even
  the letters typed before it. After Tab or Shift+Tab the old field can still read the letters of that frame. A field
  that a click brings up or a Label gives the focus may first read text in the next frame. A screen reader can move
  the focus before drawing, so the new field gets the whole frame's text. `Input` and `Textarea` name these limits.
  Do not move events to a later frame: a click can then hit another control. Giving the old field the focus just while
  drawing it can copy text into two fields and put the input method on the wrong one, even over a password.

## Input Group and Field of egui

`components/input_group.rs` and `components/field.rs`, with `drawn_late.rs`, `field_error.rs` and `field_scope.rs` in
`shared/`.

- An Input Group draws its Input first. A Button before it calls the application in the moment in which it is drawn, so
  it has to know by then whether the Input is disabled. `DrawnLate` keeps the order of Tab all the same. Nobody knows
  before they are drawn which Buttons are there, so nothing goes by those of the last frame: `stand_here` lets a stand-in
  take the focus, `show` hands it on to the first Button that takes it, and a step back is worked out once more behind
  them. The order for a screen reader is that in which the `Ui`s are made, not that in which something is drawn in them.
  Whoever needs the order of Tab, as a panel does, asks `in_tab_order`: egui knows only the order of the drawing.
- `FieldScope`, `InputGroupScope` and `ButtonRoom` stand in the stack of the `Ui`, so they end at a panel, which has a
  layer of its own. `tests/it/panel_in_a_group.rs` holds that.
- The frame of a group and the error of a Field hang on the id of the control, not on their own place. So they go with a
  control that has an `.id(…)` when a list gets another order. `text_frame_of` takes that id from `draw`.
- Whatever hands its press on to another control, such as a label or the free room of a group, draws that control in
  `without_pointer(ctx, hands_on(ctx, &press), …)`. egui takes the focus away with each click beside a control, and the
  application would be told of a loss that nobody has seen. Behind the control it calls `hand_on`, the one way for such
  a press: it belongs to the control for which the part stood when the pointer went down. A Label, which holds no
  control, calls `hand_on` alone.
- A press on the ground of a group is one of the events of its frame. `InputGroupScope::pressed` takes their numbers, so
  what was typed before it still replaces the selection, and what comes behind it does not.
- A Field learns from `FieldScope::announce` who its control is. A new control has to call it, or the label does not press
  it. `FieldScope::show` closes the scope for this answer too, so a Button beside an Input is never taken for the control.
- `follow_error` says a new error one frame after it has come, because the focus of a Label and of Shift and Tab comes only
  then. A Field that is not drawn any more says nothing. Each pass of a frame begins with how the last frame ended, so an
  error that only a discarded pass has had is none. What it says goes through `announce_at_end`, which only the pass
  that the user gets says. `is_leaving(ctx, layer)` keeps it silent in a panel that the user has just closed; the error
  waits, and is said when the application keeps the panel open.
- Another control in the same place, with the same label, is in the same Field: the error goes on as it was. But only
  when the one before is not drawn any more. Whether it is shows at the end of the pass, and then a second one is asked
  for. `hand_on` tells the two cases apart in the same way.
- A gap that depends on the control is that of the last pass, and a change asks for a second one.
- The label of a Field is a text of its own for a screen reader only when the control does not have it as its name. The
  Field looks at the node of the control for that.
- `ButtonRoom` tells the Buttons of a group how wide the widest may be, and each says how wide it wants to be. Together
  they take two thirds of the room at most, and the texts half of the rest. `expect_size` says beforehand how wide
  `draw_content` will find them, so a group that gets another width is right at once. It counts only for the pass in which
  the width changes, because nobody can work out exactly how wide a text gets. An icon Button gets no narrower: what has
  no room ends at the frame.
- Where the Buttons have no room even so, the row begins at the start of the frame and is cut at its end, as in a browser.
  `RowSight` moves all of it, the texts and the Input too, as far as it takes to show the Button with the focus with its
  line, or the Input. It goes back when neither has the focus. A panel that one of the Buttons has opened counts as that
  Button. While the pointer holds something in the frame, nothing moves, and a Button that the pointer has pressed stays
  where it is, also when it is cut: a second press in the same place would else meet another one. That ends as soon as
  the focus comes to it in another way, such as out of its panel. Whatever asks for something in the row, also egui for
  its caret, `show_only_the_frame` cuts to the frame from left to right, so the page around the group never scrolls for
  what the row itself shows.
- The Buttons stand in a `Ui` of their own, so an icon or a text that comes beside them leaves their ids alone.
- What has something on a fill and can stand in a disabled Field calls `dimmed_with(ui, field.disabled)`, as Toggle Group
  does. Badge and Tabs do not: they are no control of a Field, and egui dims each of their shapes alone there.
- The number of widgets that a component takes in its own `Ui` never depends on its options. Else everything behind it
  gets other automatic ids, and an Input there loses its focus and its undo.
