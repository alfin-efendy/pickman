# The Flutter platform

The root `AGENTS.md` holds the rules that all three platforms share. Read it first.

## The theme and the gallery of Flutter

- A widget reads `PmTheme.of(context)` in its `build`, never earlier: there it gets the text scale
  and the two settings for reduced motion that are in force where it draws.
- What moves stands in `flutter/pickman/lib/src/theme/`: `MovingValue` and `LoopingValue` for
  numbers, and `MovingColor` for a colour that fades. `MovingColor` takes the `colors` of the theme
  with each target and jumps when they are others, so that a change of `mode` or `primary` never
  fades. `boxShadow()` turns a shadow of the tokens into one that Flutter draws alike.
- A page of the gallery is one `GalleryPage` in the list of `flutter/gallery/lib/pages.dart`. An
  example that moves for ever says so with `moves: true`.
- `flutter/gallery/test/flutter_test_config.dart` loads the fonts of the kit for every test there.
  The tests in `flutter/pickman` run without them and draw letters as boxes.

## Flutter components and their contracts

`tools/generate/writers/look-flutter.ts` writes three things from the contracts that have
`"flutter": true`. Its helpers, and what its tests share, stand in `tools/generate/look/flutter/`.

- `flutter/pickman/lib/src/<component>/look.g.dart` holds the enums and the entry classes, such as
  `PmButtonVariant` and `PmTabsItem`, `ButtonDefaults` with the default of each option, and
  `ButtonLook(theme.colors, theme.text, theme.iconScale)`. Its methods are named after a part and a property, such as
  `controlFill(variant: …, states: …)`, and ask only for what that value depends on. They give the
  value for `touch` and `compact`, and null where a value is `none` or left out. Movements are
  constants such as `ButtonLook.controlScaleMotion`; two of one property also carry when they play.
- `LookState`, `LookChoice`, `LookText` and `LookMotion` stand in `shared/look.dart`. Hand a method
  every state that holds: it takes the last one that the value names.
- `components.g.dart` is the list that `pickman.dart` exports. From a component it takes `Pm<Name>`
  out of `<component>/<component>.dart` and the names with `Pm` out of its look file. For Toast these
  are `PmToaster` and `PmToastHandle`, whose `update` takes the same options as `toast`.
- `flutter/gallery/lib/mounts.g.dart` calls each component with every option and every event of its
  contract, so one that forgets an option does not compile. It names two kinds of files that a person
  writes in `flutter/gallery/lib/components/<component>/`: `example.dart` with
  `Widget example(BuildContext context)`, and `<fixture>.dart` with
  `Widget <fixture>Fixture(Map<String, Object?> options, Emit emit)`.
- A content or a focus node is a parameter of the mount, and one inside an entry a function of that
  entry. Where one is required, `MountedComponent.mount` is null and only a fixture shows the
  component.

## The cases in Flutter

`flutter/gallery/test/cases_test.dart` runs every case of every contract with `"flutter": true`, from
the copies of the contracts that `tools/generate/writers/cases-flutter.ts` puts into the assets of the
gallery. In `flutter/gallery`, `flutter test test/cases_test.dart --name Button` runs one component, and
`flutter test integration_test -d windows` runs them all in real time. `bun run check flutter` names
each case, and `build/cases/flutter/<component>.json` holds what became of it.

- `Part('control', child: …)` from `shared/part.dart` stands around all that a part is: its
  `Semantics`, its focus and what is drawn. Where a component brings another one of the kit along, a
  name counts for the outermost part that has it. The focus of a part inside it that the contract names,
  or of another component in a `Use`, is not the focus of the part. A `Focus` around some of the parts in
  there, and not around all, counts as theirs.
- A fixture puts each other component into `Use('field', child: …)` from `flutter/gallery/lib/use.dart`.
  Whatever stands in a `Use` is left out when a case asks for the component itself, and so is a part that
  has a role of its own under `access.parts` in the contract.
- No time passes between two steps. A step waits only while something moves, until its part can be
  seen, and after the last step all motion ends. A movement that never ends has to be a `LoopingValue`.
