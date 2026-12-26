//! The icons. egui draws an open line with flat ends and pointed corners, and where two lines cross,
//! a colour with transparency would lie twice. So an icon is one small picture, made from how far
//! each pixel is from the nearest line, and laid down once in the colour.

use egui::emath::GuiRounding as _;
use egui::{Color32, ColorImage, Mesh, Rect, Shape, TextureOptions, Ui, pos2, vec2};
use pickman_tokens::Color;
use pickman_tokens::icons::Icon;

use super::color32;
use super::kit::with_kit;

/// Draws an icon in the largest square that fits in the middle of the rectangle.
pub fn paint_icon(ui: &Ui, icon: Icon, rect: Rect, color: Color) {
    let side = rect.width().min(rect.height());
    let pixels_per_point = ui.pixels_per_point();
    let pixels = (side * pixels_per_point).round() as usize;
    if pixels == 0 {
        return;
    }
    let known = with_kit(ui.ctx(), |kit| kit.icons.get(&(icon, pixels)).cloned());
    let texture = known.unwrap_or_else(|| {
        let name = format!("pickman {icon:?} {pixels}");
        let options = TextureOptions::LINEAR;
        let texture = ui.ctx().load_texture(name, picture(icon, pixels), options);
        with_kit(ui.ctx(), |kit| kit.icons.insert((icon, pixels), texture.clone()));
        texture
    });
    let square = Rect::from_center_size(rect.center(), vec2(side, side));
    let place = Rect::from_min_size(square.min.round_to_pixels(pixels_per_point), square.size());
    let whole = Rect::from_min_max(pos2(0.0, 0.0), pos2(1.0, 1.0));
    let mut mesh = Mesh::with_texture(texture.id());
    mesh.add_rect_with_uv(place, whole, color32(color));
    ui.painter().add(Shape::mesh(mesh));
}

/// The icon in white, as wide and as high as `pixels`.
fn picture(icon: Icon, pixels: usize) -> ColorImage {
    let scale = pixels as f32 / Icon::GRID;
    let covered = (0..pixels * pixels).map(|index| {
        let middle = [index % pixels, index / pixels].map(|at| (at as f32 + 0.5) / scale);
        let nearest = icon
            .lines()
            .iter()
            .flat_map(|line| line.windows(2))
            .map(|ends| distance(middle, ends[0], ends[1]))
            .fold(f32::INFINITY, f32::min);
        // Half a pixel on each side of the edge, so that the edge is smooth.
        let share = ((Icon::LINE / 2.0 - nearest) * scale + 0.5).clamp(0.0, 1.0);
        Color32::from_white_alpha((share * 255.0).round() as u8)
    });
    ColorImage::new([pixels, pixels], covered.collect())
}

/// How far a point is from a piece of a line. What lies within one distance of it has round ends.
fn distance(point: [f32; 2], from: [f32; 2], to: [f32; 2]) -> f32 {
    let way = [to[0] - from[0], to[1] - from[1]];
    let there = [point[0] - from[0], point[1] - from[1]];
    let length = way[0] * way[0] + way[1] * way[1];
    let share = if length > 0.0 {
        ((there[0] * way[0] + there[1] * way[1]) / length).clamp(0.0, 1.0)
    } else {
        0.0
    };
    (there[0] - way[0] * share).hypot(there[1] - way[1] * share)
}
