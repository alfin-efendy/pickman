//! Checkbox: what a case of its contract cannot say.

use std::cell::{Cell, RefCell};

use egui::accesskit::{Invalid, Role, Toggled};
use egui::{Color32, Event, Key, Ui, vec2};
use pickman_behavior::curve::curve_at;
use pickman_egui::shared::FieldScope;
use pickman_egui::theme::color32;
use pickman_egui::{Checkbox, CheckboxEvent, MotionPreference, Theme};
use pickman_tokens::{Colors, Motion, Opacity};

use crate::stage::{SeenLine, Stage, assert_near, assert_same_place, key_event, light};

const LIGHT: Colors = Colors::LIGHT;
const MOTION: Motion = Motion::BASE;

fn show(ui: &mut Ui, checked: &Cell<bool>) {
    let mut value = checked.get();
    Checkbox::new("Read files", &mut value).show(ui);
    checked.set(value);
}

/// The mark, when there is one.
fn mark(stage: &Stage<'_>) -> Option<SeenLine> {
    let lines = stage.lines();
    assert!(lines.len() <= 1, "one mark: {lines:?}");
    lines.into_iter().next()
}

fn alpha(color: Color32) -> f32 {
    f32::from(color.a()) / 255.0
}

/// How far the curve `out` has come after `ms` of a duration.
fn out(ms: f64, duration: f64) -> f32 {
    curve_at(MOTION.curve_out, ms / duration) as f32
}

/// How long the whole check is on its grid of 12.
fn whole() -> f32 {
    2.5_f32.hypot(2.5) + 4.5_f32.hypot(5.5)
}

#[test]
fn a_checked_box_shows_its_mark_from_the_start() {
    let checked = Cell::new(true);
    let stage = Stage::open(|ui| show(ui, &checked));
    let mark = mark(&stage).unwrap_or_else(|| panic!("there is no mark"));
    assert_eq!(mark.color, color32(LIGHT.primary_on));
    assert_eq!(mark.width, 1.75);
    assert_near(mark.length(), whole(), 0.01);
    let place = stage.part("mark");
    assert_eq!(place.size(), vec2(12.0, 12.0));
    assert_eq!(place.center(), stage.part("square").center());
    assert!(mark.points.iter().all(|point| place.contains(*point)));
    assert!(stage.is_at_rest());
}

#[test]
fn the_mark_enters_and_draws_itself_and_leaves_again() {
    let checked = Cell::new(false);
    let mut stage = Stage::open(|ui| show(ui, &checked));
    assert!(mark(&stage).is_none());
    checked.set(true);
    stage.rest();
    // After 0 ms nothing of it is there, and its place has half of its size.
    assert!(mark(&stage).is_none_or(|mark| mark.color.a() == 0));
    assert_near(stage.part("mark").width(), 6.0, 0.01);

    let mut now = 0.0;
    for ms in [40.0, 100.0, 160.0, 340.0] {
        stage.wait(ms - now);
        now = ms;
        let share = out(ms, 160.0);
        let scale = 0.5 + 0.5 * share;
        assert_near(stage.part("mark").width(), 12.0 * scale, 0.02);
        let length = out(ms - 40.0, 300.0) * whole() * scale;
        match mark(&stage) {
            // It begins to draw itself after 40 ms.
            None => assert_near(length, 0.0, 0.05),
            Some(mark) => {
                assert_near(alpha(mark.color), share, 0.01);
                assert_near(mark.length(), length, 0.05);
                assert_near(mark.width, 1.75 * scale, 0.01);
            }
        }
    }

    checked.set(false);
    stage.rest();
    let mut now = 0.0;
    for ms in [0.0, 40.0, 100.0] {
        stage.wait(ms - now);
        now = ms;
        let share = 1.0 - out(ms, 160.0);
        let scale = 0.5 + 0.5 * share;
        let mark = mark(&stage).unwrap_or_else(|| panic!("it is gone after {ms} ms"));
        assert_near(alpha(mark.color), share, 0.01);
        assert_near(mark.length(), whole() * scale, 0.05);
    }
    stage.wait(76.0);
    assert!(mark(&stage).is_none());
    assert_eq!(stage.maybe("mark"), None);
    stage.wait(300.0);
    assert!(stage.is_at_rest());
}

