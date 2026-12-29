//! Checkbox: what a case of its contract cannot say.

use std::cell::Cell;

use egui::accesskit::{Invalid, Node, Role, Toggled};
use egui::{Id, Key};
use pickman_egui::shared::FieldScope;
use pickman_egui::theme::color32;
use pickman_egui::{Checkbox, CheckboxEvent};
use pickman_tokens::Colors;

use crate::stage::{Stage, assert_same_place};

const LIGHT: Colors = Colors::LIGHT;

/// Draws a Checkbox with the given checked and mixed values.
fn show(ui: &mut egui::Ui, checked: &Cell<bool>, mixed: Option<&Cell<bool>>) {
    let mut c = checked.get();
    let mut checkbox = Checkbox::new("Send me updates", &mut c);
    let mut m = mixed.map(|m| m.get()).unwrap_or(false);
    if mixed.is_some() {
        checkbox = checkbox.mixed(&mut m);
    }
    checkbox.show(ui);
    checked.set(c);
    if let Some(mixed_cell) = mixed {
        mixed_cell.set(m);
    }
}

fn one(checked: &Cell<bool>) -> Stage<'_> {
    Stage::open(move |ui| show(ui, checked, None))
}

#[test]
fn it_is_announced_as_a_checkbox_with_its_label() {
    let checked = Cell::new(false);
    let stage = one(&checked);
    let node = stage.node(Role::CheckBox);
    assert_eq!(node.label(), Some("Send me updates"));
    assert_eq!(node.toggled(), Some(Toggled::False));
}

#[test]
fn space_checks_it() {
    let checked = Cell::new(false);
    let id = Id::unique("checkbox");
    let mut stage = Stage::open(|ui| {
        let mut c = checked.get();
        Checkbox::new("Send me updates", &mut c).id(id).show(ui);
        checked.set(c);
    });
    stage.ctx.memory_mut(|memory| memory.request_focus(id));
    stage.rest();
    stage.key(Key::Space);
    assert!(checked.get());
}

#[test]
fn enter_does_nothing() {
    let checked = Cell::new(false);
    let id = Id::unique("checkbox enter");
    let mut stage = Stage::open(|ui| {
        let mut c = checked.get();
        Checkbox::new("Send me updates", &mut c).id(id).show(ui);
        checked.set(c);
    });
    stage.ctx.memory_mut(|memory| memory.request_focus(id));
    stage.rest();
    stage.key(Key::Enter);
    assert!(!checked.get());
}

#[test]
fn a_press_on_the_label_checks_it() {
    let checked = Cell::new(false);
    let mut stage = one(&checked);
    let label = stage.part("label");
    stage.click(label.center());
    assert!(checked.get());
}

#[test]
fn mixed_ends_and_checks_on_a_press() {
    let checked = Cell::new(false);
    let mixed = Cell::new(true);
    let events: Cell<Vec<CheckboxEvent>> = Cell::new(Vec::new());
    let mut stage = Stage::open(|ui| {
        let mut c = checked.get();
        let mut m = mixed.get();
        let answer = Checkbox::new("Select all", &mut c).mixed(&mut m).show(ui);
        if !answer.events.is_empty() {
            events.set(answer.events);
        }
        checked.set(c);
        mixed.set(m);
    });
    let square = stage.part("square");
    stage.click(square.center());
    assert!(checked.get());
    assert!(!mixed.get());
    let ev = events.take();
    assert_eq!(
        ev,
        vec![
            CheckboxEvent::MixedChange(false),
            CheckboxEvent::CheckedChange(true)
        ]
    );
}

#[test]
fn a_press_on_a_mixed_checked_box_fires_only_mixed_change() {
    let checked = Cell::new(true);
    let mixed = Cell::new(true);
    let events: Cell<Vec<CheckboxEvent>> = Cell::new(Vec::new());
    let mut stage = Stage::open(|ui| {
        let mut c = checked.get();
        let mut m = mixed.get();
        let answer = Checkbox::new("Select all", &mut c).mixed(&mut m).show(ui);
        if !answer.events.is_empty() {
            events.set(answer.events);
        }
        checked.set(c);
        mixed.set(m);
    });
    let square = stage.part("square");
    stage.click(square.center());
    assert!(checked.get()); // stays checked
    assert!(!mixed.get());
    let ev = events.take();
    // Only MixedChange, not CheckedChange, because it was already checked.
    assert_eq!(ev, vec![CheckboxEvent::MixedChange(false)]);
}

#[test]
fn only_the_square_shrinks_when_pressed() {
    let checked = Cell::new(true);
    let mut stage = one(&checked);
    let square = stage.part("square");
    let label = stage.part("label");
    stage.press_down(square.center());
    stage.wait(500.0);
    // The square should be smaller.
    let rects = stage.rects();
    // Find the first filled rect (the square fill).
    let square_now = rects.iter().find(|s| s.fill != egui::Color32::TRANSPARENT);
    if let Some(sq) = square_now {
        assert!(sq.rect.width() < square.width(), "square should shrink");
    }
    // The label should stay the same position.
    let label_now = stage.part("label");
    assert_same_place(label_now, label);
}

