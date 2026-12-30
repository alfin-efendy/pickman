//! Where a panel stands beside its trigger, as section 2 of the components says under "Placing a panel".

/// A rectangle, in the unit of the screen. `top` grows downwards.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Place {
    pub left: f32,
    pub top: f32,
    pub width: f32,
    pub height: f32,
}

/// On which side of its trigger a panel stands.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Side {
    Top,
    Right,
    Bottom,
    Left,
}

/// Which ends of the panel and of the trigger lie on one line. The start is at the left, and at the top where the
/// panel stands beside its trigger.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Align {
    Start,
    Center,
    End,
}

/// How large a panel would like to be, and what it keeps free around it.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct PanelSize {
    pub width: f32,
    /// With all of its content, also when that is higher than the window.
    pub height: f32,
    /// Between the panel and its trigger.
    pub offset: f32,
    /// Between the panel and every edge of the window.
    pub edge_distance: f32,
}

/// Where a panel stands.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Placed {
    pub left: f32,
    pub top: f32,
    /// The side on which it really stands.
    pub side: Side,
    /// How high it may be. What is higher scrolls inside.
    pub max_height: f32,
}

impl Side {
    #[must_use]
    pub const fn opposite(self) -> Self {
        match self {
            Self::Top => Self::Bottom,
            Self::Right => Self::Left,
            Self::Bottom => Self::Top,
            Self::Left => Self::Right,
        }
    }

    /// The way that leads away from the trigger, across and down. A panel moves along it.
    #[must_use]
    pub const fn away(self) -> (f32, f32) {
        match self {
            Self::Top => (0.0, -1.0),
            Self::Right => (1.0, 0.0),
            Self::Bottom => (0.0, 1.0),
            Self::Left => (-1.0, 0.0),
        }
    }
}

/// The point from which a panel grows, as shares of its width and its height. It lies on the edge that faces the
/// trigger. `side` is the one on which the panel really stands.
#[must_use]
pub const fn grows_from(side: Side, align: Align) -> (f32, f32) {
    let along = match align {
        Align::Start => 0.0,
        Align::Center => 0.5,
        Align::End => 1.0,
    };
    match side {
        Side::Top => (along, 1.0),
        Side::Right => (0.0, along),
        Side::Bottom => (along, 0.0),
        Side::Left => (1.0, along),
    }
}

/// Finds the place of a panel beside its trigger.
///
/// - It goes to the other side when it does not fit on its own and there is more room there.
/// - It slides along its trigger until it keeps its distance to the edges of the window.
/// - What fits on neither side is as high as the room there is. When it is too wide, or when there is no room at
///   all, it stands in the window all the same, over its trigger.
/// - A trigger that has left the window takes its panel along.
#[must_use]
pub fn place_panel(trigger: Place, panel: PanelSize, window: Place, side: Side, align: Align) -> Placed {
    let (across, down) = (Span::across(window), Span::down(window));
    // As if the trigger stood at the edge behind which it has gone. Afterwards the panel follows it.
    let gone = (
        Span::across(trigger).beyond(across),
        Span::down(trigger).beyond(down),
    );
    let beside_x = Span::across(trigger).moved(-gone.0);
    let beside_y = Span::down(trigger).moved(-gone.1);
    let room_x = across.shrunk(panel.edge_distance);
    let room_y = down.shrunk(panel.edge_distance);

    let free = |side: Side| match side {
        Side::Top => beside_y.start - room_y.start - panel.offset,
        Side::Right => room_x.end - beside_x.end - panel.offset,
        Side::Bottom => room_y.end - beside_y.end - panel.offset,
        Side::Left => beside_x.start - room_x.start - panel.offset,
    };
    let needed = match side {
        Side::Top | Side::Bottom => panel.height,
        Side::Right | Side::Left => panel.width,
    };
    let side = if needed > free(side) && free(side.opposite()) > free(side) {
        side.opposite()
    } else {
        side
    };

    let max_height = match side {
        Side::Top | Side::Bottom if free(side) > 0.0 => free(side),
        _ => (room_y.end - room_y.start).max(0.0),
    };
    let height = panel.height.min(max_height);
    let (left, top) = match side {
        Side::Top => (
            beside_x.aligned(panel.width, align),
            beside_y.start - panel.offset - height,
        ),
        Side::Right => (beside_x.end + panel.offset, beside_y.aligned(height, align)),
        Side::Bottom => (beside_x.aligned(panel.width, align), beside_y.end + panel.offset),
        Side::Left => (
            beside_x.start - panel.offset - panel.width,
            beside_y.aligned(height, align),
        ),
    };
    Placed {
        left: room_x.keeps(left, panel.width) + gone.0,
        top: room_y.keeps(top, height) + gone.1,
        side,
        max_height,
    }
}

