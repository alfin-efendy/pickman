//! The Buttons of an Input Group that has no room for all of them: the row moves as far as it takes to show the one
//! with the focus, and goes back when the focus has left the Buttons (F25).

use std::cell::{Cell, RefCell};

use egui::accesskit::{Action, ActionRequest, Role, TreeId};
use egui::{
    Event, Id, Key, Rangef, Rect, ScrollArea, TouchDeviceId, TouchId, TouchPhase, Ui, UiBuilder, pos2, vec2,
};
use pickman_egui::shared::use_as;
use pickman_egui::{Button, ButtonSize, Icon, Input, InputGroup, Label, Popover};

use crate::stage::{Stage, assert_near, button, key_event, tab_back};

const NAMES: [&str; 6] = ["b0", "b1", "b2", "b3", "b4", "b5"];

/// How wide a group is, and how many of the six Buttons stand before the Input.
const GROUPS: [(f32, usize); 9] = [
    (120.0, 0),
    (120.0, 3),
    (120.0, 6),
    (160.0, 0),
    (160.0, 3),
    (160.0, 6),
    (208.0, 0),
    (208.0, 3),
    (208.0, 6),
];

/// The left edge of the group.
const LEFT: f32 = 200.0;
const TOP: f32 = 200.0;

/// Between two parts of the row, around a Button for its focus line, and at an end with Buttons.
const NEAR: f32 = 4.0;

/// An application with six small Buttons in a group, and one Button before and one behind it.
struct Page {
    width: Cell<f32>,
    before: Cell<usize>,
    has_more: Cell<bool>,
    disabled: Cell<&'static str>,
    missing: Cell<&'static str>,
    /// Every Button that was pressed.
    pressed: RefCell<Vec<&'static str>>,
}

impl Page {
    fn new(width: f32, before: usize) -> Self {
        Self {
            width: Cell::new(width),
            before: Cell::new(before),
            has_more: Cell::new(false),
            disabled: Cell::new(""),
            missing: Cell::new(""),
            pressed: RefCell::default(),
        }
    }

    fn button(&self, ui: &mut Ui, name: &'static str) {
        let button = Button::new(name)
            .size(ButtonSize::IconSm)
            .icon(Icon::Eye)
            .id(Id::unique(name))
            .disabled(self.disabled.get() == name);
        if self.missing.get() != name && use_as(ui, name, |ui| button.show(ui)).pressed() {
            self.pressed.borrow_mut().push(name);
        }
    }

    fn button_at(&self, ui: &mut Ui, name: &'static str, left: f32) {
        let place = Rect::from_min_size(pos2(left, 120.0), vec2(40.0, 40.0));
        ui.scope_builder(UiBuilder::new().max_rect(place), |ui| self.button(ui, name));
    }

    fn group(&self, ui: &mut Ui) {
        let (start, end) = NAMES.split_at(self.before.get());
        let row = |names: &'static [&'static str]| {
            move |ui: &mut Ui| names.iter().for_each(|name| self.button(ui, name))
        };
        let mut group = InputGroup::new();
        if self.has_more.get() {
            group = group.start("$").end("per day");
            group = group.start_icon(Icon::Search).end_icon(Icon::Info);
        }
        if !start.is_empty() {
            group = group.start_buttons(row(start));
        }
        if !end.is_empty() {
            group = group.end_buttons(row(end));
        }
        group.show(ui, |ui| {
            let mut value = "25.00".to_owned();
            use_as(ui, "input", |ui| {
                Input::new(&mut value)
                    .label("Limit")
                    .id(Id::unique("input"))
                    .show(ui)
            });
        });
    }

    fn show(&self, ui: &mut Ui) {
        self.button_at(ui, "before", 200.0);
        let place = Rect::from_min_size(pos2(LEFT, TOP), vec2(self.width.get(), 40.0));
        ui.scope_builder(UiBuilder::new().max_rect(place), |ui| self.group(ui));
        self.button_at(ui, "behind", 400.0);
    }

    fn stage(&self, passes: usize) -> Stage<'_> {
        let mut stage = Stage::open(|ui| self.show(ui));
        stage.draws_at_most(passes);
        stage.rest();
        stage
    }
}

fn control(name: &str) -> String {
    format!("{name}.control")
}

/// Where each Button of the group stands, whether it is seen or not.
fn places(stage: &Stage<'_>) -> Vec<Option<Rangef>> {
    let places = NAMES.iter().map(|name| stage.maybe(&control(name)));
    places.map(|place| place.map(|place| place.x_range())).collect()
}

