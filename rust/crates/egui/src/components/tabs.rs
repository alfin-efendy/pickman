#[rustfmt::skip]
pub(crate) mod look;

use egui::{
    CornerRadius, Id, Key, Rect, Role, Sense, Stroke, StrokeKind, Ui, UiBuilder, Vec2, WidgetInfo,
    pos2, vec2,
};
use egui::style::ScrollAnimation;
use pickman_behavior::group::{self, GroupKey, GroupOptions};

use crate::shared::look::{Choices, IconOption, States};
use crate::shared::{cut_text, fading, focused_by_key, part, pressable, take_room, PressOptions};
use crate::theme::{Theme, color32, paint_icon};
use look::{TabsAnswer, TabsEvent, TabsItem, TabsVariant};

/// Switches between parts of one page.
///
/// ```ignore
/// let mut value = Some("general".to_string());
/// Tabs::new("Settings", items, &mut value).show(ui);
/// ```
pub struct Tabs<'a> {
    label: String,
    items: Vec<TabsItem<'a>>,
    value: &'a mut Option<String>,
    variant: TabsVariant,
    stretch: bool,
    id: Option<Id>,
}

impl<'a> Tabs<'a> {
    #[must_use]
    pub fn new(
        label: impl Into<String>,
        items: Vec<TabsItem<'a>>,
        value: &'a mut Option<String>,
    ) -> Self {
        Self {
            label: label.into(),
            items,
            value,
            variant: TabsVariant::default(),
            stretch: false,
            id: None,
        }
    }

    #[must_use]
    pub fn variant(mut self, variant: TabsVariant) -> Self {
        self.variant = variant;
        self
    }

    /// All tabs equally wide.
    #[must_use]
    pub fn stretch(mut self, stretch: bool) -> Self {
        self.stretch = stretch;
        self
    }

    /// Its id in egui. Without one, its place in the window gives it.
    #[must_use]
    pub fn id(mut self, id: Id) -> Self {
        self.id = Some(id);
        self
    }

