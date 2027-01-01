#[rustfmt::skip]
pub(crate) mod look;

use egui::{Id, Rect, Role, Sense, Ui, UiBuilder, Vec2, WidgetInfo, pos2, vec2};

use crate::shared::look::{IconOption, States};
use crate::shared::{
    ButtonRoom, ButtonWidth, CutText, FieldScope, PressOptions, PressScale, Surface, cut_text, fading, moved,
    name_of, part, pressable_as, spinner_ring, take_room,
};
use crate::theme::{Theme, color32, paint_icon, report};
use look::{ButtonAnswer, ButtonEvent, ButtonSize, ButtonVariant};

/// Starts an action, as in `Button::new("Add command").show(ui).pressed()`.
///
/// It is as wide as its content and at most as wide as its parent. A label that does not fit ends with an
/// ellipsis, and a screen reader still gets all of it.
#[derive(Clone, Debug)]
pub struct Button<'a> {
    label: String,
    accessible_name: Option<String>,
    variant: ButtonVariant,
    size: ButtonSize,
    icon: Option<IconOption<'a>>,
    icon_end: Option<IconOption<'a>>,
    loading: bool,
    disabled: bool,
    id: Option<Id>,
}

impl<'a> Button<'a> {
    /// `label` is the visible text. In the icon sizes it is not drawn, and a screen reader gets it.
    #[must_use]
    pub fn new(label: impl Into<String>) -> Self {
        Self {
            label: label.into(),
            accessible_name: None,
            variant: ButtonVariant::default(),
            size: ButtonSize::default(),
            icon: None,
            icon_end: None,
            loading: false,
            disabled: false,
            id: None,
        }
    }

    /// Announced instead of the label. It contains the label.
    #[must_use]
    pub fn accessible_name(mut self, name: impl Into<String>) -> Self {
        self.accessible_name = Some(name.into());
        self
    }

    #[must_use]
    pub fn variant(mut self, variant: ButtonVariant) -> Self {
        self.variant = variant;
        self
    }

    #[must_use]
    pub fn size(mut self, size: ButtonSize) -> Self {
        self.size = size;
        self
    }

    /// Before the label, in its colour. The icon sizes need one.
    #[must_use]
    pub fn icon(mut self, icon: impl Into<IconOption<'a>>) -> Self {
        self.icon = Some(icon.into());
        self
    }

    /// After the label, in its colour.
    #[must_use]
    pub fn icon_end(mut self, icon: impl Into<IconOption<'a>>) -> Self {
        self.icon_end = Some(icon.into());
        self
    }

    /// While it loads, it keeps the focus and does nothing.
    #[must_use]
    pub fn loading(mut self, loading: bool) -> Self {
        self.loading = loading;
        self
    }

    #[must_use]
    pub fn disabled(mut self, disabled: bool) -> Self {
        self.disabled = disabled;
        self
    }

    /// Its id in egui, such as for a Label that names it. Without one, its place in the window gives it. Buttons of a
    /// list whose labels differ only in a number, such as "Delete 1" and "Delete 2", need one: a press that is held on
    /// the first would else go to the second when that comes to its place.
    #[must_use]
    pub fn id(mut self, id: Id) -> Self {
        self.id = Some(id);
        self
    }

