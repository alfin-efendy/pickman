//! Input: what a case of its contract cannot say.

use std::cell::{Cell, RefCell};

use egui::accesskit::{ActionRequest, Invalid, Role, TreeId};
use egui::style::{Spacing, TextStyle as Named};
use egui::{
    Color32, Event, FontId, Id, ImeEvent, Key, Modifiers, Stroke, Style, Ui, UiBuilder, Visuals, pos2, vec2,
};
use pickman_egui::shared::{FieldScope, InputGroupScope, InputInGroup, use_as};
use pickman_egui::theme::color32;
use pickman_egui::{Input, InputEvent, InputKind, Label, Mode, MotionPreference, Theme};
use pickman_tokens::{Color, Colors, Opacity};

use crate::stage::{Seen, SeenLine, Stage, assert_near, button, key_event, light};

const LIGHT: Colors = Colors::LIGHT;

/// The value that an application holds, and what the Input has fired.
#[derive(Default)]
struct Name {
    value: RefCell<String>,
    events: RefCell<Vec<InputEvent>>,
}

impl Name {
    fn new(value: &str) -> Self {
        Self {
            value: RefCell::new(value.to_owned()),
            ..Self::default()
        }
    }

    fn show(&self, ui: &mut Ui, options: impl FnOnce(Input<'_>) -> Input<'_>) {
        let mut value = self.value.borrow_mut();
        let answer = options(Input::new(&mut value).label("Name")).show(ui);
        self.events.borrow_mut().extend(answer.events);
    }

    fn value(&self) -> String {
        self.value.borrow().clone()
    }

    fn take_events(&self) -> Vec<InputEvent> {
        self.events.take()
    }
}

fn changed(value: &str) -> InputEvent {
    InputEvent::ValueChange(value.to_owned())
}

fn write(stage: &mut Stage<'_>, text: &str) {
    for letter in text.chars() {
        stage.frame(0.0, vec![Event::Text(letter.to_string())]);
    }
}

fn with(key: Key, modifiers: Modifiers) -> Event {
    Event::Key {
        key,
        physical_key: None,
        pressed: true,
        repeat: false,
        modifiers,
    }
}

/// The line inside the edge of the control.
#[track_caller]
fn line(stage: &Stage<'_>) -> Seen {
    let control = stage.part("control");
    let mut rects = stage.rects().into_iter();
    let line = rects.find(|seen| seen.line.width > 0.0 && seen.rect == control);
    line.unwrap_or_else(|| panic!("the control has no line: {:?}", stage.rects()))
}

/// The line around it, which reaches 2 out of it.
fn ring(stage: &Stage<'_>) -> Option<Seen> {
    let around = stage.part("control").expand(2.0);
    let mut rects = stage.rects().into_iter();
    rects.find(|seen| seen.rect == around)
}

fn caret(stage: &Stage<'_>) -> Option<SeenLine> {
    let mut lines = stage.lines().into_iter();
    lines.find(|line| line.width > 0.0)
}

fn stroke(width: f32, color: Color) -> Stroke {
    Stroke::new(width, color32(color))
}

// Its look

#[test]
fn it_is_as_high_as_its_token_and_as_wide_as_its_parent() {
    let name = Name::new("Alfina");
    let stage = Stage::open(|ui| name.show(ui, |input| input));
    let control = stage.part("control");
    assert_eq!(control.size(), vec2(600.0, 40.0));
    assert_eq!(line(&stage).radius, 20.0);
    let text = stage.text();
    assert_eq!(text.text, "Alfina");
    assert_eq!(text.color, color32(LIGHT.foreground));
    assert_eq!(text.rect.left(), control.left() + 16.0);
    assert_eq!(text.rect.height(), 20.0);
    assert_near(text.rect.center().y, control.center().y, 0.01);
}

#[test]
fn where_the_parent_sets_no_limit_it_has_a_width_of_its_own() {
    let name = Name::default();
    let stage = Stage::open(|ui| {
        let endless = egui::Rect::from_min_size(ui.max_rect().min, vec2(f32::INFINITY, 100.0));
        ui.scope_builder(UiBuilder::new().max_rect(endless), |ui| {
            name.show(ui, |input| input);
        });
    });
    assert_eq!(stage.part("control").width(), 208.0);
}

#[test]
fn the_five_states_have_the_line_and_the_ring_of_the_contract() {
    let name = Name::new("Alfina");
    let invalid = Cell::new(false);
    let mut stage = Stage::open(|ui| name.show(ui, |input| input.invalid(invalid.get())));
    let at = stage.part("control").center();
    let settled = |stage: &mut Stage<'_>| {
        stage.wait(500.0);
        (line(stage).line, ring(stage).map(|ring| ring.line))
    };
    let tint = Some(stroke(2.0, LIGHT.destructive_tint_hover));

