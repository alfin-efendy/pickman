#[rustfmt::skip]
pub(crate) mod look;

use egui::{Role, Sense, Ui, WidgetInfo, vec2};

use crate::shared::{part, take_room};
use crate::theme::{Theme, color32};
use look::SeparatorOrientation;

/// A line between two things, as in `Separator::new().show(ui)`.
#[derive(Clone, Debug)]
pub struct Separator {
    orientation: SeparatorOrientation,
    decorative: bool,
}

impl Default for Separator {
    fn default() -> Self {
        Self::new()
    }
}

impl Separator {
    #[must_use]
    pub fn new() -> Self {
        Self {
            orientation: SeparatorOrientation::default(),
            decorative: true,
        }
    }

    #[must_use]
    pub fn orientation(mut self, orientation: SeparatorOrientation) -> Self {
        self.orientation = orientation;
        self
    }

    #[must_use]
    pub fn decorative(mut self, decorative: bool) -> Self {
        self.decorative = decorative;
        self
    }

    pub fn show(self, ui: &mut Ui) {
        let theme = Theme::of(ui.ctx());
        let id = ui.next_auto_id();
        let color = look::line_fill(&theme.colors);

        let rect = match self.orientation {
            SeparatorOrientation::Horizontal => {
                let height = look::line_height(self.orientation).unwrap_or(1.0);
                let width = ui.available_width();
                take_room(ui, vec2(width, height))
            }
            SeparatorOrientation::Vertical => {
                let width = look::line_width(self.orientation).unwrap_or(1.0);
                // A vertical separator takes the height that its parent gives.
                let height = ui.available_height();
                take_room(ui, vec2(width, height))
            }
        };

        let response = ui.interact(rect, id, Sense::empty());
        if self.decorative {
            response.widget_info(|| WidgetInfo::new(Role::GenericContainer));
        } else {
            // Splitter is an input in egui, so it needs a label for accessibility.
            response.widget_info(|| WidgetInfo::labeled(Role::Splitter, true, "separator"));
            // Mark read-only: a separator is not interactive.
            ui.ctx().accesskit_node_builder(id, |node| {
                node.set_read_only();
            });
        }

        part(ui, "line", &response);
        ui.painter().rect_filled(rect, 0.0, color32(color));
    }
}
