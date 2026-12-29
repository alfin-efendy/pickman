use eframe::egui::Ui;
use pickman_egui::Card;

// The rows of the settings are the application's own.
use super::with_content::settings;

pub fn example(ui: &mut Ui) {
    // example
    Card::new()
        .title("Notifications")
        .description("Sounds and messages on this device.")
        .show(ui, settings);
    // end of example
}
