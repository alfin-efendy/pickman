#[rustfmt::skip]
pub(crate) mod look;

use egui::{
    CornerRadius, Id, Key, Rect, Role, Sense, Stroke, StrokeKind, Ui, UiBuilder, Vec2, WidgetInfo,
    pos2, vec2,
};
use egui::style::ScrollAnimation;
use pickman_behavior::group::{self, GroupKey, GroupOptions};

use crate::shared::look::{Choices, IconOption, States};
use crate::shared::{FieldScope, PressOptions, cut_text, fading, part, pressable, take_room};
use crate::theme::{Theme, color32, paint_icon};
use look::{ToggleGroupAnswer, ToggleGroupEvent, ToggleGroupItem, ToggleGroupValue};

/// A row of options that share one pill.
///
/// For a single choice:
/// ```ignore
/// let mut value = Some("light".to_string());
/// ToggleGroup::new(items, &mut value).label("Theme").show(ui);
/// ```
///
/// For multiple choices:
/// ```ignore
/// let mut values = vec!["bold".to_string()];
/// ToggleGroup::multiple(items, &mut values).label("Format").show(ui);
/// ```
pub struct ToggleGroup<'a> {
    label: Option<String>,
    items: Vec<ToggleGroupItem<'a>>,
    value: ToggleGroupValue<'a>,
    stretch: bool,
    disabled: bool,
    id: Option<Id>,
}

impl<'a> ToggleGroup<'a> {
    /// One choice or none.
    #[must_use]
    pub fn new(items: Vec<ToggleGroupItem<'a>>, value: &'a mut Option<String>) -> Self {
        Self {
            label: None,
            items,
            value: ToggleGroupValue::One(value),
            stretch: false,
            disabled: false,
            id: None,
        }
    }

    /// Several choices.
    #[must_use]
    pub fn multiple(items: Vec<ToggleGroupItem<'a>>, value: &'a mut Vec<String>) -> Self {
        Self {
            label: None,
            items,
            value: ToggleGroupValue::Several(value),
            stretch: false,
            disabled: false,
            id: None,
        }
    }

    /// The group's name, announced only.
    #[must_use]
    pub fn label(mut self, label: impl Into<String>) -> Self {
        self.label = Some(label.into());
        self
    }

    /// Takes the whole width, all items equally wide.
    #[must_use]
    pub fn stretch(mut self, stretch: bool) -> Self {
        self.stretch = stretch;
        self
    }

    #[must_use]
    pub fn disabled(mut self, disabled: bool) -> Self {
        self.disabled = disabled;
        self
    }

    /// Its id in egui. Without one, its place in the window gives it.
    #[must_use]
    pub fn id(mut self, id: Id) -> Self {
        self.id = Some(id);
        self
    }

