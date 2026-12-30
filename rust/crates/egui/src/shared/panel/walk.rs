//! The one place that goes through what the user did in a frame, in its order, and knows behind each event which
//! panels are open then. It does so before anything is drawn, with what the last frame has left.

use egui::accesskit::{Action, TreeId};
use egui::{AreaState, Context, Event, Id, ImeEvent, Key, LayerId, Modifiers, Pos2};

use super::stack::{Open, PanelClose, PanelKind, is_within, stacked};
use crate::shared::drawn_late::in_tab_order;
use crate::shared::press::presses_by_pointer;

/// One thing that the user has done with a panel.
#[derive(Clone, Copy, Debug)]
pub(super) struct Step {
    pub panel: Id,
    pub what: What,
    /// Its place among the events of the frame.
    pub at: usize,
    /// How many panels had been opened before it, where it opens one.
    pub turn: u64,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub(super) enum What {
    /// A press on the trigger, which opens the panel or closes it.
    Press {
        /// The control itself knows only of the focus that it has when it is drawn. An earlier step may have brought
        /// it for this key, and a later press may have taken it.
        by_key: bool,
    },
    Closes(PanelClose),
    /// Tab at the end of the controls that the user saw. egui decides where the focus goes during the draw.
    TabAtEnd,
}

/// A finger that went down beside a panel, and has not moved away since. With the turn of that panel.
pub(super) type Finger = Option<(u64, Pos2)>;

/// What has the focus: a control when it is known, and the layer that it stands in.
#[derive(Clone, Copy)]
struct Focus {
    control: Option<Id>,
    layer: LayerId,
}

pub(super) struct Walk<'a> {
    ctx: &'a Context,
    /// The presses on a trigger that count for nothing: the panel, and the place among the events.
    refused: Vec<(Id, usize)>,
    /// From the bottom to the top.
    open: Vec<Open>,
    closed: Vec<Open>,
    focus: Option<Focus>,
    pub finger: Finger,
    /// How many panels have been opened.
    pub turns: u64,
    pub steps: Vec<Step>,
    /// The events that nobody else may hear, because they have closed a panel.
    pub taken: Vec<usize>,
}

impl<'a> Walk<'a> {
    /// `open` are the panels of the last frame from the bottom to the top, and `closed` those that it has shown as no
    /// more than their trigger.
    pub fn new(ctx: &'a Context, open: Vec<Open>, closed: Vec<Open>, finger: Finger, turns: u64) -> Self {
        // As in `pressable`: a key that has brought the focus here was meant for something else.
        let focused = ctx.memory(|memory| {
            let focused = memory.focused();
            focused.filter(|focused| memory.had_focus_last_frame(*focused))
        });
        let mut focus = focused.and_then(|control| {
            let widget = ctx.viewport(|viewport| viewport.prev_pass.widgets.get(control).copied());
            Some(Focus {
                control: Some(control),
                layer: widget?.layer_id,
            })
        });
        // The triggers of those that the user has closed in the last frame get it back only in this one.
        let find = |layer: Option<LayerId>| {
            let mut left = closed.iter().filter_map(|panel| Some((panel, panel.left?)));
            left.find(|(panel, left)| layer.map_or(left.had_focus, |layer| layer == panel.layer))
        };
        while let Some((panel, _)) = find(focus.map(|focus| focus.layer))
            && let Some(trigger) = panel.trigger
        {
            focus = Some(Focus {
                control: trigger.control,
                layer: trigger.layer,
            });
        }
        Self {
            ctx,
            refused: Vec::new(),
            open,
            closed,
            focus,
            finger,
            turns,
            steps: Vec::new(),
            taken: Vec::new(),
        }
    }

