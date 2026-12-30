//! The open panels of each window, from the bottom to the top, and which of them the user wants to close.

use std::collections::HashMap;

use egui::layers::ShapeIdx;
use egui::{
    AreaState, Context, Event, Id, InputState, LayerId, Order, Plugin, RawInput, Rect, Shape, Ui, ViewportId,
};

use super::until::Until;
use super::walk::{Finger, Step, Walk, What};
use super::{PanelChange, PanelOptions, PanelState, forget, leave};
use crate::shared::trigger_scope::Trigger;

/// What a panel is, from the bottom of the stack to its top.
#[derive(Clone, Copy, Debug, Eq, Ord, PartialEq, PartialOrd)]
pub enum PanelKind {
    /// A Dialog or an Alert Dialog.
    Dialog,
    /// A Popover, a menu or an open list.
    Panel,
    Tooltip,
    Toast,
}

impl PanelKind {
    pub(super) const fn order(self) -> Order {
        match self {
            Self::Dialog | Self::Panel => Order::Foreground,
            Self::Tooltip | Self::Toast => Order::Tooltip,
        }
    }
}

/// How the user has closed a panel.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum PanelClose {
    Escape,
    /// A press beside it, and not on its trigger.
    Outside,
    /// Tab past its last control, or Shift and Tab before its first one.
    Tab,
    /// A press on its trigger, where that opens and closes it.
    Trigger,
    /// The panel that it was opened from has closed.
    Around,
}

/// An open panel.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct StackedPanel {
    /// The one that `panel` was given.
    pub id: Id,
    pub kind: PanelKind,
    pub is_modal: bool,
}

/// The open panels of a window, from the bottom to the top. One that leaves is not among them.
#[derive(Clone, Debug, Default, Eq, PartialEq)]
pub struct PanelStack {
    pub panels: Vec<StackedPanel>,
}

impl PanelStack {
    #[must_use]
    pub fn top(&self) -> Option<StackedPanel> {
        self.panels.last().copied()
    }

    /// Whether the rest of the page takes no input.
    #[must_use]
    pub fn has_modal(&self) -> bool {
        self.panels.iter().any(|panel| panel.is_modal)
    }
}

/// The panels that are open in this window, as the last frame has left them.
#[must_use]
pub fn panel_stack(ctx: &Context) -> PanelStack {
    let last = in_window(ctx, |window| {
        // In the middle of a pass, what it has drawn until now is not all.
        if window.pass.is_some_and(|pass| pass != ctx.cumulative_pass_nr()) {
            stacked(&window.now)
        } else {
            window.last.clone()
        }
    });
    let panels = last.into_iter().map(|open| StackedPanel {
        id: open.layer.id,
        kind: open.kind,
        is_modal: open.is_modal,
    });
    PanelStack {
        panels: panels.collect(),
    }
}

/// A panel, with what the stack has to know of it.
#[derive(Clone, Copy, Debug)]
pub(super) struct Open {
    /// Its id is that of the panel.
    pub layer: LayerId,
    pub kind: PanelKind,
    pub is_modal: bool,
    pub trigger: Option<Trigger>,
    /// Whether a press on the trigger opens and closes it.
    pub toggles: bool,
    pub takes_focus: bool,
    /// How many panels had been opened before it.
    pub turn: u64,
    /// Whether it opens in this pass.
    pub rises: bool,
    pub stays_open: bool,
    /// The user has closed it in this pass. Whether the application follows is known only when it calls it again.
    pub left: Option<Left>,
}

#[derive(Clone, Copy, Debug)]
pub(super) struct Left {
    /// Whether the trigger is to get the focus back.
    pub had_focus: bool,
}

