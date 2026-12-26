# shadcn-inventory: What does each shadcn/ui component promise, and which shared low-level behaviour does each one need before it can be built?

## Answer

- **21 of the 66 are pure styling**, three of them chat pieces (table 3).
- **A few behaviours carry the rest** (direct uses, table 3): press and focus ring 38, enter/exit presence 17, anchored popup 11, text input and hover intent 7 each, toggle state, modal layer, type-ahead list and drag 6 each.
- **Components stack:** 14 import Button (table 5); Menubar reuses Dropdown Menu (`menubar.tsx:8-22`), Sheet is a Dialog (`sheet.tsx:4`), Command is a Dialog plus a filtered list (`command.tsx:7-18`), Date Picker is Popover plus Calendar (`date-picker.mdx:63`).
- **Packages:** embla, recharts, input-otp and react-resizable-panels are in every flavour; react-day-picker, cmdk, vaul and sonner only in some (table 2). [vaul is unmaintained](https://github.com/emilkowalski/vaul).
- **Web-only:** Native Select (`native-select.tsx:24`) and Navigation Menu (`navigation-menu.mdx:3`).
- **Different on touch:** Tooltip, Hover Card, Context Menu, Dialog, Sidebar and Select, among others. beUI Native keeps Select as an anchored panel, not a bottom sheet (`beui-native/src/components/select/README.md`).

## Details for the spec

Clones are in `research/src/`. Bare `.tsx` names sit in `shadcn/apps/v4/registry/bases/base/ui/`, bare `.mdx` names in `shadcn/apps/v4/content/docs/components/base/`. Flavours: base (Base UI), radix and new-york-v4 (Radix), aria (React Aria). `lib` means only that flavour's primitive library.

### Table 1: shared behaviours

| Code | Behaviour | What it promises | Keys | Builds on | Uses | Evidence |
|---|---|---|---|---|---|---|
| P | Press and focus ring | hover, pressed, visible focus ring, disabled, invalid | Enter, Space | none | 38 | `button.tsx:6`, `registry/styles/style-nova.css:149-151`, [APG button](https://www.w3.org/WAI/ARIA/apg/patterns/button/) |
| T | Toggle state | on or off; a checkbox can also be mixed | Space; Enter optional on a switch | P | 6 | `toggle.tsx:8`, [APG checkbox](https://www.w3.org/WAI/ARIA/apg/patterns/checkbox/), [APG switch](https://www.w3.org/WAI/ARIA/apg/patterns/switch/) |
| X | Expand and collapse | height animates between 0 and the measured size | Enter, Space; arrow keys were [dropped by Base UI](https://base-ui.com/react/components/accordion) | P | 3 | `accordion.tsx:78`, `trace.tsx:148`, [APG accordion](https://www.w3.org/WAI/ARIA/apg/patterns/accordion/) |
| R | Roving focus | one tab stop per set, focus loops | arrows; Home and End optional; on a radio the arrow also checks | P | 5 | [APG tabs](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/), [APG radio](https://www.w3.org/WAI/ARIA/apg/patterns/radio/), [Base UI toggle group](https://base-ui.com/react/components/toggle-group) |
| L | Type-ahead list | highlighted row, jump by typing, check marks, groups, scroll to the highlight; submenus in menus | arrows, letters, Enter, Space, Esc; Right and Left for submenus | R | 6 | `select.tsx:99-151`, [APG menu](https://www.w3.org/WAI/ARIA/apg/patterns/menubar/), [APG listbox](https://www.w3.org/WAI/ARIA/apg/patterns/listbox/) |
| F | Filter while typing | focus stays in the input, the highlight moves in the list | Down, Up, Enter, Esc | I, L | 2 | `command.tsx:69-113`, [APG combobox](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/) |
| I | Text input | caret, selection, placeholder, invalid state | the platform's own | P | 7 | `input.tsx:5-16`, `textarea.tsx` |
| A | Anchored popup | side and alignment, flip or shift at the edge, height capped to free space, closes on an outside press | Esc closes, focus returns to the trigger | E | 11 | `popover.tsx:28-45`, `dropdown-menu.tsx:45`, [Base UI menu](https://base-ui.com/react/components/menu) (`collisionAvoidance`), [Radix menu](https://www.radix-ui.com/primitives/docs/components/dropdown-menu) |
| H | Hover intent | open and close delays; the next tooltip opens at once | focus opens it too, Esc closes | A | 7 | `tooltip.tsx:6-17`, [Base UI tooltip](https://base-ui.com/react/components/tooltip), [APG tooltip](https://www.w3.org/WAI/ARIA/apg/patterns/tooltip/) |
| M | Modal layer | backdrop, focus trapped, page scroll locked, outside presses blocked | Tab loops inside, Esc closes, focus returns | E | 6 | `dialog.tsx:26-57`, [Base UI dialog](https://base-ui.com/react/components/dialog) (`modal`), [APG dialog](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) |
| E | Enter and exit presence | stays on screen until its closing animation ends | none | none | 17 | `drawer.tsx:134`, `registry/styles/style-nova.css:484` |
| D | Drag | follows the pointer, snaps, a swipe dismisses | arrows step the value or move the splitter | P | 6 | `drawer.tsx:26-49`, `slider.tsx:29`, [APG slider](https://www.w3.org/WAI/ARIA/apg/patterns/slider/), [APG window splitter](https://www.w3.org/WAI/ARIA/apg/patterns/windowsplitter/) |
| S | Scroll control | own scrollbar, snapping rows, stick to the end | the region takes focus, then native scroll keys | none | 4 | `scroll-area.tsx:30-52`, `attachment.tsx:191`, `message-scroller.mdx:601` |
| W | Looping motion | spin, pulse, shimmer | none | none | 4 | `spinner.tsx:16`, `skeleton.tsx:7`, `attachment.tsx:103` |

Used once: day grid with date maths (Calendar), a [timed queue](https://base-ui.com/react/components/toast) with a jump key (Toast), a 768 px breakpoint (Sidebar, `registry/bases/base/hooks/use-mobile.ts:3`), plotting (Chart).

### Table 2: npm packages behind the hard ones

| Component | base | radix, new-york-v4 | aria | The package also installs (`pnpm-lock.yaml`) |
|---|---|---|---|---|
| Calendar | react-day-picker, date-fns | react-day-picker, date-fns | lib | date-fns-jalali, @date-fns/tz |
| Carousel | embla-carousel-react | embla-carousel-react | embla-carousel-react | embla-carousel |
| Chart | recharts | recharts | recharts | @reduxjs/toolkit, react-redux, immer, victory-vendor |
| Command | cmdk | cmdk | lib | @radix-ui/react-dialog |
| Drawer | lib | vaul | @base-ui/react | vaul: @radix-ui/react-dialog |
| Input OTP | input-otp | input-otp | input-otp | nothing |
| Resizable | react-resizable-panels | react-resizable-panels | react-resizable-panels | nothing |
| Toast | lib (a `sonner.tsx` ships beside it) | sonner, next-themes | sonner, next-themes | nothing |

### Table 3: the 66 components

Letters are table 1. Packages are for base; a dash includes files that import only Base UI's `useRender` helper. Nearly every file also imports `cn`, 17 `class-variance-authority`.

| Component | Kind | Behaviours needed | npm packages | Different form on touch or desktop |
|---|---|---|---|---|
| Accordion | primitive | P X | lib | |
| Alert | styling | - | - | |
| Alert Dialog | primitive | P M E | lib | Touch: iOS offers choices about an action in an [action sheet](https://developer.apple.com/design/human-interface-guidelines/action-sheets) |
| Aspect Ratio | styling | - | - | |
| Attachment | domain: chat | P S W | - | |
| Avatar | styling | - (shows a fallback until the image loads) | lib | |
| Badge | styling | - (P when it is a link) | - | |
| Breadcrumb | styling | P | - | Desktop: [path control](https://developer.apple.com/design/human-interface-guidelines/path-controls), macOS only |
| Bubble | domain: chat, styling only | - (P when clickable) | - | |
| Button | primitive | P | lib | Touch: Material's minimum is [48 dp](https://api.flutter.dev/flutter/material/kMinInteractiveDimension-constant.html); the default here is 28 to 40 px |
| Button Group | styling | - | - | |
| Calendar | domain: dates | P, day grid, date maths, locale | table 2 | |
| Card | styling | - | - | |
| Carousel | primitive | P D | table 2 | |
| Chart | domain: data | plotting, legend, pointer tooltip | table 2 | |
| Checkbox | primitive | P T | lib | Touch: 16 px box with a padded touch area (`checkbox.tsx:13`); [Apple's guide](https://developer.apple.com/design/human-interface-guidelines/toggles) lists checkboxes under macOS only |
| Code Block | domain: code | P S, copy button | shiki, optional | Touch: actions always show (`code-block.tsx:77`) |
| Collapsible | primitive | P X | lib | |
| Combobox | primitive | P I A L F E | lib; radix also takes it from @base-ui/react | Touch: [full-screen search view](https://api.flutter.dev/flutter/material/SearchAnchor/isFullScreen.html) in Flutter |
| Command | composition | I L F, plus M E in `CommandDialog` | table 2 | |
| Context Menu | primitive | A L H E, secondary press | lib | Touch: [long press](https://www.radix-ui.com/primitives/docs/components/context-menu); Base UI asks for a [visible alternative](https://base-ui.com/react/components/context-menu) |
| Data Table | composition: a guide, no component | sorting, filtering and selection over the parts in table 5 | @tanstack/react-table | |
| Date Picker | composition: no component | P A E plus Calendar | as Calendar; chrono-node in one example | Touch: a [dialog](https://api.flutter.dev/flutter/material/showDatePicker.html) in Flutter; [wheels or a modal view](https://developer.apple.com/design/human-interface-guidelines/pickers) on iOS |
| Dialog | primitive | P M E | lib | Touch: shadcn's docs swap in a Drawer on mobile (`drawer.mdx:207`) |
| Direction | primitive: provider, draws nothing | flips arrows, sides and chevrons for right-to-left | lib | Desktop: egui has no bidi text yet (`egui/crates/epaint/src/text/unicode.rs:15`) |
| Drawer | primitive | P M D E | table 2 | Touch-first; without gestures Base UI says [use a Dialog](https://base-ui.com/react/components/drawer) |
| Dropdown Menu | primitive | P A L H E | lib | Touch: beUI Native opens submenus in place (`beui-native/src/components/menu/README.md`) |
| Empty | styling | - | - | |
| Field | styling | - (ties label, help and error to the control) | - | |
| Hover Card | primitive | A H E | lib | Touch: none; its content is [not reachable by touch or keyboard](https://base-ui.com/react/components/preview-card) |
| Input | primitive | P I | lib | |
| Input Group | composition | P I | - | |
| Input OTP | primitive | P I, one real input under drawn slots | table 2 | Touch: [SMS autofill](https://github.com/guilhermerodz/input-otp) needs that single field |
| Item | styling | - (P when it is a link) | - | |
| Kbd | styling | - | - | Names physical keys |
| Label | styling | - (a press focuses its control) | - | |
| Marker | domain: chat, styling only | - (P when clickable) | - | |
| Menubar | primitive | P A R L H E | lib; missing in aria | Desktop pattern: [macOS and iPadOS, not iOS](https://developer.apple.com/design/human-interface-guidelines/the-menu-bar) |
| Message | domain: chat, styling only | - | - | |
| Message Scroller | domain: chat | P S; follows new text, holds the reader's place | @shadcn/react | |
| Native Select | primitive, **web-only** | P | - | Wraps the HTML `<select>` |
| Navigation Menu | primitive, **web-only** | P A H E | lib; missing in aria | Made for [website navigation](https://www.radix-ui.com/primitives/docs/components/navigation-menu) |
| Pagination | composition | P | - | Web-shaped: page links (`pagination.tsx:57`) |
| Popover | primitive | P A E | lib | Touch: a [sheet](https://developer.apple.com/design/human-interface-guidelines/popovers) in compact width |
| Progress | styling | - (shows a value) | lib | |
| Questionnaire | domain: forms | P T R I, steps, validation | @shadcn/react | |
| Radio Group | primitive | P T R | lib | Touch: as Checkbox |
| Resizable | primitive | P D | table 2 | Desktop pattern: window splitter |
| Scroll Area | primitive | S D | lib | Web-shaped: exists for cross-browser styling (`scroll-area.mdx:3`) |
| Select | primitive | P A L E | lib | Desktop: the current item sits over the trigger (`select.tsx:73`). Touch: a [picker at the bottom](https://developer.apple.com/design/human-interface-guidelines/pickers), or beUI Native's anchored panel |
| Separator | styling | - | lib | |
| Sheet | primitive | P M E, a Dialog on an edge | lib | iOS: rests at set heights, swipe closes; macOS: a [card on its window](https://developer.apple.com/design/human-interface-guidelines/sheets) |
| Sidebar | composition | P M A H E, breakpoint, saved state, Ctrl or Cmd+B | - | Touch: a Sheet below 768 px (`sidebar.tsx:182`); iOS says [tab bar first](https://developer.apple.com/design/human-interface-guidelines/sidebars) |
| Skeleton | styling | W | - | |
| Slider | primitive | P D | lib | Touch: [APG](https://www.w3.org/WAI/ARIA/apg/patterns/slider/) warns that assistive tech may struggle to drive it |
| Spinner | styling | W | - | |
| Switch | primitive | P T | lib | Touch: list rows only on iOS ([Apple's guide](https://developer.apple.com/design/human-interface-guidelines/toggles)) |
| Table | styling | - | - | |
| Tabs | primitive | P R | lib | |
| Textarea | primitive | P I | - | |
| Toast | primitive | P D E, timed queue | table 2 | Touch: Flutter shows [one at a time](https://api.flutter.dev/flutter/material/ScaffoldMessengerState/showSnackBar.html); Base UI stacks 3 |
| Toggle | primitive | P T | lib | |
| Toggle Group | primitive | P T R | lib | |
| Tooltip | primitive | A H E | lib | Touch: [off in Base UI](https://base-ui.com/react/components/tooltip); [long press in Flutter](https://api.flutter.dev/flutter/material/Tooltip-class.html) |
| Trace | domain: agent steps | P X W | - | |
| Typography | styling, nothing shipped (`typography.mdx:8`) | - | - | |

### Table 4: variant and size names

Names match in base, radix and aria. Parts are each file's export list.

| Core component | Variants | Sizes | Other named options | Source |
|---|---|---|---|---|
| Button | default, outline, secondary, ghost, destructive, link | default, xs, sm, lg, icon, icon-xs, icon-sm, icon-lg | | `button.tsx:8-31` |
| Badge | default, secondary, destructive, outline, ghost, link | none | | `badge.tsx:8-21` |
| Input | none | none | | `input.tsx:5` |
| Toggle | default, outline | default, sm, lg | | `toggle.tsx:10-24` |
| Alert | default, destructive | none | part `AlertAction` is missing in new-york-v4 | `alert.tsx:5-15` |
| Avatar | none | default, sm, lg (32, 24, 40 px) | parts Image, Fallback, Badge, Group, GroupCount | `avatar.tsx:12` |
| Item | default, outline, muted | default, sm, xs (`xs` missing in new-york-v4) | media: default, icon, image | `item.tsx:37-97` |
| Field | none | none | orientation: vertical, horizontal, responsive; legend: legend, label | `field.tsx:20-62` |

| Other component | Named options |
|---|---|
| Alert Dialog, Card, Select, Native Select, Switch | size default, sm (Card has none in new-york-v4) |
| Attachment | size default, sm, xs; orientation horizontal, vertical; state idle, uploading, processing, error, done; media icon, image |
| Bubble | default, secondary, muted, tinted, outline, ghost, destructive; align start, end |
| Code Block | default, destructive; size default, sm; line default, added, removed, highlighted |
| Drawer | swipe direction up, right, down, left; snap points |
| Input Group | addon align inline-start, inline-end, block-start, block-end; button size xs, sm, icon-xs, icon-sm |
| Marker | default, separator, border |
| Menu items | default, destructive |
| Sheet | side top, right, bottom, left |
| Sidebar | sidebar, floating, inset; collapsible offcanvas, icon, none; menu button default, outline and default, sm, lg |
| Tabs | list default, line; orientation horizontal, vertical |
| Toast | type success, info, warning, error, loading |
| Trace | status running, error, pending |

Button and Input share a default height within each style: 28 px in mira, 32 in lyra, nova and rhea, 36 in luma, maia, vega and new-york-v4, 40 in sera (`registry/styles/style-*.css`).

### Table 5: which component imports which

From the imports in base; Card, Date Picker and Data Table from `ui/_registry.ts:228` and their docs.

| Needed first | By |
|---|---|
| Button | Alert Dialog, Attachment, Calendar, Carousel, Code Block, Combobox, Dialog, Input Group, Message Scroller, Pagination, Questionnaire, Sheet, Sidebar, Toast |
| Separator | Button Group, Field, Item, Sidebar |
| Label | Field |
| Input | Input Group, Sidebar |
| Textarea | Input Group |
| Input Group | Combobox, Command |
| Dialog | Command |
| Sheet, Skeleton, Tooltip | Sidebar |
| Dropdown Menu | Menubar |
| Toggle | Toggle Group |
| Collapsible | Trace |
| Card | Chart |
| Popover, Calendar, Button | Date Picker |
| Table, Button, Checkbox, Badge, Input, Dropdown Menu | Data Table |

## Not found

- Key lists in shadcn's 66 component docs: none has a key table, so keys come from APG, Radix and Base UI. Questionnaire's are in `content/docs/react/questionnaire.mdx:802`.
- An APG pattern for drawer, toast, hover card or OTP ([index](https://www.w3.org/WAI/ARIA/apg/patterns/)).
- Material 3 guidance: its pages returned only a title. Apple's text came from its JSON endpoint.
- The `@shadcn/react` source: only its docs are in the clone.
- Behaviour on real devices: not tried.

## Questions for the user

1. On phones, should Select open as a sheet or wheel (iOS, Material), or as beUI Native's anchored panel?
2. Are the AI chat parts (Attachment, Bubble, Marker, Message, Message Scroller, Questionnaire, Trace) wanted?
3. Is right-to-left text needed? egui has no bidi support yet.
