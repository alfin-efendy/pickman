use eframe::egui::Ui;
use pickman_egui::shared::look::Content;
use pickman_egui::shared::use_as;
use pickman_egui::{Button, ButtonSize, ButtonVariant, Input, InputAnswer, InputKind};

use crate::mounts::mount_input_group;
use crate::options::{Emit, Options};

/// The Input Group around the Input for the daily limit.
pub fn limit(ui: &mut Ui, options: &mut Options, emit: &mut Emit<'_>) {
    Limit::new("25.00").show(ui, options, emit);
}

/// The Input for the daily limit, and what stands beside it.
pub struct Limit {
    /// What it holds at first.
    pub value: &'static str,
    pub invalid: bool,
    pub disabled: bool,
    /// Whether the Button that brings back the limit of the start stands behind it.
    pub has_reset: bool,
}

impl Limit {
    #[must_use]
    pub const fn new(value: &'static str) -> Self {
        Self {
            value,
            invalid: false,
            disabled: false,
            has_reset: false,
        }
    }

    /// Draws it in an Input Group with the options of the case, and gives the answer of the Input.
    pub fn show(self, ui: &mut Ui, options: &mut Options, emit: &mut Emit<'_>) -> Option<InputAnswer> {
        let id = ui.unique_id().with("daily limit");
        let value = ui.data(|data| data.get_temp(id));
        let mut value = value.unwrap_or_else(|| self.value.to_owned());
        let (mut answer, mut is_reset) = (None, false);
        let input = |ui: &mut Ui| {
            let input = Input::new(&mut value)
                .label("Daily limit")
                .kind(InputKind::Decimal)
                .invalid(self.invalid)
                .disabled(self.disabled);
            answer = Some(use_as(ui, "input", |ui| input.show(ui)));
        };
        let reset = |ui: &mut Ui| {
            let reset = Button::new("Reset")
                .variant(ButtonVariant::Secondary)
                .size(ButtonSize::Sm);
            is_reset = use_as(ui, "reset", |ui| reset.show(ui)).pressed();
        };
        let buttons = self.has_reset.then(|| Box::new(reset) as Content<'_>);
        mount_input_group(ui, options, emit, Box::new(input), None, buttons);
        if is_reset {
            "25.00".clone_into(&mut value);
        }
        ui.data_mut(|data| data.insert_temp(id, value));
        answer
    }
}