- Hover comes from a `MouseRegion`. The hover of `FocusableActionDetector` stays off after a touch.
- `SemanticsRole.status` and `alert` count as announced by themselves here, but only a browser does so. What stands
  on the screen and is said when it appears or changes is an `Announced` from `shared/announce.dart`, which gives
  the phones their `liveRegion` too: Flutter refuses the two on one node. `SemanticsRole.comboBox` and
  `tooltip` throw in debug builds.
- `spinnerRing(theme, size)` from `spinner/spinner.dart` gives a component that is busy the ring of
  Spinner, which is not announced.
- A page of the gallery is made of the examples in `design/gallery/`. The first comes from
  `example.dart`, where the documentation takes what stands between `// example` and
  `// end of example`. An example with steps shows its start there; its picture shows the steps.

## The pictures and the sweeps of Flutter

`flutter/gallery/test/sweeps_test.dart` takes every example of every page and finds one that does not
rest, that cuts a text at 200% or overflows there, or that has a press area below 48 by 48 or two that
overlap. `flutter test test/sweeps_test.dart --name "spinner,"` runs one page and says why.
`tools/pictures/flutter.ts` starts `test/sweeps/make_pictures.dart`, which pictures them all. A new page
is found by both, and neither has a list to change.

- Each looks at one example alone, through `Alone` in `test/sweeps/alone.dart`: in a window of 390 by
  812 or its own, before its steps and after them. When the last step is a `hold`, the finger stays
  down. An example that is longer than its window needs a longer one, or its picture shows only the top.
- An example with `moves` is pictured before any time has passed. When something has to enter first,
  such as a toast that is loading, a step `wait` lets it. A step `set` does not reach the first example
  of a page, because that is written by hand.
- To rest is to ask for no frame for 5 seconds. What comes once, such as a toast that goes, may come
  before.
- A text has to grow with the text size: `RichText` does so only when it is given the `textScaler`.
- A text ends with an ellipsis only where section 1 of `components.md` lets it. The list stands in
  `test/sweeps/text.dart`, by the names of the components and, where only one part is meant, of that
  part: a text in the open list of a Select has to wrap. A Typography with `maxLines` may end with one
  on its last line. A second copy of a label may be cut, as in the pill of Tabs, when it is hidden from
  screen readers.
- A press area is where a press arrives, not what is drawn: a parent that is too small cuts it off. A
  control is what a screen reader can press, or what has a role that is pressed. What only leads to a
  control, such as a Label or a scrim, sets `excludeFromSemantics` and then counts as none.
- The press area of a small control reaches out of its edges and takes no room in the layout. Every
  example has room of 12 on each side in which such a press arrives, on its page and alone. A control
  that stands on `Pressable` gets it there also from a parent that is smaller, such as a `Row` that is
  as low as its Buttons. For anything else, whoever holds it owes that.
- In an Input Group, one detector lies below all that stands in the frame and hears every press that nothing
  else takes. One around the whole frame would be reported as overlapping with the Buttons in it.
- A trial page that breaks one rule stands beside each sweep, in `text_test.dart` and the others.

## The shared parts of a control in Flutter

They stand in `flutter/pickman/lib/src/shared/`. Button and Switch show how they go together.

- `Pressable` in `press.dart` is every control that is pressed. Its `builder` gets the states hover,
  pressed and focus; `disabled` is added by the control, because a Field dims once for all that stands in
  it. What a screen reader gets is `semantics`, and nothing of what the builder draws. While a control is
  busy its `onPress` is null: it then keeps the focus, and takes no press.
- `keys` are Enter and Space, and Space alone for what is not pressed with Enter. A key that is held down
  presses once.
- A press counts where the control stands when the pointer lets go. The events of a pointer keep the place that it had
  on the way down, so `Pressable` asks its render object again. A press is lost for good when the control is disabled
  or busy before that.
- `PressGate` in `press_gate.dart` shuts every `Pressable` in it without a build: the keys, the focus and a press on its
  way. A new scope of this kind gets its `none` in `_drawPanel`, as every scope there.
