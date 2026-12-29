use eframe::egui::Ui;
use pickman_egui::Card;

pub fn example(ui: &mut Ui) {
    // example
    Card::new()
        .title("Account")
        .description("Manage your account settings.")
        .show(ui, |ui| {
            ui.label("Your account details go here.");
        });
    // end of example
}
