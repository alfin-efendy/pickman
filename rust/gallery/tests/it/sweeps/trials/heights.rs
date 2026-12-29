//! At a zoom factor of 2, a window is half as high. The page scrolls, and a panel over it does not: section 2
//! of `components.md` asks that it takes the room there is and scrolls inside. The window of a trial is 600 by
//! 400 points then.

use eframe::egui::{
    Align2, Area, Button, Color32, CornerRadius, Frame, Id, Label, LayerId, Order, Role, ScrollArea, Sense,
    Ui, UiBuilder, WidgetInfo, pos2, vec2,
};
use pickman_egui::shared::{part, use_as};
use pickman_gallery::mounts::Mount;
use pickman_gallery::options::{Emit, Options};
use serde_json::{Value as Json, json};

use super::pills::label;
use super::size::{assert_holds, says};
use super::{on_the_page, plain};
use crate::trials::{SIZE, piece};

fn with(options: &Json) -> Json {
    json!({ "name": "panel", "with": options })
}

/// A dialog in the middle of the window, with as many rows as the option says. Its content scrolls in the
/// room that is left, is cut there, or takes as much room as it needs.
fn dialog(ui: &mut Ui, options: &mut Options, _: &mut Emit<'_>) {
    let rows = options.number("rows").unwrap_or_default() as usize;
    let inside = options.text("inside").unwrap_or_default().to_owned();
    let window = ui.ctx().content_rect();
    let card = Area::new(Id::unique("card")).order(Order::Foreground);
    card.anchor(Align2::CENTER_CENTER, vec2(0.0, 0.0))
        .show(ui.ctx(), |ui| {
            ui.set_width(416.0_f32.min(window.width() - 32.0));
            let shown = Frame::NONE.inner_margin(24.0).show(ui, |ui| {
                ui.add(Label::new("Add a command").wrap());
                let content = |ui: &mut Ui| {
                    for row in 0..rows {
                        let text = format!("Row {row}: the agent runs it without asking, and says so.");
                        ui.add(Label::new(text).wrap());
                    }
                };
                // What stays: the edges of the window and of the card, the title and the button.
                let room = window.height() - 2.0 * 16.0 - 2.0 * 24.0 - 80.0;
                match inside.as_str() {
                    "scrolls" => {
                        ScrollArea::vertical().max_height(room).show(ui, content);
                    }
                    "is cut" => {
                        let (_, place) = ui.allocate_space(vec2(ui.available_width(), room));
                        let mut cut = ui.new_child(UiBuilder::new().max_rect(place));
                        cut.set_clip_rect(place);
                        content(&mut cut);
                    }
                    _ => content(ui),
                }
                use_as(ui, "add", |ui| {
                    let button = ui.add(Button::new("Add command"));
                    part(ui, "control", &button);
                });
            });
            part(ui, "card", &shown.response);
        });
}

#[test]
fn a_dialog_that_is_higher_than_its_window_is_named() {
    let of = |rows: usize, inside: &str| {
        let options = json!({ "rows": rows, "inside": inside });
        says(&on_the_page("dialog", dialog, &with(&options)))
    };
    assert_eq!(of(3, ""), "");
    let high = of(30, "");
    assert!(high.contains("does not stand in its window"), "{high}");
    assert_eq!(of(30, "scrolls"), "");
    // It keeps to its window, and nothing brings the last rows there.
    let cut = of(30, "is cut");
    assert!(cut.contains("\"Row 29: the agent runs it"), "{cut}");
    assert!(!cut.contains("Add command"), "{cut}");
}

/// The rows of a menu, drawn also where nobody sees them.
fn rows(ui: &mut Ui) {
    ui.spacing_mut().item_spacing.y = 0.0;
    for row in 0..14 {
        let name = format!("Row {row}");
        let place = piece(ui, &format!("row/{row}"), vec2(192.0, 32.0), Sense::click());
        place.widget_info(|| WidgetInfo::labeled(Role::MenuItem, true, &name));
        ui.painter()
            .rect_filled(place.rect, CornerRadius::same(12), Color32::GRAY);
        label(ui.painter(), &name, place.rect, 168.0, Color32::BLACK);
    }
}

/// A trigger, and 14 rows below it or above it. With `scrolls` they take the room there is.
fn menu(ui: &mut Ui, options: &mut Options, _: &mut Emit<'_>) {
    let trigger = piece(ui, "trigger", SIZE, Sense::click());
    trigger.widget_info(|| WidgetInfo::labeled(Role::Button, true, "More"));
    let window = ui.ctx().content_rect();
    let panel = Area::new(Id::unique("panel"))
        .order(Order::Foreground)
        .constrain(false);
    let below = trigger.rect.bottom() + 8.0;
    // Else egui gives an Area no more than 400 points.
    let room = window.bottom() - 8.0 - below;
    let panel = panel.default_height(room);
    let panel = match options.text("side") {
        Some("top") => panel
            .pivot(Align2::LEFT_BOTTOM)
            .fixed_pos(pos2(trigger.rect.left(), trigger.rect.top() - 8.0)),
        _ => panel.fixed_pos(pos2(trigger.rect.left(), below)),
    };
    panel.show(ui.ctx(), |ui| {
        if options.flag("scrolls") == Some(true) {
            ScrollArea::vertical().max_height(room).show(ui, rows);
        } else {
            rows(ui);
        }
    });
}

