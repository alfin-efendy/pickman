//! The pages of the gallery. Their names and the names of their examples are the same on every
//! platform.

#[rustfmt::skip]
mod components;
mod motion;
mod tokens;

use std::sync::LazyLock;

use eframe::egui::Ui;

/// One page, which is opened by its name.
#[derive(Clone, Copy, Debug)]
pub struct Page {
    pub name: &'static str,
    pub examples: &'static [Example],
}

/// One example of a page. It can be drawn alone.
#[derive(Clone, Copy, Debug)]
pub struct Example {
    pub name: &'static str,
    /// Whether it moves for ever, so that a page at rest leaves it out.
    pub moves: bool,
    pub draw: fn(&mut Ui),
}

impl PartialEq for Page {
    fn eq(&self, other: &Self) -> bool {
        self.name == other.name
    }
}

/// Every page, in the order of the list: those that are written here, then one for each component.
pub static PAGES: LazyLock<Vec<Page>> =
    LazyLock::new(|| [&[tokens::PAGE, motion::PAGE], components::PAGES].concat());

/// The page of that name.
#[must_use]
pub fn find(name: &str) -> Option<&'static Page> {
    PAGES.iter().find(|page| page.name == name)
}