- `LeadingPress` is a press that only leads to a control, as that on a Label. Take it and not `onTap` of a
  `GestureDetector`, which also counts when the finger lets go a little outside, and gives up when it moves. Its
  `target` says what the press leads to now, or null. When that changes in a frame, the press is lost. Where it ends
  is decided at the lift, and it acts once no other gesture can win. One that begins while `target` is null takes no
  part, so what the application has around it gets the tap.
- A `target` is the control itself and not its focus node, which an application may give to the next one. Without a
  key, a control with another name is another one: a Label by its text, a Field by its label and by the own name of
  its control, the Input of a group by the name that it is announced by. For that Input a key counts on it, on what
  stands around it in the group, on the group and on the Field.
- `CutText` needs only the width of an ellipsis, or its own width if that is less. So `getMinIntrinsicWidth` of a
  Button holds its paddings, icons and ellipsis. Where not one letter fits, `CutText` draws the ellipsis alone;
  the text itself stays whole for a screen reader.
- A press gives the control the focus, without the focus line. The line shows only when the last thing the
  user touched was a key, so an application or a Label that moves the focus does nothing for it.
- `PressScale` stands inside the builder, around what shrinks: all of a Button, only the thumb of a Switch.
- `PressArea` in `theme/press_reach.dart` is the press area of a `Pressable`. `PmTheme` holds one
  `PressReach` around the application, which brings a press to the nearest control whose area holds it, so
  nobody who holds controls has to do anything. What lies above the control keeps the press, and so does a
  neighbour, unless its render object is in the list `_silent` there. So a render object of the kit that
  hears nothing implements `HearsNothing`, or a Switch beside it has a press area of 28. Where something clips,
  the area ends.
- `Surface` draws a shadow, a fill, a line inside the edge and the focus line outside it. `ContentColor` gives texts,
  icons and the ring of a Spinner their colour. Both fade by themselves, and jump when the theme changes.
- A text or an icon that a control has beside what the user edits stands in a `SelectionContainer.disabled`, as in an
  Input Group. Else a `SelectionArea` of the application selects it.
- `CutText` is a text of one line. `look.labelText(…)?.style` from `text_style.dart` is a style of a contract
  as Flutter takes it.
- `FieldScope.of(context)` is what a Field around the control says, and is empty without one. A control
  announces its `hint`, `required` and `validation`. One that takes its `label` as the name stands in a
  `TakesFieldLabel`, or a screen reader says the label twice. Whoever holds a second control beside the one of the
  Field, such as the Buttons of an Input Group, puts a scope of its own around that one.
- A Label and its control were given the same focus node. `LabelName` brings the text of the Label to the control,
  and a `Pressable` takes it by itself, once the component hands it `focusNode`. The Label then says nothing itself.
  Its press gives the focus, and also presses a `Pressable` with `changesByLabel`: only a Checkbox and a Switch.
- A group of entries, such as Tabs, stands on `GroupFocus`: it gives each entry its focus node, Tab reaches one of
  them, and the keys lead to the others. When the application chooses another entry, the focus stays where it is, and
  the chosen one comes into view.
- An entry is known by its id from `groupEntries`, which is made of its value, and never by its index. The id is the
  key of its widget too. So its focus, its state and the pill go with it into another order. Of two entries with one
  value the first one has it.
- `EntryPlace` marks where an entry stands. `Pill` and the dot of a Radio Group follow these places while they paint,
  so the application lays out nothing for them and a new size of the window moves nothing.
- `Pill` draws the texts a second time in itself, and the icons through `IconSource` and `IconCopy`: an icon may be
  any widget, so it stands in the tree once, and its drawing is repeated. Only what is painted in the colour that the
  icon was given changes it. An icon that lays out a text in a `CustomPainter` of its own keeps the colour of that text.
- `ScrollRow` scrolls a row that does not fit, keeps one entry in view, and draws the focus line of its entries: it
  lies over the neighbours, which an entry cannot do by itself. With `share` all entries are equally wide, and never
  narrower than the widest needs.
