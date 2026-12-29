use eframe::egui::Ui;
use pickman_egui::{Icon, Toggle};

pub fn example(ui: &mut Ui) {
    // example
    let mut pressed = false;
    Toggle::new("Bold", &mut pressed).icon(Icon::Pencil).show(ui);
    // end of example
}
