//! What every control does with a mouse, a finger and a keyboard, as section 1 of the components says.

use egui::emath::TSTransform;
use egui::layers::ShapeIdx;
use egui::style::ScrollAnimation;
use egui::{
    Context, Event, EventFilter, FocusDirection, Id, Key, LayerId, PointerButton, Pos2, Rect, Response,
    Sense, Ui, UiBuilder, Vec2, WidgetRect, accesskit,
};

use super::focus::{focus_by_key, focus_by_pointer, focused_by_key, leave_arrows};
use super::kept::{keep, kept};
use super::look::{Movement, States};
use super::names::pressed_by_label;
use super::trigger_scope::{Trigger, TriggerScope};
use crate::theme::Theme;

/// How a control takes a press.
#[derive(Clone, Copy, Debug)]
pub struct PressOptions {
    /// How wide and how high its press area is at least. It reaches out of a smaller control, takes no room
    /// in the layout, and ends where another widget begins.
    pub least: f32,
    /// The keys that press it.
    pub keys: &'static [Key],
    /// It reacts to nothing, and Tab skips it. To dim it is up to the component.
    pub disabled: bool,
    /// It keeps the focus and takes no press.
    pub busy: bool,
    pub scale: Option<PressScale>,
    pub focus: TakesFocus,
    /// A press on its Label presses it too, as a Checkbox and a Switch. Every other control only gets the focus.
    pub by_label: bool,
}

/// How a control comes to the focus.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum TakesFocus {
    /// With Tab and with a press.
    InOrder,
    /// Not with Tab: another entry of its group stands in the order of Tab for all of them.
    BesideOrder,
    /// Never, such as a Label, whose press is meant for another control.
    Never,
}

/// How a part shrinks while it is pressed.
#[derive(Clone, Copy, Debug)]
pub struct PressScale {
    /// From the look of the component.
    pub of: fn(States) -> f32,
    pub motion: &'static Movement,
}

impl PressOptions {
    /// With the keys of a Button and without a scale. `least` stands in the look of the component.
    #[must_use]
    pub const fn new(least: f32) -> Self {
        Self {
            least,
            keys: &[Key::Enter, Key::Space],
            disabled: false,
            busy: false,
            scale: None,
            focus: TakesFocus::InOrder,
            by_label: false,
        }
    }
}

/// What a control has got in this frame.
#[derive(Clone, Debug)]
pub struct Press {
    /// Its `rect` is that of the control, and not that of the press area.
    pub response: Response,
    /// Whether hover, pressed and focus hold. The other states are for the component to set.
    pub states: States,
    /// Whether it was pressed: with a pointer that lets go inside, with a key that goes down, by a screen
    /// reader, or on its Label when it takes that.
    pub fires: bool,
    /// The scale of this frame, for `moved`.
    pub scale: f32,
}

/// Makes `rect` a control that is pressed. It draws nothing.
///
/// - Hover is for a mouse and a pen. A finger has none.
/// - Pressed begins when the pointer goes down, and holds while it is down in the press area.
/// - Where the pointer also moves what stands behind the control, such as a list under a finger, it presses
///   nothing once it has gone more than 6, wherever it lets go.
/// - A press gives the control the focus too. The state focus holds only when the keyboard brought it.
/// - Where it is the trigger of a panel, it tells that panel all of this.
/// - The other keys do nothing but Tab, so the arrow keys and Escape leave the focus where it is.
pub fn pressable(ui: &mut Ui, id: Id, rect: Rect, options: PressOptions) -> Press {
    let area = press_area(ui, id, rect, options.least);
    // egui disables a whole piece of the window. It is made in any case, because egui counts the pieces, and
    // what stands behind the control has to keep its ids.
    let mut piece = UiBuilder::new().max_rect(area);
    piece.disabled = options.disabled;
    let sense = match options.focus {
        TakesFocus::InOrder => Sense::click(),
        TakesFocus::BesideOrder | TakesFocus::Never => Sense::CLICK,
    };
    let mut response = ui.new_child(piece).interact(area, id, sense);
    response.rect = rect;
    let ctx = ui.ctx();
    let may_focus = options.focus != TakesFocus::Never;
    if options.focus == TakesFocus::BesideOrder && response.enabled() {
        // A screen reader may still give it the focus.
        ctx.accesskit_node_builder(id, |node| node.add_action(accesskit::Action::Focus));
    }
    let takes_press = response.enabled() && !options.busy;

    let target = Target {
        id,
        layer: response.layer_id,
        area: response.interact_rect,
        is_over: response.contains_pointer(),
    };
    let pointer = Pointer::of(ctx, &target);
    pointer.remember(ctx, &target);
    if pointer.goes_down && may_focus {
        focus_by_pointer(ctx, id);
    }
    let by_key = goes_down(ctx, id, options.keys)
        || ctx.input(|input| input.has_accesskit_action_request(id, accesskit::Action::Click));
    let by_label = options.by_label && pressed_by_label(ctx, id);
    let fires = takes_press && (!pointer.lifts.is_empty() || by_key || by_label);
    if fires && by_key && may_focus {
        // A panel that opens now gives the focus back to this control.
        focus_by_key(ctx, id);
    }

    // A press that takes longer is none for egui any more, and then nothing is under the mouse.
    let is_hovered = response.hovered() || response.enabled() && pointer.holds();
    keep_focus(ctx, id);
    let states = States {
        hover: is_hovered && pointer.is_inside && !pointer.is_finger,
        pressed: takes_press && pointer.is_inside && pointer.holds(),
        focus: focused_by_key(ctx, id),
        ..States::default()
    };
    if states.focus && response.gained_focus() {
        bring_into_view(ui, rect);
    }
    let scale = options.scale.map_or(1.0, |scale| {
        let target = (scale.of)(states);
        scale.motion.toward(ui.ctx(), id.with("scale"), target)
    });
    let trigger = Trigger {
        control: (may_focus && response.enabled()).then_some(id),
        place: rect,
        area: response.interact_rect,
        layer: response.layer_id,
        states,
        fires,
        keys: takes_press.then_some(options.keys),
    };
    TriggerScope::tell(ui, id, trigger);
    Press {
        response,
        states,
        fires,
        scale,
    }
}