/// What is known of the panels of one window.
#[derive(Default)]
pub(super) struct OfWindow {
    /// Those that this pass has drawn, in that order.
    pub now: Vec<Open>,
    /// The pass that has drawn them, until its end. Of the first one that an application has, egui tells no end:
    /// the plugin came in the middle of it.
    pub pass: Option<u64>,
    /// Those that were called in this pass and are not open.
    pub now_closed: Vec<Open>,
    /// Those that are drawn right now, and are closed behind that.
    leaving: Vec<LayerId>,
    /// Those of the last pass, from the bottom to the top.
    last: Vec<Open>,
    closed: Vec<Open>,
    /// The input as the last pass has left it, while something may close.
    before: Option<InputState>,
    /// What the user has done in this pass, all of it, and with the panels.
    events: Vec<Event>,
    /// Those of the events that nobody else hears.
    taken: Vec<usize>,
    /// The presses on a trigger in this pass. The walk foretells them from the last frame, and only the trigger itself
    /// knows whether it still takes them. That stands in `took`, as soon as the trigger is drawn.
    presses: Vec<Step>,
    took: HashMap<(Id, usize), bool>,
    /// What the user has done if some of the presses are none. In the first one all of them count.
    ways: Vec<Way>,
    /// The panels that hang on a trigger that is drawn only behind them, and how many steps each was told.
    waits: Vec<(Id, usize)>,
    /// What those have missed. The next pass begins with it.
    due: Vec<Step>,
    finger: Finger,
    /// The same before this pass.
    last_finger: Finger,
    /// A control that has got the focus back while the pointer was still down. egui takes it again when the
    /// pointer lets go elsewhere.
    pub gives_back: Option<Id>,
    /// Of those that have opened in this pass: the highest one that took the focus, and where it put it.
    claimed: Option<(LayerId, Id)>,
    /// What had the focus behind the last pass.
    focused: Option<Id>,
    /// The text field in which an input method has a word in work.
    composing: Option<Id>,
    /// How many panels have been opened.
    pub turns: u64,
    pub panels: HashMap<Id, PanelState>,
}

/// What the user has done, where some presses on a trigger are none.
struct Way {
    refused: Vec<(Id, usize)>,
    steps: Vec<Step>,
    finger: Finger,
}

/// So many presses on triggers in one frame may turn out to be none. Those behind them count as foretold.
const MOST_IN_DOUBT: usize = 4;

/// What the user has done with one panel.
#[derive(Default)]
pub(super) struct Told {
    pub changes: Vec<PanelChange>,
    /// Its turn, when the last one opens it.
    pub turn: Option<u64>,
    /// The event that has closed it first.
    pub end: Option<usize>,
    /// The event that may have closed it. The next pass tells, and until then its content hears nothing behind that.
    pub may_end: Option<usize>,
}

impl OfWindow {
    /// The trigger of this panel is drawn, so it is known which of the presses it has taken.
    pub fn knows(&mut self, id: Id, options: &PanelOptions<'_>) {
        let was_open = self.was_open(id);
        for press in self.presses.iter().filter(|press| press.panel == id) {
            let What::Press { by_key } = press.what else {
                continue;
            };
            let took = options.trigger.map_or(was_open, |trigger| {
                trigger.fires || by_key && trigger.keys.is_some()
            });
            self.took.insert((id, press.at), took);
        }
    }

    /// Before this pass. With its trigger, an open panel goes too, so a press on that has closed it all the same.
    fn was_open(&self, id: Id) -> bool {
        self.last.iter().any(|open| open.layer.id == id)
    }

    /// Those of the ways that are still possible, the foretold one first.
    fn possible(&self) -> impl Iterator<Item = &Way> {
        let is_so = |way: &&Way| {
            let mut known = self.took.iter();
            known.all(|(press, took)| way.refused.contains(press) != *took)
        };
        self.ways.iter().filter(is_so)
    }