/// The names of the Buttons that are seen whole, with the room for their focus line.
fn whole(stage: &Stage<'_>) -> Vec<&'static str> {
    let frame = stage.part("frame").x_range().expand(0.01);
    let is_whole = |name: &&&str| {
        let place = stage.maybe(&control(name)).map(|place| place.x_range());
        let is_seen = stage.seen(&control(name)).map(|seen| seen.x_range()) == place;
        is_seen && place.is_some_and(|place| place.expand(NEAR).intersection(frame) == place.expand(NEAR))
    };
    NAMES.iter().filter(is_whole).copied().collect()
}

#[track_caller]
fn assert_whole(stage: &Stage<'_>, name: &str, about: &str) {
    let (whole, places) = (whole(stage), places(stage));
    assert!(whole.contains(&name), "{about}: {name} is not whole: {places:?}");
}

/// Focuses it as a control of the application does that has nothing to do with the pointer.
fn give_focus(stage: &mut Stage<'_>, name: &str) {
    stage
        .ctx
        .memory_mut(|memory| memory.request_focus(Id::unique(name)));
    stage.rest();
    assert_eq!(stage.focus(), Some(control(name)));
}

fn by_screen_reader(action: Action, name: &str) -> Event {
    Event::AccessKitActionRequest(ActionRequest {
        action,
        target_tree: TreeId::ROOT,
        target_node: Id::unique(name).accesskit_id(),
        data: None,
    })
}

/// As in a browser: the row begins at the start of the group, and what has no room ends at the other side.
#[test]
fn at_rest_the_row_begins_at_the_start_and_nothing_lies_over_anything_else() {
    for (width, before) in GROUPS {
        for has_more in [false, true] {
            let page = Page::new(width, before);
            page.has_more.set(has_more);
            let stage = page.stage(2);
            let mut names = NAMES.map(control).to_vec();
            names.insert(before, "input.control".to_owned());
            if has_more {
                names.splice(
                    before..=before,
                    ["startIcon", "startText", "input.control", "endText", "endIcon"].map(str::to_owned),
                );
            }
            let row: Vec<_> = names.iter().map(|name| stage.part(name).x_range()).collect();
            let about = format!("{width}, {before} before, more {has_more}: {row:?}");
            let padding = if before > 0 { NEAR } else { 16.0 };
            assert_near(row[0].min, LEFT + padding, 0.01);
            for pair in row.windows(2) {
                assert!(pair[1].min >= pair[0].max + NEAR - 0.01, "{about}");
            }
            assert!(stage.is_at_rest(), "{about}");
        }
    }
}

#[test]
fn each_button_that_tab_reaches_is_whole_and_the_row_goes_back_behind_them() {
    for passes in [2, 1] {
        for zoom in [1.0, 2.0] {
            for (width, before) in GROUPS {
                for has_more in [false, true] {
                    let page = Page::new(width, before);
                    page.has_more.set(has_more);
                    let mut stage = page.stage(passes);
                    stage.ctx.set_zoom_factor(zoom);
                    stage.rest();
                    let rest = places(&stage);
                    let mut order = NAMES.to_vec();
                    order.insert(before, "input");
                    order.insert(0, "before");
                    order.push("behind");
                    let mut go = |name: &str, event: Event, is_back: bool| {
                        let (whole_before, last) = (whole(&stage), places(&stage));
                        stage.frame(0.0, vec![event]);
                        if passes == 1 || is_back {
                            // egui draws no second time, or brings the focus only in the next frame.
                            stage.frame(0.0, Vec::new());
                        }
                        if passes == 1 && is_back {
                            stage.frame(0.0, Vec::new());
                        }
                        let about = format!(
                            "{passes} passes, {zoom}, {width}, {before} before, more {has_more}, back {is_back}"
                        );
                        assert_eq!(stage.focus(), Some(control(name)), "{about}");
                        if NAMES.contains(&name) {
                            assert_whole(&stage, name, &about);
                            if whole_before.contains(&name) {
                                assert_eq!(places(&stage), last, "{about}: {name} needs no way");
                            }
                        } else if name != "input" {
                            assert_eq!(places(&stage), rest, "{about}: at {name}");
                        }
                        let frame = stage.part("frame").x_range();
                        if name == "input" {
                            let input = stage.part("input.control").x_range();
                            assert!(frame.contains(input.min) && frame.contains(input.max), "{about}");
                        }
                    };
                    for name in &order {
                        go(name, key_event(Key::Tab, true, false), false);
                    }
                    for name in order.iter().rev().skip(1) {
                        go(name, tab_back(), true);
                    }
                    stage.rest();
                    stage.wait(300.0);
                    assert!(stage.is_at_rest());
                }
            }
        }
    }
}

/// Nobody sees the row on its way there, and nobody is shown an old place.
#[test]
fn it_moves_without_motion() {
    let page = Page::new(160.0, 0);
    let mut stage = page.stage(2);
    let rest = places(&stage);
    stage.frame(16.0, vec![by_screen_reader(Action::Focus, "b5")]);
    let at_the_end = places(&stage);
    assert_whole(&stage, "b5", "in the first frame");
    let last = at_the_end[5].expect("the last one");
    assert_near(last.max, LEFT + 160.0 - NEAR, 0.01);
    for _ in 0..20 {
        stage.frame(16.0, Vec::new());
        assert_eq!(places(&stage), at_the_end);
    }
    stage.frame(16.0, vec![by_screen_reader(Action::Focus, "before")]);
    assert_eq!(places(&stage), rest, "and back in one frame");
}

/// The application gives the focus, and nothing else asks for a frame.
#[test]
fn where_egui_draws_once_it_asks_for_the_frame_in_which_the_row_is_right() {
    let page = Page::new(160.0, 0);
    let mut stage = page.stage(1);
    stage.wait(300.0);
    assert!(stage.is_at_rest());
    stage
        .ctx
        .memory_mut(|memory| memory.request_focus(Id::unique("b5")));
    let mut frames = 0;
    loop {
        stage.frame(16.0, Vec::new());
        frames += 1;
        if whole(&stage).contains(&"b5") || stage.is_at_rest() {
            break;
        }
    }
    assert_whole(&stage, "b5", "it came to rest");
    assert!(frames <= 2, "{frames}");
}

#[test]
fn a_group_with_room_does_not_move_at_all() {
    for (width, before) in [(600.0, 0), (600.0, 3), (600.0, 6), (380.0, 3)] {
        let page = Page::new(width, before);
        page.has_more.set(width == 600.0);
        let mut stage = page.stage(2);
        let rest = places(&stage);
        let input = stage.part("input.control");
        for _ in 0..9 {
            stage.key(Key::Tab);
            assert_eq!(places(&stage), rest);
            assert_eq!(stage.part("input.control"), input);
        }
        assert_eq!(whole(&stage), NAMES);
    }
}

#[test]
fn the_focus_stays_in_sight_while_the_group_gets_narrower_and_wider() {
    for passes in [2, 1] {
        for before in [0, 3, 6] {
            for name in NAMES {
                let page = Page::new(600.0, before);
                let mut stage = page.stage(passes);
                give_focus(&mut stage, name);
                for width in [300.0, 208.0, 160.0, 120.0, 60.0, 90.0, 208.0, 161.5, 600.0, 120.0] {
                    page.width.set(width);
                    stage.frame(16.0, Vec::new());
                    if passes == 1 {
                        stage.frame(16.0, Vec::new());
                    }
                    let about = format!("{passes} passes, {before} before, {width}");
                    assert_eq!(stage.focus(), Some(control(name)), "{about}");
                    assert_whole(&stage, name, &about);
                }
                give_focus(&mut stage, "before");
                let fresh = Page::new(120.0, before);
                assert_eq!(places(&stage), places(&fresh.stage(passes)), "it is back");
            }
        }
    }
}

/// Of one that is wider than the group, its start is seen.
#[test]
fn where_not_even_one_has_room_its_start_is_seen() {
    let page = Page::new(30.0, 0);
    let mut stage = page.stage(2);
    for name in NAMES {
        give_focus(&mut stage, name);
        let place = stage.part(&control(name));
        assert_near(place.left(), LEFT + NEAR, 0.01);
    }
}

#[test]
fn one_that_goes_away_or_is_disabled_with_the_focus_takes_the_row_back() {
    for passes in [2, 1] {
        for before in [0, 3, 6] {
            for (index, name) in NAMES.into_iter().enumerate() {
                for goes in [false, true] {
                    let page = Page::new(120.0, before);
                    let mut stage = page.stage(passes);
                    give_focus(&mut stage, name);
                    if goes {
                        page.missing.set(name);
                    } else {
                        page.disabled.set(name);
                    }
                    stage.rest();
                    let about = format!("{passes} passes, {before} before, {name}, goes {goes}");
                    let focus = stage.focus();
                    let is_in_the_row = NAMES.iter().any(|name| focus == Some(control(name)));
                    assert!(!is_in_the_row, "{about}: {focus:?}");
                    let rest = places(&stage);
                    if focus.as_deref() != Some("input.control") {
                        // The same as in a page that has always been so.
                        let fresh = Page::new(120.0, before);
                        fresh.missing.set(page.missing.get());
                        fresh.disabled.set(page.disabled.get());
                        assert_eq!(rest, places(&fresh.stage(passes)), "{about}");
                    } else {
                        let frame = stage.part("frame").x_range();
                        assert!(frame.contains(stage.part("input.control").left()), "{about}");
                    }

                    // One beside it leaves the one with the focus in sight.
                    page.missing.set("");
                    page.disabled.set("");
                    stage.rest();
                    give_focus(&mut stage, name);
                    page.missing.set(NAMES[(index + 1) % 6]);
                    stage.frame(16.0, Vec::new());
                    stage.frame(16.0, Vec::new());
                    assert_eq!(stage.focus(), Some(control(name)), "{about}");
                    assert_whole(&stage, name, &about);
                }
            }
        }
    }
}

fn finger(phase: TouchPhase, pos: egui::Pos2) -> Event {
    Event::Touch {
        device_id: TouchDeviceId(0),
        id: TouchId(1),
        phase,
        pos,
        force: None,
    }
}

/// The piece of a Button that is seen, when that is not all of it.
fn cut_ones(stage: &Stage<'_>) -> Vec<(&'static str, Rect)> {
    let pieces = NAMES.into_iter().filter_map(|name| {
        let (place, seen) = (stage.maybe(&control(name))?, stage.seen(&control(name))?);
        (seen.is_positive() && seen != place).then_some((name, seen))
    });
    pieces.collect()
}

#[test]
fn a_press_on_a_cut_button_does_not_move_it_and_the_next_press_finds_it_again() {
    let mut tried = 0;
    for passes in [2, 1] {
        for is_finger in [false, true] {
            for (width, before) in GROUPS {
                // Once at rest, and once after the keys have moved the row.
                for start in ["before", "b1", "b3", "b5"] {
                    let page = Page::new(width, before);
                    let mut stage = page.stage(passes);
                    give_focus(&mut stage, start);
                    let last = places(&stage);
                    for (name, piece) in cut_ones(&stage) {
                        let at = piece.center();
                        for times in 1..=3 {
                            let mut down = vec![Event::PointerMoved(at), button(at, true)];
                            let mut up = vec![button(at, false)];
                            if is_finger {
                                down.insert(0, finger(TouchPhase::Start, at));
                                up.insert(0, finger(TouchPhase::End, at));
                                up.push(Event::PointerGone);
                            }
                            stage.frame(16.0, down);
                            let about =
                                format!("{width}, {before} before, from {start}, {name}, finger {is_finger}");
                            assert_eq!(places(&stage), last, "{about}: down");
                            stage.frame(16.0, Vec::new());
                            assert_eq!(places(&stage), last, "{about}: held");
                            stage.frame(16.0, up);
                            stage.wait(100.0);
                            assert_eq!(places(&stage), last, "{about}: behind it");
                            assert_eq!(*page.pressed.borrow(), vec![name; times], "{about}");
                            assert_eq!(stage.focus(), Some(control(name)), "{about}");
                            tried += 1;
                        }
                        page.pressed.take();
                        give_focus(&mut stage, start);
                    }
                }
            }
        }
    }
    assert!(tried > 100, "{tried}");
}

/// While something of the group is held, a key or the application that moves the focus does not move the row.
#[test]
fn the_row_waits_until_the_pointer_lets_go() {
    for passes in [2, 1] {
        let page = Page::new(160.0, 0);
        let mut stage = page.stage(passes);
        let last = places(&stage);
        let at = stage.part("b1.control").center();
        stage.press_down(at);
        assert_eq!(stage.focus().as_deref(), Some("b1.control"));
        stage.frame(16.0, vec![by_screen_reader(Action::Focus, "b5")]);
        stage.wait(50.0);
        assert_eq!(stage.focus().as_deref(), Some("b5.control"));
        assert_eq!(places(&stage), last, "{passes} passes: it is held");
        stage.let_go(at);
        assert_eq!(*page.pressed.borrow(), ["b1"], "{passes} passes");
        stage.rest();
        // egui takes the focus from what was not pressed.
        assert_eq!((stage.focus(), places(&stage)), (None, last), "{passes} passes");
    }
}

/// It stays cut only as long as the user sees it where he has pressed it.
#[test]
fn a_pressed_button_that_is_cut_comes_into_sight_when_the_group_gets_another_width() {
    for passes in [2, 1] {
        let page = Page::new(160.0, 0);
        let mut stage = page.stage(passes);
        let (name, piece) = cut_ones(&stage)[0];
        stage.click(piece.center());
        assert_eq!(cut_ones(&stage)[0].0, name);
        page.width.set(150.0);
        stage.frame(16.0, Vec::new());
        if passes == 1 {
            assert_eq!(stage.next_frame(), Some(0.0), "it asks for the next frame");
            stage.frame(16.0, Vec::new());
        }
        assert_eq!(stage.focus(), Some(control(name)));
        assert_whole(&stage, name, &format!("{passes} passes"));
    }
}

/// Of a pixel that is only half there, nothing asks for one frame after the other.
#[test]
fn it_comes_to_rest_at_every_width() {
    for passes in [2, 1] {
        for before in [0, 3, 6] {
            for width in [160.0, 161.3, 161.5, 161.7] {
                let page = Page::new(width, before);
                let mut stage = page.stage(passes);
                for name in ["b0", "input", "b5"] {
                    give_focus(&mut stage, name);
                    // The caret of the Input blinks.
                    stage.wait(300.0);
                    assert!(
                        stage.is_at_rest(),
                        "{passes} passes, {before} before, {width}, {name}"
                    );
                }
            }
        }
    }
}

#[test]
fn a_press_on_the_free_room_reaches_the_input_and_moves_nothing_before_it_ends() {
    for passes in [2, 1] {
        for before in [0, 6] {
            let page = Page::new(160.0, before);
            let mut stage = page.stage(passes);
            let name = if before == 0 { "b5" } else { "b0" };
            give_focus(&mut stage, name);
            let last = places(&stage);
            // Above the Buttons, which are lower than the group.
            let at = stage.part("frame").center_top() + vec2(0.0, 2.0);
            stage.press_down(at);
            stage.wait(50.0);
            assert_eq!(
                places(&stage),
                last,
                "{passes} passes, {before} before: it is held"
            );
            assert_eq!(stage.focus(), Some(control(name)));
            stage.let_go(at);
            stage.rest();
            assert_eq!(stage.focus().as_deref(), Some("input.control"));
            let frame = stage.part("frame").x_range();
            assert!(frame.contains(stage.part("input.control").left()));
            assert!(page.pressed.borrow().is_empty());
        }
    }
}

#[test]
fn a_screen_reader_brings_a_button_into_sight_and_presses_one_that_is_not() {
    for passes in [2, 1] {
        for (width, before) in GROUPS {
            for name in NAMES {
                for (action, pressed) in [(Action::Focus, vec![]), (Action::Click, vec![name])] {
                    let page = Page::new(width, before);
                    let mut stage = page.stage(passes);
                    // The mouse was used last, so nothing here is by the keyboard.
                    stage.click(pos2(120.0, 450.0));
                    stage.frame(16.0, vec![by_screen_reader(action, name)]);
                    let about = format!("{passes} passes, {width}, {before} before, {action:?}");
                    if passes == 1 && !whole(&stage).contains(&name) {
                        assert_eq!(stage.next_frame(), Some(0.0), "{about}: it asks for the next one");
                        stage.frame(16.0, Vec::new());
                    }
                    assert_eq!(stage.focus(), Some(control(name)), "{about}");
                    assert_whole(&stage, name, &about);
                    stage.rest();
                    assert_whole(&stage, name, &about);
                    assert_eq!(*page.pressed.borrow(), pressed, "{about}");
                }
            }
        }
    }
}

#[test]
fn nothing_is_seen_or_pressed_outside_of_the_frame_wherever_the_row_stands() {
    for (width, before) in GROUPS {
        for name in NAMES {
            let page = Page::new(width, before);
            page.has_more.set(true);
            let mut stage = page.stage(2);
            give_focus(&mut stage, name);
            let frame = stage.part("frame").expand(0.1);
            // The two Buttons outside of the group stand above it.
            let is_of_the_group = |place: Rect| place.center().y > 180.0;
            let shapes = stage
                .rects()
                .into_iter()
                .map(|seen| seen.rect.intersect(seen.clip));
            let texts = stage.texts().into_iter().map(|text| text.shown);
            for seen in shapes.chain(texts).filter(|seen| seen.is_positive()) {
                assert!(
                    !is_of_the_group(seen) || frame.contains_rect(seen),
                    "{width}, {before} before, {name}: {seen}"
                );
            }
            for other in NAMES {
                let place = stage.part(&control(other));
                for x in [place.left() + 2.0, place.center().x, place.right() - 2.0] {
                    if !frame.x_range().contains(x) {
                        stage.click(pos2(x, place.center().y));
                    }
                }
            }
            assert!(
                page.pressed.borrow().is_empty(),
                "{width}, {before} before, {name}"
            );
        }
    }
}

/// The page around the group stays where it is: the Button comes into sight in its group.
#[test]
fn the_page_around_it_does_not_scroll_sideways() {
    for passes in [2, 1] {
        let page = Page::new(160.0, 0);
        let mut stage = Stage::open(|ui| {
            let place = Rect::from_min_size(pos2(LEFT, TOP), vec2(180.0, 60.0));
            ui.scope_builder(UiBuilder::new().max_rect(place), |ui| {
                let area = ScrollArea::horizontal().animated(false);
                area.show(ui, |ui| {
                    let (_, all) = ui.allocate_space(vec2(1200.0, 40.0));
                    let place = Rect::from_min_size(all.min, vec2(160.0, 40.0));
                    ui.scope_builder(UiBuilder::new().max_rect(place), |ui| page.group(ui));
                });
            });
        });
        stage.draws_at_most(passes);
        stage.rest();
        let frame = stage.part("frame");
        for name in ["input", "b0", "b1", "b2", "b3", "b4", "b5"] {
            stage.key(Key::Tab);
            stage.rest();
            assert_eq!(stage.focus(), Some(control(name)));
            assert_eq!(stage.part("frame"), frame, "{passes} passes, {name}");
        }
        assert_whole(&stage, "b5", "in its group");
    }
}

/// The focus is in the panel of a Popover that such a Button has opened. The row stays, or the panel would go with it.
#[test]
fn a_button_whose_panel_is_open_stays_in_sight() {
    for passes in [2, 1] {
        for before in [0, 6] {
            let open = Cell::new(false);
            let mut stage = Stage::open(|ui| {
                let place = Rect::from_min_size(pos2(LEFT, TOP), vec2(160.0, 40.0));
                ui.scope_builder(UiBuilder::new().max_rect(place), |ui| {
                    let small = |ui: &mut Ui, name: &str| {
                        let button = Button::new(name).size(ButtonSize::IconSm).icon(Icon::Eye);
                        use_as(ui, name, |ui| button.id(Id::unique(name)).show(ui));
                    };
                    let buttons = |ui: &mut Ui| {
                        NAMES[..5].iter().for_each(|name| small(ui, name));
                        let mut is_open = open.get();
                        let popover = Popover::new("More").id(Id::unique("more")).open(&mut is_open);
                        popover
                            .trigger(|ui| small(ui, "b5"))
                            .show(ui, |ui| small(ui, "inside"));
                        open.set(is_open);
                    };
                    let group = InputGroup::new();
                    let group = if before == 0 {
                        group.end_buttons(buttons)
                    } else {
                        group.start_buttons(buttons)
                    };
                    group.show(ui, |ui| {
                        use_as(ui, "input", |ui| {
                            Input::new(&mut String::new()).label("Limit").show(ui)
                        });
                    });
                });
            });
            stage.draws_at_most(passes);
            let rest = places(&stage);
            give_focus(&mut stage, "b5");
            let last = places(&stage);
            stage.key(Key::Enter);
            for _ in 0..25 {
                stage.frame(16.0, Vec::new());
                assert_eq!(stage.focus().as_deref(), Some("inside.control"));
                assert_eq!(places(&stage), last, "{passes} passes, {before} before");
            }
            let (panel, trigger) = (stage.part("panel"), stage.part("b5.control"));
            assert_near(panel.top() - trigger.bottom(), 8.0, 0.01);
            stage.key(Key::Escape);
            assert_eq!(stage.focus().as_deref(), Some("b5.control"));
            assert_eq!(places(&stage), last);
            stage.click(pos2(120.0, 450.0));
            stage.rest();
            assert_eq!((stage.focus(), places(&stage)), (None, rest));
        }
    }
}

/// Focuses or presses it in every way that is no press by mouse or finger on the Button itself.
#[test]
fn a_cut_button_that_was_pressed_comes_into_sight_when_the_focus_comes_in_another_way() {
    let mut tried = 0;
    for passes in [2, 1] {
        for (width, before) in [(134.0, 0), (134.0, 6), (160.0, 0), (150.0, 3)] {
            for is_finger in [false, true] {
                for way in [
                    "Focus",
                    "Click",
                    "Enter",
                    "away and back",
                    "Tab",
                    "the application",
                ] {
                    let page = Page::new(width, before);
                    let mut stage = page.stage(passes);
                    let last = places(&stage);
                    let (name, piece) = cut_ones(&stage)[0];
                    let at = piece.center();
                    let mut down = vec![Event::PointerMoved(at), button(at, true)];
                    let mut up = vec![button(at, false)];
                    if is_finger {
                        down.insert(0, finger(TouchPhase::Start, at));
                        up.insert(0, finger(TouchPhase::End, at));
                        up.push(Event::PointerGone);
                    }
                    stage.frame(16.0, down);
                    stage.frame(16.0, up);
                    stage.rest();
                    let about =
                        format!("{passes} passes, {width}, {before} before, finger {is_finger}, {way}");
                    assert_eq!(
                        (places(&stage), stage.focus()),
                        (last, Some(control(name))),
                        "{about}"
                    );
                    match way {
                        "Focus" => stage.frame(16.0, vec![by_screen_reader(Action::Focus, name)]),
                        "Click" => stage.frame(16.0, vec![by_screen_reader(Action::Click, name)]),
                        "Enter" => stage.key(Key::Enter),
                        "away and back" => {
                            stage.frame(16.0, vec![by_screen_reader(Action::Focus, "before")]);
                            stage.frame(16.0, vec![by_screen_reader(Action::Focus, name)]);
                        }
                        "Tab" => {
                            stage.key(Key::Tab);
                            stage.tab_back();
                        }
                        _ => {
                            give_focus(&mut stage, "behind");
                            give_focus(&mut stage, name);
                        }
                    }
                    stage.frame(16.0, Vec::new());
                    assert_eq!(stage.focus(), Some(control(name)), "{about}");
                    assert_whole(&stage, name, &about);
                    stage.rest();
                    assert_whole(&stage, name, &about);
                    tried += 1;
                }
            }
        }
    }
    assert_eq!(tried, 96);
}

/// A page with a group of which one Button opens a Popover.
fn stage_with_a_panel<'a>(open: &'a Cell<bool>, width: f32, is_start: bool, passes: usize) -> Stage<'a> {
    let small = |ui: &mut Ui, name: &str| {
        let button = Button::new(name).size(ButtonSize::IconSm).icon(Icon::Eye);
        use_as(ui, name, |ui| button.id(Id::unique(name)).show(ui));
    };
    let mut stage = Stage::open(move |ui| {
        let place = Rect::from_min_size(pos2(LEFT, TOP), vec2(width, 40.0));
        ui.scope_builder(UiBuilder::new().max_rect(place), |ui| {
            let buttons = |ui: &mut Ui| {
                for name in NAMES {
                    if name != "b3" {
                        small(ui, name);
                        continue;
                    }
                    let mut is_open = open.get();
                    let popover = Popover::new("More").id(Id::unique("more")).open(&mut is_open);
                    let popover = popover.trigger(|ui| small(ui, name));
                    popover.show(ui, |ui| small(ui, "inside"));
                    open.set(is_open);
                }
            };
            let group = InputGroup::new();
            let group = if is_start {
                group.start_buttons(buttons)
            } else {
                group.end_buttons(buttons)
            };
            group.show(ui, |ui| {
                Input::new(&mut String::new()).label("Limit").show(ui);
            });
        });
    });
    stage.draws_at_most(passes);
    stage.rest();
    stage
}

