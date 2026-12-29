//! A text that is hidden as a whole. egui paints no Label that its clip hides, so only the tree for screen
//! readers still tells of it.

use eframe::egui::{
    Align2, Button, Color32, FontId, Label, Pos2, Rect, Role, ScrollArea, Sense, Ui, UiBuilder, WidgetInfo,
    vec2,
};
use pickman_gallery::options::{Emit, Options};
use serde_json::json;

use super::size::{LONG, assert_holds, says};
use super::{on_the_page, plain, trial};
use crate::trials::{SIZE, piece, piece_at};

/// Draws in a box that cuts whatever stands outside it.
fn boxed(ui: &mut Ui, height: f32, draw: impl FnOnce(&mut Ui)) {
    let place = piece(ui, "list", vec2(208.0, height), Sense::empty()).rect;
    let mut inside = ui.new_child(UiBuilder::new().max_rect(place));
    inside.set_clip_rect(place);
    draw(&mut inside);
}

fn rows(ui: &mut Ui) {
    ui.spacing_mut().item_spacing.y = 12.0;
    for row in ["Small", "Default", "Large"] {
        ui.add(Label::new(row));
    }
}

/// A list whose height was calculated for the rows, or for one row too few.
fn list(ui: &mut Ui, options: &mut Options, _: &mut Emit<'_>) {
    let height = options.number("height").unwrap_or_default();
    if options.flag("scrolls") == Some(true) {
        ScrollArea::vertical().max_height(height).show(ui, rows);
    } else {
        boxed(ui, height, rows);
    }
}

#[test]
fn a_row_that_its_list_hides_as_a_whole_is_named() {
    let of = |height: f32, scrolls: bool| {
        let example = json!({ "name": "low", "with": { "height": height, "scrolls": scrolls } });
        says(&on_the_page("select", list, &example))
    };
    assert_eq!(of(80.0, false), "");
    assert_eq!(of(52.0, false), "select, low: the text \"Large\" is cut");
    assert_eq!(of(52.0, true), "");
}

/// Sixty rows, of which most stand out of sight at the start, beside a box of which one row does.
fn long_list(ui: &mut Ui, options: &mut Options, _: &mut Emit<'_>) {
    ScrollArea::vertical().max_height(160.0).show(ui, |ui| {
        for row in 0..60 {
            let mut name = format!("Region {row}");
            // Not all of them are equally wide.
            name.extend(core::iter::repeat_n('.', row % 7));
            ui.add(Label::new(name));
        }
    });
    if options.flag("boxed") == Some(true) {
        boxed(ui, 24.0, |ui| {
            ui.add(Label::new("Copy"));
            ui.add_space(12.0);
            ui.add(Label::new("Remove"));
        });
    }
}

#[test]
fn rows_that_the_wheel_brings_are_not_hidden_however_many_there_are() {
    let of = |boxed: bool| {
        let example = json!({ "name": "long", "with": { "boxed": boxed } });
        says(&trial(long_list, &example))
    };
    assert_eq!(of(false), "");
    assert_eq!(of(true), "trial, long: the text \"Remove\" is cut");
}

/// The last row stands below what can be scrolled to.
#[test]
fn a_row_that_the_wheel_does_not_reach_is_named() {
    let short = trial(
        |ui, _, _| {
            ScrollArea::vertical().max_height(60.0).show(ui, |ui| {
                let (_, place) = ui.allocate_space(vec2(208.0, 100.0));
                for (row, name) in ["Small", "Default", "Large"].into_iter().enumerate() {
                    let start = place.min + vec2(0.0, 40.0 * row as f32 + if row == 2 { 60.0 } else { 0.0 });
                    let row = Rect::from_min_size(start, vec2(208.0, 16.0));
                    ui.new_child(UiBuilder::new().max_rect(row)).add(Label::new(name));
                }
            });
        },
        &plain(),
    );
    assert_eq!(says(&short), "trial, plain: the text \"Large\" is cut");
}

/// A dialog whose content scrolls, with a list in it that scrolls too and lies below the pointer. The last
/// text stands behind both, painted by egui or by the component. With `short`, the list ends before its own
/// last row does.
fn one_in_another(ui: &mut Ui, options: &mut Options, _: &mut Emit<'_>) {
    let is_painted = options.flag("painted") == Some(true);
    let height = if options.flag("low") == Some(true) {
        30.0
    } else {
        16.0
    };
    ScrollArea::vertical().max_height(120.0).show(ui, |ui| {
        ScrollArea::vertical()
            .id_salt("list")
            .max_height(110.0)
            .show(ui, |ui| {
                for row in 0..20 {
                    ui.add(Label::new(format!("Region {row}")));
                }
                if options.flag("short") == Some(true) {
                    let (_, place) = ui.allocate_space(vec2(208.0, 8.0));
                    let row = Rect::from_min_size(place.min, vec2(208.0, 16.0));
                    let mut inside = ui.new_child(UiBuilder::new().max_rect(row));
                    inside.add(Label::new("Region 20"));
                }
            });
        let (_, place) = ui.allocate_space(vec2(208.0, 40.0));
        let row = Rect::from_min_size(place.left_bottom() - vec2(0.0, 16.0), vec2(208.0, height));
        if is_painted {
            let font = FontId::proportional(14.0);
            ui.painter().text(
                row.left_bottom(),
                Align2::LEFT_BOTTOM,
                "The end",
                font,
                Color32::BLACK,
            );
        } else {
            let mut inside = ui.new_child(UiBuilder::new().max_rect(row));
            inside.add_space(height - 16.0);
            inside.add(Label::new("The end"));
        }
    });
}

