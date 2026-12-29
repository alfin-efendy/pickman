#[rustfmt::skip]
pub(crate) mod look;

use egui::style::ScrollAnimation;
use egui::{CornerRadius, Id, Key, Rect, Role, Sense, Ui, UiBuilder, Vec2, WidgetInfo, pos2, vec2};
use pickman_behavior::group::{self, GroupKey, GroupOptions};

use crate::shared::look::{Choices, States};
use crate::shared::{
    FieldScope, PressOptions, PressScale, Surface, fading, moved, part, pressable, take_room,
};
use crate::theme::{Theme, color32};
use look::{RadioGroupAnswer, RadioGroupEvent, RadioGroupItem};

/// One choice of a few, all visible, as in
/// `RadioGroup::new(items, &mut value).label("Speed").show(ui)`.
pub struct RadioGroup<'a> {
    label: Option<String>,
    items: Vec<RadioGroupItem>,
    value: &'a mut Option<String>,
    invalid: bool,
    disabled: bool,
    id: Option<Id>,
}

impl<'a> RadioGroup<'a> {
    #[must_use]
    pub fn new(items: Vec<RadioGroupItem>, value: &'a mut Option<String>) -> Self {
        Self {
            label: None,
            items,
            value,
            invalid: false,
            disabled: false,
            id: None,
        }
    }

