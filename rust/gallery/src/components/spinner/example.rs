use eframe::egui::Ui;
use pickman_egui::Spinner;

pub fn example(ui: &mut Ui) {
    // example
    Spinner::new().show(ui);
    // end of example
}
