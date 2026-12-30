//! The frame of a text field: of Input and Textarea, of an Input Group, and of Select and Combobox.

use core::fmt;

use egui::emath::TSTransform;
use egui::epaint::CornerRadiusF32;
use egui::epaint::shape_transform::adjust_colors;
use egui::layers::ShapeIdx;
use egui::{Color32, Context, Id, Rect, Ui, UiBuilder, Vec2, vec2};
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

/// Whether there was an error in the last frame, and how often one has appeared. Each one moves the frame under
/// an id of its own, so it begins anew also while the last one still moves it.
#[derive(Clone, Copy)]
struct LastError {
    is_there: bool,
    turn: u64,
}

/// Draws what stands in a text field with `draw`, and its frame around it. It takes no room in the layout.
///
/// `draw` gets the states and writes into them what it finds out, such as the focus that a press has just given to
/// the text. So the frame shows them in this very frame.
///
/// - When an error appears, the frame moves sideways once with everything in it. One that is there from the start
///   moves nothing, and neither does another text of the same error, nor reduced motion.
/// - Disabled, the frame and everything in it are dimmed once, unless a Field around it does so. So nothing in it
///   dims itself.
pub fn text_frame<R>(
    ui: &mut Ui,
    state: TextFrameState<'_>,
    draw: impl FnOnce(&mut Ui, &mut States) -> R,
) -> R {
    let TextFrameState {
        id,
        rect,
        mut states,
        look,
    } = state;
    let ctx = ui.ctx().clone();
    let from = next_shape(&ctx, ui.layer_id());
    let drawn = draw(&mut ui.new_child(UiBuilder::new().max_rect(rect)), &mut states);

    let look = look(States {
        disabled: states.disabled && !FieldScope::of(ui).disabled && ui.is_enabled(),
        ..states
    });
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
    surface.paint_corners(ui, id, rect, look.radius);

    let key = id.with("error");
    let last = kept::<LastError>(&ctx, key);
    let is_there = states.error;
    let appears = is_there && last.is_some_and(|last| !last.is_there);
    let turn = last.map_or(0, |last| last.turn) + u64::from(appears);
    keep(&ctx, key, LastError { is_there, turn });
    let way = passing(&ctx, key.with(turn), look.error_motion, appears);
    change(ui, from, vec2(way, 0.0), look.opacity);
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

/// Moves and dims all that was painted since `from`.
fn change(ui: &Ui, from: ShapeIdx, way: Vec2, opacity: f32) {
    let to = next_shape(ui.ctx(), ui.layer_id());
    ui.ctx().graphics_mut(|graphics| {
        let shapes = graphics.entry(ui.layer_id());
        if way != Vec2::ZERO {
            // egui puts each shape on whole pixels first. After it was moved, it would jump from one to the next.
            shapes.transform_after_rounding_range(from, to, TSTransform::from_translation(way));
        }
        if opacity < 1.0 {
            for index in from.0..to.0 {
                shapes.mutate_shape(ShapeIdx(index), |clipped| dim(&mut clipped.shape, opacity));
            }
        }
    });
}

fn dim(shape: &mut egui::Shape, opacity: f32) {
    adjust_colors(shape, move |color| {
        if *color != Color32::PLACEHOLDER {
            *color = color.gamma_multiply(opacity);
        }
    });
}
