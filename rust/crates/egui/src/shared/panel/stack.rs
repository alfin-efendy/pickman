//! The open panels of each window, from the bottom to the top, and which of them the user wants to close.

use std::collections::HashMap;

use egui::layers::ShapeIdx;
use egui::{AreaState, Context, Event, Id, Key, LayerId, Order, Plugin, Pos2, Rect, Shape, Ui, ViewportId};

use super::{PanelState, leave};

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

/// An open panel, with what the stack has to know of it.
#[derive(Clone, Copy, Debug)]
pub(super) struct Open {
    /// Its id is that of the panel.
    pub layer: LayerId,
    pub kind: PanelKind,
    pub is_modal: bool,
    /// Where its trigger takes a press.
    pub trigger: Option<(LayerId, Rect)>,
    /// How many panels had been opened before it.
    pub turn: u64,
    /// Whether it opens in this pass.
    pub rises: bool,
}

/// What is known of the panels of one window.
#[derive(Default)]
pub(super) struct OfWindow {
    /// Those that this pass has drawn, in that order.
    pub now: Vec<Open>,
    /// The pass that has drawn them, until its end. Of the first one that an application has, egui tells no end:
    /// the plugin came in the middle of it.
    pub pass: Option<u64>,
    /// Those of the last pass, from the bottom to the top.
    last: Vec<Open>,
    /// What the user has closed in this pass.
    closed: Vec<(Id, PanelClose)>,
    /// A finger that went down beside a panel, and has not moved away since. With the turn of that panel.
    finger: Option<(u64, Pos2)>,
    /// A control that has got the focus back while the pointer was still down. egui takes it again when the
    /// pointer lets go elsewhere.
    pub gives_back: Option<Id>,
    /// How many panels have been opened.
    pub turns: u64,
    pub panels: HashMap<Id, PanelState>,
}

impl OfWindow {
    /// How the user has closed this panel.
    pub fn closed(&self, id: Id) -> Option<PanelClose> {
        let mut closed = self.closed.iter();
        closed.find(|(panel, _)| *panel == id).map(|(_, how)| *how)
    }

    /// Whether a layer is that of this panel, or of one that was opened from inside it.
    pub fn is_within(&self, layer: LayerId, panel: LayerId) -> bool {
        // Those of this pass first. One that is not drawn any more stands only in the last.
        let find = |layer: LayerId| {
            let mut all = self.now.iter().chain(&self.last);
            all.find(|open| open.layer == layer)
        };
        is_within(layer, panel, find)
    }
}

fn is_within<'a>(layer: LayerId, panel: LayerId, find: impl Fn(LayerId) -> Option<&'a Open>) -> bool {
    let around = |layer: &LayerId| find(*layer)?.trigger.map(|(around, _)| around);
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

    fn on_begin_pass(&mut self, ui: &mut Ui) {
        let ctx = ui.ctx();
        ctx.input(|input| {
            let windows = &input.raw.viewports;
            self.windows.retain(|window, _| windows.contains_key(window));
        });
        if let Some(window) = self.windows.get_mut(&ctx.viewport_id()) {
            if window.pass.is_some() {
                window.stack(ctx);
            }
            window.now.clear();
            window.closed.clear();
            window.close_by_input(ctx);
        }
    }

    fn on_end_pass(&mut self, ui: &mut Ui) {
        let ctx = ui.ctx();
        if let Some(window) = self.windows.get_mut(&ctx.viewport_id()) {
            window.stack(ctx);
            window.give_back(ctx);
            if !ctx.will_discard() {
                window.panels.retain(|_, state| leave(ctx, state));
            }
        }
    }
}

impl OfWindow {
    /// Behind a pass: those that it has drawn are the open ones.
    fn stack(&mut self, ctx: &Context) {
        self.pass = None;
        self.last = stacked(&self.now);
        paint_in_order(ctx, &self.last);
    }

