//! Digits of equal width, for numbers that change in place.

use egui::Ui;
use egui::text::{ByteIndex, LayoutJob, LayoutSection, TextFormat};

use super::texts::text_job;
use crate::theme::TextStyle;

/// A text on one line in which each digit has a cell of the same width. egui cannot ask a font for such digits,
/// so some room before a narrow one makes up for the rest.
#[must_use]
pub fn digits(ui: &Ui, text: &str, style: TextStyle) -> LayoutJob {
    let one_line = text.lines().collect::<Vec<_>>().join(" ");
    let mut job = text_job(ui, &one_line, style);
    let is_digit = |letter: char| letter.is_ascii_digit();
    let Some(format) = job.sections.first().map(|whole| whole.format.clone()) else {
        return job;
    };
    if !one_line.contains(is_digit) {
        return job;
    }
    let cells = ('0'..='9').map(|digit| width_of(ui, &digit.to_string(), &format));
    let cell = cells.fold(0.0, f32::max);
    // A digit is a section of its own, so that no letter beside it moves it.
    job.sections.clear();
    let mut start = 0;
    while start < one_line.len() {
        let rest = &one_line[start..];
        let (length, before) = if rest.starts_with(is_digit) {
            (1, cell - width_of(ui, &rest[..1], &format))
        } else {
            (rest.find(is_digit).unwrap_or(rest.len()), 0.0)
        };
        let end = start + length;
        job.sections.push(LayoutSection {
            leading_space: before,
            ..LayoutSection::new(ByteIndex(start)..ByteIndex(end), format.clone())
        });
        start = end;
    }
    job
}

/// How far a digit goes. The size of a text would be rounded by egui.
fn width_of(ui: &Ui, digit: &str, format: &TextFormat) -> f32 {
    let job = LayoutJob::single_section(digit.to_owned(), format.clone());
    let galley = ui.painter().layout_job(job);
    let glyph = galley.rows.first().and_then(|row| row.glyphs.first());
    glyph.map_or(0.0, |glyph| glyph.advance_width)
}
