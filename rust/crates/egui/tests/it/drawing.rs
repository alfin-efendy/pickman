//! What the theme draws itself: icons and shadows, read from the shapes that egui gets.

use core::time::Duration;

use egui::{Color32, Id, Mesh, Pos2, RawInput, Rect, Shape, pos2, vec2};
use pickman_behavior::spring::Transition;
use pickman_egui::shared::look::{Movement, MovementUnit, Reduced, Timing};
use pickman_egui::shared::{ExchangeKey, PillTarget, Surface, exchange, pill};
use pickman_egui::theme::{color32, paint_icon, soft_shadow};
use pickman_egui::{Color, Icon};
use pickman_tokens::{Motion, Shadow};

use crate::frames::rested;
use crate::stage::Stage;

const INK: Color = Color::new(0x0b, 0x0b, 0x0b, 0x80);

/// The picture of an icon as egui gets it: how much of each pixel is covered, and where it stands.
struct Picture {
    size: [usize; 2],
    covered: Vec<f32>,
    mesh: Mesh,
}

impl Picture {
    /// How much is covered at a point on the grid of the icon.
    fn at(&self, x: f32, y: f32) -> f32 {
        let scale = self.size[0] as f32 / Icon::GRID;
        let [column, row] = [x, y].map(|value| (value * scale) as usize);
        self.covered[row * self.size[0] + column]
    }
}

/// Draws one icon in a fresh context, at a number of pixels for each point.
fn picture(icon: Icon, rect: Rect, pixels: f32) -> Picture {
    let ctx = rested();
    let mut input = RawInput::default();
    input
        .viewports
        .entry(egui::ViewportId::ROOT)
        .or_default()
        .native_pixels_per_point = Some(pixels);
    let mut output = ctx.run_ui(input, |ui| paint_icon(ui, icon, rect, INK));
    let shapes = core::mem::take(&mut output.shapes);
    let textures = core::mem::take(&mut output.textures_delta.set);
    output.drop_without_applying_deltas();

    let mesh = shapes
        .into_iter()
        .find_map(|clipped| match clipped.shape {
            Shape::Mesh(mesh) => Some(Mesh::clone(&mesh)),
            _ => None,
        })
        .unwrap_or_else(|| panic!("no icon is drawn"));
    let egui::ImageData::Color(image) = &textures[&mesh.texture_id][0].image;
    let covered = image.pixels().iter();
    Picture {
        size: image.resolution(),
        covered: covered.map(|pixel| f32::from(pixel.a()) / 255.0).collect(),
        mesh,
    }
}

const PLACE: Rect = Rect::from_min_max(pos2(10.0, 20.0), pos2(26.0, 36.0));

#[test]
fn an_icon_is_drawn_in_its_place_and_in_the_colour_it_is_given() {
    let picture = picture(Icon::Check, PLACE, 1.0);
    assert_eq!(picture.mesh.calc_bounds(), PLACE);
    let ink = Color32::from_rgba_unmultiplied(0x0b, 0x0b, 0x0b, 0x80);
    assert!(picture.mesh.vertices.iter().all(|vertex| vertex.color == ink));
}

#[test]
fn an_icon_stands_as_a_square_in_the_middle_of_a_longer_place() {
    let wide = Rect::from_min_size(pos2(10.0, 20.0), vec2(40.0, 16.0));
    let picture = picture(Icon::Check, wide, 1.0);
    assert_eq!(
        picture.mesh.calc_bounds(),
        Rect::from_min_size(pos2(22.0, 20.0), vec2(16.0, 16.0))
    );
}

#[test]
fn an_icon_has_as_many_pixels_as_its_place_on_the_screen() {
    for (pixels, wanted) in [(1.0, 16), (1.5, 24), (2.0, 32)] {
        assert_eq!(picture(Icon::Eye, PLACE, pixels).size, [wanted, wanted]);
    }
}

