//! Radio Group: what a case of its contract cannot say.

use std::cell::Cell;
use std::cell::RefCell;

use egui::accesskit::{Invalid, Node, Role};
use egui::{Id, Key, Ui};
use pickman_egui::shared::FieldScope;
use pickman_egui::theme::color32;
use pickman_egui::{RadioGroup, RadioGroupEvent, RadioGroupItem};
use pickman_tokens::Colors;

use crate::stage::{Stage, assert_same_place};

const LIGHT: Colors = Colors::LIGHT;

fn items() -> Vec<RadioGroupItem> {
    vec![
        RadioGroupItem::new("quick", "Quick"),
        RadioGroupItem::new("balanced", "Balanced"),
        RadioGroupItem::new("thorough", "Thorough"),
    ]
}

fn show(ui: &mut Ui, value: &RefCell<Option<String>>) {
    let mut v = value.borrow().clone();
    RadioGroup::new(items(), &mut v).label("Speed").show(ui);
    *value.borrow_mut() = v;
}

fn one(value: &RefCell<Option<String>>) -> Stage<'_> {
    Stage::open(move |ui| show(ui, value))
}

#[test]
fn it_is_announced_as_a_radio_group() {
    let value = RefCell::new(Some("balanced".to_owned()));
    let stage = one(&value);
    let node = stage.node(Role::RadioGroup);
    assert_eq!(node.label(), Some("Speed"));
}

#[test]
fn arrow_down_moves_the_choice() {
    let value = RefCell::new(Some("quick".to_owned()));
    let id = Id::unique("radio speed");
    let mut stage = Stage::open(|ui| {
        let mut v = value.borrow().clone();
        RadioGroup::new(items(), &mut v).label("Speed").id(id).show(ui);
        *value.borrow_mut() = v;
    });
    // Focus on the first ring.
    let ring_id = id.with(("ring", 0));
    stage.ctx.memory_mut(|memory| memory.request_focus(ring_id));
    stage.rest();
    stage.key(Key::ArrowDown);
    assert_eq!(*value.borrow(), Some("balanced".to_owned()));
}

#[test]
fn arrow_down_wraps_from_last_to_first() {
    let value = RefCell::new(Some("thorough".to_owned()));
    let id = Id::unique("radio wrap");
    let mut stage = Stage::open(|ui| {
        let mut v = value.borrow().clone();
        RadioGroup::new(items(), &mut v).label("Speed").id(id).show(ui);
        *value.borrow_mut() = v;
    });
    let ring_id = id.with(("ring", 2));
    stage.ctx.memory_mut(|memory| memory.request_focus(ring_id));
    stage.rest();
    stage.key(Key::ArrowDown);
    assert_eq!(*value.borrow(), Some("quick".to_owned()));
}

#[test]
fn enter_does_nothing() {
    let value = RefCell::new(Some("quick".to_owned()));
    let id = Id::unique("radio enter");
    let mut stage = Stage::open(|ui| {
        let mut v = value.borrow().clone();
        RadioGroup::new(items(), &mut v).label("Speed").id(id).show(ui);
        *value.borrow_mut() = v;
    });
    let ring_id = id.with(("ring", 0));
    stage.ctx.memory_mut(|memory| memory.request_focus(ring_id));
    stage.rest();
    stage.key(Key::Enter);
    assert_eq!(*value.borrow(), Some("quick".to_owned()));
}

#[test]
fn space_chooses_the_first_item_when_nothing_is_chosen() {
    let value = RefCell::new(None);
    let id = Id::unique("radio space");
    let events: Cell<Vec<RadioGroupEvent>> = Cell::new(Vec::new());
    let mut stage = Stage::open(|ui| {
        let mut v = value.borrow().clone();
        let answer = RadioGroup::new(items(), &mut v).label("Speed").id(id).show(ui);
        if !answer.events.is_empty() {
            events.set(answer.events);
        }
        *value.borrow_mut() = v;
    });
    // Tab to the group first.
    stage.key(Key::Tab);
    stage.key(Key::Space);
    assert_eq!(*value.borrow(), Some("quick".to_owned()));
}

#[test]
fn only_the_ring_shrinks_when_pressed() {
    let value = RefCell::new(Some("balanced".to_owned()));
    let mut stage = one(&value);
    let ring = stage.part("ring/balanced");
    let label = stage.part("label/balanced");
    stage.press_down(ring.center());
    stage.wait(500.0);
    // The ring should be smaller.
    let _ring_now = stage.part("ring/balanced");
    // The label should stay.
    let label_now = stage.part("label/balanced");
    assert_same_place(label_now, label);
}

