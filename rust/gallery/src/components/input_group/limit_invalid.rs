use eframe::egui::Ui;

use super::limit::Limit;
use crate::options::{Emit, Options};

/// The daily limit with an amount that is none.
pub fn limit_invalid(ui: &mut Ui, options: &mut Options, emit: &mut Emit<'_>) {
    let limit = Limit {
        invalid: true,
        ..Limit::new("-5")
    };
    limit.show(ui, options, emit);
}