- An entry in a row is at least as wide as `pressArea()` of its look, because it cannot reach into its neighbour.
- `ChoiceRow` is the row of a Checkbox and of a Radio Group. `Exchange` lets one content give way to the next, as in
  Badge, and `announce` says a text for which nothing stands on the screen.
- What a parent stretches keeps its own width through an `Align` around it, as in Switch.
- `test/shared/stage.dart` has the application, the pointers and the look at what is drawn for the tests of a
  control. What a case cannot say stands in `test/<component>/`. `shownBy` gives the colours on the
  screen point by point, with each letter as a box in the colour of the text.

## The panels of Flutter

What opens above the page stands on `Panel` in `shared/panel.dart`. Popover shows how the pieces go together.
`test/shared/panel_test.dart` has a modal panel that does not stand beside its trigger, and one that says other
things of its focus than Popover does.

- `Panel` holds `open` when the application does not, and brings the parts together: `panel_stack.dart` has the order,
  Escape and Back, `panel_presses.dart` the pointers, `panel_focus.dart` the focus, `panel_back.dart` what a route and
  Android have to know, `trigger_place.dart` the place of the trigger. It draws nothing. Its `builder` gets a
  `PanelScene` with the `trigger`, the `window`, the `screen`, the `scroll` and the `presence`, and draws into the
  whole window. It puts a `PanelBody` around what the panel itself is, without a scrim: that has the role and the name,
  and takes the focus when nothing in it can. What the builder draws beside it, such as a scrim, is outside.
- Its caller says what is special: `firstFocus` gives the control that has the focus first, or is null for a panel that
  takes none, `onTabPastEnd` says what Tab does at the ends, and `closesOutside` whether a press outside closes it. One
  that does not lets the press through to a panel below, unless `isModal`.
- A panel opens when `open` becomes true: then it moves and takes the focus. One that is open when it is built first, or
  that comes back with its page or its tab, stands there at once and leaves the focus alone. So a test that needs the
  focus in the panel opens it, with `letOpen` of `test/popover/application.dart`. Tab goes from the trigger into a panel
  that is there without the focus. Shift and Tab from what follows the trigger pass it by, which a browser does not.
- `panelFocusTurn` moves the focus once for each frame in which panels came or went: those that leave give it back, and
  then the one that opened takes it. Never move it for a panel in a callback of its own, or the order of the page decides.
- What scrolls in the panel takes `scene.scroll`: the arrows, Page Up, Page Down, Home and End move it unless a control
  inside takes them. When a panel closes and its trigger cannot have the focus, no control gets it.
- The keys arrive only while the panel itself or something in it has the focus. A text field gives it away with each
  press of the mouse beside it, so `_pressGround` gives it to the panel when that press met no control and no Label
  there. Tab then goes to the first control and Shift+Tab to the last one, which `goOn` sees to.
- Tab past the end of a panel goes on after its trigger. Where that is the last control of a panel too, it leaves that one
  as well: `leaveAround`.
- `Placed` puts a panel beside its trigger with `placePanel` and moves it by the three `PlacedMove`s. A panel that
  leaves one out has it at rest. `presenceMove(opens, closes)` makes a move out of the two movements of a contract.
- `placePanel` is given the reading direction, because start and end change sides where text runs to the left. The
  gap and the distance to the edges come from the contract. Its `window` ends at the safe areas and at the on-screen
  keyboard, and `screen` is all of it: a panel goes with a trigger that has left the screen, and stays in the window
  beside one that is only covered. Above or below a trigger with no room at all on either side, it covers a piece
  of that, as in egui, and keeps its distance to every edge until all of the trigger is out of the window. With any
  room it stays in there, even if only a line of it can be seen.
- `Presence` has no clock and `MovingPresence` has one. Of a panel that only moves, nothing is left to wait for
  under reduced motion: it is there and gone at once.
- A `Panel` enters and leaves in its `build`, with the motion setting of that frame. What belongs to a change of the
  page only sets what the build reads.
- The panel stands in the overlay of the root Navigator, and in the tree of widgets below its trigger. So it has the
  theme, the text size and the direction of that place. What a scope says to the trigger is not meant for it: a new
  scope such as `FieldScope` gets an empty one of its kind in `_drawPanel`.
