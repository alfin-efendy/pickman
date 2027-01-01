//! Being there and leaving: whether a panel comes in, stands, goes or is gone, and how far it is. It knows neither
//! a clock nor what is drawn.

use crate::spring::{MotionStart, MotionState, Transition, transition_at};

#[derive(Clone, Copy, Debug, Default, Eq, PartialEq)]
pub enum PresenceStage {
    Entering,
    Open,
    /// It is still seen, but takes no input and is not announced.
    Leaving,
    #[default]
    Gone,
}

/// How one property of a panel goes, such as its opacity: when it opens, and when it closes.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Passage {
    /// Where it begins when the panel was gone.
    pub from: f64,
    /// Where it is while the panel stands there.
    pub at_rest: f64,
    /// Where it goes when the panel leaves.
    pub to: f64,
    pub enters: Transition,
    pub leaves: Transition,
}

/// Whether a panel is there, with the progress of each of its `N` properties.
///
/// When it opens again while it leaves, or closes while it enters, it turns round from where it is, and takes the
/// whole time of its new way.
#[derive(Clone, Copy, Debug)]
pub struct Presence<const N: usize> {
    stage: PresenceStage,
    ways: [Way; N],
    /// The values at the last step.
    progress: [f64; N],
}

/// A property on its way.
#[derive(Clone, Copy, Debug)]
struct Way {
    start: MotionStart,
    /// None while it rests.
    transition: Option<Transition>,
    /// In milliseconds.
    began: f64,
}

impl Way {
    const fn at_rest(target: f64) -> Self {
        Self {
            start: MotionStart {
                position: target,
                target,
                speed: 0.0,
            },
            transition: None,
            began: 0.0,
        }
    }

    fn state(&self, now: f64) -> Option<MotionState> {
        let transition = self.transition?;
        Some(transition_at(transition, self.start, now - self.began))
    }

    /// Where it is, to go on from there.
    fn now(&self, now: f64) -> MotionStart {
        self.state(now).map_or(self.start, |state| MotionStart {
            position: state.position,
            target: self.start.target,
            speed: state.speed,
        })
    }

    fn rests(&self, now: f64) -> bool {
        self.state(now).is_none_or(|state| state.settled)
    }
}

impl<const N: usize> Default for Presence<N> {
    fn default() -> Self {
        Self {
            stage: PresenceStage::Gone,
            ways: [Way::at_rest(0.0); N],
            progress: [0.0; N],
        }
    }
}

impl<const N: usize> Presence<N> {
    /// Where the panel is at `now`, in milliseconds of any clock that does not go back. `jumps` says for each
    /// property whether it is at its end at once, as a scale is under reduced motion. It may be asked several
    /// times at one moment.
    pub fn step(
        &mut self,
        is_open: bool,
        now: f64,
        passages: &[Passage; N],
        jumps: [bool; N],
    ) -> PresenceStage {
        let is_new = self.stage == PresenceStage::Gone;
        if is_new && !is_open {
            return self.stage;
        }
        let turns = match self.stage {
            PresenceStage::Entering | PresenceStage::Open => !is_open,
            PresenceStage::Leaving | PresenceStage::Gone => is_open,
        };
        let mut rests = true;
        for (index, (way, passage)) in self.ways.iter_mut().zip(passages).enumerate() {
            let (target, transition) = if is_open {
                (passage.at_rest, passage.enters)
            } else {
                (passage.to, passage.leaves)
            };
            if turns {
                let mut start = way.now(now);
                if is_new {
                    start = Way::at_rest(passage.from).start;
                }
                *way = Way {
                    start: MotionStart { target, ..start },
                    transition: Some(transition),
                    began: now,
                };
            }
            if jumps[index] {
                *way = Way::at_rest(target);
            }
            self.progress[index] = way.now(now).position;
            rests &= way.rests(now);
        }
        self.stage = match (is_open, rests) {
            (true, true) => PresenceStage::Open,
            (true, false) => PresenceStage::Entering,
            (false, false) => PresenceStage::Leaving,
            (false, true) => PresenceStage::Gone,
        };
        self.stage
    }

    #[must_use]
    pub const fn stage(&self) -> PresenceStage {
        self.stage
    }

    /// The value of each property at the last step.
    #[must_use]
    pub const fn progress(&self) -> [f64; N] {
        self.progress
    }
}

#[cfg(test)]
mod tests {
    use core::time::Duration;

    use pickman_tokens::Cubic;

    use super::PresenceStage::{Entering, Gone, Leaving, Open};
    use super::{Passage, Presence, PresenceStage};
    use crate::spring::{Spring, Transition};

    /// Along a straight line, so that the values can be told by heart.
    const fn over(ms: u64) -> Transition {
        Transition::Timed {
            duration: Duration::from_millis(ms),
            curve: Cubic::new(0.0, 0.0, 1.0, 1.0),
        }
    }

