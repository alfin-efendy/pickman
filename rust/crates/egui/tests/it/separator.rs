//! Separator: what a case of its contract cannot say.

use std::cell::Cell;

use egui::accesskit::{Orientation, Role};
use egui::{Sense, Ui, vec2};
use pickman_egui::theme::color32;
use pickman_egui::{Separator, SeparatorOrientation};
use pickman_tokens::Colors;

use crate::stage::Stage;

fn vertical() -> Separator {
    Separator::new().orientation(SeparatorOrientation::Vertical)
}

#[test]
fn a_horizontal_one_is_as_wide_as_its_parent() {
    let stage = Stage::open(|ui| {
        ui.set_max_width(320.0);
        Separator::new().show(ui);
    });
    assert_eq!(stage.part("line").size(), vec2(320.0, 1.0));
    let line = stage.fill_of(stage.part("line"));
    assert_eq!(line.fill, color32(Colors::LIGHT.border));
}

/// A row in which a Separator stands between something low and something of another height.
fn row(ui: &mut Ui, height: f32) {
    ui.spacing_mut().interact_size.y = 0.0;
    ui.horizontal(|ui| {
        ui.allocate_exact_size(vec2(20.0, 10.0), Sense::empty());
        vertical().show(ui);
        ui.allocate_exact_size(vec2(20.0, height), Sense::empty());
    });
}

#[test]
fn a_vertical_one_is_as_high_as_the_row_around_it_in_every_frame() {
    let height = Cell::new(20.0);
    let mut stage = Stage::open(|ui| row(ui, height.get()));
    for wanted in [20.0, 50.0, 30.0] {
        height.set(wanted);
        // Also in the first frame, and also when the row gets lower.
        stage.frame(0.0, Vec::new());
        assert_eq!(stage.part("line").size(), vec2(1.0, wanted));
        assert_eq!(stage.fill().rect, stage.part("line"));
    }
    stage.rest();
    assert!(stage.is_at_rest());
}

#[test]
fn a_screen_reader_gets_it_only_when_it_is_not_decorative() {
    let stage = Stage::open(|ui| Separator::new().show(ui));
    let id = stage.id_of("line").accesskit_id();
    assert!(stage.nodes(Role::Splitter).is_empty());
    assert!(!stage.has_node(id));

    for (orientation, wanted) in [
        (SeparatorOrientation::Horizontal, Orientation::Horizontal),
        (SeparatorOrientation::Vertical, Orientation::Vertical),
    ] {
        let stage = Stage::open(|ui| {
            ui.set_max_height(40.0);
            Separator::new()
                .orientation(orientation)
                .decorative(false)
                .show(ui);
        });
        let node = stage.node(Role::Splitter);
        assert_eq!(node.orientation(), Some(wanted));
        // It has no word that nobody could translate.
        assert_eq!(node.label(), None);
    }
}