/// The same on a screen of which something covers the edges, such as a notch or an on-screen keyboard. `window` is
/// what is free of that. A trigger that is only covered has not left, so its panel stays at the edge that is free.
#[must_use]
pub fn place_panel_on_screen(
    trigger: Place,
    panel: PanelSize,
    window: Place,
    screen: Place,
    side: Side,
    align: Align,
) -> Placed {
    let across = seen_from(Span::across(trigger), Span::across(window), Span::across(screen));
    let down = seen_from(Span::down(trigger), Span::down(window), Span::down(screen));
    place_panel(across.0.with(down.0), panel, across.1.with(down.1), side, align)
}

/// Where a trigger and its window are for the panel, in one direction. One that is covered stands at the edge that is
/// free. One that is out of the screen has gone past that edge, so the window reaches as far there.
fn seen_from(trigger: Span, window: Span, screen: Span) -> (Span, Span) {
    let gone = trigger.beyond(screen);
    if gone == 0.0 {
        return (trigger.moved(-trigger.beyond(window)), window);
    }
    let window = if gone < 0.0 {
        Span {
            start: screen.start,
            ..window
        }
    } else {
        Span {
            end: screen.end,
            ..window
        }
    };
    (trigger, window)
}

/// From where to where something goes in one direction.
#[derive(Clone, Copy)]
struct Span {
    start: f32,
    end: f32,
}

impl Span {
    fn across(place: Place) -> Self {
        Self {
            start: place.left,
            end: place.left + place.width,
        }
    }

    fn down(place: Place) -> Self {
        Self {
            start: place.top,
            end: place.top + place.height,
        }
    }

    /// The rectangle that goes from here to there across, and down as `down` does.
    fn with(self, down: Self) -> Place {
        Place {
            left: self.start,
            top: down.start,
            width: self.end - self.start,
            height: down.end - down.start,
        }
    }

    fn moved(self, way: f32) -> Self {
        Self {
            start: self.start + way,
            end: self.end + way,
        }
    }

    fn shrunk(self, by: f32) -> Self {
        Self {
            start: self.start + by,
            end: self.end - by,
        }
    }

    /// How far it has gone past the point at which it still touches the window.
    fn beyond(self, window: Self) -> f32 {
        (self.start - window.end).max(0.0) + (self.end - window.start).min(0.0)
    }

    /// Where something of this size begins that lies beside it.
    fn aligned(self, size: f32, align: Align) -> f32 {
        match align {
            Align::Start => self.start,
            Align::Center => (self.start + self.end - size) / 2.0,
            Align::End => self.end - size,
        }
    }

    /// Where something begins that has to stay inside. Of what is larger, the end is outside.
    fn keeps(self, at: f32, size: f32) -> f32 {
        at.min(self.end - size).max(self.start)
    }
}

#[cfg(test)]
mod tests {
    use super::{Align, PanelSize, Place, Placed, Side, grows_from, place_panel, place_panel_on_screen};

    const WINDOW: Place = place(0.0, 0.0, 800.0, 600.0);
    /// In the middle of the window.
    const TRIGGER: Place = place(350.0, 284.0, 100.0, 32.0);
    const PANEL: PanelSize = panel(200.0, 120.0);

    const fn place(left: f32, top: f32, width: f32, height: f32) -> Place {
        Place {
            left,
            top,
            width,
            height,
        }
    }

    const fn panel(width: f32, height: f32) -> PanelSize {
        PanelSize {
            width,
            height,
            offset: 8.0,
            edge_distance: 8.0,
        }
    }

    fn at(placed: Placed) -> (Side, f32, f32) {
        (placed.side, placed.left, placed.top)
    }

    #[test]
    fn it_stands_beside_its_trigger_on_each_side() {
        let start = |side| at(place_panel(TRIGGER, PANEL, WINDOW, side, Align::Start));
        assert_eq!(start(Side::Bottom), (Side::Bottom, 350.0, 324.0));
        assert_eq!(start(Side::Top), (Side::Top, 350.0, 156.0));
        assert_eq!(start(Side::Right), (Side::Right, 458.0, 284.0));
        assert_eq!(start(Side::Left), (Side::Left, 142.0, 284.0));
    }