/// Where a control takes a press: in its own place, and around it as far as nothing else is pressed or
/// dragged there. In egui, what is drawn later would take what belongs to its neighbour.
fn press_area(ui: &Ui, id: Id, rect: Rect, least: f32) -> Rect {
    let full = Rect::from_center_size(rect.center(), rect.size().max(Vec2::splat(least)));
    if full == rect {
        return rect;
    }
    keep(ui.ctx(), id, OwnPlace(rect));
    // Those of the last frame, because some come only after this one.
    let others: Vec<_> = ui.ctx().viewport(|viewport| {
        let widgets = viewport.prev_pass.widgets.get_layer(ui.layer_id());
        let others = widgets.filter(|other| {
            let is_pressed = other.sense.senses_click() || other.sense.senses_drag();
            is_pressed && other.id != id && other.interact_rect.intersects(full)
        });
        others.map(|other| (other.id, other.interact_rect)).collect()
    });
    let mut area = full;
    for (other, taken) in others {
        // Another control that reaches out of its place meets this one half-way.
        let own = own_place(ui.ctx(), other);
        let share = if own.is_some() { 0.5 } else { 1.0 };
        let taken = own.unwrap_or(taken);
        // How far it is away on each side, and how far the area reaches there. What holds the control, such
        // as a row or a list, is on none of them.
        let sides = [
            (rect.left() - taken.right(), rect.left() - area.left()),
            (rect.top() - taken.bottom(), rect.top() - area.top()),
            (taken.left() - rect.right(), area.right() - rect.right()),
            (taken.top() - rect.bottom(), area.bottom() - rect.bottom()),
        ];
        let beside = sides.into_iter().enumerate().filter(|(_, (gap, _))| *gap >= 0.0);
        let Some((side, (gap, reach))) = beside.max_by(|(_, one), (_, two)| one.0.total_cmp(&two.0)) else {
            continue;
        };
        let reach = reach.min(gap * share);
        match side {
            0 => area.min.x = rect.left() - reach,
            1 => area.min.y = rect.top() - reach,
            2 => area.max.x = rect.right() + reach,
            _ => area.max.y = rect.bottom() + reach,
        }
    }
    area
}

/// The place of a control that is smaller than its press area.
#[derive(Clone, Copy)]
struct OwnPlace(Rect);

/// The place of such a control, and nothing for any other widget.
pub(super) fn own_place(ctx: &Context, id: Id) -> Option<Rect> {
    kept::<OwnPlace>(ctx, id).map(|OwnPlace(place)| place)
}

/// The pointer went down on a control, and has not let go yet.
#[derive(Clone, Copy)]
struct Held {
    /// The last frame of which this is known.
    frame: u64,
    /// Whether it was over the control then, and nothing covered it.
    is_over: bool,
    /// Where in the window it went down.
    origin: Pos2,
    /// Whether it can move something too, such as a list behind the control that a finger scrolls.
    drags: bool,
}

impl Held {
    /// An id can stand in two windows, and each has a control of its own.
    fn key(ctx: &Context, id: Id) -> Id {
        id.with(("held", ctx.viewport_id()))
    }

