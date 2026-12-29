//! How high a row is in which something stands that is as high as all of it.

use egui::{Id, Plugin, Rangef, Ui, ViewportId};

/// From where to where the row goes that `ui` lays out, with what comes only later in it.
///
/// egui knows that at the end of the row. So this is the place that it had last, and when it turns out to be
/// another one, egui throws the pass away and draws the frame once more. Whoever asks takes no height itself, or
/// the row could never get lower again.
pub fn row_height(ui: &Ui) -> Rangef {
    let row = ui.unique_id();
    let ctx = ui.ctx();
    let last = ctx.viewport(|viewport| viewport.prev_pass.widgets.get(row).map(|row| row.rect));
    let place = last.unwrap_or_else(|| ui.min_rect()).y_range();
    let rows = ctx.plugin_or_default::<Rows>();
    rows.lock().taken.push((ctx.viewport_id(), row, place));
    place
}

/// What was taken for the places of rows in this pass of each window. One can be drawn in the middle of another.
#[derive(Default)]
struct Rows {
    taken: Vec<(ViewportId, Id, Rangef)>,
}

impl Plugin for Rows {
    fn debug_name(&self) -> &'static str {
        "pickman rows"
    }

    fn on_begin_pass(&mut self, ui: &mut Ui) {
        let window = ui.ctx().viewport_id();
        self.taken.retain(|(of, ..)| *of != window);
    }

    fn on_end_pass(&mut self, ui: &mut Ui) {
        let ctx = ui.ctx();
        let window = ctx.viewport_id();
        for (_, row, taken) in self.taken.extract_if(.., |(of, ..)| *of == window) {
            let is = ctx.viewport(|viewport| viewport.this_pass.widgets.get(row).map(|row| row.rect));
            if is.is_some_and(|is| is.is_finite() && is.y_range() != taken) {
                ctx.request_discard("a row is higher or lower than before");
                ctx.request_repaint();
            }
        }
    }
}
