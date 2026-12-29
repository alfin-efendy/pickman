//! A row that scrolls sideways when it does not fit.

use egui::containers::scroll_area::ScrollBarVisibility;
use egui::style::{ScrollFadeStyle, ScrollStyle};
use egui::{Id, Rangef, Rect, ScrollArea, Ui, UiBuilder, Vec2};

use super::surface::Surface;

/// The entry that a row keeps in view.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct ActiveEntry {
    pub entry: Id,
    /// From where to where it goes, from the start of the row on, with what has to be seen beside it.
    pub place: Rangef,
}

#[derive(Clone, Copy)]
struct Last {
    active: ActiveEntry,
    room: f32,
}

/// Draws a row in all of `ui`, and scrolls it sideways when it is wider. When another entry becomes active, or
/// the active one gets another place, it is in view at once. Afterwards the user may scroll it away.
pub fn scroll_row<R>(ui: &mut Ui, id: Id, active: Option<ActiveEntry>, draw: impl FnOnce(&mut Ui) -> R) -> R {
    let room = ui.max_rect().width();
    let (last, offset) = (id.with("last"), id.with("offset"));
    let mut area = ScrollArea::horizontal()
        .id_salt("row")
        .auto_shrink([false, true])
        .min_scrolled_width(0.0)
        .content_margin(0.0)
        // As on the web, only a text that is cut shows that there is more.
        .scroll_bar_visibility(ScrollBarVisibility::AlwaysHidden);
    if let Some(active) = active {
        let known = ui.data(|data| data.get_temp::<Last>(last));
        if !known.is_some_and(|last| last.active == active && last.room == room) {
            let at = ui.data(|data| data.get_temp(offset)).unwrap_or(0.0);
            area = area.horizontal_scroll_offset(in_view(at, active.place, room));
            ui.data_mut(|data| data.insert_temp(last, Last { active, room }));
        }
    }
    let shown = ui.scope(|ui| {
        let spacing = ui.spacing_mut();
        spacing.item_spacing = Vec2::ZERO;
        spacing.scroll = ScrollStyle {
            // It would lay the colour of the application over the row.
            fade: ScrollFadeStyle {
                strength: 0.0,
                ..ScrollFadeStyle::default()
            },
            ..ScrollStyle::floating()
        };
        area.show(ui, draw)
    });
    let shown = shown.inner;
    ui.data_mut(|data| data.insert_temp(offset, shown.state.clamped_offset().x));
    shown.inner
}

/// Paints the focus line of an entry. It reaches out of the `row`, which would cut it off, so it is painted
/// behind it. Of an entry that the user has scrolled away it is cut off at the ends of the row all the same.
pub fn ring_in_row(ui: &mut Ui, id: Id, row: Rect, entry: Rect, line: Surface) {
    let mut outside = ui.new_child(UiBuilder::new().max_rect(row));
    outside.shrink_clip_rect(row.expand(line.ring_gap + line.ring_width));
    line.paint(&outside, id, entry);
}

/// How far a row is scrolled, so that `place` is in a window of the width `room`. It moves no further than it
/// has to. Of a place that is wider, the start is seen.
fn in_view(at: f32, place: Rangef, room: f32) -> f32 {
    // egui scrolls by whole pixels, and would cut off a part of one.
    at.max((place.max - room).ceil()).min(place.min.floor()).max(0.0)
}

#[cfg(test)]
mod tests {
    use super::in_view;
    use egui::Rangef;

    #[test]
    fn it_moves_no_further_than_it_has_to() {
        let place = Rangef::new(100.0, 150.0);
        assert_eq!(in_view(60.0, place, 100.0), 60.0, "it is in view");
        assert_eq!(in_view(0.0, place, 100.0), 50.0, "it stands behind the end");
        assert_eq!(in_view(120.0, place, 100.0), 100.0, "it stands before the start");
        assert_eq!(in_view(0.0, place, 20.0), 100.0, "it is wider than the row");
        assert_eq!(in_view(30.0, Rangef::new(-4.0, 20.0), 100.0), 0.0);
        assert_eq!(in_view(0.0, Rangef::new(90.2, 150.2), 100.0), 51.0);
        assert_eq!(in_view(99.0, Rangef::new(90.2, 150.2), 100.0), 90.0);
    }
}