- Without an Overlay above it a panel reports that and does not open. `app()` of `test/shared/stage.dart` has none,
  `page()` of `test/popover/application.dart` has one.
- The Back that closes a panel also reaches every `PopScope` and `NavigatorPopHandler` of the application on the route of
  the panel and on those around it, with `didPop` false. That callback has to look at its own reason first, and to go on
  with `maybePop`: `pop` takes the page of the panel along. Flutter offers no way to keep it from them.
- `panelStack` closes one panel for each Escape, Back and press outside, the topmost. While an input method composes
  a word it keeps Escape. A panel under a route of the application hears nothing.
- `PanelKind` has the order of the kinds, in the stack and on the screen. A new panel that
  belongs below another waits offstage until that one can `rise` after the build. The stack tells its listeners after
  the frame in which a panel came or went, so a widget may build then.
- A panel that begins to leave is out of the stack at once, with every panel that stands in it: `PanelScope` tells
  those, and each closes as if its trigger had gone. No press, no key and no screen reader reaches any of them.
- Each pointer belongs to the panel that it went down for: in it, on its trigger, or outside of it. When that panel
  leaves, a press in it or on its trigger is cancelled, and one outside closes nothing any more, whatever has opened
  since. The press outside is taken before anything on the page gets it, and the page still scrolls. What looks at the
  pointer itself, as `Pressable` does for its pressed look, asks `panelStack.hasTaken(event.pointer)`.
- A screen reader presses without a pointer. A control that does not stand on `Pressable` asks
  `panelStack.closeForPress(…)` before it does what that wants. Flutter gives no way to stop it at what is no control of
  the kit.
- The layer that hears of a press outside is a `PressWatch`. `PressReach` knows it: beside a small control the press goes
  to that only when it is the trigger. The sweep for press areas lets each watch step aside while it presses.
- A `Pressable` in a `TriggerScope` tells the panel of its press and of its focus node, and is announced as expanded
  or not. When the last one leaves an open panel, that closes, tells the application once and leaves the focus alone.
  So it does when its page is left, or hidden by a `Visibility` such as that of an `IndexedStack`. When the whole
  Popover leaves the tree, the application is told only while the nearest `State` around it lives.
- An open panel keeps its row in a list that builds only some. The row then has no place, so the panel goes on from where
  the trigger was last, as far as the lists around it scroll.
- An open panel follows its trigger with a callback in each frame that asks for no frame. `Stage.tickers` leaves it
  out, so ask that and not `SchedulerBinding.transientCallbackCount`.
- On a page of the gallery every panel starts closed, because its examples share one window: `LivePage` stands around
  them. `Mounted` sees to it. The first example, which is written by hand, starts with `LivePage.opensPanels(context)`.
- `flutter/gallery/test/leaks_test.dart` opens and closes the second example of every page whose contract has the
  option `open`, 200 times, and sees each time that a panel is there and gone. It compares the elements in the tree and
  what `objectsHeld()` finds in memory: a listener that is left behind is one more `_Closure`, and one that is
  registered twice stands in a list twice. What is only counted in a number, as in `HashedObserverList`, it cannot see.
  `flutter test test/leaks_test.dart --name popover` runs one.
## The text fields of Flutter

Input and Textarea are both `EditableField` in `shared/editable_field.dart`: Flutter's `EditableText`, the gestures of
`TextSelectionGestureDetectorBuilder` around the whole frame, and the words for a screen reader. What one of them
gets, such as handles or a toolbar, the other gets there too.

- The text belongs to the application. A change is told, and the next build shows `value` again. Only a text that is
  another one is written into the field, so a composition with the same text stays whole.
- The handles and the toolbar need an `Overlay` above the field. Without one `SelectionTools` reports it once and leaves
  both out, and all else works. In a test, `page()` of `test/shared/text_stage.dart` has one, and `app()` has none.
- The focus stands around all of the control. So the part `text` cannot hold the `EditableText`: it lies on it, as
  large as the text, and takes no pointer.
