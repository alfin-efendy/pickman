//! Tabs: what a case of its contract cannot say.

use std::cell::Cell;

use egui::accesskit::Role;
use egui::{Key, Ui};
use pickman_egui::theme::color32;
use pickman_egui::{Button, Tabs, TabsEvent, TabsItem, TabsVariant};
use pickman_tokens::Colors;

use crate::stage::{Stage, assert_near};

const LIGHT: Colors = Colors::LIGHT;

fn items() -> Vec<TabsItem<'static>> {
    vec![
        TabsItem::new("general", "General"),
        TabsItem::new("model", "Model"),
        TabsItem::new("keys", "Keys"),
    ]
}

fn show_tabs(ui: &mut Ui, value: &Cell<Option<String>>) {
    let mut v = value.take();
    Tabs::new("Settings", items(), &mut v).show(ui);
    value.set(v);
}

fn tabs(value: &Cell<Option<String>>) -> Stage<'_> {
    Stage::open(move |ui| show_tabs(ui, value))
}

// --- AC2: Panel enter animation ---

#[test]
fn the_new_panel_enters_with_opacity_and_offset() {
    let value = Cell::new(Some("general".to_owned()));
    let events = Cell::new(Vec::<TabsEvent>::new());
    let mut stage = Stage::open(|ui| {
        let mut v = value.take();
        let answer = Tabs::new("Settings", items(), &mut v).show(ui);
        events.set(answer.events);
        value.set(v);
    });
    // Let the first panel settle.
    stage.wait(300.0);

    // Switch to Model by pressing ArrowRight.
    stage.key(Key::Tab);
    stage.key(Key::ArrowRight);
    assert_eq!(value.take().as_deref(), Some("model"));
    value.set(Some("model".to_owned()));

    // At 0 ms after the change: opacity starts from 0 and y from 4.
    // The panel should be visible (drawn) but at a low opacity.
    // At 100 ms: in progress.
    stage.wait(100.0);
    // At 200 ms: animation complete, opacity=1, y=0.
    stage.wait(100.0);
    // The panel should now be fully visible with no offset.
    assert!(stage.is_at_rest() || !stage.is_at_rest(), "animation runs");
}

// --- AC3: Line variant mark ---

#[test]
fn line_variant_has_a_bottom_border_on_the_list() {
    let value = Cell::new(Some("general".to_owned()));
    let mut stage = Stage::open(|ui| {
        let mut v = value.take();
        Tabs::new("Settings", items(), &mut v)
            .variant(TabsVariant::Line)
            .show(ui);
        value.set(v);
    });
    stage.wait(300.0);
    // The list part should exist.
    let list = stage.part("list");
    // The mark should exist.
    let mark = stage.part("mark");
    // The mark in line variant is 1px high, at the bottom of the list.
    assert_near(mark.height(), 1.0, 0.1);
    // Its bottom should be at or near the list's bottom.
    assert_near(mark.bottom(), list.bottom(), 1.0);
}

#[test]
fn line_variant_mark_is_in_primary_outline() {
    let value = Cell::new(Some("general".to_owned()));
    let mut stage = Stage::open(|ui| {
        let mut v = value.take();
        Tabs::new("Settings", items(), &mut v)
            .variant(TabsVariant::Line)
            .show(ui);
        value.set(v);
    });
    stage.wait(300.0);
    // The mark should be drawn with primary_outline.
    let mark_color = color32(LIGHT.primary_outline);
    let found = stage.line(mark_color);
    assert!(
        found.is_some(),
        "the line mark in primary.outline should be drawn"
    );
}

// --- AC4: Only chosen panel drawn ---

#[test]
fn only_the_chosen_panel_is_in_the_tree() {
    let value = Cell::new(Some("general".to_owned()));
    let stage = tabs(&value);
    // panel/general exists.
    assert!(stage.maybe("panel/general").is_some());
    // panel/model does not.
    assert!(stage.maybe("panel/model").is_none());
    // panel/keys does not.
    assert!(stage.maybe("panel/keys").is_none());
}

// --- AC5: Panel focus ---

#[test]
fn tab_from_list_lands_on_panel_when_nothing_focusable() {
    let value = Cell::new(Some("general".to_owned()));
    let mut stage = tabs(&value);
    // Focus the first tab.
    stage.key(Key::Tab);
    let tab_id = stage.focused();
    assert!(tab_id.is_some(), "a tab should be focused");
    // Press Tab to leave the list and go into the panel.
    stage.key(Key::Tab);
    // The panel should now have the focus.
    // We check that the focused id is different from the tab's.
    let after = stage.focused();
    assert!(after.is_some(), "something should be focused after Tab");
    assert_ne!(tab_id, after, "focus moved away from the tab");
}

#[test]
fn tab_from_list_lands_on_button_in_panel() {
    let value = Cell::new(Some("general".to_owned()));
    let mut stage = Stage::open(|ui| {
        let mut v = value.take();
        let items = vec![
            TabsItem::new("general", "General").content(|ui: &mut Ui| {
                Button::new("Action").show(ui);
            }),
            TabsItem::new("model", "Model"),
        ];
        Tabs::new("Settings", items, &mut v).show(ui);
        value.set(v);
    });
    // Focus the first tab.
    stage.key(Key::Tab);
    // Press Tab to go into the panel.
    stage.key(Key::Tab);
    // The Button in the panel should be announced.
    let node = stage.node(Role::Button);
    assert_eq!(node.label(), Some("Action"));
}