#[test]
fn a_list_in_a_list_does_not_keep_the_wheel() {
    for painted in [true, false] {
        let of = |low: bool| {
            let example = json!({ "name": "inner", "with": { "painted": painted, "low": low } });
            says(&on_the_page("dialog", one_in_another, &example))
        };
        assert_eq!(of(false), "", "painted: {painted}");
        assert_eq!(
            of(true),
            "dialog, inner: the text \"The end\" is cut",
            "painted: {painted}"
        );
    }
    // The dialog moves its list, and with it the row that the list hides.
    let short = json!({ "name": "inner", "with": { "painted": true, "short": true } });
    let said = says(&on_the_page("dialog", one_in_another, &short));
    assert_eq!(said, "dialog, inner: the text \"Region 20\" is cut");
}

#[test]
fn a_button_that_is_out_of_sight_is_named_too() {
    let hidden = trial(
        |ui, _, _| {
            boxed(ui, 24.0, |ui| {
                ui.add_space(40.0);
                ui.add(Button::new("Add command"));
            });
        },
        &plain(),
    );
    assert!(says(&hidden).contains("\"Add command\" is cut"));
}

/// Rows that take a press beyond their edges, as section 1 lets them, and that are painted only when they
/// can be seen. The list cuts what lies beyond its own edges. With `short`, it ends before the text of its
/// last row does.
fn pressed_beyond(ui: &mut Ui, options: &mut Options, _: &mut Emit<'_>) {
    let is_short = options.flag("short") == Some(true);
    ScrollArea::both().max_height(100.0).show(ui, |ui| {
        ui.spacing_mut().item_spacing.y = 0.0;
        let height = if is_short { 236.0 } else { 240.0 };
        let (_, place) = ui.allocate_space(vec2(208.0, height));
        for row in 0..10 {
            let start = place.min + vec2(0.0, 24.0 * row as f32);
            let drawn = Rect::from_min_size(start, vec2(208.0, 24.0));
            let response = piece_at(ui, &format!("row/{row}"), drawn.expand(8.0), Sense::click());
            let name = format!("Row {row}");
            response.widget_info(|| WidgetInfo::labeled(Role::ListBoxOption, true, &name));
            if ui.is_rect_visible(drawn) {
                let font = FontId::proportional(14.0);
                ui.painter().text(
                    drawn.left_bottom(),
                    Align2::LEFT_BOTTOM,
                    name,
                    font,
                    Color32::BLACK,
                );
            }
        }
    });
}

#[test]
fn the_last_row_counts_by_its_text_and_not_by_its_press_area() {
    let of = |short: bool| {
        let example = json!({ "name": "rows", "with": { "short": short } });
        says(&on_the_page("select", pressed_beyond, &example))
    };
    assert_eq!(of(false), "");
    assert_eq!(of(true), "select, rows: the text \"Row 9\" is cut");
}

/// Forty rows, of which one that is out of sight is too long for the list, and wraps or not.
#[test]
fn a_row_out_of_sight_that_its_list_cuts_at_the_side_is_named() {
    fn list(ui: &mut Ui, options: &mut Options, _: &mut Emit<'_>) {
        let wraps = options.flag("wraps") == Some(true);
        boxed(ui, 100.0, |ui| {
            ScrollArea::vertical().show(ui, |ui| {
                for row in 0..40 {
                    let text = if row == 30 {
                        LONG.to_owned()
                    } else {
                        format!("Region {row}")
                    };
                    let text = Label::new(text);
                    ui.add(if wraps { text.wrap() } else { text.extend() });
                }
            });
        });
    }
    let of = |wraps: bool| {
        let example = json!({ "name": "long", "with": { "wraps": wraps } });
        says(&on_the_page("select", list, &example))
    };
    assert_eq!(of(true), "");
    assert_eq!(of(false), format!("select, long: the text \"{LONG}\" is cut"));
}

/// Names that nobody has to see: that of a control which shows only an icon, that of a list, and what is
/// announced from a place without a size.
#[test]
fn a_name_that_is_only_announced_is_not_hidden() {
    let announced = trial(
        |ui, _, _| {
            let list = piece(ui, "list", vec2(208.0, 40.0), Sense::empty());
            list.widget_info(|| WidgetInfo::labeled(Role::Group, true, "Commands"));
            let icon = piece(ui, "close", SIZE, Sense::click());
            icon.widget_info(|| WidgetInfo::labeled(Role::Button, true, "Close"));
            ui.painter().text(
                icon.rect.center(),
                Align2::CENTER_CENTER,
                "x",
                FontId::proportional(14.0),
                Color32::BLACK,
            );
            let nowhere = Rect::from_min_size(Pos2::new(-10.0, -10.0), vec2(0.0, 0.0));
            let result = ui.interact(nowhere, ui.unique_id().with("result"), Sense::empty());
            result.widget_info(|| WidgetInfo::labeled(Role::Status, true, "3 results"));
        },
        &plain(),
    );
    assert_holds(&announced);
}