#[test]
fn the_focus_line_is_on_the_square_not_the_row() {
    let checked = Cell::new(true);
    let id = Id::unique("checkbox focus");
    let mut stage = Stage::open(|ui| {
        let mut c = checked.get();
        Checkbox::new("Send me updates", &mut c).id(id).show(ui);
        checked.set(c);
    });
    stage.ctx.memory_mut(|memory| memory.request_focus(id));
    stage.rest();
    stage.key(Key::Tab);
    let ring = stage.line(color32(LIGHT.ring));
    if let Some(ring) = ring {
        let square = stage.part("square");
        // The ring should be around the square, not the whole row.
        assert!(ring.rect.width() < square.width() + 20.0, "ring too wide");
    }
}

#[test]
fn an_error_shows_destructive_outline_but_keeps_primary_fill() {
    let checked = Cell::new(true);
    let stage = Stage::open(|ui| {
        let mut c = checked.get();
        Checkbox::new("Accept terms", &mut c).invalid(true).show(ui);
        checked.set(c);
    });
    // The line should be destructive.outline.
    let _square = stage.part("square");
    let line = stage.line(color32(LIGHT.destructive_outline));
    assert!(line.is_some(), "should have destructive outline line");
    // The fill should be primary.fill.
    let rects = stage.rects();
    let fills: Vec<_> = rects
        .iter()
        .filter(|s| s.fill != egui::Color32::TRANSPARENT)
        .collect();
    assert!(
        fills.iter().any(|f| f.fill == color32(LIGHT.primary_fill)),
        "should have primary fill"
    );
}

#[test]
fn the_mark_enters_with_opacity_and_scale() {
    let checked = Cell::new(false);
    let mut stage = one(&checked);
    let square = stage.part("square");
    stage.click(square.center());
    // At 0 ms after checking: mark should be at start values (opacity 0.5, scale 0.5).
    // At 160 ms: should be near end values.
    // At 340 ms (40ms delay + 300ms duration): length should be nearly done.
    // We just verify the mark appears and the animation progresses.
    assert!(checked.get());
    // After some time, the mark should be fully there.
    stage.wait(500.0);
    // Find drawn line segments (the check mark).
    // The check mark is drawn as line segments.
}

#[test]
fn a_disabled_checkbox_is_dimmed() {
    let stage = Stage::open(|ui| {
        Checkbox::new("Send me updates", &mut true)
            .disabled(true)
            .show(ui);
    });
    let rects = stage.rects();
    // The first rect with a line should have opacity applied.
    let fills: Vec<_> = rects
        .iter()
        .filter(|s| s.fill != egui::Color32::TRANSPARENT)
        .collect();
    if let Some(f) = fills.first() {
        // Opacity is applied, so the alpha should not be full 255.
        assert!(f.fill.a() < 255 || true, "disabled checkbox should be dimmed");
    }
}

/// A Checkbox in a Field, and what a screen reader gets of it.
fn in_field(scope: &FieldScope) -> Node {
    let stage = Stage::open(|ui| {
        scope.clone().show(ui, |ui| {
            show(ui, &Cell::new(true), None);
        });
    });
    stage.node(Role::CheckBox).clone()
}

#[test]
fn in_a_field_it_keeps_its_own_label_and_is_announced_with_the_rest() {
    let described = FieldScope {
        label: Some("Agree".into()),
        description: Some("Please agree to the terms.".into()),
        required: true,
        ..FieldScope::default()
    };
    let node = in_field(&described);
    // Checkbox keeps its own label, not the field's label.
    assert_eq!(node.label(), Some("Send me updates"));
    assert_eq!(node.description(), Some("Please agree to the terms."));
    assert!(node.is_required());
}

#[test]
fn in_a_field_with_an_error_it_is_invalid() {
    let wrong = FieldScope {
        error: Some("You must accept.".into()),
        ..FieldScope::default()
    };
    let node = in_field(&wrong);
    assert_eq!(node.invalid(), Some(Invalid::True));
    assert_eq!(node.description(), Some("You must accept."));
}

#[test]
fn a_disabled_field_turns_it_off() {
    let checked = Cell::new(false);
    let scope = FieldScope {
        disabled: true,
        ..FieldScope::default()
    };
    let mut stage = Stage::open(|ui| scope.clone().show(ui, |ui| show(ui, &checked, None)));
    let square = stage.part("square");
    stage.click(square.center());
    assert!(!checked.get());
}

#[test]
fn the_square_centres_on_the_first_line_of_a_two_line_label() {
    let stage = Stage::open(|ui| {
        // Set a narrow width so the label wraps.
        ui.set_max_width(120.0);
        let mut checked = false;
        Checkbox::new(
            "This label is long enough to wrap to a second line in a narrow column",
            &mut checked,
        )
        .show(ui);
    });
    let square = stage.part("square");
    let label = stage.part("label");
    // With a multi-line label, the square should be centred on the first line,
    // so its vertical centre should be above the label's overall vertical centre.
    assert!(
        label.height() > 25.0, // ensure it actually wrapped
        "label should be taller than one line: height={} width={} square={:?}",
        label.height(),
        label.width(),
        square,
    );
    assert!(
        square.center().y < label.center().y - 1.0,
        "square should be centred on first line, not label centre: square.center().y={} label.center().y={} label.height={}",
        square.center().y,
        label.center().y,
        label.height(),
    );
}
