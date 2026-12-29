use eframe::egui::{Sense, Ui, Vec2};
use pickman_egui::shared::use_as;
use pickman_egui::theme::paint_icon;
use pickman_egui::{Button, ButtonSize, ButtonVariant, Icon, Theme};

use crate::mounts::mount_item;
use crate::options::{Emit, Options};

/// The Item with an icon before its texts and a Button after them.
pub fn with_media_and_actions(ui: &mut Ui, options: &mut Options, emit: &mut Emit<'_>) {
    let media = |ui: &mut Ui| {
        let muted = Theme::of(ui.ctx()).colors.muted_foreground;
        let (place, _) = ui.allocate_exact_size(Vec2::splat(16.0), Sense::empty());
        paint_icon(ui, Icon::Search, place, muted);
    };
    let actions = |ui: &mut Ui| {
        let change = Button::new("Change")
            .variant(ButtonVariant::Outline)
            .size(ButtonSize::Sm);
        use_as(ui, "change", |ui| change.show(ui));
    };
    mount_item(ui, options, emit, Some(Box::new(media)), Some(Box::new(actions)));
}