#[test]
fn a_mark_that_comes_back_turns_round_where_it_is() {
    let checked = Cell::new(true);
    let mut stage = Stage::open(|ui| show(ui, &checked));
    checked.set(false);
    stage.rest();
    stage.wait(20.0);
    let before = mark(&stage).map(|mark| mark.color.a());
    checked.set(true);
    stage.rest();
    assert_eq!(mark(&stage).map(|mark| mark.color.a()), before);
    stage.wait(176.0);
    let mark = mark(&stage).unwrap_or_else(|| panic!("there is no mark"));
    assert_eq!(mark.color, color32(LIGHT.primary_on));
    assert_near(mark.length(), whole(), 0.01);
}

#[test]
fn under_reduced_motion_the_mark_only_fades() {
    let theme = Theme {
        motion: MotionPreference::Reduced,
        ..light()
    };
    let checked = Cell::new(false);
    let mut stage = Stage::with(&theme, |ui| show(ui, &checked));
    checked.set(true);
    stage.rest();
    assert_eq!(stage.part("mark").size(), vec2(12.0, 12.0));
    stage.wait(80.0);
    let mark = mark(&stage).unwrap_or_else(|| panic!("there is no mark"));
    assert_near(mark.length(), whole(), 0.01);
    assert_near(alpha(mark.color), out(80.0, 160.0), 0.01);
}

#[test]
fn while_mixed_a_line_of_8_takes_the_place_of_the_check() {
    for is_checked in [false, true] {
        let stage = Stage::open(|ui| {
            let (mut checked, mut mixed) = (is_checked, true);
            Checkbox::new("Select all", &mut checked)
                .mixed(&mut mixed)
                .show(ui);
        });
        let mark = mark(&stage).unwrap_or_else(|| panic!("there is no line"));
        assert_eq!(mark.points.len(), 2);
        assert_near(mark.length(), 8.0, 0.01);
        assert_eq!(mark.points[0].y, stage.part("square").center().y);
        assert_eq!(mark.color, color32(LIGHT.primary_on));
        assert_eq!(stage.fill().fill, color32(LIGHT.primary_fill));
        assert_eq!(stage.node(Role::CheckBox).toggled(), Some(Toggled::Mixed));
    }
}

#[test]
fn a_press_on_a_mixed_box_tells_only_what_changes() {
    for (is_checked, wanted) in [
        (
            false,
            vec![
                CheckboxEvent::MixedChange(false),
                CheckboxEvent::CheckedChange(true),
            ],
        ),
        (true, vec![CheckboxEvent::MixedChange(false)]),
    ] {
        let (checked, mixed) = (Cell::new(is_checked), Cell::new(true));
        let events = RefCell::new(Vec::new());
        let changes = RefCell::new(Vec::new());
        let mut stage = Stage::open(|ui| {
            let (mut is_checked, mut is_mixed) = (checked.get(), mixed.get());
            let answer = Checkbox::new("Select all", &mut is_checked)
                .mixed(&mut is_mixed)
                .show(ui);
            if !answer.events.is_empty() {
                changes
                    .borrow_mut()
                    .push((answer.changed(), answer.mixed_changed()));
            }
            events.borrow_mut().extend(answer.events);
            checked.set(is_checked);
            mixed.set(is_mixed);
        });
        let square = stage.part("square").center();
        stage.click(square);
        assert_eq!((checked.get(), mixed.get()), (true, false));
        assert_eq!(*events.borrow(), wanted);
        assert_eq!(*changes.borrow(), [(!is_checked, true)]);
    }
}

