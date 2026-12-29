//! The entries of a row, as Toggle Group and Tabs have them: a label, an icon, or both.

use egui::{Id, Pos2, Rangef, Rect, Ui, UiBuilder, Vec2, pos2, vec2};
use pickman_tokens::Color;

use super::cut_text::cut_text;
use super::look::IconOption;
use super::part::mark;
use crate::theme::{TextStyle, color32, paint_icon, report};

/// The measures of an entry, from the look of the component.
#[derive(Clone, Copy, Debug)]
pub struct EntryLook {
    pub padding: f32,
    /// Between the icon and the label.
    pub gap: f32,
    pub icon: f32,
    pub text: TextStyle,
}

/// What stands on an entry.
#[derive(Clone, Copy, Debug)]
pub struct Entry<'a> {
    pub id: Id,
    pub value: &'a str,
    pub label: &'a str,
    /// Only the icon is drawn.
    pub label_hidden: bool,
    pub icon: Option<&'a IconOption<'a>>,
}

/// The colours of what stands on an entry.
#[derive(Clone, Copy, Debug)]
pub struct EntryInk {
    /// Of the label and of an icon of the kit, as it is seen.
    pub seen: Color,
    /// What an icon of the application is given, and how much egui dims it, because nobody knows its other
    /// colours.
    pub own: (Color, f32),
}

impl Entry<'_> {
    /// What stands beside the label: the padding, and the icon with its gap.
    fn around(&self, look: EntryLook) -> f32 {
        let gap = if self.label_hidden { 0.0 } else { look.gap };
        2.0 * look.padding + self.icon.map_or(0.0, |_| look.icon + gap)
    }

    /// How wide it is, and at most as wide as `most`.
    fn width(&self, ui: &Ui, look: EntryLook, most: f32) -> f32 {
        let around = self.around(look);
        if self.label_hidden {
            return around;
        }
        let label = cut_text(ui, self.label, look.text, (most - around).max(0.0));
        around + label.width()
    }

    /// Paints it in the middle of `place`, and marks its icon as the part `icon`.
    pub fn paint(&self, ui: &mut Ui, place: Rect, look: EntryLook, ink: EntryInk) {
        let (_, icon) = self.draw(ui, place, look, ink);
        if let Some(icon) = icon {
            mark(ui, &format!("icon/{}", self.value), self.id.with("icon"), icon);
        }
    }

    /// Paints it once more in a pill, of which it is the part `chosenText`: the label with the icon. A screen
    /// reader gets neither, because the entry itself is announced.
    pub fn paint_chosen(&self, ui: &mut Ui, place: Rect, look: EntryLook, ink: EntryInk) {
        let (whole, _) = self.draw(ui, place, look, ink);
        let name = format!("chosenText/{}", self.value);
        mark(ui, &name, self.id.with("chosen text"), whole);
    }

    /// Gives the place of all of it, and that of the icon.
    fn draw(&self, ui: &mut Ui, place: Rect, look: EntryLook, ink: EntryInk) -> (Rect, Option<Rect>) {
        let around = self.around(look);
        let label = (!self.label_hidden)
            .then(|| cut_text(ui, self.label, look.text, (place.width() - around).max(0.0)));
        let content = around - 2.0 * look.padding + label.as_ref().map_or(0.0, |label| label.width());
        let mut left = place.center().x - content / 2.0;
        let (mut whole, mut painted) = (Rect::NOTHING, None);
        if let Some(icon) = self.icon {
            let corner = pos2(left, place.center().y - look.icon / 2.0);
            let square = Rect::from_min_size(corner, Vec2::splat(look.icon));
            match icon {
                IconOption::Kit(icon) => paint_icon(ui, *icon, square, ink.seen),
                IconOption::Own(draw) => {
                    let mut slot = ui.new_child(UiBuilder::new().max_rect(square));
                    let (color, opacity) = ink.own;
                    slot.multiply_opacity(opacity);
                    draw(&mut slot, square, color32(color));
                }
            }
            left += look.icon + look.gap;
            (whole, painted) = (square, Some(square));
        }
        if let Some(label) = label {
            whole = whole.union(label.paint_in(ui, place, left, ink.seen));
        }
        (whole, painted)
    }
}