#[test]
fn a_cut_trigger_is_whole_when_the_focus_comes_back_from_its_panel_and_stays_for_a_press() {
    for passes in [2, 1] {
        for is_start in [false, true] {
            for by_pointer in [false, true] {
                for way in [
                    "Escape",
                    "Shift and Tab",
                    "the application",
                    "a press beside it",
                    "its trigger",
                ] {
                    let open = Cell::new(false);
                    let mut stage = stage_with_a_panel(&open, 134.0, is_start, passes);
                    let about = format!("{passes} passes, start {is_start}, pointer {by_pointer}, {way}");
                    let rest = places(&stage);
                    let piece = stage.seen("b3.control").expect("a piece of it");
                    assert!(piece.width() < 32.0, "{about}: it is cut");
                    if by_pointer {
                        stage.click(piece.center());
                    } else {
                        stage.frame(16.0, vec![by_screen_reader(Action::Click, "b3")]);
                    }
                    for _ in 0..25 {
                        stage.frame(16.0, Vec::new());
                        if by_pointer {
                            assert_eq!(places(&stage), rest, "{about}: the user has pressed it there");
                        } else {
                            assert_whole(&stage, "b3", &about);
                        }
                        let (panel, trigger) = (stage.part("panel"), stage.part("b3.control"));
                        assert_near(panel.top() - trigger.bottom(), 8.0, 0.01);
                    }
                    assert!(open.get());
                    assert_eq!(stage.focus().as_deref(), Some("inside.control"), "{about}");
                    let last = places(&stage);
                    match way {
                        "Escape" => stage.key(Key::Escape),
                        "Shift and Tab" => stage.tab_back(),
                        "the application" => open.set(false),
                        "a press beside it" => stage.click(pos2(120.0, 550.0)),
                        _ => stage.click(stage.seen("b3.control").expect("a piece").center()),
                    }
                    stage.rest();
                    assert!(!open.get(), "{about}");
                    assert_eq!(stage.focus().as_deref(), Some("b3.control"), "{about}");
                    if way == "its trigger" {
                        assert_eq!(places(&stage), last, "{about}: a third press finds it again");
                    } else {
                        assert_whole(&stage, "b3", &about);
                    }
                }
            }
        }
    }
}