    /// Each dismissal closes one panel at most, the topmost, and each press on a trigger opens or closes its panel.
    /// `due` is what the last pass has left to do, and comes before all events. With presses that are `refused`, this
    /// is only a trial and changes nothing in egui.
    pub fn go(
        &mut self,
        refused: &[(Id, usize)],
        due: &[Step],
        events: &mut [Event],
        focused: Option<Id>,
        composing: &mut Option<Id>,
    ) {
        self.refused = refused.to_vec();
        *composing = composing.filter(|id| {
            let escape = events.iter().any(|event| {
                matches!(
                    event,
                    Event::Key {
                        key: Key::Escape,
                        pressed: true,
                        ..
                    }
                )
            });
            Some(*id) == focused
                && self.in_panel(*id)
                && (!escape || crate::shared::text_field::is_composing(self.ctx, *id) != Some(false))
        });
        if self.open.is_empty() && !self.closed.iter().any(|panel| panel.toggles) {
            self.finger = None;
            return;
        }
        let lifts = self.lifts(events);
        for step in due {
            match step.what {
                What::Closes(how) => {
                    let mut open = self.open.iter();
                    if let Some(panel) = open.find(|open| open.layer.id == step.panel).copied() {
                        self.closes(panel, how, 0);
                    }
                }
                What::Press { .. } => self.press(step.panel, 0, true),
                What::TabAtEnd => {}
            }
        }
        let most = self.ctx.options(|options| options.input_options.max_click_dist);
        let touches = self.ctx.input(egui::InputState::any_touches);
        let is_finger = touches || events.iter().any(|event| matches!(event, Event::Touch { .. }));
        for (at, event) in events.iter_mut().enumerate() {
            match *event {
                Event::Ime(ImeEvent::Preedit { ref text, .. }) => {
                    *composing = focused.filter(|id| !text.is_empty() && self.in_panel(*id));
                }
                Event::Ime(ImeEvent::Commit(_)) => *composing = None,
                // A letter or a paste replaces the word. An empty paste or the text of Enter does not.
                Event::Text(ref text) if !matches!(text.as_str(), "" | "\n" | "\r" | "\r\n") => {
                    *composing = None
                }
                Event::Paste(ref text) if !text.is_empty() => *composing = None,
                Event::Key {
                    key: Key::Tab,
                    pressed: true,
                    modifiers,
                    ..
                } => {
                    if modifiers == Modifiers::NONE || modifiers == Modifiers::SHIFT {
                        self.tab(at, modifiers.shift);
                    }
                    self.focus = None;
                    *composing = None;
                }
                Event::Key {
                    key: Key::Escape,
                    pressed: true,
                    repeat: false,
                    modifiers: Modifiers::NONE,
                    ..
                } => {
                    // egui has already dropped the focus for this key. Give it back, and tell the field to
                    // clear only the unfinished word, just as the input method itself would.
                    if let Some(field) = composing.take().filter(|id| self.in_panel(*id)) {
                        if self.refused.is_empty() {
                            self.ctx.memory_mut(|memory| {
                                memory.request_focus(field);
                                memory.interrupt_ime();
                            });
                        }
                        *event = Event::Ime(ImeEvent::Commit(String::new()));
                        continue;
                    }
                    let mut open = self.open.iter();
                    if let Some(top) = open.rfind(|open| open.kind != PanelKind::Toast).copied() {
                        self.taken.push(at);
                        self.closes(top, PanelClose::Escape, at);
                    }
                }
                Event::Key {
                    key,
                    pressed: true,
                    repeat: false,
                    modifiers: Modifiers::NONE,
                    ..
                } => {
                    self.key(key, at);
                }
                Event::PointerButton {
                    pos, pressed: true, ..
                } => {
                    let beside = self.beside(pos);
                    // Nobody knows yet which control takes it, if any does.
                    self.focus = self.layer_at(pos).map(|layer| Focus { control: None, layer });
                    // A finger may still scroll the page.
                    self.finger = beside.filter(|_| is_finger).map(|panel| (panel.turn, pos));
                    if let Some(panel) = beside.filter(|_| !is_finger) {
                        self.closes(panel, PanelClose::Outside, at);
                    }
                }
                Event::PointerMoved(pos) => {
                    self.finger = self.finger.filter(|(_, from)| from.distance(pos) <= most);
                }
                Event::PointerButton {
                    pos, pressed: false, ..
                } => {
                    let finger = self.finger.take();
                    let lifted = finger.filter(|(_, from)| from.distance(pos) <= most);
                    // Another panel may have opened since, or this one have closed.
                    let top = self.closing_with_a_press();
                    if let Some(top) = top.filter(|top| lifted.is_some_and(|(turn, _)| turn == top.turn)) {
                        self.closes(top, PanelClose::Outside, at);
                    }
                    for (panel, _) in lifts.iter().filter(|(_, lift)| *lift == at) {
                        self.press(*panel, at, false);
                    }
                }
                Event::PointerGone => self.finger = None,
                Event::AccessKitActionRequest(ref request)
                    if request.action == Action::Click && request.target_tree == TreeId::ROOT =>
                {
                    let is_it = |control: Id| control.accesskit_id() == request.target_node;
                    for panel in self.opened_by(is_it) {
                        self.press(panel.layer.id, at, false);
                    }
                }
                _ => {}
            }
        }
    }

