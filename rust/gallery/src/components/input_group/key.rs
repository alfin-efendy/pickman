use eframe::egui::Ui;
use pickman_egui::shared::use_as;
use pickman_egui::{Button, ButtonSize, ButtonVariant, Icon, Input};

use crate::mounts::mount_input_group;
use crate::options::{Emit, Options};

/// A key that can be read and not changed, with two Buttons that do nothing here.
pub fn key(ui: &mut Ui, options: &mut Options, emit: &mut Emit<'_>) {
    let mut key = "hk-•••••••••7f2c".to_owned();
    let input = |ui: &mut Ui| {
        let input = Input::new(&mut key).label("API key").mono(true).read_only(true);
        use_as(ui, "input", |ui| input.show(ui));
    };
    let buttons = |ui: &mut Ui| {
        let show = Button::new("Show key")
            .variant(ButtonVariant::Ghost)
            .size(ButtonSize::IconSm)
            .icon(Icon::Eye);
        use_as(ui, "show", |ui| show.show(ui));
        let replace = Button::new("Replace")
            .variant(ButtonVariant::Secondary)
            .size(ButtonSize::Sm);
        use_as(ui, "replace", |ui| replace.show(ui));
    };
    mount_input_group(ui, options, emit, Box::new(input), None, Some(Box::new(buttons)));
}
