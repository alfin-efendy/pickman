use eframe::egui::Ui;
use pickman_egui::shared::use_as;
use pickman_egui::theme::TextStyle;
use pickman_egui::{Button, ButtonSize, ButtonVariant, Theme};

use crate::mounts::mount_card;
use crate::options::{Emit, Options};
use crate::parts::write;

/// The Card with a Button at the end of its header.
pub fn with_action(ui: &mut Ui, options: &mut Options, emit: &mut Emit<'_>) {
    let action = |ui: &mut Ui| {
        let add = Button::new("Add command")
            .variant(ButtonVariant::Outline)
            .size(ButtonSize::Sm);
        use_as(ui, "add", |ui| add.show(ui));
    };
    let content = |ui: &mut Ui| {
        let muted = Theme::of(ui.ctx()).colors.muted_foreground;
        let text = "None yet. The agent asks before every command.";
        write(ui, TextStyle::Body, muted, text);
    };
    mount_card(ui, options, emit, Some(Box::new(action)), Box::new(content), None);
}
