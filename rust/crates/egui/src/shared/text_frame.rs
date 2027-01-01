//! The frame of a text field: of Input and Textarea, of an Input Group, and of Select and Combobox.

use core::fmt;

use egui::emath::TSTransform;
use egui::epaint::CornerRadiusF32;
use egui::layers::ShapeIdx;
use egui::{Context, Id, Rect, Ui, UiBuilder, Vec2, vec2};
use pickman_tokens::Color;

use super::field_scope::FieldScope;
use super::kept::{keep, kept};
use super::look::{Movement, States};
use super::press::next_shape;
use super::surface::Surface;

/// What the frame is drawn with in some states, from the look of the component.
#[derive(Clone, Copy, Debug)]
pub struct TextFrameLook {
    /// That of each corner. The two that face an open list are others than the two at the far edge.
    pub radius: CornerRadiusF32,
    pub line: Color,
    pub line_width: f32,
    pub line_motion: &'static Movement,
    /// The line around an error, outside of the edge.
    pub ring: Option<Color>,
    pub ring_width: f32,
    pub ring_gap: f32,
    pub ring_motion: &'static Movement,
    /// That of the frame with everything in it.
    pub opacity: f32,
    /// The way sideways when an error appears.
    pub error_motion: &'static Movement,
}

/// A frame and the states that it is in.
#[derive(Clone, Copy)]
pub struct TextFrameState<'a> {
    /// The id of the part, which stays the same from frame to frame. Its colours and its movement hang on it.
    pub id: Id,
    pub rect: Rect,
    /// What is known before anything is drawn in it. `draw` may still change it.
    pub states: States,
    pub look: &'a dyn Fn(States) -> TextFrameLook,
}

impl fmt::Debug for TextFrameState<'_> {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        let mut shown = formatter.debug_struct("TextFrameState");
        shown.field("id", &self.id).field("rect", &self.rect);
        shown.field("states", &self.states).finish_non_exhaustive()
    }
}

/// Whether there is an error, and how often one has appeared. Each one moves the frame under an id of its own, so it
/// begins anew also while the last one still moves it.
#[derive(Clone, Copy, Default)]
struct Error {
    is_there: bool,
    turn: u64,
}

/// A frame can be drawn several times, and only the last time counts. So each pass begins with how the frame before
/// has ended.
#[derive(Clone, Copy)]
struct LastError {
    frame: u64,
    before: Option<Error>,
    now: Error,
}

/// How the last frame was dimmed.
#[derive(Clone, Copy)]
struct LastDim {
    /// Whether it was known to be disabled before anything was drawn in it.
    was_known: bool,
    opacity: f32,
}

/// Draws what stands in a text field with `draw`, and its frame around it. It takes no room in the layout.
///
/// `draw` gets the states and writes into them what it finds out, such as the focus that a press has just given to
/// the text. So the frame shows them in this very frame.
///
/// - When an error appears, the frame moves sideways once with everything in it. One that is there from the start
///   moves nothing, and neither does another text of the same error, nor reduced motion.
/// - Disabled, the frame and everything in it are dimmed once, unless a Field around it does so. So nothing in it
///   dims itself: a control gets a `FieldScope` with `disabled`, and looks as it does when it is disabled alone.
/// - `draw` paints with the opacity of the last frame when only `draw` finds out that it is disabled. When it changes,
///   egui draws the frame once more, or where it draws no second pass, the next one is right.
pub fn text_frame<R>(
    ui: &mut Ui,
    state: TextFrameState<'_>,
    draw: impl FnOnce(&mut Ui, &mut States) -> R,
) -> R {
    text_frame_of(ui, state, |ui, states| (draw(ui, states), None))
}

