//! Moving the focus in a group of items with the arrow keys.

/// Which keys to handle.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum GroupKey {
    Next,
    Previous,
    First,
    Last,
}

/// Options for navigating in a group.
#[derive(Clone, Copy, Debug)]
pub struct GroupOptions {
    /// Whether to wrap around at the ends.
    pub wrap: bool,
}

impl Default for GroupOptions {
    fn default() -> Self {
        Self { wrap: true }
    }
}

/// The next enabled entry in a group, or `None` when there is none.
///
/// `entries` is how many entries there are, `active` is the one that has the focus (may be `None`
/// for the first visit), and `disabled` says which entries are disabled.
///
/// With `wrap`, ArrowRight from the last goes to the first, and ArrowLeft from the first to the last.
/// Home and End never wrap.
#[must_use]
pub fn next_in_group(
    entries: usize,
    active: Option<usize>,
    key: GroupKey,
    disabled: &[bool],
    options: GroupOptions,
) -> Option<usize> {
    if entries == 0 {
        return None;
    }
    let enabled = |i: usize| i < entries && !disabled.get(i).copied().unwrap_or(false);

    match key {
        GroupKey::First => (0..entries).find(|i| enabled(*i)),
        GroupKey::Last => (0..entries).rev().find(|i| enabled(*i)),
        GroupKey::Next => {
            let start = active.map_or(0, |a| a + 1);
            // Try from start to end.
            if let Some(i) = (start..entries).find(|i| enabled(*i)) {
                return Some(i);
            }
            // Wrap around if allowed.
            if options.wrap {
                (0..start.min(entries)).find(|i| enabled(*i))
            } else {
                None
            }
        }
        GroupKey::Previous => {
            let start = active.unwrap_or(entries.saturating_sub(1));
            // Try from start-1 backwards.
            if start > 0
                && let Some(i) = (0..start).rev().find(|i| enabled(*i))
            {
                return Some(i);
            }
            // Wrap around if allowed.
            if options.wrap {
                let from = active.unwrap_or(entries);
                (from..entries).rev().find(|i| enabled(*i))
            } else {
                None
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn no_disabled(n: usize) -> Vec<bool> {
        vec![false; n]
    }

    #[test]
    fn next_wraps_from_end_to_start() {
        let d = no_disabled(3);
        let result = next_in_group(3, Some(2), GroupKey::Next, &d, GroupOptions::default());
        assert_eq!(result, Some(0));
    }

    #[test]
    fn previous_wraps_from_start_to_end() {
        let d = no_disabled(3);
        let result = next_in_group(3, Some(0), GroupKey::Previous, &d, GroupOptions::default());
        assert_eq!(result, Some(2));
    }

    #[test]
    fn next_skips_disabled() {
        let d = vec![false, true, false];
        let result = next_in_group(3, Some(0), GroupKey::Next, &d, GroupOptions::default());
        assert_eq!(result, Some(2));
    }

    #[test]
    fn previous_skips_disabled() {
        let d = vec![false, true, false];
        let result = next_in_group(3, Some(2), GroupKey::Previous, &d, GroupOptions::default());
        assert_eq!(result, Some(0));
    }

    #[test]
    fn first_skips_disabled_at_start() {
        let d = vec![true, false, false];
        let result = next_in_group(3, Some(2), GroupKey::First, &d, GroupOptions::default());
        assert_eq!(result, Some(1));
    }

    #[test]
    fn last_skips_disabled_at_end() {
        let d = vec![false, false, true];
        let result = next_in_group(3, Some(0), GroupKey::Last, &d, GroupOptions::default());
        assert_eq!(result, Some(1));
    }

    #[test]
    fn all_disabled_gives_none() {
        let d = vec![true, true, true];
        let result = next_in_group(3, Some(0), GroupKey::Next, &d, GroupOptions::default());
        assert_eq!(result, None);
    }

    #[test]
    fn empty_group_gives_none() {
        let result = next_in_group(0, None, GroupKey::Next, &[], GroupOptions::default());
        assert_eq!(result, None);
    }

    #[test]
    fn no_active_starts_at_first_enabled() {
        let d = vec![true, false, false];
        let result = next_in_group(3, None, GroupKey::Next, &d, GroupOptions::default());
        assert_eq!(result, Some(1));
    }

    #[test]
    fn without_wrap_stops_at_end() {
        let d = no_disabled(3);
        let opts = GroupOptions { wrap: false };
        let result = next_in_group(3, Some(2), GroupKey::Next, &d, opts);
        assert_eq!(result, None);
    }

    #[test]
    fn without_wrap_stops_at_start() {
        let d = no_disabled(3);
        let opts = GroupOptions { wrap: false };
        let result = next_in_group(3, Some(0), GroupKey::Previous, &d, opts);
        assert_eq!(result, None);
    }
}
