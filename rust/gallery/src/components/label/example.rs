use eframe::egui::Ui;
use pickman_egui::{Checkbox, Label};

pub fn example(ui: &mut Ui) {
    // The application holds the value, and chooses the id.
    let id = ui.unique_id().with("accept terms");
    let value = id.with("checked");
    let mut checked = ui.data(|data| data.get_temp(value)).unwrap_or(false);
    ui.spacing_mut().item_spacing.y = 6.0;
    // example
    Label::new("Accept terms").control(id).show(ui);
    Checkbox::new("Accept terms", &mut checked)
        .label_hidden(true)
        .id(id)
        .show(ui);
    // end of example
    ui.data_mut(|data| data.insert_temp(value, checked));
}
