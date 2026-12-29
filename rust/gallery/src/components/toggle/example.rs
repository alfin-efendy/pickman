use eframe::egui::Ui;
use pickman_egui::{Icon, Toggle};

pub fn example(ui: &mut Ui) {
    // The application holds the value.
    let id = ui.unique_id().with("bold");
    let mut bold = ui.data(|data| data.get_temp(id)).unwrap_or(false);
    // example
    Toggle::new("Bold", &mut bold).icon(Icon::Pencil).show(ui);
    // end of example
    ui.data_mut(|data| data.insert_temp(id, bold));
}