#[test]
fn a_menu_that_leaves_its_window_is_named_at_each_end() {
    let of = |options: Json| says(&on_the_page("dropdown-menu", menu, &with(&options)));
    assert_eq!(of(json!({ "scrolls": true })), "");
    for side in ["top", "bottom"] {
        let said = of(json!({ "side": side }));
        // Once, and not for every row.
        assert_eq!(
            said.matches("does not stand in its window").count(),
            1,
            "{side}: {said}"
        );
    }
}

/// A panel in a layer that egui knows no place of, because the component draws it without an Area.
#[test]
fn a_panel_without_an_area_is_judged_by_what_it_draws() {
    fn panel(ui: &mut Ui, options: &mut Options, _: &mut Emit<'_>) {
        let window = ui.ctx().content_rect();
        let height = options.number("height").unwrap_or_default();
        let place = Align2::CENTER_CENTER.align_size_within_rect(vec2(208.0, height), window);
        let layer = LayerId::new(Order::Foreground, Id::unique("panel"));
        let builder = UiBuilder::new().layer_id(layer).max_rect(place);
        let mut inside = Ui::new(ui.ctx().clone(), Id::unique("inside"), builder);
        inside.set_clip_rect(window);
        inside
            .painter()
            .rect_filled(place, CornerRadius::same(16), Color32::GRAY);
        inside.add(Label::new("Copy"));
    }
    let of = |height: f32| {
        says(&on_the_page(
            "popover",
            panel,
            &with(&json!({ "height": height })),
        ))
    };
    assert_eq!(of(300.0), "");
    let said = of(500.0);
    assert!(said.contains("does not stand in its window"), "{said}");
}

/// The items of a list that scrolls sideways reach far out of the panel, and nobody sees them there.
#[test]
fn a_list_in_a_panel_may_scroll_sideways() {
    let tabs: Mount = |ui, _, _| {
        let panel = Area::new(Id::unique("panel")).order(Order::Foreground);
        let panel = panel.anchor(Align2::CENTER_CENTER, vec2(0.0, 0.0));
        panel.show(ui.ctx(), |ui| {
            ScrollArea::horizontal().max_width(300.0).show(ui, |ui| {
                ui.horizontal(|ui| {
                    for index in 0..12 {
                        let item = piece(ui, &format!("tab/{index}"), vec2(110.0, 32.0), Sense::click());
                        let radius = CornerRadius::same(16);
                        ui.painter().rect_filled(item.rect, radius, Color32::GRAY);
                    }
                });
            });
        });
    };
    assert_holds(&on_the_page("dialog", tabs, &plain()));
}

/// What covers the whole window, such as a scrim, stands in it.
#[test]
fn a_layer_as_large_as_the_window_fits() {
    let scrim: Mount = |ui, _, _| {
        let scrim = Area::new(Id::unique("scrim")).order(Order::Foreground);
        scrim.fixed_pos(pos2(0.0, 0.0)).show(ui.ctx(), |ui| {
            let window = ui.ctx().content_rect();
            let place = piece(ui, "scrim", window.size(), Sense::click());
            ui.painter()
                .rect_filled(place.rect, CornerRadius::ZERO, Color32::GRAY);
        });
    };
    assert_holds(&on_the_page("dialog", scrim, &plain()));
}

/// A page of 900 points, with a control at its lower end that opens a panel in the middle of the window.
fn tall(ui: &mut Ui, options: &mut Options, _: &mut Emit<'_>) {
    let height = options.number("height").unwrap_or_default();
    ui.add(Label::new("The page begins here"));
    ui.add_space(850.0);
    let id = Id::unique("open");
    if piece(ui, "trigger", SIZE, Sense::click()).clicked() {
        ui.data_mut(|data| data.insert_temp(id, true));
    }
    if ui.data(|data| data.get_temp::<bool>(id)) == Some(true) {
        let panel = Area::new(Id::unique("panel")).order(Order::Foreground);
        let panel = panel.anchor(Align2::CENTER_CENTER, vec2(0.0, 0.0));
        panel.show(ui.ctx(), |ui| {
            piece(ui, "panel", vec2(208.0, height), Sense::empty());
        });
    }
}

#[test]
fn a_step_reaches_what_stands_below_the_window() {
    let of = |height: f32| {
        let example = json!({
            "name": "tall",
            "with": { "height": height },
            "do": [{ "press": "trigger" }]
        });
        says(&on_the_page("dialog", tall, &example))
    };
    assert_eq!(of(300.0), "");
    let said = of(500.0);
    assert!(said.contains("after its steps: "), "{said}");
    assert!(said.contains("does not stand in its window"), "{said}");
}

/// In so low a window, the last row of a menu that scrolls is out of sight, and no step presses it there.
#[test]
fn a_step_on_a_row_that_its_menu_scrolls_to_is_no_fault() {
    let steps = json!([{ "hover": "row/13" }]);
    let example = json!({ "name": "last", "with": { "scrolls": true }, "do": steps });
    assert_holds(&on_the_page("dropdown-menu", menu, &example));
}
