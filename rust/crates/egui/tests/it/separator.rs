//! Separator: a line between two things.

use egui::RawInput;
use egui::accesskit::Role;
use pickman_egui::{Separator, SeparatorOrientation};

use crate::stage::Stage;

// --- Decorative is not announced ---

#[test]
fn decorative_separator_is_not_announced() {
    let stage = Stage::open(|ui| {
        Separator::new().show(ui);
    });
    // A decorative separator has role GenericContainer, never Splitter.
    // Check that no Splitter node exists.
    let mut has_splitter = false;
    stage.ctx.enable_accesskit();
    let mut output = stage.ctx.run_ui(RawInput::default(), |ui| {
        Separator::new().show(ui);
    });
    let update = output.platform_output.accesskit_update.take();
    output.drop_without_applying_deltas();
    if let Some(tree) = update {
        for (_, node) in &tree.nodes {
            if node.role() == Role::Splitter {
                has_splitter = true;
            }
        }
    }
    assert!(
        !has_splitter,
        "decorative separator should not have Splitter role"
    );
}

#[test]
fn not_decorative_is_announced_as_separator() {
    let stage = Stage::open(|ui| {
        Separator::new().decorative(false).show(ui);
    });
    let node = stage.node(Role::Splitter);
    assert_eq!(node.role(), Role::Splitter);
}

// --- Horizontal fills width ---

#[test]
fn horizontal_separator_fills_width() {
    let stage = Stage::open(|ui| {
        Separator::new().show(ui);
    });
    let line = stage.part("line");
    assert!(
        line.width() > 100.0,
        "horizontal separator should fill width, got {}",
        line.width()
    );
    assert!(
        (line.height() - 1.0).abs() < 0.5,
        "horizontal separator should be 1px high, got {}",
        line.height()
    );
}

// --- Vertical has 1px width ---

#[test]
fn vertical_separator_has_1px_width() {
    let stage = Stage::open(|ui| {
        Separator::new()
            .orientation(SeparatorOrientation::Vertical)
            .show(ui);
    });
    let line = stage.part("line");
    assert!(
        (line.width() - 1.0).abs() < 0.5,
        "vertical separator should be 1px wide, got {}",
        line.width()
    );
}