    assert_eq!(settled(&mut stage), (stroke(1.0, LIGHT.border), None), "at rest");
    stage.point(at);
    let hover = (stroke(1.0, LIGHT.border_strong), None);
    assert_eq!(settled(&mut stage), hover, "under the pointer");
    stage.click(at);
    let focus = (stroke(2.0, LIGHT.ring), None);
    assert_eq!(settled(&mut stage), focus, "with the focus, after a click");
    invalid.set(true);
    let both = (stroke(2.0, LIGHT.destructive_outline), tint);
    assert_eq!(settled(&mut stage), both, "with the focus and an error");
    stage.click(pos2(20.0, 20.0));
    let error = (stroke(1.0, LIGHT.destructive_outline), tint);
    assert_eq!(settled(&mut stage), error, "with an error");
}

#[test]
fn tab_brings_the_same_focus_line_as_a_click() {
    let name = Name::default();
    let mut stage = Stage::open(|ui| name.show(ui, |input| input));
    stage.key(Key::Tab);
    assert_eq!(stage.focus().as_deref(), Some("control"));
    stage.wait(200.0);
    assert_eq!(line(&stage).line, stroke(2.0, LIGHT.ring));
}

#[test]
fn a_press_shows_the_focus_line_and_the_caret_in_its_own_frame() {
    let name = Name::new("Alfina");
    let mut stage = Stage::open(|ui| name.show(ui, |input| input));
    let at = stage.part("control").center();
    stage.point(at);
    assert_eq!(line(&stage).line.width, 1.0);
    assert!(caret(&stage).is_none());
    stage.frame(0.0, vec![button(at, true)]);
    assert_eq!(line(&stage).line.width, 2.0);
    assert!(caret(&stage).is_some());
}

#[test]
fn a_press_in_the_padding_brings_the_caret_too() {
    let name = Name::new("Alfina");
    let mut stage = Stage::open(|ui| name.show(ui, |input| input));
    let control = stage.part("control");
    stage.click(control.left_center() + vec2(4.0, 0.0));
    write(&mut stage, "x");
    assert_eq!(name.value(), "xAlfina");
    stage.click(control.right_bottom() - vec2(10.0, 2.0));
    write(&mut stage, "y");
    assert_eq!(name.value(), "xAlfinay");
}

#[test]
fn a_finger_shows_no_hover() {
    let name = Name::default();
    let mut stage = Stage::open(|ui| name.show(ui, |input| input));
    let at = stage.part("control").center();
    let touch = Event::Touch {
        device_id: egui::TouchDeviceId(0),
        id: egui::TouchId(0),
        phase: egui::TouchPhase::Start,
        pos: at,
        force: None,
    };
    stage.frame(0.0, vec![touch, Event::PointerMoved(at)]);
    stage.wait(200.0);
    assert_eq!(line(&stage).line, stroke(1.0, LIGHT.border));
}

#[test]
fn the_placeholder_shows_as_long_as_the_text_is_empty() {
    let name = Name::default();
    let mut stage = Stage::open(|ui| name.show(ui, |input| input.placeholder("#0285f7")));
    let shown = |stage: &Stage<'_>| {
        let texts = stage.texts().into_iter();
        let texts: Vec<_> = texts.filter(|text| !text.text.is_empty()).collect();
        texts
            .into_iter()
            .map(|text| (text.text, text.color))
            .collect::<Vec<_>>()
    };
    let placeholder = vec![("#0285f7".to_owned(), color32(LIGHT.muted_foreground))];
    assert_eq!(shown(&stage), placeholder);
    let left = stage.part("placeholder").left();
    assert_eq!(left, stage.part("control").left() + 16.0);
    stage.key(Key::Tab);
    assert_eq!(shown(&stage), placeholder, "also with the focus");
    // In the frame of the first letter, only that one is there.
    stage.frame(0.0, vec![Event::Text("k".to_owned())]);
    assert_eq!(shown(&stage), [("k".to_owned(), color32(LIGHT.foreground))]);
}

#[test]
fn a_long_text_is_cut_by_the_padding_and_follows_the_caret() {
    let name = Name::new(&"cargo test --workspace ".repeat(10));
    let mut stage = Stage::open(|ui| {
        ui.set_max_width(200.0);
        name.show(ui, |input| input);
    });
    let control = stage.part("control");
    let text = stage.text();
    assert_eq!(text.rect.left(), control.left() + 16.0);
    // egui lets the caret stand one point beside it.
    assert!(text.shown.right() <= control.right() - 15.0, "{}", text.shown);
    stage.click(control.center());
    stage.key(Key::End);
    let text = stage.text();
    assert_near(text.rect.right(), control.right() - 16.0, 1.0);
    assert!(text.shown.left() >= control.left() + 15.0, "{}", text.shown);
}

