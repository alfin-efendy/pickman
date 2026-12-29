//! Toggle: what a case of its contract cannot say.

use std::cell::Cell;

use egui::accesskit::Role;
use egui::{Key, Ui};
use pickman_egui::shared::FieldScope;
use pickman_egui::theme::color32;
use pickman_egui::{Icon, Toggle, ToggleSize, ToggleVariant};
use pickman_tokens::Colors;

use crate::stage::Stage;

const LIGHT: Colors = Colors::LIGHT;

fn show(ui: &mut Ui, pressed: &Cell<bool>) {
    let mut value = pressed.get();
    Toggle::new("Bold", &mut value).icon(Icon::Pencil).show(ui);
    pressed.set(value);
}

fn one(pressed: &Cell<bool>) -> Stage<'_> {
    Stage::open(move |ui| show(ui, pressed))
}

#[test]
fn a_toggle_turns_on_with_space() {
    let pressed = Cell::new(false);
    let mut stage = one(&pressed);
    stage.key(Key::Tab);
    stage.key(Key::Space);
    assert!(pressed.get());
}

#[test]
fn a_toggle_turns_off_again() {
    let pressed = Cell::new(true);
    let mut stage = one(&pressed);
    stage.key(Key::Tab);
    stage.key(Key::Space);
    assert!(!pressed.get());
}

#[test]
fn a_toggle_turns_on_with_enter() {
    let pressed = Cell::new(false);
    let mut stage = one(&pressed);
    stage.key(Key::Tab);
    stage.key(Key::Enter);
    assert!(pressed.get());
}

#[test]
fn a_toggle_turns_on_with_a_click() {
    let pressed = Cell::new(false);
    let mut stage = one(&pressed);
    let middle = stage.part("control").center();
    stage.click(middle);
    assert!(pressed.get());
}

#[test]
fn a_disabled_toggle_does_nothing() {
    let presses = Cell::new(0);
    let mut stage = Stage::open(|ui| {
        let mut value = false;
        let answer = Toggle::new("Bold", &mut value)
            .icon(Icon::Pencil)
            .disabled(true)
            .show(ui);
        if answer.changed() {
            presses.set(presses.get() + 1);
        }
    });
    let middle = stage.part("control").center();
    stage.click(middle);
    stage.key(Key::Tab);
    stage.key(Key::Space);
    assert_eq!(presses.get(), 0);
}

#[test]
fn it_has_its_height_for_each_size() {
    for (size, height) in [
        (ToggleSize::Sm, 32.0),
        (ToggleSize::Md, 40.0),
        (ToggleSize::Lg, 48.0),
    ] {
        let stage = Stage::open(|ui| {
            let mut pressed = false;
            Toggle::new("Bold", &mut pressed)
                .icon(Icon::Pencil)
                .size(size)
                .show(ui);
        });
        assert_eq!(stage.part("control").height(), height, "{size:?}");
    }
}

#[test]
fn pressed_has_primary_fill() {
    let pressed = Cell::new(true);
    let mut stage = one(&pressed);
    stage.wait(200.0);
    assert_eq!(stage.fill().fill, color32(LIGHT.primary_fill));
}

#[test]
fn not_pressed_ghost_has_no_fill_at_rest() {
    let pressed = Cell::new(false);
    let stage = one(&pressed);
    // The ghost variant has no fill at rest.
    let fills: Vec<_> = stage
        .rects()
        .into_iter()
        .filter(|seen| seen.line.width == 0.0 && seen.fill != egui::Color32::TRANSPARENT)
        .collect();
    assert!(fills.is_empty(), "ghost at rest should have no fill");
}

#[test]
fn outline_variant_has_a_line() {
    let stage = Stage::open(|ui| {
        let mut pressed = false;
        Toggle::new("Bold", &mut pressed)
            .variant(ToggleVariant::Outline)
            .show(ui);
    });
    let line = stage.line(color32(LIGHT.border_strong));
    assert!(line.is_some(), "outline variant should have a border line");
}

#[test]
fn label_hidden_shows_only_the_icon() {
    let stage = Stage::open(|ui| {
        let mut pressed = false;
        Toggle::new("Bold", &mut pressed)
            .icon(Icon::Pencil)
            .label_hidden(true)
            .show(ui);
    });
    let control = stage.part("control");
    assert_eq!(
        control.width(),
        control.height(),
        "label_hidden makes control square"
    );
    assert!(stage.texts().is_empty(), "no visible text");
    // But announced.
    assert_eq!(stage.node(Role::Button).label(), Some("Bold"));
}

#[test]
fn a_disabled_toggle_is_dimmed() {
    // Use pressed=true so there is a primary fill to check.
    let stage = Stage::open(|ui| {
        let mut pressed = true;
        Toggle::new("Bold", &mut pressed)
            .icon(Icon::Pencil)
            .disabled(true)
            .show(ui);
    });
    // A pressed, disabled toggle has the primary fill but dimmed.
    let fill_a = f32::from(stage.fill().fill.a()) / 255.0;
    assert!(fill_a < 1.0, "it should be dimmed to {fill_a}");
}

#[test]
fn in_a_field_it_keeps_its_name() {
    let scope = FieldScope {
        label: Some("Formatting".into()),
        ..FieldScope::default()
    };
    let stage = Stage::open(|ui| {
        scope.clone().show(ui, |ui| {
            let mut pressed = false;
            Toggle::new("Bold", &mut pressed).show(ui);
        });
    });
    let node = stage.node(Role::Button);
    // Toggle keeps its own label, like Checkbox and Switch.
    assert_eq!(node.label(), Some("Bold"));
}

#[test]
fn at_rest_it_asks_for_no_frame() {
    let pressed = Cell::new(false);
    let mut stage = one(&pressed);
    stage.wait(300.0);
    assert!(stage.is_at_rest());
}
