//! A content that gives way to the next one: the old one leaves upwards, and the new one enters from below.

use egui::epaint::ClippedShape;
use egui::layers::ShapeIdx;
use egui::{Id, LayerId, Pos2, Shape, Ui, vec2};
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
/// up. Neither is seen outside of what `ui` clips.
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
    } = key;
    let (mut turn, mut leaving) = (0, None);
    if let Some(last) = kept::<Shown>(&ctx, id) {
        turn = last.turn;
        leaving = last.leaving;
        if last.key != content {
            turn += 1;
            leaves.begin(&ctx, id.with(("leaves", turn)), Some(last.y));
            enters.begin(&ctx, id.with(("enters", turn)), None);
            leaving = Some(Leaving {
                origin: last.origin,
                shapes: last.shapes,
            });
        }
        leaving = leaving.filter(|_| last.colors == colors);
    }

    let away = leaves.between(&ctx, id.with(("leaves", turn)), true);
    if away == leaves.end(true) {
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
        shift(ui, layer, from, away);
    }

    let y = enters.between(&ctx, id.with(("enters", turn)), true);
    let from = next_shape(&ctx, layer);
    let drawn = draw(ui);
    let shapes = ctx.graphics(|graphics| {
        let list = graphics.get(layer).into_iter();
        let shapes = list.flat_map(|list| list.all_entries()).skip(from.0);
        shapes.map(|clipped| clipped.shape.clone()).collect()
    });
    shift(ui, layer, from, y);
    let shown = Shown {
        key: content,
        turn,
        origin,
        y,
        shapes,
        colors,
        leaving,
    };
    keep(&ctx, id, shown);
    drawn
}

/// Moves everything that was drawn since then up or down, but not what clips it.
fn shift(ui: &Ui, layer: LayerId, from: ShapeIdx, y: f32) {
    if y == 0.0 {
        return;
    }
    let to = next_shape(ui.ctx(), layer);
    ui.ctx().graphics_mut(|graphics| {
        let shapes = graphics.entry(layer);
        for index in from.0..to.0 {
            shapes.mutate_shape(ShapeIdx(index), |clipped: &mut ClippedShape| {
                let way = egui::emath::TSTransform::from_translation(vec2(0.0, y));
                clipped.transform_after_tessellation = way * clipped.transform_after_tessellation;
            });
        }
    });
}