- `EditableText` takes the line ends out of one line before any formatter of ours. The one that makes spaces of them is
  therefore put in front of its list afterwards. No class of our own derives from `EditableText`, because
  `tester.enterText` finds only that very type.
- An Enter that arrives while a word is in composition submits on Android, iOS and Fuchsia, and only ends the
  composition on Windows, macOS and Linux. The user decided so on 2026-12-30: keyboards such as Gboard keep ordinary
  words in composition, so that otherwise the first "Done" might do nothing. It stands in `_submitsWhileComposing`
  alone, and Flutter does not say what an input method does with its own Enter.
- `EnterRepeats` in `shared/enter_repeats.dart` takes the repeats of a held Enter for a field of one line, so that one press
  submits once. The action of the system does not say that it comes from a repeat, but each engine asks the framework about
  the key first and sends no action for one that it took. A test does the same: `test/input/held_enter_test.dart` acts only
  where `sendKeyEvent` and its like answer false. It takes them behind the focus tree, with `addLateKeyEventHandler`, so
  that the shortcuts of an application get them first. In a browser Flutter sends the action all the same. On Linux the
  first event of each Enter that was down when the window went away goes through: a release there may have been lost.
- After an Enter that submits, the kit leaves the focus alone and puts the keyboard of a phone away. An iPhone answers
  that with `onConnectionClosed`, on which Flutter takes the focus away too. In a test nobody answers: do it with
  `tester.testTextInput.closeConnection()`.
- `_Gestures` changes three gestures of Flutter: a tap puts the caret at the finger also on an iPhone, a long press
  selects a word also in a text that has the focus on an iPhone and a Mac, and a finger that rests on an empty line,
  or taps there two or three times, selects nothing until it goes on to a word: for Flutter the line break is one.
  Beside the end of a line, a rest or two taps select the last word there, but nothing beside an English line on a page
  from right to left. Three taps there are left to Flutter. Another change of a gesture belongs there.
- `EditableText` leaves these to its caller, and nothing fails when they are forgotten:
  - without `enableSuggestions`, an Android phone shows the keyboard of a password in place of the one for the kind.
    Only a password turns it off. A test of the keyboard compares the whole request, with `request()` of `text_stage.dart`;
  - another kind of keyboard reaches a field that has the focus only through a new connection. `_kind` holds what asks
    for one, so a new option that the keyboard is chosen by goes in there;
  - another focus node does not take the focus over, and the old connection goes on typing. `_moveFocus` sees to both;
  - undo, redo and the exchange of two letters change a text that is read only. `_changes` shuts them, and `_NoHistory`
    the undo of an iPhone, which asks no action.
- The kit has no page, so the application makes room for the keyboard on the screen: `MediaQuery.viewInsetsOf(context)`
  as a `Padding` around what scrolls, as `PageColumn` of the gallery does. Then Flutter brings the field that was tapped
  into sight. Without it the field stays behind the keyboard, and nothing reports that.
- A press area of 48 stands around the control, for a Textarea of one row.
- `EditableText` gives room to its caret beside the text and scrolls by it, so another `cursorWidth` than its 2 moves
  letters. It keeps the 2, in the colour `Caret.hidden`, and `Caret` draws ours on its place: from the edge of a letter on,
  or up to it where one reads from right to left. Ours is whole where the text is cut at an edge, and may reach out by a
  part of a pixel there. A test that hides or finds a caret has to know both.
  While a finger on the space bar of an iPhone moves the caret, Flutter draws it, and the grey one in the text, in its 2.
- `TextFrame` is the frame of everything that looks like an Input. Its caller hands it a `TextFrameLook` from its look
  file and the states focus, error and disabled. It finds hover out by itself, moves when an error appears, dims once,
  and not inside a Field that is disabled.
- An Input Group makes a `GroupedInput`, gives it to its `TextFrame` as `input` and puts an `InputGroupScope` with it
  around the Input alone. The frame then has the states of the Input in the same frame, because everything that they
  change there is only painted. A widget that builds from them listens to the `GroupedInput` itself, which tells after
  the frame. `takeCaret()` is the press on a text or an icon of the group, and leaves nothing selected. Another Input in
  the same `GroupedInput` passes through `states` null, on which the frame ends its movement.

