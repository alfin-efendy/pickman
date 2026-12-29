//! The gallery in a window without a screen.

use core::time::Duration;

use eframe::egui::epaint::ClippedShape;
use eframe::egui::{Context, Rect, Shape, Vec2, ViewportId, vec2};
use egui_kittest::Harness;
use egui_kittest::kittest::{NodeT as _, Queryable as _};
use pickman_gallery::choices::Choices;
use pickman_gallery::frame::Gallery;

/// High enough for a whole page, because egui draws nothing outside the window.
pub const WHOLE: Vec2 = vec2(1200.0, 8000.0);

pub type Window = Harness<'static, Gallery>;

/// The gallery, opened as the command line says.
pub fn open(line: &str) -> Window {
    open_in(line, WHOLE, |_| ())
}

/// The same in a window of a size, after `prepare` has set up egui.
pub fn open_in(line: &str, size: Vec2, prepare: fn(&Context)) -> Window {
    let choices = Choices::read(line.split_whitespace().map(str::to_owned));
    let choices = choices.unwrap_or_else(|refused| panic!("{refused}"));
    Harness::builder()
        .with_size(size)
        .with_context_setup(prepare)
        .build_ui_state(
            |ui, gallery: &mut Gallery| gallery.show(ui),
            Gallery::new(choices),
        )
}

/// Whether egui wants to draw the next frame at once.
pub fn asks<State>(window: &Harness<'_, State>) -> bool {
    window.output().viewport_output[&ViewportId::ROOT].repaint_delay == Duration::ZERO
}

/// A text as it is painted.
#[derive(Clone, Debug)]
pub struct Text {
    pub text: String,
    /// The place of its letters, in points.
    pub place: Rect,
    pub size: f32,
    pub family: eframe::egui::FontFamily,
    /// How high its first line is, in points, also when its layer is drawn larger or smaller.
    pub line: f32,
    /// What its letters cover, and the piece of the window that it is drawn in.
    pub letters: Rect,
    pub clip: Rect,
    pub opacity: f32,
    /// Whether it ends with an ellipsis.
    pub is_elided: bool,
    pub is_cut: bool,
}

/// Every text that the last frame painted.
pub fn texts<State>(window: &Harness<'_, State>) -> Vec<Text> {
    texts_in(&window.output().shapes)
}

/// Every text in these shapes.
pub fn texts_in<'a>(shapes: impl IntoIterator<Item = &'a ClippedShape>) -> Vec<Text> {
    let mut found = Vec::new();
    for clipped in shapes {
        walk(&clipped.shape, &mut |shape| {
            let Shape::Text(text) = shape else { return };
            let Some(section) = text.galley.job.sections.first() else {
                return;
            };
            found.push(Text {
                text: text.galley.job.text.clone(),
                place: text.galley.rect.translate(text.pos.to_vec2()),
                size: section.format.font_id.size,
                family: section.format.font_id.family.clone(),
                line: text.galley.rows.first().map_or(0.0, |row| row.rect().height()),
                letters: text.visual_bounding_rect(),
                clip: clipped.clip_rect,
                opacity: text.opacity_factor,
                is_elided: text.galley.elided,
                is_cut: text.galley.elided || !clipped.clip_rect.contains_rect(text.visual_bounding_rect()),
            });
        });
    }
    found
}

pub fn walk(shape: &Shape, see: &mut impl FnMut(&Shape)) {
    if let Shape::Vec(shapes) = shape {
        for shape in shapes {
            walk(shape, see);
        }
    } else {
        see(shape);
    }
}

/// Whether the switch shows this as chosen.
#[track_caller]
pub fn is_chosen(window: &Window, switch: &str, label: &str) -> bool {
    let switch = window.get_by_label(switch);
    let entry = switch.get_by_label(label);
    entry.accesskit_node().toggled() == Some(eframe::egui::accesskit::Toggled::True)
}

/// Presses an entry of a switch and draws the next frames.
pub fn choose(window: &mut Window, switch: &str, label: &str) {
    window.get_by_label(switch).get_by_label(label).click();
    window.run_ok();
}
