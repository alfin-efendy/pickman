use eframe::egui::Ui;

use crate::options::{Emit, Options};

pub fn with_content(ui: &mut Ui, options: &mut Options, emit: &mut Emit<'_>) {
    crate::mounts::mount_card(ui, options, emit, None, Box::new(|_: &mut Ui| {}), None);
}
