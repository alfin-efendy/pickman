//! How high a row is in which something stands that is as high as all of it.

use egui::{Id, Plugin, Rangef, Ui};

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
    rows.lock().taken.push((row, place));
    place
}

/// What was taken for the places of rows in this pass.
#[derive(Default)]
struct Rows {
    taken: Vec<(Id, Rangef)>,
}

impl Plugin for Rows {
    fn debug_name(&self) -> &'static str {
        "pickman rows"
    }

    fn on_begin_pass(&mut self, _: &mut Ui) {
        self.taken.clear();
    }

    fn on_end_pass(&mut self, ui: &mut Ui) {
        let ctx = ui.ctx();
        for (row, taken) in self.taken.drain(..) {
            let is = ctx.viewport(|viewport| viewport.this_pass.widgets.get(row).map(|row| row.rect));
            if is.is_some_and(|is| is.is_finite() && is.y_range() != taken) {
                ctx.request_discard("a row is higher or lower than before");
                ctx.request_repaint();
            }
        }
    }
}