#[test]
fn the_ends_of_a_line_are_round() {
    // The upright line of the plus goes from (8, 3.5) to (8, 12.5) and is 1.5 wide.
    let plus = picture(Icon::Plus, PLACE, 16.0);
    assert_eq!(plus.at(8.0, 3.5), 1.0);
    // Its round end goes on for half of the width, but not in the corners of a square one.
    assert_eq!(plus.at(8.0, 2.9), 1.0, "the end is round and not flat");
    assert_eq!(plus.at(8.0, 2.6), 0.0, "it ends after half of the width");
    assert_eq!(plus.at(8.65, 2.9), 0.0, "the end is round and not square");
    assert_eq!(plus.at(8.65, 3.6), 1.0, "the line has its width");
    assert_eq!(plus.at(8.9, 5.0), 0.0, "and not more");
}

#[test]
fn a_line_is_open_and_nothing_is_filled() {
    // The lines of the check go down to (6.5, 11.5) and up again. Between them is nothing.
    let check = picture(Icon::Check, PLACE, 8.0);
    assert_eq!(check.at(6.5, 11.4), 1.0);
    assert_eq!(
        check.at(8.0, 6.75),
        0.0,
        "no line goes back from the end to the start"
    );
    assert_eq!(picture(Icon::Info, PLACE, 8.0).at(4.0, 8.0), 0.0);
}

#[test]
fn where_two_lines_cross_a_colour_with_transparency_is_not_darker() {
    // One picture is laid down once, in the colour itself, so no place gets it twice.
    let close = picture(Icon::Close, PLACE, 8.0);
    assert_eq!(close.at(8.0, 8.0), 1.0);
    assert_eq!(close.mesh.vertices.len(), 4);
}

/// How opaque the shadow is at a point, from 0 to 255, as the graphics card draws it.
fn darkness(shape: &Shape, at: Pos2) -> f32 {
    let Shape::Mesh(mesh) = shape else {
        panic!("a mesh: {shape:?}")
    };
    for corners in mesh.triangles() {
        let [a, b, c] = [0, 1, 2].map(|corner| mesh.vertices[corners[corner] as usize]);
        let cross = |p: Pos2, q: Pos2, r: Pos2| (q - p).x * (r - p).y - (q - p).y * (r - p).x;
        let whole = cross(a.pos, b.pos, c.pos);
        let shares = [
            cross(b.pos, c.pos, at) / whole,
            cross(c.pos, a.pos, at) / whole,
            cross(a.pos, b.pos, at) / whole,
        ];
        if shares.iter().all(|share| *share >= -1e-4) {
            return [a, b, c]
                .iter()
                .zip(shares)
                .map(|(vertex, share)| f32::from(vertex.color.a()) * share)
                .sum();
        }
    }
    0.0
}

/// What a browser draws for the same shadow: the rounded rectangle, blurred by a normal
/// distribution of half the blur. The numbers were worked out apart from this code, by adding up
/// 4,000 rows of the rectangle for each point.
#[test]
fn a_shadow_comes_near_the_one_of_a_browser_also_with_a_negative_spread() {
    let (panel, dialog) = (Shadow::BASE.panel, Shadow::BASE.dialog);
    let cases = [
        // What casts it, its size, and at each point from its middle how dark the shadow is.
        (
            "panel",
            panel,
            vec2(300.0, 200.0),
            &[
                (0.0, 100.0, 20.5),
                (0.0, 108.0, 10.35),
                (0.0, 116.0, 3.74),
                (0.0, 124.0, 0.93),
                (0.0, 136.0, 0.06),
                (150.0, 0.0, 10.35),
                (154.0, 0.0, 6.5),
                (0.0, -104.0, 1.96),
                (146.0, 104.0, 5.11),
            ][..],
        ),
        (
            "dialog",
            dialog,
            vec2(416.0, 240.0),
            &[
                (0.0, 120.0, 44.7),
                (0.0, 140.0, 24.94),
                (0.0, 160.0, 8.96),
                (0.0, 180.0, 1.92),
                (208.0, 0.0, 20.19),
                (228.0, 0.0, 6.41),
                (208.0, 140.0, 7.83),
            ][..],
        ),
        // A tooltip is less high than the blur is wide.
        (
            "tooltip",
            panel,
            vec2(120.0, 32.0),
            &[
                (0.0, 16.0, 16.76),
                (0.0, 24.0, 9.42),
                (0.0, 32.0, 3.58),
                (60.0, 8.0, 4.35),
            ][..],
        ),
    ];
    let middle = pos2(400.0, 300.0);
    for (name, shadow, size, points) in cases {
        let shape = soft_shadow(shadow, Rect::from_center_size(middle, size), 16.0);
        for &(x, y, wanted) in points {
            let got = darkness(&shape, middle + vec2(x, y));
            assert!(
                (got - wanted).abs() <= 1.5,
                "{name} at {x}, {y}: {got} against {wanted}"
            );
        }
    }
}