    /// Whether the pointer has gone so far to this place that it moves something, and so presses nothing. Up
    /// to `most`, egui takes it for one that rests.
    fn is_swipe(&self, at: Pos2, most: f32) -> bool {
        self.drags && self.origin.distance(at) > most
    }
}

/// Which events of this frame are lifts of the pointer that press a control. It goes by what the last frame has drawn,
/// so it is known before this one draws anything.
pub(super) fn presses_by_pointer(ctx: &Context, id: Id) -> Vec<usize> {
    let widget = ctx.viewport(|viewport| viewport.prev_pass.widgets.get(id).copied());
    let Some(widget) = widget.filter(|widget| widget.enabled) else {
        return Vec::new();
    };
    let target = Target {
        id,
        layer: widget.layer_id,
        area: widget.interact_rect,
        is_over: ctx.interaction_snapshot(|now| now.contains_pointer.contains(&id)),
    };
    Pointer::of(ctx, &target).lifts
}

/// A control, as the pointer meets it.
struct Target {
    id: Id,
    layer: LayerId,
    /// Where it takes a press.
    area: Rect,
    /// Whether the pointer is over it now.
    is_over: bool,
}

/// What the pointer does with a control in this frame.
struct Pointer {
    /// It has just gone down on the control.
    goes_down: bool,
    /// How it is held down on the control, while it is.
    held: Option<Held>,
    /// It is in the press area, and nothing covers the control there.
    is_inside: bool,
    /// The events with which it lets go inside.
    lifts: Vec<usize>,
    is_finger: bool,
}

impl Pointer {
    /// egui calls it a click only while it is short and hardly moves, and also when it is a little outside.
    /// So this looks at where the button goes down and where it lets go. It goes through the events one by
    /// one, because a slow frame holds several: a finger can go down, scroll and let go in one.
    fn of(ctx: &Context, target: &Target) -> Self {
        let from_window = ctx.layer_transform_from_global(target.layer);
        let in_layer = |at: Pos2| from_window.map_or(at, |transform| transform * at);
        let is_in_area = |at: Pos2| target.area.contains(in_layer(at));
        let most = ctx.options(|options| options.input_options.max_click_dist);

        let (key, frame) = (Held::key(ctx, target.id), ctx.cumulative_frame_nr());
        // A control that was not there in the last frame holds nothing.
        let last = ctx.data(|data| data.get_temp::<Held>(key));
        let mut held = last.filter(|last| last.frame + 1 >= frame);
        if let Some(held) = &mut held {
            // An application can begin to drag something at any time.
            held.drags |= ctx.dragged_id().is_some();
        }

        // egui looks what is pressed only where the pointer is at the end of the frame. By then it may have left
        // the control on which it went down.
        let mut downs: Vec<_> = ctx.input(|input| {
            let downs = input
                .events
                .iter()
                .enumerate()
                .filter_map(|(index, event)| match event {
                    Event::PointerButton {
                        pos, pressed: true, ..
                    } => Some((index, *pos)),
                    _ => None,
                });
            downs.collect()
        });
        downs.retain(|(_, at)| ctx.layer_id_at(*at) == Some(target.layer));
        let is_at =
            |widget: &WidgetRect, at: Pos2| widget.enabled && widget.interact_rect.contains(in_layer(at));

        let (mut goes_down, mut lifts) = (false, Vec::new());
        let (is_inside, is_down, is_finger) = ctx.viewport(|viewport| {
            let input = &viewport.input;
            let at = input.pointer.latest_pos();
            let is_hit = viewport.hits.click.is_some_and(|hit| hit.id == target.id);
            let is_on_top = |index: usize, at: Pos2| {
                let widgets = viewport.prev_pass.widgets.get_layer(target.layer);
                let taking = widgets.filter(|widget| widget.sense.interactive() && is_at(widget, at));
                downs.iter().any(|(down, _)| *down == index)
                    && taking.last().is_some_and(|widget| widget.id == target.id)
            };
            // egui knows from the last frame what is dragged from here. Under the very first finger, a list
            // scrolls only from this frame on, which has drawn by now what is behind the control.
            let drags = |at: Pos2| {
                let mut widgets = viewport.this_pass.widgets.get_layer(target.layer);
                is_hit && viewport.hits.drag.is_some()
                    || widgets.any(|widget| widget.sense.senses_drag() && is_at(widget, at))
            };
            for (index, event) in input.events.iter().enumerate() {
                let (&Event::PointerMoved(pos)
                | &Event::PointerButton {
                    pos,
                    button: PointerButton::Primary,
                    ..
                }) = event
                else {
                    continue;
                };
                held = held.filter(|held| !held.is_swipe(pos, most));
                let &Event::PointerButton { pressed, .. } = event else {
                    continue;
                };
                let before = held.take();
                if pressed {
                    goes_down = (is_hit || is_on_top(index, pos)) && is_in_area(pos);
                    held = goes_down.then(|| Held {
                        frame,
                        is_over: true,
                        origin: pos,
                        drags: drags(pos),
                    });
                } else if let Some(before) = before {
                    // Where the pointer has gone on since, or a finger has left, what was before counts.
                    let is_over = target.is_over || at != Some(pos) && before.is_over;
                    if is_over && is_in_area(pos) {
                        lifts.push(index);
                    }
                }
            }
            let is_inside = target.is_over && at.is_some_and(is_in_area);
            (is_inside, input.pointer.primary_down(), input.any_touches())
        });
        Self {
            goes_down,
            // An application can have taken the lift out of the events.
            held: held.filter(|_| is_down),
            is_inside,
            lifts,
            is_finger,
        }
    }

