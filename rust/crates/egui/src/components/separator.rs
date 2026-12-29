#[rustfmt::skip]
pub(crate) mod look;

use egui::accesskit::Orientation;
use egui::{CornerRadius, Rect, Role, Sense, Ui, WidgetInfo, vec2};

use crate::shared::{part, row_height, take_room};
use crate::theme::{Theme, color32};
use look::SeparatorOrientation;

/// A line between two things, as in `Separator::new().show(ui)`.
///
/// A horizontal one is as wide as its parent. A vertical one stands in a row, such as `ui.horizontal(…)`, and is
/// as high as that.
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

    /// A decorative one is hidden from screen readers.
    #[must_use]
    pub fn decorative(mut self, decorative: bool) -> Self {
        self.decorative = decorative;
        self
    }

    pub fn show(self, ui: &mut Ui) {
        let theme = Theme::of(ui.ctx());
        let id = ui.next_auto_id();
        let width = look::line_width(self.orientation);
        let height = look::line_height(self.orientation);
        let place = match (width, height) {
            // It takes no height, or it would hold open the row that it is as high as.
            (Some(width), _) if ui.layout().is_horizontal() => {
                let taken = take_room(ui, vec2(width, 0.0));
                Rect::from_x_y_ranges(taken.x_range(), row_height(ui))
            }
            (width, height) => {
                let room = ui.available_size_before_wrap();
                take_room(ui, vec2(width.unwrap_or(room.x), height.unwrap_or(room.y)))
            }
        };

        let response = ui.interact(place, id, Sense::empty());
        if !self.decorative {
            response.widget_info(|| WidgetInfo::new(Role::Splitter));
            ui.ctx().accesskit_node_builder(id, |node| {
                // Else it would be a control that the user can move, and needs a name.
                node.set_read_only();
                node.set_orientation(match self.orientation {
                    SeparatorOrientation::Horizontal => Orientation::Horizontal,
                    SeparatorOrientation::Vertical => Orientation::Vertical,
                });
            });
        }
        part(ui, "line", &response);
        let color = color32(look::line_fill(&theme.colors));
        ui.painter().rect_filled(place, CornerRadius::ZERO, color);
    }
}
