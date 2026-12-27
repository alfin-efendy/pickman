//! A Toast for the tests of the writer: it is called through `Toaster`, and draws nothing.

#[rustfmt::skip]
pub(crate) mod look;

use look::ToastAction;

pub struct Toast {
    title: String,
    action: Option<ToastAction>,
}

impl Toast {
    pub fn new(title: impl Into<String>) -> Self {
        Self {
            title: title.into(),
            action: None,
        }
    }

    pub fn action(mut self, action: ToastAction) -> Self {
        self.action = Some(action);
        self
    }
}

pub struct ToastHandle {
    pub shown: Toast,
}

impl ToastHandle {
    pub fn title(&self) -> &str {
        self.shown
            .action
            .as_ref()
            .map_or(&self.shown.title, |action| &action.label)
    }
}

pub struct Toaster;

impl Toaster {
    pub fn toast(_: &egui::Context, toast: Toast) -> ToastHandle {
        ToastHandle { shown: toast }
    }
}
