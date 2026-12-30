#[rustfmt::skip]
pub(crate) mod look;

use egui::{Id, Rect, Role, Ui, UiBuilder, Vec2, WidgetInfo, accesskit, pos2, vec2};

use crate::shared::look::{IconOption, States};
use crate::shared::{
    FieldScope, PressOptions, PressScale, Surface, cut_text, mark, moved, name_of, part, pressable_as,
    take_room,
};
use crate::theme::{Theme, color32, paint_icon, report};
use look::{ToggleAnswer, ToggleEvent, ToggleSize, ToggleVariant};

/// A button that stays on or off, as in `Toggle::new("Bold", &mut pressed).show(ui)`.
///
/// It is as wide as its content and at most as wide as its parent. A label that does not fit ends
/// with an ellipsis, and a screen reader still gets all of it.
#[derive(Debug)]
pub struct Toggle<'a> {
    label: String,
    pressed: &'a mut bool,
    label_hidden: bool,
    variant: ToggleVariant,
    size: ToggleSize,
    icon: Option<IconOption<'a>>,
    disabled: bool,
    id: Option<Id>,
}

impl<'a> Toggle<'a> {
    /// `label` is the visible text. With `label_hidden` it is announced only.
    #[must_use]
    pub fn new(label: impl Into<String>, pressed: &'a mut bool) -> Self {
        Self {
            label: label.into(),
            pressed,
            label_hidden: false,
            variant: ToggleVariant::default(),
            size: ToggleSize::default(),
            icon: None,
            disabled: false,
            id: None,
        }
    }

    /// Shows only the icon; the control is then as wide as it is high. Without an `icon`,
    /// development builds report it.
    #[must_use]
    pub fn label_hidden(mut self, label_hidden: bool) -> Self {
        self.label_hidden = label_hidden;
        self
    }

    #[must_use]
    pub fn variant(mut self, variant: ToggleVariant) -> Self {
        self.variant = variant;
        self
    }

    #[must_use]
    pub fn size(mut self, size: ToggleSize) -> Self {
        self.size = size;
        self
    }

    /// Before the label, in its colour.
    #[must_use]
    pub fn icon(mut self, icon: impl Into<IconOption<'a>>) -> Self {
        self.icon = Some(icon.into());
        self
    }

    #[must_use]
    pub fn disabled(mut self, disabled: bool) -> Self {
        self.disabled = disabled;
        self
    }

    /// Its id in egui, such as for a Label that names it. Without one, its place in the window
    /// gives it.
    #[must_use]
    pub fn id(mut self, id: Id) -> Self {
        self.id = Some(id);
        self
    }

    pub fn show(self, ui: &mut Ui) -> ToggleAnswer {
        let Self {
            variant,
            size,
            label_hidden,
            ..
        } = self;
        let theme = Theme::of(ui.ctx());
        let field = FieldScope::of(ui);
        let id = self.id.unwrap_or_else(|| ui.next_auto_id());

        if label_hidden && self.icon.is_none() {
            let place = format!("Toggle \"{}\"", self.label);
            let message = "labelHidden is true, and there is no icon.";
            report(ui.ctx(), &place, message);
        }

        let style = if label_hidden {
            None
        } else {
            Some(look::label_text(size))
        };
        let gap = look::control_gap(size);
        let side = look::icon_size(label_hidden, size);
        let start = if self.icon.is_some() {
            side + if style.is_some() { gap } else { 0.0 }
        } else {
            0.0
        };

        let height = look::control_height(size);
        let around = 2.0 * look::control_padding_x(label_hidden, size) + start;
        let label = style.map(|style| cut_text(ui, &self.label, style, ui.available_width() - around));
        let (content, room) = match &label {
            Some(label) => (
                start + label.width(),
                vec2(around + label.width(), height.max(label.height())),
            ),
            None => (start, Vec2::splat(height)),
        };
        let rect = take_room(ui, room);

        let options = PressOptions {
            disabled: self.disabled || field.disabled,
            scale: Some(PressScale {
                of: look::control_scale,
                motion: &look::CONTROL_SCALE_MOTION,
            }),
            ..PressOptions::new(look::press_area())
        };
        let name = name_of(self.id, Some(&self.label), &field);
        let press = pressable_as(ui, id, rect, options, name);
        let (mut response, states) = (press.response, press.states);
        if press.fires {
            *self.pressed = !*self.pressed;
            response.mark_changed();
        }
        let is_pressed = *self.pressed;
        let name = &self.label;
        response.widget_info(|| WidgetInfo::labeled(Role::Button, response.enabled(), name));
        ui.ctx().accesskit_node_builder(id, |node| {
            let toggled = if is_pressed {
                accesskit::Toggled::True
            } else {
                accesskit::Toggled::False
            };
            node.set_toggled(toggled);
        });
        field.announce(ui, id);

        let dims = self.disabled && !field.disabled && ui.is_enabled();
        moved(ui, rect, Vec2::ZERO, press.scale, |ui| {
            part(ui, "control", &response);
            let surface = Surface {
                radius: look::control_radius(),
                fill: look::control_fill(&theme.colors, is_pressed, variant, states),
                fill_motion: Some(&look::CONTROL_FILL_MOTION),
                line: look::control_line(&theme.colors, is_pressed, variant),
                line_motion: Some(&look::CONTROL_LINE_MOTION),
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

            let own = look::label_color(&theme.colors, is_pressed, variant, states);
            let own = look::LABEL_COLOR_MOTION.toward(ui.ctx(), id.with("label color"), own);
            let color = surface.over(ui, own);
            let draw_icon = |ui: &mut Ui, icon: &IconOption<'_>, place: Rect| match icon {
                IconOption::Kit(icon) => paint_icon(ui, *icon, place, color),
                IconOption::Own(draw) => {
                    ui.multiply_opacity(surface.opacity);
                    draw(ui, place, color32(own));
                }
            };
            let mut left = rect.center().x - content / 2.0;
            if let Some(icon) = &self.icon {
                let corner = pos2(left, rect.center().y - side / 2.0);
                let place = Rect::from_min_size(corner, Vec2::splat(side));
                let mut slot = ui.new_child(UiBuilder::new().max_rect(place));
                mark(&slot, "icon", id.with("icon"), place);
                draw_icon(&mut slot, icon, place);
                left += side + if style.is_some() { gap } else { 0.0 };
            }
            if let Some(label) = label {
                let place = label.paint(ui, &response, left, color);
                mark(ui, "label", id.with("label"), place);
            }
        });

        let mut answer = ToggleAnswer::new(response);
        if press.fires {
            answer.events.push(ToggleEvent::PressedChange(is_pressed));
        }
        answer
    }
}
