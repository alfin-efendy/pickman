use eframe::egui::{Id, Ui};
use pickman_egui::Textarea;

const TEXT: &str =
    "Answer in Indonesian. Say what you will change before you change it, and run the tests afterwards.";

pub fn example(ui: &mut Ui) {
    // The application holds the value.
    let id = Id::unique("instructions");
    let mut instructions = ui
        .data(|data| data.get_temp(id))
        .unwrap_or_else(|| TEXT.to_owned());
    // example
    Textarea::new(&mut instructions)
        .label("Instructions for every session")
        .show(ui);
    // end of example
    ui.data_mut(|data| data.insert_temp(id, instructions));
}