    pub fn show(mut self, ui: &mut Ui) -> ToggleGroupAnswer {
        let theme = Theme::of(ui.ctx());
        let field = FieldScope::of(ui);
        let id = self.id.unwrap_or_else(|| ui.next_auto_id());
        let is_multiple = matches!(self.value, ToggleGroupValue::Several(_));
        let all_disabled = self.disabled || field.disabled;

        // Snapshot which items are selected before we may mutate the value.
        let selected: Vec<bool> = self
            .items
            .iter()
            .map(|item| match &self.value {
                ToggleGroupValue::One(value) => value.as_deref() == Some(item.value.as_str()),
                ToggleGroupValue::Several(values) => values.contains(&item.value),
            })
            .collect();

        // Measure items.
        let n = self.items.len();
        let item_height = look::item_height();
        let item_px = look::item_padding_x();
        let item_gap = look::item_gap();
        let icon_side = look::icon_size();
        let style = look::item_text();

        let pad_x = look::list_padding_x();
        let pad_y = look::list_padding_y();
        let list_gap = look::list_gap();

        // Measure each item's natural width.
        let item_widths: Vec<f32> = self
            .items
            .iter()
            .map(|item| {
                let text_width = if item.label_hidden {
                    0.0
                } else {
                    let text = cut_text(ui, &item.label, style, f32::MAX);
                    text.width()
                };
                let icon_width = if item.icon.is_some() {
                    icon_side + if !item.label_hidden { item_gap } else { 0.0 }
                } else {
                    0.0
                };
                let min_w = look::item_min_width(item.label_hidden);
                (2.0 * item_px + icon_width + text_width).max(min_w.unwrap_or(0.0))
            })
            .collect();

        // Total width with stretch or natural.
        let inner_width: f32 = if n > 0 {
            item_widths.iter().sum::<f32>() + list_gap * (n as f32 - 1.0)
        } else {
            0.0
        };
        let natural_width = 2.0 * pad_x + inner_width;
        let list_width = if self.stretch {
            ui.available_width().max(natural_width)
        } else {
            natural_width
        };
        let list_height = 2.0 * pad_y + item_height;

        // Stretch: all items get equal width.
        let stretched_width = if self.stretch && n > 0 {
            (list_width - 2.0 * pad_x - list_gap * (n as f32 - 1.0)) / n as f32
        } else {
            0.0
        };

        let item_w = |i: usize| {
            if self.stretch {
                stretched_width
            } else {
                item_widths[i]
            }
        };

        let list_rect = take_room(ui, vec2(list_width, list_height));

        // Draw list background.
        let list_response = ui.interact(list_rect, id, Sense::empty());
        part(ui, "list", &list_response);
        {
            let fill = look::list_fill(&theme.colors);
            let fill = fading(ui, id.with("list fill"), fill);
            let radius = CornerRadius::from(look::list_radius());
            ui.painter().rect_filled(list_rect, radius, color32(fill));
        }

        // Announce the group.
        let role = if is_multiple {
            Role::Group
        } else {
            Role::RadioGroup
        };
        list_response.widget_info(|| {
            let mut info = WidgetInfo::new(role);
            if let Some(label) = &self.label {
                info.label = Some(label.clone());
            }
            if all_disabled {
                info.enabled = false;
            }
            info
        });
        field.announce(ui, id);

        // Work out the positions of each item.
        let mut item_lefts = Vec::with_capacity(n);
        let mut left = list_rect.left() + pad_x;
        for i in 0..n {
            item_lefts.push(left);
            left += item_w(i) + list_gap;
        }

        // Draw pills behind selected items.
        if !is_multiple {
            let selected_index = selected.iter().position(|s| *s);
            if let Some(si) = selected_index {
                let target_x = item_lefts[si];
                let target_w = item_w(si);

                let pill_x = look::PILL_X_MOTION.toward(ui.ctx(), id.with("pill x"), target_x);
                let pill_w = look::PILL_X_MOTION.toward(ui.ctx(), id.with("pill w"), target_w);

                let pill_rect = Rect::from_min_size(
                    pos2(pill_x, list_rect.top() + pad_y),
                    vec2(pill_w, item_height),
                );
                let pill_response = ui.interact(pill_rect, id.with("pill"), Sense::empty());
                part(ui, "pill", &pill_response);

                let fill = fading(ui, id.with("pill fill"), look::pill_fill(&theme.colors));
                let line_color = fading(ui, id.with("pill line"), look::pill_line(&theme.colors));
                let radius = CornerRadius::from(look::pill_radius());
                ui.painter().rect_filled(pill_rect, radius, color32(fill));
                let line = Stroke::new(look::pill_line_width(), color32(line_color));
                ui.painter()
                    .rect_stroke(pill_rect, radius, line, StrokeKind::Inside);
            }
        } else {
            for (i, is_sel) in selected.iter().enumerate() {
                let pill_opacity =
                    look::PILL_OPACITY_MOTION.between(ui.ctx(), id.with(("pill opacity", i)), *is_sel);
                if pill_opacity > 0.0 {
                    let w = item_w(i);
                    let pill_rect = Rect::from_min_size(
                        pos2(item_lefts[i], list_rect.top() + pad_y),
                        vec2(w, item_height),
                    );
                    let fill = fading(ui, id.with(("pill fill", i)), look::pill_fill(&theme.colors));
                    let line_color = fading(ui, id.with(("pill line", i)), look::pill_line(&theme.colors));
                    let radius = CornerRadius::from(look::pill_radius());
                    ui.painter().rect_filled(
                        pill_rect,
                        radius,
                        color32(pickman_tokens::Color {
                            a: (f32::from(fill.a) * pill_opacity).round() as u8,
                            ..fill
                        }),
                    );
                    let line = Stroke::new(
                        look::pill_line_width(),
                        color32(pickman_tokens::Color {
                            a: (f32::from(line_color.a) * pill_opacity).round() as u8,
                            ..line_color
                        }),
                    );
                    ui.painter()
                        .rect_stroke(pill_rect, radius, line, StrokeKind::Inside);
                }
            }
        }

        // Find which item is focused, for keyboard navigation.
        let focused_item = ui.memory(|memory| {
            let focused = memory.focused()?;
            (0..n).find(|i| focused == id.with(("item", *i)))
        });

        // Handle keyboard navigation.
        let arrow_key = focused_item.and_then(|_| {
            ui.ctx().input(|input| {
                for event in &input.events {
                    if let egui::Event::Key {
                        key,
                        pressed: true,
                        repeat: false,
                        modifiers,
                        ..
                    } = event
                        && modifiers.is_none()
                    {
                        match key {
                            Key::ArrowRight => return Some(GroupKey::Next),
                            Key::ArrowLeft => return Some(GroupKey::Previous),
                            Key::Home => return Some(GroupKey::First),
                            Key::End => return Some(GroupKey::Last),
                            _ => {}
                        }
                    }
                }
                None
            })
        });

        let disabled_flags: Vec<bool> = self
            .items
            .iter()
            .map(|item| item.disabled || all_disabled)
            .collect();

        // Draw items and collect presses.
        let mut fired_index: Option<usize> = None;

        for (i, item) in self.items.iter().enumerate() {
            let item_id = id.with(("item", i));
            let is_sel = selected[i];
            let w = item_w(i);
            let item_rect =
                Rect::from_min_size(pos2(item_lefts[i], list_rect.top() + pad_y), vec2(w, item_height));

            let item_disabled = item.disabled || all_disabled;
            let options = PressOptions {
                disabled: item_disabled,
                ..PressOptions::new(look::press_area())
            };
            let press = pressable(ui, item_id, item_rect, options);
            let states = press.states;

            let choices = Choices {
                selected: is_sel,
                ..Choices::default()
            };

            // Announce the item.
            let item_role = if is_multiple {
                Role::Button
            } else {
                Role::RadioButton
            };
            press.response.widget_info(|| {
                let mut info = WidgetInfo::labeled(item_role, press.response.enabled(), &item.label);
                if is_multiple {
                    if is_sel {
                        info.selected = Some(true);
                    }
                } else {
                    info.selected = Some(is_sel);
                }
                info
            });

            // Mark part.
            let part_name = format!("item/{}", item.value);
            part(ui, &part_name, &press.response);

            // Opacity for disabled items.
            let dims = item.disabled && !all_disabled;
            let _item_opacity = look::item_opacity(States {
                disabled: dims,
                ..states
            });

            // Draw item content.
            let own = look::item_color(&theme.colors, choices, states);
            let own = fading(ui, item_id.with("color"), own);
            let color = own;

            let mut content_left = item_rect.left() + item_px;
            if let Some(icon) = &item.icon {
                let corner = pos2(content_left, item_rect.center().y - icon_side / 2.0);
                let place = Rect::from_min_size(corner, Vec2::splat(icon_side));
                let mut slot = ui.new_child(UiBuilder::new().max_rect(place));
                if dims {
                    slot.multiply_opacity(_item_opacity);
                }
                match icon {
                    IconOption::Kit(icon) => paint_icon(&slot, *icon, place, color),
                    IconOption::Own(draw) => draw(&mut slot, place, color32(own)),
                }
                content_left += icon_side + if !item.label_hidden { item_gap } else { 0.0 };
            }
            if !item.label_hidden {
                let max_text_w = item_rect.right() - item_px - content_left;
                let label = cut_text(ui, &item.label, style, max_text_w);
                let mut slot = ui.new_child(UiBuilder::new().max_rect(item_rect));
                if dims {
                    slot.multiply_opacity(_item_opacity);
                }
                label.paint(&slot, &press.response, content_left, color);
            }

            if press.fires {
                fired_index = Some(i);
            }
        }

        // Handle navigation key: move focus, and for single-select also choose.
        if let Some(group_key) = arrow_key
            && let Some(next) =
                group::next_in_group(n, focused_item, group_key, &disabled_flags, GroupOptions::default())
        {
            let next_id = id.with(("item", next));
            ui.memory_mut(|memory| memory.request_focus(next_id));
            // For single-select, arrow also chooses.
            if !is_multiple {
                fired_index = Some(next);
            }
        }

        // Handle the fired item.
        let mut answer = ToggleGroupAnswer::new(list_response);
        if let Some(i) = fired_index {
            let item_value = &self.items[i].value;
            match &mut self.value {
                ToggleGroupValue::One(value) => {
                    if value.as_deref() != Some(item_value.as_str()) {
                        **value = Some(item_value.clone());
                        answer
                            .events
                            .push(ToggleGroupEvent::ValueChange(Some(item_value.clone())));
                    }
                }
                ToggleGroupValue::Several(values) => {
                    if let Some(pos) = values.iter().position(|v| v == item_value) {
                        values.remove(pos);
                    } else {
                        // Add in the order of items.
                        let order: Vec<_> = self.items.iter().map(|it| &it.value).collect();
                        let insert_at = values
                            .iter()
                            .position(|v| {
                                let vi = order.iter().position(|o| *o == v).unwrap_or(usize::MAX);
                                let ii = order.iter().position(|o| *o == item_value).unwrap_or(usize::MAX);
                                vi > ii
                            })
                            .unwrap_or(values.len());
                        values.insert(insert_at, item_value.clone());
                    }
                    answer
                        .events
                        .push(ToggleGroupEvent::ValuesChange(values.clone()));
                }
            }
        }

        // Scroll focused item into view.
        if let Some(fi) = focused_item {
            let w = item_w(fi);
            let item_rect = Rect::from_min_size(
                pos2(item_lefts[fi], list_rect.top() + pad_y),
                vec2(w, item_height),
            );
            let shown = item_rect.expand(theme.space.s4);
            ui.scroll_to_rect_animation(shown, None, ScrollAnimation::none());
        }

        answer
    }
}
