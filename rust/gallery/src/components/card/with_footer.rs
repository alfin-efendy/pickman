use eframe::egui::Ui;
use pickman_egui::Button;
use pickman_egui::shared::use_as;

use super::with_content::settings;
use crate::mounts::mount_card;
use crate::options::{Emit, Options};

/// The same with a Button below the settings.
pub fn with_footer(ui: &mut Ui, options: &mut Options, emit: &mut Emit<'_>) {
    let footer = |ui: &mut Ui| {
        use_as(ui, "save", |ui| Button::new("Save changes").show(ui));
    };
    mount_card(
        ui,
        options,
        emit,
        None,
        Box::new(settings),
        Some(Box::new(footer)),
    );
}