## The handles and the toolbar of a text field

`SelectionTools` in `shared/selection_tools.dart` stands around the `EditableText` of `EditableField`, so every text
field has them. It says when they are there. Beside it, `selection_deeds.dart` has what the buttons, a screen reader and
the keys do, `selection_drag.dart` a finger on a handle, `selection_layer.dart` where the text is,
`selection_places.dart` where that puts the handles and the toolbar, `selection_toolbar.dart` the row of buttons and
`selection_system_menu.dart` the menu of an iPhone. Input and Textarea take the look from `input/selection_look.dart`.

- Flutter's own selection overlay stays off: `EditableText` gets neither `selectionControls` nor a `contextMenuBuilder`.
  It fades in 150 ms, keeps invisible handles that take the finger, and shows its toolbar before the clipboard has
  answered.
- They stand in the overlay of the root Navigator and in the tree of widgets below the field, as a panel does, but
  they are no panel of the stack. A press on the toolbar or on a drop is none outside of a panel around the field.
  Beside the drop, in the rest of the press area of a handle, a press belongs to whatever is on top there until it
  becomes a drag.
- A press, an action of a screen reader and an answer of the system belong to the selection that stood there when they
  began. `SelectionTurns` has a token for that, which each of them keeps and compares at its end. Whatever is new and
  takes a while does the same, and never asks what the field is by then.
- `ClipboardWatch` asks whether there is a text to paste while the field has the focus, also without a toolbar, and takes
  the answer to its last question only. The notifier of Flutter takes any answer.
- `SelectionRoom` places the handles and the toolbar together: a press area moves over and keeps its 48, and the toolbar
  covers no drop where there is another place. It holds numbers alone, so test a new case there.
- `RenderSelectionLayer` looks where the text is while it paints, so they stand right in the frame in which anything has
  moved it. In a `CompositedTransformFollower` they are one frame late, because Flutter knows that place only after the
  frame. What is out of view is not drawn, and leaves the tree with the next frame.
- A handle takes only a drag, which begins with the next letter. When the finger lets go before that, the text below gets
  the whole press at once, and it gets each press of a mouse as it comes. So a gesture of the text works there too.
- Beside the drop and not on the text, `_pressPage` gives the press to a Button or whatever else is on top there, as a
  pointer of its own with a negative number: the down at once, so that each control judges the press by its own rules,
  and then the up, or a cancel as soon as the finger drags. A finger hands on no move, or a list would scroll with it.
  `stepAside` takes the layer out of every hit test meanwhile, and `restsAt` out of those that a control makes in a
  frame.
- So what lies there may act while the finger still rests: a long press comes, and another field or a `SelectionArea`
  takes the focus. The handles stay until the finger is lifted, and a drag brings the focus back. What `EditableText`
  does for a press outside of it waits for the lift.
- With `resamplingEnabled` Flutter keeps the events of a finger back, so `_pressPage` gives them straight to what that
  went down on. The binding does not know the pointer then, so a page that is left does not cancel the press.
- An end of a selection stands before or behind a letter that one sees as one. A password shows a dot for each code unit,
  so what takes an offset from a point goes through `wholeLetters`.
- `_Gestures` calls `show()` for each gesture of a finger or a pen that selects something. What takes them away stands in
  `SelectionTools` alone: a tap elsewhere, a mouse, a key, a caret in another place, a change by the user, the focus.
- Escape is heard before the tree of focus nodes, because a panel around the field gets the key before the shortcuts do.
  Back on Android does what it does without them, as with Flutter's own fields. A route that is kept for them would tell
  every `PopScope` of that route too, which then asks or leaves a page of its own at the same press.
- The toolbar waits for `Clipboard.hasStrings`. In a test without `tester.clipboard()` of `text_stage.dart` nobody
  answers and it never comes. In the gallery, `Alone` answers that there is a text, and nothing else.
