#[rustfmt::skip]
pub(crate) mod look;

use core::fmt;

use egui::accesskit::Role;
use egui::{
    Context, CornerRadius, FocusDirection, Id, Rangef, Rect, Sense, Ui, UiBuilder, Vec2, WidgetInfo, vec2,
};
use pickman_behavior::group::GroupDirection;
use pickman_tokens::{Breakpoint, Space};

use crate::shared::look::{Choices, Content, States};
use crate::shared::{
    ActiveEntries, Entry, EntryInk, EntryLook, EntryRow, PillTarget, PressOptions, RowEntry, Surface,
    bring_into_view, entry_ids, faint, focused_by_key, following, group_focus, keep, keep_focus, kept, mark,
    moved, part, pill, pressable, report_values, ring_in_row, scroll_row, take_room,
};
use crate::theme::{Theme, color32};
use look::{TabsAnswer, TabsEvent, TabsItem, TabsVariant};

/// Between the list and the panel. The contract names no distance, so this is the one between the tabs and the
/// first card in `mockups/settings-desktop.png` and `mockups/settings-phone.png` beside the spec.
fn panel_gap(window_width: f32) -> f32 {
    if window_width < Breakpoint::BASE.compact {
        Space::BASE.s16
    } else {
        Space::BASE.s24
    }
}

/// Switches between parts of one page.
///
/// ```ignore
/// let items = vec![TabsItem::new("general", "General").content(|ui| general(ui))];
/// Tabs::new("Settings", items, &mut value).show(ui);
/// ```
///
/// Without a value, the first tab is chosen. Only the panel of the chosen tab is drawn, and the state of the
/// others is the application's to keep. When the tabs do not fit, their list scrolls sideways.
pub struct Tabs<'a> {
    label: String,
    items: Vec<TabsItem<'a>>,
    value: &'a mut Option<String>,
    variant: TabsVariant,
    stretch: bool,
    id: Option<Id>,
}

impl fmt::Debug for Tabs<'_> {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        let mut tabs = formatter.debug_struct("Tabs");
        tabs.field("label", &self.label).field("value", &self.value);
        tabs.finish_non_exhaustive()
    }
}

impl<'a> Tabs<'a> {
    /// `label` is the name of the list, announced only.
    #[must_use]
    pub fn new(label: impl Into<String>, items: Vec<TabsItem<'a>>, value: &'a mut Option<String>) -> Self {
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
        let id = self.id.unwrap_or_else(|| ui.next_auto_id());
        let values: Vec<_> = self.items.iter().map(|item| item.value.as_str()).collect();
        let ids = entry_ids(id, "tab", &values);
        let chosen: Vec<_> = self.value.iter().map(String::as_str).collect();
        report_values(ui, "Tabs", &values, &chosen);

        // The list and the panel stand one below the other, and no spacing of the application between them.
        let shown = ui.vertical(|ui| {
            let between = ui.spacing().item_spacing;
            ui.spacing_mut().item_spacing = Vec2::ZERO;
            let answer = self.list(ui, id, &ids);
            if let Some(chosen) = self.chosen() {
                let content = self.items[chosen].content.take();
                ui.add_space(panel_gap(ui.ctx().content_rect().width()));
                self.panel(ui, id, (chosen, ids[chosen]), between, content);
            }
            answer
        });
        shown.inner
    }

    /// The chosen tab: the first one with the value, and without a value the first of all.
    fn chosen(&self) -> Option<usize> {
        match &self.value {
            Some(value) => self.items.iter().position(|item| item.value == *value),
            None => (!self.items.is_empty()).then_some(0),
        }
    }

    /// Chooses a tab. The chosen one changes nothing.
    fn choose(&mut self, index: usize) -> Option<TabsEvent> {
        if self.chosen() == Some(index) {
            return None;
        }
        let value = Some(self.items[index].value.clone());
        self.value.clone_from(&value);
        Some(TabsEvent::ValueChange(value))
    }