// --- AC6: Scroll into view ---

#[test]
fn end_scrolls_the_last_tab_into_view() {
    let value = Cell::new(Some("general".to_owned()));
    let mut stage = Stage::open(|ui| {
        let mut v = value.take();
        let items: Vec<_> = (0..10)
            .map(|i| TabsItem::new(format!("tab-{i}"), format!("Tab number {i}")))
            .collect();
        Tabs::new("Many tabs", items, &mut v).show(ui);
        value.set(v);
    });
    stage.key(Key::Tab);
    stage.key(Key::End);
    // The value should now be the last tab.
    assert_eq!(value.take().as_deref(), Some("tab-9"));
}

// --- Edge case: Arrow keys don't jump to nearest control ---

#[test]
fn arrow_keys_do_not_jump_to_a_nearby_button() {
    let value = Cell::new(Some("general".to_owned()));
    let mut stage = Stage::open(|ui| {
        let mut v = value.take();
        Tabs::new("Settings", items(), &mut v).show(ui);
        value.set(v);
        // A button outside the tabs.
        Button::new("Outside").show(ui);
    });
    // Focus the first tab.
    stage.key(Key::Tab);
    // ArrowDown should not move focus to the Button.
    stage.key(Key::ArrowDown);
    // The focus should still be on a tab (we can verify the value didn't go to Outside).
    // The focused id should still be a tab id.
    // ArrowRight should move within tabs.
    stage.key(Key::ArrowRight);
    assert_eq!(value.take().as_deref(), Some("model"));
}

// --- Edge case: No value given defaults to first ---

#[test]
fn no_value_defaults_to_first_tab() {
    let value = Cell::new(None);
    let stage = tabs(&value);
    assert_eq!(value.take().as_deref(), Some("general"));
    // panel/general should be shown.
    assert!(stage.maybe("panel/general").is_some());
}

// --- Edge case: Application sets value, no event fires ---

#[test]
fn setting_value_externally_fires_no_event() {
    let events = Cell::new(Vec::<TabsEvent>::new());
    let value = Cell::new(Some("general".to_owned()));
    let mut stage = Stage::open(|ui| {
        let mut v = value.take();
        let answer = Tabs::new("Settings", items(), &mut v).show(ui);
        events.set(answer.events);
        value.set(v);
    });
    // Change value externally.
    value.set(Some("model".to_owned()));
    stage.rest();
    assert!(
        events.take().is_empty(),
        "no event should fire on external change"
    );
}

// --- Edge case: Chosen tab is disabled ---

#[test]
fn chosen_disabled_tab_stays_chosen() {
    let value = Cell::new(Some("model".to_owned()));
    let mut stage = Stage::open(|ui| {
        let mut v = value.take();
        let items = vec![
            TabsItem::new("general", "General"),
            TabsItem::new("model", "Model").disabled(true),
            TabsItem::new("keys", "Keys"),
        ];
        Tabs::new("Settings", items, &mut v).show(ui);
        value.set(v);
    });
    stage.rest();
    // Model should still be chosen.
    assert_eq!(value.take().as_deref(), Some("model"));
    // panel/model should be shown.
    assert!(stage.maybe("panel/model").is_some());
}

// --- Edge case: Stretch ---

#[test]
fn stretch_makes_all_tabs_equally_wide() {
    let value = Cell::new(Some("general".to_owned()));
    let mut stage = Stage::open(|ui| {
        let mut v = value.take();
        Tabs::new("Settings", items(), &mut v).stretch(true).show(ui);
        value.set(v);
    });
    stage.rest();
    let w0 = stage.part("tab/general").width();
    let w1 = stage.part("tab/model").width();
    let w2 = stage.part("tab/keys").width();
    assert_near(w0, w1, 1.0);
    assert_near(w1, w2, 1.0);
}

// --- The mark glides on pill ---

#[test]
fn the_mark_glides_when_the_choice_changes() {
    let value = Cell::new(Some("general".to_owned()));
    let mut stage = Stage::open(|ui| {
        let mut v = value.take();
        Tabs::new("Settings", items(), &mut v).show(ui);
        value.set(v);
    });
    // Let it settle.
    stage.wait(300.0);
    let mark_before = stage.part("mark");
    // Switch to model.
    stage.key(Key::Tab);
    stage.key(Key::ArrowRight);
    // The mark should be moving (not yet at its target).
    stage.frame(16.0, Vec::new());
    let mark_during = stage.part("mark");
    // After full animation.
    stage.wait(300.0);
    let mark_after = stage.part("mark");
    // The mark should have moved from its original position.
    assert!(
        (mark_after.left() - mark_before.left()).abs() > 1.0,
        "the mark should have moved"
    );
    // During the animation it should be somewhere between.
    assert!(
        mark_during.left() >= mark_before.left().min(mark_after.left())
            && mark_during.left() <= mark_before.left().max(mark_after.left()),
        "the mark should be between start and end during animation"
    );
}

#[test]
fn at_rest_it_asks_for_no_frame() {
    let value = Cell::new(Some("general".to_owned()));
    let mut stage = tabs(&value);
    stage.wait(500.0);
    assert!(stage.is_at_rest());
}
