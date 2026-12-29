//! Moving between the entries of a group with the keyboard.

/// The keys that move in a group.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum GroupKey {
    ArrowLeft,
    ArrowRight,
    ArrowUp,
    ArrowDown,
    Home,
    End,
}

/// Which arrow keys move in a group.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum GroupDirection {
    /// The entries stand beside each other: left and right.
    Row,
    /// They stand below each other: up and down.
    Column,
    /// All four.
    Both,
}

/// How the keys move in a group.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct GroupOptions {
    pub direction: GroupDirection,
    /// Whether the arrow at the last entry goes to the first one, and the other way round.
    pub wraps: bool,
}

/// The entry that a key leads to, or nothing when it leads nowhere.
///
/// `disabled` says of each entry whether it is skipped, and `active` is the one that has the focus. Without
/// one, an arrow comes in from its own end.
#[must_use]
pub fn next_in_group(
    disabled: &[bool],
    active: Option<usize>,
    key: GroupKey,
    options: GroupOptions,
) -> Option<usize> {
    let count = disabled.len();
    let is_enabled = |index: &usize| !disabled[*index];
    let in_row = options.direction != GroupDirection::Column;
    let in_column = options.direction != GroupDirection::Row;
    let is_forward = match key {
        GroupKey::Home => return (0..count).find(is_enabled),
        GroupKey::End => return (0..count).rev().find(is_enabled),
        GroupKey::ArrowRight if in_row => true,
        GroupKey::ArrowDown if in_column => true,
        GroupKey::ArrowLeft if in_row => false,
        GroupKey::ArrowUp if in_column => false,
        _ => return None,
    };
    // Those on the way to the end first, then the ones from the other end up to where it began.
    if is_forward {
        let start = active.map_or(0, |active| active + 1).min(count);
        let around = 0..if options.wraps { start } else { 0 };
        (start..count).chain(around).find(is_enabled)
    } else {
        let start = active.unwrap_or(count).min(count);
        let around = if options.wraps { start } else { count }..count;
        (0..start).rev().chain(around.rev()).find(is_enabled)
    }
}

#[cfg(test)]
mod tests {
    use super::GroupKey::{ArrowDown, ArrowLeft, ArrowRight, ArrowUp, End, Home};
    use super::{GroupDirection, GroupKey, GroupOptions, next_in_group};

    const ALL: [bool; 3] = [false; 3];

    /// Where a key leads from an entry of a group with this direction, which wraps or not.
    fn from(
        disabled: &[bool],
        active: usize,
        key: GroupKey,
        direction: GroupDirection,
        wraps: bool,
    ) -> Option<usize> {
        next_in_group(disabled, Some(active), key, GroupOptions { direction, wraps })
    }

    #[test]
    fn a_row_moves_with_left_and_right_and_a_column_with_up_and_down() {
        use GroupDirection::{Both, Column, Row};
        for (direction, wanted) in [
            (Row, [Some(2), Some(0), None, None]),
            (Column, [None, None, Some(2), Some(0)]),
            (Both, [Some(2), Some(0), Some(2), Some(0)]),
        ] {
            let keys = [ArrowRight, ArrowLeft, ArrowDown, ArrowUp];
            let found = keys.map(|key| from(&ALL, 1, key, direction, true));
            assert_eq!(found, wanted, "{direction:?}");
        }
    }

    #[test]
    fn at_the_ends_it_goes_round_only_when_it_wraps() {
        for (direction, next, before) in [
            (GroupDirection::Row, ArrowRight, ArrowLeft),
            (GroupDirection::Column, ArrowDown, ArrowUp),
        ] {
            assert_eq!(from(&ALL, 2, next, direction, true), Some(0));
            assert_eq!(from(&ALL, 0, before, direction, true), Some(2));
            assert_eq!(from(&ALL, 2, next, direction, false), None);
            assert_eq!(from(&ALL, 0, before, direction, false), None);
        }
    }

    #[test]
    fn disabled_entries_are_skipped_also_on_the_way_round() {
        let row = GroupDirection::Row;
        let middle = [false, true, false];
        assert_eq!(from(&middle, 0, ArrowRight, row, false), Some(2));
        assert_eq!(from(&middle, 2, ArrowLeft, row, false), Some(0));
        let ends = [true, false, false, true];
        assert_eq!(from(&ends, 2, ArrowRight, row, true), Some(1));
        assert_eq!(from(&ends, 1, ArrowLeft, row, true), Some(2));
        assert_eq!(from(&ends, 2, ArrowRight, row, false), None);
        assert_eq!(from(&ends, 1, ArrowLeft, row, false), None);
    }

    #[test]
    fn home_and_end_go_to_the_first_and_the_last_that_is_not_disabled() {
        let ends = [true, false, false, false, true];
        for direction in [GroupDirection::Row, GroupDirection::Column, GroupDirection::Both] {
            for wraps in [true, false] {
                assert_eq!(from(&ends, 2, Home, direction, wraps), Some(1));
                assert_eq!(from(&ends, 2, End, direction, wraps), Some(3));
            }
        }
    }

    #[test]
    fn without_an_active_entry_an_arrow_comes_in_from_its_own_end() {
        let options = GroupOptions {
            direction: GroupDirection::Row,
            wraps: true,
        };
        let ends = [true, false, false, true];
        assert_eq!(next_in_group(&ends, None, ArrowRight, options), Some(1));
        assert_eq!(next_in_group(&ends, None, ArrowLeft, options), Some(2));
    }

    #[test]
    fn a_group_without_an_enabled_entry_leads_nowhere() {
        let options = GroupOptions {
            direction: GroupDirection::Row,
            wraps: true,
        };
        for key in [ArrowLeft, ArrowRight, Home, End] {
            assert_eq!(next_in_group(&[true, true], Some(0), key, options), None);
            assert_eq!(next_in_group(&[], None, key, options), None);
        }
    }
}
