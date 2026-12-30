use eframe::egui::Ui;
use pickman_egui::Theme;
use pickman_egui::theme::TextStyle;

use super::settings::{middle_of_area, trigger};
use crate::mounts::mount_popover;
use crate::options::{Emit, Options};
use crate::parts::write;

/// How high the area of this fixture is.
const HEIGHT: f32 = 160.0;

/// A Popover without any control in it.
pub fn text(ui: &mut Ui, options: &mut Options, emit: &mut Emit<'_>) {
    middle_of_area(ui, HEIGHT, |ui| {
        mount_popover(ui, options, emit, Box::new(trigger), Box::new(content));
    });
}

fn content(ui: &mut Ui) {
    let color = Theme::of(ui.ctx()).colors.foreground;
    let text = "The agent reads these rules before each session, and it follows them in every project on this device.";
    write(ui, TextStyle::Body, color, text);
}