    #[test]
    fn it_lies_at_the_start_in_the_middle_or_at_the_end_of_its_trigger() {
        let of = |side, align| at(place_panel(TRIGGER, PANEL, WINDOW, side, align));
        assert_eq!(of(Side::Bottom, Align::Center), (Side::Bottom, 300.0, 324.0));
        assert_eq!(of(Side::Bottom, Align::End), (Side::Bottom, 250.0, 324.0));
        assert_eq!(of(Side::Right, Align::Center), (Side::Right, 458.0, 240.0));
        assert_eq!(of(Side::Right, Align::End), (Side::Right, 458.0, 196.0));
    }

    #[test]
    fn it_goes_to_the_other_side_when_it_does_not_fit_and_that_has_more_room() {
        let near = [
            (Side::Bottom, (350.0, 560.0), (Side::Top, 350.0, 432.0)),
            (Side::Top, (350.0, 10.0), (Side::Bottom, 350.0, 50.0)),
            (Side::Right, (690.0, 284.0), (Side::Left, 482.0, 284.0)),
            (Side::Left, (10.0, 284.0), (Side::Right, 118.0, 284.0)),
        ];
        for (side, (left, top), wanted) in near {
            let trigger = place(left, top, 100.0, 32.0);
            let placed = place_panel(trigger, PANEL, WINDOW, side, Align::Start);
            assert_eq!(at(placed), wanted, "{side:?}");
        }
    }

    #[test]
    fn it_stays_on_its_side_when_it_just_fits_and_when_the_other_one_has_less_room() {
        let below =
            |trigger, height| place_panel(trigger, panel(200.0, height), WINDOW, Side::Bottom, Align::Start);
        // 136 are left below the trigger, with 8 for the way there and 8 for the edge.
        let low = place(350.0, 432.0, 100.0, 32.0);
        assert_eq!(below(low, 120.0).side, Side::Bottom);
        assert_eq!(below(low, 120.5).side, Side::Top);

        let high = below(place(350.0, 200.0, 100.0, 32.0), 900.0);
        assert_eq!(
            (high.side, high.top, high.max_height),
            (Side::Bottom, 240.0, 352.0)
        );
    }

    #[test]
    fn it_takes_the_room_there_is_when_it_is_too_high() {
        let of = |side| {
            let placed = place_panel(TRIGGER, panel(200.0, 900.0), WINDOW, side, Align::Start);
            (placed.top, placed.max_height)
        };
        assert_eq!(of(Side::Bottom), (324.0, 268.0));
        assert_eq!(of(Side::Top), (8.0, 268.0));
        // Beside its trigger it has all of the window.
        assert_eq!(of(Side::Right), (8.0, 584.0));
    }

    #[test]
    fn it_slides_along_its_trigger_until_it_keeps_its_distance_to_the_edges() {
        let of = |(left, top), side, align| {
            let trigger = place(left, top, 100.0, 32.0);
            at(place_panel(trigger, PANEL, WINDOW, side, align))
        };
        let below = Side::Bottom;
        assert_eq!(of((690.0, 284.0), below, Align::Start), (below, 592.0, 324.0));
        assert_eq!(of((10.0, 284.0), below, Align::End), (below, 8.0, 324.0));
        let beside = Side::Right;
        assert_eq!(of((350.0, 560.0), beside, Align::Start), (beside, 458.0, 472.0));
        assert_eq!(of((350.0, 10.0), beside, Align::End), (beside, 458.0, 8.0));
    }

    #[test]
    fn what_fits_on_neither_side_stands_in_the_window_over_its_trigger() {
        let narrow = place(0.0, 0.0, 300.0, 600.0);
        let trigger = place(100.0, 284.0, 100.0, 32.0);
        let placed = place_panel(trigger, PANEL, narrow, Side::Right, Align::Start);
        assert_eq!(at(placed), (Side::Right, 92.0, 284.0));
        // And so does one whose trigger is as high as the window.
        let trigger = place(0.0, 0.0, 100.0, 600.0);
        let placed = place_panel(trigger, PANEL, narrow, Side::Bottom, Align::Start);
        assert_eq!((placed.top, placed.max_height), (472.0, 584.0));
    }

