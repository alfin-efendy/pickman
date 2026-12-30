#[rustfmt::skip]
pub(crate) mod look;

use egui::{CornerRadius, Id, Key, Rect, Role, Sense, Ui, Vec2, WidgetInfo, pos2, vec2};

use crate::shared::look::{Choices, States};
use crate::shared::{
    FieldScope, PressOptions, PressScale, Surface, fading, moved, name_of, part, pressable_as, take_room,
};
use crate::theme::{Theme, color32};
use look::{SwitchAnswer, SwitchEvent};

/// Turns one setting on or off at once, as in `Switch::new("Reduce motion", &mut reduce).show(ui)`.
#[derive(Debug)]
pub struct Switch<'a> {
    label: String,
    checked: &'a mut bool,
    disabled: bool,
    id: Option<Id>,
}

impl<'a> Switch<'a> {
    /// `label` is what a screen reader gets. The visible text stands beside the Switch.
    #[must_use]
    pub fn new(label: impl Into<String>, checked: &'a mut bool) -> Self {
        Self {
            label: label.into(),
            checked,
            disabled: false,
            id: None,
        }
    }

    #[must_use]
    pub fn disabled(mut self, disabled: bool) -> Self {
        self.disabled = disabled;
        self
    }

    /// Its id in egui, such as for a Label that names it. Without one, its place in the window gives it.
    #[must_use]
    pub fn id(mut self, id: Id) -> Self {
        self.id = Some(id);
        self
    }

    pub fn show(self, ui: &mut Ui) -> SwitchAnswer {
        let theme = Theme::of(ui.ctx());
        let field = FieldScope::of(ui);
        let id = self.id.unwrap_or_else(|| ui.next_auto_id());
        let rect = take_room(ui, vec2(look::track_width(), look::track_height()));
        let options = PressOptions {
            keys: &[Key::Space],
            disabled: self.disabled || field.disabled,
            scale: Some(PressScale {
                of: look::thumb_scale,
                motion: &look::THUMB_SCALE_MOTION,
            }),
            by_label: true,
            ..PressOptions::new(look::press_area())
        };
        let name = name_of(self.id, Some(&self.label), &field);
        let press = pressable_as(ui, id, rect, options, name);
        let (mut response, states) = (press.response, press.states);
        if press.fires {
            *self.checked = !*self.checked;
            response.mark_changed();
        }
        let checked = *self.checked;
        response.widget_info(|| {
            WidgetInfo::selected(Role::Switch, response.enabled(), checked, self.label.as_str())
        });
        field.announce(ui, id);

        let choices = Choices {
            checked,
            ..Choices::default()
        };
        // A Field dims all that stands in it, and so does a piece of the window that egui disables.
        let dims = self.disabled && !field.disabled && ui.is_enabled();
        moved(ui, rect, Vec2::ZERO, 1.0, |ui| {
            part(ui, "track", &response);
            let track = Surface {
                radius: look::track_radius(),
                fill: Some(look::track_fill(&theme.colors, choices)),
                fill_motion: Some(&look::TRACK_FILL_MOTION),
                line: look::track_line(&theme.colors, choices),
                line_motion: None,
                line_width: look::track_line_width(),
                ring: look::track_ring(&theme.colors, states),
                ring_width: look::track_ring_width(),
                ring_gap: look::track_ring_gap(),
                opacity: look::track_opacity(States {
                    disabled: dims,
                    ..states
                }),
            };
            let track = track.dimmed_with(ui, field.disabled);
            track.paint(ui, id, rect);

            let side = look::thumb_size();
            let start = pos2(
                rect.left() + look::track_padding_x(),
                rect.center().y - side / 2.0,
            );
            let place = |way: f32| Rect::from_min_size(start + vec2(way, 0.0), Vec2::splat(side));
            let way = look::THUMB_X_MOTION.between(ui.ctx(), id.with("thumb x"), checked);
            let end = look::THUMB_X_MOTION.end(checked);
            let thumb = id.with("thumb");
            part(ui, "thumb", &ui.interact(place(way), thumb, Sense::empty()));
            let fill = fading(ui, thumb.with("fill"), look::thumb_fill(&theme.colors, choices));
            let fill = color32(track.over(ui, fill));
            let radius = CornerRadius::from(look::thumb_radius());
            // It is drawn where it comes to rest, on whole pixels, and moved from there.
            moved(ui, place(end), vec2(way - end, 0.0), press.scale, |ui| {
                ui.painter().rect_filled(place(end), radius, fill);
            });
        });

        let mut answer = SwitchAnswer::new(response);
        if press.fires {
            answer.events.push(SwitchEvent::CheckedChange(checked));
        }
        answer
    }
}