- The menu of an iPhone needs an open connection to the keyboard, or an assertion of Flutter fails. A change that closes
  the connection takes the menu away first.
- `selection_stage.dart` has the finders and the gestures for tests. `reachOf` finds a press area by pressing.

## Input Group and Field in Flutter

- `GroupRow` builds the Input before everything else in the group, because what stands beside it asks in the same
  frame whether the Input is disabled. When an Input changes without the group, or is built only while it is laid
  out, the Buttons know it one frame later. For that frame `_Gate` keeps every new press from them, and the
  `PressGate` the rest.
- A Button without a key is known by its text: another text while a finger holds it means another Button, and the
  press does nothing. So one that counts seconds in its text needs a key.
- The Buttons have at most two thirds of the room, which `GroupRow` says in full. A test of it has to look at the width
  of the Input and at the order of a screen reader, because nothing fails when the Input has no room.
- Where not even the smallest Buttons have room, `GroupRow` moves so far that what has the focus is in sight, and goes
  back when the focus has left. A press on a Button never moves it, neither while it is held nor behind it, but only for
  the focus that this press brings: the Button asks `allowsPress` with `forPress: true` just before it takes that focus.
  The row is no `Scrollable`, so that `Scrollable.ensureVisible` of an application finds the list around it.
  A screen reader gets a node that scrolls, and the Buttons out of sight as hidden ones: an iPhone goes there and
  calls `showOnScreen`, and Android leaves hidden nodes out and scrolls. For that the node needs `hasImplicitScrolling`, or
  TalkBack passes the hidden Buttons by. All of this is there only while the row is cut off.
- When the focus comes with a key, a list around such a group is asked to show the Button where it stands then, with its
  focus line, and never more than the frame.
- The Input in such a group is as wide as its caret, and not 0: Flutter sorts what Tab comes to by places, an empty one
  lies in no line, and a screen reader gets nothing of it. For the same reason a `FocusTraversalGroup` stands around each
  group: what the row has moved out of the frame would mix with what stands beside it. `_GroupOrder` sorts it for Tab
  but leaves the arrows and the requests for focus to the page, so that the opposite arrow can go back the same way.
- What a Field gives reaches the Input of a group through the group. The texts of the group come from the
  `InputGroupScope`, and the Input puts both into its hint. Each Button has a `FieldScope` of its own.
- The control of a Field is what sees the `FieldScope` of that Field, wherever it stands below it. So the label finds
  it among the focus nodes, whatever node the application gives, and passes a Button of an Input Group by.
- The control tells the Field about itself through `TakesFieldLabel`: that it has the label as its name, and that it
  is a Radio Group. `FieldColumn` lays the control out first and reads both then, so that they hold in the same frame.
  Only where the control is built by a `LayoutBuilder` in a box of a fixed size, and changes there by itself, the gap
  comes one frame later: Flutter lets nothing around that box be marked during the layout.
- `FieldControl.controlOf` says which control a focus node belongs to. An error is announced with the control when the
  focus has come to that one, and not only to the Field, in the frames of the error.
- An error is in the semantics, with its role status, one frame after it has appeared. Until then an application may
  move the focus to the control, and then the control alone says it. Android says only a label that is new to it, so
  the error has to come and speak in one frame. A test that listens for an error lets a frame pass. Of an error that
  shows already, a screen reader gets the old text in that frame: without its node it would lose its place there.
- `Announced` stays live for one second from each new text in the semantics: TalkBack asks for the node from another
  process and often misses a flag of one frame. Within that second the text may be said again if it was hidden and
  comes back, the screen reader comes on or a neighbour merged with it changes. Afterwards it is not said again.
  On Android a text that arrives below the edge of a list is not announced when the same node comes into view.
- `PhoneEar` in `test/shared/stage.dart` records what the engines for Android and iOS ask a phone to say, each by
  its own rules. `liveOnRequest` reads the node of the last Android event again, as TalkBack does. A Badge with
  `live` says each new label, but not the one that it comes with. A Spinner has the role alone.
- In a case, Tab leaves the last control of the component, as in a browser, and nothing has the focus then. In an
  application Flutter goes round.
