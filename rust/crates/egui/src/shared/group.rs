//! The focus in a group: one entry stands in the order of Tab for all of them, and the arrow keys move between
//! them.

use egui::{Context, Event, Id, Key, Ui};
use pickman_behavior::group::{GroupDirection, GroupKey, GroupOptions, next_in_group};

use super::press::TakesFocus;

/// What the keyboard does with a group in this frame.
#[derive(Clone, Copy, Debug)]
pub struct GroupFocus {
    /// The entry in the order of Tab.
    pub stop: Option<usize>,
    /// The one that has the focus.
    pub focused: Option<usize>,
    /// The one that a key has just gone to.
    pub moved_to: Option<usize>,
}

impl GroupFocus {
    /// How an entry comes to the focus.
    #[must_use]
    pub fn of(&self, index: usize) -> TakesFocus {
        if self.stop == Some(index) {
            TakesFocus::InOrder
        } else {
            TakesFocus::BesideOrder
        }
    }
}

/// Moves the focus with the keys that have come in. It is called before the entries are drawn.
///
/// `home` is the entry that Tab goes to where it can, such as the chosen one. Else it is the first that is not
/// disabled. A Label or an application that gives the focus to `group` itself gives it to that entry. In a piece
/// of the window that egui disables, no entry has a part in any of this.
pub fn group_focus(
    ui: &Ui,
    group: Id,
    entries: &[Id],
    disabled: &[bool],
    home: Option<usize>,
    direction: GroupDirection,
) -> GroupFocus {
    let ctx = ui.ctx();
    let disabled: Vec<_> = disabled
        .iter()
        .map(|disabled| *disabled || !ui.is_enabled())
        .collect();
    let home = home
        .filter(|index| !disabled[*index])
        .or_else(|| disabled.iter().position(|disabled| !disabled));
    if ctx.memory(|memory| memory.has_focus(group)) {
        ctx.memory_mut(|memory| match home {
            Some(home) => memory.request_focus(entries[home]),
            None => memory.surrender_focus(group),
        });
    }

    let has_focus = |id: &Id| ctx.memory(|memory| memory.has_focus(*id));
    let mut focused = entries.iter().position(has_focus);
    // A key that has just brought the focus here was meant for something else.
    let listens = focused.is_some_and(|index| {
        let had_focus = ctx.memory(|memory| memory.had_focus_last_frame(entries[index]));
        had_focus && !disabled[index]
    });
    let mut moved_to = None;
    if listens {
        let options = GroupOptions {
            direction,
            wraps: true,
        };
        for key in take_keys(ctx, direction) {
            if let Some(next) = next_in_group(&disabled, focused, key, options) {
                (focused, moved_to) = (Some(next), Some(next));
            }
        }
    }
    if let Some(next) = moved_to {
        ctx.memory_mut(|memory| memory.request_focus(entries[next]));
    }
    GroupFocus {
        stop: focused.filter(|index| !disabled[*index]).or(home),
        focused,
        moved_to,
    }
}

/// Takes the keys of a group out of the events, so that the page does not scroll with them as well.
fn take_keys(ctx: &Context, direction: GroupDirection) -> Vec<GroupKey> {
    let mut keys = Vec::new();
    ctx.input_mut(|input| {
        input.events.retain(|event| {
            let &Event::Key {
                key,
                pressed: true,
                modifiers,
                ..
            } = event
            else {
                return true;
            };
            let key = match key {
                Key::ArrowLeft if direction != GroupDirection::Column => GroupKey::ArrowLeft,
                Key::ArrowRight if direction != GroupDirection::Column => GroupKey::ArrowRight,
                Key::ArrowUp if direction != GroupDirection::Row => GroupKey::ArrowUp,
                Key::ArrowDown if direction != GroupDirection::Row => GroupKey::ArrowDown,
                Key::Home => GroupKey::Home,
                Key::End => GroupKey::End,
                _ => return true,
            };
            if modifiers.any() {
                return true;
            }
            keys.push(key);
            false
        });
    });
    keys
}