/// Where the entries of a row stand.
#[derive(Clone, Debug)]
pub struct EntryRow {
    /// From where to where each goes, from the start of the row on.
    pub places: Vec<Rangef>,
    /// How wide all of them are, with the padding of the row.
    pub content: f32,
    /// How wide the row is. When its content is wider, it scrolls.
    pub width: f32,
}

impl EntryRow {
    /// Lays out the entries with `gap` between them and `padding` at both ends, in a parent that is
    /// `available` wide. With `stretch` the row takes all of it, and the entries are equally wide.
    #[must_use]
    pub fn lay_out(
        ui: &Ui,
        entries: &[Entry<'_>],
        look: EntryLook,
        [padding, gap]: [f32; 2],
        available: f32,
        stretch: bool,
    ) -> Self {
        let inner = (available - 2.0 * padding).max(0.0);
        let mut widths: Vec<_> = entries.iter().map(|entry| entry.width(ui, look, inner)).collect();
        let gaps = gap * entries.len().saturating_sub(1) as f32;
        if stretch && !widths.is_empty() {
            let share = (inner - gaps) / widths.len() as f32;
            let widest = widths.iter().copied().fold(share, f32::max);
            widths.fill(widest);
        }
        let mut left = padding;
        let mut places = Vec::new();
        for width in widths {
            // One as wide as the row can only stand whole in it from a pixel on, because the row scrolls by those.
            let pixel = 1.0 / ui.pixels_per_point();
            if width > available - pixel {
                left = (left / pixel).ceil() * pixel;
            }
            places.push(Rangef::new(left, left + width));
            left += width + gap;
        }
        let end = places.last().map_or(padding, |last| last.max);
        // What was divided and added up again is not the same to the last digit.
        let content = if stretch {
            (end + padding).max(available)
        } else {
            end + padding
        };
        // Its end is reached by whole pixels when it scrolls.
        let content = if content > available {
            content.ceil()
        } else {
            content
        };
        Self {
            places,
            content,
            width: if stretch {
                available
            } else {
                content.min(available)
            },
        }
    }

    /// The place of each entry in a row whose content begins at `start`. They are `height` high and stand
    /// `top` below its upper edge.
    #[must_use]
    pub fn rects(&self, start: Pos2, top: f32, height: f32) -> Vec<Rect> {
        let places = self.places.iter();
        places
            .map(|place| {
                let corner = start + vec2(place.min, top);
                Rect::from_min_size(corner, vec2(place.span(), height))
            })
            .collect()
    }

    /// What has to be seen of an entry: its place, and the focus line that reaches `ring` out of it. Of an entry
    /// that fills the row, the line lies outside of the row.
    #[must_use]
    pub fn shown(&self, index: usize, ring: f32) -> Rangef {
        let place = self.places[index];
        let beside = ((self.width - place.span()) / 2.0).max(0.0);
        let shown = place.expand(ring.min(beside));
        shown.intersection(Rangef::new(0.0, self.content))
    }
}

/// The ids of the entries of a group. Each comes from the value of its entry, so what egui and the kit remember
/// about it goes with it when it changes its place. Of several entries with one value, each has an id of its own.
#[must_use]
pub fn entry_ids(group: Id, part: &str, values: &[&str]) -> Vec<Id> {
    let entries = values.iter().enumerate();
    entries
        .map(|(index, value)| {
            let id = group.with((part, *value));
            match values[..index].iter().filter(|other| *other == value).count() {
                0 => id,
                before => id.with(before),
            }
        })
        .collect()
}

/// Whether each value stands there for the first time. Of two entries with one value, the first counts.
#[must_use]
pub fn first_with_each_value(values: &[&str]) -> Vec<bool> {
    let firsts = values.iter().enumerate();
    firsts
        .map(|(index, value)| !values[..index].contains(value))
        .collect()
}

/// Reports two entries with one value, and a chosen value that no entry has.
pub fn report_values(ui: &Ui, component: &str, values: &[&str], chosen: &[&str]) {
    if !cfg!(debug_assertions) {
        return;
    }
    let twice = first_with_each_value(values).iter().position(|first| !first);
    if let Some(index) = twice {
        let value = values[index];
        let place = format!("{component} \"{value}\"");
        report(
            ui.ctx(),
            &place,
            "two items have this value, and the first one counts.",
        );
    }
    for value in chosen {
        if !values.contains(value) {
            let message = format!("\"{value}\" is the value of no item.");
            report(ui.ctx(), component, &message);
        }
    }
}