#[test]
fn disabled_it_is_dimmed_once_and_not_again_in_a_field() {
    for in_a_field in [false, true] {
        let name = Name::new("Alfina");
        let stage = Stage::open(|ui| {
            let scope = FieldScope {
                disabled: in_a_field,
                ..FieldScope::default()
            };
            scope.show(ui, |ui| name.show(ui, |input| input.disabled(true)));
        });
        // A Field dims all that stands in it.
        let share = if in_a_field { 1.0 } else { Opacity::BASE.disabled };
        let dimmed = |color: Color| color32(color).gamma_multiply(share);
        assert_eq!(line(&stage).line.color, dimmed(LIGHT.border));
        assert_eq!(stage.text().color, dimmed(LIGHT.foreground));
    }
}

// The error

/// An Input with an error of its own and one of a Field.
struct Limit {
    name: Name,
    invalid: Cell<bool>,
    error: RefCell<Option<String>>,
}

impl Limit {
    fn new(invalid: bool) -> Self {
        Self {
            name: Name::new("-5"),
            invalid: Cell::new(invalid),
            error: RefCell::new(None),
        }
    }

    fn show(&self, ui: &mut Ui) {
        let scope = FieldScope {
            error: self.error.borrow().clone(),
            ..FieldScope::default()
        };
        scope.show(ui, |ui| {
            self.name.show(ui, |input| input.invalid(self.invalid.get()));
        });
    }
}

/// How far the frame, the ring and the text are beside their place, which has to be the same for all.
#[track_caller]
fn way(stage: &Stage<'_>) -> f32 {
    let control = stage.part("control");
    let lines: Vec<_> = stage
        .rects()
        .into_iter()
        .filter(|seen| seen.line.width > 0.0)
        .collect();
    let way = lines[0].rect.center().x - control.center().x;
    for seen in lines {
        assert_near(seen.rect.center().x - control.center().x, way, 0.01);
    }
    assert_near(stage.text().rect.left() - control.left() - 16.0, way, 0.01);
    way
}

const PLACES: [f32; 7] = [0.0, -6.0, 6.0, -4.0, 4.0, -2.0, 0.0];

#[test]
fn an_error_that_appears_moves_it_through_seven_places() {
    let limit = Limit::new(false);
    let mut stage = Stage::open(|ui| limit.show(ui));
    limit.invalid.set(true);
    stage.frame(0.0, Vec::new());
    assert_eq!(way(&stage), PLACES[0]);
    for (index, place) in PLACES.into_iter().enumerate().skip(1) {
        stage.frame(37.5, Vec::new());
        assert_near(way(&stage), f32::midpoint(PLACES[index - 1], place), 0.05);
        stage.frame(37.5, Vec::new());
        assert_near(way(&stage), place, 0.05);
    }
    stage.wait(200.0);
    assert_eq!(way(&stage), 0.0);
    assert!(stage.is_at_rest());
}

#[test]
fn another_text_of_the_same_error_and_the_other_kind_of_error_do_not_move_it_again() {
    let limit = Limit::new(false);
    let mut stage = Stage::open(|ui| limit.show(ui));
    *limit.error.borrow_mut() = Some("Enter an amount.".to_owned());
    stage.frame(0.0, Vec::new());
    stage.frame(75.0, Vec::new());
    assert_near(way(&stage), -6.0, 0.05);
    stage.wait(500.0);
    *limit.error.borrow_mut() = Some("Enter an amount of 0 or more.".to_owned());
    stage.frame(0.0, Vec::new());
    stage.frame(75.0, Vec::new());
    assert_eq!(way(&stage), 0.0);
    // `invalid` takes over from the Field without a moment between them.
    limit.invalid.set(true);
    *limit.error.borrow_mut() = None;
    stage.frame(0.0, Vec::new());
    stage.frame(75.0, Vec::new());
    assert_eq!(way(&stage), 0.0);
}

#[test]
fn an_error_that_is_there_from_the_start_stands_still() {
    let limit = Limit::new(true);
    let mut stage = Stage::open(|ui| limit.show(ui));
    for _ in 0..10 {
        stage.frame(30.0, Vec::new());
        assert_eq!(way(&stage), 0.0);
    }
}

#[test]
fn an_error_that_comes_back_moves_it_from_the_beginning_also_while_it_still_moves() {
    let limit = Limit::new(false);
    let mut stage = Stage::open(|ui| limit.show(ui));
    limit.invalid.set(true);
    stage.frame(0.0, Vec::new());
    stage.frame(150.0, Vec::new());
    assert_near(way(&stage), 6.0, 0.05);
    limit.invalid.set(false);
    stage.frame(0.0, Vec::new());
    limit.invalid.set(true);
    stage.frame(0.0, Vec::new());
    assert_eq!(way(&stage), 0.0);
    stage.frame(75.0, Vec::new());
    assert_near(way(&stage), -6.0, 0.05);
}

