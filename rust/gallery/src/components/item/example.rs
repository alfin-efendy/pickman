use eframe::egui::Ui;
use pickman_egui::{Item, Switch};

pub fn example(ui: &mut Ui) {
    // The application holds the value.
    let id = ui.unique_id().with("reduce motion");
    let mut reduce = ui.data(|data| data.get_temp(id)).unwrap_or(false);
    // example
    Item::new("Reduce motion")
        .description("Panels appear in place. Colours still fade.")
        .actions(|ui| {
            Switch::new("Reduce motion", &mut reduce).show(ui);
        })
        .show(ui);
    // end of example
    ui.data_mut(|data| data.insert_temp(id, reduce));
}
