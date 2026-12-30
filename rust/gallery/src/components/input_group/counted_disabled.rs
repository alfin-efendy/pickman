use eframe::egui::Ui;

use super::counted::count;
use crate::options::{Emit, Options};

/// The same with an Input that is disabled. The Button does not say so itself.
pub fn counted_disabled(ui: &mut Ui, options: &mut Options, emit: &mut Emit<'_>) {
    count(ui, options, emit, true);
}
