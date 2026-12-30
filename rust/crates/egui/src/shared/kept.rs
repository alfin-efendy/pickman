//! What a component remembers from one frame to the next.

use core::any::{Any, TypeId};
use std::collections::HashMap;

use egui::{Context, Id, Plugin, Ui, ViewportId};

use super::panel_stack::remembered_panels;
use crate::theme::remembered_movements;

/// What was kept under this id in the last frame of this window, or earlier in this one.
pub(crate) fn kept<T: Any + Clone + Send + Sync>(ctx: &Context, id: Id) -> Option<T> {
    let kept = ctx.plugin_opt::<Kept>()?;
    let kept = kept.lock();
    let (_, value) = kept.values.get(&(ctx.viewport_id(), id, TypeId::of::<T>()))?;
    value.downcast_ref::<T>().cloned()
}

/// Remembers a value until the end of the next frame. It counts for this window alone, because an application
/// may give a control one id in two of them. What a frame does not keep once more is gone behind it, so an
/// entry or a panel that is no longer drawn leaves nothing.
pub(crate) fn keep<T: Any + Clone + Send + Sync>(ctx: &Context, id: Id, value: T) {
    let kept = ctx.plugin_or_default::<Kept>();
    let key = (ctx.viewport_id(), id, TypeId::of::<T>());
    let frame = ctx.cumulative_frame_nr();
    kept.lock().values.insert(key, (frame, Box::new(value)));
}

/// How many values the kit remembers for its components, in all windows. A test tells by it whether something stays
/// behind that is no longer drawn.
#[must_use]
pub fn remembered(ctx: &Context) -> usize {
    let kept = ctx
        .plugin_opt::<Kept>()
        .map_or(0, |kept| kept.lock().values.len());
    kept + remembered_panels(ctx) + remembered_movements(ctx)
}

type Key = (ViewportId, Id, TypeId);

#[derive(Default)]
struct Kept {
    /// With the last frame that kept them.
    values: HashMap<Key, (u64, Box<dyn Any + Send + Sync>)>,
}

impl Plugin for Kept {
    fn debug_name(&self) -> &'static str {
        "pickman memory"
    }

    fn on_end_pass(&mut self, ui: &mut Ui) {
        let ctx = ui.ctx();
        if ctx.will_discard() {
            // The frame is drawn once more, and that pass may keep more.
            return;
        }
        let (window, frame) = (ctx.viewport_id(), ctx.cumulative_frame_nr());
        ctx.input(|input| {
            self.values.retain(|(of, ..), (kept, _)| {
                if *of == window {
                    *kept == frame
                } else {
                    input.raw.viewports.contains_key(of)
                }
            });
        });
    }
}
