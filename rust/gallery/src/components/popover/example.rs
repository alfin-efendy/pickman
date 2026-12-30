use eframe::egui::Ui;
use pickman_egui::{Button, ButtonSize, ButtonVariant, Popover};

use super::settings::{HEIGHT, middle_of_area, outside};
use crate::mounted::starts_open;

pub fn example(ui: &mut Ui) {
    // The application holds the value.
    let id = ui.unique_id().with("open");
    let mut open = ui
        .data(|data| data.get_temp(id))
        .unwrap_or_else(|| starts_open(ui));
    let area = middle_of_area(ui, HEIGHT, |ui| {
        // example
        Popover::new("Settings")
            .open(&mut open)
            .trigger(|ui| {
                Button::new("Settings").show(ui);
            })
            .show(ui, |ui| {
                ui.horizontal(|ui| {
                    let reset = Button::new("Reset").variant(ButtonVariant::Outline);
                    reset.size(ButtonSize::Sm).show(ui);
                    Button::new("Apply").size(ButtonSize::Sm).show(ui);
                });
            });
        // end of example
    });
    outside(ui, area, |ui, button| {
        button.show(ui);
    });
    ui.data_mut(|data| data.insert_temp(id, open));
}
