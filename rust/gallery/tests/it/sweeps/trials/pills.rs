//! The items of Tabs and Toggle Group, whose labels stand a second time in the pill: section 3 of
//! `components.md` lets a text change its colour at the edge of the pill that glides below it. The first
//! trial of it stands in `size`.

use eframe::egui::text::{LayoutJob, TextWrapping};
use eframe::egui::{
    Color32, CornerRadius, FontId, Id, Painter, Rect, Role, ScrollArea, Sense, Ui, UiBuilder, WidgetInfo,
    vec2,
};
use pickman_gallery::mounts::Mount;
use pickman_gallery::options::{Emit, Options};
use serde_json::{Value as Json, json};

use super::on_the_page;
use super::size::{assert_holds, says};
use crate::trials::piece;

/// A name that ends with an ellipsis when it is wider than `room`.
fn on_one_line(name: &str, room: f32, color: Color32) -> LayoutJob {
    let mut job = LayoutJob::simple_singleline(name.to_owned(), FontId::proportional(14.0), color);
    job.wrap = TextWrapping::truncate_at_width(room);
    job
}

/// The same in the middle of its item.
pub fn label(painter: &Painter, name: &str, item: Rect, room: f32, color: Color32) {
    let galley = painter.layout_job(on_one_line(name, room, color));
    painter.galley(item.center() - galley.size() / 2.0, galley, color);
}

/// Three items with `stretch` in a window that is too narrow for their names, and a pill on its way from
/// the first to the second. With `whole`, the names in the pill have no ellipsis and end at its edge. All
/// begin at the left, so that the letters of both lie upon each other.
fn stretched(ui: &mut Ui, options: &Options, role: Role) {
    let whole = options.flag("whole") == Some(true);
    let names = ["Follow the system", "Always light", "Always dark"];
    let wide = ui.available_width() / 3.0;
    let places = ui.horizontal(|ui| {
        ui.spacing_mut().item_spacing.x = 0.0;
        names.map(|name| {
            let item = piece(ui, &format!("item/{name}"), vec2(wide, 32.0), Sense::click());
            item.widget_info(|| WidgetInfo::selected(role, true, false, name));
            item.rect
        })
    });
    let places = places.inner;
    let half = vec2(wide / 2.0, 0.0);
    let in_the_pill = ui.painter().with_clip_rect(places[0].translate(half));
    let write = |painter: &Painter, name: &str, item: Rect, room: f32| {
        let galley = painter.layout_job(on_one_line(name, room, Color32::BLACK));
        painter.galley(item.min + vec2(14.0, 8.0), galley, Color32::BLACK);
    };
    for (name, place) in names.into_iter().zip(places) {
        let room = place.width() - 28.0;
        write(ui.painter(), name, place, room);
        write(
            &in_the_pill,
            name,
            place,
            if whole { f32::INFINITY } else { room },
        );
    }
}

#[test]
fn a_label_with_an_ellipsis_may_stand_a_second_time_in_the_pill() {
    let pages: [(&str, Mount); 2] = [
        ("toggle-group", |ui, options, _| {
            stretched(ui, options, Role::RadioButton);
        }),
        ("tabs", |ui, options, _| stretched(ui, options, Role::Tab)),
    ];
    for (page, mount) in pages {
        let of = |whole: bool| {
            let window = json!({ "width": 640, "height": 400 });
            let example = json!({ "name": "stretch", "with": { "whole": whole }, "window": window });
            on_the_page(page, mount, &example)
        };
        assert_holds(&of(false));
        // The pill shows letters that the label does not have, and cuts them.
        let said = says(&of(true));
        assert!(said.contains("\"Always light\" is cut"), "{page}: {said}");
    }
}

/// Twelve items in a list that is too narrow for them, and scrolls sideways or not. Each of the `chosen`
/// has a pill, with every label a second time in it, or only its own.
fn list(ui: &mut Ui, options: &Options, chosen: &[usize], has_every_label: bool) {
    let draw = |ui: &mut Ui| {
        ui.horizontal(|ui| {
            let mut items = Vec::new();
            for index in 0..12 {
                let name = format!("Settings {index}");
                let item = piece(ui, &format!("item/{index}"), vec2(110.0, 32.0), Sense::click());
                item.widget_info(|| WidgetInfo::selected(Role::Button, true, false, &name));
                items.push((name, item.rect));
            }
            for (name, item) in &items {
                label(ui.painter(), name, *item, f32::INFINITY, Color32::BLACK);
            }
            for index in chosen {
                let pill = items[*index].1;
                // Of a pill that is scrolled out of sight nothing is left, and its clip has no size.
                let inside = ui.painter().with_clip_rect(pill.intersect(ui.clip_rect()));
                inside.rect_filled(pill, CornerRadius::same(16), Color32::BLACK);
                let copies = items.iter().enumerate();
                for (_, (name, item)) in copies.filter(|(copy, _)| has_every_label || copy == index) {
                    label(&inside, name, *item, f32::INFINITY, Color32::WHITE);
                }
            }
        });
    };
    if options.flag("scrolls") == Some(true) {
        ScrollArea::horizontal().show(ui, draw);
    } else {
        let place = piece(ui, "list", vec2(ui.available_width(), 32.0), Sense::empty()).rect;
        let mut inside = ui.new_child(UiBuilder::new().max_rect(place));
        inside.set_clip_rect(place);
        draw(&mut inside);
    }
}

