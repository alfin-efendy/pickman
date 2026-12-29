#[rustfmt::skip]
pub(crate) mod look;

use egui::{Id, Key, Rect, Role, Sense, Stroke, Ui, UiBuilder, Vec2, WidgetInfo, pos2, vec2};
use pickman_tokens::{Motion, Text};

use crate::shared::look::{Choices, States};
use crate::shared::{
    FieldScope, PressOptions, PressScale, Surface, fading, moved, part, pressable, take_room,
};
use crate::theme::{Theme, color32};
use look::{CheckboxAnswer, CheckboxEvent};

/// One choice that is on, off or mixed, as in
/// `Checkbox::new("Send me updates", &mut checked).show(ui)`.
///
/// The whole row is the press area: a click on the label checks the box too.
#[derive(Debug)]
pub struct Checkbox<'a> {
    label: String,
    checked: &'a mut bool,
    label_hidden: bool,
    description: Option<String>,
    mixed: Option<&'a mut bool>,
    invalid: bool,
    disabled: bool,
    id: Option<Id>,
}

impl<'a> Checkbox<'a> {
    /// `label` is the visible text beside the square. When `label_hidden` is set, it is announced only.
    #[must_use]
    pub fn new(label: impl Into<String>, checked: &'a mut bool) -> Self {
        Self {
            label: label.into(),
            checked,
            label_hidden: false,
            description: None,
            mixed: None,
            invalid: false,
            disabled: false,
            id: None,
        }
    }

    /// The label is announced only, not drawn.
    #[must_use]
    pub fn label_hidden(mut self, label_hidden: bool) -> Self {
        self.label_hidden = label_hidden;
        self
    }

    /// Under the label.
    #[must_use]
    pub fn description(mut self, description: impl Into<String>) -> Self {
        self.description = Some(description.into());
        self
    }

    /// Shows a line instead of the check. A press ends it and sets `checked` to yes:
    /// `onMixedChange` fires with no, then `onCheckedChange` with yes, unless `checked` was yes already.
    #[must_use]
    pub fn mixed(mut self, mixed: &'a mut bool) -> Self {
        self.mixed = Some(mixed);
        self
    }

