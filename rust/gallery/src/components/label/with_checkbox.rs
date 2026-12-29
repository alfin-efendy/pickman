use eframe::egui::{Id, Ui};
use pickman_egui::shared::use_as;
use pickman_egui::{Checkbox, Label};

use crate::options::{Emit, Options};

pub fn with_checkbox(ui: &mut Ui, options: &mut Options, _emit: &mut Emit<'_>) {
    let checkbox_id = Id::unique("label-with-checkbox");
    let disabled = options.flag("disabled").unwrap_or(false);

    Label::new(options.needed("text", options.text("text")))
        .control(checkbox_id)
        .disabled(disabled)
        .show(ui);

    ui.add_space(12.0);

    let state_id = Id::unique("label-with-checkbox-checked");
    let mut checked = ui.data(|data| data.get_temp(state_id)).unwrap_or(false);
    use_as(ui, "checkbox", |ui| {
        Checkbox::new("Accept terms", &mut checked)
            .label_hidden(true)
            .id(checkbox_id)
            .show(ui);
    });
    ui.data_mut(|data| data.insert_temp(state_id, checked));
}
