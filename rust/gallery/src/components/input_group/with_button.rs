use eframe::egui::Ui;

use super::limit::Limit;
use crate::options::{Emit, Options};

/// The daily limit with a Button behind it that brings back the one of the start.
pub fn with_button(ui: &mut Ui, options: &mut Options, emit: &mut Emit<'_>) {
    let limit = Limit {
        has_reset: true,
        ..Limit::new("40.00")
    };
    limit.show(ui, options, emit);
}
