use eframe::egui::Ui;
use pickman_egui::shared::use_as;
use pickman_egui::{Checkbox, Label};

use crate::options::{Emit, Options};
use crate::parts::stack;

/// The Label above the Checkbox that it names.
pub fn with_checkbox(ui: &mut Ui, options: &mut Options, _: &mut Emit<'_>) {
    let text = options.needed("text", options.text("text"));
    let is_disabled = options.flag("disabled").unwrap_or(false);
    let id = ui.unique_id().with("checkbox");
    let value = id.with("checked");
    let mut checked = ui.data(|data| data.get_temp(value)).unwrap_or(false);
    stack(ui, 6.0, |ui| {
        Label::new(text).control(id).disabled(is_disabled).show(ui);
        use_as(ui, "checkbox", |ui| {
            Checkbox::new(text, &mut checked)
                .label_hidden(true)
                .disabled(is_disabled)
                .id(id)
                .show(ui)
        });
    });
    ui.data_mut(|data| data.insert_temp(value, checked));
}
