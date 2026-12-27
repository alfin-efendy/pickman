use eframe::egui::{Id, Ui};
use pickman_egui::Switch;

pub fn example(ui: &mut Ui) {
    // The application holds the value.
    let id = Id::unique("reduce motion");
    let mut reduce = ui.data(|data| data.get_temp(id)).unwrap_or(true);
    // example
    Switch::new("Reduce motion", &mut reduce).show(ui);
    // end of example
    ui.data_mut(|data| data.insert_temp(id, reduce));
}
