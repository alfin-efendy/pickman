#[rustfmt::skip]
pub(crate) mod look;

use egui::{Layout, Rect, Role, Sense, Ui, UiBuilder, WidgetInfo, vec2};
use pickman_tokens::{Breakpoint, Space};

use crate::shared::look::Content;
use crate::shared::part;
use crate::theme::Theme;
use look::{ItemOrientation, ItemVariant};

/// One row: a title with a description, media before it and actions after it.
///
/// `Item::new("Session").description("Active since 2 hours").show(ui)`
///
/// It fills the width of its parent.
pub struct Item<'a> {
    title: String,
    description: Option<String>,
    media: Option<Content<'a>>,
    actions: Option<Content<'a>>,
    variant: ItemVariant,
    orientation: ItemOrientation,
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

    #[must_use]
    pub fn description(mut self, description: impl Into<String>) -> Self {
        self.description = Some(description.into());
        self
    }

    /// Before the text.
    #[must_use]
    pub fn media(mut self, media: Content<'a>) -> Self {
        self.media = Some(media);
        self
    }

    /// After the text, or below it in the vertical orientation.
    #[must_use]
    pub fn actions(mut self, actions: Content<'a>) -> Self {
        self.actions = Some(actions);
        self
    }

    #[must_use]
    pub fn variant(mut self, variant: ItemVariant) -> Self {
        self.variant = variant;
        self
    }

    #[must_use]
    pub fn orientation(mut self, orientation: ItemOrientation) -> Self {
        self.orientation = orientation;
        self
    }

    pub fn show(self, ui: &mut Ui) {
        let theme = Theme::of(ui.ctx());
        let id = ui.next_auto_id();
        let variant = self.variant;
        let orientation = self.orientation;

        let width = ui.available_width();
        let padding_x = look::item_padding_x(variant);
        let padding_y = look::item_padding_y(variant);
        let gap = look::item_gap(orientation);
        let inner_width = (width - 2.0 * padding_x).max(0.0);

        // Responsive: below the breakpoint or vertical, actions go below.
        let window_width = ui.ctx().content_rect().width();
        let is_compact = window_width < Breakpoint::BASE.compact;
        let actions_below = match orientation {
            ItemOrientation::Horizontal => false,
            ItemOrientation::Vertical => true,
            ItemOrientation::Responsive => is_compact,
        };

        // Reserve shapes for surface.
        let surface_idx = ui.painter().add(egui::Shape::Noop);
        let line_idx = ui.painter().add(egui::Shape::Noop);

        let start = ui.cursor().min;
        let inner_start = start + vec2(padding_x, padding_y);

        let mut inner = ui.new_child(
            UiBuilder::new()
                .max_rect(Rect::from_min_size(
                    inner_start,
                    vec2(inner_width, ui.available_height()),
                ))
                .layout(Layout::top_down(egui::Align::Min)),
        );
        inner.set_min_size(vec2(inner_width, 0.0));

        // Split actions based on layout direction.
        let mut actions_horizontal: Option<Content<'_>> = None;
        let mut actions_vertical: Option<Content<'_>> = None;
        let has_actions = self.actions.is_some();
        if actions_below {
            actions_vertical = self.actions;
        } else {
            actions_horizontal = self.actions;
        }

        // Top row: [media] [texts] [actions if horizontal]
        inner.horizontal(|ui| {
            // Media.
            if let Some(media) = self.media {
                media(ui);
                ui.add_space(gap);
            }

            // Texts column.
            ui.vertical(|ui| {
                ui.set_min_width(0.0);

                let style = look::title_text();
                let color = look::title_color(&theme.colors);
                let format = theme.format(style, color);
                let texts_width = ui.available_width();
                let mut job = egui::text::LayoutJob::single_section(self.title.clone(), format);
                job.wrap.max_width = texts_width;
                let galley = ui.painter().layout_job(job);
                let text_size = galley.size();
                let (rect, title_response) = ui.allocate_exact_size(text_size, Sense::empty());
                title_response.widget_info(|| WidgetInfo::labeled(Role::Label, true, &self.title));
                part(ui, "title", &title_response);
                ui.painter().galley(rect.min, galley, egui::Color32::PLACEHOLDER);

                if let Some(description) = &self.description {
                    ui.add_space(Space::BASE.s2);
                    let style = look::description_text();
                    let color = look::description_color(&theme.colors);
                    let format = theme.format(style, color);
                    let mut job = egui::text::LayoutJob::single_section(description.clone(), format);
                    job.wrap.max_width = texts_width;
                    let galley = ui.painter().layout_job(job);
                    let text_size = galley.size();
                    let (rect, desc_response) = ui.allocate_exact_size(text_size, Sense::empty());
                    desc_response.widget_info(|| WidgetInfo::new(Role::GenericContainer));
                    part(ui, "description", &desc_response);
                    ui.painter().galley(rect.min, galley, egui::Color32::PLACEHOLDER);
                }
            });

            // Actions beside the text (horizontal).
            if !actions_below {
                let actions_start = ui.cursor().min;
                if let Some(actions) = actions_horizontal {
                    ui.add_space(gap);
                    actions(ui);
                }
                // Always mark the actions part, even if empty.
                let actions_end = ui.min_rect().max;
                let actions_rect = if has_actions {
                    Rect::from_min_max(actions_start, actions_end)
                } else {
                    Rect::from_min_size(actions_start, vec2(0.0, 0.0))
                };
                let actions_response = ui.interact(actions_rect, id.with("actions"), Sense::empty());
                actions_response.widget_info(|| WidgetInfo::new(Role::GenericContainer));
                part(ui, "actions", &actions_response);
            }
        });

        // Actions below (vertical / responsive compact).
        if actions_below {
            let actions_start = inner.cursor().min;
            if let Some(actions) = actions_vertical {
                inner.add_space(look::ACTIONS_GAP);
                actions(&mut inner);
            }
            let actions_end = inner.min_rect().max;
            let actions_rect = if has_actions {
                Rect::from_min_max(actions_start, actions_end)
            } else {
                Rect::from_min_size(actions_start, vec2(0.0, 0.0))
            };
            let actions_response = inner.interact(actions_rect, id.with("actions"), Sense::empty());
            actions_response.widget_info(|| WidgetInfo::new(Role::GenericContainer));
            part(&inner, "actions", &actions_response);
        }

        let inner_height = inner.min_rect().height();
        let total_height = inner_height + 2.0 * padding_y;
        let item_rect = Rect::from_min_size(start, vec2(width, total_height));

        // Paint the surface behind everything.
        if let Some(fill) = look::item_fill(&theme.colors, variant) {
            let radius = egui::CornerRadius::from(look::item_radius(variant));
            ui.painter().set(
                surface_idx,
                egui::Shape::rect_filled(item_rect, radius, crate::theme::color32(fill)),
            );
        }

        // Line (border).
        if let Some(line_color) = look::item_line(&theme.colors, variant) {
            let radius = egui::CornerRadius::from(look::item_radius(variant));
            let stroke = egui::Stroke::new(look::item_line_width(), crate::theme::color32(line_color));
            ui.painter().set(
                line_idx,
                egui::Shape::rect_stroke(item_rect, radius, stroke, egui::StrokeKind::Inside),
            );
        }

        // The item response (non-interactive).
        let item_response = ui.interact(item_rect, id, Sense::empty());
        item_response.widget_info(|| WidgetInfo::new(Role::GenericContainer));
        part(ui, "item", &item_response);

        // Advance the parent cursor past the item.
        ui.allocate_rect(item_rect, Sense::empty());
    }
}
