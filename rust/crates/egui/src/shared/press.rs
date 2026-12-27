//! What every control does with a mouse, a finger and a keyboard, as section 1 of the components says.

use egui::emath::TSTransform;
use egui::layers::ShapeIdx;
use egui::style::ScrollAnimation;
use egui::{
    Context, Event, EventFilter, FocusDirection, Id, Key, LayerId, PointerButton, Pos2, Rect, Response,
    Sense, Ui, UiBuilder, Vec2, accesskit,
};

use super::focus::{focus_by_pointer, focused_by_key};
use super::look::{Movement, States};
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
    /// Whether it was pressed: with a pointer that lets go inside, with a key that goes down, or by a
    /// screen reader.
    pub fires: bool,
    /// The scale of this frame, for `moved`.
    pub scale: f32,
}

/// Makes `rect` a control that is pressed. It draws nothing.
///
/// - Hover is for a mouse and a pen. A finger has none.
/// - Pressed begins when the pointer goes down, and holds while it is down in the press area.
/// - A press gives the control the focus too. The state focus holds only when the keyboard brought it.
/// - The other keys do nothing but Tab, so the arrow keys and Escape leave the focus where it is.
pub fn pressable(ui: &mut Ui, id: Id, rect: Rect, options: PressOptions) -> Press {
    let area = press_area(ui, id, rect, options.least);
    // egui disables a whole piece of the window. It is made in any case, because egui counts the pieces, and
    // what stands behind the control has to keep its ids.
    let mut piece = UiBuilder::new().max_rect(area);
    piece.disabled = options.disabled;
    let mut response = ui.new_child(piece).interact(area, id, Sense::click());
    response.rect = rect;
    let ctx = ui.ctx();
    let takes_press = response.enabled() && !options.busy;

    let pointer = Pointer::of(ctx, &response);
    if pointer.goes_down {
        focus_by_pointer(ctx, id);
    }
    let by_key = goes_down(ctx, id, options.keys)
        || ctx.input(|input| input.has_accesskit_action_request(id, accesskit::Action::Click));
    let fires = takes_press && (pointer.lets_go_inside || by_key);
    if fires && by_key {
        // A panel that opens now gives the focus back to this control.
        response.request_focus();
    }

    // A press that takes longer is none for egui any more, and then nothing is under the mouse.
    let is_hovered = response.hovered() || response.enabled() && pointer.holds;
    keep_focus(ctx, id);
    let states = States {
        hover: is_hovered && pointer.is_inside && !pointer.is_finger,
        pressed: takes_press && pointer.is_inside && pointer.holds,
        focus: focused_by_key(ctx, id),
        ..States::default()
    };
    if states.focus && response.gained_focus() {
        // With its focus line, which takes 4 on each side.
        let shown = rect.expand(Theme::of(ctx).space.s4);
        ui.scroll_to_rect_animation(shown, None, ScrollAnimation::none());
    }
    let scale = options.scale.map_or(1.0, |scale| {
        let target = (scale.of)(states);
        scale.motion.toward(ui.ctx(), id.with("scale"), target)
    });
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
    let place = |id: Id| id.with("place");
    ui.data_mut(|data| data.insert_temp(place(id), rect));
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
        let own = ui.data(|data| data.get_temp::<Rect>(place(other)));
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

/// The pointer went down on a control, and has not let go yet.
#[derive(Clone, Copy)]
struct Held {
    /// The last frame of which this is known.
    frame: u64,
    /// Whether it was over the control then, and nothing covered it.
    is_over: bool,
}

/// What the pointer does with a control in this frame.
struct Pointer {
    /// It has just gone down on the control.
    goes_down: bool,
    /// It went down on the control and has not let go yet.
    holds: bool,
    /// It is in the press area, and nothing covers the control there.
    is_inside: bool,
    lets_go_inside: bool,
    is_finger: bool,
}

impl Pointer {
    /// egui calls it a click only while it is short and hardly moves, and also when it is a little outside.
    /// So this looks at where the button goes down and where it lets go.
    fn of(ctx: &Context, response: &Response) -> Self {
        let (at, origin, is_down, is_finger, let_go) = ctx.input(|input| {
            let let_go = input.events.iter().rev().find_map(|event| match event {
                Event::PointerButton {
                    pos,
                    button: PointerButton::Primary,
                    pressed: false,
                    ..
                } => Some(*pos),
                _ => None,
            });
            let pointer = &input.pointer;
            (
                pointer.latest_pos(),
                pointer.press_origin(),
                pointer.primary_down(),
                input.any_touches(),
                let_go,
            )
        });
        let from_window = ctx.layer_transform_from_global(response.layer_id);
        let is_in_area = |at: Pos2| {
            let at = from_window.map_or(at, |transform| transform * at);
            response.interact_rect.contains(at)
        };
        let is_over = response.contains_pointer();
        let is_inside = is_over && at.is_some_and(is_in_area);

        let key = response.id.with("held");
        let frame = ctx.cumulative_frame_nr();
        // A control that was not there in the last frame holds nothing.
        let last = ctx.data(|data| data.get_temp::<Held>(key));
        let last = last.filter(|last| last.frame + 1 >= frame && !scrolls(ctx));
        let held = last.is_some();
        let begins = is_down && response.is_pointer_button_down_on() && origin.is_some_and(is_in_area);
        let holds = is_down && (held || begins);
        ctx.data_mut(|data| {
            if holds {
                data.insert_temp(key, Held { frame, is_over });
            } else {
                data.remove::<Held>(key);
            }
        });
        // Down and up in one frame.
        let is_clicked = response.clicked_by(PointerButton::Primary);
        let lets_go_inside = let_go.is_some_and(|pos| {
            // Where the pointer has gone on since, or a finger has left, what was before counts.
            let was_over = last.map_or(is_clicked, |last| last.is_over);
            is_in_area(pos) && (is_over || at != Some(pos) && was_over)
        });
        Self {
            goes_down: !held && (begins || is_clicked && lets_go_inside),
            holds,
            is_inside,
            lets_go_inside: lets_go_inside && (held || is_clicked),
            is_finger,
        }
    }
}

/// Whether the pointer moves something by now, such as a list that a finger scrolls.
fn scrolls(ctx: &Context) -> bool {
    let most = ctx.options(|options| options.input_options.max_click_dist);
    let moved = ctx.input(|input| input.pointer.total_drag_delta());
    ctx.dragged_id().is_some() && moved.is_some_and(|moved| moved.length() > most)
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
fn keep_focus(ctx: &Context, id: Id) {
    ctx.memory_mut(|memory| {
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
    });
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

fn next_shape(ctx: &Context, layer: LayerId) -> ShapeIdx {
    ctx.graphics(|graphics| {
        graphics
            .get(layer)
            .map_or(ShapeIdx(0), |shapes| shapes.next_idx())
    })
}