    /// The group's name, announced only when outside a Field.
    #[must_use]
    pub fn label(mut self, label: impl Into<String>) -> Self {
        self.label = Some(label.into());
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

    /// Its id in egui. Without one, its place in the window gives it.
    #[must_use]
    pub fn id(mut self, id: Id) -> Self {
        self.id = Some(id);
        self
    }

    pub fn show(self, ui: &mut Ui) -> RadioGroupAnswer {
        let theme = Theme::of(ui.ctx());
        let field = FieldScope::of(ui);
        let id = self.id.unwrap_or_else(|| ui.next_auto_id());
        let all_disabled = self.disabled || field.disabled;
        let n = self.items.len();

        let ring_w = look::ring_width();
        let ring_h = look::ring_height();
        let label_gap = look::label_gap();
        let list_gap = look::list_gap();
        let label_style = look::label_text();
        let desc_style = look::description_text();
        let desc_gap = look::description_gap();
        let dot_size = look::dot_size();

        let available = ui.available_width();
        let text_width = (available - ring_w - label_gap).max(0.0);

        // Measure each item.
        struct ItemLayout {
            label_galley: std::sync::Arc<egui::Galley>,
            desc_galley: Option<std::sync::Arc<egui::Galley>>,
            height: f32,
        }

        let label_format = theme.format(label_style, look::label_color(&theme.colors));
        let desc_format = theme.format(desc_style, look::description_color(&theme.colors));

        let layouts: Vec<ItemLayout> = self
            .items
            .iter()
            .map(|item| {
                let label_galley = ui.painter().layout(
                    item.label.clone(),
                    label_format.font_id.clone(),
                    color32(look::label_color(&theme.colors)),
                    text_width,
                );
                let desc_galley = item.description.as_ref().map(|desc| {
                    ui.painter().layout(
                        desc.clone(),
                        desc_format.font_id.clone(),
                        color32(look::description_color(&theme.colors)),
                        text_width,
                    )
                });
                let label_h = label_galley.size().y;
                let desc_h = desc_galley.as_ref().map_or(0.0, |g| g.size().y);
                let text_h = label_h
                    + if desc_galley.is_some() {
                        desc_gap + desc_h
                    } else {
                        0.0
                    };
                let height = ring_h.max(text_h);
                ItemLayout {
                    label_galley,
                    desc_galley,
                    height,
                }
            })
            .collect();

        let total_height: f32 = layouts.iter().map(|l| l.height).sum::<f32>()
            + if n > 1 { list_gap * (n as f32 - 1.0) } else { 0.0 };
        let list_rect = take_room(ui, vec2(available, total_height));

        // Announce the group.
        let list_response = ui.interact(list_rect, id, Sense::empty());
        part(ui, "list", &list_response);
        // Inside a field, the field's label takes over.
        let label = field.label.as_deref().or(self.label.as_deref());
        list_response.widget_info(|| {
            let mut info = WidgetInfo::new(Role::RadioGroup);
            if let Some(label) = label {
                info.label = Some(label.to_owned());
            }
            if all_disabled {
                info.enabled = false;
            }
            info
        });
        if self.invalid {
            ui.ctx().accesskit_node_builder(id, |node| {
                node.set_invalid(egui::accesskit::Invalid::True);
            });
        }
        field.announce(ui, id);

        // Apply list opacity for the whole group when disabled.
        let list_opacity = look::list_opacity(States {
            disabled: self.disabled && !field.disabled && ui.is_enabled(),
            ..States::default()
        });

        // Find focused item for keyboard navigation.
        let focused_item = ui.memory(|memory| {
            let focused = memory.focused()?;
            (0..n).find(|i| focused == id.with(("ring", *i)))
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
                            Key::ArrowDown | Key::ArrowRight => return Some(GroupKey::Next),
                            Key::ArrowUp | Key::ArrowLeft => return Some(GroupKey::Previous),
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

        // The dot glides from one ring to another.
        let selected_index = self
            .items
            .iter()
            .position(|item| self.value.as_deref() == Some(item.value.as_str()));

        // Draw items.
        let mut fired_index: Option<usize> = None;
        let mut top = list_rect.top();
        let mut ring_centres: Vec<(f32, f32)> = Vec::with_capacity(n);

        for (i, (item, layout)) in self.items.iter().zip(layouts.iter()).enumerate() {
            let item_id = id.with(("ring", i));
            let is_selected = selected_index == Some(i);
            let item_rect = Rect::from_min_size(
                pos2(list_rect.left(), top),
                vec2(list_rect.width(), layout.height),
            );

            let item_disabled = item.disabled || all_disabled;
            let options = PressOptions {
                keys: &[Key::Space],
                disabled: item_disabled,
                scale: Some(PressScale {
                    of: look::ring_scale,
                    motion: &look::RING_SCALE_MOTION,
                }),
                ..PressOptions::new(look::press_area())
            };
            let press = pressable(ui, item_id, item_rect, options);
            let item_states = press.states;

            // Announce the radio button.
            press.response.widget_info(|| {
                let mut info = WidgetInfo::labeled(Role::RadioButton, press.response.enabled(), &item.label);
                info.selected = Some(is_selected);
                info
            });

            // The ring is centred on the first line of text, using the line height of the label style.
            let first_line_height = pickman_tokens::Text::BASE.label_line;
            let first_line_centre = top + first_line_height / 2.0;
            let ring_rect = Rect::from_center_size(
                pos2(list_rect.left() + ring_w / 2.0, first_line_centre),
                vec2(ring_w, ring_h),
            );
            ring_centres.push((ring_rect.center().x, ring_rect.center().y));

            let part_name = format!("ring/{}", item.value);
            moved(ui, ring_rect, Vec2::ZERO, press.scale, |ui| {
                part(ui, &part_name, &press.response);
                let choices = Choices {
                    selected: is_selected,
                    ..Choices::default()
                };
                let error_states = States {
                    error: self.invalid,
                    ..item_states
                };
                let surface = Surface {
                    radius: look::ring_radius(),
                    fill: None,
                    fill_motion: None,
                    line: Some(look::ring_line(&theme.colors, choices, error_states)),
                    line_width: look::ring_line_width(),
                    ring: look::ring_ring(&theme.colors, item_states),
                    ring_width: look::ring_ring_width(),
                    ring_gap: look::ring_ring_gap(),
                    opacity: if list_opacity < 1.0 { list_opacity } else { 1.0 },
                };
                surface.paint(ui, item_id, ring_rect);
            });

            // Draw label.
            let label_x = list_rect.left() + ring_w + label_gap;
            let label_y = top;
            let label_rect = Rect::from_min_size(pos2(label_x, label_y), layout.label_galley.size());
            let label_id = item_id.with("label");
            let label_response = ui.interact(label_rect, label_id, Sense::empty());
            let label_part_name = format!("label/{}", item.value);
            part(ui, &label_part_name, &label_response);
            let label_color = fading(ui, item_id.with("label color"), look::label_color(&theme.colors));
            if list_opacity < 1.0 {
                let mut child = ui.new_child(UiBuilder::new().max_rect(label_rect));
                child.multiply_opacity(list_opacity);
                child
                    .painter()
                    .galley(label_rect.min, layout.label_galley.clone(), color32(label_color));
            } else {
                ui.painter()
                    .galley(label_rect.min, layout.label_galley.clone(), color32(label_color));
            }

            // Draw description.
            if let Some(desc_galley) = &layout.desc_galley {
                let desc_x = label_x;
                let desc_y = top + layout.label_galley.size().y + desc_gap;
                let desc_rect = Rect::from_min_size(pos2(desc_x, desc_y), desc_galley.size());
                let desc_id = item_id.with("description");
                let desc_response = ui.interact(desc_rect, desc_id, Sense::empty());
                let desc_part_name = format!("description/{}", item.value);
                part(ui, &desc_part_name, &desc_response);
                let desc_color = fading(
                    ui,
                    item_id.with("desc color"),
                    look::description_color(&theme.colors),
                );
                if list_opacity < 1.0 {
                    let mut child = ui.new_child(UiBuilder::new().max_rect(desc_rect));
                    child.multiply_opacity(list_opacity);
                    child
                        .painter()
                        .galley(desc_rect.min, desc_galley.clone(), color32(desc_color));
                } else {
                    ui.painter()
                        .galley(desc_rect.min, desc_galley.clone(), color32(desc_color));
                }
            }

            if press.fires {
                fired_index = Some(i);
            }

            top += layout.height + list_gap;
        }

        // Draw the dot on the selected ring, with glide animation.
        if let Some(si) = selected_index {
            let (target_x, target_y) = ring_centres[si];
            let dot_x = look::DOT_X_MOTION.toward(ui.ctx(), id.with("dot x"), target_x);
            let dot_y = look::DOT_Y_MOTION.toward(ui.ctx(), id.with("dot y"), target_y);

            // Scale animation for first appearance.
            let dot_scale = look::DOT_SCALE_MOTION.between(ui.ctx(), id.with("dot scale"), true);

            let dot_rect = Rect::from_center_size(pos2(dot_x, dot_y), Vec2::splat(dot_size * dot_scale));
            let dot_id = id.with("dot");
            let dot_response = ui.interact(dot_rect, dot_id, Sense::empty());
            part(ui, "dot", &dot_response);
            let dot_fill = fading(ui, id.with("dot fill"), look::dot_fill(&theme.colors));
            let radius = CornerRadius::from(dot_size * dot_scale / 2.0);
            if list_opacity < 1.0 {
                let mut child = ui.new_child(UiBuilder::new().max_rect(dot_rect));
                child.multiply_opacity(list_opacity);
                child.painter().rect_filled(dot_rect, radius, color32(dot_fill));
            } else {
                ui.painter().rect_filled(dot_rect, radius, color32(dot_fill));
            }
        } else {
            // No selection: drive the scale to its start so the first dot appears with animation.
            look::DOT_SCALE_MOTION.between(ui.ctx(), id.with("dot scale"), false);
        }

        // Handle navigation key: move focus and choose.
        if let Some(group_key) = arrow_key
            && let Some(next) = group::next_in_group(
                n,
                focused_item,
                group_key,
                &disabled_flags,
                GroupOptions::default(),
            )
        {
            let next_id = id.with(("ring", next));
            ui.memory_mut(|memory| memory.request_focus(next_id));
            fired_index = Some(next);
        }

        // Handle the fired item.
        let mut answer = RadioGroupAnswer::new(list_response);
        if let Some(i) = fired_index {
            let item_value = &self.items[i].value;
            if self.value.as_deref() != Some(item_value.as_str()) {
                *self.value = Some(item_value.clone());
                answer
                    .events
                    .push(RadioGroupEvent::ValueChange(Some(item_value.clone())));
            }
        }

        // Scroll focused item into view.
        if let Some(fi) = focused_item {
            let (_, cy) = ring_centres[fi];
            let ring_rect = Rect::from_center_size(pos2(ring_centres[fi].0, cy), vec2(ring_w, ring_h));
            let shown = ring_rect.expand(theme.space.s4);
            ui.scroll_to_rect_animation(shown, None, ScrollAnimation::none());
        }

        answer
    }
}
