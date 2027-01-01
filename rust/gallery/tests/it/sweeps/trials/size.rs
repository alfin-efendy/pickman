//! At a zoom factor of 2, no text is cut that may not be, every text is twice as large, and nothing is
//! wider than the window. The window of a trial is 1200 pixels wide, which are 600 points then.

use eframe::egui::text::LayoutJob;
use eframe::egui::{
    Align2, Area, Color32, CornerRadius, FontId, Id, Label, Order, Rect, Role, ScrollArea, Sense, TextEdit,
    Ui, Vec2, WidgetInfo, pos2, vec2,
};
use pickman_egui::shared::{part, use_as};
use pickman_gallery::mounts::Mount;
use pickman_gallery::options::{Emit, Options};
use serde_json::{Value as Json, json};

use super::super::size::{ONE_LINE, SEVERAL_LINES, holds_at_twice_the_size, page_of};
use super::{on_the_page, plain, said, trial};
use crate::runner::contract::Contract;
use crate::shown::Shown;
use crate::trials::{SIZE, piece};

pub const LONG: &str = "Save changes and run the tests of every project on this device before the next release of the kit, then tell everybody";

pub fn says(shown: &Shown) -> String {
    said(shown, holds_at_twice_the_size)
}

#[track_caller]
pub fn assert_holds(shown: &Shown) {
    assert_eq!(says(shown), "");
}

/// Its text wraps, so it needs no more than the width there is.
fn wrapping(ui: &mut Ui, _: &mut Options, _: &mut Emit<'_>) {
    ui.add(Label::new(LONG).wrap());
}

#[test]
fn a_page_whose_texts_wrap_holds() {
    assert_holds(&trial(wrapping, &plain()));
    // Also when it is higher than the window: the page scrolls.
    let high = trial(
        |ui, options, emit| {
            for _ in 0..40 {
                wrapping(ui, options, emit);
            }
        },
        &plain(),
    );
    assert_holds(&high);
}

/// A text that ends with an ellipsis where the room ends.
fn elided(ui: &mut Ui) {
    let response = ui.add(Label::new(LONG).truncate());
    part(ui, "text", &response);
}

#[test]
fn a_text_that_ends_with_an_ellipsis_is_named() {
    let cut = trial(|ui, _, _| elided(ui), &plain());
    let said = says(&cut);
    assert!(said.starts_with("trial, plain: "), "{said}");
    assert!(said.contains(&format!("\"{LONG}\" is cut")), "{said}");
}

#[test]
fn a_text_that_its_box_cuts_is_named() {
    // At the end, and at the lower edge.
    for (width, height) in [(80.0, 32.0), (200.0, 6.0)] {
        let example = json!({ "name": "box", "with": { "width": width, "height": height } });
        let cut = trial(
            |ui, options, _| {
                let size = |name| options.number(name).unwrap_or_default();
                let place = piece(ui, "box", vec2(size("width"), size("height")), Sense::empty()).rect;
                let font = FontId::proportional(14.0);
                let clipped = ui.painter().with_clip_rect(place);
                let text = "Delete every session";
                clipped.text(place.min, Align2::LEFT_TOP, text, font, Color32::BLACK);
            },
            &example,
        );
        let said = says(&cut);
        assert!(
            said.contains("\"Delete every session\" is cut"),
            "{width}: {said}"
        );
    }
}

#[test]
fn a_text_that_is_cut_only_after_the_steps_is_named() {
    let steps = json!([{ "hover": "control" }]);
    let cut = trial(
        |ui, _, _| {
            if piece(ui, "control", SIZE, Sense::hover()).hovered() {
                // No wider than the control, which else moves away from the pointer.
                ui.set_max_width(SIZE.x);
                elided(ui);
            }
        },
        &json!({ "name": "hover", "do": steps }),
    );
    let said = says(&cut);
    assert!(said.starts_with("trial, hover: after its steps: "), "{said}");
    assert!(said.contains("is cut"), "{said}");
}

/// A control with a role whose text ends with an ellipsis.
fn one_line(ui: &mut Ui, role: Role) {
    let response = piece(ui, "control", vec2(120.0, 32.0), Sense::click());
    response.widget_info(|| WidgetInfo::labeled(role, true, LONG));
    let inside = Rect::from_min_size(response.rect.min, response.rect.size());
    ui.put(inside, Label::new(LONG).truncate());
}

