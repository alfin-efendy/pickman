use eframe::egui::Ui;
use pickman_egui::Theme;
use pickman_egui::theme::TextStyle;

use crate::mounts::mount_separator;
use crate::options::{Emit, Options};
use crate::parts::write;

/// The Separator between two texts.
pub fn in_a_row(ui: &mut Ui, options: &mut Options, emit: &mut Emit<'_>) {
    let color = Theme::of(ui.ctx()).colors.foreground;
    // The row is as high as its texts, and not as high as a button of egui.
    ui.spacing_mut().interact_size.y = 0.0;
    ui.horizontal(|ui| {
        ui.spacing_mut().item_spacing.x = 12.0;
        write(ui, TextStyle::Body, color, "General");
        mount_separator(ui, options, emit);
        write(ui, TextStyle::Body, color, "Model");
    });
}
