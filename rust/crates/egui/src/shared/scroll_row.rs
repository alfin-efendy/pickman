//! A row that scrolls sideways when it does not fit.

use egui::containers::scroll_area::ScrollBarVisibility;
use egui::style::{ScrollFadeStyle, ScrollStyle};
use egui::{Id, Rangef, Rect, ScrollArea, Ui, UiBuilder, Vec2};

use super::kept::{keep, kept};
use super::surface::Surface;

/// An entry that a row may have to show.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct RowEntry {
    pub entry: Id,
    /// From where to where it goes, from the start of the row on, with what has to be seen beside it.
    pub place: Rangef,
}

/// The entries that a row brings into view. The one with the focus comes when it is another one than before, and
/// so does the chosen one, also while the focus stays where it is.
#[derive(Clone, Copy, Debug, Default)]
pub struct ActiveEntries {
    pub focused: Option<RowEntry>,
    pub chosen: Option<RowEntry>,
    /// Whether a key of the group was pressed. Then the one with the focus comes in any case.
    pub by_key: bool,
}

#[derive(Clone, Copy)]
struct Last {
    focused: Option<Id>,
    chosen: Option<Id>,
    /// The one that was brought into view.
    shown: Option<RowEntry>,
    room: f32,
    /// How far the row was scrolled.
    offset: f32,
}

impl ActiveEntries {
    /// The one to have in view.
    fn to_show(self, last: Option<Last>) -> Option<RowEntry> {
        let Self {
            focused,
            chosen,
            by_key,
        } = self;
        let is_new = |entry: Option<RowEntry>, before: Option<Id>| {
            entry.is_some_and(|entry| Some(entry.entry) != before)
        };
        if by_key || is_new(focused, last.and_then(|last| last.focused)) {
            return focused;
        }
        if is_new(chosen, last.and_then(|last| last.chosen)) {
            return chosen;
        }
        let shown = last.and_then(|last| last.shown).map(|shown| shown.entry);
        let same = [focused, chosen].into_iter().flatten();
        let mut same = same.filter(|entry| Some(entry.entry) == shown);
        same.next().or(focused).or(chosen)
    }
}

/// Draws a row in all of `ui`, and scrolls it sideways when it is wider. When another entry becomes active, or
/// the one that was shown gets another place, it is in view at once. Afterwards the user may scroll it away.
pub fn scroll_row<R>(ui: &mut Ui, id: Id, active: ActiveEntries, draw: impl FnOnce(&mut Ui) -> R) -> R {
    let ctx = ui.ctx().clone();
    let room = ui.max_rect().width();
    let key = id.with("scroll row");
    let last = kept::<Last>(&ctx, key);
    let mut area = ScrollArea::horizontal()
        // egui itself keeps one state for all windows.
        .id_salt(("row", ctx.viewport_id()))
        .auto_shrink([false, true])
        .min_scrolled_width(0.0)
        .content_margin(0.0)
        // As on the web, only a text that is cut shows that there is more.
        .scroll_bar_visibility(ScrollBarVisibility::AlwaysHidden);
    let shown = active.to_show(last);
    let pixel = 1.0 / ctx.pixels_per_point();
    let needs_scroll = |entry: &RowEntry| {
        let Some((last, old)) = last.and_then(|last| Some((last, last.shown?))) else {
            return true;
        };
        let gained_focus = active.focused.is_some_and(|it| Some(it.entry) != last.focused);
        if active.by_key || old.entry != entry.entry || gained_focus {
            return true;
        }
        // Follow a change of place only while the entry was in view. A user who scrolled it away
        // should not be taken back when another label changes width.
        let was_in_view = in_view(last.offset, old.place, last.room, pixel);
        (old != *entry || last.room != room) && (last.offset - was_in_view).abs() < pixel
    };
    if let Some(entry) = shown.filter(needs_scroll) {
        let at = last.map_or(0.0, |last| last.offset);
        area = area.horizontal_scroll_offset(in_view(at, entry.place, room, pixel));
    }
    let drawn = ui.scope(|ui| {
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
    let drawn = drawn.inner;
    let now = Last {
        focused: active.focused.map(|entry| entry.entry),
        chosen: active.chosen.map(|entry| entry.entry),
        shown,
        room,
        offset: drawn.state.clamped_offset().x,
    };
    keep(&ctx, key, now);
    drawn.inner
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
pub(super) fn in_view(at: f32, place: Rangef, room: f32, pixel: f32) -> f32 {
    // egui scrolls by whole pixels, and would cut off a part of one.
    let after = ((place.max - room) / pixel).ceil() * pixel;
    let before = (place.min / pixel).floor() * pixel;
    at.max(after).min(before).max(0.0)
}

#[cfg(test)]
mod tests {
    use super::{ActiveEntries, Last, RowEntry, in_view};
    use egui::{Id, Rangef};

    #[test]
    fn it_moves_no_further_than_it_has_to() {
        let in_view = |at, place, room| in_view(at, place, room, 1.0);
        let place = Rangef::new(100.0, 150.0);
        assert_eq!(in_view(60.0, place, 100.0), 60.0, "it is in view");
        assert_eq!(in_view(0.0, place, 100.0), 50.0, "it stands behind the end");
        assert_eq!(in_view(120.0, place, 100.0), 100.0, "it stands before the start");
        assert_eq!(in_view(0.0, place, 20.0), 100.0, "it is wider than the row");
        assert_eq!(in_view(30.0, Rangef::new(-4.0, 20.0), 100.0), 0.0);
        assert_eq!(in_view(0.0, Rangef::new(90.2, 150.2), 100.0), 51.0);
        assert_eq!(in_view(99.0, Rangef::new(90.2, 150.2), 100.0), 90.0);
    }

    #[test]
    fn it_scrolls_by_the_pixels_of_the_screen() {
        assert_eq!(in_view(0.0, Rangef::new(90.0, 150.2), 100.0, 0.5), 50.5);
        assert_eq!(in_view(99.0, Rangef::new(90.7, 150.0), 100.0, 0.5), 90.5);
    }

    #[test]
    fn what_changed_last_is_shown() {
        let entry = |name: &str| RowEntry {
            entry: Id::unique(name),
            place: Rangef::new(0.0, 10.0),
        };
        let [a, b, c] = ["a", "b", "c"].map(entry);
        let last = |focused: Option<RowEntry>, chosen: Option<RowEntry>, shown: RowEntry| {
            Some(Last {
                focused: focused.map(|entry| entry.entry),
                chosen: chosen.map(|entry| entry.entry),
                shown: Some(shown),
                room: 100.0,
                offset: 0.0,
            })
        };
        let show = |focused, chosen, by_key, last| {
            let active = ActiveEntries {
                focused,
                chosen,
                by_key,
            };
            active.to_show(last)
        };
        let (at_a, at_b) = (last(Some(a), Some(a), a), last(Some(a), Some(b), b));
        assert_eq!(
            show(None, Some(b), false, None),
            Some(b),
            "at first the chosen one"
        );
        assert_eq!(
            show(Some(a), Some(b), false, at_a),
            Some(b),
            "the application chose it"
        );
        assert_eq!(show(Some(a), Some(b), false, at_b), Some(b), "and it stays");
        assert_eq!(show(Some(c), Some(b), false, at_b), Some(c), "the focus went on");
        assert_eq!(show(Some(a), Some(b), true, at_b), Some(a), "a key was pressed");
        assert_eq!(show(None, Some(a), false, at_a), Some(a), "the focus has left");
        assert_eq!(show(None, None, false, at_a), None);
    }
}