#[test]
fn under_reduced_motion_it_stands_still_and_its_colours_still_fade() {
    let limit = Limit::new(false);
    let theme = Theme {
        motion: MotionPreference::Reduced,
        ..light()
    };
    let mut stage = Stage::with(&theme, |ui| limit.show(ui));
    limit.invalid.set(true);
    stage.frame(0.0, Vec::new());
    for _ in 0..12 {
        stage.frame(37.5, Vec::new());
        assert_eq!(way(&stage), 0.0);
    }
    assert_eq!(line(&stage).line.color, color32(LIGHT.destructive_outline));
    limit.invalid.set(false);
    stage.frame(0.0, Vec::new());
    stage.frame(40.0, Vec::new());
    let fading = ring(&stage).map(|ring| ring.line.color);
    assert!(fading.is_some_and(|color| color != color32(LIGHT.destructive_tint_hover)));
    stage.wait(200.0);
    assert!(ring(&stage).is_none());
}

// What the user types

#[test]
fn each_change_fires_once() {
    let name = Name::default();
    let mut stage = Stage::open(|ui| name.show(ui, |input| input));
    stage.key(Key::Tab);
    write(&mut stage, "ab");
    assert_eq!(name.take_events(), [changed("a"), changed("ab")]);
    stage.key(Key::Backspace);
    assert_eq!(name.take_events(), [changed("a")]);
    stage.frame(0.0, vec![Event::Paste("bc".to_owned())]);
    stage.rest();
    assert_eq!(name.take_events(), [changed("abc")]);
    // egui goes back to a text that stood there for a second.
    stage.wait(1500.0);
    stage.frame(0.0, vec![with(Key::A, Modifiers::COMMAND)]);
    stage.frame(0.0, vec![Event::Cut]);
    stage.rest();
    assert_eq!(name.take_events(), [changed("")]);
    assert_eq!(stage.copied(), Some("abc"));
    stage.frame(0.0, vec![with(Key::Z, Modifiers::COMMAND)]);
    stage.rest();
    assert_eq!(name.take_events(), [changed("abc")]);
}

#[test]
fn enter_submits_and_keeps_the_focus() {
    let name = Name::default();
    let mut stage = Stage::open(|ui| name.show(ui, |input| input));
    stage.key(Key::Tab);
    stage.frame(
        0.0,
        vec![Event::Text("a".to_owned()), key_event(Key::Enter, true, false)],
    );
    assert_eq!(name.take_events(), [changed("a"), InputEvent::Submit]);
    // One that is held submits once, and one with a modifier is a shortcut of the application.
    stage.frame(0.0, vec![key_event(Key::Enter, true, true)]);
    stage.frame(0.0, vec![with(Key::Enter, Modifiers::COMMAND)]);
    assert_eq!(name.take_events(), []);
    assert_eq!(stage.focus().as_deref(), Some("control"));
}

#[test]
fn escape_and_the_arrows_leave_the_focus_where_it_is() {
    let name = Name::new("ab");
    let mut stage = Stage::open(|ui| name.show(ui, |input| input));
    stage.key(Key::Tab);
    for key in [
        Key::Escape,
        Key::ArrowUp,
        Key::ArrowDown,
        Key::ArrowLeft,
        Key::ArrowRight,
    ] {
        stage.key(key);
        assert_eq!(stage.focus().as_deref(), Some("control"), "{key:?}");
    }
}

fn preedit(text: &str) -> Event {
    let text = text.to_owned();
    Event::Ime(ImeEvent::Preedit {
        text,
        active_range_chars: None,
    })
}

fn commit(text: &str) -> Event {
    Event::Ime(ImeEvent::Commit(text.to_owned()))
}

#[test]
fn an_enter_that_ends_a_composition_submits_nothing() {
    // For egui, a second one that comes before the first was let go is a repeat, which submits nothing anyway.
    let enter = || key_event(Key::Enter, true, false);
    let release = || key_event(Key::Enter, false, false);
    for ends in [
        vec![enter(), commit("に")],
        vec![commit("に"), enter()],
        vec![preedit(""), commit("に"), enter()],
        vec![enter(), preedit(""), commit("に")],
    ] {
        let name = Name::default();
        let mut stage = Stage::open(|ui| name.show(ui, |input| input));
        stage.key(Key::Tab);
        stage.frame(0.0, vec![preedit("n")]);
        stage.frame(0.0, vec![preedit("ni")]);
        assert_eq!(name.take_events(), [changed("n"), changed("ni")]);
        // One that only chooses a word leaves the composition as it is.
        stage.frame(0.0, vec![enter()]);
        stage.frame(0.0, vec![release()]);
        assert_eq!((name.value(), name.take_events()), ("ni".to_owned(), vec![]));
        stage.frame(0.0, ends.clone());
        assert_eq!(name.take_events(), [changed("に")], "{ends:?}");
        assert_eq!(name.value(), "に");
        // While it is held it submits nothing either.
        stage.frame(50.0, vec![enter()]);
        stage.frame(0.0, vec![release()]);
        assert_eq!(name.take_events(), [], "{ends:?}");
        stage.frame(0.0, vec![enter()]);
        stage.frame(50.0, vec![enter()]);
        stage.frame(0.0, vec![release()]);
        assert_eq!(name.take_events(), [InputEvent::Submit], "{ends:?}");
        stage.key(Key::Enter);
        assert_eq!(name.take_events(), [InputEvent::Submit], "{ends:?}");
    }
}

