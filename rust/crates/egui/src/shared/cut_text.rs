//! A text on one line that ends with an ellipsis when its room is too small.

use std::sync::Arc;

use egui::text::{LayoutJob, TextWrapping};
use egui::{Galley, Rect, Response, Stroke, Ui, pos2, vec2};
use pickman_tokens::Color;

use super::texts::text_job;
use crate::theme::{TextStyle, color32};

/// How far below the letters the line under them begins, as a share of their size. Inter says so in its
/// table `post`: 348 of 2048.
const UNDERLINE: f32 = 348.0 / 2048.0;

/// How much wider than its room egui may make a text. An ellipsis alone is wider than a smaller room in any case.
const LET_OUT: f32 = 0.5;

/// A text on one line, laid out and not painted yet.
#[derive(Clone, Debug)]
pub struct CutText {
    galley: Arc<Galley>,
    /// The room it takes: a cut text takes all that it was given.
    width: f32,
    /// How wide the line under it is, if it has one.
    underline: Option<f32>,
    /// Whether it ends with an ellipsis, because not all of it fits.
    pub is_cut: bool,
}

/// Lays out a text on one line, at most as wide as `width`. A component that draws such a text gives the
/// whole text to a screen reader itself.
#[must_use]
pub fn cut_text(ui: &Ui, text: &str, style: TextStyle, width: f32) -> CutText {
    let one_line = text.lines().collect::<Vec<_>>().join(" ");
    cut_job(ui, text_job(ui, &one_line, style), width)
}

/// The same for a text that is no more to be put together, such as that of `digits`.
#[must_use]
pub fn cut_job(ui: &Ui, mut job: LayoutJob, width: f32) -> CutText {
    let mut galley = ui.painter().layout_job(job.clone());
    if galley.size().x > width {
        job.wrap = TextWrapping::truncate_at_width(width);
        galley = ui.painter().layout_job(job.clone());
        if galley.size().x > width {
            job.wrap = TextWrapping::truncate_at_width((width - LET_OUT).max(0.0));
            galley = ui.painter().layout_job(job);
        }
    }
    let is_cut = galley.elided;
    let own = galley.size().x;
    CutText {
        width: if is_cut { own.max(width) } else { own },
        galley,
        underline: None,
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
    pub fn underlined(self, width: f32) -> Self {
        Self {
            underline: Some(width),
            ..self
        }
    }

    /// Paints it from `left` on, in the middle of the height of the part that it stands in, whose
    /// `response` this is. Gives the place of the text.
    pub fn paint(self, ui: &Ui, response: &Response, left: f32, color: Color) -> Rect {
        self.paint_in(ui, response.rect, left, color)
    }

    /// The same for a part whose place this is.
    pub fn paint_in(self, ui: &Ui, part: Rect, left: f32, color: Color) -> Rect {
        let middle = part.center().y;
        let size = vec2(self.width, self.height());
        let place = Rect::from_min_size(pos2(left, middle - size.y / 2.0), size);
        if let (Some(width), Some(row)) = (self.underline, self.galley.rows.first())
            && let Some(letter) = row.glyphs.first()
        {
            // egui itself draws it at the lower end of the letters, 1 lower than the other platforms.
            let size = self
                .galley
                .job
                .sections
                .first()
                .map_or(0.0, |one| one.format.font_id.size);
            let top = place.top() + row.pos.y + letter.pos.y + size * UNDERLINE;
            let line = Stroke::new(width, color32(color));
            // Under the letters alone, also when they are cut and leave some room.
            let under = place.left()..=place.left() + self.galley.size().x;
            ui.painter().hline(under, top + width / 2.0, line);
        }
        ui.painter().galley(place.min, self.galley, color32(color));
        place
    }
}
