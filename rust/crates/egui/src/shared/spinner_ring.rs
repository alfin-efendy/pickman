//! The ring of a Spinner alone, for a component that is busy.

use egui::{Rect, Ui};
use pickman_tokens::Color;

use crate::components::Spinner;

/// Draws the ring of a Spinner in the largest square that fits in the middle of the rectangle. It says
/// nothing to a screen reader: the component around it announces itself as busy.
pub fn spinner_ring(ui: &Ui, rect: Rect, color: Color) {
    Spinner::ring(ui, rect, color);
}