#[test]
fn the_one_line_texts_of_the_contracts_may_end_with_an_ellipsis() {
    let on_one_line: [(&str, Mount); 10] = [
        ("button", |ui, _, _| one_line(ui, Role::Button)),
        ("toggle", |ui, _, _| one_line(ui, Role::Button)),
        ("toggle-group", |ui, _, _| one_line(ui, Role::RadioButton)),
        ("badge", |ui, _, _| elided(ui)),
        ("input-group", |ui, _, _| elided(ui)),
        ("tabs", |ui, _, _| one_line(ui, Role::Tab)),
        ("dropdown-menu", |ui, _, _| one_line(ui, Role::MenuItem)),
        ("dropdown-menu", |ui, _, _| one_line(ui, Role::MenuItemCheckBox)),
        ("dropdown-menu", |ui, _, _| one_line(ui, Role::MenuItemRadio)),
        ("select", |ui, _, _| one_line(ui, Role::ComboBox)),
    ];
    for (page, mount) in on_one_line {
        assert_holds(&on_the_page(page, mount, &plain()));
    }
}

#[test]
fn the_other_texts_of_the_same_components_may_not() {
    let wraps: [(&str, Mount); 7] = [
        // What stands in the panel of Tabs, and a row of an open list.
        ("tabs", |ui, _, _| elided(ui)),
        ("select", |ui, _, _| one_line(ui, Role::ListBoxOption)),
        ("dropdown-menu", |ui, _, _| elided(ui)),
        ("checkbox", |ui, _, _| one_line(ui, Role::CheckBox)),
        ("radio-group", |ui, _, _| one_line(ui, Role::RadioButton)),
        ("dialog", |ui, _, _| elided(ui)),
        ("field", |ui, _, _| elided(ui)),
    ];
    for (page, mount) in wraps {
        let said = says(&on_the_page(page, mount, &plain()));
        assert!(said.contains("is cut"), "{page}: {said}");
    }
}

/// A Button whose text was cut, with the Tooltip that shows the whole of it.
fn explained(ui: &mut Ui, options: &mut Options, _: &mut Emit<'_>) {
    one_line(ui, Role::Button);
    let tooltip = Area::new(Id::unique("tooltip")).order(Order::Tooltip);
    tooltip.fixed_pos(pos2(8.0, 8.0)).show(ui.ctx(), |ui| {
        ui.set_width(320.0);
        let text = Label::new(LONG);
        let is_cut = options.flag("cut") == Some(true);
        let tooltip = ui.add(if is_cut { text.truncate() } else { text.wrap() });
        part(ui, "tooltip", &tooltip);
        tooltip.widget_info(|| WidgetInfo::labeled(Role::Tooltip, true, LONG));
    });
}

#[test]
fn the_tooltip_of_a_cut_text_shows_the_whole_of_it() {
    let of = |cut: bool| {
        let example = json!({ "name": "long", "with": { "cut": cut } });
        says(&on_the_page("button", explained, &example))
    };
    assert_eq!(of(false), "");
    assert!(of(true).contains("is cut"));
}

#[test]
fn a_one_line_text_ends_with_an_ellipsis_and_is_not_cut_off() {
    let cut = on_the_page(
        "button",
        |ui, _, _| {
            let response = piece(ui, "control", SIZE, Sense::click());
            response.widget_info(|| WidgetInfo::labeled(Role::Button, true, LONG));
            let font = FontId::proportional(14.0);
            let clipped = ui.painter().with_clip_rect(response.rect);
            clipped.text(response.rect.min, Align2::LEFT_TOP, LONG, font, Color32::BLACK);
        },
        &plain(),
    );
    assert!(says(&cut).contains("is cut"));
}

#[test]
fn in_a_fixture_each_text_counts_for_its_own_component() {
    fn fixture(ui: &mut Ui, options: &mut Options, _: &mut Emit<'_>) {
        let name = options.text("cut").unwrap_or_default().to_owned();
        use_as(ui, &name, elided);
    }
    let of = |cut: &str| {
        let example = json!({ "name": "pair", "with": { "cut": cut } });
        let mut shown = on_the_page("dialog", fixture, &example);
        let uses = [
            ("save", "Button"),
            ("mode", "ToggleGroup"),
            ("group", "InputGroup"),
            ("hint", "Label"),
        ];
        shown.uses = uses.map(|(name, of)| (name.to_owned(), of.to_owned())).into();
        says(&shown)
    };
    assert_eq!([of("save"), of("mode"), of("group")], ["", "", ""]);
    assert!(of("hint").contains("is cut"));
}

