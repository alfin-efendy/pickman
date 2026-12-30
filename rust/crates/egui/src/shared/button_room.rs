//! How wide the Buttons in a row may be, where they share their room with something else, as in an Input Group.

use std::sync::Arc;

use egui::mutex::Mutex;
use egui::{Id, Ui, UiBuilder, UiStackInfo};

use super::kept::{keep, kept};
use super::press::Press;

/// The name of the room among the tags that a `Ui` of egui carries.
const TAG: &str = "pickman room for buttons";

/// How wide a Button may be.
#[derive(Clone, Copy, Debug)]
pub(crate) struct ButtonWidth {
    /// With no more than an ellipsis.
    pub least: f32,
    /// With all of its text.
    pub natural: f32,
    /// As it is drawn.
    pub now: f32,
}

impl ButtonWidth {
    /// How wide it is where no Button may be wider than `most`.
    pub fn at(self, most: f32) -> f32 {
        most.clamp(self.least, self.natural)
    }

    /// Whether it is still what it was, however wide it was drawn.
    pub fn is_as(&self, other: &Self) -> bool {
        self.least == other.least && self.natural == other.natural
    }
}

/// What the Buttons in a row are told, and what they answer.
#[derive(Clone)]
pub(crate) struct ButtonRoom {
    /// No Button is wider, unless it cannot get narrower.
    pub most: f32,
    seen: Arc<Mutex<Vec<ButtonWidth>>>,
}

impl ButtonRoom {
    /// The one that a Button stands in, if there is one.
    pub fn of(ui: &Ui) -> Option<Self> {
        let rooms = ui.stack().iter();
        let mut rooms = rooms.filter_map(|stack| stack.tags().get_downcast::<Self>(TAG));
        rooms.next().cloned()
    }

    /// The Button says how wide it may be.
    pub fn say(&self, width: ButtonWidth) {
        self.seen.lock().push(width);
    }

    /// Takes the press from a Button that has taken the place of another one while the pointer held that. Without an id
    /// of the application, both have the same.
    pub fn check(ui: &Ui, id: Id, label: &str, press: &mut Press) {
        #[derive(Clone)]
        struct HeldAs(String);

        let ctx = ui.ctx();
        let held_as = kept::<HeldAs>(ctx, id);
        let is_another = held_as.as_ref().is_some_and(|HeldAs(held)| held != label);
        if ctx.input(|input| input.pointer.primary_down())
            && let Some(held_as) = held_as.or_else(|| press.states.pressed.then(|| HeldAs(label.to_owned())))
        {
            keep(ctx, id, held_as);
        }
        if is_another {
            press.states.pressed = false;
            press.fires &= !ctx.input(|input| input.pointer.primary_released());
        }
    }

    /// Draws Buttons that are at most this wide, and gives how wide each may be, in their order.
    pub fn show<R>(ui: &mut Ui, most: f32, draw: impl FnOnce(&mut Ui) -> R) -> (R, Vec<ButtonWidth>) {
        let seen = Arc::<Mutex<Vec<ButtonWidth>>>::default();
        let room = Self {
            most,
            seen: Arc::clone(&seen),
        };
        let info = UiStackInfo::default().with_tag_value(TAG, room);
        let drawn = ui.scope_builder(UiBuilder::new().ui_stack_info(info), draw);
        let seen = core::mem::take(&mut *seen.lock());
        (drawn.inner, seen)
    }
}

/// How wide the widest Button may be, so that all of them fit into `room`. The widest gets narrower first, until it
/// is as wide as the next one, and then both do.
pub(crate) fn widest_that_fits(buttons: &[ButtonWidth], room: f32) -> f32 {
    let all = |most: f32| buttons.iter().map(|button| button.at(most)).sum::<f32>();
    if all(f32::INFINITY) <= room {
        return f32::INFINITY;
    }
    // Between two of these, all that are neither whole nor at their least get narrower alike.
    let mut turns: Vec<_> = buttons.iter().flat_map(|one| [one.least, one.natural]).collect();
    turns.sort_by(f32::total_cmp);
    let Some(turn) = turns.into_iter().rfind(|turn| all(*turn) <= room) else {
        return 0.0;
    };
    let changing = buttons
        .iter()
        .filter(|one| one.least <= turn && turn < one.natural);
    match changing.count() {
        0 => turn,
        count => turn + (room - all(turn)) / count as f32,
    }
}

#[cfg(test)]
mod tests {
    use super::{ButtonWidth, widest_that_fits};

    fn widths(buttons: &[(f32, f32)], room: f32) -> Vec<f32> {
        let buttons: Vec<_> = buttons
            .iter()
            .map(|&(least, natural)| ButtonWidth {
                least,
                natural,
                now: natural,
            })
            .collect();
        let most = widest_that_fits(&buttons, room);
        buttons.iter().map(|button| button.at(most)).collect()
    }

    #[test]
    fn the_widest_gets_narrower_first() {
        let buttons = [(32.0, 32.0), (30.0, 100.0), (30.0, 60.0)];
        assert_eq!(
            widths(&buttons, 192.0),
            [32.0, 100.0, 60.0],
            "they fit as they are"
        );
        assert_eq!(widths(&buttons, 172.0), [32.0, 80.0, 60.0]);
        assert_eq!(widths(&buttons, 152.0), [32.0, 60.0, 60.0]);
        assert_eq!(widths(&buttons, 132.0), [32.0, 50.0, 50.0]);
        assert_eq!(widths(&buttons, 92.0), [32.0, 30.0, 30.0]);
        assert_eq!(widths(&buttons, 10.0), [32.0, 30.0, 30.0], "less they cannot be");
        assert_eq!(widths(&[], 0.0), Vec::<f32>::new());
    }
}
