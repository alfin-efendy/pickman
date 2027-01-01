//! A content that gives way to the next one: the old one leaves upwards, and the new one enters from below. Each
//! fades with its movement where the contract says so.

use egui::epaint::shape_transform::adjust_colors;
use egui::layers::ShapeIdx;
use egui::{Color32, Id, LayerId, Pos2, Shape, Ui, vec2};
use pickman_tokens::Colors;

use super::kept::{keep, kept};
use super::look::Movement;
use super::press::next_shape;
use crate::theme::Theme;

/// Which content is shown, where it stands, and how it gives way to the next one.
#[derive(Clone, Copy, Debug)]
pub struct ExchangeKey {
    /// When this is another one, the content has changed.
    pub content: Id,
    /// From where on it stands. What moves the component takes both contents along.
    pub origin: Pos2,
    /// From the look of the component.
    pub leaves: &'static Movement,
    pub enters: &'static Movement,
    /// Where the contract names one: the opacity of the old content and of the new one.
    pub fades: Option<ExchangeFades>,
}

/// How each of the two contents fades with its movement.
#[derive(Clone, Copy, Debug)]
pub struct ExchangeFades {
    pub leaves: &'static Movement,
    pub enters: &'static Movement,
}

/// A content as it was drawn last.
#[derive(Clone)]
struct Shown {
    key: Id,
    /// How often one has given way to another.
    turn: u64,
    /// Where it stood, and how far it had moved from there.
    origin: Pos2,
    y: f32,
    opacity: f32,
    shapes: Vec<Shape>,
    /// Those in which it was painted.
    colors: Colors,
    leaving: Option<Leaving>,
}

/// A content that is on its way out. It is no more than what was drawn of it.
#[derive(Clone)]
struct Leaving {
    origin: Pos2,
    shapes: Vec<Shape>,
}

/// Draws a content. When `key` names another one than in the last frame, the old one leaves and this one enters.
/// When it changes again before that has ended, the newest one enters and the one before it leaves: nothing piles
/// up. While they pass, neither is seen outside of the place of `ui`, so not over what stands beside it either.
///
/// The old one is no more than its picture, so nobody can give it other colours. When the theme changes, it is
/// gone at once, and the new one goes on.
pub fn exchange<R>(ui: &mut Ui, id: Id, key: ExchangeKey, draw: impl FnOnce(&mut Ui) -> R) -> R {
    let ctx = ui.ctx().clone();
    let layer = ui.layer_id();
    let colors = Theme::of(&ctx).colors;
    let ExchangeKey {
        content,
        origin,
        leaves,
        enters,
        fades,
    } = key;
    let (mut turn, mut leaving) = (0, None);
    if let Some(last) = kept::<Shown>(&ctx, id) {
        turn = last.turn;
        leaving = last.leaving;
        if last.key != content {
            turn += 1;
            leaves.begin(&ctx, id.with(("leaves", turn)), Some(last.y));
            enters.begin(&ctx, id.with(("enters", turn)), None);
            if let Some(fades) = fades {
                fades
                    .leaves
                    .begin(&ctx, id.with(("fades out", turn)), Some(last.opacity));
                fades.enters.begin(&ctx, id.with(("fades in", turn)), None);
            }
            leaving = Some(Leaving {
                origin: last.origin,
                shapes: last.shapes,
            });
        }
        leaving = leaving.filter(|_| last.colors == colors);
    }

    let away = leaves.between(&ctx, id.with(("leaves", turn)), true);
    let fading = |movement: &Movement, name| {
        // A spring goes a little further than its end, and no opacity does.
        movement
            .between(&ctx, id.with((name, turn)), true)
            .clamp(0.0, 1.0)
    };
    let left = fades.map(|fades| (fading(fades.leaves, "fades out"), fades.leaves.end(true)));
    if away == leaves.end(true) && left.is_none_or(|(now, end)| now == end) {
        leaving = None;
    }
    if let Some(leaving) = &leaving {
        let from = next_shape(&ctx, layer);
        let way = origin - leaving.origin;
        for shape in &leaving.shapes {
            let mut shape = shape.clone();
            shape.translate(way);
            ui.painter().add(shape);
        }
        cut(ui, layer, from);
        pass(ui, layer, from, away, left.map_or(1.0, |(now, _)| now));
    }

    let y = enters.between(&ctx, id.with(("enters", turn)), true);
    let opacity = fades.map_or(1.0, |fades| fading(fades.enters, "fades in"));
    let from = next_shape(&ctx, layer);
    let drawn = draw(ui);
    let shapes = ctx.graphics(|graphics| {
        let list = graphics.get(layer).into_iter();
        let shapes = list.flat_map(|list| list.all_entries()).skip(from.0);
        shapes.map(|clipped| clipped.shape.clone()).collect()
    });
    if y != 0.0 || opacity != 1.0 {
        cut(ui, layer, from);
    }
    pass(ui, layer, from, y, opacity);
    let shown = Shown {
        key: content,
        turn,
        origin,
        y,
        opacity,
        shapes,
        colors,
        leaving,
    };
    keep(&ctx, id, shown);
    drawn
}

/// Shows of everything that was drawn since then only what lies in the place of `ui`.
fn cut(ui: &Ui, layer: LayerId, from: ShapeIdx) {
    let to = next_shape(ui.ctx(), layer);
    ui.ctx().graphics_mut(|graphics| {
        let shapes = graphics.entry(layer);
        for index in from.0..to.0 {
            shapes.mutate_shape(ShapeIdx(index), |clipped| {
                clipped.clip_rect = clipped.clip_rect.intersect(ui.max_rect());
            });
        }
    });
}

/// Moves everything that was drawn since then up or down, but not what clips it, and fades it.
fn pass(ui: &Ui, layer: LayerId, from: ShapeIdx, y: f32, opacity: f32) {
    if y == 0.0 && opacity == 1.0 {
        return;
    }
    let to = next_shape(ui.ctx(), layer);
    ui.ctx().graphics_mut(|graphics| {
        let shapes = graphics.entry(layer);
        for index in from.0..to.0 {
            shapes.mutate_shape(ShapeIdx(index), |clipped| {
                fade(&mut clipped.shape, opacity);
                let way = egui::emath::TSTransform::from_translation(vec2(0.0, y));
                clipped.transform_after_tessellation = way * clipped.transform_after_tessellation;
            });
        }
    });
}

/// So much of a shape is seen, of what was seen of it before.
pub(super) fn fade(shape: &mut Shape, opacity: f32) {
    if opacity == 1.0 {
        return;
    }
    adjust_colors(shape, move |color: &mut Color32| {
        // The letters of a text have none yet. They get that of the whole text.
        if *color != Color32::PLACEHOLDER {
            *color = color.gamma_multiply(opacity);
        }
    });
}
