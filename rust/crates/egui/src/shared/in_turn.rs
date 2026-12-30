//! The order of what the user types and of what moves the focus, where one slow frame holds both.
//!
//! egui takes the focus from a text field before that has read its keys, and gives it to another one only behind them.
//! So letters and a press on something else in one frame act in the wrong order, or not at all. Which control gets the
//! focus shows only when all of the frame is drawn. There the frame ends, and the rest of its events comes in the next
//! one, which follows at once. It ends behind a press on the trigger of a panel too, where that decides what comes next.

use std::collections::HashMap;

use egui::accesskit::Action;
use egui::{Context, Event, Id, Key, Modifiers, Plugin, Pos2, RawInput, TouchPhase, Ui, ViewportId};

use super::names::gives_focus;
use super::panel::depends_on_a_trigger;

/// Sees to the order from the next frame on. Whatever may bring a text field with a press calls it in every frame.
pub(super) fn in_turn(ctx: &Context) {
    ctx.plugin_or_default::<InTurn>();
}

/// The same for a text field: in its window, also what comes before a press has an order.
pub(super) fn text_in_turn(ctx: &Context) {
    let turns = ctx.plugin_or_default::<InTurn>();
    let mut turns = turns.lock();
    turns.windows.entry(ctx.viewport_id()).or_default().has_text = true;
}

/// Whether something of this frame waits for the next one.
pub(super) fn waits(ctx: &Context) -> bool {
    let turns = ctx.plugin_opt::<InTurn>();
    turns.is_some_and(|turns| {
        let turns = turns.lock();
        let window = turns.windows.get(&ctx.viewport_id());
        window.is_some_and(|window| !window.waiting.is_empty())
    })
}

#[derive(Default)]
struct InTurn {
    windows: HashMap<ViewportId, OfWindow>,
}

#[derive(Default)]
struct OfWindow {
    /// The frame that was drawn last. Only its first pass has events.
    frame: Option<u64>,
    /// Whether that has a text field of the kit.
    has_text: bool,
    /// Whether it had a press, a Tab, and one with Shift.
    press: bool,
    tab: bool,
    tab_back: bool,
    /// What had the focus behind it, and behind the one before.
    focused: Option<Id>,
    focused_before: Option<Id>,
    /// What the next frame gets before its own events.
    waiting: Vec<Event>,
}

/// What an event does with the focus.
#[derive(Clone, Copy, Eq, PartialEq)]
enum Does {
    /// It is meant for whatever has the focus.
    Types,
    /// It moves the focus on. egui takes one of these in a frame.
    Tab,
    /// It gives the focus to what lies there, or takes it away.
    Presses,
    /// egui takes the focus with it from a field that has just got it, before anything is drawn.
    Escapes,
}

impl Does {
    fn of(event: &Event, is_focus_new: bool) -> Option<Self> {
        match event {
            Event::Key {
                key: Key::Tab,
                pressed: true,
                modifiers: Modifiers::NONE | Modifiers::SHIFT,
                ..
            } => Some(Self::Tab),
            Event::Key {
                key: Key::Escape,
                pressed: true,
                ..
            } if is_focus_new => Some(Self::Escapes),
            Event::Key { pressed: true, .. } | Event::Copy | Event::Cut => Some(Self::Types),
            event if is_text(event) => Some(Self::Types),
            Event::PointerButton { .. }
            | Event::Touch {
                phase: TouchPhase::Start | TouchPhase::End,
                ..
            } => Some(Self::Presses),
            Event::AccessKitActionRequest(request) => {
                let presses = matches!(request.action, Action::Focus | Action::Click);
                presses.then_some(Self::Presses)
            }
            _ => None,
        }
    }
}

/// Whether it is more than a move of the pointer or a key that goes up.
pub(super) fn is_heard(event: &Event) -> bool {
    Does::of(event, false).is_some()
}

/// Whether only a text field takes it.
fn is_text(event: &Event) -> bool {
    matches!(event, Event::Text(_) | Event::Paste(_) | Event::Ime(_))
}

