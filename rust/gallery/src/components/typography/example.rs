use eframe::egui::Ui;
use pickman_egui::{Typography, TypographyVariant};

pub fn example(ui: &mut Ui) {
    // example
    Typography::new("The quick brown fox")
        .variant(TypographyVariant::Display)
        .show(ui);
    // end of example
}
