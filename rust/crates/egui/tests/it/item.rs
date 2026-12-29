//! Item: one row with a title, description, media and actions.

use pickman_egui::theme::color32;
use pickman_egui::{Item, ItemOrientation, ItemVariant};
use pickman_tokens::Colors;

use crate::stage::Stage;

const LIGHT: Colors = Colors::LIGHT;

// --- Basic layout ---

#[test]
fn title_is_shown() {
    let stage = Stage::open(|ui| {
        Item::new("Session").show(ui);
    });
    let title = stage.part("title");
    assert!(title.width() > 0.0);
}

#[test]
fn title_and_description() {
    let stage = Stage::open(|ui| {
        Item::new("Session").description("Active since 2 hours").show(ui);
    });
    let title = stage.part("title");
    let description = stage.part("description");
    assert!(title.width() > 0.0);
    assert!(description.width() > 0.0);
    // Description is below the title.
    assert!(description.top() > title.top());
}

// --- Variants ---

#[test]
fn ghost_has_no_fill_and_no_line() {
    let stage = Stage::open(|ui| {
        Item::new("Session").show(ui);
    });
    // Ghost variant (default) has no fill and no line.
    assert!(stage.line(color32(LIGHT.border)).is_none());
}

#[test]
fn outline_has_border_line() {
    let stage = Stage::open(|ui| {
        Item::new("Session").variant(ItemVariant::Outline).show(ui);
    });
    assert!(stage.line(color32(LIGHT.border)).is_some());
}

#[test]
fn muted_has_card_fill() {
    let stage = Stage::open(|ui| {
        Item::new("Session").variant(ItemVariant::Muted).show(ui);
    });
    let fill = stage.fill();
    assert_eq!(fill.fill, color32(LIGHT.card));
}

// --- Item fills width ---

#[test]
fn item_fills_width_of_parent() {
    let stage = Stage::open(|ui| {
        Item::new("Session").show(ui);
    });
    let item = stage.part("item");
    assert!(
        item.width() >= 500.0,
        "item should fill width, got {}",
        item.width()
    );
}

// --- Vertical orientation: actions below ---

#[test]
fn vertical_orientation_puts_actions_below() {
    let stage = Stage::open(|ui| {
        Item::new("Session")
            .description("Active since 2 hours")
            .orientation(ItemOrientation::Vertical)
            .actions(Box::new(|ui: &mut egui::Ui| {
                ui.label("action");
            }))
            .show(ui);
    });
    let title = stage.part("title");
    let actions = stage.part("actions");
    // Actions should be below the title.
    assert!(
        actions.top() >= title.bottom() - 1.0,
        "actions ({}) should be below title ({})",
        actions.top(),
        title.bottom()
    );
}