    pub fn show(self, ui: &mut Ui) -> ButtonAnswer {
        let Self { variant, size, .. } = self;
        let theme = Theme::of(ui.ctx());
        let field = FieldScope::of(ui);
        let id = self.id.unwrap_or_else(|| ui.next_auto_id());
        // The icon sizes have no text style, because they draw no label.
        let style = look::label_text(size);
        if style.is_none() && self.icon.is_none() {
            let place = format!("Button \"{}\"", self.label);
            let message = format!("the size {} shows only an icon, and there is none.", size.name());
            report(ui.ctx(), &place, &message);
        }

        let gap = look::control_gap(size);
        let side = look::icon_size(size);
        let ring_side = look::spinner_size(size);
        // How much of the Spinner is there, from none to all of it.
        let share = look::SPINNER_WIDTH_MOTION.between(ui.ctx(), id.with("spinner width"), self.loading);
        let share = share.max(0.0);
        let ring_scale = look::SPINNER_SCALE_MOTION.between(ui.ctx(), id.with("spinner scale"), self.loading);
        // Without a label, the Spinner takes the place of the icon and pushes it out.
        let icon_share = if style.is_some() {
            1.0
        } else {
            (1.0 - share).max(0.0)
        };
        let start = share * (ring_side + gap)
            + if self.icon.is_some() {
                icon_share * (side + gap)
            } else {
                0.0
            };
        let icon_end = self.icon_end.as_ref().filter(|_| style.is_some());
        let end = if icon_end.is_some() { gap + side } else { 0.0 };

        let height = look::control_height(size);
        let around = 2.0 * look::control_padding_x(size) + start + end;
        let row = ButtonRoom::of(ui);
        let most = row.as_ref().map_or(f32::INFINITY, |row| row.most);
        let label_in = |room: f32| style.map(|style| cut_text(ui, &self.label, style, room - around));
        let label = label_in(ui.available_width().min(most));
        // Another Button may get its place in the row, or the place of the whole row.
        let name = match &row {
            Some(row) => self.id.is_none().then(|| Id::unique((&self.label, row.whose))),
            None => name_of(self.id, Some(&self.label), &field),
        };
        if let Some(row) = row {
            let width = |label: Option<CutText>| label.map_or(height, |label| around + label.width());
            let natural = width(label_in(f32::INFINITY));
            row.say(ButtonWidth {
                least: width(label_in(0.0)).min(natural),
                natural,
                now: width(label.clone()),
            });
        }
        let (content, room) = match &label {
            Some(label) => (
                start + label.width() + end,
                vec2(around + label.width(), height.max(label.height())),
            ),
            None => (start, Vec2::splat(height)),
        };
        let rect = take_room(ui, room);

        let options = PressOptions {
            disabled: self.disabled || field.disabled,
            busy: self.loading,
            scale: Some(PressScale {
                of: look::control_scale,
                motion: &look::CONTROL_SCALE_MOTION,
            }),
            ..PressOptions::new(look::press_area())
        };
        let press = pressable_as(ui, id, rect, options, name);
        let (response, states) = (press.response, press.states);
        let name = self.accessible_name.as_ref().unwrap_or(&self.label);
        response.widget_info(|| WidgetInfo::labeled(Role::Button, response.enabled(), name));
        if self.loading {
            ui.ctx().accesskit_node_builder(id, |node| node.set_busy());
        }
        field.announce(ui, id);

        // A Field dims all that stands in it, and so does a piece of the window that egui disables.
        let dims = self.disabled && !field.disabled && ui.is_enabled();
        moved(ui, rect, Vec2::ZERO, press.scale, |ui| {
            part(ui, "control", &response);
            let surface = Surface {
                radius: look::control_radius(),
                fill: look::control_fill(&theme.colors, variant, states),
                fill_motion: Some(&look::CONTROL_FILL_MOTION),
                line: look::control_line(&theme.colors, variant),
                line_motion: None,
                line_width: look::control_line_width(),
                ring: look::control_ring(&theme.colors, states),
                ring_width: look::control_ring_width(),
                ring_gap: look::control_ring_gap(),
                opacity: look::control_opacity(States {
                    disabled: dims,
                    ..states
                }),
            };
            let surface = surface.dimmed_with(ui, field.disabled);
            surface.paint(ui, id, rect);

            let own = look::label_color(&theme.colors, variant, states);
            let own = fading(ui, id.with("label color"), own);
            let color = surface.over(ui, own);
            let draw_icon = |ui: &mut Ui, icon: &IconOption<'_>, place: Rect| match icon {
                IconOption::Kit(icon) => paint_icon(ui, *icon, place, color),
                IconOption::Own(draw) => {
                    // It may have colours that nobody here knows.
                    ui.multiply_opacity(surface.opacity);
                    draw(ui, place, color32(own));
                }
            };
            let mut left = rect.center().x - content / 2.0;
            if share > 0.0 {
                let slot = Slot::new(rect, left, ring_side, share);
                slot.show(ui, "spinner", id.with("spinner"), |ui, place| {
                    let ring = Rect::from_center_size(place.center(), place.size() * ring_scale);
                    spinner_ring(ui, ring, color);
                });
                left += share * (ring_side + gap);
            }
            if let Some(icon) = &self.icon
                && icon_share > 0.0
            {
                let slot = Slot::new(rect, left, side, icon_share);
                slot.show(ui, "icon", id.with("icon"), |ui, place| {
                    draw_icon(ui, icon, place);
                });
                left += icon_share * (side + gap);
            }
            if let Some(mut label) = label {
                if look::label_underline(variant, states) {
                    label = label.underlined(look::control_line_width());
                }
                let place = label.paint(ui, &response, left, color);
                mark(ui, "label", id.with("label"), place);
                left = place.right() + gap;
            }
            if let Some(icon) = icon_end {
                let slot = Slot::new(rect, left, side, 1.0);
                slot.show(ui, "icon", id.with("icon end"), |ui, place| {
                    draw_icon(ui, icon, place);
                });
            }
        });

        let mut answer = ButtonAnswer::new(response);
        if press.fires {
            answer.events.push(ButtonEvent::Press);
        }
        answer
    }
}

/// Marks a part that is only drawn.
fn mark(ui: &Ui, name: &str, id: Id, place: Rect) {
    part(ui, name, &ui.interact(place, id, Sense::empty()));
}

/// The place of an icon or the Spinner, of which only a share may be there. The rest of it is cut off.
struct Slot {
    place: Rect,
    seen: Rect,
}

impl Slot {
    /// From `left` on, in the middle of the height of `control`.
    fn new(control: Rect, left: f32, side: f32, share: f32) -> Self {
        let corner = pos2(left, control.center().y - side / 2.0);
        Self {
            place: Rect::from_min_size(corner, Vec2::splat(side)),
            seen: Rect::from_min_size(corner, vec2(side * share.min(1.0), side)),
        }
    }

    fn show(self, ui: &mut Ui, name: &str, id: Id, draw: impl FnOnce(&mut Ui, Rect)) {
        let mut slot = ui.new_child(UiBuilder::new().max_rect(self.place));
        if self.seen != self.place {
            slot.shrink_clip_rect(self.seen);
        }
        mark(&slot, name, id, self.seen);
        draw(&mut slot, self.place);
    }
}