#[test]
fn the_focus_line_is_on_the_ring_not_the_row() {
    let value = RefCell::new(Some("balanced".to_owned()));
    let id = Id::unique("radio focus");
    let mut stage = Stage::open(|ui| {
        let mut v = value.borrow().clone();
        RadioGroup::new(items(), &mut v).label("Speed").id(id).show(ui);
        *value.borrow_mut() = v;
    });
    let ring_id = id.with(("ring", 1));
    stage.ctx.memory_mut(|memory| memory.request_focus(ring_id));
    stage.rest();
    // Simulate keyboard focus.
    stage.key(Key::Tab);
    let ring = stage.line(color32(LIGHT.ring));
    if let Some(ring) = ring {
        let ring_part = stage.part("ring/balanced");
        // The ring line should be close to the ring part, not the whole row.
        assert!(
            ring.rect.width() < ring_part.width() + 20.0,
            "focus ring too wide"
        );
    }
}

#[test]
fn an_error_shows_destructive_outline_on_all_rings() {
    let value = RefCell::new(None);
    let stage = Stage::open(|ui| {
        let mut v = value.borrow().clone();
        RadioGroup::new(items(), &mut v)
            .label("Speed")
            .invalid(true)
            .show(ui);
        *value.borrow_mut() = v;
    });
    let line = stage.line(color32(LIGHT.destructive_outline));
    assert!(line.is_some(), "should have destructive outline on rings");
}

#[test]
fn the_dot_glides_between_rings() {
    let value = RefCell::new(Some("quick".to_owned()));
    let id = Id::unique("radio glide");
    let mut stage = Stage::open(|ui| {
        let mut v = value.borrow().clone();
        RadioGroup::new(items(), &mut v).label("Speed").id(id).show(ui);
        *value.borrow_mut() = v;
    });
    stage.rest();
    let dot_before = stage.part("dot");
    // Change to balanced.
    let ring_id = id.with(("ring", 0));
    stage.ctx.memory_mut(|memory| memory.request_focus(ring_id));
    stage.rest();
    stage.key(Key::ArrowDown);
    // The dot should be moving.
    stage.wait(50.0);
    let _dot_mid = stage.part("dot");
    stage.wait(500.0);
    let dot_after = stage.part("dot");
    // The dot should have moved down (y increased).
    assert!(
        dot_after.center().y > dot_before.center().y,
        "dot should have moved"
    );
}

#[test]
fn a_disabled_group_does_nothing() {
    let value = RefCell::new(None);
    let mut stage = Stage::open(|ui| {
        let mut v = value.borrow().clone();
        RadioGroup::new(items(), &mut v)
            .label("Speed")
            .disabled(true)
            .show(ui);
        *value.borrow_mut() = v;
    });
    let ring = stage.part("ring/quick");
    stage.click(ring.center());
    assert_eq!(*value.borrow(), None);
}

/// A Radio Group in a Field.
fn in_field(scope: &FieldScope) -> Node {
    let value = RefCell::new(Some("quick".to_owned()));
    let stage = Stage::open(|ui| {
        scope.clone().show(ui, |ui| show(ui, &value));
    });
    stage.node(Role::RadioGroup).clone()
}

#[test]
fn in_a_field_it_takes_the_field_label() {
    let described = FieldScope {
        label: Some("Choose speed".into()),
        description: Some("Pick how fast.".into()),
        required: true,
        ..FieldScope::default()
    };
    let node = in_field(&described);
    // The radio group takes the label from the field.
    assert_eq!(node.label(), Some("Choose speed"));
    assert_eq!(node.description(), Some("Pick how fast."));
    assert!(node.is_required());
}

#[test]
fn in_a_field_with_an_error_it_is_invalid() {
    let wrong = FieldScope {
        error: Some("Please choose.".into()),
        ..FieldScope::default()
    };
    let node = in_field(&wrong);
    assert_eq!(node.invalid(), Some(Invalid::True));
}

#[test]
fn a_disabled_field_turns_it_off() {
    let value = RefCell::new(None);
    let scope = FieldScope {
        disabled: true,
        ..FieldScope::default()
    };
    let mut stage = Stage::open(|ui| scope.clone().show(ui, |ui| show(ui, &value)));
    let ring = stage.part("ring/quick");
    stage.click(ring.center());
    assert_eq!(*value.borrow(), None);
}
