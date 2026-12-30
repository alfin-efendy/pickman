//! What opens and closes leaves nothing behind.

use eframe::egui::{Area, AreaState, Id, LayerId, Order, Sense, Ui, pos2};
use pickman_egui::Popover;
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

/// A component whose panel does one thing wrong, which the option `leaves` names.
fn component(ui: &mut Ui, options: &mut Options, _: &mut Emit<'_>) {
    let is_open = options.flag("open") == Some(true);
    let openings = openings(ui, is_open);
    let leaves = options.text("leaves").unwrap_or_default();
    let id = Id::unique("panel");
    let is_other = leaves == "a layer";
    let id = if is_other { id.with(openings) } else { id };
    match leaves {
        "out the panel" | "only a layer" => {
            piece(ui, "trigger", SIZE, Sense::click());
        }
        "the panel" => a_panel(ui, id, openings > 0),
        _ => a_panel(ui, id, is_open),
    }
    if is_open && leaves == "only a layer" {
        // As a panel would do it that says where it stands, and draws nothing there.
        let layer = LayerId::new(Order::Foreground, id);
        ui.memory_mut(|memory| memory.areas_mut().set_state(layer, AreaState::default()));
    }
    if leaves == "a card from the start" || leaves == "a card" && openings > 0 {
        let card = Area::new(Id::unique("card")).order(Order::Foreground);
        card.fixed_pos(pos2(4.0, 4.0))
            .show(ui.ctx(), |ui| ui.label("Still here"));
    }
    if is_open && (leaves == "a value" || leaves == "a value now and then" && openings % 3 == 0) {
        ui.data_mut(|data| data.insert_temp(id.with(openings), openings));
    }
    if !is_open && leaves == "a request" && openings > 100 {
        ui.ctx().request_repaint();
    }
}

/// A panel of the kit.
fn a_panel(ui: &mut Ui, id: Id, mut is_open: bool) {
    let popover = Popover::new("Trial").id(id).open(&mut is_open);
    let popover = popover.trigger(|ui| {
        piece(ui, "trigger", SIZE, Sense::click());
    });
    popover.show(ui, |ui| {
        piece(ui, "content", SIZE, Sense::click());
    });
}

fn swept(leaves: &str) -> String {
    let example = json!({ "name": "panel", "with": { "open": false, "leaves": leaves } });
    said(&trial(component, &example), leaves_nothing_behind)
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
    assert!(!said.contains("layer"), "{said}");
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

/// Something comes and goes with it, and that is no panel.
#[test]
fn a_page_on_which_only_an_empty_layer_opens_is_found() {
    assert_eq!(
        swept("only a layer"),
        "trial, panel: nothing opens when `open` is set"
    );
}

#[test]
fn a_panel_that_never_closes_is_found() {
    assert_eq!(
        swept("the panel"),
        "trial, panel: the panel is still open after it was closed"
    );
}

/// The panel itself comes and goes as it should, and hides the other one from a count of what is there.
#[test]
fn a_card_that_stays_over_the_page_is_found() {
    assert_eq!(
        swept("a card"),
        "trial, panel: a layer still stands over the page after it was closed"
    );
}

#[test]
fn a_card_that_was_there_before_the_first_opening_is_found() {
    assert_eq!(
        swept("a card from the start"),
        "trial, panel: a layer stands over the page before anything opens"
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
