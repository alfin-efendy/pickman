#[rustfmt::skip]
pub(crate) mod look;

use egui::accesskit::Live;
use egui::{Id, Rect, Role, Sense, Ui, Vec2, WidgetInfo, pos2, vec2};

use crate::shared::look::{IconOption, Movement, Reduced, Timing};
use crate::shared::{Surface, cut_text, part, spinner_ring, take_room};
use crate::theme::{Loop, Theme, Transition, color32, looping, paint_icon};
use look::BadgeVariant;

/// A short status or a category, as in `Badge::new("New").variant(BadgeVariant::Primary).show(ui)`.
#[derive(Clone, Debug)]
pub struct Badge<'a> {
    label: String,
    variant: BadgeVariant,
    icon: Option<IconOption<'a>>,
    loading: bool,
    live: bool,
}

impl<'a> Badge<'a> {
    #[must_use]
    pub fn new(label: impl Into<String>) -> Self {
        Self {
            label: label.into(),
            variant: BadgeVariant::default(),
            icon: None,
            loading: false,
            live: false,
        }
    }

    #[must_use]
    pub fn variant(mut self, variant: BadgeVariant) -> Self {
        self.variant = variant;
        self
    }

    #[must_use]
    pub fn icon(mut self, icon: impl Into<IconOption<'a>>) -> Self {
        self.icon = Some(icon.into());
        self
    }

    /// While it loads, the badge pulses.
    #[must_use]
    pub fn loading(mut self, loading: bool) -> Self {
        self.loading = loading;
        self
    }

    /// With live the badge has the role status, so a new label is announced by itself.
    #[must_use]
    pub fn live(mut self, live: bool) -> Self {
        self.live = live;
        self
    }

    pub fn show(self, ui: &mut Ui) {
        let Self { variant, .. } = self;
        let theme = Theme::of(ui.ctx());
        let id = ui.next_auto_id();

        let height = look::badge_height();
        let padding_x = look::badge_padding_x();
        let gap = look::badge_gap();
        let icon_side = look::icon_size();
        let spinner_side = look::spinner_size();

        // The spinner takes the place of the icon while loading.
        let has_leading = self.icon.is_some() || self.loading;
        let leading_side = if self.loading { spinner_side } else { icon_side };
        let leading = if has_leading { leading_side + gap } else { 0.0 };

        let label = cut_text(
            ui,
            &self.label,
            look::label_text(),
            ui.available_width() - 2.0 * padding_x - leading,
        );
        let natural_width = 2.0 * padding_x + leading + label.width();

        // Animate badge width when the label changes.
        let width = look::BADGE_WIDTH_MOTION.toward(ui.ctx(), id.with("width"), natural_width);

        let room = vec2(width, height.max(label.height()));
        let rect = take_room(ui, room);

        // The badge itself is not interactive.
        let response = ui.interact(rect, id, Sense::empty());

        // AccessKit: role, name and live.
        if self.live {
            response.widget_info(|| WidgetInfo::labeled(Role::Status, true, &self.label));
            ui.ctx()
                .accesskit_node_builder(id, |node| node.set_live(Live::Polite));
        } else {
            response.widget_info(|| WidgetInfo::new(Role::GenericContainer));
        }
        if self.loading {
            ui.ctx().accesskit_node_builder(id, |node| node.set_busy());
        }

        // Opacity: pulse while loading.
        let opacity = if self.loading {
            looped(ui, id, &look::BADGE_OPACITY_MOTION)
        } else {
            1.0
        };

        part(ui, "badge", &response);
        let surface = Surface {
            radius: look::badge_radius(),
            fill: look::badge_fill(&theme.colors, variant),
            fill_motion: Some(&look::BADGE_FILL_MOTION),
            line: Some(look::badge_line(&theme.colors, variant)),
            line_width: look::badge_line_width(),
            opacity,
            ..Surface::default()
        };
        surface.paint(ui, id, rect);

        let own = look::label_color(&theme.colors, variant);
        let own = look::LABEL_COLOR_MOTION.toward(ui.ctx(), id.with("label color"), own);
        let color = surface.over(ui, own);

        let mut left = rect.left() + padding_x;

        if self.loading {
            let top = rect.center().y - spinner_side / 2.0;
            let spinner_rect = Rect::from_min_size(pos2(left, top), Vec2::splat(spinner_side));
            mark(ui, "spinner", id.with("spinner"), spinner_rect);
            spinner_ring(ui, spinner_rect, color);
            left += spinner_side + gap;
        } else if let Some(icon) = &self.icon {
            let top = rect.center().y - icon_side / 2.0;
            let icon_rect = Rect::from_min_size(pos2(left, top), Vec2::splat(icon_side));
            mark(ui, "icon", id.with("icon"), icon_rect);
            match icon {
                IconOption::Kit(icon) => paint_icon(ui, *icon, icon_rect, color),
                IconOption::Own(draw) => {
                    ui.multiply_opacity(surface.opacity);
                    draw(ui, icon_rect, color32(own));
                }
            }
            left += icon_side + gap;
        }

        let label_place = label.paint(ui, &response, left, color);
        mark(ui, "label", id.with("label"), label_place);
    }
}

/// Marks a part that is only drawn.
fn mark(ui: &Ui, name: &str, id: Id, place: Rect) {
    part(ui, name, &ui.interact(place, id, Sense::empty()));
}

/// Where a loop of the contract is in this frame.
fn looped(ui: &Ui, id: Id, movement: &Movement) -> f32 {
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
    looping(ui.ctx(), id.with("pulse"), values, duration, curve)
}
