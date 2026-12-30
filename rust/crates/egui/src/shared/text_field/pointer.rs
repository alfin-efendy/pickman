//! Whether the pointer is on a text field. egui gives a `TextEdit` also a pointer that is a little beside it.

use egui::response::Flags;
use egui::{Context, Event, Id, Pos2, Rect, Response, SurrenderFocusOn, Ui, Vec2};

use super::super::handed_press::without_pointer;

/// The smallest press area of every control, in both directions, as section 1 of the components says. The contracts
/// of Input and Textarea do not repeat it, because both are larger where they are of any use.
const LEAST: f32 = 24.0;

/// Where a middle click will paste. The field with the focus may be drawn before this one.
#[derive(Clone, Copy)]
struct PasteArea(Rect);

/// Where a button of the mouse went down that is still held.
#[derive(Clone, Copy, Debug)]
pub(super) struct Press {
    is_inside: bool,
    /// Whether egui gives it to the field, though it is none of its own.
    is_foreign: bool,
}

/// The pointer in this frame.
#[derive(Clone, Copy, Debug)]
pub(super) struct Pointer {
    /// The press area in the window, for events with a position of their own.
    area: Rect,
    /// It is in the press area, or went down there and has not let go yet.
    is_inside: bool,
    is_foreign: bool,
    /// A field that it is not over loses the focus by it.
    pub leaves: bool,
    /// The `TextEdit` does not get to see it.
    pub is_hidden: bool,
}

impl Pointer {
    /// `press` stays from frame to frame. A click beside the field takes the focus away from it, as one anywhere
    /// else.
    pub fn of(ui: &Ui, id: Id, rect: Rect, press: &mut Option<Press>) -> Self {
        let ctx = ui.ctx();
        let area = Rect::from_center_size(rect.center(), rect.size().max(Vec2::splat(LEAST)));
        let area = area.intersect(ui.clip_rect());
        let to_window = ctx.layer_transform_to_global(ui.layer_id());
        let area = to_window.map_or(area, |transform| transform * area);
        let is_in = |at: Pos2| area.contains(at);
        let gives_up = ctx.options(|options| options.input_options.surrender_focus_on);

        let now = ctx.viewport(|viewport| {
            let (input, hits) = (&viewport.input, &viewport.hits);
            let is_hit = [hits.click, hits.drag].iter().flatten().any(|hit| hit.id == id);
            for event in &input.events {
                if let &Event::PointerButton {
                    pos, pressed: true, ..
                } = event
                {
                    let is_inside = is_in(pos);
                    *press = Some(Press {
                        is_inside,
                        is_foreign: is_hit && !is_inside,
                    });
                }
            }
            let held = *press;
            if !input.pointer.any_down() {
                *press = None;
            }
            let is_over = input.pointer.interact_pos().is_some_and(is_in);
            Self {
                area,
                is_inside: held.map_or(is_over, |press| press.is_inside),
                is_foreign: held.is_some_and(|press| press.is_foreign),
                is_hidden: held.is_some_and(|press| press.is_foreign),
                leaves: match gives_up {
                    SurrenderFocusOn::Presses => input.pointer.any_pressed(),
                    SurrenderFocusOn::Clicks => input.pointer.any_click(),
                    SurrenderFocusOn::Never => false,
                },
            }
        });
        if now.is_foreign && now.leaves {
            ctx.memory_mut(|memory| memory.surrender_focus(id));
        }
        now
    }

    pub fn register_paste(self, ctx: &Context, id: Id, editable: bool) {
        let area = if editable { self.area } else { Rect::NOTHING };
        super::super::kept::keep(ctx, id, PasteArea(area));
    }

    pub fn paste_target(ctx: &Context, pos: Pos2) -> Option<Id> {
        let hits = ctx.interaction_snapshot(|hits| hits.contains_pointer.clone());
        hits.into_iter().find(|&id| {
            super::super::kept::kept::<PasteArea>(ctx, id).is_some_and(|area| area.0.contains(pos))
        })
    }

    /// When the target of a middle paste was drawn first, the field that had the focus still needs it
    /// to take the keys before the paste. Return the target to give the focus back to afterwards.
    pub fn before_paste(ctx: &Context, id: Id) -> Option<Id> {
        let focused = ctx.memory(|memory| memory.had_focus_last_frame(id).then(|| memory.focused()))??;
        if focused == id {
            return None;
        }
        let pos = ctx.input(|input| {
            input.events.iter().skip(1).find_map(|event| match event {
                Event::MiddleClickPaste { pos, .. } => Some(*pos),
                _ => None,
            })
        })?;
        if Self::paste_target(ctx, pos) != Some(focused) {
            return None;
        }
        ctx.memory_mut(|memory| memory.request_focus(id));
        Some(focused)
    }

    /// Draws the `TextEdit`. A pointer that is not meant for it is not there for that long.
    pub fn draw<R>(self, ctx: &Context, draw: impl FnOnce() -> R) -> R {
        let look = ctx.output(|output| output.cursor_icon);
        let drawn = without_pointer(ctx, self.is_hidden, draw);
        if !self.is_inside {
            ctx.output_mut(|output| output.cursor_icon = look);
        }
        drawn
    }

    /// Takes out of the answer of egui what is not so.
    pub fn correct(self, response: &mut Response) {
        if !self.is_inside {
            response.flags -= Flags::HOVERED | Flags::CONTAINS_POINTER | Flags::CLICKED;
        }
        if self.is_foreign {
            response.flags -=
                Flags::IS_POINTER_BUTTON_DOWN_ON | Flags::DRAG_STARTED | Flags::DRAGGED | Flags::DRAG_STOPPED;
        }
    }
}
