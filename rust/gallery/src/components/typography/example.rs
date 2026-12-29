use eframe::egui::Ui;
use pickman_egui::Typography;

pub fn example(ui: &mut Ui) {
    // example
    Typography::new("The quick brown fox jumps over the lazy dog.").show(ui);
    // end of example
}