#[test]
fn a_text_that_the_application_sets_during_a_composition_loses_no_letter() {
    let name = Name::default();
    let mut stage = Stage::open(|ui| name.show(ui, |input| input));
    stage.key(Key::Tab);
    stage.frame(0.0, vec![preedit("ni")]);
    *name.value.borrow_mut() = "Alfina".to_owned();
    stage.rest();
    stage.frame(0.0, vec![preedit("に")]);
    stage.frame(0.0, vec![commit("に")]);
    // The next word stands where the caret was, and nothing of the text of the application has gone.
    assert_eq!(name.value(), "Alにfina");
}

#[test]
fn a_pasted_text_has_one_space_for_each_end_of_a_line() {
    let name = Name::default();
    let mut stage = Stage::open(|ui| name.show(ui, |input| input));
    stage.key(Key::Tab);
    stage.frame(0.0, vec![Event::Paste("one\r\ntwo\nthree\rfour".to_owned())]);
    stage.rest();
    assert_eq!(name.value(), "one two three four");
    stage.frame(0.0, vec![commit(" five\nsix")]);
    assert_eq!(name.value(), "one two three four five six");
}

#[test]
fn a_value_that_the_application_sets_is_shown_and_fires_nothing() {
    let name = Name::new("Alfina");
    let mut stage = Stage::open(|ui| name.show(ui, |input| input));
    stage.key(Key::Tab);
    for _ in 0..3 {
        stage.key(Key::ArrowLeft);
    }
    *name.value.borrow_mut() = "Kusumawardhani".to_owned();
    stage.frame(0.0, Vec::new());
    assert_eq!(stage.text().text, "Kusumawardhani");
    assert_eq!(name.take_events(), []);
    // The caret stays behind the third letter.
    write(&mut stage, "-");
    assert_eq!(name.value(), "Kus-umawardhani");
    // In a shorter text, it stands at the end.
    *name.value.borrow_mut() = "Al".to_owned();
    stage.rest();
    write(&mut stage, "-");
    assert_eq!(name.value(), "Al-");
    assert_eq!(name.take_events(), [changed("Kus-umawardhani"), changed("Al-")]);
}

#[test]
fn read_only_the_text_is_selected_and_copied_and_nothing_changes() {
    let name = Name::new("hk-7f2c");
    let mut stage = Stage::open(|ui| name.show(ui, |input| input.read_only(true)));
    stage.key(Key::Tab);
    stage.key(Key::Home);
    stage.key(Key::ArrowRight);
    // Each of these would change an Input, and then the caret would stand elsewhere too.
    for event in [
        Event::Text("x".to_owned()),
        Event::Paste("y".to_owned()),
        key_event(Key::Delete, true, false),
        key_event(Key::Backspace, true, false),
        key_event(Key::Enter, true, false),
        preedit("n"),
        with(Key::Z, Modifiers::COMMAND),
    ] {
        stage.frame(0.0, vec![event]);
        stage.rest();
    }
    stage.frame(0.0, vec![with(Key::End, Modifiers::SHIFT)]);
    stage.frame(0.0, vec![Event::Copy]);
    assert_eq!(stage.copied(), Some("k-7f2c"));
    stage.frame(0.0, vec![Event::Cut]);
    stage.rest();
    assert_eq!(name.value(), "hk-7f2c");
    assert_eq!(name.take_events(), []);
    assert_eq!(stage.focus().as_deref(), Some("control"));
    assert!(stage.node_of("control").is_read_only());
    assert_eq!(line(&stage).line.width, 2.0);
    // Only the caret asks for a frame.
    stage.wait(300.0);
    assert!(stage.is_at_rest() && stage.next_frame().is_some());
}

#[test]
fn the_events_that_it_does_not_take_stay_there_for_the_application() {
    let name = Name::new("hk-7f2c");
    let seen = Cell::new(false);
    let mut stage = Stage::open(|ui| {
        name.show(ui, |input| input.read_only(true));
        seen.set(seen.get() || ui.input(|input| input.key_pressed(Key::Delete)));
        assert!(
            !ui.input(|input| input.key_pressed(Key::Delete)) || ui.input(|input| input.events.len() == 1)
        );
    });
    stage.key(Key::Tab);
    stage.key(Key::Delete);
    assert!(seen.get());
}

