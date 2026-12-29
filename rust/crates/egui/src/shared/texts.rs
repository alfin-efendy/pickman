//! Texts that wrap, and plain texts that the user can select.

use std::sync::Arc;

use egui::accesskit::Role;
use egui::text::LayoutJob;
use egui::text_selection::LabelSelectionState;
use egui::{Color32, Galley, Id, Pos2, Rect, Response, Sense, Stroke, Ui, WidgetInfo};
use pickman_tokens::Color;

use crate::theme::{TextStyle, Theme, color32};

/// A text in a style of the kit, not laid out yet. It gets its colour when it is painted, so that a colour that
/// fades lays out nothing anew.
#[must_use]
pub fn text_job(ui: &Ui, text: &str, style: TextStyle) -> LayoutJob {
    let theme = Theme::of(ui.ctx());
    let mut format = theme.format(style, theme.colors.foreground);
    format.color = Color32::PLACEHOLDER;
    LayoutJob::single_section(text.to_owned(), format)
}

/// Lays out a text that wraps and is at most as wide as `width`.
#[must_use]
pub fn wrapped(ui: &Ui, text: &str, style: TextStyle, width: f32) -> Arc<Galley> {
    let mut job = text_job(ui, text, style);
    job.wrap.max_width = width.max(0.0);
    ui.painter().layout_job(job)
}

/// Paints a plain text, which a screen reader gets as such. The user can select and copy it, unless the
/// application has switched that off for its own texts.
///
/// With a `level` it is a heading.
pub fn plain_text(
    ui: &Ui,
    id: Id,
    at: Pos2,
    galley: Arc<Galley>,
    color: Color,
    level: Option<u8>,
) -> Response {
    let is_selectable = ui.style().interaction.selectable_labels;
    let sense = if !is_selectable {
        Sense::empty()
    } else if ui.input(|input| input.has_touch_screen()) {
        // A finger scrolls the page, as over the texts of egui itself.
        Sense::CLICK
    } else {
        Sense::CLICK | Sense::DRAG
    };
    let response = ui.interact(Rect::from_min_size(at, galley.size()), id, sense);
    let role = level.map_or(Role::Label, |_| Role::Heading);
    // Also of a text that ends with an ellipsis, this is all of it.
    response.widget_info(|| WidgetInfo::labeled(role, ui.is_enabled(), &galley.job.text));
    if let Some(level) = level {
        ui.ctx()
            .accesskit_node_builder(id, |node| node.set_level(level.into()));
    }
    let color = color32(color);
    if is_selectable {
        LabelSelectionState::label_text_selection(ui, &response, at, galley, color, Stroke::NONE);
    } else {
        ui.painter().galley(at, galley, color);
    }
    response
}
