//! Tabs for the tests of the writer: each entry holds a content.

#[rustfmt::skip]
pub(crate) mod look;

use look::{TabsAnswer, TabsItem};

pub struct Tabs<'a> {
    label: String,
    items: Vec<TabsItem<'a>>,
    value: &'a mut Option<String>,
}

impl<'a> Tabs<'a> {
    pub fn new(label: impl Into<String>, items: Vec<TabsItem<'a>>, value: &'a mut Option<String>) -> Self {
        Self {
            label: label.into(),
            items,
            value,
        }
    }

    pub fn show(self, ui: &mut egui::Ui) -> TabsAnswer {
        for item in self.items {
            if let (true, Some(content)) = (Some(&item.value) == self.value.as_ref(), item.content) {
                content(ui);
            }
        }
        TabsAnswer::new(ui.label(self.label))
    }
}