#[test]
fn a_shadow_has_no_edge_where_it_ends() {
    let place = Rect::from_min_size(pos2(100.0, 100.0), vec2(300.0, 200.0));
    let Shape::Mesh(mesh) = soft_shadow(Shadow::BASE.panel, place, 16.0) else {
        panic!("a mesh")
    };
    let bounds = mesh.calc_bounds();
    let at_the_edge = |vertex: &&egui::epaint::Vertex| {
        [bounds.left(), bounds.right()].contains(&vertex.pos.x)
            || [bounds.top(), bounds.bottom()].contains(&vertex.pos.y)
    };
    for vertex in mesh.vertices.iter().filter(at_the_edge) {
        assert!(vertex.color.a() <= 1, "{vertex:?}");
    }
}

#[test]
fn a_shadow_that_its_negative_spread_eats_up_draws_nothing() {
    let small = Rect::from_min_size(pos2(100.0, 100.0), vec2(300.0, 16.0));
    assert_eq!(soft_shadow(Shadow::BASE.panel, small, 8.0), Shape::Noop);
}

/// A movement from 0 to 8 for a component to come.
static WAY: Movement = Movement {
    unit: MovementUnit::Px,
    from: Some(0.0),
    to: Some(8.0),
    values: &[],
    at: &[],
    timing: Timing::Own(Transition::Timed {
        duration: Motion::BASE.duration_d160,
        curve: Motion::BASE.curve_standard,
    }),
    delay: Duration::ZERO,
    repeats: false,
    reduced: Reduced::Jump,
};

#[test]
fn a_component_to_come_draws_a_pill_and_an_exchange_as_its_ticket_calls_them() {
    let rect = Rect::from_min_size(pos2(120.0, 120.0), vec2(80.0, 32.0));
    let stage = Stage::open(|ui| {
        let target = PillTarget {
            entry: Id::unique("entry"),
            rect,
            origin: rect.min,
            presence: 1.0,
            surface: Surface {
                fill: Some(INK),
                ..Surface::default()
            },
            x: &WAY,
            width: &WAY,
        };
        pill(ui, Id::unique("pill"), target, |ui| {
            // Twice as wide as the pill, which cuts it off.
            let wide = Rect::from_min_size(rect.min, vec2(160.0, 32.0));
            ui.painter().rect_filled(wide, 0.0, Color32::RED);
        });
        let key = ExchangeKey {
            content: Id::unique("content"),
            origin: rect.min,
            leaves: &WAY,
            enters: &WAY,
            fades: None,
        };
        let drawn = exchange(ui, Id::unique("exchange"), key, |ui| {
            ui.painter().rect_filled(rect, 0.0, Color32::BLUE);
            "what the content gives back"
        });
        assert_eq!(drawn, "what the content gives back");
    });
    assert_eq!(stage.part("pill"), rect);
    assert_eq!(stage.fill_of(rect).fill, color32(INK));
    let rects = stage.rects();
    let inside = rects.iter().find(|seen| seen.fill == Color32::RED);
    assert_eq!(inside.map(|seen| seen.clip), Some(rect));
    assert!(rects.iter().any(|seen| seen.fill == Color32::BLUE));
}