#[test]
fn only_the_square_shrinks_and_has_the_focus_line() {
    let checked = Cell::new(true);
    let mut stage = Stage::open(|ui| show(ui, &checked));
    let (square, label) = (stage.part("square"), stage.part("label"));
    let texts = |stage: &Stage<'_>| stage.text().rect;
    let text = texts(&stage);
    // Also when the label is pressed.
    stage.press_down(label.center());
    stage.wait(500.0);
    let small = egui::Rect::from_center_size(square.center(), square.size() * 0.92);
    assert_same_place(stage.fill().rect, small);
    assert_same_place(texts(&stage), text);
    assert_eq!(
        stage.line(color32(LIGHT.ring)),
        None,
        "a press shows no focus line"
    );
    stage.let_go(label.center());
    stage.wait(500.0);
    assert!(!checked.get());

    let mut stage = Stage::open(|ui| show(ui, &checked));
    stage.key(Key::Tab);
    let ring = stage
        .line(color32(LIGHT.ring))
        .map(|ring| (ring.rect, ring.line.width));
    assert_eq!(ring, Some((square.expand(4.0), 2.0)));
}

#[test]
fn an_error_shows_on_the_line_and_leaves_the_fill() {
    let own = Stage::open(|ui| {
        Checkbox::new("Accept terms", &mut true).invalid(true).show(ui);
    });
    let scope = FieldScope {
        error: Some("Accept them first.".into()),
        ..FieldScope::default()
    };
    let of_field = Stage::open(|ui| {
        scope
            .clone()
            .show(ui, |ui| Checkbox::new("Accept terms", &mut true).show(ui));
    });
    for stage in [own, of_field] {
        assert_eq!(stage.fill().fill, color32(LIGHT.primary_fill));
        let line = stage.line(color32(LIGHT.destructive_outline));
        assert_eq!(line.map(|line| line.rect), Some(stage.part("square")));
        assert_eq!(stage.node(Role::CheckBox).invalid(), Some(Invalid::True));
    }
}

#[test]
fn it_has_the_measures_of_its_contract() {
    let stage = Stage::open(|ui| {
        // The spacing of the application stands between its own widgets only.
        ui.spacing_mut().item_spacing = vec2(30.0, 30.0);
        Checkbox::new("Read files", &mut true)
            .description("Only inside the project folder.")
            .show(ui);
    });
    let [row, square, label, description] =
        ["row", "square", "label", "description"].map(|name| stage.part(name));
    assert_eq!(square.size(), vec2(20.0, 20.0));
    assert_eq!(square.min, row.min);
    assert_eq!(label.left() - square.right(), 12.0);
    assert_eq!(description.left(), label.left());
    assert_eq!(description.top() - label.bottom(), 2.0);
    assert_eq!((label.height(), description.height()), (20.0, 16.0));
    assert_eq!(row.height(), 38.0);
    assert_eq!(row.right(), label.right().max(description.right()));
    let texts = stage.texts();
    assert_eq!(texts[0].color, color32(LIGHT.foreground));
    assert_eq!(texts[1].color, color32(LIGHT.muted_foreground));
    let line = stage.line(color32(LIGHT.primary_outline));
    assert_eq!(line.map(|line| line.line.width), Some(2.0));
}

#[test]
fn the_square_is_centred_on_the_first_line_of_a_long_label() {
    let stage = Stage::open(|ui| {
        ui.set_max_width(160.0);
        let label = "Run commands without asking first, in every project";
        Checkbox::new(label, &mut false).show(ui);
    });
    let (square, label) = (stage.part("square"), stage.part("label"));
    assert!(label.height() >= 60.0, "it wraps: {label}");
    assert!(stage.part("row").width() <= 160.0);
    assert_eq!(square.center().y, label.top() + 10.0);
}

#[test]
fn without_its_label_it_is_the_square_alone() {
    let stage = Stage::open(|ui| {
        Checkbox::new("Read files", &mut true).label_hidden(true).show(ui);
    });
    assert_eq!(stage.part("row"), stage.part("square"));
    assert!(stage.texts().is_empty());
    assert_eq!(stage.node(Role::CheckBox).label(), Some("Read files"));
}

