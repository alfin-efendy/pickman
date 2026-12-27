//! A panel for the tests of the writer: two contents that may be missing, and `open`.

#[rustfmt::skip]
pub(crate) mod look;

use crate::shared::look::Content;
use look::DialogAnswer;

pub struct Dialog<'a> {
    title: String,
    open: Option<&'a mut bool>,
    trigger: Option<Content<'a>>,
}

impl<'a> Dialog<'a> {
    pub fn new(title: impl Into<String>) -> Self {
        Self {
            title: title.into(),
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

    pub fn show(self, ui: &mut egui::Ui, content: impl FnOnce(&mut egui::Ui)) -> DialogAnswer {
        if let Some(trigger) = self.trigger {
            trigger(ui);
        }
        if self.open.is_some_and(|open| *open) {
            content(ui);
        }
        DialogAnswer::new(ui.label(self.title))
    }
}
