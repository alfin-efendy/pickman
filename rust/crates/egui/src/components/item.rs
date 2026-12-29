#[rustfmt::skip]
pub(crate) mod look;

use core::fmt;

use egui::{Rect, Sense, Ui, vec2};
use pickman_tokens::Breakpoint;

use crate::shared::look::Content;
use crate::shared::{Surface, TextRow, TextStyles, part};
use crate::theme::Theme;
use look::{ItemOrientation, ItemVariant};

/// One row: a title with a description, media before it and actions after it, as in
/// `Item::new("Reduce motion").actions(|ui| { … }).show(ui)`.
///
/// It is as wide as its parent allows, and the texts wrap in the room that is left.
pub struct Item<'a> {
    title: String,
    description: Option<String>,
    media: Option<Content<'a>>,
    actions: Option<Content<'a>>,
    variant: ItemVariant,
    orientation: ItemOrientation,
}

impl fmt::Debug for Item<'_> {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        let mut item = formatter.debug_struct("Item");
        item.field("title", &self.title)
            .field("description", &self.description);
        item.finish_non_exhaustive()
    }
}

impl<'a> Item<'a> {
    #[must_use]
    pub fn new(title: impl Into<String>) -> Self {
        Self {
            title: title.into(),
            description: None,
            media: None,
            actions: None,
            variant: ItemVariant::default(),
            orientation: ItemOrientation::default(),
        }
    }

    /// Below the title.
    #[must_use]
    pub fn description(mut self, description: impl Into<String>) -> Self {
        self.description = Some(description.into());
        self
    }

    /// Before the text.
    #[must_use]
    pub fn media(mut self, media: impl FnOnce(&mut Ui) + 'a) -> Self {
        self.media = Some(Box::new(media));
        self
    }

    /// After the text, or below it in the vertical orientation.
    #[must_use]
    pub fn actions(mut self, actions: impl FnOnce(&mut Ui) + 'a) -> Self {
        self.actions = Some(Box::new(actions));
        self
    }

    #[must_use]
    pub fn variant(mut self, variant: ItemVariant) -> Self {
        self.variant = variant;
        self
    }

    /// `Responsive` is vertical in a window that is narrower than the breakpoint `compact`.
    #[must_use]
    pub fn orientation(mut self, orientation: ItemOrientation) -> Self {
        self.orientation = orientation;
        self
    }

    pub fn show(self, ui: &mut Ui) {
        let theme = Theme::of(ui.ctx());
        let id = ui.next_auto_id();
        let variant = self.variant;
        let is_vertical = match self.orientation {
            ItemOrientation::Horizontal => false,
            ItemOrientation::Vertical => true,
            ItemOrientation::Responsive => ui.ctx().content_rect().width() < Breakpoint::BASE.compact,
        };
        let padding = vec2(look::item_padding_x(variant), look::item_padding_y(variant));
        let start = ui.available_rect_before_wrap().min;
        let width = ui.available_width();

        // It is as high as what stands in it, and is painted below all of that.
        let below = [(); 2].map(|()| ui.painter().add(egui::Shape::Noop));
        let row = TextRow {
            title: Some(&self.title),
            level: None,
            description: self.description.as_deref(),
            texts: TextStyles {
                title: (look::title_text(), look::title_color(&theme.colors)),
                description: (look::description_text(), look::description_color(&theme.colors)),
                gap: look::texts_gap(),
            },
            media: self.media,
            actions: self.actions.map(|actions| ("actions", actions)),
            actions_gap: Some(look::ACTIONS_GAP),
            gap: look::item_gap(self.orientation),
            below: is_vertical.then_some(look::ACTIONS_GAP),
        };
        let inner = (width - 2.0 * padding.x).max(0.0);
        let height = row.show(ui, id.with("row"), start + padding, inner);

        let place = Rect::from_min_size(start, vec2(width, height + 2.0 * padding.y));
        let surface = Surface {
            radius: look::item_radius(variant),
            fill: look::item_fill(&theme.colors, variant),
            line: look::item_line(&theme.colors, variant),
            line_width: look::item_line_width(),
            ..Surface::default()
        };
        surface.paint_at(ui, place, below);
        ui.allocate_rect(place, Sense::empty());
        part(ui, "item", &ui.interact(place, id, Sense::empty()));
    }
}