/// The same for a frame that belongs to what `draw` finds in it, and gives the id of. Its colours and its error hang
/// on that one then, so they go with it when it stands elsewhere in the next frame.
pub(crate) fn text_frame_of<R>(
    ui: &mut Ui,
    state: TextFrameState<'_>,
    draw: impl FnOnce(&mut Ui, &mut States) -> (R, Option<Id>),
) -> R {
    let TextFrameState {
        id,
        rect,
        mut states,
        look,
    } = state;
    let ctx = ui.ctx().clone();
    let from = next_shape(&ctx, ui.layer_id());
    let dims = !FieldScope::of(ui).disabled && ui.is_enabled();
    let look = |states: States| {
        look(States {
            disabled: states.disabled && dims,
            ..states
        })
    };
    let dim = id.with("dim");
    let was_known = states.disabled;
    let last = kept::<LastDim>(&ctx, dim).filter(|last| last.was_known == was_known);
    let opacity = last.map_or_else(|| look(states).opacity, |last| last.opacity);
    let mut inside = ui.new_child(UiBuilder::new().max_rect(rect));
    inside.multiply_opacity(opacity);
    let (drawn, owner) = draw(&mut inside, &mut states);

    let look = look(states);
    let now = LastDim {
        was_known,
        opacity: look.opacity,
    };
    keep(&ctx, dim, now);
    if look.opacity != opacity {
        ctx.request_discard("the frame of a text field is dimmed, or no longer");
        ctx.request_repaint();
    }
    inside.set_opacity(ui.opacity() * look.opacity);
    let id = owner.map_or(id, |owner| owner.with("frame"));
    let ring = look.ring.unwrap_or(Color::new(0, 0, 0, 0));
    let ring = look.ring_motion.toward(&ctx, id.with("ring"), ring);
    let surface = Surface {
        line: Some(look.line),
        line_motion: Some(look.line_motion),
        line_width: look.line_width,
        ring: (ring.a > 0).then_some(ring),
        ring_width: look.ring_width,
        ring_gap: look.ring_gap,
        ..Surface::default()
    };
    surface.paint_corners(&inside, id, rect, look.radius);

    let key = id.with("error");
    let frame = ctx.cumulative_frame_nr();
    let before = kept::<LastError>(&ctx, key).and_then(|last| {
        let is_again = last.frame == frame;
        if is_again { last.before } else { Some(last.now) }
    });
    let is_there = states.error;
    let appears = is_there && before.is_some_and(|before| !before.is_there);
    let turn = before.unwrap_or_default().turn + u64::from(appears);
    let now = Error { is_there, turn };
    keep(&ctx, key, LastError { frame, before, now });
    let way = passing(&ctx, key.with(turn), look.error_motion, appears);
    shift(ui, from, vec2(way, 0.0));
    drawn
}

/// Where a movement is that goes through its values once. It starts now when it `begins`, and rests at its end
/// before that and afterwards.
fn passing(ctx: &Context, id: Id, movement: &Movement, begins: bool) -> f32 {
    let clock = Movement {
        from: Some(0.0),
        to: Some(1.0),
        values: &[],
        at: &[],
        ..*movement
    };
    if begins {
        clock.begin(ctx, id, None);
    }
    let share = clock.between(ctx, id, true);
    let points: Vec<_> = movement.at.iter().copied().zip(movement.values).collect();
    for ends in points.windows(2) {
        let [(start, from), (end, to)] = [ends[0], ends[1]];
        if share < end {
            return from + (to - from) * (share - start) / (end - start);
        }
    }
    movement.values.last().copied().unwrap_or_default()
}

/// Moves all that was painted since `from`.
fn shift(ui: &Ui, from: ShapeIdx, way: Vec2) {
    if way == Vec2::ZERO {
        return;
    }
    let to = next_shape(ui.ctx(), ui.layer_id());
    ui.ctx().graphics_mut(|graphics| {
        let shapes = graphics.entry(ui.layer_id());
        // egui puts each shape on whole pixels first. After it was moved, it would jump from one to the next.
        shapes.transform_after_rounding_range(from, to, TSTransform::from_translation(way));
    });
}