    const OPACITY: Passage = Passage {
        from: 0.0,
        at_rest: 1.0,
        to: 0.0,
        enters: over(100),
        leaves: over(100),
    };
    /// As that of a Popover: it leaves another way than it came.
    const TRAVEL: Passage = Passage {
        from: -6.0,
        at_rest: 0.0,
        to: 3.0,
        enters: over(200),
        leaves: over(100),
    };
    const BOTH: [Passage; 2] = [OPACITY, TRAVEL];
    const MOVES: [bool; 2] = [false, false];

    #[track_caller]
    fn assert_at(presence: &Presence<2>, stage: PresenceStage, wanted: [f64; 2]) {
        assert_eq!(presence.stage(), stage);
        let progress = presence.progress();
        let is_near = progress
            .iter()
            .zip(wanted)
            .all(|(got, wanted)| (got - wanted).abs() < 1e-6);
        assert!(is_near, "{progress:?} against {wanted:?}");
    }

    /// Steps through moments without anything that jumps.
    fn stepping() -> impl FnMut(bool, f64) -> Presence<2> {
        let mut presence = Presence::default();
        move |is_open, now| {
            presence.step(is_open, now, &BOTH, MOVES);
            presence
        }
    }

    #[test]
    fn a_panel_that_was_never_open_is_gone() {
        assert_eq!(stepping()(false, 50.0).stage(), Gone);
    }

    #[test]
    fn it_enters_stands_leaves_and_is_gone() {
        let mut step = stepping();
        assert_at(&step(true, 1000.0), Entering, [0.0, -6.0]);
        assert_at(&step(true, 1050.0), Entering, [0.5, -4.5]);
        assert_at(&step(true, 1150.0), Entering, [1.0, -1.5]);
        assert_at(&step(true, 1200.0), Open, [1.0, 0.0]);
        assert_at(&step(true, 9000.0), Open, [1.0, 0.0]);
        assert_at(&step(false, 9100.0), Leaving, [1.0, 0.0]);
        assert_at(&step(false, 9150.0), Leaving, [0.5, 1.5]);
        assert_eq!(step(false, 9200.0).stage(), Gone);
        // The next time it begins from the start.
        assert_at(&step(true, 9300.0), Entering, [0.0, -6.0]);
    }

    #[test]
    fn it_turns_round_from_where_it_is() {
        let mut step = stepping();
        step(true, 0.0);
        step(true, 500.0);
        step(false, 1000.0);
        assert_at(&step(false, 1040.0), Leaving, [0.6, 1.2]);
        assert_at(&step(true, 1040.0), Entering, [0.6, 1.2]);
        assert_at(&step(true, 1090.0), Entering, [0.8, 0.9]);
        // And it turns round once more.
        assert_at(&step(false, 1090.0), Leaving, [0.8, 0.9]);
        assert_at(&step(false, 1140.0), Leaving, [0.4, 1.95]);
        assert_eq!(step(false, 1190.0).stage(), Gone);
    }

    #[test]
    fn it_can_be_asked_several_times_at_one_moment() {
        let mut step = stepping();
        for _ in 0..3 {
            step(true, 0.0);
        }
        step(true, 50.0);
        assert_at(&step(true, 50.0), Entering, [0.5, -4.5]);
    }

    #[test]
    fn what_jumps_is_at_its_end_and_the_rest_goes_on() {
        let mut presence = Presence::default();
        presence.step(true, 0.0, &BOTH, MOVES);
        presence.step(true, 40.0, &BOTH, [false, true]);
        assert_at(&presence, Entering, [0.4, 0.0]);
        presence.step(true, 60.0, &BOTH, MOVES);
        assert_at(&presence, Entering, [0.6, 0.0]);
        presence.step(true, 100.0, &BOTH, MOVES);
        assert_at(&presence, Open, [1.0, 0.0]);
        // Without any motion it is there at once, and gone at once.
        assert_eq!(presence.step(false, 200.0, &BOTH, [true, true]), Gone);
        assert_eq!(presence.step(true, 200.0, &BOTH, [true, true]), Open);
        assert_at(&presence, Open, [1.0, 0.0]);
    }

    #[test]
    fn a_spring_keeps_its_speed_when_it_turns_round() {
        let spring = Transition::Spring(Spring {
            stiffness: 300.0,
            damping: 20.0,
            mass: 1.0,
        });
        let rises = [Passage {
            from: 20.0,
            at_rest: 0.0,
            to: 20.0,
            enters: spring,
            leaves: spring,
        }];
        let mut presence = Presence::default();
        presence.step(true, 0.0, &rises, [false]);
        presence.step(true, 60.0, &rises, [false]);
        let [turned] = presence.progress();
        presence.step(false, 60.0, &rises, [false]);
        presence.step(false, 62.0, &rises, [false]);
        let [after] = presence.progress();
        assert!(after < turned, "it still rises a little: {after} behind {turned}");
    }
}