/// Where the pointer goes down with this event.
fn goes_down(event: &Event) -> Option<Pos2> {
    match *event {
        Event::PointerButton {
            pos, pressed: true, ..
        }
        | Event::Touch {
            pos,
            phase: TouchPhase::Start,
            ..
        } => Some(pos),
        _ => None,
    }
}

impl OfWindow {
    /// How many of these events the next frame gets. Two presses that are no more than `near` from each other may be a
    /// double click, which egui knows only by their time.
    fn turn(&self, events: &[Event], near: f32) -> usize {
        // A press on the field that has the focus gives it that anew.
        let is_focus_new = self.press || self.focused != self.focused_before;
        let does = |event: &Event| Does::of(event, is_focus_new);
        let (mut last, mut pressed) = (None, None::<Pos2>);
        for (at, event) in events.iter().enumerate() {
            let Some(now) = does(event) else {
                continue;
            };
            let place = goes_down(event);
            let is_elsewhere = place
                .zip(pressed)
                .is_some_and(|(to, from)| to.distance(from) > near);
            let is_other = last.is_some_and(|last| last != now || now == Does::Tab) || is_elsewhere;
            if is_other {
                // Where no text field is seen, a press may still bring one for the text behind it.
                let mut typed = events[at..]
                    .iter()
                    .take_while(|event| does(event).is_none_or(|does| does == Does::Types));
                if self.has_text || typed.any(is_text) {
                    return at;
                }
            }
            last = Some(now);
            pressed = place.or(pressed);
        }
        events.len()
    }

    /// Whether the focus that the last frame has given comes only with the next one, and that begins with a key. The key
    /// is meant for what has the focus then, so it waits for one frame more.
    fn is_early(&self, events: &[Event], is_given: bool) -> bool {
        let moves = is_given || self.tab_back || self.tab && self.focused.is_none();
        let first = events.iter().find_map(|event| Does::of(event, false));
        self.has_text && moves && first.is_some_and(|first| first != Does::Presses)
    }

    fn take(&mut self, ctx: &Context, window: ViewportId, new: &mut Vec<Event>) -> Vec<Event> {
        let mut events = core::mem::take(&mut self.waiting);
        events.append(new);
        let near = ctx.options(|options| options.input_options.max_click_dist);
        let turn = if self.is_early(&events, gives_focus(ctx, window)) {
            0
        } else {
            let turn = self.turn(&events, near);
            depends_on_a_trigger(ctx, window, &events[..turn]).unwrap_or(turn)
        };
        self.waiting = events.split_off(turn);
        let has = |wanted: Does| {
            let mut events = events.iter();
            events.find(|event| Does::of(event, false) == Some(wanted))
        };
        let tab = has(Does::Tab);
        self.press = has(Does::Presses).is_some();
        self.tab = tab.is_some();
        self.tab_back = matches!(tab, Some(Event::Key { modifiers, .. }) if modifiers.shift);
        events
    }
}

impl Plugin for InTurn {
    fn debug_name(&self) -> &'static str {
        "pickman turns"
    }

    fn input_hook(&mut self, ctx: &Context, input: &mut RawInput) {
        let Some(window) = self.windows.get_mut(&input.viewport_id) else {
            return;
        };
        if window.frame != Some(ctx.cumulative_frame_nr_for(input.viewport_id)) {
            input.events = window.take(ctx, input.viewport_id, &mut input.events);
        }
    }

    fn on_begin_pass(&mut self, ui: &mut Ui) {
        let ctx = ui.ctx();
        ctx.input(|input| {
            self.windows
                .retain(|window, _| input.raw.viewports.contains_key(window));
        });
        let window = self.windows.entry(ctx.viewport_id()).or_default();
        let frame = Some(ctx.cumulative_frame_nr());
        if window.frame != frame {
            window.frame = frame;
            window.focused_before = window.focused;
        }
        window.has_text = false;
        if !window.waiting.is_empty() {
            ctx.request_repaint();
        }
    }

    fn on_end_pass(&mut self, ui: &mut Ui) {
        let ctx = ui.ctx();
        let window = self.windows.entry(ctx.viewport_id()).or_default();
        window.focused = ctx.memory(|memory| memory.focused());
    }
}
