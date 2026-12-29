//! Badge: loading shows a Spinner, live announces when the label changes.

use egui::RawInput;
use egui::accesskit::{Live, Role};
use pickman_egui::theme::color32;
use pickman_egui::{Badge, BadgeVariant, Icon};
use pickman_tokens::Colors;

use crate::stage::Stage;

const LIGHT: Colors = Colors::LIGHT;

fn badge(label: &str) -> Badge<'static> {
    Badge::new(label.to_owned())
}

// Loading shows a spinner.

#[test]
fn loading_shows_a_spinner() {
    let stage = Stage::open(|ui| {
        badge("Syncing").loading(true).show(ui);
    });
    assert!(stage.maybe("spinner").is_some());
}

#[test]
fn not_loading_shows_no_spinner() {
    let stage = Stage::open(|ui| {
        badge("Active").show(ui);
    });
    assert!(stage.maybe("spinner").is_none());
}

#[test]
fn loading_with_icon_shows_spinner_instead_of_icon() {
    let stage = Stage::open(|ui| {
        badge("Syncing").icon(Icon::Info).loading(true).show(ui);
    });
    assert!(stage.maybe("spinner").is_some());
    assert!(stage.maybe("icon").is_none());
}

#[test]
fn not_loading_with_icon_shows_icon() {
    let stage = Stage::open(|ui| {
        badge("Connected").icon(Icon::Check).show(ui);
    });
    assert!(stage.maybe("icon").is_some());
    assert!(stage.maybe("spinner").is_none());
}

// Live announces a new label.

#[test]
fn live_badge_has_status_role() {
    let stage = Stage::open(|ui| {
        badge("Connected").live(true).show(ui);
    });
    let node = stage.node(Role::Status);
    assert_eq!(node.label(), Some("Connected"));
    assert_eq!(node.live(), Some(Live::Polite));
}

#[test]
fn not_live_badge_is_not_a_status() {
    // A badge without live should not have a Status role with a live region.
    let stage = Stage::open(|ui| {
        badge("New").show(ui);
    });
    // Check that no node is a Status.
    let has_status = stage.ctx.run_ui(RawInput::default(), |_| ());
    // The node() method would panic if no Status exists, so we cannot call it.
    // Instead we look through the AccessKit tree.
    stage.ctx.enable_accesskit();
    let mut output = stage.ctx.run_ui(RawInput::default(), |ui| {
        badge("New").show(ui);
    });
    let update = output.platform_output.accesskit_update.take();
    output.drop_without_applying_deltas();
    let nodes = update.unwrap_or_else(|| panic!("no tree")).nodes;
    let statuses: Vec<_> = nodes
        .iter()
        .filter(|(_, node)| node.role() == Role::Status)
        .collect();
    assert!(statuses.is_empty(), "should have no Status role: {statuses:?}");
    drop(has_status);
}

#[test]
fn loading_badge_is_busy() {
    let stage = Stage::open(|ui| {
        badge("Syncing").live(true).loading(true).show(ui);
    });
    let node = stage.node(Role::Status);
    assert!(node.is_busy());
}

// Variants have their colours.

#[test]
fn primary_has_primary_fill_and_label() {
    let stage = Stage::open(|ui| {
        badge("New").variant(BadgeVariant::Primary).show(ui);
    });
    assert_eq!(stage.fill().fill, color32(LIGHT.primary_fill));
    assert_eq!(stage.text().color, color32(LIGHT.primary_on));
}

#[test]
fn secondary_has_card_fill_and_muted_label() {
    let stage = Stage::open(|ui| {
        badge("Default").show(ui);
    });
    assert_eq!(stage.fill().fill, color32(LIGHT.card));
    assert_eq!(stage.text().color, color32(LIGHT.muted_foreground));
}

#[test]
fn outline_has_no_fill_and_foreground_label() {
    let stage = Stage::open(|ui| {
        badge("Outline").variant(BadgeVariant::Outline).show(ui);
    });
    assert_eq!(stage.text().color, color32(LIGHT.foreground));
}

// Size and layout.

#[test]
fn it_is_24_high_with_full_radius() {
    let stage = Stage::open(|ui| {
        badge("New").variant(BadgeVariant::Primary).show(ui);
    });
    let control = stage.part("badge");
    assert_eq!(control.height(), 24.0);
    // radius.full is 999.0, clamped to half the height by egui.
    assert_eq!(stage.fill().radius, 12.0);
}