/// How far the page is scrolled to the side does not hang on what has the focus in a group that is in sight.
#[test]
fn a_page_that_shows_the_whole_group_never_scrolls_for_it() {
    for passes in [2, 1] {
        for room in [160.0, 164.0, 180.0] {
            for from in [0.0, 60.0] {
                for before in [0, 3, 6] {
                    for zoom in [1.0, 1.5] {
                        let page = Page::new(160.0, before);
                        let mut stage = Stage::open(|ui| on_a_wide_page(ui, &page, room, from));
                        stage.draws_at_most(passes);
                        stage.ctx.set_zoom_factor(zoom);
                        stage.rest();
                        // The application itself has scrolled there.
                        stage.point(stage.part("frame").center());
                        stage.frame(16.0, vec![wheel(from)]);
                        stage.wait(300.0);
                        let frame = stage.part("frame");
                        assert_near(frame.left(), LEFT, 0.5);
                        let mut order = NAMES.to_vec();
                        order.insert(before, "input");
                        let about =
                            format!("{passes} passes, {room} wide, from {from}, {before} before, {zoom}");
                        for name in order.iter().chain(order.iter().rev()) {
                            stage.frame(16.0, vec![by_screen_reader(Action::Focus, name)]);
                            stage.rest();
                            assert_eq!(stage.focus(), Some(control(name)), "{about}");
                            assert_eq!(stage.part("frame"), frame, "{about}: a screen reader at {name}");
                        }
                        stage.frame(16.0, vec![by_screen_reader(Action::Focus, order[0])]);
                        for name in &order[1..] {
                            stage.key(Key::Tab);
                            assert_eq!(stage.focus(), Some(control(name)), "{about}");
                            assert_eq!(stage.part("frame"), frame, "{about}: Tab to {name}");
                        }
                        for name in order.iter().rev().skip(1) {
                            stage.tab_back();
                            assert_eq!(stage.focus(), Some(control(name)), "{about}");
                            assert_eq!(stage.part("frame"), frame, "{about}: back to {name}");
                        }
                        // egui itself asks for the caret with each letter and each step of it.
                        stage.frame(16.0, vec![by_screen_reader(Action::Focus, "input")]);
                        for event in [
                            Event::Text("x".to_owned()),
                            key_event(Key::Home, true, false),
                            key_event(Key::End, true, false),
                        ] {
                            stage.frame(16.0, vec![event]);
                            stage.rest();
                            assert_eq!(stage.part("frame"), frame, "{about}: at the caret");
                        }
                    }
                }
            }
        }
    }
}

