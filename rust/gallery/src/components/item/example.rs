use eframe::egui::Ui;
use pickman_egui::Item;

pub fn example(ui: &mut Ui) {
    // example
    Item::new("Session").description("Active since 2 hours").show(ui);
    // end of example
}