    /// Looks at the keys and the presses of this pass one after the other, before anything is drawn. Each of them
    /// closes one panel at most, the topmost.
    fn close_by_input(&mut self, ctx: &Context) {
        let mut open = self.last.clone();
        if open.is_empty() {
            self.finger = None;
            return;
        }
        let (events, touches) = ctx.input(|input| {
            let events = input.events.clone();
            (events, input.any_touches())
        });
        let most = ctx.options(|options| options.input_options.max_click_dist);
        let is_finger = touches || events.iter().any(|event| matches!(event, Event::Touch { .. }));
        let mut taken = Vec::new();
        for (index, event) in events.iter().enumerate() {
            let closes = match *event {
                Event::Key {
                    key: Key::Escape,
                    pressed: true,
                    repeat: false,
                    modifiers,
                    ..
                } if modifiers.is_none() => {
                    let top = open.iter().rfind(|open| open.kind != PanelKind::Toast);
                    taken.extend(top.map(|_| index));
                    top.map(|top| (top.layer.id, PanelClose::Escape))
                }
                Event::PointerButton {
                    pos, pressed: true, ..
                } => {
                    let beside = beside(ctx, &open, pos);
                    // A finger may still scroll the page.
                    self.finger = beside.filter(|_| is_finger).map(|panel| (panel.turn, pos));
                    beside
                        .filter(|_| !is_finger)
                        .map(|panel| (panel.layer.id, PanelClose::Outside))
                }
                Event::PointerMoved(pos) => {
                    self.finger = self.finger.filter(|(_, from)| from.distance(pos) <= most);
                    None
                }
                Event::PointerButton {
                    pos, pressed: false, ..
                } => {
                    let finger = self.finger.take();
                    let lifted = finger.filter(|(_, from)| from.distance(pos) <= most);
                    // Another panel may have opened since, or this one have closed.
                    let top = closing_with_a_press(&open);
                    let top = top.filter(|top| lifted.is_some_and(|(turn, _)| turn == top.turn));
                    top.map(|top| (top.layer.id, PanelClose::Outside))
                }
                Event::PointerGone => {
                    self.finger = None;
                    None
                }
                _ => None,
            };
            if let Some(closes) = closes
                && open.iter().any(|open| open.layer.id == closes.0)
            {
                open.retain(|open| open.layer.id != closes.0);
                self.closed.push(closes);
            }
        }
        // Nothing else closes with the same key.
        ctx.input_mut(|input| {
            for index in taken.into_iter().rev() {
                input.events.remove(index);
            }
        });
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

/// The topmost panel that a press beside it closes. That is no Tooltip and no Toast.
fn closing_with_a_press(open: &[Open]) -> Option<Open> {
    let mut open = open.iter();
    open.rfind(|open| open.kind <= PanelKind::Panel).copied()
}

/// The same when the pointer goes down beside it.
fn beside(ctx: &Context, open: &[Open], at: Pos2) -> Option<Open> {
    let top = closing_with_a_press(open)?;
    let Some(layer) = ctx.layer_id_at(at) else {
        return Some(top);
    };
    if let Some((trigger, area)) = top.trigger
        && trigger == layer
        && area.contains(at)
    {
        return None;
    }
    let find = |layer: LayerId| open.iter().find(|open| open.layer == layer);
    let is_inside = if layer == top.layer || find(layer).is_some() {
        is_within(layer, top.layer, find)
    } else {
        // What the application itself has laid over the panel belongs to it, such as the list of a ComboBox.
        ctx.memory(|memory| {
            let place = |wanted| memory.layer_ids().position(|layer| layer == wanted);
            layer.order >= top.layer.order && place(layer) > place(top.layer)
        })
    };
    (!is_inside).then_some(top)
}

/// Those that were drawn, from the bottom to the top. A panel stands above all of its kind that were opened before
/// it, and always above the one that it was opened from.
fn stacked(drawn: &[Open]) -> Vec<Open> {
    let mut opened = drawn.to_vec();
    opened.sort_by_key(|open| open.turn);
    let mut stack: Vec<Open> = Vec::new();
    for open in opened {
        let below = |below: &Open| {
            below.kind <= open.kind || open.trigger.is_some_and(|(layer, _)| layer == below.layer)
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