/// One tab is chosen.
fn tabs(ui: &mut Ui, options: &mut Options, _: &mut Emit<'_>) {
    list(ui, options, &[0], true);
}

/// Several items are chosen, and one of them stands at the other end of the list.
fn several(ui: &mut Ui, options: &mut Options, _: &mut Emit<'_>) {
    list(ui, options, &[0, 11], false);
}

#[test]
fn a_list_with_a_pill_may_scroll() {
    let pages: [(&str, Mount); 2] = [("tabs", tabs), ("toggle-group", several)];
    for (page, mount) in pages {
        let of = |scrolls: bool| {
            let example = json!({ "name": "many", "with": { "scrolls": scrolls } });
            on_the_page(page, mount, &example)
        };
        assert_holds(&of(true));
        let said = says(&of(false));
        assert!(said.contains("\"Settings 11\" is cut"), "{page}: {said}");
        assert!(!said.contains("\"Settings 0\""), "{page}: {said}");
    }
}

/// Twelve items that each cut their own label at their edge. The list begins with the item `first`.
fn cutting(ui: &mut Ui, options: &mut Options, _: &mut Emit<'_>) {
    let wide = options.number("wide").unwrap_or_default();
    let first = options.number("first").unwrap_or_default();
    let shown = Id::unique("shown");
    let is_new = !ui.data(|data| data.get_temp::<bool>(shown).unwrap_or_default());
    ui.data_mut(|data| data.insert_temp(shown, true));
    let mut list = ScrollArea::horizontal();
    if is_new {
        list = list.horizontal_scroll_offset(first * wide);
    }
    list.show(ui, |ui| {
        ui.horizontal(|ui| {
            for index in 0..12 {
                let name = format!("Settings {index}");
                let item = piece(ui, &format!("item/{index}"), vec2(wide, 32.0), Sense::click());
                item.widget_info(|| WidgetInfo::selected(Role::Tab, true, false, &name));
                let inside = ui.painter().with_clip_rect(item.rect.intersect(ui.clip_rect()));
                label(&inside, &name, item.rect, f32::INFINITY, Color32::BLACK);
            }
        });
    });
}

#[test]
fn an_item_out_of_sight_is_judged_where_the_wheel_brings_it() {
    // The others stand on the right at first, or on the left.
    for (first, other) in [(0, 11), (11, 0)] {
        let of = |wide: f32| {
            let example = json!({ "name": "many", "with": { "wide": wide, "first": first } });
            on_the_page("tabs", cutting, &example)
        };
        assert_holds(&of(110.0));
        let said = says(&of(60.0));
        assert!(said.contains(&format!("\"Settings {other}\" is cut")), "{said}");
    }
}

/// What a chosen item shows when its label is a text of egui, which has a node of its own inside the one of
/// the item.
fn with_a_label(ui: &mut Ui, options: &mut Options, _: &mut Emit<'_>) {
    let item = piece(ui, "tab/model", vec2(110.0, 32.0), Sense::click());
    item.widget_info(|| WidgetInfo::selected(Role::Tab, true, true, "Settings"));
    let text = eframe::egui::Label::new("Settings").selectable(false);
    let place = ui.put(item.rect, text).rect;
    let pill = item.rect.with_max_x(item.rect.center().x);
    if options.flag("twice") == Some(true) {
        let mut inside = ui.new_child(UiBuilder::new().max_rect(place));
        inside.set_clip_rect(pill);
        inside.put(place, eframe::egui::Label::new("Settings").selectable(false));
    } else {
        let font = eframe::egui::TextStyle::Body.resolve(ui.style());
        let galley = ui
            .painter()
            .layout_no_wrap("Settings".to_owned(), font, Color32::WHITE);
        let start = place.center() - galley.size() / 2.0;
        ui.painter()
            .with_clip_rect(pill)
            .galley(start, galley, Color32::WHITE);
    }
}

#[test]
fn the_label_in_an_item_is_no_second_announcement() {
    let of = |twice: bool| {
        let example: Json = json!({ "name": "label", "with": { "twice": twice } });
        on_the_page("tabs", with_a_label, &example)
    };
    assert_holds(&of(false));
    let said = says(&of(true));
    assert!(said.contains("\"Settings\" is cut"), "{said}");
}