    #[must_use]
    pub fn invalid(mut self, invalid: bool) -> Self {
        self.invalid = invalid;
        self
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

    pub fn show(mut self, ui: &mut Ui) -> CheckboxAnswer {
        let theme = Theme::of(ui.ctx());
        let field = FieldScope::of(ui);
        let id = self.id.unwrap_or_else(|| ui.next_auto_id());
        let all_disabled = self.disabled || field.disabled;
        let is_mixed = self.mixed.as_deref().copied().unwrap_or(false);
        let was_checked = *self.checked;
        let is_marked = was_checked || is_mixed;

        // Layout: square on the left, then texts beside it.
        let square_w = look::square_width();
        let square_h = look::square_height();
        let label_gap = look::label_gap();
        let label_style = look::label_text();
        let desc_style = look::description_text();
        let desc_gap = look::description_gap();

        // Measure texts.
        let available = ui.available_width();
        let text_left = square_w + label_gap;
        let text_width = (available - text_left).max(0.0);

        let label_format = theme.format(label_style, look::label_color(&theme.colors));
        let desc_format = theme.format(desc_style, look::description_color(&theme.colors));

        let label_galley = if self.label_hidden {
            None
        } else {
            let galley = ui.painter().layout(
                self.label.clone(),
                label_format.font_id.clone(),
                color32(look::label_color(&theme.colors)),
                text_width,
            );
            Some(galley)
        };
        let desc_galley = self.description.as_ref().map(|desc| {
            ui.painter().layout(
                desc.clone(),
                desc_format.font_id.clone(),
                color32(look::description_color(&theme.colors)),
                text_width,
            )
        });

        let label_h = label_galley.as_ref().map_or(0.0, |g| g.size().y);
        let desc_h = desc_galley.as_ref().map_or(0.0, |g| g.size().y);
        let texts_h = if label_galley.is_some() {
            label_h
                + if desc_galley.is_some() {
                    desc_gap + desc_h
                } else {
                    0.0
                }
        } else {
            0.0
        };
        let row_width = if label_galley.is_some() {
            let label_w = label_galley.as_ref().map_or(0.0, |g| g.size().x);
            text_left + label_w.max(desc_galley.as_ref().map_or(0.0, |g| g.size().x))
        } else {
            square_w
        };
        let row_height = square_h.max(texts_h);
        let rect = take_room(ui, vec2(row_width, row_height));

        // The press covers the whole row: label and description included.
        let options = PressOptions {
            keys: &[Key::Space],
            disabled: all_disabled,
            scale: Some(PressScale {
                of: look::square_scale,
                motion: &look::SQUARE_SCALE_MOTION,
            }),
            ..PressOptions::new(look::press_area())
        };
        let press = pressable(ui, id, rect, options);
        let (mut response, states) = (press.response, press.states);

        // Fire events.
        let mut events = Vec::new();
        if press.fires {
            if is_mixed {
                // End mixed.
                if let Some(mixed) = &mut self.mixed {
                    **mixed = false;
                }
                events.push(CheckboxEvent::MixedChange(false));
                if !was_checked {
                    *self.checked = true;
                    events.push(CheckboxEvent::CheckedChange(true));
                }
            } else {
                *self.checked = !was_checked;
                events.push(CheckboxEvent::CheckedChange(*self.checked));
            }
        }
        let now_checked = *self.checked;
        let now_mixed = self.mixed.as_deref().copied().unwrap_or(false);
        let now_marked = now_checked || now_mixed;

        // Announce.
        let checked_state = if now_mixed {
            egui::accesskit::Toggled::Mixed
        } else if now_checked {
            egui::accesskit::Toggled::True
        } else {
            egui::accesskit::Toggled::False
        };
        response.widget_info(|| {
            let mut info = WidgetInfo::labeled(Role::CheckBox, response.enabled(), &self.label);
            info.selected = Some(now_checked);
            info
        });
        ui.ctx().accesskit_node_builder(id, |node| {
            node.set_toggled(checked_state);
            if self.invalid {
                node.set_invalid(egui::accesskit::Invalid::True);
            }
        });
        field.announce(ui, id);

        if press.fires {
            response.mark_changed();
        }

        // Draw.
        let choices = Choices {
            checked: now_checked,
            mixed: now_mixed,
            ..Choices::default()
        };
        let error_states = States {
            error: self.invalid,
            ..states
        };
        // A Field dims all that stands in it, and so does a piece of the window that egui disables.
        let dims = self.disabled && !field.disabled && ui.is_enabled();

        // The square is centred on the first line of text, using the line height of the label style.
        let first_line_height = Text::BASE.label_line;
        let first_line_centre = if label_galley.is_some() {
            rect.top() + first_line_height / 2.0
        } else {
            rect.center().y
        };
        let square_rect = Rect::from_center_size(
            pos2(rect.left() + square_w / 2.0, first_line_centre),
            vec2(square_w, square_h),
        );

        moved(ui, square_rect, Vec2::ZERO, press.scale, |ui| {
            // The part carries the control's id for the focus and the press, but its rect is the square.
            let mut square_response = response.clone();
            square_response.rect = square_rect;
            part(ui, "square", &square_response);
            let surface = Surface {
                radius: look::square_radius(),
                fill: look::square_fill(&theme.colors, choices),
                fill_motion: None,
                line: Some(look::square_line(&theme.colors, choices, error_states)),
                line_width: look::square_line_width(),
                ring: look::square_ring(&theme.colors, states),
                ring_width: look::square_ring_width(),
                ring_gap: look::square_ring_gap(),
                opacity: look::square_opacity(States {
                    disabled: dims,
                    ..states
                }),
            };
            surface.paint(ui, id, square_rect);

            // Draw the mark (check or mixed line).
            if now_marked || is_marked {
                let mark_size = look::mark_size();
                let mark_color = look::mark_color(&theme.colors, choices);

                // Animate mark enter/leave.
                let mark_opacity = if now_marked {
                    look::MARK_OPACITY_WHEN_IT_ENTERS_MOTION.between(ui.ctx(), id.with("mark opacity"), true)
                } else {
                    look::MARK_OPACITY_WHEN_IT_LEAVES_MOTION.between(
                        ui.ctx(),
                        id.with("mark opacity leave"),
                        true,
                    )
                };
                let mark_scale = if now_marked {
                    look::MARK_SCALE_WHEN_IT_ENTERS_MOTION.between(ui.ctx(), id.with("mark scale"), true)
                } else {
                    look::MARK_SCALE_WHEN_IT_LEAVES_MOTION.between(
                        ui.ctx(),
                        id.with("mark scale leave"),
                        true,
                    )
                };

                if let Some(color) = mark_color {
                    let color = surface.over(ui, color);
                    let center = square_rect.center();
                    let half = mark_size / 2.0 * mark_scale;
                    let mark_rect = Rect::from_center_size(center, Vec2::splat(mark_size * mark_scale));

                    let mut child = ui.new_child(UiBuilder::new().max_rect(mark_rect));
                    child.multiply_opacity(mark_opacity);
                    let mark_id = id.with("mark");
                    let mark_response = child.interact(mark_rect, mark_id, Sense::empty());
                    part(&child, "mark", &mark_response);

                    let painter = child.painter();
                    let stroke = Stroke::new(1.75, color32(color));
                    if now_mixed && !now_checked {
                        // Mixed line: horizontal line of 8 long.
                        let left = center.x - 4.0 * mark_scale;
                        let right = center.x + 4.0 * mark_scale;
                        painter.line_segment([pos2(left, center.y), pos2(right, center.y)], stroke);
                    } else {
                        // Check mark: draw the check path with length animation.
                        // Delay the length by 40ms.
                        let elapsed = {
                            let key = id.with("mark length start");
                            let start: Option<f64> = ui.data(|data| data.get_temp(key));
                            let now = ui.input(|input| input.time);
                            match start {
                                Some(start) => ((now - start) * 1000.0) as f32,
                                None => {
                                    ui.data_mut(|data| data.insert_temp(key, now));
                                    0.0
                                }
                            }
                        };
                        let length_share = if elapsed < 40.0 {
                            0.0
                        } else {
                            let t =
                                ((elapsed - 40.0) / Motion::BASE.duration_d300.as_millis() as f32).min(1.0);
                            // The `out` curve.
                            pickman_behavior::curve::curve_at(Motion::BASE.curve_out, f64::from(t)) as f32
                        };

                        // Check path: M2.5 6.5 L5 9 L9.5 3.5 in a 12x12 viewbox.
                        // Scale to mark_size * mark_scale.
                        let scale = mark_size * mark_scale / 12.0;
                        let origin = pos2(center.x - half, center.y - half);
                        let p0 = pos2(origin.x + 2.5 * scale, origin.y + 6.5 * scale);
                        let p1 = pos2(origin.x + 5.0 * scale, origin.y + 9.0 * scale);
                        let p2 = pos2(origin.x + 9.5 * scale, origin.y + 3.5 * scale);

                        let seg1_len = p0.distance(p1);
                        let seg2_len = p1.distance(p2);
                        let total = seg1_len + seg2_len;
                        let drawn_len = total * length_share;

                        if drawn_len > 0.0 {
                            if drawn_len <= seg1_len {
                                let t = drawn_len / seg1_len;
                                let end = pos2(p0.x + (p1.x - p0.x) * t, p0.y + (p1.y - p0.y) * t);
                                painter.line_segment([p0, end], stroke);
                            } else {
                                painter.line_segment([p0, p1], stroke);
                                let t = (drawn_len - seg1_len) / seg2_len;
                                let end = pos2(p1.x + (p2.x - p1.x) * t, p1.y + (p2.y - p1.y) * t);
                                painter.line_segment([p1, end], stroke);
                            }
                        }
                    }
                }
            } else {
                // Reset the length start when the mark is gone.
                ui.data_mut(|data| data.remove::<f64>(id.with("mark length start")));
                // Drive mark-leave animations to their end.
                look::MARK_OPACITY_WHEN_IT_LEAVES_MOTION.between(
                    ui.ctx(),
                    id.with("mark opacity leave"),
                    false,
                );
                look::MARK_SCALE_WHEN_IT_LEAVES_MOTION.between(ui.ctx(), id.with("mark scale leave"), false);
            }
        });

        // Draw label and description.
        if let Some(label_galley) = label_galley {
            let label_x = rect.left() + text_left;
            let label_y = rect.top();
            let label_rect = Rect::from_min_size(pos2(label_x, label_y), label_galley.size());
            let label_id = id.with("label");
            let label_response = ui.interact(label_rect, label_id, Sense::empty());
            part(ui, "label", &label_response);
            let label_color = fading(ui, id.with("label color"), look::label_color(&theme.colors));
            if dims {
                let mut child = ui.new_child(UiBuilder::new().max_rect(label_rect));
                child.multiply_opacity(look::square_opacity(States {
                    disabled: true,
                    ..States::default()
                }));
                child
                    .painter()
                    .galley(label_rect.min, label_galley, color32(label_color));
            } else {
                ui.painter()
                    .galley(label_rect.min, label_galley, color32(label_color));
            }
        }

        if let Some(desc_galley) = desc_galley {
            let desc_x = rect.left() + text_left;
            let desc_y = rect.top() + label_h + desc_gap;
            let desc_rect = Rect::from_min_size(pos2(desc_x, desc_y), desc_galley.size());
            let desc_id = id.with("description");
            let desc_response = ui.interact(desc_rect, desc_id, Sense::empty());
            part(ui, "description", &desc_response);
            let desc_color = fading(ui, id.with("desc color"), look::description_color(&theme.colors));
            if dims {
                let mut child = ui.new_child(UiBuilder::new().max_rect(desc_rect));
                child.multiply_opacity(look::square_opacity(States {
                    disabled: true,
                    ..States::default()
                }));
                child
                    .painter()
                    .galley(desc_rect.min, desc_galley, color32(desc_color));
            } else {
                ui.painter()
                    .galley(desc_rect.min, desc_galley, color32(desc_color));
            }
        }

        let mut answer = CheckboxAnswer::new(response);
        answer.events = events;
        answer
    }
}
