use eframe::egui::Ui;
use pickman_egui::shared::use_as;
use pickman_egui::theme::TextStyle;
use pickman_egui::{Button, ButtonSize, ButtonVariant, Theme};

use crate::mounts::mount_tabs;
use crate::options::{Emit, Options};
use crate::parts::write;

/// The Tabs of a page of settings, each with a panel.
pub fn settings(ui: &mut Ui, options: &mut Options, emit: &mut Emit<'_>) {
    mount_tabs(ui, options, emit, Some(&panel));
}

/// The inside of the panel of a tab.
pub fn panel(ui: &mut Ui, value: &str) {
    let color = Theme::of(ui.ctx()).colors.foreground;
    match value {
        "general" => {
            let text = "Shown to the agent and in shared sessions.";
            write(ui, TextStyle::Body, color, text);
        }
        "model" => {
            let replace = Button::new("Replace")
                .variant(ButtonVariant::Outline)
                .size(ButtonSize::Sm);
            use_as(ui, "replace", |ui| replace.show(ui));
        }
        _ => {
            write(ui, TextStyle::Body, color, "These run without asking.");
        }
    }
}