fn wheel(by: f32) -> Event {
    Event::MouseWheel {
        unit: egui::MouseWheelUnit::Point,
        delta: vec2(-by, 0.0),
        phase: TouchPhase::Move,
        source: egui::MouseWheelSource::Unknown,
        modifiers: egui::Modifiers::NONE,
    }
}

/// The group stands `from` behind the left edge of a page of 1200, of which `room` is seen.
fn on_a_wide_page(ui: &mut Ui, page: &Page, room: f32, from: f32) {
    let place = Rect::from_min_size(pos2(LEFT, TOP), vec2(room, 60.0));
    ui.scope_builder(UiBuilder::new().max_rect(place), |ui| {
        ScrollArea::horizontal().animated(false).show(ui, |ui| {
            let (_, all) = ui.allocate_space(vec2(1200.0, 40.0));
            let place = Rect::from_min_size(all.min + vec2(from, 0.0), vec2(page.width.get(), 40.0));
            ui.scope_builder(UiBuilder::new().max_rect(place), |ui| page.group(ui));
        });
    });
}

/// Where the group itself is out of sight, the page still brings it there.
#[test]
fn a_page_that_does_not_show_the_group_scrolls_to_what_has_the_focus() {
    for passes in [2, 1] {
        for room in [100.0, 180.0] {
            for before in [0, 3, 6] {
                let page = Page::new(160.0, before);
                let mut stage = Stage::open(|ui| on_a_wide_page(ui, &page, room, 500.0));
                stage.draws_at_most(passes);
                stage.rest();
                let mut order = NAMES.to_vec();
                order.insert(before, "input");
                for name in order.iter().chain(order.iter().rev()) {
                    stage.frame(16.0, vec![by_screen_reader(Action::Focus, name)]);
                    stage.rest();
                    let about = format!("{passes} passes, {room} wide, {before} before, {name}");
                    let window = Rangef::new(LEFT, LEFT + room);
                    let place = stage.part(&control(name)).x_range();
                    assert!(
                        window.contains(place.min) && window.contains(place.max),
                        "{about}: {place:?}"
                    );
                    let frame = stage.part("frame").x_range();
                    assert!(
                        frame.contains(place.min) && frame.contains(place.max),
                        "{about}: {place:?}"
                    );
                }
            }
        }
    }
}

