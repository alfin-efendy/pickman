//! The row that Checkbox and Radio Group share: a mark, and beside it a label with a description.

use std::sync::Arc;

use egui::{Galley, Id, Rect, Sense, Ui, Vec2, vec2};
use pickman_tokens::Color;

use super::part::part;
use super::surface::faint;
use super::texts::wrapped;
use crate::theme::{TextStyle, color32};

/// The measures of a row, from the look of the component.
#[derive(Clone, Copy, Debug)]
pub struct ChoiceLook {
    /// The size of the square or the ring.
    pub mark: Vec2,
    /// Between the mark and the texts.
    pub gap: f32,
    /// Between the label and the description.
    pub texts_gap: f32,
    pub label: TextStyle,
    pub description: TextStyle,
}

/// A row, laid out and not painted yet.
#[derive(Clone, Debug)]
pub struct ChoiceRow {
    look: ChoiceLook,
    label: Option<Arc<Galley>>,
    description: Option<Arc<Galley>>,
    /// How high the first line is, on which the mark is centred.
    line: f32,
    pub size: Vec2,
}

impl ChoiceRow {
    /// Lays out the texts beside the mark. The row is at most as wide as `width`, and they wrap.
    #[must_use]
    pub fn lay_out(
        ui: &Ui,
        look: ChoiceLook,
        label: Option<&str>,
        description: Option<&str>,
        width: f32,
    ) -> Self {
        let room = width - look.mark.x - look.gap;
        let label = label.map(|text| wrapped(ui, text, look.label, room));
        let description = description.map(|text| wrapped(ui, text, look.description, room));
        let first = label.as_ref().or(description.as_ref());
        let line = first
            .and_then(|galley| galley.rows.first())
            .map_or(0.0, |row| row.height());
        let mut row = Self {
            look,
            label,
            description,
            line,
            size: look.mark,
        };
        let texts = row.texts(Rect::from_min_size(egui::Pos2::ZERO, look.mark));
        row.size = row.size.max(texts.max.to_vec2());
        row.size.y = row.size.y.max(row.mark_top() + look.mark.y);
        row
    }

    /// How far the mark stands below the upper edge of the row.
    fn mark_top(&self) -> f32 {
        ((self.line - self.look.mark.y) / 2.0).max(0.0)
    }

    /// The place of the mark in the row, centred on the first line.
    #[must_use]
    pub fn mark(&self, row: Rect) -> Rect {
        Rect::from_min_size(row.min + vec2(0.0, self.mark_top()), self.look.mark)
    }

    /// The place of all texts in the row. Without a text it has no size.
    fn texts(&self, row: Rect) -> Rect {
        let sizes = [&self.label, &self.description].map(|text| text.as_ref().map(|text| text.size()));
        let sizes: Vec<Vec2> = sizes.into_iter().flatten().collect();
        if sizes.is_empty() {
            return Rect::from_min_size(row.min, Vec2::ZERO);
        }
        let top = ((self.look.mark.y - self.line) / 2.0).max(0.0);
        let width = sizes.iter().map(|size| size.x).fold(0.0, f32::max);
        let height: f32 = sizes.iter().map(|size| size.y).sum();
        let gaps = self.look.texts_gap * (sizes.len() - 1) as f32;
        let start = row.min + vec2(self.look.mark.x + self.look.gap, top);
        Rect::from_min_size(start, vec2(width, height + gaps))
    }

    /// Paints both texts and marks them as parts. `entry` stands behind the names of a row in a group, as in
    /// `label/quick`.
    pub fn paint(
        &self,
        ui: &Ui,
        id: Id,
        row: Rect,
        entry: &str,
        [label, description]: [Color; 2],
        opacity: f32,
    ) {
        let texts = self.texts(row);
        if !texts.is_positive() {
            return;
        }
        let mark = |name: &str, place: Rect| {
            let response = ui.interact(place, id.with(name), Sense::empty());
            part(ui, &format!("{name}{entry}"), &response);
        };
        mark("texts", texts);
        let mut at = texts.min;
        let texts = [
            ("label", &self.label, label),
            ("description", &self.description, description),
        ];
        for (name, galley, color) in texts {
            let Some(galley) = galley else { continue };
            mark(name, Rect::from_min_size(at, galley.size()));
            let color = color32(faint(color, opacity));
            ui.painter().galley(at, Arc::clone(galley), color);
            at.y += galley.size().y + self.look.texts_gap;
        }
    }
}