    /// Keeps for the next frame how the control is held down.
    fn remember(&self, ctx: &Context, target: &Target) {
        let (key, frame) = (Held::key(ctx, target.id), ctx.cumulative_frame_nr());
        let held = self.held.map(|held| Held {
            frame,
            is_over: target.is_over,
            ..held
        });
        ctx.data_mut(|data| match held {
            Some(held) => {
                data.insert_temp(key, held);
            }
            None => data.remove::<Held>(key),
        });
    }

    /// It went down on the control and has not let go yet.
    fn holds(&self) -> bool {
        self.held.is_some()
    }
}

/// Whether one of these keys goes down while the control has the focus. One that is held presses once, and
/// one with a modifier is a shortcut of the application.
fn goes_down(ctx: &Context, id: Id, keys: &[Key]) -> bool {
    // A key that has just brought the focus here was meant for something else.
    let has_focus = ctx.memory(|memory| memory.has_focus(id) && memory.had_focus_last_frame(id));
    has_focus
        && ctx.input(|input| {
            input.events.iter().any(|event| match event {
                Event::Key {
                    key,
                    pressed: true,
                    repeat: false,
                    modifiers,
                    ..
                } => keys.contains(key) && modifiers.is_none(),
                _ => false,
            })
        })
}

/// Leaves the focus here when an arrow key or Escape is pressed.
pub(crate) fn keep_focus(ctx: &Context, id: Id) {
    let has_focus = ctx.memory_mut(|memory| {
        if memory.has_focus(id) {
            // egui drops the focus with Escape before the next frame is drawn, unless it knows this.
            let filter = EventFilter {
                escape: true,
                ..EventFilter::default()
            };
            memory.set_focus_lock_filter(id, filter);
            // At the end of the frame, it would go to the nearest control with an arrow key.
            memory.move_focus(FocusDirection::None);
        }
        memory.has_focus(id)
    });
    if has_focus {
        leave_arrows(ctx, id);
    }
}

/// Scrolls what `ui` stands in, so that a part is seen with the focus line around it.
pub(crate) fn bring_into_view(ui: &Ui, rect: Rect) {
    ui.scroll_to_rect_animation(with_line(ui, rect), None, ScrollAnimation::none());
}

/// What a control takes with its focus line, which takes 4 on each side.
pub(super) fn with_line(ui: &Ui, rect: Rect) -> Rect {
    rect.expand(Theme::of(ui.ctx()).space.s4)
}

/// Takes room of exactly this size in the layout.
pub fn take_room(ui: &mut Ui, size: Vec2) -> Rect {
    // A layout that is justified gives more than it was asked for.
    let (_, given) = ui.allocate_space(size);
    ui.layout().align_size_within_rect(size, given)
}

/// Draws in `rect`, shows it all moved by `way` and at `scale` around its middle, and takes no room in the
/// layout.
pub fn moved<R>(ui: &mut Ui, rect: Rect, way: Vec2, scale: f32, draw: impl FnOnce(&mut Ui) -> R) -> R {
    let mut place = ui.new_child(UiBuilder::new().max_rect(rect));
    let layer = place.layer_id();
    let from = next_shape(ui.ctx(), layer);
    let drawn = draw(&mut place);
    let transform = TSTransform::new(rect.center().to_vec2() * (1.0 - scale) + way, scale);
    if transform != TSTransform::IDENTITY {
        let to = next_shape(ui.ctx(), layer);
        // egui puts each shape on whole pixels first. After it was moved, it would jump from one to the next.
        ui.ctx().graphics_mut(|graphics| {
            let shapes = graphics.entry(layer);
            shapes.transform_after_rounding_range(from, to, transform);
        });
    }
    drawn
}

pub(super) fn next_shape(ctx: &Context, layer: LayerId) -> ShapeIdx {
    ctx.graphics(|graphics| {
        graphics
            .get(layer)
            .map_or(ShapeIdx(0), |shapes| shapes.next_idx())
    })
}