    /// The steps with this panel on which all possible ways agree. Behind them, whether some way goes on, and with
    /// which step the foretold one does.
    fn agreed(&self, id: Id) -> (Vec<Step>, bool, Option<Step>) {
        let of = |way: &Way| -> Vec<Step> {
            let steps = way.steps.iter().filter(|step| step.panel == id);
            steps.copied().collect()
        };
        let ways: Vec<_> = self.possible().map(of).collect();
        let first = ways.first().cloned().unwrap_or_default();
        let is_same = |at: &usize| {
            let step = |way: &Vec<Step>| way.get(*at).map(|step| (step.what, step.at));
            *at < first.len() && ways.iter().all(|way| step(way) == step(&first))
        };
        let length = (0..).take_while(is_same).count();
        let goes_on = ways.iter().any(|way| way.len() > length);
        (first[..length].to_vec(), goes_on, first.get(length).copied())
    }

    /// Behind a pass, every trigger has been drawn. What a panel before its trigger has missed comes in the next pass.
    fn settle(&mut self, ctx: &Context) {
        for press in &self.presses {
            // One that was not drawn at all has gone.
            let was_open = self.was_open(press.panel);
            self.took.entry((press.panel, press.at)).or_insert(was_open);
        }
        let mut waits = core::mem::take(&mut self.waits);
        let way = self.possible().next();
        let (steps, finger) = way.map_or((Vec::new(), self.finger), |way| (way.steps.clone(), way.finger));
        self.finger = finger;
        self.due = steps;
        self.due.retain(|step| {
            let Some((_, told)) = waits.iter_mut().find(|(id, _)| *id == step.panel) else {
                return false;
            };
            let is_told = *told > 0;
            *told = told.saturating_sub(1);
            !is_told && step.what != What::TabAtEnd
        });
        if !self.due.is_empty() {
            ctx.request_repaint();
        }
    }

    /// What the user has done with this panel. `options` say how it was before.
    pub fn told(&mut self, id: Id, options: &PanelOptions<'_>) -> Told {
        // Only now is it known whether the trigger is still there, and takes a press.
        let trigger = options.trigger.filter(|_| options.toggles);
        let is_pressed = trigger.is_some_and(|trigger| trigger.fires);
        let takes_press = trigger.is_some_and(|trigger| trigger.keys.is_some());
        let press = |is_open: bool| match is_open {
            true => PanelChange::Closes(PanelClose::Trigger),
            false => PanelChange::Opens,
        };
        let (steps, waits, next) = self.agreed(id);
        self.waits.retain(|(other, _)| *other != id);
        self.waits.extend(waits.then_some((id, steps.len())));
        let mut told = Told::default();
        let mut is_open = options.is_open;
        let mut is_known = self.presses.iter().any(|press| press.panel == id);
        for step in &steps {
            let change = match step.what {
                What::Press { by_key } => {
                    is_known = true;
                    if !(is_pressed || by_key && takes_press) {
                        continue;
                    }
                    press(is_open)
                }
                What::Closes(how) if is_open => PanelChange::Closes(how),
                What::Closes(_) => continue,
                What::TabAtEnd => {
                    if is_open && options.closes_with_tab && !options.stays_open {
                        // Let egui itself move the focus, but give the content nothing behind this Tab.
                        told.end = told.end.or(Some(step.at + 1));
                    }
                    continue;
                }
            };
            is_open = change == PanelChange::Opens || options.stays_open;
            if !is_open {
                told.end = told.end.or(Some(step.at));
            }
            told.turn = is_open.then_some(step.turn);
            told.changes.push(change);
        }
        let closes = next.filter(|step| is_open && matches!(step.what, What::Closes(_)));
        told.may_end = closes.map(|step| step.at);
        // Such as one by a Label, or on a trigger that was not there in the last frame.
        if is_pressed && !is_known {
            is_open = !is_open;
            told.changes.push(press(!is_open));
            told.turn = None;
        }
        let around = options.trigger.map(|trigger| trigger.layer);
        let leaves = |around| (self.leaving.iter()).any(|panel| self.is_within(around, *panel));
        if is_open && around.is_some_and(leaves) {
            told.changes.push(PanelChange::Closes(PanelClose::Around));
        }
        told
    }

