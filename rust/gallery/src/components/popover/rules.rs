use eframe::egui::Ui;
use pickman_egui::shared::use_as;
use pickman_egui::{Button, ButtonSize, ButtonVariant, Theme};

use super::settings::{middle_of_area, trigger};
use crate::mounts::mount_popover;
use crate::options::{Emit, Options};
use crate::parts::stack;

/// How high the area of this fixture is.
const HEIGHT: f32 = 160.0;

/// A Popover with more Buttons than a low window has room for.
pub fn rules(ui: &mut Ui, options: &mut Options, emit: &mut Emit<'_>) {
    middle_of_area(ui, HEIGHT, |ui| {
        mount_popover(ui, options, emit, Box::new(trigger), Box::new(content));
    });
}

fn content(ui: &mut Ui) {
    stack(ui, Theme::of(ui.ctx()).space.s8, |ui| {
        for number in 1..=8 {
            let rule = Button::new(format!("Rule {number}"))
                .variant(ButtonVariant::Ghost)
                .size(ButtonSize::Sm);
            use_as(ui, &format!("rule{number}"), |ui| rule.show(ui));
        }
    });
}
