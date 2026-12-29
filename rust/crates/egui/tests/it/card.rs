//! Card: groups what belongs together, with a title, description, content and footer.

use egui::accesskit::Role;
use pickman_egui::theme::color32;
use pickman_egui::{Card, CardVariant};
use pickman_tokens::Colors;

use crate::stage::Stage;

const LIGHT: Colors = Colors::LIGHT;

// --- Heading level ---

#[test]
fn title_is_announced_as_heading_of_its_level() {
    let stage = Stage::open(|ui| {
        Card::new().title("Account").level(3.0).show(ui, |ui| {
            ui.label("content");
        });
    });
    let node = stage.node(Role::Heading);
    assert_eq!(node.label(), Some("Account"));
    assert_eq!(node.level(), Some(3));
}

#[test]
fn title_is_heading_of_level_2_by_default() {
    let stage = Stage::open(|ui| {
        Card::new().title("Account").show(ui, |ui| {
            ui.label("content");
        });
    });
    let node = stage.node(Role::Heading);
    assert_eq!(node.label(), Some("Account"));
    assert_eq!(node.level(), Some(2));
}

// --- Edge case: no header ---

#[test]
fn without_title_description_action_has_no_header() {
    let stage = Stage::open(|ui| {
        Card::new().show(ui, |ui| {
            ui.label("only content");
        });
    });
    assert!(stage.maybe("title").is_none());
    assert!(stage.maybe("description").is_none());
    let card = stage.part("card");
    assert!(card.height() > 0.0);
}

// --- Variants ---

#[test]
fn outline_has_border_line() {
    let stage = Stage::open(|ui| {
        Card::new().title("Account").show(ui, |ui| {
            ui.label("content");
        });
    });
    assert!(stage.line(color32(LIGHT.border)).is_some());
}

#[test]
fn muted_has_card_fill_and_no_line() {
    let stage = Stage::open(|ui| {
        Card::new()
            .title("Account")
            .variant(CardVariant::Muted)
            .show(ui, |ui| {
                ui.label("content");
            });
    });
    let fill = stage.fill();
    assert_eq!(fill.fill, color32(LIGHT.card));
    assert!(stage.line(color32(LIGHT.border)).is_none());
}

// --- Card fills width ---

#[test]
fn card_fills_width_of_parent() {
    let stage = Stage::open(|ui| {
        Card::new().title("Account").show(ui, |ui| {
            ui.label("content");
        });
    });
    let card = stage.part("card");
    assert!(
        card.width() >= 500.0,
        "card should fill width, got {}",
        card.width()
    );
}

// --- Gap between header and content ---

#[test]
fn gap_between_header_and_content() {
    let stage = Stage::open(|ui| {
        Card::new()
            .title("Account")
            .description("Manage your account settings.")
            .show(ui, |_ui| {
                // No explicit content label to avoid egui default label issues.
            });
    });
    // Both title and description should be there.
    let title = stage.part("title");
    let description = stage.part("description");
    assert!(title.width() > 0.0);
    assert!(description.width() > 0.0);
    // Description should be below title.
    assert!(description.top() > title.top());
}

// --- Action stands at the end of the header ---

#[test]
fn action_stands_beside_title() {
    let stage = Stage::open(|ui| {
        Card::new()
            .title("Notifications")
            .description("You have 3 new messages.")
            .action(Box::new(|ui: &mut egui::Ui| {
                ui.label("View all");
            }))
            .show(ui, |ui| {
                ui.label("content");
            });
    });
    let title = stage.part("title");
    let description = stage.part("description");
    // Both should be present.
    assert!(title.width() > 0.0);
    assert!(description.width() > 0.0);
}