    /// Whether a panel that was opened from inside this one is still open.
    pub fn has_inner(&self, panel: LayerId) -> bool {
        let mut open = self.last.iter().filter(|open| open.layer != panel);
        open.any(|open| self.is_within(open.layer, panel))
    }

    /// What the content of a panel gets of this frame, when it is closed behind so many events.
    fn until(&self, end: usize) -> Option<Until> {
        let before = self.before.clone()?;
        let heard = (0..end).filter(|index| !self.taken.contains(index));
        Some(Until {
            before,
            events: heard.map(|index| self.events[index].clone()).collect(),
        })
    }

    /// Whether a layer is that of this panel, or of one that was opened from inside it.
    pub fn is_within(&self, layer: LayerId, panel: LayerId) -> bool {
        // Those of this pass first. One that is not drawn any more stands only in the last.
        let find = |layer: LayerId| {
            let now = self.now.iter().chain(&self.now_closed);
            let mut all = now.chain(&self.last).chain(&self.closed);
            all.find(|open| open.layer == layer)
        };
        is_within(layer, panel, find)
    }
}

pub(super) fn is_within<'a>(
    layer: LayerId,
    panel: LayerId,
    find: impl Fn(LayerId) -> Option<&'a Open>,
) -> bool {
    let around = |layer: &LayerId| find(*layer)?.trigger.map(|trigger| trigger.layer);
    core::iter::successors(Some(layer), around).any(|layer| layer == panel)
}

/// Reads or changes what is known of the panels of this window. Nothing in `body` may ask for a panel, because they
/// are locked meanwhile.
pub(super) fn in_window<R>(ctx: &Context, body: impl FnOnce(&mut OfWindow) -> R) -> R {
    let panels = ctx.plugin_or_default::<Panels>();
    let mut panels = panels.lock();
    body(panels.windows.entry(ctx.viewport_id()).or_default())
}

/// How many panels are remembered, in all windows.
pub(in crate::shared) fn remembered_panels(ctx: &Context) -> usize {
    ctx.plugin_opt::<Panels>().map_or(0, |panels| {
        let panels = panels.lock();
        panels.windows.values().map(|window| window.panels.len()).sum()
    })
}

#[derive(Default)]
struct Panels {
    windows: HashMap<ViewportId, OfWindow>,
}

impl Plugin for Panels {
    fn debug_name(&self) -> &'static str {
        "pickman panels"
    }

    fn input_hook(&mut self, ctx: &Context, input: &mut RawInput) {
        if let Some(window) = self.windows.get_mut(&input.viewport_id) {
            let may_close = !input.events.is_empty() && !window.panels.is_empty();
            window.before = may_close.then(|| ctx.input_for(input.viewport_id, InputState::clone));
        }
    }

    fn on_begin_pass(&mut self, ui: &mut Ui) {
        let ctx = ui.ctx();
        let there: Vec<_> = ctx.input(|input| input.raw.viewports.keys().copied().collect());
        self.windows.retain(|id, window| {
            let is_there = there.contains(id);
            if !is_there {
                window.panels.values().for_each(|state| forget(ui, state));
            }
            is_there
        });
        if let Some(window) = self.windows.get_mut(&ctx.viewport_id()) {
            if window.pass.is_some() {
                window.stack(ctx);
            }
            window.now.clear();
            window.claimed = None;
            window.now_closed.clear();
            window.leaving.clear();
            window.hear(ctx);
        }
    }

    fn on_end_pass(&mut self, ui: &mut Ui) {
        let ctx = ui.ctx();
        if let Some(window) = self.windows.get_mut(&ctx.viewport_id()) {
            window.settle(ctx);
            window.stack(ctx);
            window.give_back(ctx);
            window.focused = ctx.memory(|memory| memory.focused());
            if !ctx.will_discard() {
                window.panels.retain(|_, state| {
                    let is_there = leave(ctx, state);
                    if !is_there {
                        forget(ui, state);
                    }
                    is_there
                });
            }
        }
    }
}

