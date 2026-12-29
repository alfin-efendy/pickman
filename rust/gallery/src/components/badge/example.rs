use eframe::egui::Ui;
use pickman_egui::{Badge, BadgeVariant};

pub fn example(ui: &mut Ui) {
    // example
    Badge::new("New").variant(BadgeVariant::Primary).show(ui);
    // end of example
}
