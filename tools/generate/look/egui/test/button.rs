//! A Button for the tests of the check: it takes every option of its contract, and draws its label.

#[rustfmt::skip]
pub(crate) mod look;

use crate::shared::look::IconOption;
use look::{ButtonAnswer, ButtonEvent, ButtonSize, ButtonVariant};

pub struct Button<'a> {
    label: String,
    accessible_name: Option<String>,
    variant: ButtonVariant,
    size: ButtonSize,
    icon: Option<IconOption<'a>>,
    icon_end: Option<IconOption<'a>>,
    loading: bool,
    disabled: bool,
}

impl<'a> Button<'a> {
    pub fn new(label: impl Into<String>) -> Self {
        Self {
            label: label.into(),
            accessible_name: None,
            variant: ButtonVariant::default(),
            size: ButtonSize::default(),
            icon: None,
            icon_end: None,
            loading: false,
            disabled: false,
        }
    }

    pub fn accessible_name(mut self, accessible_name: impl Into<String>) -> Self {
        self.accessible_name = Some(accessible_name.into());
        self
    }

    pub fn variant(mut self, variant: ButtonVariant) -> Self {
        self.variant = variant;
        self
    }

    pub fn size(mut self, size: ButtonSize) -> Self {
        self.size = size;
        self
    }

    pub fn icon(mut self, icon: impl Into<IconOption<'a>>) -> Self {
        self.icon = Some(icon.into());
        self
    }

    pub fn icon_end(mut self, icon_end: impl Into<IconOption<'a>>) -> Self {
        self.icon_end = Some(icon_end.into());
        self
    }

    pub fn loading(mut self, loading: bool) -> Self {
        self.loading = loading;
        self
    }

    pub fn disabled(mut self, disabled: bool) -> Self {
        self.disabled = disabled;
        self
    }

    pub fn show(self, ui: &mut egui::Ui) -> ButtonAnswer {
        let said = format!(
            "{} {:?} {:?} {:?} {:?} {:?}",
            self.label, self.accessible_name, self.variant, self.size, self.icon, self.icon_end
        );
        let mut answer = ButtonAnswer::new(ui.button(said));
        if answer.response.clicked() && !self.loading && !self.disabled {
            answer.events.push(ButtonEvent::Press);
        }
        answer
    }
}
