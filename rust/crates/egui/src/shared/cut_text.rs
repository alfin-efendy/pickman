//! A text on one line that ends with an ellipsis when its room is too small.

use std::sync::Arc;

use egui::text::{LayoutJob, TextWrapping};
use egui::{Color32, Galley, Rect, Response, Stroke, Ui, pos2, vec2};
use pickman_tokens::Color;

use crate::theme::{TextStyle, Theme, color32};

/// A text on one line, laid out and not painted yet.
#[derive(Clone, Debug)]
pub struct CutText {
    galley: Arc<Galley>,
    /// The room it takes: a cut text takes all that it was given.
    width: f32,
    /// Whether it ends with an ellipsis, because not all of it fits.
    pub is_cut: bool,
}

/// Lays out a text on one line, at most as wide as `width`. A component that draws such a text gives the
/// whole text to a screen reader itself.
#[must_use]
pub fn cut_text(ui: &Ui, text: &str, style: TextStyle, width: f32) -> CutText {
    let theme = Theme::of(ui.ctx());
    let mut format = theme.format(style, theme.colors.foreground);
    // It gets its colour when it is painted, so that a colour that fades lays out nothing anew.
    format.color = Color32::PLACEHOLDER;
    let one_line = text.lines().collect::<Vec<_>>().join(" ");
    let mut job = LayoutJob::single_section(one_line, format);
    let mut galley = ui.painter().layout_job(job.clone());
    if galley.size().x > width {
        job.wrap = TextWrapping::truncate_at_width(width);
        galley = ui.painter().layout_job(job);
    }
    let is_cut = galley.elided;
    let own = galley.size().x;
    CutText {
        width: if is_cut { own.max(width) } else { own },
        galley,
        is_cut,
    }
}

impl CutText {
    /// How wide it is. A cut text takes all the room that it was given, as on the web and in Flutter: the
    /// letters that are left would make a control a little narrower.
    #[must_use]
    pub fn width(&self) -> f32 {
        self.width
    }

    #[must_use]
    pub fn height(&self) -> f32 {
        self.galley.size().y
    }

    /// The same with a line of this width under it, in the colour of the text.
    #[must_use]
    pub fn underlined(self, ui: &Ui, width: f32) -> Self {
        let mut job = LayoutJob::clone(&self.galley.job);
        for section in &mut job.sections {
            section.format.underline = Stroke::new(width, Color32::PLACEHOLDER);
        }
        let galley = ui.painter().layout_job(job);
        Self { galley, ..self }
    }

    /// Paints it from `left` on, in the middle of the height of the part that it stands in, whose
    /// `response` this is. Gives the place of the text.
    pub fn paint(self, ui: &Ui, response: &Response, left: f32, color: Color) -> Rect {
        let middle = response.rect.center().y;
        let size = vec2(self.width, self.height());
        let place = Rect::from_min_size(pos2(left, middle - size.y / 2.0), size);
        ui.painter().galley(place.min, self.galley, color32(color));
        place
    }
}