/// The page stands behind the group, so what is asked for comes in from the other side.
#[test]
fn a_page_that_has_passed_the_group_scrolls_back_to_what_has_the_focus() {
    for passes in [2, 1] {
        for before in [0, 3, 6] {
            for name in ["b0", "b3", "b5", "input"] {
                let page = Page::new(160.0, before);
                let mut stage = Stage::open(|ui| on_a_wide_page(ui, &page, 100.0, 100.0));
                stage.draws_at_most(passes);
                stage.point(pos2(LEFT + 50.0, TOP + 20.0));
                stage.frame(16.0, vec![wheel(900.0)]);
                stage.wait(300.0);
                let about = format!("{passes} passes, {before} before, {name}");
                assert!(stage.part("frame").right() < LEFT, "{about}");
                stage.frame(16.0, vec![by_screen_reader(Action::Focus, name)]);
                stage.rest();
                let window = Rangef::new(LEFT, LEFT + 100.0);
                let place = stage.part(&control(name)).x_range();
                assert!(
                    window.contains(place.min) && window.contains(place.max),
                    "{about}: {place:?}"
                );
            }
        }
    }
}

/// What the application has asked for before the group is drawn is none of its business.
#[test]
fn a_page_that_is_asked_for_another_place_goes_there() {
    for passes in [2, 1] {
        let (page, asks) = (Page::new(160.0, 0), Cell::new(false));
        let mut stage = Stage::open(|ui| {
            let place = Rect::from_min_size(pos2(LEFT, TOP), vec2(200.0, 60.0));
            ui.scope_builder(UiBuilder::new().max_rect(place), |ui| {
                ScrollArea::horizontal().animated(false).show(ui, |ui| {
                    let (_, all) = ui.allocate_space(vec2(1200.0, 40.0));
                    if asks.take() {
                        let far = Rect::from_min_size(all.min + vec2(900.0, 0.0), vec2(50.0, 40.0));
                        ui.scroll_to_rect(far, None);
                    }
                    let place = Rect::from_min_size(all.min, vec2(160.0, 40.0));
                    ui.scope_builder(UiBuilder::new().max_rect(place), |ui| page.group(ui));
                });
            });
        });
        stage.draws_at_most(passes);
        stage.rest();
        asks.set(true);
        stage.rest();
        assert!(stage.part("frame").left() < LEFT - 700.0, "{passes} passes");
    }
}

