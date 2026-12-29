//! A title with a description, and what an application puts before and after them, as Item and the header of a
//! Card have it.

use egui::{Id, Pos2, Rect, Ui, Vec2, pos2, vec2};
use pickman_tokens::Color;

use super::content::{draw_content, known_size};
use super::look::Content;
use super::part::{mark, part};
use super::texts::{plain_text, wrapped};
use crate::theme::TextStyle;

/// The texts, from the look of the component.
#[derive(Clone, Copy, Debug)]
pub struct TextStyles {
    pub title: (TextStyle, Color),
    pub description: (TextStyle, Color),
    /// Between them.
    pub gap: f32,
}

/// Everything that stands in the row. What is not there leaves no gap.
pub struct TextRow<'a> {
    pub title: Option<&'a str>,
    /// Makes the title a heading for screen readers.
    pub level: Option<u8>,
    pub description: Option<&'a str>,
    pub texts: TextStyles,
    /// Before the texts.
    pub media: Option<Content<'a>>,
    /// After the texts, with the name of the part.
    pub actions: Option<(&'static str, Content<'a>)>,
    /// Between several actions. None: that of the application.
    pub actions_gap: Option<f32>,
    /// Between the media, the texts and the actions.
    pub gap: f32,
    /// How far below the media and the texts the actions stand, over the whole width. None: beside the texts, at
    /// the end of the row.
    pub below: Option<f32>,
}

impl TextRow<'_> {
    /// Draws it from `at` on, `width` wide, and gives its height. The texts take the room that is left, and
    /// everything beside them is centred.
    pub fn show(self, ui: &mut Ui, id: Id, at: Pos2, width: f32) -> f32 {
        let (media_id, actions_id) = (id.with("media"), id.with("actions"));
        let size_of = |is_there: bool, id: Id| {
            if is_there {
                known_size(ui.ctx(), id)
            } else {
                Vec2::ZERO
            }
        };
        let is_beside = self.actions.is_some() && self.below.is_none();
        let media = size_of(self.media.is_some(), media_id);
        let actions = size_of(is_beside, actions_id);

        let start = self.media.as_ref().map_or(0.0, |_| media.x + self.gap);
        let end = if is_beside { actions.x + self.gap } else { 0.0 };
        let room = width - start - end;
        let (title_style, title_color) = self.texts.title;
        let (description_style, description_color) = self.texts.description;
        let title = self.title.map(|text| wrapped(ui, text, title_style, room));
        let description = self
            .description
            .map(|text| wrapped(ui, text, description_style, room));
        let sizes = [&title, &description].map(|text| text.as_ref().map(|text| text.size()));
        let sizes: Vec<Vec2> = sizes.into_iter().flatten().collect();
        let gaps = self.texts.gap * sizes.len().saturating_sub(1) as f32;
        let texts = vec2(
            sizes.iter().map(|size| size.x).fold(0.0, f32::max),
            sizes.iter().map(|size| size.y).sum::<f32>() + gaps,
        );
        let height = media.y.max(texts.y).max(actions.y);
        let centred = |left: f32, height_of: f32| pos2(at.x + left, at.y + (height - height_of) / 2.0);

        let mut measured_media = media;
        if let Some(draw) = self.media {
            let drawn = draw_content(ui, media_id, centred(0.0, media.y), width, draw);
            measured_media = drawn.place.size();
            if drawn.is_shown {
                mark(ui, "media", media_id, drawn.place);
            }
        }

        if !sizes.is_empty() {
            let corner = centred(start, texts.y);
            mark(ui, "texts", id.with("texts"), Rect::from_min_size(corner, texts));
            let mut top = corner;
            if let Some(title) = title {
                let next = title.size().y + self.texts.gap;
                let text = plain_text(ui, id.with("title"), top, title, title_color, self.level);
                part(ui, "title", &text);
                top.y += next;
            }
            if let Some(description) = description {
                let text = plain_text(
                    ui,
                    id.with("description"),
                    top,
                    description,
                    description_color,
                    None,
                );
                part(ui, "description", &text);
            }
        }

        // A footer around this row also has to know its height before the second pass. Give it
        // the new measures in the discarded pass, not those used to place the contents above.
        let measured_height = |ui: &Ui, measured_actions: Vec2| {
            if !ui.ctx().will_discard() || (media == measured_media && actions == measured_actions) {
                return height;
            }
            let room = room + media.x - measured_media.x + actions.x - measured_actions.x;
            let lines =
                |text: Option<&str>, style| text.map_or(0.0, |text| wrapped(ui, text, style, room).size().y);
            let texts = lines(self.title, title_style) + lines(self.description, description_style) + gaps;
            texts.max(measured_media.y).max(measured_actions.y)
        };
        let Some((name, draw)) = self.actions else {
            return measured_height(ui, actions);
        };
        let gap = self.actions_gap;
        let draw: Content<'_> = Box::new(move |ui: &mut Ui| {
            if let Some(gap) = gap {
                ui.spacing_mut().item_spacing.x = gap;
            }
            draw(ui);
        });
        match self.below {
            None => {
                let corner = centred(width - actions.x, actions.y);
                let most = width - start;
                let drawn = draw_content(ui, actions_id, corner, most, draw);
                if drawn.is_shown {
                    mark(ui, name, actions_id, drawn.place);
                }
                measured_height(ui, drawn.place.size())
            }
            Some(gap) => {
                let height = measured_height(ui, actions);
                let corner = at + vec2(0.0, height + gap);
                let drawn = draw_content(ui, actions_id, corner, width, draw);
                let place = drawn.place.with_max_x(at.x + width);
                if drawn.is_shown {
                    mark(ui, name, actions_id, place);
                }
                height + gap + place.height()
            }
        }
    }
}
