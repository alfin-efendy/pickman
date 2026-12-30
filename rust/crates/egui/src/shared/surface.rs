//! The ground of a part: its fill, its line inside the edge, and its focus line outside of it.

use egui::epaint::CornerRadiusF32;
use egui::layers::ShapeIdx;
use egui::{CornerRadius, Id, Rect, Shape, Stroke, StrokeKind, Ui};
use pickman_behavior::spring::Transition;
use pickman_tokens::{Color, Motion};

use super::look::Movement;
use crate::theme::{Kind, Theme, color32, moving};

/// How a colour changes where the contract says nothing else.
const FADE: Transition = Transition::Timed {
    duration: Motion::BASE.duration_d160,
    curve: Motion::BASE.curve_standard,
};

/// The colour on its way to `target`, as every colour of a component changes.
pub fn fading(ui: &Ui, id: Id, target: Color) -> Color {
    moving(ui.ctx(), id, target, FADE, Kind::Look)
}

/// What a part is drawn with. A colour that is None is not drawn. Nothing of it takes room.
#[derive(Clone, Copy, Debug)]
pub struct Surface {
    pub radius: f32,
    pub fill: Option<Color>,
    /// How the fill fades, where the contract gives it a movement of its own.
    pub fill_motion: Option<&'static Movement>,
    pub line: Option<Color>,
    /// The same for the line.
    pub line_motion: Option<&'static Movement>,
    pub line_width: f32,
    /// The focus line. It is there at once.
    pub ring: Option<Color>,
    pub ring_width: f32,
    /// Between the edge and the focus line.
    pub ring_gap: f32,
    /// That of the part with everything on it. What stands on it takes its colour from `over`.
    pub opacity: f32,
}

impl Default for Surface {
    fn default() -> Self {
        Self {
            radius: 0.0,
            fill: None,
            fill_motion: None,
            line: None,
            line_motion: None,
            line_width: 0.0,
            ring: None,
            ring_width: 0.0,
            ring_gap: 0.0,
            opacity: 1.0,
        }
    }
}

impl Surface {
    /// Paints it. `id` is that of the part, and stays the same from frame to frame.
    pub fn paint(self, ui: &Ui, id: Id, rect: Rect) {
        self.paint_corners(ui, id, rect, self.radius.into());
    }

    /// The same with a radius for each corner, instead of `radius`.
    pub(crate) fn paint_corners(self, ui: &Ui, id: Id, rect: Rect, corners: CornerRadiusF32) {
        let nothing = Color::new(0, 0, 0, 0);
        let on_its_way = |name: &str, color: Option<Color>, movement: Option<&Movement>| {
            let (id, color) = (id.with(name), color.unwrap_or(nothing));
            match movement {
                Some(movement) => movement.toward(ui.ctx(), id, color),
                None => fading(ui, id, color),
            }
        };
        let fill = on_its_way("fill", self.fill, self.fill_motion);
        let line = on_its_way("line", self.line, self.line_motion);

        // They are two shapes. In one, the page would show through a line that is see-through.
        if fill.a > 0 {
            let fill = color32(faint(fill, self.opacity));
            ui.painter().rect_filled(rect, corners, fill);
        }
        if line.a > 0 {
            let line = color32(self.over(ui, line));
            stroke(ui, rect, corners, Stroke::new(self.line_width, line));
        }
        if let Some(ring) = self.ring {
            let outside = self.ring_gap + self.ring_width;
            let line = Stroke::new(self.ring_width, color32(ring));
            let corners = CornerRadiusF32 {
                nw: corners.nw + outside,
                ne: corners.ne + outside,
                sw: corners.sw + outside,
                se: corners.se + outside,
            };
            stroke(ui, rect.expand(outside), corners, line);
        }
    }

    /// Paints the fill and the line where two shapes were kept free for them, below everything that has been
    /// drawn since. For a part whose size is known only behind its content, and whose colours do not fade.
    pub fn paint_at(self, ui: &Ui, rect: Rect, [below, above]: [ShapeIdx; 2]) {
        let radius = CornerRadius::from(self.radius);
        if let Some(fill) = self.fill {
            let fill = Shape::rect_filled(rect, radius, color32(fill));
            ui.painter().set(below, fill);
        }
        if let Some(line) = self.line {
            let line = Stroke::new(self.line_width, color32(line));
            let line = Shape::rect_stroke(rect, radius, line, StrokeKind::Inside);
            ui.painter().set(above, line);
        }
    }

    /// Takes over the opacity of `ui`, which then has none of its own. For a part that is disabled with all that
    /// stands around it, as in an Input Group: egui dims each shape alone, and only `over` knows how a part is
    /// dimmed as one piece. Everything on the part has to go through `over` or `opacity` then.
    #[must_use]
    pub(crate) fn dimmed_with(mut self, ui: &mut Ui, is_disabled_with_all: bool) -> Self {
        if is_disabled_with_all {
            self.opacity *= ui.opacity();
            ui.set_opacity(1.0);
        }
        self
    }

    /// How a colour is seen that stands on this part.
    ///
    /// With an opacity, the part and all that stands on it are to be seen through as one piece. egui knows an
    /// opacity only for each shape alone, and there the fill would shine through the text. So a text on a
    /// fill gets the colour that it has when half of the page shines through it, and is opaque itself.
    ///
    /// The page is taken to have the colour `background`. A Card is close enough to it. On a ground that is far
    /// from it, the text is wrong: in light mode, on a dark panel of an application, that of a disabled
    /// secondary Button is as grey as its fill and cannot be read. A component that brings such a ground has to
    /// give its colour to `over` first.
    #[must_use]
    pub fn over(&self, ui: &Ui, color: Color) -> Color {
        if self.opacity >= 1.0 {
            return color;
        }
        let Some(fill) = self.fill else {
            return faint(color, self.opacity);
        };
        let page = Theme::of(ui.ctx()).colors.background;
        let whole = on(on(page, fill), color);
        on(page, faint(whole, self.opacity))
    }
}

/// A colour of which only a share is there.
pub(crate) fn faint(color: Color, opacity: f32) -> Color {
    Color {
        a: (f32::from(color.a) * opacity).round() as u8,
        ..color
    }
}

/// What is seen of a colour on an opaque ground.
fn on(ground: Color, color: Color) -> Color {
    let share = f32::from(color.a) / 255.0;
    let mix =
        |below: u8, above: u8| (f32::from(below) * (1.0 - share) + f32::from(above) * share).round() as u8;
    Color::new(
        mix(ground.r, color.r),
        mix(ground.g, color.g),
        mix(ground.b, color.b),
        ground.a,
    )
}

/// A line inside the edge of `rect`.
fn stroke(ui: &Ui, rect: Rect, corners: CornerRadiusF32, line: Stroke) {
    ui.painter().rect_stroke(rect, corners, line, StrokeKind::Inside);
}
