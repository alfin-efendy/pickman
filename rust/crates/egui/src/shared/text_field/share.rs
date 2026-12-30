//! Which part of a frame a text field reads. A slow frame may hold letters, a press on something else and letters again.
//! egui moves the focus only while it draws, so a `TextEdit` would lose them or give them to the wrong field.

use egui::{Context, Event, FocusDirection, Id, Key, Modifiers, Pos2, SurrenderFocusOn, WidgetRect};

use super::super::focus::{focus_by_pointer, focused_at_start};
use super::super::kept::{keep, kept};
use super::super::names::pressed_by_label;

/// An event that moves the focus, for one field.
#[derive(Clone, Copy, PartialEq)]
pub(super) enum Turn {
    /// To this field, by a press in this place.
    Press(Pos2),
    /// To this field, by Tab in the one before.
    Tab,
    /// Away from it, by a press.
    Leaves,
    /// Away from it, by Tab.
    TabsOut,
}

impl Turn {
    /// Whether the field has the focus behind it.
    pub fn comes(self) -> bool {
        matches!(self, Self::Press(_) | Self::Tab)
    }
}

/// Tab has led out of a text field in this pass, with this event.
#[derive(Clone, Copy)]
struct TabbedAt(u64, usize);

/// What a field reads in a frame in which egui alone would read something else.
pub(super) struct Share {
    /// Whether it had the focus when the frame began.
    pub had: bool,
    turns: Vec<(usize, Turn)>,
    /// What has the focus by now, and whether egui takes it from this field for a press elsewhere.
    now: Option<Id>,
    surrenders: bool,
    /// Whether the `TextEdit` gets to see no pointer. It would take the focus for a press elsewhere, and put the caret
    /// where the pointer is only behind the letters.
    pub hides_pointer: bool,
}

impl Share {
    /// None where the field and egui agree, as in every frame that does not hold both, something typed and something that
    /// moves the focus.
    ///
    /// It goes by the places of the last frame, which the user has seen. A press on a Label or on the text of an Input
    /// Group gives the focus only in the next frame, and so does Shift and Tab: what comes behind it in this one is
    /// read by nobody.
    pub fn of(ctx: &Context, id: Id) -> Option<Self> {
        let events = ctx.input(|input| input.events.clone());
        let tab = kept::<TabbedAt>(ctx, Id::unique("pickman tab"));
        let tab = tab.filter(|TabbedAt(pass, _)| *pass == ctx.cumulative_pass_nr());
        let now = ctx.memory(|memory| memory.focused());
        let gives_up = ctx.options(|options| options.input_options.surrender_focus_on);
        let is_over = ctx.interaction_snapshot(|now| now.hovered.contains(&id));
        let (is_press, is_click, is_touch) = ctx.input(|input| {
            let pointer = &input.pointer;
            (
                pointer.any_pressed(),
                pointer.any_click(),
                input.has_touch_screen(),
            )
        });
        // A finger that goes down may still scroll.
        let counts = is_click || !is_touch;
        let surrenders = !is_over
            && match gives_up {
                SurrenderFocusOn::Presses => is_press,
                SurrenderFocusOn::Clicks => is_click,
                SurrenderFocusOn::Never => false,
            };
        let by_label = now.is_some_and(|now| pressed_by_label(ctx, now));
        let had = now == Some(id) || focused_at_start(ctx) == Some(id) && !by_label;
        let reads = now == Some(id) && !surrenders;

        let (mut has, mut goes_down, mut is_other) = (had, false, false);
        let mut turns = Vec::new();
        for (index, event) in events.iter().enumerate() {
            let turn = match *event {
                Event::PointerButton { pos, pressed, .. } => {
                    goes_down |= pressed;
                    let on = pressed_at(ctx, pos);
                    let is_here = on.is_some_and(|on| on.id == id);
                    let takes = on.is_some_and(|on| on.sense.is_focusable());
                    let comes = !has && is_here && pressed && counts;
                    // Where the pointer went down in an earlier frame, egui takes the focus for its lift.
                    let leaves = if pressed {
                        takes && counts || !reads
                    } else {
                        !goes_down && surrenders
                    };
                    comes
                        .then_some(Turn::Press(pos))
                        .or((has && !is_here && leaves).then_some(Turn::Leaves))
                }
                Event::Key {
                    key: Key::Tab,
                    pressed: true,
                    modifiers: Modifiers::NONE | Modifiers::SHIFT,
                    ..
                } if has => {
                    let at = TabbedAt(ctx.cumulative_pass_nr(), index);
                    keep(ctx, Id::unique("pickman tab"), at);
                    Some(Turn::TabsOut)
                }
                // The field before has given the focus to the next control, and that is this one.
                _ => (now.is_none() && tab.is_some_and(|TabbedAt(_, at)| at == index)).then_some(Turn::Tab),
            };
            if let Some(turn) = turn {
                has = turn.comes();
                turns.push((index, turn));
            } else {
                is_other |= has != reads && is_typed(event);
            }
        }
        (is_other && !turns.is_empty()).then_some(Self {
            had,
            turns,
            now,
            surrenders,
            hides_pointer: is_press || is_click,
        })
    }

    /// What this event does with the focus.
    pub fn turn(&self, index: usize) -> Option<Turn> {
        let turn = self.turns.iter().find(|(at, _)| *at == index);
        turn.map(|(_, turn)| *turn)
    }

    /// Where a press has put the focus last. egui itself moves it for a Tab.
    fn by_press(&self) -> Option<Turn> {
        let mut turns = self.turns.iter().rev().map(|(_, turn)| *turn);
        turns.find(|turn| matches!(turn, Turn::Press(_) | Turn::Leaves))
    }

    /// Lets the `TextEdit` read as if the field had the focus.
    pub fn begin(&self, ctx: &Context, id: Id) {
        ctx.memory_mut(|memory| {
            if self.now != Some(id) {
                memory.request_focus(id);
            }
            if self.by_press().is_some() {
                // A press decides, also when there was a Tab in the same frame.
                memory.move_focus(FocusDirection::None);
            }
        });
    }

    /// Behind it, the focus goes where the frame has put it.
    pub fn end(&self, ctx: &Context, id: Id) {
        match (self.by_press(), self.now) {
            (Some(Turn::Press(_)), _) => focus_by_pointer(ctx, id),
            (None, _) => {}
            (_, Some(now)) if now != id => ctx.memory_mut(|memory| memory.request_focus(now)),
            (_, now) => {
                if now.is_none() || self.surrenders {
                    ctx.memory_mut(|memory| memory.surrender_focus(id));
                }
            }
        }
    }
}

/// Whether a text field does something with an event.
fn is_typed(event: &Event) -> bool {
    matches!(
        event,
        Event::Key { pressed: true, .. }
            | Event::Text(_)
            | Event::Paste(_)
            | Event::Copy
            | Event::Cut
            | Event::Ime(_)
            | Event::AccessKitActionRequest(_)
            | Event::MiddleClickPaste { .. }
    )
}

/// What the user has seen in this place that takes a press.
fn pressed_at(ctx: &Context, at: Pos2) -> Option<WidgetRect> {
    let layer = ctx.layer_id_at(at)?;
    let at = ctx
        .layer_transform_from_global(layer)
        .map_or(at, |transform| transform * at);
    ctx.viewport(|viewport| {
        let widgets = viewport.prev_pass.widgets.get_layer(layer);
        let taking = widgets.filter(|widget| widget.enabled && widget.sense.interactive());
        taking
            .filter(|widget| widget.interact_rect.contains(at))
            .last()
            .copied()
    })
}