#[test]
fn a_disabled_input_takes_no_focus_by_any_way() {
    let name = Name::new("Alfina");
    let (disabled, id) = (Cell::new(false), Id::unique("name"));
    let mut stage = Stage::open(|ui| {
        name.show(ui, |input| input.disabled(disabled.get()).id(id));
        use_as(ui, "label", |ui| Label::new("Name").control(id).show(ui));
    });
    let at = stage.part("control").center();
    stage.click(at);
    assert_eq!(stage.focused(), Some(id));
    // Also when it had the focus before.
    disabled.set(true);
    stage.frame(0.0, vec![Event::Text("x".to_owned())]);
    assert_eq!(stage.focused(), None);
    assert!(caret(&stage).is_none());
    assert_eq!(name.value(), "Alfina");
    let by_reader = Event::AccessKitActionRequest(ActionRequest {
        action: egui::accesskit::Action::Focus,
        target_tree: TreeId::ROOT,
        target_node: id.accesskit_id(),
        data: None,
    });
    for (way, event) in [
        ("a press", button(at, true)),
        ("a key", key_event(Key::Tab, true, false)),
        ("a screen reader", by_reader),
    ] {
        stage.frame(0.0, vec![event]);
        assert!(caret(&stage).is_none(), "{way}");
        assert_eq!(line(&stage).line.width, 1.0, "{way}");
        stage.rest();
        assert_eq!(stage.focused(), None, "{way}");
    }
    stage.click(stage.part("label.text").center());
    stage.frame(0.0, Vec::new());
    assert!(caret(&stage).is_none(), "a Label");
    assert_eq!(stage.focused(), None, "a Label");
    assert!(stage.node_of("control").is_disabled());
}

#[test]
fn a_press_on_its_label_puts_the_caret_at_the_end() {
    let name = Name::new("Alfina");
    let id = Id::unique("name");
    let mut stage = Stage::open(|ui| {
        name.show(ui, |input| input.id(id));
        use_as(ui, "label", |ui| Label::new("Name").control(id).show(ui));
    });
    stage.click(stage.part("label.text").center());
    stage.frame(0.0, Vec::new());
    assert!(caret(&stage).is_some());
    assert_eq!(line(&stage).line.width, 2.0);
    write(&mut stage, "!");
    assert_eq!(name.value(), "Alfina!");
}

// The caret

#[test]
fn the_caret_begins_with_the_focus_blinks_and_asks_only_for_its_own_frames() {
    let name = Name::new("Alfina");
    let mut stage = Stage::open(|ui| name.show(ui, |input| input));
    // By the clock of the window, that of egui would be away now.
    stage.wait(700.0);
    stage.key(Key::Tab);
    let there = caret(&stage).unwrap_or_else(|| panic!("there is no caret"));
    assert_eq!((there.width, there.color), (1.0, color32(LIGHT.foreground)));
    stage.wait(400.0);
    assert!(stage.is_at_rest(), "only the caret still asks");
    assert!(caret(&stage).is_some());
    let next = stage.next_frame().unwrap_or_default();
    assert!((90.0..=101.0).contains(&next), "{next}");
    stage.frame(next, Vec::new());
    assert!(caret(&stage).is_none(), "it is away after half a second");
    let next = stage.next_frame().unwrap_or_default();
    assert_near(next as f32, 500.0, 1.0);
    stage.frame(100.0, vec![key_event(Key::ArrowLeft, true, false)]);
    assert!(caret(&stage).is_some(), "a key brings it back at once");
}

#[test]
fn the_caret_does_not_blink_where_the_application_has_switched_that_off() {
    let name = Name::default();
    let mut stage = Stage::open(|ui| {
        ui.visuals_mut().text_cursor.blink = false;
        name.show(ui, |input| input);
    });
    stage.key(Key::Tab);
    stage.wait(700.0);
    assert!(caret(&stage).is_some());
    assert_eq!(stage.next_frame(), None);
}

#[test]
fn in_a_window_that_the_user_has_left_there_is_no_caret_and_nothing_asks() {
    let name = Name::default();
    let mut stage = Stage::open(|ui| name.show(ui, |input| input));
    stage.key(Key::Tab);
    stage.activate(false);
    stage.wait(200.0);
    assert!(caret(&stage).is_none());
    assert_eq!(stage.next_frame(), None);
}

// For screen readers

