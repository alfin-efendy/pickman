#[rustfmt::skip]
pub(crate) mod look;

use egui::accesskit::Role;
use egui::{Id, Sense, Ui, UiBuilder, WidgetInfo, vec2};
use pickman_behavior::group::GroupDirection;

use crate::shared::look::States;
use crate::shared::{
    ActiveEntries, Entry, EntryInk, EntryLook, EntryRow, FieldScope, PillTarget, PressOptions, RowEntry,
    Surface, bring_into_view, entry_ids, faint, first_with_each_value, group_focus, keep, kept, name_of,
    needs_a_name, part, pill, pressable_as, report_values, ring_in_row, scroll_row, take_room,
};
use crate::theme::{Theme, report};
use look::{ToggleGroupAnswer, ToggleGroupEvent, ToggleGroupItem, ToggleGroupValue};

/// A row of options that share one pill.
///
/// For one choice:
/// ```ignore
/// ToggleGroup::new(items, &mut value).label("Theme").show(ui);
/// ```
///
/// For several choices:
/// ```ignore
/// ToggleGroup::multiple(items, &mut values).label("Format").show(ui);
/// ```
///
/// When the items do not fit, the row scrolls sideways.
#[derive(Debug)]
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
        Self::with(items, ToggleGroupValue::One(value))
    }

    /// Several choices. The list holds them in the order of `items`.
    #[must_use]
    pub fn multiple(items: Vec<ToggleGroupItem<'a>>, value: &'a mut Vec<String>) -> Self {
        Self::with(items, ToggleGroupValue::Several(value))
    }

    fn with(items: Vec<ToggleGroupItem<'a>>, value: ToggleGroupValue<'a>) -> Self {
        Self {
            label: None,
            items,
            value,
            stretch: false,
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

    /// Its id in egui, such as for a Label that names it. Without one, its place in the window gives it.
    #[must_use]
    pub fn id(mut self, id: Id) -> Self {
        self.id = Some(id);
        self
    }

    pub fn show(mut self, ui: &mut Ui) -> ToggleGroupAnswer {
        let theme = Theme::of(ui.ctx());
        let field = FieldScope::of(ui);
        let id = self.id.unwrap_or_else(|| ui.next_auto_id());
        self.report(ui);
        let is_disabled = self.disabled || field.disabled;
        let is_multiple = matches!(self.value, ToggleGroupValue::Several(_));
        let ids = entry_ids(id, "item", &self.values());
        let disabled: Vec<_> = self
            .items
            .iter()
            .map(|item| is_disabled || item.disabled)
            .collect();

        // Where several can be chosen, Tab goes back to the item that had the focus last, and else to the first
        // chosen one that can have it.
        let last = id.with("last focus");
        let last_focused = kept::<Id>(ui.ctx(), last).and_then(|last| ids.iter().position(|id| *id == last));
        let chosen = self.chosen();
        let first_chosen = (0..ids.len()).find(|index| chosen[*index] && !disabled[*index]);
        let home = last_focused
            .filter(|index| is_multiple && !disabled[*index])
            .or(first_chosen);
        let focus = group_focus(ui, id, &ids, &disabled, home, GroupDirection::Row);
        if let Some(last_focused) = focus.focused.or(last_focused) {
            keep(ui.ctx(), last, ids[last_focused]);
        }
        let mut events = Vec::new();
        if let Some(moved_to) = focus.moved_to
            && !is_multiple
        {
            events.extend(self.press(moved_to));
        }

        let measures = EntryLook {
            padding: look::item_padding_x(),
            gap: look::item_gap(),
            icon: look::icon_size(),
            text: look::item_text(),
        };
        let entries: Vec<_> = self.items.iter().zip(&ids).map(entry).collect();
        let around = [look::list_padding_x(), look::list_gap()];
        let row = EntryRow::lay_out(ui, &entries, measures, around, ui.available_width(), self.stretch);
        let height = look::item_height();
        let size = vec2(row.width, height + 2.0 * look::list_padding_y());
        let place = take_room(ui, size);

        // The items stand in the list for a screen reader too.
        let role = if is_multiple {
            Role::Group
        } else {
            Role::RadioGroup
        };
        let list = UiBuilder::new()
            .scope_id(id)
            .max_rect(place)
            .accessibility_role(role);
        let mut list = ui.new_child(list);
        list.expand_to_include_rect(place);
        let response = list.interact(place, id, Sense::empty());
        let name = field.label.as_ref().or(self.label.as_ref());
        response.widget_info(|| WidgetInfo {
            label: name.cloned(),
            enabled: !is_disabled && ui.is_enabled(),
            ..WidgetInfo::new(role)
        });
        if name.is_none() {
            needs_a_name(ui.ctx(), id, "ToggleGroup");
        }
        field.announce(ui, id);
        part(ui, "list", &response);

        // A Field dims all that stands in it, and so does a piece of the window that egui disables.
        let dims = |disabled: bool| States {
            disabled: disabled && !field.disabled && ui.is_enabled(),
            ..States::default()
        };
        let ground = Surface {
            radius: look::list_radius(),
            fill: Some(look::list_fill(&theme.colors)),
            opacity: look::list_opacity(dims(self.disabled)),
            ..Surface::default()
        };
        let ground = ground.dimmed_with(&mut list, field.disabled);
        ground.paint(&list, id, place);

        // The focus line reaches out of an item, and has to be seen with it.
        let ring = look::item_ring_gap() + look::item_ring_width();
        let place_of = |index: usize| RowEntry {
            entry: ids[index],
            place: row.shown(index, ring),
        };
        let chosen = self.chosen().iter().position(|chosen| *chosen);
        let active = ActiveEntries {
            focused: focus.focused.map(place_of),
            // Of several choices none is the one to look at while the user is in the group.
            chosen: chosen
                .filter(|_| !is_multiple || focus.focused.is_none())
                .map(place_of),
            by_key: focus.moved_to.is_some(),
        };
        let name = name_of(self.id, self.label.as_deref(), &field);
        let presses = scroll_row(&mut list, id, active, |ui| {
            let content = take_room(ui, vec2(row.content, size.y));
            let places = row.rects(content.min, look::list_padding_y(), height);
            let presses: Vec<_> = places
                .iter()
                .enumerate()
                .map(|(index, item)| {
                    let options = PressOptions {
                        disabled: disabled[index],
                        focus: focus.of(index),
                        ..PressOptions::new(look::press_area())
                    };
                    pressable_as(ui, ids[index], *item, options, name)
                })
                .collect();
            if let Some(pressed) = presses.iter().position(|press| press.fires) {
                events.extend(self.press(pressed));
                // Also without a movement, the new choice is drawn once more when it is in view.
                ui.ctx().request_repaint();
            }

            let chosen = self.chosen();
            let entries: Vec<_> = self.items.iter().zip(&ids).map(entry).collect();
            // The whole group is dimmed once, with every item in it.
            let opacity = |index: usize| {
                let is_own = self.items[index].disabled && !self.disabled;
                look::item_opacity(dims(is_own))
            };
            for (index, press) in presses.iter().enumerate() {
                let item = &self.items[index];
                let is_chosen = chosen[index];
                let role = if is_multiple {
                    Role::Button
                } else {
                    Role::RadioButton
                };
                press.response.widget_info(|| {
                    WidgetInfo::selected(role, press.response.enabled(), is_chosen, &item.label)
                });
                part(ui, &format!("item/{}", item.value), &press.response);
                let color = look::item_color(&theme.colors, press.states);
                let color = look::ITEM_COLOR_MOTION.toward(ui.ctx(), ids[index].with("color"), color);
                let ink = EntryInk {
                    seen: faint(ground.over(ui, color), opacity(index)),
                    own: (color, ground.opacity * opacity(index)),
                };
                entries[index].paint(ui, places[index], measures, ink);
            }

            let pill_of = |ui: &Ui, index: usize| Surface {
                radius: look::pill_radius(),
                fill: Some(ground.over(ui, look::pill_fill(&theme.colors))),
                line: Some(ground.over(ui, look::pill_line(&theme.colors))),
                line_width: look::pill_line_width(),
                opacity: opacity(index),
                ..Surface::default()
            };
            let show = |ui: &mut Ui, id: Id, index: usize, presence: f32, inside: &[usize]| {
                let surface = pill_of(ui, index);
                let target = PillTarget {
                    entry: ids[index],
                    rect: places[index],
                    origin: content.min,
                    presence,
                    surface,
                    x: &look::PILL_X_MOTION,
                    width: &look::PILL_WIDTH_MOTION,
                };
                pill(ui, id, target, |ui| {
                    let color = look::chosen_text_color(&theme.colors);
                    let ink = EntryInk {
                        seen: surface.over(ui, ground.over(ui, color)),
                        own: (color, ground.opacity * surface.opacity),
                    };
                    for index in inside {
                        entries[*index].paint_chosen(ui, places[*index], measures, ink);
                    }
                });
            };
            let there = &look::PILL_OPACITY_MOTION;
            if is_multiple {
                for (index, is_chosen) in chosen.iter().enumerate() {
                    let id = ids[index].with("pill");
                    let presence = there.between(ui.ctx(), id.with("presence"), *is_chosen);
                    if presence > 0.0 {
                        show(ui, id, index, presence, &[index]);
                    }
                }
            } else {
                let id = id.with("pill");
                let chosen = chosen.iter().position(|chosen| *chosen);
                let presence = there.between(ui.ctx(), id.with("presence"), chosen.is_some());
                if let Some(chosen) = chosen {
                    // It passes over the others on its way.
                    let all: Vec<_> = (0..entries.len()).collect();
                    show(ui, id, chosen, presence, &all);
                }
            }
            presses
        });

        // Outside of the row that scrolls, which would cut it off.
        for (index, press) in presses.iter().enumerate() {
            let Some(color) = look::item_ring(&theme.colors, press.states) else {
                continue;
            };
            let line = Surface {
                radius: look::item_radius(),
                ring: Some(color),
                ring_width: look::item_ring_width(),
                ring_gap: look::item_ring_gap(),
                ..Surface::default()
            };
            ring_in_row(
                ui,
                ids[index].with("focus line"),
                place,
                press.response.rect,
                line,
            );
            if press.response.gained_focus() {
                bring_into_view(ui, place);
            }
        }

        let mut answer = ToggleGroupAnswer::new(response);
        if !events.is_empty() {
            answer.response.mark_changed();
        }
        answer.events = events;
        answer
    }

    /// Whether each item is chosen. Of two items with one value, the first is.
    fn chosen(&self) -> Vec<bool> {
        let values = self.values();
        let first = first_with_each_value(&values);
        let is_chosen = |value: &str| match &self.value {
            ToggleGroupValue::One(chosen) => chosen.as_deref() == Some(value),
            ToggleGroupValue::Several(chosen) => chosen.iter().any(|chosen| chosen == value),
        };
        let items = values.iter().zip(first);
        items.map(|(value, first)| first && is_chosen(value)).collect()
    }

    fn values(&self) -> Vec<&str> {
        self.items.iter().map(|item| item.value.as_str()).collect()
    }

    /// What a press on an item changes. A press on the only chosen one changes nothing.
    fn press(&mut self, index: usize) -> Option<ToggleGroupEvent> {
        let value = self.items[index].value.clone();
        match &mut self.value {
            ToggleGroupValue::One(chosen) => {
                if chosen.as_ref() == Some(&value) {
                    return None;
                }
                **chosen = Some(value.clone());
                Some(ToggleGroupEvent::ValueChange(Some(value)))
            }
            ToggleGroupValue::Several(chosen) => {
                if chosen.contains(&value) {
                    chosen.retain(|other| *other != value);
                } else {
                    chosen.push(value);
                }
                // One that no item has stays, behind the others.
                chosen.sort_by_key(|value| {
                    let place = self.items.iter().position(|item| item.value == *value);
                    place.unwrap_or(usize::MAX)
                });
                Some(ToggleGroupEvent::ValuesChange(chosen.clone()))
            }
        }
    }

    fn report(&self, ui: &Ui) {
        let chosen: Vec<_> = match &self.value {
            ToggleGroupValue::One(chosen) => chosen.iter().map(String::as_str).collect(),
            ToggleGroupValue::Several(chosen) => chosen.iter().map(String::as_str).collect(),
        };
        report_values(ui, "ToggleGroup", &self.values(), &chosen);
        for item in &self.items {
            if item.label_hidden && item.icon.is_none() {
                let place = format!("ToggleGroup \"{}\"", item.label);
                report(ui.ctx(), &place, "labelHidden is true, and there is no icon.");
            }
        }
    }
}

fn entry<'a>((item, id): (&'a ToggleGroupItem<'a>, &Id)) -> Entry<'a> {
    Entry {
        id: *id,
        value: &item.value,
        label: &item.label,
        label_hidden: item.label_hidden,
        icon: item.icon.as_ref(),
    }
}
