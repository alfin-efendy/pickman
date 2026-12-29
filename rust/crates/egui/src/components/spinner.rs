#[rustfmt::skip]
pub(crate) mod look;

use egui::accesskit::Live;
use egui::{Rect, Response, Role, Sense, Stroke, Ui, Vec2, WidgetInfo, pos2};
use pickman_tokens::Color;

use crate::shared::look::{Movement, Reduced, Timing};
use crate::shared::part;
use crate::theme::{Loop, Theme, Transition, color32, looping};
use look::{SPINNER_OPACITY_MOTION, SPINNER_TURN_MOTION, SpinnerSize};

/// Shows that something takes time and cannot say how long, as in
/// `Spinner::new().label("Loading models").show(ui)`.
///
/// It takes the colour of the text around it, which is `override_text_color` of egui where the
/// application sets one, else `foreground` of the theme.
#[derive(Clone, Debug, Default)]
pub struct Spinner {
    size: SpinnerSize,
    label: Option<String>,
}

impl Spinner {
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    #[must_use]
    pub fn size(mut self, size: SpinnerSize) -> Self {
        self.size = size;
        self
    }

    /// What is announced. Without it, the word `loading` of the theme: "Loading".
    #[must_use]
    pub fn label(mut self, label: impl Into<String>) -> Self {
        self.label = Some(label.into());
        self
    }

    pub fn show(self, ui: &mut Ui) -> Response {
        let theme = Theme::of(ui.ctx());
        let side = Vec2::splat(look::spinner_size(self.size));
        let (rect, response) = ui.allocate_exact_size(side, Sense::empty());
        let label = self.label.unwrap_or_else(|| theme.words.loading.clone());
        response.widget_info(|| WidgetInfo::labeled(Role::Status, true, &label));
        ui.ctx()
            .accesskit_node_builder(response.id, |node| node.set_live(Live::Polite));
        part(ui, "spinner", &response);
        let color = ui.visuals().override_text_color;
        let color = color.map_or(theme.colors.foreground, |color| {
            let [r, g, b, a] = color.to_srgba_unmultiplied();
            Color::new(r, g, b, a)
        });
        Self::ring(ui, rect, color);
        response
    }

    /// The ring alone. A component that is busy draws it with `spinner_ring` of `shared`.
    pub(crate) fn ring(ui: &Ui, rect: Rect, color: Color) {
        let is_reduced = Theme::of(ui.ctx()).reduced;
        let (turn, opacity) = if is_reduced {
            (0.0, looped(ui, "pulse", &SPINNER_OPACITY_MOTION))
        } else {
            (looped(ui, "turn", &SPINNER_TURN_MOTION), 1.0)
        };
        let radius = rect.width().min(rect.height()) / 2.0;
        // From `from` on for `length` degrees, clockwise from the top.
        let arc = |from: f32, length: f32, width: f32, share: f32| {
            let steps = (length / 5.0) as usize;
            let points = (0..=steps).map(|step| {
                let angle = (turn + from + length * step as f32 / steps as f32).to_radians();
                let out = radius - width / 2.0;
                rect.center() + pos2(angle.sin(), -angle.cos()).to_vec2() * out
            });
            let a = (f32::from(color.a) * share * opacity).round() as u8;
            let line = Stroke::new(width, color32(Color { a, ..color }));
            ui.painter().line(points.collect(), line);
        };
        // The track leaves out the quarter of the arc, which would be darker on it once the colour is
        // see-through.
        arc(90.0, 270.0, look::track_line_width(), look::track_opacity());
        arc(0.0, 90.0, look::arc_line_width(), look::arc_opacity());
    }
}

/// Where a loop of the contract is in this frame.
fn looped(ui: &Ui, name: &str, movement: &Movement) -> f32 {
    let ends = [movement.from, movement.to].map(Option::unwrap_or_default);
    let values = if movement.values.is_empty() {
        &ends
    } else {
        movement.values
    };
    let Timing::Own(Transition::Timed { duration, curve }) = movement.timing else {
        return values[0];
    };
    let values = Loop {
        values,
        keep: movement.reduced == Reduced::Keep,
    };
    looping(
        ui.ctx(),
        ui.scope_id().with(("spinner", name)),
        values,
        duration,
        curve,
    )
}
