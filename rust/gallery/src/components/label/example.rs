use eframe::egui::{Id, Ui};
use pickman_egui::{Checkbox, Label};

pub fn example(ui: &mut Ui) {
    let checkbox_id = Id::unique("accept terms label");
    let id = Id::unique("accept terms checked");
    let mut checked = ui.data(|data| data.get_temp(id)).unwrap_or(false);
    // example
    Label::new("Accept terms").control(checkbox_id).show(ui);
    ui.add_space(12.0);
    Checkbox::new("Accept terms", &mut checked)
        .label_hidden(true)
        .id(checkbox_id)
        .show(ui);
    // end of example
    ui.data_mut(|data| data.insert_temp(id, checked));
}
