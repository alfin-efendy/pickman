use eframe::egui::Ui;
use pickman_egui::shared::use_as;
use pickman_egui::{Input, Label};

use crate::options::{Emit, Options};
use crate::parts::stack;

/// The Label above the Input that it names.
pub fn with_input(ui: &mut Ui, options: &mut Options, _: &mut Emit<'_>) {
    let text = options.needed("text", options.text("text"));
    let is_disabled = options.flag("disabled").unwrap_or(false);
    let id = ui.unique_id().with("input");
    let held = id.with("value");
    let mut value: String = ui.data(|data| data.get_temp(held)).unwrap_or_default();
    stack(ui, 6.0, |ui| {
        Label::new(text).control(id).disabled(is_disabled).show(ui);
        use_as(ui, "input", |ui| {
            Input::new(&mut value)
                .label(text)
                .disabled(is_disabled)
                .id(id)
                .show(ui)
        });
    });
    ui.data_mut(|data| data.insert_temp(held, value));
}
