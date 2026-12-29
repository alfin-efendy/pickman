use eframe::egui::Ui;
use pickman_egui::Badge;

pub fn example(ui: &mut Ui) {
    // example
    Badge::new("This project").show(ui);
    // end of example
}
