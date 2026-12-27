use eframe::egui::Ui;
use pickman_egui::Button;

pub fn example(ui: &mut Ui) {
    // example
    if Button::new("Save changes").show(ui).pressed() {
        save();
    }
    // end of example
}

/// What the application does then.
fn save() {}