#[test]
fn disabled_dims_all_of_it_once() {
    let draw = |ui: &mut Ui| {
        Checkbox::new("Read files", &mut true)
            .description("Only inside the project folder.")
            .disabled(true)
            .show(ui);
    };
    let dimmed = Opacity::BASE.disabled;
    let stage = Stage::open(draw);
    assert_near(alpha(stage.fill().fill), dimmed, 0.01);
    for text in stage.some_texts() {
        assert_near(alpha(text.color), dimmed, 0.01);
    }
    let mark = mark(&stage).unwrap_or_else(|| panic!("there is no mark"));
    assert_ne!(mark.color, stage.fill().fill, "the mark can be seen");

    // A Field dims all that stands in it.
    let scope = FieldScope {
        disabled: true,
        ..FieldScope::default()
    };
    let checked = Cell::new(true);
    let mut stage = Stage::open(|ui| scope.clone().show(ui, |ui| show(ui, &checked)));
    assert_eq!(stage.fill().fill, color32(LIGHT.primary_fill));
    let square = stage.part("square").center();
    stage.click(square);
    assert!(checked.get(), "it is off");
}

#[test]
fn in_a_field_it_keeps_its_label_and_is_announced_with_the_rest() {
    let scope = FieldScope {
        label: Some("Permissions".into()),
        description: Some("What the agent may do.".into()),
        required: true,
        ..FieldScope::default()
    };
    let stage = Stage::open(|ui| {
        scope.clone().show(ui, |ui| {
            Checkbox::new("Read files", &mut true)
                .description("Only inside the project folder.")
                .show(ui)
        });
    });
    let node = stage.node(Role::CheckBox);
    assert_eq!(node.label(), Some("Read files"));
    assert_eq!(
        node.description(),
        Some("Only inside the project folder. What the agent may do.")
    );
    assert!(node.is_required());
}

#[test]
fn space_changes_it_once_and_does_not_scroll_the_page() {
    let checked = Cell::new(false);
    let mut stage = Stage::open(|ui| {
        egui::ScrollArea::vertical().max_height(100.0).show(ui, |ui| {
            show(ui, &checked);
            ui.add_space(1000.0);
        });
    });
    let before = stage.part("square");
    stage.key(Key::Tab);
    let space = |repeat| vec![key_event(Key::Space, true, repeat), Event::Text(" ".into())];
    stage.frame(0.0, space(false));
    stage.frame(0.0, space(true));
    stage.wait(500.0);
    assert!(checked.get(), "a key that is held changes it once");
    assert_eq!(stage.part("square"), before);
    stage.key(Key::Enter);
    assert!(checked.get(), "Enter does nothing");
}

#[test]
fn in_a_field_that_is_required_disabled_and_wrong_it_says_and_shows_all_of_it() {
    let scope = FieldScope {
        label: Some("Permissions".into()),
        description: Some("What the agent may do.".into()),
        error: Some("Accept them first.".into()),
        required: true,
        disabled: true,
    };
    let checked = Cell::new(true);
    let mut stage = Stage::open(|ui| scope.clone().show(ui, |ui| show(ui, &checked)));
    let node = stage.node(Role::CheckBox);
    assert_eq!(node.label(), Some("Read files"));
    assert_eq!(node.description(), Some("Accept them first."));
    assert_eq!(node.invalid(), Some(Invalid::True));
    assert!(node.is_required() && node.is_disabled());
    let line = stage.line(color32(LIGHT.destructive_outline));
    assert_eq!(line.map(|line| line.rect), Some(stage.part("square")));
    assert_eq!(stage.fill().fill, color32(LIGHT.primary_fill), "and not dimmed");
    let square = stage.part("square").center();
    stage.click(square);
    stage.key(Key::Tab);
    assert_eq!((checked.get(), stage.focus()), (true, None));
}
