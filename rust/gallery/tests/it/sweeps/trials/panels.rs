//! What lies over the page in a layer of its own, such as a menu, a list or a dialog.

use eframe::egui::{
    Area, Color32, Id, Label, LayerId, Order, Rect, Role, ScrollArea, Sense, TextEdit, Ui, UiBuilder,
    WidgetInfo, vec2,
};
use pickman_egui::shared::{part, use_as};
use pickman_gallery::mounts::Mount;
use serde_json::json;

use super::pills::label;
use super::size::{LONG, assert_holds, says};
use super::{on_the_page, plain};
use crate::trials::piece;

/// Something on the page as large as a row, and over it a panel with a row of an open list, whose text
/// ends with an ellipsis though it has to wrap.
fn row_over(ui: &mut Ui, below: impl FnOnce(&mut Ui) -> Rect) {
    let place = below(ui);
    let list = Area::new(Id::unique("list")).order(Order::Foreground);
    list.fixed_pos(place.min).show(ui.ctx(), |ui| {
        let row = piece(ui, "row/a", place.size(), Sense::click());
        row.widget_info(|| WidgetInfo::labeled(Role::ListBoxOption, true, LONG));
        ui.put(row.rect.shrink(4.0), Label::new(LONG).truncate());
    });
}

fn control(ui: &mut Ui, role: Role) -> Rect {
    let control = piece(ui, "control", vec2(208.0, 32.0), Sense::click());
    control.widget_info(|| WidgetInfo::labeled(role, true, "Model"));
    control.rect
}

#[test]
fn a_text_does_not_belong_to_what_lies_below_its_panel() {
    let below: [(&str, Mount); 4] = [
        ("a text field", |ui, _, _| {
            row_over(ui, |ui| {
                let mut text = "A field below it".to_owned();
                ui.add(TextEdit::singleline(&mut text).desired_width(208.0)).rect
            });
        }),
        ("a tab", |ui, _, _| row_over(ui, |ui| control(ui, Role::Tab))),
        ("a closed Select", |ui, _, _| {
            row_over(ui, |ui| control(ui, Role::ComboBox));
        }),
        ("a Button of the fixture", |ui, _, _| {
            row_over(ui, |ui| use_as(ui, "save", |ui| control(ui, Role::Button)));
        }),
    ];
    for (what, mount) in below {
        let mut shown = on_the_page("select", mount, &plain());
        shown.uses = [("save".to_owned(), "Button".to_owned())].into();
        let said = says(&shown);
        assert!(said.contains("is cut"), "{what}: {said}");
    }
}

#[test]
fn in_a_panel_the_same_rules_hold_as_on_the_page() {
    let inside: [(&str, Mount); 2] = [
        ("a text field", |ui, _, _| {
            Area::new(Id::unique("panel")).show(ui.ctx(), |ui| {
                let mut text = LONG.to_owned();
                let field = ui.add(TextEdit::singleline(&mut text).desired_width(120.0));
                part(ui, "input", &field);
            });
        }),
        ("a Button", |ui, _, _| {
            Area::new(Id::unique("panel")).show(ui.ctx(), |ui| {
                let place = control(ui, Role::Button);
                ui.put(place, Label::new(LONG).truncate());
            });
        }),
    ];
    for (what, mount) in inside {
        let said = says(&on_the_page("button", mount, &json!({ "name": what })));
        assert_eq!(said, "", "{what}");
    }
}

/// A Button that shrinks while it is pressed draws its inside in a layer that has no place of its own, so
/// that egui can scale it. Its text still belongs to it.
#[test]
fn a_text_in_a_layer_that_a_part_is_moved_in_belongs_to_that_part() {
    fn moved(ui: &mut Ui, is_linked: bool) {
        let place = control(ui, Role::Button);
        let layer = LayerId::new(ui.layer_id().order, ui.unique_id().with("inside"));
        if is_linked {
            ui.ctx().set_sublayer(ui.layer_id(), layer);
        }
        let mut inside = ui.new_child(UiBuilder::new().layer_id(layer).max_rect(place));
        inside.put(place, Label::new(LONG).truncate());
    }
    let button: [Mount; 2] = [|ui, _, _| moved(ui, true), |ui, _, _| moved(ui, false)];
    for mount in button {
        assert_holds(&on_the_page("button", mount, &plain()));
    }
    // One in a panel does not belong to the Button below the panel.
    let over: Mount = |ui, _, _| {
        let place = control(ui, Role::Button);
        let panel = Area::new(Id::unique("panel")).order(Order::Foreground);
        panel.fixed_pos(place.min).show(ui.ctx(), |ui| {
            let (_, place) = ui.allocate_space(place.size());
            let layer = LayerId::new(Order::Foreground, ui.unique_id().with("inside"));
            ui.ctx().set_sublayer(ui.layer_id(), layer);
            let mut inside = ui.new_child(UiBuilder::new().layer_id(layer).max_rect(place));
            inside.put(place, Label::new(LONG).truncate());
        });
    };
    let said = says(&on_the_page("button", over, &plain()));
    assert!(said.contains("is cut"), "{said}");
}

#[test]
fn a_row_with_an_ellipsis_may_stand_where_the_wheel_brings_it() {
    let rows: Mount = |ui, options, _| {
        let draw = |ui: &mut Ui| {
            for index in 0..12 {
                let row = piece(ui, &format!("row/{index}"), vec2(192.0, 32.0), Sense::click());
                let name = format!("{index}: {LONG}");
                row.widget_info(|| WidgetInfo::labeled(Role::MenuItem, true, &name));
                label(ui.painter(), &name, row.rect, 168.0, Color32::BLACK);
            }
        };
        if options.flag("scrolls") == Some(true) {
            ScrollArea::vertical().max_height(100.0).show(ui, draw);
        } else {
            let place = piece(ui, "panel", vec2(192.0, 100.0), Sense::empty()).rect;
            let mut inside = ui.new_child(UiBuilder::new().max_rect(place));
            inside.set_clip_rect(place);
            draw(&mut inside);
        }
    };
    let of = |scrolls: bool| {
        let example = json!({ "name": "many", "with": { "scrolls": scrolls } });
        on_the_page("dropdown-menu", rows, &example)
    };
    assert_holds(&of(true));
    let said = says(&of(false));
    assert!(said.contains(&format!("\"11: {LONG}\" is cut")), "{said}");
}