    /// As with a press, use what the user saw. A Tab within the panel leaves the rest of the frame to it.
    fn tab(&mut self, at: usize, back: bool) {
        let Some(Focus {
            control: Some(control),
            layer,
        }) = self.focus
        else {
            return;
        };
        let Some(panel) = self
            .open
            .iter()
            .find(|panel| panel.layer == layer && panel.takes_focus)
        else {
            return;
        };
        let controls: Vec<_> = self.ctx.viewport(|viewport| {
            let widgets = viewport.prev_pass.widgets.get_layer(layer);
            let controls = widgets.filter(|one| one.enabled && one.sense.is_focusable());
            controls.copied().collect()
        });
        let controls = in_tab_order(self.ctx, controls);
        let end = if back { controls.first() } else { controls.last() };
        if end.is_some_and(|end| end.id == control) {
            self.steps.push(Step {
                panel: layer.id,
                what: What::TabAtEnd,
                at,
                turn: panel.turn,
            });
        }
    }

    /// Whether the control that had the focus stands in a panel that is still open.
    fn in_panel(&self, control: Id) -> bool {
        let widget = self
            .ctx
            .viewport(|viewport| viewport.prev_pass.widgets.get(control).copied());
        widget.is_some_and(|widget| self.open.iter().any(|open| open.layer == widget.layer_id))
    }

    /// Every lift of the pointer that presses the trigger of a panel, with that panel.
    fn lifts(&self, events: &[Event]) -> Vec<(Id, usize)> {
        let is_lift = |event: &Event| matches!(event, Event::PointerButton { pressed: false, .. });
        if !events.iter().any(is_lift) {
            return Vec::new();
        }
        let panels = self.opened_by(|_| true).into_iter();
        let lifts = panels.flat_map(|panel| {
            let control = panel.trigger.and_then(|trigger| trigger.control);
            let lifts = control.map(|control| presses_by_pointer(self.ctx, control));
            let lifts = lifts.unwrap_or_default().into_iter();
            lifts.map(move |lift| (panel.layer.id, lift))
        });
        lifts.collect()
    }

    /// The panels that a press on such a control opens and closes.
    fn opened_by(&self, is_it: impl Fn(Id) -> bool) -> Vec<Open> {
        let all = self.open.iter().chain(&self.closed);
        let toggled = all.filter(|panel| {
            let trigger = panel.trigger.filter(|trigger| trigger.keys.is_some());
            panel.toggles && trigger.and_then(|trigger| trigger.control).is_some_and(&is_it)
        });
        toggled.copied().collect()
    }

    /// A key presses the trigger that has the focus.
    fn key(&mut self, key: Key, at: usize) {
        let Some(focus) = self.focus else {
            return;
        };
        for panel in self.opened_by(|control| focus.control == Some(control)) {
            let keys = panel.trigger.and_then(|trigger| trigger.keys);
            if keys.is_some_and(|keys| keys.contains(&key)) {
                self.press(panel.layer.id, at, true);
            }
        }
    }