/// The 26 components as a contract writes them, such as `ToggleGroup`, and the names of their pages.
fn names() -> Vec<(String, String)> {
    let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../../tools/contracts/names.ts");
    let source = std::fs::read_to_string(path).unwrap_or_default();
    let list = source.split("const TITLES = [").nth(1).unwrap_or_default();
    let list = list.split(']').next().unwrap_or_default();
    let titles = list.split('"').skip(1).step_by(2);
    let names = titles.map(|title| (title.replace(' ', ""), title.to_lowercase().replace(' ', "-")));
    names.collect()
}

#[test]
fn a_component_in_a_fixture_counts_by_the_name_of_its_page() {
    let names = names();
    assert_eq!(names.len(), 26);
    for (name, page) in names {
        assert_eq!(page_of(&name), page);
    }
}

#[test]
fn the_lists_of_the_sweep_name_only_components_of_the_kit() {
    let pages: Vec<_> = names().into_iter().map(|(_, page)| page).collect();
    for name in ONE_LINE.into_iter().chain([SEVERAL_LINES]) {
        assert!(pages.contains(&name.to_owned()), "there is no component {name}");
    }
}

#[test]
fn a_button_that_a_component_brings_along_is_a_button() {
    let close = on_the_page(
        "dialog",
        |ui, _, _| {
            use_as(ui, "close", |ui| one_line(ui, Role::Button));
        },
        &plain(),
    );
    assert_holds(&close);
}

#[test]
fn a_typography_with_max_lines_may_end_with_an_ellipsis() {
    let of = |with: Json| {
        let example = json!({ "name": "lines", "with": with });
        says(&on_the_page("typography", |ui, _, _| elided(ui), &example))
    };
    assert_eq!(of(json!({ "maxLines": 1 })), "");
    // Without it, nobody has asked for an ellipsis.
    assert!(of(json!({})).contains("is cut"));
    assert!(of(json!({ "maxLines": null })).contains("is cut"));
}

#[test]
fn a_typography_in_a_fixture_may_do_so_when_the_fixture_says_that_it_sets_max_lines() {
    fn fixture(ui: &mut Ui, options: &mut Options, _: &mut Emit<'_>) {
        let name = options.text("cut").unwrap_or_default().to_owned();
        use_as(ui, &name, elided);
    }
    let of = |cut: &str, about: &str| {
        let contract = Contract::new(json!({
            "fixtures": { "pair": { "about": about, "uses": { "title": "Typography", "hint": "Typography" } } }
        }));
        let example = json!({ "name": "pair", "fixture": "pair", "with": { "cut": cut } });
        let mut shown = on_the_page("card", fixture, &example);
        shown.stands_in(&contract, "pair");
        says(&shown)
    };
    let about = "Around it the Typography `title` \"Sessions\", and `hint` with `maxLines` 1.";
    assert_eq!(of("hint", about), "");
    assert!(of("title", about).contains("is cut"));
    assert!(of("hint", "Around it two Typographies, `title` and `hint`.").contains("is cut"));
}

/// Tabs that stand in a row and scroll sideways, or do not scroll.
fn row(ui: &mut Ui, scrolls: bool) {
    let draw = |ui: &mut Ui| {
        ui.horizontal(|ui| {
            for name in 0..12 {
                ui.add(Label::new(format!("General settings {name}")).extend());
            }
        });
    };
    if scrolls {
        ScrollArea::horizontal().show(ui, draw);
    } else {
        let place = piece(ui, "list", vec2(ui.available_width(), 32.0), Sense::empty()).rect;
        let mut inside = ui.new_child(eframe::egui::UiBuilder::new().max_rect(place));
        inside.set_clip_rect(place);
        draw(&mut inside);
    }
}

#[test]
fn what_can_be_scrolled_to_is_not_cut() {
    assert_holds(&trial(|ui, _, _| row(ui, true), &plain()));
    let said = says(&trial(|ui, _, _| row(ui, false), &plain()));
    assert!(said.contains("\"General settings"), "{said}");
    assert!(said.contains("is cut"), "{said}");
}

/// Twelve tabs of a component that paints each of them, also those that are scrolled out of sight.
fn painted_tabs(ui: &mut Ui, options: &mut Options, _: &mut Emit<'_>) {
    let is_wide = options.flag("wide-enough") == Some(true);
    ScrollArea::horizontal().show(ui, |ui| {
        ui.horizontal(|ui| {
            for name in 0..12 {
                let (_, place) = ui.allocate_space(vec2(if is_wide { 200.0 } else { 80.0 }, 32.0));
                let (font, ink) = (FontId::proportional(14.0), Color32::BLACK);
                let text = format!("General settings number {name}");
                ui.painter().text(place.min, Align2::LEFT_TOP, text, font, ink);
            }
        });
    });
}