#[test]
fn a_password_shows_dots_and_is_announced_without_its_text() {
    let name = Name::new("secret");
    let mut stage = Stage::open(|ui| name.show(ui, |input| input.kind(InputKind::Password)));
    assert_eq!(stage.text().text, "••••••");
    let node = stage.node_of("control");
    assert_eq!(node.role(), Role::PasswordInput);
    assert!(!node.value().unwrap_or_default().contains("secret"));
    stage.key(Key::Tab);
    write(&mut stage, "s");
    assert_eq!(name.value(), "secrets");
    assert_eq!(stage.text().text, "•••••••");
    for run in stage.nodes(Role::TextRun) {
        assert!(!run.value().unwrap_or_default().contains('s'), "{run:?}");
    }
    stage.frame(0.0, vec![with(Key::A, Modifiers::COMMAND)]);
    stage.frame(0.0, vec![Event::Copy]);
    assert_eq!(stage.copied(), None);
}

#[test]
fn it_takes_the_label_the_error_and_the_states_of_a_field() {
    let name = Name::new("Alfina");
    let disabled = Cell::new(false);
    let mut stage = Stage::open(|ui| {
        let scope = FieldScope {
            label: Some("Full name".to_owned()),
            description: Some("Shown to the agent.".to_owned()),
            error: Some("Enter a name.".to_owned()),
            required: true,
            disabled: disabled.get(),
        };
        scope.show(ui, |ui| name.show(ui, |input| input.placeholder("Alfina")));
    });
    let node = stage.node_of("control");
    assert_eq!(node.role(), Role::TextInput);
    assert_eq!(node.label(), Some("Full name"));
    assert_eq!(node.description(), Some("Enter a name."));
    assert_eq!(node.placeholder(), Some("Alfina"));
    assert_eq!(node.value(), Some("Alfina"));
    assert_eq!(node.invalid(), Some(Invalid::True));
    assert!(node.is_required() && !node.is_disabled());
    assert_eq!(line(&stage).line.color, color32(LIGHT.destructive_outline));
    assert!(ring(&stage).is_some());
    disabled.set(true);
    stage.key(Key::Tab);
    assert_eq!(stage.focused(), None);
    assert!(stage.node_of("control").is_disabled());
}

#[test]
fn without_an_error_it_is_not_announced_as_invalid() {
    let name = Name::default();
    let stage = Stage::open(|ui| name.show(ui, |input| input));
    let node = stage.node_of("control");
    assert_eq!((node.label(), node.invalid()), (Some("Name"), None));
    assert!(!node.is_required() && !node.is_read_only());
}

// In an Input Group

/// Every rectangle that is seen.
fn drawn(stage: &Stage<'_>) -> Vec<Seen> {
    let rects = stage.rects().into_iter();
    let is_seen = |seen: &Seen| seen.fill != Color32::TRANSPARENT || seen.line.width > 0.0;
    rects.filter(is_seen).collect()
}

#[test]
fn in_an_input_group_it_leaves_the_frame_to_the_group_and_tells_it_its_states() {
    let name = Name::new("25.00");
    let (invalid, disabled) = (Cell::new(false), Cell::new(false));
    let said = Cell::new(None);
    let id = Id::unique("limit");
    let mut stage = Stage::open(|ui| {
        let group = InputGroupScope::new(Some("$ per day".to_owned()));
        assert_eq!(group.said(), None);
        let field = FieldScope {
            description: Some("Sessions stop at this amount.".to_owned()),
            disabled: disabled.get(),
            ..FieldScope::default()
        };
        field.show(ui, |ui| {
            group.show(ui, |ui| {
                name.show(ui, |input| input.id(id).invalid(invalid.get()))
            });
        });
        said.set(group.said());
    });
    let at_rest = InputInGroup {
        id,
        focus: false,
        error: false,
        disabled: false,
    };
    assert_eq!(said.get(), Some(at_rest));
    let control = stage.part("control");
    assert_eq!(control.size(), vec2(600.0, 40.0));
    assert_eq!(stage.text().rect.left(), control.left(), "it has no padding");
    assert_eq!(drawn(&stage), []);
    let node = stage.node_of("control");
    assert_eq!(
        node.description(),
        Some("$ per day Sessions stop at this amount.")
    );

    // The group knows the focus in the frame of the press, and the error in the one in which it appears.
    let at = control.center();
    stage.point(at);
    stage.frame(0.0, vec![button(at, true)]);
    assert_eq!(
        said.get(),
        Some(InputInGroup {
            focus: true,
            ..at_rest
        })
    );
    stage.frame(0.0, vec![button(at, false)]);
    invalid.set(true);
    stage.frame(0.0, Vec::new());
    let both = InputInGroup {
        focus: true,
        error: true,
        ..at_rest
    };
    assert_eq!(said.get(), Some(both));
    assert_eq!(stage.node_of("control").invalid(), Some(Invalid::True));
    stage.frame(75.0, Vec::new());
    assert_eq!(stage.text().rect.left(), control.left(), "it does not move");
    assert_eq!(drawn(&stage), []);

    let color = stage.text().color;
    disabled.set(true);
    stage.frame(0.0, Vec::new());
    let off = InputInGroup {
        error: true,
        disabled: true,
        ..at_rest
    };
    assert_eq!(said.get(), Some(off));
    assert_eq!(stage.text().color, color, "it does not dim itself");
}

