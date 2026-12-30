#[rustfmt::skip]
pub(crate) mod look;

use egui::accesskit::{Invalid, Role};
use egui::{CornerRadius, Id, Key, Rect, Sense, Ui, UiBuilder, Vec2, WidgetInfo, vec2};
use pickman_behavior::group::GroupDirection;

use crate::shared::look::{Choices, States};
use crate::shared::{
    ChoiceLook, ChoiceRow, FieldScope, Press, PressOptions, PressScale, Surface, entry_ids, fading, faint,
    first_with_each_value, following, group_focus, moved, name_of, needs_a_name, part, pressable_as,
    report_values, take_room,
};
use crate::theme::{Theme, color32};
use look::{RadioGroupAnswer, RadioGroupEvent, RadioGroupItem};

/// One choice of a few, all visible, as in `RadioGroup::new(items, &mut value).label("Speed").show(ui)`.
///
/// The whole row of an item can be pressed, with its label and its description. The group is as wide as its
/// texts and at most as wide as its parent, and they wrap.
#[derive(Debug)]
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

    /// The name of the group, announced only. In a Field, the label of that wins.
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

    /// Its id in egui, such as for a Label that names it. Without one, its place in the window gives it.
    #[must_use]
    pub fn id(mut self, id: Id) -> Self {
        self.id = Some(id);
        self
    }

    pub fn show(mut self, ui: &mut Ui) -> RadioGroupAnswer {
        let theme = Theme::of(ui.ctx());
        let field = FieldScope::of(ui);
        let id = self.id.unwrap_or_else(|| ui.next_auto_id());
        let chosen: Vec<_> = self.value.iter().map(String::as_str).collect();
        report_values(ui, "RadioGroup", &self.values(), &chosen);
        let is_disabled = self.disabled || field.disabled;
        let is_invalid = self.invalid || field.error.is_some();
        let ids = entry_ids(id, "ring", &self.values());
        let disabled: Vec<_> = self
            .items
            .iter()
            .map(|item| is_disabled || item.disabled)
            .collect();
        let focus = group_focus(ui, id, &ids, &disabled, self.chosen(), GroupDirection::Both);
        let mut events = Vec::new();
        if let Some(moved_to) = focus.moved_to {
            events.extend(self.choose(moved_to));
        }

        let measures = ChoiceLook {
            mark: vec2(look::ring_width(), look::ring_height()),
            gap: look::item_gap(),
            texts_gap: look::texts_gap(),
            label: look::label_text(),
            description: look::description_text(),
        };
        let room = ui.available_width();
        let least = look::item_height().unwrap_or(0.0);
        let rows: Vec<_> = self
            .items
            .iter()
            .map(|item| {
                let description = item.description.as_deref();
                ChoiceRow::lay_out(ui, measures, Some(&item.label), description, room)
            })
            .collect();
        let width = rows.iter().map(|row| row.size.x).fold(0.0, f32::max);
        let gap = look::list_gap();
        let mut top = 0.0;
        let mut tops = Vec::new();
        for row in &rows {
            tops.push(top);
            top += row.size.y.max(least) + gap;
        }
        let place = take_room(ui, vec2(width, (top - gap).max(0.0)));

        // The radios stand in the group for a screen reader too.
        let list = UiBuilder::new().scope_id(id).max_rect(place);
        let mut list = ui.new_child(list.accessibility_role(Role::RadioGroup));
        let ui = &mut list;
        ui.expand_to_include_rect(place);
        let response = ui.interact(place, id, Sense::empty());
        let name = field.label.as_ref().or(self.label.as_ref());
        response.widget_info(|| {
            let mut info = WidgetInfo::new(Role::RadioGroup);
            info.label = name.cloned();
            info.enabled = !is_disabled && ui.is_enabled();
            info
        });
        if name.is_none() {
            needs_a_name(ui.ctx(), id, "RadioGroup");
        }
        if is_invalid {
            ui.ctx()
                .accesskit_node_builder(id, |node| node.set_invalid(Invalid::True));
        }
        field.announce_radio_group(ui, id);
        part(ui, "list", &response);

        let places: Vec<_> = rows
            .iter()
            .zip(&tops)
            .map(|(row, top)| {
                let corner = place.min + vec2(0.0, *top);
                Rect::from_min_size(corner, vec2(width, row.size.y.max(least)))
            })
            .collect();
        let name = name_of(self.id, self.label.as_deref(), &field);
        let presses: Vec<_> = places
            .iter()
            .enumerate()
            .map(|(index, item)| {
                let options = PressOptions {
                    keys: &[Key::Space],
                    disabled: disabled[index],
                    focus: focus.of(index),
                    scale: Some(PressScale {
                        of: look::ring_scale,
                        motion: &look::RING_SCALE_MOTION,
                    }),
                    ..PressOptions::new(look::press_area())
                };
                pressable_as(ui, ids[index], *item, options, name)
            })
            .collect();
        if let Some(pressed) = presses.iter().position(|press| press.fires) {
            events.extend(self.choose(pressed));
        }

        let chosen = self.chosen();
        let dims = |disabled: bool| States {
            disabled: disabled && !field.disabled && ui.is_enabled(),
            ..States::default()
        };
        // The whole group is dimmed once, with every item in it.
        let opacities: Vec<_> = self
            .items
            .iter()
            .map(|item| {
                let is_own = item.disabled && !self.disabled;
                look::list_opacity(dims(self.disabled)) * look::item_opacity(dims(is_own))
            })
            .collect();
        for (index, press) in presses.iter().enumerate() {
            let item = &self.items[index];
            let shown = Shown {
                item,
                row: &rows[index],
                place: places[index],
                is_chosen: chosen == Some(index),
                is_invalid,
                opacity: opacities[index],
            };
            shown.paint(ui, ids[index], press);
        }

        // The dot glides from ring to ring. The first one appears in its place.
        let dot = id.with("dot");
        let there = look::DOT_SCALE_MOTION.between(ui.ctx(), dot.with("scale"), chosen.is_some());
        if let Some(chosen) = chosen {
            let ring = rows[chosen].mark(places[chosen]);
            let way = ring.center() - place.min;
            let glide = |name: &str, target: f32, movement| {
                following(ui, dot.with(name), ids[chosen], target, movement)
            };
            let x = glide("x", way.x, &look::DOT_X_MOTION);
            let y = glide("y", way.y, &look::DOT_Y_MOTION);
            // It stands in the ring, and shrinks with it.
            let scale = there * presses[chosen].scale;
            let side = look::dot_size() * scale;
            let at = Rect::from_center_size(place.min + vec2(x, y), Vec2::splat(side));
            part(ui, "dot", &ui.interact(at, dot, Sense::empty()));
            let fill = fading(ui, dot.with("fill"), look::dot_fill(&theme.colors));
            let fill = color32(faint(fill, opacities[chosen]));
            // It is round, and a scale must not make it jump from pixel to pixel.
            let whole = Rect::from_center_size(at.center(), Vec2::splat(look::dot_size()));
            moved(ui, whole, Vec2::ZERO, scale, |ui| {
                let radius = CornerRadius::from(whole.width() / 2.0);
                ui.painter().rect_filled(whole, radius, fill);
            });
        }

        let mut answer = RadioGroupAnswer::new(response);
        if !events.is_empty() {
            answer.response.mark_changed();
        }
        answer.events = events;
        answer
    }

    fn values(&self) -> Vec<&str> {
        self.items.iter().map(|item| item.value.as_str()).collect()
    }

    /// The chosen item. Of two with one value, it is the first.
    fn chosen(&self) -> Option<usize> {
        let value = self.value.as_deref()?;
        let values = self.values();
        let first = first_with_each_value(&values);
        (0..values.len()).find(|index| first[*index] && values[*index] == value)
    }

    /// Chooses an item. The chosen one changes nothing.
    fn choose(&mut self, index: usize) -> Option<RadioGroupEvent> {
        let value = Some(self.items[index].value.clone());
        if *self.value == value {
            return None;
        }
        self.value.clone_from(&value);
        Some(RadioGroupEvent::ValueChange(value))
    }
}