#[test]
fn every_text_of_a_list_can_be_scrolled_to_however_many_there_are() {
    let tabs = |is_wide: bool| {
        let example = json!({ "name": "many", "with": { "wide-enough": is_wide } });
        says(&trial(painted_tabs, &example))
    };
    assert_eq!(tabs(true), "");
    // The last text reaches out of what can be scrolled to, and the others do not.
    let said = tabs(false);
    assert!(said.contains("\"General settings number 11\" is cut"), "{said}");
}

#[test]
fn a_list_that_scrolls_does_not_excuse_the_box_below_it() {
    let both = trial(
        |ui, options, emit| {
            options.set("wide-enough", true);
            painted_tabs(ui, options, emit);
            let place = piece(ui, "box", SIZE, Sense::empty()).rect;
            let (font, ink) = (FontId::proportional(14.0), Color32::BLACK);
            let clipped = ui.painter().with_clip_rect(place);
            clipped.text(place.min, Align2::LEFT_TOP, "Delete every session", font, ink);
        },
        &plain(),
    );
    assert_eq!(
        says(&both),
        "trial, plain: the text \"Delete every session\" is cut"
    );
}

#[test]
fn a_text_of_the_application_beside_a_button_is_not_one_of_the_button() {
    let beside = on_the_page(
        "button",
        |ui, _, _| {
            one_line(ui, Role::Button);
            ui.add(Label::new(format!("{LONG}, please")).truncate());
        },
        &plain(),
    );
    let said = says(&beside);
    assert_eq!(said, format!("button, plain: the text \"{LONG}, please\" is cut"));
}

#[test]
fn a_text_that_goes_away_when_the_pointer_comes_is_not_scrolled() {
    let shy = trial(
        |ui, _, _| {
            let place = piece(ui, "box", SIZE, Sense::hover());
            if !place.hovered() {
                let (font, ink) = (FontId::proportional(14.0), Color32::BLACK);
                let clipped = ui.painter().with_clip_rect(place.rect);
                clipped.text(place.rect.min, Align2::LEFT_TOP, LONG, font, ink);
            }
        },
        &plain(),
    );
    assert!(says(&shy).contains("is cut"));
}

#[test]
fn a_list_that_scrolls_only_downwards_still_cuts_what_is_too_wide() {
    let wraps = trial(
        |ui, _, _| {
            ScrollArea::vertical().max_height(100.0).show(ui, |ui| {
                for _ in 0..12 {
                    ui.add(Label::new(LONG).wrap());
                }
            });
        },
        &plain(),
    );
    assert_holds(&wraps);
    let cuts = trial(
        |ui, _, _| {
            ScrollArea::vertical().max_height(100.0).show(ui, |ui| {
                for _ in 0..12 {
                    let (_, place) = ui.allocate_space(vec2(ui.available_width(), 20.0));
                    let (font, ink) = (FontId::proportional(14.0), Color32::BLACK);
                    ui.painter().text(place.min, Align2::LEFT_TOP, LONG, font, ink);
                }
            });
        },
        &plain(),
    );
    assert!(says(&cuts).contains("is cut"));
}

#[test]
fn a_text_field_may_hold_more_than_it_shows() {
    let field = trial(
        |ui, _, _| {
            let mut text = LONG.to_owned();
            let response = ui.add(TextEdit::singleline(&mut text).desired_width(120.0));
            part(ui, "field", &response);
        },
        &json!({ "name": "long", "do": [{ "press": "field" }] }),
    );
    assert_holds(&field);
}

/// A pill over the first of two labels, with both labels a second time in another colour, cut at its edge.
/// So Tabs and Toggle Group colour a text while the pill passes.
fn pill(ui: &mut Ui, is_announced: bool) {
    let rows = ["General", "Permissions"].map(|name| {
        let place = piece(ui, name, SIZE, Sense::click());
        place.widget_info(|| WidgetInfo::labeled(Role::Tab, true, name));
        (name, place.rect)
    });
    // In the middle of its way.
    let pill = rows[0].1.translate(vec2(0.0, 24.0));
    let second = ui.painter().with_clip_rect(pill);
    for (name, place) in rows {
        let font = FontId::proportional(14.0);
        let middle = Align2::CENTER_CENTER;
        ui.painter()
            .text(place.center(), middle, name, font.clone(), Color32::BLACK);
        let copy = second.text(place.center(), middle, name, font, Color32::WHITE);
        if is_announced {
            let id = Id::unique(("copy", name));
            let copy = ui.interact(copy, id, Sense::empty());
            copy.widget_info(|| WidgetInfo::labeled(Role::Tab, true, name));
        }
    }
}

