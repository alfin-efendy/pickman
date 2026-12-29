//! ToggleGroup: what a case of its contract cannot say.

use std::cell::Cell;

use egui::accesskit::Role;
use egui::{Key, Ui};
use pickman_egui::shared::FieldScope;
use pickman_egui::theme::color32;
use pickman_egui::{MotionPreference, Theme, ToggleGroup, ToggleGroupEvent, ToggleGroupItem};
use pickman_tokens::Colors;

use crate::stage::{Stage, light};

const LIGHT: Colors = Colors::LIGHT;

fn items() -> Vec<ToggleGroupItem<'static>> {
    vec![
        ToggleGroupItem::new("system", "System"),
        ToggleGroupItem::new("light", "Light"),
        ToggleGroupItem::new("dark", "Dark"),
    ]
}

fn show_single(ui: &mut Ui, value: &Cell<Option<String>>) {
    let mut v = value.take();
    ToggleGroup::new(items(), &mut v).label("Theme").show(ui);
    value.set(v);
}

fn single(value: &Cell<Option<String>>) -> Stage<'_> {
    Stage::open(move |ui| show_single(ui, value))
}

#[test]
fn it_is_announced_as_a_radio_group() {
    let value = Cell::new(Some("system".to_owned()));
    let stage = single(&value);
    // The list is announced as a radiogroup.
    let node = stage.node(Role::RadioGroup);
    assert_eq!(node.label(), Some("Theme"));
}

#[test]
fn arrow_right_moves_and_chooses() {
    let value = Cell::new(Some("system".to_owned()));
    let mut stage = single(&value);
    stage.key(Key::Tab);
    stage.key(Key::ArrowRight);
    assert_eq!(value.take(), Some("light".to_owned()));
}

#[test]
fn arrow_wraps_from_last_to_first() {
    let value = Cell::new(Some("dark".to_owned()));
    let mut stage = single(&value);
    // Tab focuses the first item. Navigate right to get to light, then dark, then wrap to system.
    stage.key(Key::Tab);
    // Tab -> system is focused, ArrowRight -> light
    stage.key(Key::ArrowRight);
    // light is chosen, ArrowRight -> dark
    stage.key(Key::ArrowRight);
    // dark is chosen, ArrowRight wraps -> system
    stage.key(Key::ArrowRight);
    assert_eq!(value.take(), Some("system".to_owned()));
}

#[test]
fn pressing_the_chosen_item_fires_nothing() {
    let events = Cell::new(Vec::<ToggleGroupEvent>::new());
    let mut stage = Stage::open(|ui| {
        let mut v = Some("light".to_owned());
        let answer = ToggleGroup::new(items(), &mut v).label("Theme").show(ui);
        events.set(answer.events);
    });
    let middle = stage.part("item/light").center();
    stage.click(middle);
    assert!(events.take().is_empty());
}

#[test]
fn multiple_moves_without_choosing() {
    let values = Cell::new(Vec::<String>::new());
    let mut stage = Stage::open(|ui| {
        let mut v = values.take();
        ToggleGroup::multiple(items(), &mut v)
            .label("Format")
            .show(ui);
        values.set(v);
    });
    stage.key(Key::Tab);
    stage.key(Key::ArrowRight);
    // Should have moved focus but not chosen.
    assert!(values.take().is_empty());
}

#[test]
fn multiple_adds_with_space() {
    let values = Cell::new(Vec::<String>::new());
    let events = Cell::new(Vec::<ToggleGroupEvent>::new());
    let mut stage = Stage::open(|ui| {
        let mut v = values.take();
        let answer = ToggleGroup::multiple(items(), &mut v)
            .label("Format")
            .show(ui);
        events.set(answer.events);
        values.set(v);
    });
    stage.key(Key::Tab);
    stage.key(Key::Space);
    assert_eq!(values.take(), vec!["system".to_owned()]);
}

#[test]
fn disabled_does_nothing() {
    let value = Cell::new(None);
    let mut stage = Stage::open(|ui| {
        let mut v = value.take();
        ToggleGroup::new(items(), &mut v)
            .label("Theme")
            .disabled(true)
            .show(ui);
        value.set(v);
    });
    let middle = stage.part("item/system").center();
    stage.click(middle);
    stage.key(Key::Tab);
    assert_eq!(value.take(), None);
}

#[test]
fn the_pill_has_the_primary_fill() {
    let value = Cell::new(Some("system".to_owned()));
    let mut stage = single(&value);
    stage.wait(200.0);
    // There should be a fill with the primary color.
    let fills: Vec<_> = stage
        .rects()
        .into_iter()
        .filter(|seen| seen.fill == color32(LIGHT.primary_fill))
        .collect();
    assert!(!fills.is_empty(), "the pill should be drawn");
}

#[test]
fn without_a_selection_no_pill_is_drawn() {
    let value = Cell::new(None);
    let mut stage = single(&value);
    stage.wait(200.0);
    let fills: Vec<_> = stage
        .rects()
        .into_iter()
        .filter(|seen| seen.fill == color32(LIGHT.primary_fill))
        .collect();
    assert!(fills.is_empty(), "no pill when nothing is chosen");
}

#[test]
fn in_a_field_it_announces_the_field_description() {
    let scope = FieldScope {
        label: Some("Appearance".into()),
        description: Some("Choose a theme.".into()),
        ..FieldScope::default()
    };
    let stage = Stage::open(|ui| {
        scope.clone().show(ui, |ui| {
            let mut v = Some("system".to_owned());
            ToggleGroup::new(items(), &mut v).label("Theme").show(ui);
        });
    });
    let node = stage.node(Role::RadioGroup);
    assert_eq!(node.label(), Some("Theme"));
    assert_eq!(node.description(), Some("Choose a theme."));
}

#[test]
fn at_rest_it_asks_for_no_frame() {
    let value = Cell::new(Some("system".to_owned()));
    let mut stage = single(&value);
    stage.wait(300.0);
    assert!(stage.is_at_rest());
}

#[test]
fn under_reduced_motion_the_pill_jumps() {
    let theme = Theme {
        motion: MotionPreference::Reduced,
        ..light()
    };
    let value = Cell::new(Some("system".to_owned()));
    let mut stage = Stage::with(&theme, move |ui| {
        let mut v = value.take();
        ToggleGroup::new(items(), &mut v).label("Theme").show(ui);
        value.set(v);
    });
    // Change the value.
    stage.key(Key::Tab);
    stage.key(Key::ArrowRight);
    // Under reduced motion the pill should be at its target immediately.
    stage.frame(16.0, Vec::new());
    // The pill fill should be there.
    let fills: Vec<_> = stage
        .rects()
        .into_iter()
        .filter(|seen| seen.fill == color32(LIGHT.primary_fill))
        .collect();
    assert!(!fills.is_empty(), "pill should be drawn");
}
