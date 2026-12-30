//! What a component remembers from one frame to the next.

use core::any::{Any, TypeId};
use std::collections::HashMap;

use egui::{Context, Id, Plugin, Ui, ViewportId};

/// What was kept under this id in the last frame of this window, or earlier in this one.
pub(crate) fn kept<T: Any + Clone + Send + Sync>(ctx: &Context, id: Id) -> Option<T> {
    let kept = ctx.plugin_opt::<Kept>()?;
    let kept = kept.lock();
    let (_, value) = kept.values.get(&(ctx.viewport_id(), id, TypeId::of::<T>()))?;
    value.downcast_ref::<T>().cloned()
}

/// Remembers a value until the end of the next frame. It counts for this window alone, because an application
/// may give a control one id in two of them. What a frame does not keep once more is gone behind it, so an
/// entry or a panel that is no longer drawn leaves nothing. Of a frame that egui draws several times, the last pass
/// decides: what only a pass has drawn that nobody gets to see was not there.
pub(crate) fn keep<T: Any + Clone + Send + Sync>(ctx: &Context, id: Id, value: T) {
    let kept = ctx.plugin_or_default::<Kept>();
    let key = (ctx.viewport_id(), id, TypeId::of::<T>());
    let pass = ctx.cumulative_pass_nr();
    kept.lock().values.insert(key, (pass, Box::new(value)));
}

/// A value that egui itself needs between frames, such as the empty state by which it knows that a text field
/// has the focus. A control that goes away cannot take the value out itself.
#[derive(Clone, Copy)]
struct InEgui(fn(&Context, Id));

pub(super) fn keep_in_egui<T: Any>(ctx: &Context, id: Id) {
    let remove = InEgui(|ctx, id| ctx.data_mut(|data| data.remove::<T>(id)));
    keep(ctx, id, remove);
}

/// Forgets a value already in this frame, as when the pointer has let go of what it stood for.
pub(super) fn forget<T: Any>(ctx: &Context, id: Id) {
    if let Some(kept) = ctx.plugin_opt::<Kept>() {
        let key = (ctx.viewport_id(), id, TypeId::of::<T>());
        kept.lock().values.remove(&key);
    }
}

/// How many values are kept, in all windows.
pub(super) fn kept_values(ctx: &Context) -> usize {
    let kept = ctx.plugin_opt::<Kept>();
    kept.map_or(0, |kept| kept.lock().values.len())
}

type Key = (ViewportId, Id, TypeId);

#[derive(Default)]
struct Kept {
    /// With the last pass that kept them.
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
        let (window, pass) = (ctx.viewport_id(), ctx.cumulative_pass_nr());
        let mut gone = Vec::new();
        ctx.input(|input| {
            self.values.retain(|(of, id, _), (kept, value)| {
                let stays = if *of == window {
                    *kept == pass
                } else {
                    input.raw.viewports.contains_key(of)
                };
                if !stays && let Some(InEgui(remove)) = value.downcast_ref() {
                    gone.push((*id, *remove));
                }
                stays
            });
        });
        for (id, remove) in gone {
            // egui has one set of ids for all windows. Another window may still be using this one.
            let still_here = ctx.input(|input| {
                input
                    .raw
                    .viewports
                    .keys()
                    .any(|of| self.values.contains_key(&(*of, id, TypeId::of::<InEgui>())))
            });
            if !still_here {
                remove(ctx, id);
            }
        }
    }
}
