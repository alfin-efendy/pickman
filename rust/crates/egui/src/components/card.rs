#[rustfmt::skip]
pub(crate) mod look;

use egui::{Layout, Rect, Role, Sense, Ui, UiBuilder, WidgetInfo, vec2};
use pickman_tokens::{Breakpoint, Space};

use crate::shared::look::Content;
use crate::shared::part;
use crate::theme::Theme;
use look::CardVariant;

/// Groups what belongs together, as in `Card::new().title("Account").show(ui, |ui| { … })`.
///
/// It fills the width of its parent. The header holds a title, a description, and an action side by
/// side. Between header, contents and footer are `card_gap`.
pub struct Card<'a> {
    title: Option<String>,
    description: Option<String>,
    level: u8,
    action: Option<Content<'a>>,
    footer: Option<Content<'a>>,
    variant: CardVariant,
}

impl<'a> Card<'a> {
    /// A new Card with no title, no description and the outline variant.
    #[must_use]
    #[allow(clippy::new_without_default)]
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

    #[must_use]
    pub fn description(mut self, description: impl Into<String>) -> Self {
        self.description = Some(description.into());
        self
    }

    /// The heading level of the title, 1 to 6.
    #[must_use]
    pub fn level(mut self, level: f32) -> Self {
        self.level = level as u8;
        self
    }

    /// At the end of the header, for example a Badge or a Button.
    #[must_use]
    pub fn action(mut self, action: Content<'a>) -> Self {
        self.action = Some(action);
        self
    }

    #[must_use]
    pub fn footer(mut self, footer: Content<'a>) -> Self {
        self.footer = Some(footer);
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
        let variant = self.variant;

        // The card fills the width of its parent.
        let width = ui.available_width();

        // Responsive padding: use compact values below the breakpoint.
        let window_width = ui.ctx().content_rect().width();
        let is_compact = window_width < Breakpoint::BASE.compact;
        let padding_x = if is_compact {
            Space::BASE.s16
        } else {
            look::card_padding_x()
        };
        let padding_y = if is_compact {
            Space::BASE.s16
        } else {
            look::card_padding_y()
        };
        let gap = look::card_gap();
        let inner_width = (width - 2.0 * padding_x).max(0.0);

        let has_header = self.title.is_some() || self.description.is_some() || self.action.is_some();

        // Reserve the surface shape so it paints behind the content.
        let surface_idx = ui.painter().add(egui::Shape::Noop);
        let line_idx = ui.painter().add(egui::Shape::Noop);

        // Build the content in a vertical child at the inner position.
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

        if has_header {
            // The header is a horizontal row: texts on the left, action on the right.
            inner.horizontal(|ui| {
                // Texts column: flex 1.
                let header_gap = look::header_gap();
                let texts_width = if self.action.is_some() {
                    (ui.available_width() - header_gap).max(0.0)
                } else {
                    ui.available_width()
                };

                ui.vertical(|ui| {
                    ui.set_max_width(texts_width);
                    ui.set_min_width(0.0);

                    if let Some(title) = &self.title {
                        let style = look::title_text();
                        let color = look::title_color(&theme.colors);
                        let format = theme.format(style, color);
                        let mut job = egui::text::LayoutJob::single_section(title.clone(), format);
                        job.wrap.max_width = texts_width;
                        let galley = ui.painter().layout_job(job);
                        let text_size = galley.size();
                        let (rect, title_response) = ui.allocate_exact_size(text_size, Sense::empty());
                        title_response.widget_info(|| WidgetInfo::labeled(Role::Heading, true, title));
                        ui.ctx().accesskit_node_builder(title_response.id, |node| {
                            node.set_level(self.level.into());
                        });
                        part(ui, "title", &title_response);
                        ui.painter().galley(rect.min, galley, egui::Color32::PLACEHOLDER);
                    }
                    if let Some(description) = &self.description {
                        if self.title.is_some() {
                            ui.add_space(Space::BASE.s2);
                        }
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

                if let Some(action) = self.action {
                    ui.add_space(header_gap);
                    action(ui);
                }
            });
        }

        // Content.
        if has_header {
            inner.add_space(gap);
        }
        content(&mut inner);

        // Footer.
        if let Some(footer) = self.footer {
            inner.add_space(gap);
            let footer_start = inner.cursor().min;
            footer(&mut inner);
            let footer_rect = Rect::from_min_max(footer_start, inner.cursor().min);
            if footer_rect.is_positive() {
                let footer_response = inner.interact(footer_rect, id.with("footer"), Sense::empty());
                footer_response.widget_info(|| WidgetInfo::new(Role::GenericContainer));
                part(&inner, "footer", &footer_response);
            }
        }

        let inner_height = inner.min_rect().height();
        let total_height = inner_height + 2.0 * padding_y;
        let card_rect = Rect::from_min_size(start, vec2(width, total_height));

        // Paint the surface behind everything.
        let fill = look::card_fill(&theme.colors, variant);
        let radius = egui::CornerRadius::from(look::card_radius());
        ui.painter().set(
            surface_idx,
            egui::Shape::rect_filled(card_rect, radius, crate::theme::color32(fill)),
        );

        // Line (border).
        if let Some(line_color) = look::card_line(&theme.colors, variant) {
            let stroke = egui::Stroke::new(look::card_line_width(), crate::theme::color32(line_color));
            ui.painter().set(
                line_idx,
                egui::Shape::rect_stroke(card_rect, radius, stroke, egui::StrokeKind::Inside),
            );
        }

        // The card response (non-interactive).
        let card_response = ui.interact(card_rect, id, Sense::empty());
        card_response.widget_info(|| WidgetInfo::new(Role::GenericContainer));
        part(ui, "card", &card_response);

        // Advance the parent cursor past the card.
        ui.allocate_rect(card_rect, Sense::empty());
    }
}
