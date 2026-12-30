use eframe::egui::Ui;

use super::limit::Limit;
use crate::options::{Emit, Options};

/// The same with an Input that is disabled. The Button does not say so itself.
pub fn with_button_disabled(ui: &mut Ui, options: &mut Options, emit: &mut Emit<'_>) {
    let limit = Limit {
        has_reset: true,
        disabled: true,
        ..Limit::new("40.00")
    };
    limit.show(ui, options, emit);
}
