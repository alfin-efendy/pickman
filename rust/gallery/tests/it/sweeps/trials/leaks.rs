//! What opens and closes leaves nothing behind.

use eframe::egui::{Area, Id, Order, Sense, Ui};
use pickman_gallery::options::{Emit, Options};
use serde_json::json;

use super::super::leaks::{leaves_nothing_behind, pages_that_open};
use super::{said, trial};
use crate::trials::{SIZE, piece};

/// How often the panel has been opened, this time included.
fn openings(ui: &Ui, is_open: bool) -> u32 {
    let (last, count) = (Id::unique("was open"), Id::unique("openings"));
    ui.data_mut(|data| {
        let was_open = data.get_temp(last).unwrap_or(false);
        data.insert_temp(last, is_open);
        let count = data.get_temp_mut_or_default::<u32>(count);
        *count += u32::from(is_open && !was_open);
        *count
    })
}

/// A panel that does one thing wrong, which the option `leaves` names.
fn panel(ui: &mut Ui, options: &mut Options, _: &mut Emit<'_>) {
    piece(ui, "trigger", SIZE, Sense::click());
    let is_open = options.flag("open") == Some(true);
    let openings = openings(ui, is_open);
    let leaves = options.text("leaves").unwrap_or_default();
    if is_open && leaves != "out the panel" {
        let id = Id::unique("panel");
        let id = if leaves == "a layer" {
            id.with(openings)
        } else {
            id
        };
        Area::new(id).order(Order::Foreground).show(ui.ctx(), |ui| {
            piece(ui, "panel", SIZE, Sense::click());
        });
        if leaves == "a value" || leaves == "a value now and then" && openings % 3 == 0 {
            ui.data_mut(|data| data.insert_temp(id.with(openings), openings));
        }
    } else if leaves == "a request" && openings > 100 {
        ui.ctx().request_repaint();
    }
}

fn swept(leaves: &str) -> String {
    let example = json!({ "name": "panel", "with": { "open": false, "leaves": leaves } });
    said(&trial(panel, &example), leaves_nothing_behind)
}

#[test]
fn a_panel_that_leaves_nothing_behind_passes() {
    assert_eq!(swept("nothing"), "");
}

#[test]
fn a_panel_that_keeps_one_value_for_each_opening_is_found() {
    let said = swept("a value");
    assert!(
        said.starts_with("trial, panel: after 200 openings egui remembers "),
        "{said}"
    );
    assert!(!said.contains("layers"), "{said}");
}

#[test]
fn a_panel_that_keeps_a_value_only_at_every_third_opening_is_found() {
    let said = swept("a value now and then");
    assert!(said.contains("after 200 openings egui remembers "), "{said}");
}

#[test]
fn a_page_on_which_nothing_opens_is_found() {
    assert_eq!(
        swept("out the panel"),
        "trial, panel: nothing opens when `open` is set"
    );
}

#[test]
fn a_panel_with_a_new_layer_for_each_opening_is_found() {
    let said = swept("a layer");
    // Beside that of the page, two for each turn.
    assert!(
        said.contains("egui knows 401 layers, and 3 after the first closing"),
        "{said}"
    );
}

#[test]
fn a_page_that_still_asks_for_frames_is_found() {
    let said = swept("a request");
    assert!(
        said.contains("after 200 openings something still moves"),
        "{said}"
    );
}

#[test]
fn every_page_that_opens_something_is_swept_once() {
    let pages: Vec<_> = pages_that_open().into_iter().map(|shown| shown.page).collect();
    assert!(pages.contains(&"popover".to_owned()), "{pages:?}");
    assert!(!pages.contains(&"button".to_owned()), "{pages:?}");
}
