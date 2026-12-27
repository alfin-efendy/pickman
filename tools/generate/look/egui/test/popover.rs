//! A panel for the tests of the writer: two contents that are required, and `open`.

#[rustfmt::skip]
pub(crate) mod look;

use crate::shared::look::Content;
use look::PopoverAnswer;

pub struct Popover<'a> {
    label: String,
    open: Option<&'a mut bool>,
    trigger: Option<Content<'a>>,
}

impl<'a> Popover<'a> {
    pub fn new(label: impl Into<String>) -> Self {
        Self {
            label: label.into(),
            open: None,
            trigger: None,
        }
    }

    pub fn open(mut self, open: &'a mut bool) -> Self {
        self.open = Some(open);
        self
    }

    pub fn trigger(mut self, trigger: impl FnOnce(&mut egui::Ui) + 'a) -> Self {
        self.trigger = Some(Box::new(trigger));
        self
    }

    pub fn show(self, ui: &mut egui::Ui, content: impl FnOnce(&mut egui::Ui)) -> PopoverAnswer {
        if let Some(trigger) = self.trigger {
            trigger(ui);
        }
        if self.open.is_some_and(|open| *open) {
            content(ui);
        }
        PopoverAnswer::new(ui.label(self.label))
    }
}