impl OfWindow {
    /// Behind a pass: those that it has drawn are the open ones.
    fn stack(&mut self, ctx: &Context) {
        self.pass = None;
        self.last = stacked(&self.now);
        self.closed = core::mem::take(&mut self.now_closed);
        paint_in_order(ctx, &self.last);
    }

    /// Goes through what the user did, before anything is drawn.
    fn hear(&mut self, ctx: &Context) {
        self.took.clear();
        self.waits.clear();
        self.events = ctx.input(|input| input.events.clone());
        self.last_finger = self.finger;
        self.taken = self.walk(ctx);
        ctx.input_mut(|input| {
            // An Escape that ended a composition has become an event of the input method.
            input.events.clone_from(&self.events);
            for index in self.taken.iter().rev() {
                input.events.remove(*index);
            }
        });
        // egui itself has heard it already, and has taken the focus from its own widgets, such as a text field.
        if let Some(focused) = self.focused.filter(|_| !self.taken.is_empty())
            && ctx.memory(|memory| memory.focused().is_none())
        {
            ctx.memory_mut(|memory| memory.request_focus(focused));
        }
    }

    /// Gives the events that nobody else may hear.
    fn walk(&mut self, ctx: &Context) -> Vec<usize> {
        let (last, closed, due) = (&self.last, &self.closed, &self.due);
        let (finger, turns, focused) = (self.last_finger, self.turns, self.focused);
        let go = |refused: &[(Id, usize)], events: &mut [Event], composing: &mut Option<Id>| {
            let mut walk = Walk::new(ctx, last.clone(), closed.clone(), finger, turns);
            walk.go(refused, due, events, focused, composing);
            (walk.steps, walk.finger, walk.turns, walk.taken)
        };
        let mut composing = self.composing;
        let (steps, finger, turns, taken) = go(&[], &mut self.events, &mut composing);
        let presses = steps
            .iter()
            .filter(|step| matches!(step.what, What::Press { .. }));
        self.presses = presses.take(MOST_IN_DOUBT).copied().collect();
        self.ways = vec![Way {
            refused: Vec::new(),
            steps,
            finger,
        }];
        for some in 1..1 << self.presses.len() {
            let presses = self.presses.iter().enumerate();
            let refused = presses.filter(|(bit, _)| some >> bit & 1 == 1);
            let refused: Vec<_> = refused.map(|(_, step)| (step.panel, step.at)).collect();
            let (steps, finger, ..) = go(&refused, &mut self.events.clone(), &mut self.composing.clone());
            self.ways.push(Way {
                refused,
                steps,
                finger,
            });
        }
        (self.finger, self.turns, self.composing) = (finger, turns, composing);
        taken
    }

    /// The application shows a panel once more that the user has closed in the last frame. So it never was closed,
    /// and what the user does in this frame is meant for it.
    pub fn stays(&mut self, ctx: &Context, id: Id) {
        let is_it = |panel: &Open| panel.layer.id == id && panel.left.is_some();
        let Some(at) = self.closed.iter().position(is_it) else {
            return;
        };
        let panel = self.closed.remove(at);
        self.last.push(Open { left: None, ..panel });
        self.last = stacked(&self.last);
        if !self.events.is_empty() {
            self.walk(ctx);
        }
    }

    /// The content of a panel is drawn from here on. With an `end`, the panel is closed behind so many events. What
    /// was opened from inside it hears that it is closed too. When it only `may_end`, that hears nothing yet.
    pub fn enters(&mut self, panel: LayerId, end: Option<usize>, may_end: Option<usize>) -> Option<Until> {
        self.leaving.extend(end.map(|_| panel));
        self.until(end.or(may_end)?)
    }

    /// The same, up to here.
    pub fn left(&mut self, panel: LayerId) {
        self.leaving.retain(|leaving| *leaving != panel);
    }

