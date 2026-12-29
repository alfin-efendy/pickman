#[rustfmt::skip]
pub(crate) mod look;

use core::fmt;

use egui::{Align, Id, Layout, Rect, Sense, Ui, UiBuilder, vec2};

use crate::shared::look::Content;
use crate::shared::{Surface, TextRow, TextStyles, draw_content, part};
use crate::theme::Theme;
use look::CardVariant;

/// Groups what belongs together, as in `Card::new().title("Notifications").show(ui, |ui| { … })`.
///
/// It is as wide as its parent allows. The entries of its content stand below each other, with the gap of the kit
/// between them.
pub struct Card<'a> {
    title: Option<String>,
    description: Option<String>,
    level: u8,
    action: Option<Content<'a>>,
    footer: Option<Content<'a>>,
    variant: CardVariant,
}

impl fmt::Debug for Card<'_> {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        let mut card = formatter.debug_struct("Card");
        card.field("title", &self.title)
            .field("description", &self.description);
        card.finish_non_exhaustive()
    }
}

impl Default for Card<'_> {
    fn default() -> Self {
        Self::new()
    }
}

impl<'a> Card<'a> {
    #[must_use]
    pub fn new() -> Self {
        Self {
            title: None,
            description: None,
            level: 2,
            action: None,
            footer: None,
            variant: CardVariant::default(),
        }
    }

    #[must_use]
    pub fn title(mut self, title: impl Into<String>) -> Self {
        self.title = Some(title.into());
        self
    }

    /// Below the title.
    #[must_use]
    pub fn description(mut self, description: impl Into<String>) -> Self {
        self.description = Some(description.into());
        self
    }

    /// The level of the title as a heading, 1 to 6.
    #[must_use]
    pub fn level(mut self, level: f32) -> Self {
        self.level = level as u8;
        self
    }

    /// At the end of the header, for example a Badge or a Button.
    #[must_use]
    pub fn action(mut self, action: impl FnOnce(&mut Ui) + 'a) -> Self {
        self.action = Some(Box::new(action));
        self
    }

    /// Below the content, at the start.
    #[must_use]
    pub fn footer(mut self, footer: impl FnOnce(&mut Ui) + 'a) -> Self {
        self.footer = Some(Box::new(footer));
        self
    }

    #[must_use]
    pub fn variant(mut self, variant: CardVariant) -> Self {
        self.variant = variant;
        self
    }

    pub fn show(self, ui: &mut Ui, content: impl FnOnce(&mut Ui)) {
        let theme = Theme::of(ui.ctx());
        let id = ui.next_auto_id();
        let window = ui.ctx().content_rect().width();
        let padding = vec2(look::card_padding_x(window), look::card_padding_y(window));
        let gap = look::card_gap();
        let start = ui.available_rect_before_wrap().min;
        let width = ui.available_width();
        let inner = (width - 2.0 * padding.x).max(0.0);

        // It is as high as what stands in it, and is painted below all of that.
        let below = [(); 2].map(|()| ui.painter().add(egui::Shape::Noop));
        let mut at = start + padding;

        if self.title.is_some() || self.description.is_some() || self.action.is_some() {
            let header = TextRow {
                title: self.title.as_deref(),
                level: Some(self.level),
                description: self.description.as_deref(),
                texts: TextStyles {
                    title: (look::title_text(), look::title_color(&theme.colors)),
                    description: (look::description_text(), look::description_color(&theme.colors)),
                    gap: look::texts_gap(),
                },
                media: None,
                actions: self.action.map(|action| ("action", action)),
                actions_gap: None,
                gap: look::header_gap(),
                below: None,
            };
            let height = header.show(ui, id.with("header"), at, inner);
            let place = Rect::from_min_size(at, vec2(inner, height));
            mark(ui, "header", id.with("header"), place);
            at.y += height + gap;
        }

        let room = Rect::from_min_size(at, vec2(inner, (ui.max_rect().bottom() - at.y).max(0.0)));
        let entries = UiBuilder::new()
            .id_salt("content")
            .max_rect(room)
            .layout(Layout::top_down(Align::Min));
        let mut entries = ui.new_child(entries);
        // Between its entries stands the gap of the Card. Beside each other they keep that of the application.
        entries.spacing_mut().item_spacing.y = look::content_gap();
        content(&mut entries);
        let place = Rect::from_min_size(at, vec2(inner, entries.min_rect().height()));
        mark(ui, "content", id.with("content"), place);
        at.y += place.height();

        if let Some(footer) = self.footer {
            at.y += gap;
            let id = id.with("footer");
            let place = draw_content(ui, id, at, inner, footer);
            mark(ui, "footer", id, place);
            at.y += place.height();
        }

        let place = Rect::from_min_max(start, egui::pos2(start.x + width, at.y + padding.y));
        let surface = Surface {
            radius: look::card_radius(),
            fill: Some(look::card_fill(&theme.colors, self.variant)),
            line: look::card_line(&theme.colors, self.variant),
            line_width: look::card_line_width(),
            ..Surface::default()
        };
        surface.paint_at(ui, place, below);
        ui.allocate_rect(place, Sense::empty());
        mark(ui, "card", id, place);
    }
}

/// Marks a part that is no more than a place.
fn mark(ui: &Ui, name: &str, id: Id, place: Rect) {
    part(ui, name, &ui.interact(place, id, Sense::empty()));
}
