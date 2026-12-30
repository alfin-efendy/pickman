use eframe::egui::{Direction, Layout, Rect, Ui, UiBuilder, vec2};
use pickman_egui::shared::use_as;
use pickman_egui::{Button, ButtonSize, ButtonVariant, Theme};

use crate::mounts::mount_popover;
use crate::options::{Emit, Options};

/// How high the area of this fixture is.
pub const HEIGHT: f32 = 320.0;

/// A Popover with two Buttons in it, and a Button beside it that a press outside can strike.
pub fn settings(ui: &mut Ui, options: &mut Options, emit: &mut Emit<'_>) {
    let area = middle_of_area(ui, HEIGHT, |ui| {
        mount_popover(ui, options, emit, Box::new(trigger), Box::new(content));
    });
    outside(ui, area, |ui, button| {
        use_as(ui, "outside", |ui| button.show(ui));
    });
}

/// The Button that opens the panel of every fixture.
pub fn trigger(ui: &mut Ui) {
    use_as(ui, "trigger", |ui| Button::new("Settings").show(ui));
}

fn content(ui: &mut Ui) {
    let reset = Button::new("Reset")
        .variant(ButtonVariant::Outline)
        .size(ButtonSize::Sm);
    let apply = Button::new("Apply").size(ButtonSize::Sm);
    ui.horizontal(|ui| {
        ui.spacing_mut().item_spacing.x = Theme::of(ui.ctx()).space.s8;
        use_as(ui, "reset", |ui| reset.show(ui));
        use_as(ui, "apply", |ui| apply.show(ui));
    });
}

/// An area as wide as its parent, with something in its middle. At a zoom factor of 2 a window may be lower than
/// the area, and then it is as high as the window.
pub fn middle_of_area(ui: &mut Ui, height: f32, draw: impl FnOnce(&mut Ui)) -> Rect {
    let height = height.min(ui.ctx().content_rect().height());
    let (_, area) = ui.allocate_space(vec2(ui.available_width(), height));
    let middle = Layout::centered_and_justified(Direction::TopDown);
    draw(&mut ui.new_child(UiBuilder::new().max_rect(area).layout(middle)));
    area
}

/// The Button in the upper corner of the area.
pub fn outside(ui: &mut Ui, area: Rect, draw: impl FnOnce(&mut Ui, Button<'_>)) {
    let button = Button::new("Outside")
        .variant(ButtonVariant::Ghost)
        .size(ButtonSize::Sm);
    let corner = UiBuilder::new().max_rect(area).layout(Layout::default());
    draw(&mut ui.new_child(corner), button);
}
