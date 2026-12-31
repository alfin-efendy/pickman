//! How wide a panel is with a text field or a Field in it: as wide as it may be. The web and Flutter have the same numbers
//! in tests of their own.

use egui::{Ui, vec2};
use pickman_egui::shared::use_as;
use pickman_egui::{
    Button, Checkbox, Field, Input, InputGroup, Popover, RadioGroup, RadioGroupItem, Switch, Textarea,
};

use crate::stage::Stage;

const ALL: [&str; 7] = [
    "Input",
    "Textarea",
    "Input Group",
    "Field",
    "Field with a Checkbox",
    "Field with a Switch",
    "Field with a Radio Group",
];

fn show(ui: &mut Ui, what: &str) {
    let mut value = String::new();
    let field = Field::new("Your own").description("Kept here.");
    match what {
        "Input" => drop(Input::new(&mut value).label("Name").show(ui)),
        "Textarea" => drop(Textarea::new(&mut value).label("Name").show(ui)),
        "Input Group" => drop(
            InputGroup::new()
                .end("per day")
                .show(ui, |ui| Input::new(&mut value).label("Name").show(ui)),
        ),
        "Field" => drop(field.show(ui, |ui| Input::new(&mut value).show(ui))),
        "Field with a Checkbox" => drop(field.show(ui, |ui| Checkbox::new("On", &mut false).show(ui))),
        "Field with a Switch" => drop(field.show(ui, |ui| Switch::new("On", &mut false).show(ui))),
        "Field with a Radio Group" => {
            let items = vec![RadioGroupItem::new("a", "A")];
            drop(field.show(ui, |ui| RadioGroup::new(items, &mut None).show(ui)));
        }
        "a narrow Input" => {
            ui.scope(|ui| {
                ui.set_max_width(120.0);
                Input::new(&mut value).label("Name").show(ui);
            });
        }
        _ => {
            ui.allocate_space(vec2(100.0, 20.0));
        }
    }
}

/// The width of the panel with this in it.
fn width_with(what: &'static str, window: f32, zoom: f32) -> f32 {
    let mut open = true;
    let mut stage = Stage::open(|ui| {
        let popover = Popover::new("Settings").open(&mut open).trigger(|ui| {
            Button::new("Settings").show(ui);
        });
        popover.show(ui, |ui| use_as(ui, "it", |ui| show(ui, what)));
    });
    stage.ctx.set_zoom_factor(zoom);
    stage.resize(vec2(window, 600.0));
    stage.wait(400.0);
    stage.part("panel").width()
}

#[test]
fn a_text_field_and_a_field_are_as_wide_in_a_panel_as_that_allows() {
    for what in ALL {
        for zoom in [1.0, 2.0] {
            assert_eq!(width_with(what, 800.0, zoom), 320.0, "{what}");
            // 8 stay free at each side of the window.
            assert_eq!(width_with(what, 320.0, zoom), 304.0, "{what}");
        }
    }
}

#[test]
fn a_width_from_outside_counts_and_anything_else_is_as_wide_as_its_content() {
    assert_eq!(width_with("a narrow Input", 800.0, 1.0), 152.0);
    assert_eq!(width_with("nothing of the kit", 800.0, 1.0), 132.0);
}
