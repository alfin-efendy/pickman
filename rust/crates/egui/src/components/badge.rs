#[rustfmt::skip]
pub(crate) mod look;

use egui::accesskit::Live;
use egui::{Id, Rect, Role, Sense, Ui, UiBuilder, Vec2, WidgetInfo, pos2, vec2};

use crate::shared::look::{IconOption, Movement, Reduced, Timing};
use crate::shared::{
    ExchangeFades, ExchangeKey, Surface, cut_job, digits, exchange, following, mark, part, spinner_ring,
    take_room,
};
use crate::theme::{Loop, Theme, Transition, color32, looping, paint_icon};
use look::BadgeVariant;

/// A short status or a category, as in `Badge::new("New").variant(BadgeVariant::Primary).show(ui)`.
///
/// It is as wide as its content and at most as wide as its parent. A label that does not fit ends with an
/// ellipsis, and a screen reader still gets all of it.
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

    /// Before the label, in its colour.
    #[must_use]
    pub fn icon(mut self, icon: impl Into<IconOption<'a>>) -> Self {
        self.icon = Some(icon.into());
        self
    }

    /// Shows a Spinner in place of the icon.
    #[must_use]
    pub fn loading(mut self, loading: bool) -> Self {
        self.loading = loading;
        self
    }

    /// Has a screen reader say a new label by itself, for a Badge that shows the state of a connection.
    #[must_use]
    pub fn live(mut self, live: bool) -> Self {
        self.live = live;
        self
    }

    pub fn show(self, ui: &mut Ui) {
        let Self { variant, .. } = self;
        let theme = Theme::of(ui.ctx());
        let id = ui.next_auto_id();

        // The Spinner takes the place of the icon.
        let side = if self.loading {
            Some(look::spinner_size())
        } else {
            self.icon.as_ref().map(|_| look::icon_size())
        };
        let before = look::badge_padding_x() + side.map_or(0.0, |side| side + look::badge_gap());
        let around = before + look::badge_padding_x();
        let label = digits(ui, &self.label, look::label_text());
        let label = cut_job(ui, label, (ui.available_width() - around).max(0.0));
        let content = id.with(self.label.as_str());
        let cause = content.with(side.is_some());
        let width = around + label.width();
        let width = following(ui, id.with("width"), cause, width, &look::BADGE_WIDTH_MOTION);
        let height = look::badge_height().max(label.height());
        let place = take_room(ui, vec2(width.max(0.0), height));

        let response = ui.interact(place, id, Sense::empty());
        let role = if self.live { Role::Status } else { Role::Label };
        response.widget_info(|| WidgetInfo::labeled(role, ui.is_enabled(), &self.label));
        ui.ctx().accesskit_node_builder(id, |node| {
            if self.live {
                node.set_live(Live::Polite);
            }
            if self.loading {
                node.set_busy();
            }
        });
        part(ui, "badge", &response);

        let surface = Surface {
            radius: look::badge_radius(),
            fill: look::badge_fill(&theme.colors, variant),
            fill_motion: Some(&look::BADGE_FILL_MOTION),
            line: Some(look::badge_line(&theme.colors, variant)),
            line_motion: Some(&look::BADGE_LINE_MOTION),
            line_width: look::badge_line_width(),
            opacity: if self.loading { pulse(ui, id) } else { 1.0 },
            ..Surface::default()
        };
        surface.paint(ui, id, place);
        let own = look::label_color(&theme.colors, variant);
        let own = look::LABEL_COLOR_MOTION.toward(ui.ctx(), id.with("label color"), own);
        let color = surface.over(ui, own);

        // A label on its way in or out, or one that is wider than the Badge yet, is not seen outside of it.
        let mut inside = ui.new_child(UiBuilder::new().max_rect(place));
        inside.shrink_clip_rect(place);
        if let Some(side) = side {
            let corner = pos2(
                place.left() + look::badge_padding_x(),
                place.center().y - side / 2.0,
            );
            let square = Rect::from_min_size(corner, Vec2::splat(side));
            match &self.icon {
                _ if self.loading => {
                    mark(&inside, "spinner", id.with("spinner"), square);
                    spinner_ring(&inside, square, color);
                }
                Some(IconOption::Kit(icon)) => {
                    mark(&inside, "icon", id.with("icon"), square);
                    paint_icon(&inside, *icon, square, color);
                }
                Some(IconOption::Own(draw)) => {
                    mark(&inside, "icon", id.with("icon"), square);
                    let mut slot = inside.new_child(UiBuilder::new().max_rect(square));
                    // It may have colours that nobody here knows.
                    slot.multiply_opacity(surface.opacity);
                    draw(&mut slot, square, color32(own));
                }
                None => {}
            }
        }
        // Both labels pass in the place of the label. A Spinner or an icon that comes or goes moves it, and neither
        // of them lies over that.
        let from = pos2(place.left() + before, place.top());
        let to = place.right_bottom() - vec2(look::badge_padding_x(), 0.0);
        let room = Rect::from_min_max(from, to.max(from));
        let mut slot = inside.new_child(UiBuilder::new().max_rect(room));
        if label.width() > room.width() + 0.5 {
            // The Badge is still on its way to its width.
            slot.shrink_clip_rect(room);
        }
        let key = ExchangeKey {
            content,
            origin: from,
            leaves: &look::LABEL_Y_WHEN_THE_OLD_LABEL_LEAVES_MOTION,
            enters: &look::LABEL_Y_WHEN_THE_NEW_LABEL_ENTERS_MOTION,
            fades: Some(ExchangeFades {
                leaves: &look::LABEL_OPACITY_WHEN_THE_OLD_LABEL_LEAVES_MOTION,
                enters: &look::LABEL_OPACITY_WHEN_THE_NEW_LABEL_ENTERS_MOTION,
            }),
        };
        exchange(&mut slot, id, key, |ui| {
            let place = label.paint(ui, &response, from.x, color);
            mark(ui, "label", id.with("label"), place);
        });
    }
}

/// The opacity of a Badge that is loading, in this frame.
fn pulse(ui: &Ui, id: Id) -> f32 {
    let Movement {
        values,
        timing: Timing::Own(Transition::Timed { duration, curve }),
        reduced,
        ..
    } = look::BADGE_OPACITY_MOTION
    else {
        return 1.0;
    };
    let values = Loop {
        values,
        keep: reduced == Reduced::Keep,
    };
    looping(ui.ctx(), id.with("pulse"), values, duration, curve)
}