    pub fn show(mut self, ui: &mut Ui) -> TabsAnswer {
        let theme = Theme::of(ui.ctx());
        let id = self.id.unwrap_or_else(|| ui.next_auto_id());
        let variant = self.variant;

        // Default to the first item when no value is given.
        if self.value.is_none()
            && let Some(first) = self.items.first()
        {
            *self.value = Some(first.value.clone());
        }

        let n = self.items.len();
        let tab_h = look::tab_height(variant);
        let tab_px = look::tab_padding_x(variant);
        let tab_gap = look::tab_gap();
        let icon_side = look::icon_size();
        let style = look::tab_text();

        let pad_x = look::list_padding_x(variant);
        let pad_y = look::list_padding_y(variant);
        let list_gap = look::list_gap(variant);

        // Measure each tab's natural width.
        let tab_widths: Vec<f32> = self
            .items
            .iter()
            .map(|item| {
                let text = cut_text(ui, &item.label, style, f32::MAX);
                let text_width = text.width();
                let icon_width = if item.icon.is_some() {
                    icon_side + tab_gap
                } else {
                    0.0
                };
                2.0 * tab_px + icon_width + text_width
            })
            .collect();

        // Total width with stretch or natural.
        let inner_width: f32 = if n > 0 {
            tab_widths.iter().sum::<f32>() + list_gap * (n as f32 - 1.0)
        } else {
            0.0
        };
        let natural_width = 2.0 * pad_x + inner_width;
        let list_width = if self.stretch {
            ui.available_width().max(natural_width)
        } else {
            natural_width
        };
        let list_height = 2.0 * pad_y + tab_h;

        // Stretch: all tabs get equal width.
        let stretched_width = if self.stretch && n > 0 {
            (list_width - 2.0 * pad_x - list_gap * (n as f32 - 1.0)) / n as f32
        } else {
            0.0
        };

        let tab_w = |i: usize| -> f32 {
            if self.stretch {
                stretched_width
            } else {
                tab_widths[i]
            }
        };

        // Which tab is selected.
        let selected: Vec<bool> = self
            .items
            .iter()
            .map(|item| self.value.as_deref() == Some(item.value.as_str()))
            .collect();
        let selected_index = selected.iter().position(|s| *s);

        // --- Draw list ---
        let list_rect = take_room(ui, vec2(list_width, list_height));

        let list_response = ui.interact(list_rect, id, Sense::empty());
        part(ui, "list", &list_response);

        // List background (pill variant).
        if let Some(fill) = look::list_fill(&theme.colors, variant) {
            let fill = fading(ui, id.with("list fill"), fill);
            let radius = CornerRadius::from(look::list_radius(variant));
            ui.painter().rect_filled(list_rect, radius, color32(fill));
        }

        // List line (line variant: a border along its lower edge only).
        if let Some(line_color) = look::list_line(&theme.colors, variant) {
            let line_color = fading(ui, id.with("list line"), line_color);
            let line_width = look::list_line_width(variant);
            let y = list_rect.bottom();
            let stroke = Stroke::new(line_width, color32(line_color));
            ui.painter()
                .line_segment([pos2(list_rect.left(), y), pos2(list_rect.right(), y)], stroke);
        }

        // Announce the tab list.
        list_response.widget_info(|| {
            let mut info = WidgetInfo::new(Role::TabList);
            info.label = Some(self.label.clone());
            info
        });

        // Work out the positions of each tab.
        let mut tab_lefts = Vec::with_capacity(n);
        let mut left = list_rect.left() + pad_x;
        for i in 0..n {
            tab_lefts.push(left);
            left += tab_w(i) + list_gap;
        }

        // --- Draw the mark (pill or line) behind the chosen tab ---
        if let Some(si) = selected_index {
            let target_x = tab_lefts[si];
            let target_w = tab_w(si);

            let mark_x = look::MARK_X_MOTION.toward(ui.ctx(), id.with("mark x"), target_x);
            let mark_w = look::MARK_X_MOTION.toward(ui.ctx(), id.with("mark w"), target_w);

            let mark_height = look::mark_height(variant);
            let mark_h = mark_height.unwrap_or(tab_h);
            let mark_y = if mark_height.is_some() {
                list_rect.bottom() - mark_h
            } else {
                list_rect.top() + pad_y
            };

            let mark_rect = Rect::from_min_size(pos2(mark_x, mark_y), vec2(mark_w, mark_h));
            let mark_response = ui.interact(mark_rect, id.with("mark"), Sense::empty());
            part(ui, "mark", &mark_response);

            if let Some(fill) = look::mark_fill(&theme.colors, variant) {
                let fill = fading(ui, id.with("mark fill"), fill);
                let radius = CornerRadius::from(look::mark_radius(variant));
                ui.painter().rect_filled(mark_rect, radius, color32(fill));
            }
            let mark_line_color = look::mark_line(&theme.colors, variant);
            let mark_line_color = fading(ui, id.with("mark line"), mark_line_color);
            let mark_line_w = look::mark_line_width();
            if mark_line_w > 0.0 {
                let radius = CornerRadius::from(look::mark_radius(variant));
                let stroke = Stroke::new(mark_line_w, color32(mark_line_color));
                ui.painter()
                    .rect_stroke(mark_rect, radius, stroke, StrokeKind::Inside);
            }
        }

        // Find which tab is focused, for keyboard navigation.
        let focused_tab = ui.memory(|memory| {
            let focused = memory.focused()?;
            (0..n).find(|i| focused == id.with(("tab", *i)))
        });

        // Handle keyboard navigation.
        let arrow_key = focused_tab.and_then(|_| {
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

        // Handle Tab key: when a tab is focused, Tab goes into the panel.
        let tab_pressed = focused_tab.is_some()
            && ui.ctx().input(|input| {
                input.events.iter().any(|event| match event {
                    egui::Event::Key {
                        key: Key::Tab,
                        pressed: true,
                        repeat: false,
                        modifiers,
                        ..
                    } => modifiers.is_none(),
                    _ => false,
                })
            });

        let disabled_flags: Vec<bool> = self.items.iter().map(|item| item.disabled).collect();

        // Draw tabs and collect presses.
        let mut fired_index: Option<usize> = None;

        for (i, item) in self.items.iter().enumerate() {
            let tab_id = id.with(("tab", i));
            let is_sel = selected[i];
            let w = tab_w(i);
            let tab_rect = Rect::from_min_size(
                pos2(tab_lefts[i], list_rect.top() + pad_y),
                vec2(w, tab_h),
            );

            let options = PressOptions {
                disabled: item.disabled,
                keys: &[],
                ..PressOptions::new(24.0)
            };
            let press = pressable(ui, tab_id, tab_rect, options);
            let states = press.states;

            let choices = Choices {
                selected: is_sel,
                ..Choices::default()
            };

            press.response.widget_info(|| {
                let mut info =
                    WidgetInfo::labeled(Role::Tab, press.response.enabled(), &item.label);
                info.selected = Some(is_sel);
                info
            });

            let part_name = format!("tab/{}", item.value);
            part(ui, &part_name, &press.response);

            let own = look::tab_color(&theme.colors, variant, choices, states);
            let own = fading(ui, tab_id.with("color"), own);
            let color = own;

            let mut content_left = tab_rect.left() + tab_px;
            if let Some(icon) = &item.icon {
                let corner = pos2(content_left, tab_rect.center().y - icon_side / 2.0);
                let place = Rect::from_min_size(corner, Vec2::splat(icon_side));
                let slot = ui.new_child(UiBuilder::new().max_rect(place));
                match icon {
                    IconOption::Kit(icon) => paint_icon(&slot, *icon, place, color),
                    IconOption::Own(draw) => {
                        draw(
                            &mut ui.new_child(UiBuilder::new().max_rect(place)),
                            place,
                            color32(own),
                        );
                    }
                }
                content_left += icon_side + tab_gap;
            }
            {
                let max_text_w = tab_rect.right() - tab_px - content_left;
                let label = cut_text(ui, &item.label, style, max_text_w);
                let slot = ui.new_child(UiBuilder::new().max_rect(tab_rect));
                label.paint(&slot, &press.response, content_left, color);
            }

            if press.fires {
                fired_index = Some(i);
            }
        }

        // Handle navigation key: move focus and choose.
        if let Some(group_key) = arrow_key
            && let Some(next) = group::next_in_group(
                n,
                focused_tab,
                group_key,
                &disabled_flags,
                GroupOptions::default(),
            )
        {
            let next_id = id.with(("tab", next));
            ui.memory_mut(|memory| memory.request_focus(next_id));
            fired_index = Some(next);
        }

        // Scroll focused tab into view.
        if let Some(fi) = focused_tab.or(arrow_key.and_then(|group_key| {
            group::next_in_group(n, focused_tab, group_key, &disabled_flags, GroupOptions::default())
        })) {
            let w = tab_w(fi);
            let tab_rect = Rect::from_min_size(
                pos2(tab_lefts[fi], list_rect.top() + pad_y),
                vec2(w, tab_h),
            );
            let shown = tab_rect.expand(theme.space.s4);
            ui.scroll_to_rect_animation(shown, None, ScrollAnimation::none());
        }

        // Handle the fired tab: update value and emit event.
        let mut answer = TabsAnswer::new(list_response);
        if let Some(i) = fired_index {
            let tab_value = &self.items[i].value;
            if self.value.as_deref() != Some(tab_value.as_str()) {
                *self.value = Some(tab_value.clone());
                answer
                    .events
                    .push(TabsEvent::ValueChange(Some(tab_value.clone())));
            }
        }

        // --- Draw the panel ---
        let chosen_value = self.value.clone();
        let chosen_index = self
            .items
            .iter()
            .position(|item| Some(item.value.as_str()) == chosen_value.as_deref());

        // Detect whether the panel has changed since the last frame.
        let prev_panel_key = id.with("prev panel");
        let prev_panel: Option<String> = ui.data(|data| data.get_temp(prev_panel_key));
        let panel_is_new = prev_panel.as_ref() != chosen_value.as_ref();
        if let Some(ref value) = chosen_value {
            ui.data_mut(|data| data.insert_temp(prev_panel_key, value.clone()));
        }

        if let Some(ci) = chosen_index {
            let panel_value = self.items[ci].value.clone();
            let panel_part_name = format!("panel/{}", panel_value);

            // Panel enter animation: opacity from 0→1 and y from 4→0, only when a new panel enters.
            // A generation counter gives each new panel a fresh animation id.
            let epoch_key = id.with("panel epoch");
            let epoch: u64 = ui.data(|data| data.get_temp(epoch_key).unwrap_or(0));
            let epoch = if panel_is_new && prev_panel.is_some() {
                let next = epoch + 1;
                ui.data_mut(|data| data.insert_temp(epoch_key, next));
                next
            } else {
                epoch
            };

            let panel_anim_id = id.with(("panel anim", epoch));

            // For a brand-new panel, seed the animation so it starts from `from`.
            if panel_is_new && prev_panel.is_some() {
                look::PANEL_OPACITY_MOTION.between(ui.ctx(), panel_anim_id.with("opacity"), false);
                look::PANEL_Y_MOTION.between(ui.ctx(), panel_anim_id.with("y"), false);
            }
            let panel_opacity =
                look::PANEL_OPACITY_MOTION.between(ui.ctx(), panel_anim_id.with("opacity"), true);
            let panel_y =
                look::PANEL_Y_MOTION.between(ui.ctx(), panel_anim_id.with("y"), true);

            let panel_width = ui.available_width();
            let content = self.items[ci].content.take();
            let before = ui.cursor().min;
            let panel_scope_id = id.with(("panel scope", panel_value.as_str()));
            let panel_focus_id = id.with(("panel focus", panel_value.as_str()));

            // The panel is always focusable and in the tree, regardless of the animation.
            // Mark the part in the outer ui (at full opacity) so the cases can see it.
            let panel_sense_rect = Rect::from_min_size(before, vec2(panel_width, 1.0));
            let panel_response =
                ui.interact(panel_sense_rect, panel_focus_id, Sense::focusable_noninteractive());
            part(ui, &panel_part_name, &panel_response);
            panel_response.widget_info(|| WidgetInfo::new(Role::TabPanel));

            // Draw the panel content inside a child with the y offset and opacity for visual effect.
            let panel_max = Rect::from_min_size(
                pos2(before.x, before.y + panel_y),
                vec2(panel_width, ui.available_height()),
            );
            let mut child =
                ui.new_child(UiBuilder::new().max_rect(panel_max).id_salt(panel_scope_id));
            child.multiply_opacity(panel_opacity);

            if let Some(draw) = content {
                draw(&mut child);
            }

            let used = child.min_rect();
            let panel_rect = if used.width() > 0.0 && used.height() > 0.0 {
                used
            } else {
                Rect::from_min_size(before, vec2(panel_width, 0.0))
            };

            // Focus ring on panel.
            let panel_states = States {
                focus: focused_by_key(ui.ctx(), panel_focus_id),
                ..States::default()
            };
            if let Some(ring_color) = look::panel_ring(&theme.colors, panel_states) {
                let ring_color = fading(ui, panel_focus_id.with("ring"), ring_color);
                let ring_width = look::panel_ring_width();
                let ring_gap = look::panel_ring_gap();
                let ring_rect = panel_rect.expand(ring_gap + ring_width / 2.0);
                let stroke = Stroke::new(ring_width, color32(ring_color));
                ui.painter()
                    .rect_stroke(ring_rect, CornerRadius::ZERO, stroke, StrokeKind::Inside);
            }

            // If Tab was pressed, give focus to the panel.
            if tab_pressed {
                ui.memory_mut(|memory| memory.request_focus(panel_focus_id));
            }

            // Advance the cursor past the panel.
            let advance = panel_rect.height().max(0.0);
            if advance > 0.0 {
                ui.allocate_space(vec2(panel_width, advance));
            }
        }

        answer
    }
}
