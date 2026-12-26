//! The shadow of what floats. A shadow of egui has a spread of 0 or more, and its blur is never
//! wider than the box is high. So the kit works the shadow out itself: a grid of points, each as dark
//! as a browser draws it, and the graphics card fills in between.

use egui::{Mesh, Rect, Shape, vec2};
use pickman_tokens::{BoxShadow, Color};

use super::color32;

/// How far a shadow is worked out on both sides of its edge, in standard deviations. Beyond that,
/// less than one step of 255 is left of the darkest shadow of the kit.
const REACH: f32 = 2.5;
/// Into how many steps that way is cut, on each side.
const STEPS: i32 = 6;
/// How many rows of the box are added up for one point.
const ROWS: i32 = 24;

/// The shadow of a rectangle with round corners. It lies below the whole rectangle, so what casts it
/// is painted over it.
pub fn soft_shadow(shadow: BoxShadow, rect: Rect, radius: f32) -> Shape {
    let cast = rect
        .translate(vec2(shadow.offset_x, shadow.offset_y))
        .expand(shadow.spread);
    if cast.width() <= 0.0 || cast.height() <= 0.0 {
        return Shape::Noop;
    }
    let half = cast.size() / 2.0;
    let radius = (radius + shadow.spread).clamp(0.0, half.min_elem());
    // Without a blur the edge is as sharp as a pixel.
    let deviation = (shadow.blur / 2.0).max(0.25);

    let (columns, rows) = (steps(half.x, deviation), steps(half.y, deviation));
    let mut mesh = Mesh::default();
    for &y in &rows {
        for &x in &columns {
            let share = darkness([x.abs(), y.abs()], [half.x, half.y], radius, deviation);
            let color = Color {
                a: (f32::from(shadow.color.a) * share).round() as u8,
                ..shadow.color
            };
            mesh.colored_vertex(cast.center() + vec2(x, y), color32(color));
        }
    }
    let wide = columns.len() as u32;
    for row in 1..rows.len() as u32 {
        for column in 1..wide {
            let corner = row * wide + column;
            mesh.add_triangle(corner - wide - 1, corner - wide, corner - 1);
            mesh.add_triangle(corner - wide, corner, corner - 1);
        }
    }
    Shape::mesh(mesh)
}

/// The points along one side, from its middle: close to each other where the shadow fades.
fn steps(half: f32, deviation: f32) -> Vec<f32> {
    let step = REACH * deviation / STEPS as f32;
    let ahead: Vec<f32> = (-STEPS..=STEPS)
        .map(|index| half + index as f32 * step)
        .filter(|at| *at > 0.0)
        .collect();
    let back = ahead.iter().rev().map(|at| -at);
    back.chain([0.0]).chain(ahead.iter().copied()).collect()
}

/// The share of the colour at a point, seen from the middle: the box with its round corners, blurred
/// by a normal distribution. Across a row that is known exactly, and the rows near the point are
/// added up.
fn darkness([x, y]: [f32; 2], [half_x, half_y]: [f32; 2], radius: f32, deviation: f32) -> f32 {
    let from = (y - 3.0 * deviation).max(-half_y);
    let to = (y + 3.0 * deviation).min(half_y);
    let height = (to - from) / ROWS as f32;
    if height <= 0.0 {
        return 0.0;
    }
    let row = |index: i32| {
        let at = from + (index as f32 + 0.5) * height;
        let into_corner = (at.abs() - (half_y - radius)).max(0.0);
        let end = half_x - radius + (radius * radius - into_corner * into_corner).max(0.0).sqrt();
        let away = (y - at) / deviation;
        let weight = (-0.5 * away * away).exp() / (deviation * core::f32::consts::TAU.sqrt());
        weight * (share_below((x + end) / deviation) - share_below((x - end) / deviation))
    };
    (0..ROWS).map(row).sum::<f32>() * height
}

/// The share of a normal distribution below `value`, within 0.0003: formula 26.2.18 of Abramowitz
/// and Stegun, Handbook of Mathematical Functions.
fn share_below(value: f32) -> f32 {
    let x = value.abs();
    let sum = 1.0 + x * (0.196_854 + x * (0.115_194 + x * (0.000_344 + x * 0.019_527)));
    let above = 0.5 / sum.powi(4);
    if value < 0.0 { above } else { 1.0 - above }
}