#[test]
fn an_input_group_does_not_reach_into_a_panel() {
    let is_in_a_group = Cell::new(None);
    Stage::open(|ui| {
        InputGroupScope::default().show(ui, |ui| {
            assert!(InputGroupScope::of(ui).is_some());
            let panel = egui::Area::new(Id::unique("panel"));
            panel.show(ui.ctx(), |ui| {
                is_in_a_group.set(Some(InputGroupScope::of(ui).is_some()))
            });
        });
        assert!(InputGroupScope::of(ui).is_none());
    });
    assert_eq!(is_in_a_group.get(), Some(false));
}

// The style of the application

/// A style in which nothing is as egui has it.
fn loud() -> Style {
    let mut style = Style {
        visuals: Visuals::dark(),
        override_text_style: Some(Named::Heading),
        ..Style::default()
    };
    for font in style.text_styles.values_mut() {
        *font = FontId::monospace(40.0);
    }
    let visuals = &mut style.visuals;
    visuals.override_text_color = Some(Color32::RED);
    visuals.selection.bg_fill = Color32::GREEN;
    visuals.selection.stroke = Stroke::new(5.0, Color32::BLUE);
    visuals.text_cursor.stroke = Stroke::new(9.0, Color32::RED);
    visuals.text_cursor.preview = true;
    visuals.disabled_alpha = 0.1;
    visuals.text_edit_bg_color = Some(Color32::YELLOW);
    for widget in [
        &mut visuals.widgets.inactive,
        &mut visuals.widgets.hovered,
        &mut visuals.widgets.active,
    ] {
        widget.bg_stroke = Stroke::new(7.0, Color32::RED);
        widget.expansion = 11.0;
    }
    style.spacing = Spacing {
        item_spacing: vec2(30.0, 30.0),
        button_padding: vec2(25.0, 25.0),
        interact_size: vec2(90.0, 90.0),
        text_edit_width: 33.0,
        extra_text_line_spacing: 13.0,
        ..Spacing::default()
    };
    style
}

#[test]
fn the_selection_has_the_colour_of_the_kit_and_the_letters_keep_theirs() {
    let theme = Theme {
        primary: Color::new(0x02, 0x85, 0xf7, 0xff).into(),
        ..light()
    };
    let name = Name::new("Alfina");
    let mut stage = Stage::with(&theme, |ui| {
        ui.set_style(loud());
        name.show(ui, |input| input);
    });
    stage.key(Key::Tab);
    stage.frame(0.0, vec![with(Key::A, Modifiers::COMMAND)]);
    let selection = color32(Theme::of(&stage.ctx).colors.selection);
    let galley = stage.text().galley;
    let row = &galley.rows[0].row.visuals;
    let letters = color32(LIGHT.foreground);
    let colors: Vec<_> = row.mesh.vertices.iter().map(|vertex| vertex.color).collect();
    assert!(colors.contains(&selection), "{colors:?}");
    assert!(colors.contains(&letters), "{colors:?}");
    assert!(
        colors.iter().all(|color| [selection, letters].contains(color)),
        "{colors:?}"
    );
}

#[test]
fn nothing_of_the_style_of_the_application_shows_and_nothing_of_it_changes() {
    let seen = |style: Style, is_disabled: bool| {
        let name = Name::new("Alfina");
        let before = style.clone();
        let mut stage = Stage::open(|ui| {
            ui.set_style(style.clone());
            name.show(ui, |input| input.disabled(is_disabled));
            assert_eq!(**ui.style(), before);
        });
        let global = stage.ctx.global_style();
        let at = stage.part("control").center();
        stage.point(at);
        stage.click(at);
        stage.key(Key::ArrowLeft);
        assert_eq!(stage.ctx.global_style(), global);
        let texts: Vec<_> = stage
            .texts()
            .into_iter()
            .map(|text| (text.rect, text.color, text.galley.job.sections[0].format.clone()))
            .collect();
        let lines: Vec<_> = stage
            .lines()
            .into_iter()
            .map(|line| (line.points, line.width, line.color))
            .collect();
        (stage.part("control"), stage.rects(), texts, lines)
    };
    for is_disabled in [false, true] {
        let quiet = seen(Style::default(), is_disabled);
        assert_eq!(seen(loud(), is_disabled), quiet, "disabled: {is_disabled}");
    }
}

#[test]
fn its_colours_follow_the_mode() {
    let name = Name::new("Alfina");
    let mut stage = Stage::open(|ui| name.show(ui, |input| input));
    stage.apply(&Theme {
        mode: Mode::Dark,
        ..Theme::default()
    });
    stage.rest();
    assert_eq!(line(&stage).line.color, color32(Colors::DARK.border));
    assert_eq!(stage.text().color, color32(Colors::DARK.foreground));
}