    fn list(&mut self, ui: &mut Ui, id: Id, ids: &[Id]) -> TabsAnswer {
        let theme = Theme::of(ui.ctx());
        let variant = self.variant;
        let disabled: Vec<_> = self.items.iter().map(|item| item.disabled).collect();
        let home = self.chosen();
        let focus = group_focus(ui, id, ids, &disabled, home, GroupDirection::Row);
        let mut events = Vec::new();
        if let Some(moved_to) = focus.moved_to {
            events.extend(self.choose(moved_to));
        }

        let measures = EntryLook {
            padding: look::tab_padding_x(variant),
            gap: look::tab_gap(),
            icon: look::icon_size(),
            text: look::tab_text(),
        };
        let entries: Vec<_> = self.items.iter().zip(ids).map(entry).collect();
        let around = [look::list_padding_x(variant), look::list_gap(variant)];
        let room = ui.available_width();
        let row = EntryRow::lay_out(ui, &entries, measures, around, room, self.stretch);
        let height = look::tab_height(variant);
        let top = look::list_padding_y(variant);
        let size = vec2(row.width, height + 2.0 * top);
        let place = take_room(ui, size);

        // The tabs stand in the list for a screen reader too.
        let list = UiBuilder::new().scope_id(id).max_rect(place);
        let mut list = ui.new_child(list.accessibility_role(Role::TabList));
        list.expand_to_include_rect(place);
        let response = list.interact(place, id, Sense::empty());
        response.widget_info(|| WidgetInfo::labeled(Role::TabList, ui.is_enabled(), &self.label));
        part(ui, "list", &response);
        let ground = Surface {
            radius: look::list_radius(variant),
            fill: look::list_fill(&theme.colors, variant),
            ..Surface::default()
        };
        ground.paint(&list, id, place);
        // The line along the lower edge does not scroll with the tabs.
        let line = look::list_line_fill(&theme.colors, variant).zip(look::list_line_height(variant));
        if let Some((color, thick)) = line {
            let line = place.with_min_y(place.bottom() - thick);
            list.painter()
                .rect_filled(line, CornerRadius::ZERO, color32(color));
            mark(&list, "listLine", id.with("line"), line);
        }

        // The focus line reaches out of a tab, and has to be seen with it.
        let ring = look::tab_ring_gap() + look::tab_ring_width();
        let place_of = |index: usize| RowEntry {
            entry: ids[index],
            place: row.shown(index, ring),
        };
        let active = ActiveEntries {
            focused: focus.focused.map(place_of),
            chosen: self.chosen().map(place_of),
            by_key: focus.moved_to.is_some(),
        };
        let presses = scroll_row(&mut list, id, active, |ui| {
            let content = take_room(ui, vec2(row.content, size.y));
            let places = row.rects(content.min, top, height);
            let presses: Vec<_> = places
                .iter()
                .enumerate()
                .map(|(index, tab)| {
                    let options = PressOptions {
                        disabled: disabled[index],
                        focus: focus.of(index),
                        ..PressOptions::new(look::press_area())
                    };
                    pressable(ui, ids[index], *tab, options)
                })
                .collect();
            if let Some(pressed) = presses.iter().position(|press| press.fires) {
                events.extend(self.choose(pressed));
                // Also without a movement, the new choice is drawn once more when it is in view.
                ui.ctx().request_repaint();
            }

            let chosen = self.chosen();
            // A piece of the window that egui disables is dimmed by egui.
            let opacity = |index: usize| {
                look::tab_opacity(States {
                    disabled: disabled[index] && ui.is_enabled(),
                    ..States::default()
                })
            };
            let opacities: Vec<_> = (0..ids.len()).map(opacity).collect();
            let entries: Vec<_> = self.items.iter().zip(ids).map(entry).collect();
            for (index, press) in presses.iter().enumerate() {
                let item = &self.items[index];
                let is_chosen = chosen == Some(index);
                press
                    .response
                    .widget_info(|| WidgetInfo::labeled(Role::Tab, press.response.enabled(), &item.label));
                ui.ctx()
                    .accesskit_node_builder(ids[index], |node| node.set_selected(is_chosen));
                part(ui, &format!("tab/{}", item.value), &press.response);
                let choices = Choices {
                    selected: is_chosen,
                    ..Choices::default()
                };
                let color = look::tab_color(&theme.colors, variant, choices, press.states);
                let color = look::TAB_COLOR_MOTION.toward(ui.ctx(), ids[index].with("color"), color);
                let ink = EntryInk {
                    seen: faint(color, opacities[index]),
                    own: (color, opacities[index]),
                };
                entries[index].paint(ui, places[index], measures, ink);
            }

            let Some(chosen) = chosen else {
                return presses;
            };
            let inside = look::chosen_text_color(&theme.colors, variant);
            if let Some(color) = inside {
                let surface = Surface {
                    radius: look::pill_radius(),
                    fill: look::pill_fill(&theme.colors, variant),
                    line: look::pill_line(&theme.colors, variant),
                    line_width: look::pill_line_width(),
                    opacity: opacities[chosen],
                    ..Surface::default()
                };
                let target = PillTarget {
                    entry: ids[chosen],
                    rect: places[chosen],
                    origin: content.min,
                    presence: 1.0,
                    surface,
                    x: &look::PILL_X_MOTION,
                    width: &look::PILL_WIDTH_MOTION,
                };
                pill(ui, id.with("pill"), target, |ui| {
                    let ink = EntryInk {
                        seen: surface.over(ui, color),
                        own: (color, surface.opacity),
                    };
                    // It passes over the others on its way.
                    for (entry, tab) in entries.iter().zip(&places) {
                        entry.paint_chosen(ui, *tab, measures, ink);
                    }
                });
            }
            let line = look::mark_fill(&theme.colors, variant).zip(look::mark_height(variant));
            if let Some((color, thick)) = line {
                let (id, tab) = (id.with("mark"), row.places[chosen]);
                let x = following(ui, id.with("x"), ids[chosen], tab.min, &look::MARK_X_MOTION);
                let width = following(
                    ui,
                    id.with("width"),
                    ids[chosen],
                    tab.span(),
                    &look::MARK_WIDTH_MOTION,
                );
                let left = content.left() + x;
                let down = Rangef::new(content.bottom() - thick, content.bottom());
                let line = Rect::from_x_y_ranges(left..=left + width.max(0.0), down);
                let color = color32(faint(color, opacities[chosen]));
                ui.painter().rect_filled(line, CornerRadius::ZERO, color);
                mark(ui, "mark", id, line);
            }
            presses
        });

        // Outside of the list that scrolls, which would cut it off.
        for (index, press) in presses.iter().enumerate() {
            let Some(color) = look::tab_ring(&theme.colors, press.states) else {
                continue;
            };
            let line = Surface {
                radius: look::tab_radius(variant),
                ring: Some(color),
                ring_width: look::tab_ring_width(),
                ring_gap: look::tab_ring_gap(),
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

        let mut answer = TabsAnswer::new(response);
        if !events.is_empty() {
            answer.response.mark_changed();
        }
        answer.events = events;
        answer
    }

    /// Draws the panel of the chosen tab. What stands in it has the spacing of the application, which is
    /// `spacing`.
    fn panel(
        &self,
        ui: &mut Ui,
        id: Id,
        (chosen, tab): (usize, Id),
        spacing: Vec2,
        content: Option<Content<'_>>,
    ) {
        let theme = Theme::of(ui.ctx());
        let ctx = ui.ctx().clone();
        let item = &self.items[chosen];
        let panel = id.with(("panel", item.value.as_str()));

        // The panel of another tab than in the last frame enters. The first one of all is there at once.
        let last = id.with("last panel");
        let before = kept::<Id>(&ctx, last);
        if before.is_some_and(|before| before != panel) {
            look::PANEL_OPACITY_MOTION.begin(&ctx, panel.with("opacity"), None);
            look::PANEL_Y_MOTION.begin(&ctx, panel.with("y"), None);
        }
        keep(&ctx, last, panel);
        let opacity = look::PANEL_OPACITY_MOTION.between(&ctx, panel.with("opacity"), true);
        let y = look::PANEL_Y_MOTION.between(&ctx, panel.with("y"), true);

        let focus = PanelFocus::now(&ctx, panel, before.unwrap_or(panel));
        let room = Rect::from_min_size(ui.cursor().min, vec2(ui.available_width(), ui.available_height()));
        let (place, response) = moved(ui, room, vec2(0.0, y), 1.0, |ui| {
            let inside = UiBuilder::new()
                .scope_id(panel)
                .max_rect(room)
                .sense(Sense::empty())
                .accessibility_role(Role::TabPanel);
            let mut inside = ui.new_child(inside);
            focus.hold(&inside, panel);
            inside.spacing_mut().item_spacing = spacing;
            inside.multiply_opacity(opacity);
            let layer = inside.layer_id();
            let count = |ui: &Ui| {
                ui.ctx()
                    .viewport(|viewport| viewport.this_pass.widgets.get_layer(layer).count())
            };
            let first = count(&inside);
            if let Some(draw) = content {
                draw(&mut inside);
            }
            let stops: Vec<_> = ctx.viewport(|viewport| {
                let widgets = viewport.this_pass.widgets.get_layer(layer).skip(first);
                let stops = widgets.filter(|widget| widget.enabled && widget.sense.is_focusable());
                stops.map(|widget| (widget.id, widget.rect)).collect()
            });
            focus.give(&inside, panel, &stops);
            // It is as wide as its parent allows.
            let place = Rect::from_min_size(room.min, vec2(room.width(), inside.min_rect().height()));
            inside.expand_to_include_rect(place);
            // Without anything to focus, it takes the focus itself. That is known only now, and Tab that comes from
            // the list has not stopped yet.
            let sense = if stops.is_empty() {
                Sense::FOCUSABLE
            } else {
                Sense::empty()
            };
            // egui forgets at the end of the piece that this id was used.
            drop(inside);
            (place, ui.interact(place, panel, sense))
        });
        response.widget_info(|| WidgetInfo::new(Role::TabPanel));
        ctx.accesskit_node_builder(panel, |node| {
            node.push_labelled_by(tab.accesskit_id());
        });
        part(ui, &format!("panel/{}", item.value), &response);
        keep_focus(&ctx, panel);
        let states = States {
            focus: focused_by_key(&ctx, panel),
            ..States::default()
        };
        if states.focus && response.gained_focus() {
            bring_into_view(ui, place);
        }
        let line = Surface {
            ring: look::panel_ring(&theme.colors, states),
            ring_width: look::panel_ring_width(),
            ring_gap: look::panel_ring_gap(),
            ..Surface::default()
        };
        line.paint(ui, panel.with("focus line"), place);
        take_room(ui, place.size());
    }
}

/// What had the focus before a panel is drawn. When its content changes, the focus stays in it: with the first
/// thing that can have it, or with the panel itself.
#[derive(Clone, Copy)]
struct PanelFocus {
    /// It was the panel itself.
    on_panel: bool,
    /// It was something in the panel that was shown last.
    inside: Option<Id>,
    /// Shift and Tab have just brought it, from what comes behind the panel.
    from_behind: bool,
}

impl PanelFocus {
    fn now(ctx: &Context, panel: Id, before: Id) -> Self {
        let (focused, via, is_new) = ctx.memory(|memory| {
            let focused = memory.focused();
            let is_new = focused.is_some_and(|id| !memory.had_focus_last_frame(id));
            (focused, memory.focused_via(), is_new)
        });
        let stood_inside = |id: &Id| {
            ctx.viewport(|viewport| {
                let mut at = viewport.prev_pass.widgets.get(*id);
                while let Some(widget) = at {
                    if widget.parent_id == before {
                        return true;
                    }
                    let parent = Some(widget.parent_id).filter(|parent| *parent != widget.id);
                    at = parent.and_then(|parent| viewport.prev_pass.widgets.get(parent));
                }
                false
            })
        };
        Self {
            on_panel: focused == Some(panel),
            inside: focused.filter(|id| *id == before || stood_inside(id)),
            from_behind: is_new && via == Some(FocusDirection::Previous),
        }
    }

    /// Leaves the focus on the panel while its content is drawn. egui takes it away from every piece that asks for
    /// none when it begins. Tab goes on from here, into the content.
    fn hold(self, ui: &Ui, panel: Id) {
        if self.on_panel && ui.is_enabled() {
            ui.memory_mut(|memory| {
                memory.request_focus(panel);
                memory.interested_in_focus(panel, ui.layer_id());
            });
        }
    }

    /// Behind the content: gives the focus on when what had it can have it no more. `stops` are the things in the
    /// panel that can.
    fn give(self, ui: &Ui, panel: Id, stops: &[(Id, Rect)]) {
        let ctx = ui.ctx();
        let focused = ctx.memory(|memory| memory.focused());
        let is_gone = |id: &Id| {
            ctx.viewport(|viewport| match viewport.this_pass.widgets.get(*id) {
                None => focused == Some(*id),
                // egui has already surrendered the focus of a newly disabled child. Do not
                // reclaim a focus that went elsewhere, or one that Tab is still moving.
                Some(widget) => !widget.enabled && focused.is_none(),
            })
        };
        let is_free = self.on_panel && focused == Some(panel) || self.inside.as_ref().is_some_and(is_gone);
        if !is_free || !ui.is_enabled() {
            return;
        }
        let stop = if self.from_behind {
            stops.last()
        } else {
            stops.first()
        };
        let next = stop.map_or(panel, |(id, _)| *id);
        if focused != Some(next) {
            ctx.memory_mut(|memory| memory.request_focus(next));
        }
        if let Some((_, place)) = stop
            && focused_by_key(ctx, next)
        {
            bring_into_view(ui, *place);
        }
    }
}

fn entry<'a>((item, id): (&'a TabsItem<'a>, &Id)) -> Entry<'a> {
    Entry {
        id: *id,
        value: &item.value,
        label: &item.label,
        label_hidden: false,
        icon: item.icon.as_ref(),
    }
}