    #[test]
    fn it_stays_at_its_trigger_when_that_leaves_the_window() {
        let of = |left, top| {
            let trigger = place(left, top, 100.0, 32.0);
            at(place_panel(trigger, PANEL, WINDOW, Side::Bottom, Align::Start))
        };
        // The last of the trigger is at the upper edge, then it is gone.
        assert_eq!(of(350.0, -32.0), (Side::Bottom, 350.0, 8.0));
        assert_eq!(of(350.0, -132.0), (Side::Bottom, 350.0, -92.0));
        assert_eq!(of(350.0, 600.0), (Side::Top, 350.0, 472.0));
        assert_eq!(of(350.0, 700.0), (Side::Top, 350.0, 572.0));
        // Sideways it holds on to it too.
        assert_eq!(of(800.0, 284.0), (Side::Bottom, 592.0, 324.0));
        assert_eq!(of(850.0, 284.0), (Side::Bottom, 642.0, 324.0));
    }

    #[test]
    fn a_trigger_that_is_only_covered_keeps_its_panel_at_the_free_edge() {
        // A notch of 50 above and a keyboard of 200 below.
        let free = place(0.0, 50.0, 800.0, 350.0);
        let of = |top, side| {
            let trigger = place(350.0, top, 100.0, 32.0);
            at(place_panel_on_screen(
                trigger,
                PANEL,
                free,
                WINDOW,
                side,
                Align::Start,
            ))
        };
        // It stands beside a trigger that is in the open.
        assert_eq!(of(100.0, Side::Bottom), (Side::Bottom, 350.0, 140.0));
        // Then a piece of that is covered, then all of it, and in the end the last of it is at the edge.
        assert_eq!(of(20.0, Side::Bottom), (Side::Bottom, 350.0, 60.0));
        for top in [18.0, 10.0, 0.0, -32.0] {
            assert_eq!(of(top, Side::Bottom), (Side::Bottom, 350.0, 58.0), "{top}");
            assert_eq!(of(top, Side::Right), (Side::Right, 458.0, 58.0), "{top}");
        }
        for top in [400.0, 500.0, 600.0] {
            assert_eq!(of(top, Side::Bottom), (Side::Top, 350.0, 272.0), "{top}");
        }
        // Only what is out of the window takes its panel along, 8 away from it.
        assert_eq!(of(-33.0, Side::Bottom), (Side::Bottom, 350.0, 7.0));
        assert_eq!(of(601.0, Side::Bottom), (Side::Top, 350.0, 473.0));
        // Beside the notch nothing covers it.
        let trigger = place(-101.0, 100.0, 100.0, 32.0);
        let placed = place_panel_on_screen(trigger, PANEL, free, WINDOW, Side::Bottom, Align::Start);
        assert_eq!(at(placed), (Side::Bottom, 7.0, 140.0));
    }

    #[test]
    fn a_window_does_not_have_to_begin_at_nought() {
        let window = place(100.0, 50.0, 400.0, 300.0);
        let trigger = place(110.0, 300.0, 100.0, 32.0);
        let placed = place_panel(trigger, PANEL, window, Side::Bottom, Align::End);
        assert_eq!(at(placed), (Side::Top, 108.0, 172.0));
        assert_eq!(placed.max_height, 234.0);
    }

    #[test]
    fn it_grows_from_the_edge_that_faces_its_trigger() {
        assert_eq!(grows_from(Side::Bottom, Align::Start), (0.0, 0.0));
        assert_eq!(grows_from(Side::Top, Align::Center), (0.5, 1.0));
        assert_eq!(grows_from(Side::Right, Align::End), (0.0, 1.0));
        assert_eq!(grows_from(Side::Left, Align::Start), (1.0, 0.0));
    }

    #[test]
    fn it_moves_away_from_its_trigger() {
        let middle = |left: f32, top: f32, width: f32, height: f32| (left + width / 2.0, top + height / 2.0);
        for side in [Side::Top, Side::Right, Side::Bottom, Side::Left] {
            let placed = place_panel(TRIGGER, PANEL, WINDOW, side, Align::Center);
            let panel = middle(placed.left, placed.top, PANEL.width, PANEL.height);
            let trigger = middle(TRIGGER.left, TRIGGER.top, TRIGGER.width, TRIGGER.height);
            let (across, down) = side.away();
            let way = across * (panel.0 - trigger.0) + down * (panel.1 - trigger.1);
            assert!(way > 0.0, "{side:?}");
            assert_eq!(side.opposite().away(), (-across, -down));
        }
    }
}