    /// The trigger of a panel is pressed.
    fn press(&mut self, id: Id, at: usize, by_key: bool) {
        let mut all = self.open.iter().chain(&self.closed);
        let Some(mut panel) = all.find(|panel| panel.layer.id == id).copied() else {
            return;
        };
        let Some(trigger) = panel.trigger.filter(|trigger| !self.has_left(trigger.layer)) else {
            return;
        };
        if self.refused.contains(&(id, at)) {
            return;
        }
        self.focus = Some(Focus {
            control: trigger.control,
            layer: trigger.layer,
        });
        if self.open.iter().any(|open| open.layer.id == id) {
            self.leaves(panel.layer);
        } else {
            self.turns += 1;
            panel.turn = self.turns;
            self.closed.retain(|closed| closed.layer.id != id);
            self.open.push(panel);
            self.open = stacked(&self.open);
            if panel.takes_focus {
                self.focus = Some(Focus {
                    control: None,
                    layer: panel.layer,
                });
            }
        }
        self.steps.push(Step {
            panel: id,
            what: What::Press { by_key },
            at,
            turn: panel.turn,
        });
    }

    fn closes(&mut self, panel: Open, how: PanelClose, at: usize) {
        let had_focus = self
            .focus
            .is_some_and(|focus| self.is_within(focus.layer, panel.layer));
        if had_focus
            && !panel.stays_open
            && let Some(trigger) = panel.trigger
        {
            self.focus = Some(Focus {
                control: trigger.control,
                layer: trigger.layer,
            });
        }
        if !panel.stays_open {
            self.leaves(panel.layer);
        }
        self.steps.push(Step {
            panel: panel.layer.id,
            what: What::Closes(how),
            at,
            turn: panel.turn,
        });
    }

    /// A panel is no longer open, and neither is one that was opened from inside it.
    fn leaves(&mut self, layer: LayerId) {
        let (left, open): (Vec<_>, Vec<_>) =
            (self.open.iter()).partition(|open| self.is_within(open.layer, layer));
        self.closed.extend(left);
        self.open = open;
    }

    fn is_within(&self, layer: LayerId, panel: LayerId) -> bool {
        is_within(layer, panel, |layer| {
            let mut all = self.open.iter().chain(&self.closed);
            all.find(|open| open.layer == layer)
        })
    }

    /// Whether a layer is that of a panel that is not open any more.
    fn has_left(&self, layer: LayerId) -> bool {
        self.closed.iter().any(|closed| closed.layer == layer)
    }

    /// The topmost panel that a press beside it closes. That is no Tooltip and no Toast.
    fn closing_with_a_press(&self) -> Option<Open> {
        let mut open = self.open.iter();
        open.rfind(|open| open.kind <= PanelKind::Panel).copied()
    }

    /// The same when the pointer goes down beside it.
    fn beside(&self, at: Pos2) -> Option<Open> {
        let top = self.closing_with_a_press()?;
        let Some(layer) = self.layer_at(at) else {
            return Some(top);
        };
        if let Some(trigger) = top.trigger
            && trigger.layer == layer
            && trigger.area.contains(at)
        {
            return None;
        }
        let is_inside = if layer == top.layer || self.open.iter().any(|open| open.layer == layer) {
            self.is_within(layer, top.layer)
        } else {
            // What the application itself has laid over the panel belongs to it, such as the list of a ComboBox.
            self.ctx.memory(|memory| {
                let place = |wanted| memory.layer_ids().position(|layer| layer == wanted);
                layer.order >= top.layer.order && place(layer) > place(top.layer)
            })
        };
        (!is_inside).then_some(top)
    }

    /// The topmost layer in this place. A panel that has closed since the last frame is not there any more.
    fn layer_at(&self, at: Pos2) -> Option<LayerId> {
        let top = self.ctx.layer_id_at(at)?;
        if !self.has_left(top) {
            return Some(top);
        }
        let layers: Vec<_> = self.ctx.memory(|memory| {
            let layers = memory.layer_ids();
            layers.filter(|layer| memory.areas().is_visible(layer)).collect()
        });
        let mut left = layers.into_iter().rev().filter(|layer| !self.has_left(*layer));
        left.find(|layer| {
            let to_window = self.ctx.layer_transform_to_global(*layer).unwrap_or_default();
            let area = AreaState::load(self.ctx, layer.id).filter(|area| area.interactable);
            area.is_some_and(|area| (to_window * area.rect()).contains(at))
        })
    }
}
