use eframe::egui::Ui;
use pickman_egui::Field;
use pickman_egui::shared::use_as;

use super::limit::Limit;
use crate::options::{Emit, Options};

/// The daily limit as the control of a Field.
pub fn limit_in_a_field(ui: &mut Ui, options: &mut Options, emit: &mut Emit<'_>) {
    use_as(ui, "field", |ui| {
        Field::new("Daily limit")
            .description("Sessions stop at this amount.")
            .show(ui, |ui| Limit::new("25.00").show(ui, options, emit))
    });
}