    /// The user has closed a panel that this pass has drawn.
    pub fn leaves(&mut self, id: Id, left: Left) {
        if let Some(at) = self.now.iter().position(|panel| panel.layer.id == id) {
            let panel = self.now.remove(at);
            self.now_closed.push(Open {
                left: Some(left),
                ..panel
            });
        }
    }

    /// Several panels may open in a different order than that of their calls. A focus given by another panel
    /// is no wish of the application. Its trigger too may have just taken the focus with a press.
    pub fn claim(&mut self, layer: LayerId, control: Id, focused: Option<Id>, holds: bool) -> Option<Id> {
        if !holds && !self.claimed.is_some_and(|(_, given)| Some(given) == focused) {
            return None;
        }
        if let Some((other, given)) = self.claimed {
            let both = |open: &Open| open.layer == layer || open.layer == other;
            let top = stacked(&self.now).into_iter().rfind(both);
            if top.is_some_and(|top| top.layer == other) {
                return Some(given);
            }
        }
        self.claimed = Some((layer, control));
        Some(control)
    }

    /// Gives a control the focus once more when egui has taken it for the lift of the pointer that had closed a
    /// panel.
    fn give_back(&mut self, ctx: &Context) {
        if ctx.input(|input| input.pointer.any_down()) {
            return;
        }
        if let Some(control) = self.gives_back.take()
            && ctx.memory(|memory| memory.focused().is_none())
        {
            ctx.memory_mut(|memory| memory.request_focus(control));
        }
    }
}

/// Those that were drawn, from the bottom to the top. A panel stands above all of its kind that were opened before
/// it, and always above the one that it was opened from.
pub(super) fn stacked(drawn: &[Open]) -> Vec<Open> {
    let mut opened = drawn.to_vec();
    opened.sort_by_key(|open| open.turn);
    let mut stack: Vec<Open> = Vec::new();
    for open in opened {
        let below = |below: &Open| {
            below.kind <= open.kind || open.trigger.is_some_and(|trigger| trigger.layer == below.layer)
        };
        let at = stack.iter().rposition(below).map_or(0, |at| at + 1);
        stack.insert(at, open);
    }
    stack
}

/// Has egui paint the panels in the order of the stack, whatever was opened first.
fn paint_in_order(ctx: &Context, stack: &[Open]) {
    let order: Vec<LayerId> = ctx.memory(|memory| memory.layer_ids().collect());
    let place = |open: &Open| order.iter().position(|layer| *layer == open.layer);
    for (index, open) in stack.iter().enumerate() {
        let is_beside = |other: &&Open| other.layer.order == open.layer.order;
        let mut before = stack[..index].iter().filter(is_beside);
        // The topmost one also comes before the windows of the application.
        let is_top = !stack[index + 1..].iter().any(|other| is_beside(&other));
        if before.any(|before| place(open) < place(before)) || open.rises && is_top {
            // egui leaves those that rise together in the order that they had. The next frame puts that right.
            ctx.move_to_top(open.layer);
            ctx.request_repaint();
        }
    }
}

/// Tells egui where a panel stands, so that the pointer finds it. It goes through one that takes no input.
pub(super) fn set_area(ctx: &Context, layer: LayerId, place: Rect, takes_input: bool) {
    let state = AreaState {
        pivot_pos: Some(place.min),
        size: Some(place.size()),
        interactable: takes_input,
        ..AreaState::default()
    };
    ctx.memory_mut(|memory| memory.areas_mut().set_state(layer, state));
}

/// Changes each shape that has been painted in a layer.
pub(super) fn each_shape(ctx: &Context, layer: LayerId, change: impl Fn(&mut egui::epaint::ClippedShape)) {
    ctx.graphics_mut(|graphics| {
        let shapes = graphics.entry(layer);
        for index in 0..shapes.next_idx().0 {
            shapes.mutate_shape(ShapeIdx(index), |shape| {
                if !matches!(shape.shape, Shape::Noop) {
                    change(shape);
                }
            });
        }
    });
}
