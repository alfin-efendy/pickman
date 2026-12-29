//! A value that glides only for a reason: a pill goes to the item that was chosen, and stays with its item when
//! the window changes.

use egui::{Id, Ui};

use super::look::Movement;

#[derive(Clone, Copy)]
struct Last {
    cause: Id,
    target: f32,
    /// How often it has jumped. Behind each jump it moves under an id of its own.
    jumps: u64,
}

/// The value on its way to `target`. It glides there when `cause` has changed, and is there at once when only
/// the target has.
pub fn following(ui: &Ui, id: Id, cause: Id, target: f32, movement: &Movement) -> f32 {
    let key = id.with(("following", ui.ctx().viewport_id()));
    let last = ui.data(|data| data.get_temp::<Last>(key));
    let jumps = last.map_or(0, |last| {
        last.jumps + u64::from(last.cause == cause && last.target != target)
    });
    let now = Last { cause, target, jumps };
    ui.data_mut(|data| data.insert_temp(key, now));
    movement.toward(ui.ctx(), id.with(("way", jumps)), target)
}