/// Of a Button that is wider than the group, the page asks for no more than the group shows.
#[test]
fn a_page_does_not_scroll_for_a_button_that_is_wider_than_the_group() {
    for passes in [2, 1] {
        for (room, beside) in [(64.0, 0.0), (64.0, 30.0), (70.0, 38.0)] {
            let page = Page::new(30.0, 0);
            let mut stage = Stage::open(|ui| on_a_wide_page(ui, &page, room, 60.0));
            stage.draws_at_most(passes);
            stage.point(pos2(LEFT + 15.0, TOP + 20.0));
            stage.frame(16.0, vec![wheel(60.0 - beside)]);
            stage.wait(300.0);
            let frame = stage.part("frame");
            assert_near(frame.left(), LEFT + beside, 0.5);
            for name in NAMES {
                stage.frame(16.0, vec![by_screen_reader(Action::Focus, name)]);
                stage.rest();
                assert_eq!(stage.focus(), Some(control(name)));
                assert_eq!(stage.part("frame"), frame, "{passes} passes, {room} wide, {name}");
            }
        }
    }
}

/// The user has pressed the Label and not the Button, so there is nothing that the next press has to find again.
#[test]
fn a_press_on_the_label_of_a_cut_button_brings_it_into_sight() {
    for passes in [2, 1] {
        let page = Page::new(160.0, 0);
        let mut stage = Stage::open(|ui| {
            page.show(ui);
            let place = Rect::from_min_size(pos2(LEFT, 300.0), vec2(100.0, 30.0));
            ui.scope_builder(UiBuilder::new().max_rect(place), |ui| {
                Label::new("Look").control(Id::unique("b3")).show(ui);
            });
        });
        stage.draws_at_most(passes);
        stage.rest();
        assert_eq!(cut_ones(&stage)[0].0, "b3");
        let texts = stage.texts().into_iter();
        let mut label = texts
            .filter(|text| text.text == "Look")
            .map(|text| text.rect.center());
        stage.click(label.next_back().unwrap_or_default());
        stage.rest();
        assert_eq!(stage.focus().as_deref(), Some("b3.control"), "{passes} passes");
        assert_whole(&stage, "b3", &format!("{passes} passes"));
    }
}