#[test]
fn a_second_copy_that_screen_readers_do_not_get_is_left_aside() {
    assert_holds(&on_the_page("tabs", |ui, _, _| pill(ui, false), &plain()));
    let said = says(&on_the_page("tabs", |ui, _, _| pill(ui, true), &plain()));
    assert!(said.contains("is cut"), "{said}");
}

#[test]
fn what_is_wider_than_the_window_is_named() {
    let wide: [(&str, Mount); 4] = [
        ("takes the room", |ui, _, _| {
            piece(ui, "control", vec2(700.0, 32.0), Sense::click());
        }),
        ("is only painted", |ui, _, _| {
            let place = piece(ui, "control", SIZE, Sense::click()).rect;
            let wide = Rect::from_center_size(place.center(), vec2(700.0, 32.0));
            ui.painter().rect_filled(wide, CornerRadius::ZERO, Color32::BLACK);
        }),
        ("reaches out at one side", |ui, _, _| {
            let place = piece(ui, "control", SIZE, Sense::click()).rect;
            let aside = Rect::from_min_size(place.min, vec2(400.0, 32.0));
            ui.painter()
                .rect_filled(aside, CornerRadius::ZERO, Color32::BLACK);
        }),
        ("is a panel", |ui, _, _| {
            Area::new(Id::unique("panel"))
                .fixed_pos(pos2(8.0, 8.0))
                .show(ui.ctx(), |ui| {
                    piece(ui, "panel", vec2(700.0, 32.0), Sense::click());
                });
        }),
    ];
    for (how, mount) in wide {
        let said = says(&trial(mount, &plain()));
        assert!(said.contains("wider than the window"), "{how}: {said}");
    }
}

#[test]
fn what_fills_the_window_is_not_too_wide() {
    let full = trial(
        |ui, _, _| {
            let window = ui.ctx().content_rect();
            ui.painter()
                .rect_filled(window, CornerRadius::ZERO, Color32::GRAY);
            piece(ui, "control", vec2(ui.available_width(), 32.0), Sense::click());
        },
        &plain(),
    );
    assert_holds(&full);
}

/// A text of 14 points, drawn so large that it stays as it was at a zoom factor of 1.
fn stubborn(ui: &mut Ui, by: f32) {
    let zoom = ui.ctx().zoom_factor();
    let size = 14.0 / zoom.powf(by);
    let mut job = LayoutJob::default();
    let format = eframe::egui::TextFormat::simple(FontId::proportional(size), Color32::BLACK);
    job.append("Reduce motion", 0.0, format);
    ui.add(Label::new(job));
}

#[test]
fn a_text_that_does_not_grow_with_the_zoom_factor_is_named() {
    let grows: Mount = |ui, _, _| stubborn(ui, 0.0);
    assert_holds(&trial(grows, &plain()));
    // It stays as it is, or it grows only half of the way.
    let stays: [Mount; 2] = [|ui, _, _| stubborn(ui, 1.0), |ui, _, _| stubborn(ui, 0.5)];
    for mount in stays {
        let said = says(&trial(mount, &plain()));
        assert!(said.starts_with("trial, plain: "), "{said}");
        assert!(said.contains("\"Reduce motion\" does not grow"), "{said}");
    }
}

#[test]
fn an_example_that_moves_for_ever_is_looked_at_too() {
    let cut = trial(|ui, _, _| elided(ui), &json!({ "name": "turns", "moves": true }));
    assert!(says(&cut).contains("is cut"));
}

#[test]
fn an_example_is_looked_at_in_its_own_window() {
    // 400 points are too wide for a window of 640 pixels, and not for one of 1200.
    let wide: Mount = |ui, _, _| {
        piece(ui, "control", Vec2::new(400.0, 32.0), Sense::click());
    };
    assert_holds(&trial(wide, &plain()));
    let window = json!({ "width": 640, "height": 400 });
    let narrow = trial(wide, &json!({ "name": "narrow", "window": window }));
    assert!(says(&narrow).contains("wider than the window"));
}
