//! How much the kit remembers.

use egui::Context;

use super::kept::kept_values;
use super::panel::remembered_panels;
use crate::theme::remembered_movements;

/// How many values the kit remembers for its components, in all windows. A test tells by it whether something stays
/// behind that is no longer drawn.
#[must_use]
pub fn remembered(ctx: &Context) -> usize {
    kept_values(ctx) + remembered_panels(ctx) + remembered_movements(ctx)
}