/// The line around the frame is seen too, as with an Input that stands alone.
#[test]
fn a_page_that_scrolls_down_to_the_group_shows_its_focus_line() {
    for passes in [2, 1] {
        let page = Page::new(300.0, 0);
        let mut stage = Stage::open(|ui| {
            let place = Rect::from_min_size(pos2(LEFT, TOP), vec2(400.0, 100.0));
            ui.scope_builder(UiBuilder::new().max_rect(place), |ui| {
                ui.spacing_mut().item_spacing.y = 0.0;
                ScrollArea::vertical().animated(false).show(ui, |ui| {
                    ui.allocate_space(vec2(100.0, 300.0));
                    ui.allocate_ui(vec2(300.0, 40.0), |ui| page.group(ui));
                    ui.allocate_space(vec2(100.0, 300.0));
                });
            });
        });
        stage.draws_at_most(passes);
        stage.rest();
        stage.frame(16.0, vec![by_screen_reader(Action::Focus, "input")]);
        stage.rest();
        let frame = stage.part("frame");
        assert!(
            frame.bottom() + NEAR <= TOP + 100.0 + 0.01,
            "{passes} passes: {frame}"
        );
    }
}

/// Tab finds it where one sees it (F1), and a screen reader finds it too, also where nothing of the room is left for it.
#[test]
fn an_input_without_any_room_keeps_its_place_in_the_order_and_its_node() {
    for passes in [2, 1] {
        for width in [120.0, 60.0] {
            for before in [0, 3, 6] {
                let page = Page::new(width, before);
                let mut stage = page.stage(passes);
                let mut order = NAMES.to_vec();
                order.insert(before, "input");
                order.insert(0, "before");
                order.push("behind");
                let about = format!("{passes} passes, {width}, {before} before");
                for name in &order {
                    stage.key(Key::Tab);
                    assert_eq!(stage.focus(), Some(control(name)), "{about}");
                }
                for name in order.iter().rev().skip(1) {
                    stage.tab_back();
                    assert_eq!(stage.focus(), Some(control(name)), "{about}: back");
                }
                let node = stage.node_of("input.control");
                assert_eq!(
                    (node.role(), node.label()),
                    (Role::TextInput, Some("Limit")),
                    "{about}"
                );
                assert!(!node.is_hidden() && !node.is_disabled(), "{about}");
                // One comes by it in its place.
                let read: Vec<_> = stage.read().into_iter().map(|(_, name)| name).collect();
                let wanted: Vec<_> = order
                    .iter()
                    .map(|name| if *name == "input" { "Limit" } else { name })
                    .collect();
                assert_eq!(read, wanted, "{about}");
                stage.frame(16.0, vec![by_screen_reader(Action::Focus, "input")]);
                stage.rest();
                assert_eq!(stage.focus().as_deref(), Some("input.control"), "{about}");
            }
        }
    }
}