/// One item with its place, without the dot.
struct Shown<'a> {
    item: &'a RadioGroupItem,
    row: &'a ChoiceRow,
    place: Rect,
    is_chosen: bool,
    is_invalid: bool,
    opacity: f32,
}

impl Shown<'_> {
    fn paint(&self, ui: &mut Ui, id: Id, press: &Press) {
        let theme = Theme::of(ui.ctx());
        let (item, opacity) = (self.item, self.opacity);
        let entry = format!("/{}", item.value);
        press.response.widget_info(|| {
            let is_enabled = press.response.enabled();
            WidgetInfo::selected(Role::RadioButton, is_enabled, self.is_chosen, &item.label)
        });
        if let Some(description) = &item.description {
            ui.ctx()
                .accesskit_node_builder(id, |node| node.set_description(description.as_str()));
        }
        // The part of the item has an id of its own, because the press and the focus belong to the ring.
        let row = ui.interact(self.place, id.with("item"), Sense::empty());
        part(ui, &format!("item{entry}"), &row);

        let ring = self.row.mark(self.place);
        let states = States {
            error: self.is_invalid,
            ..press.states
        };
        let choices = Choices {
            selected: self.is_chosen,
            ..Choices::default()
        };
        moved(ui, ring, Vec2::ZERO, press.scale, |ui| {
            let mut of_ring = press.response.clone();
            of_ring.rect = ring;
            part(ui, &format!("ring{entry}"), &of_ring);
            let line = look::ring_line(&theme.colors, choices, states);
            let surface = Surface {
                radius: look::ring_radius(),
                line: Some(line),
                line_motion: Some(&look::RING_LINE_MOTION),
                line_width: look::ring_line_width(),
                ring: look::ring_ring(&theme.colors, states),
                ring_width: look::ring_ring_width(),
                ring_gap: look::ring_ring_gap(),
                opacity,
                ..Surface::default()
            };
            surface.paint(ui, id, ring);
        });
        let colors = [
            look::label_color(&theme.colors),
            look::description_color(&theme.colors),
        ];
        self.row.paint(ui, id, self.place, &entry, colors, opacity);
    }
}
