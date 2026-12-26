//! Where a movement is at a moment. A spring is solved exactly, not step by step, so a long frame
//! lands where many short ones would have. The cases stand in `design/vectors/springs.json`.

use core::time::Duration;

use pickman_tokens::Cubic;

use crate::curve::{curve_at, curve_slope_at};

/// A spring as the tokens write it. `damping` is the coefficient, not the ratio.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Spring {
    pub stiffness: f32,
    pub damping: f32,
    pub mass: f32,
}

/// How a movement goes: on a spring, or for a fixed time along a curve.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Transition {
    Spring(Spring),
    Timed { duration: Duration, curve: Cubic },
}

/// Where a movement begins and where it goes. `speed` is per second, in the unit of the position.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct MotionStart {
    pub position: f64,
    pub target: f64,
    pub speed: f64,
}

/// Where a movement is. Once it has settled, it is exactly at its target and rests.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct MotionState {
    pub position: f64,
    pub speed: f64,
    pub settled: bool,
}

/// A spring has settled when it will never again be further from its target than this.
const SETTLED_WITHIN: f64 = 0.000_05;

/// The spring `ms` milliseconds after `start`.
#[must_use]
pub fn spring_at(spring: Spring, start: MotionStart, ms: f64) -> MotionState {
    let time = ms.max(0.0) / 1000.0;
    let mass = f64::from(spring.mass);
    let decay = f64::from(spring.damping) / (2.0 * mass);
    let frequency = (f64::from(spring.stiffness) / mass).sqrt();
    let form = decay * decay - frequency * frequency;
    let from = start.position - start.target;

    let (distance, speed) = if form < 0.0 {
        // Below the critical damping: it swings around its target.
        let swing = (-form).sqrt();
        let b = (start.speed + decay * from) / swing;
        let left = (-decay * time).exp();
        let (sin, cos) = (swing * time).sin_cos();
        (
            left * (from * cos + b * sin),
            left * ((b * swing - decay * from) * cos - (from * swing + decay * b) * sin),
        )
    } else if form == 0.0 {
        let b = start.speed + decay * from;
        let left = (-decay * time).exp();
        (left * (from + b * time), left * (b - decay * (from + b * time)))
    } else {
        // Above it: two parts that fade at two rates.
        let apart = form.sqrt();
        let (slow, fast) = (apart - decay, -apart - decay);
        let a = (start.speed - fast * from) / (slow - fast);
        let slow_part = a * (slow * time).exp();
        let fast_part = (from - a) * (fast * time).exp();
        (slow_part + fast_part, slow * slow_part + fast * fast_part)
    };

    // What is left of its energy, as a distance. It never grows, so a settled spring stays settled.
    if distance.hypot(speed / frequency) <= SETTLED_WITHIN {
        return at_rest(start.target);
    }
    MotionState {
        position: start.target + distance,
        speed,
        settled: false,
    }
}

/// The movement `ms` milliseconds after `start`. A curve begins with its own speed: only a spring
/// takes over `start.speed`.
#[must_use]
pub fn transition_at(transition: Transition, start: MotionStart, ms: f64) -> MotionState {
    let (duration, curve) = match transition {
        Transition::Spring(spring) => return spring_at(spring, start, ms),
        Transition::Timed { duration, curve } => (duration.as_secs_f64() * 1000.0, curve),
    };
    let time = ms.max(0.0);
    if time >= duration {
        return at_rest(start.target);
    }
    let way = start.target - start.position;
    let share = time / duration;
    MotionState {
        position: start.position + way * curve_at(curve, share),
        speed: way * curve_slope_at(curve, share) * 1000.0 / duration,
        settled: false,
    }
}

fn at_rest(target: f64) -> MotionState {
    MotionState {
        position: target,
        speed: 0.0,
        settled: true,
    }
}

#[cfg(test)]
mod tests {
    use super::{MotionStart, MotionState, Spring, Transition, spring_at, transition_at};
    use core::time::Duration;
    use pickman_tokens::Motion;

    const PRESS: Spring = Spring {
        stiffness: 500.0,
        damping: 30.0,
        mass: 0.6,
    };
    const GLIDE: Spring = Spring {
        stiffness: 360.0,
        damping: 32.0,
        mass: 0.6,
    };
    const CRITICAL: Spring = Spring {
        stiffness: 100.0,
        damping: 20.0,
        mass: 1.0,
    };

    /// One spring for each form of the solution: damping below, above and at the critical one.
    const FORMS: [Spring; 3] = [PRESS, GLIDE, CRITICAL];

    const FROM_REST: MotionStart = MotionStart {
        position: 0.0,
        target: 1.0,
        speed: 0.0,
    };

    /// A movement of 20 along the curve `standard`, which `curves.json` has at 0.236587 after a
    /// quarter of its time and at 0.775561 after a half.
    const WAY: MotionStart = MotionStart {
        position: 10.0,
        target: 30.0,
        speed: 0.0,
    };
    const TIMED: Transition = Transition::Timed {
        duration: Duration::from_millis(200),
        curve: Motion::BASE.curve_standard,
    };

    fn at_rest(target: f64) -> MotionState {
        MotionState {
            position: target,
            speed: 0.0,
            settled: true,
        }
    }

    #[track_caller]
    fn assert_near(got: f64, wanted: f64, tolerance: f64) {
        assert!(
            (got - wanted).abs() <= tolerance,
            "{got} against {wanted}, {tolerance} allowed"
        );
    }

    /// What a position measured over 0.02 ms says about the speed, per second.
    fn slope(position_at: impl Fn(f64) -> f64, ms: f64) -> f64 {
        (position_at(ms + 0.01) - position_at(ms - 0.01)) / 0.00002
    }

    #[test]
    fn a_new_target_after_100_ms_keeps_the_position_and_the_speed() {
        for spring in FORMS {
            let before = spring_at(spring, FROM_REST, 100.0);
            assert!(before.speed > 1.0, "{spring:?} moves after 100 ms: {before:?}");
            let turned = MotionStart {
                position: before.position,
                target: 3.0,
                speed: before.speed,
            };
            let after = spring_at(spring, turned, 0.0);
            assert_near(after.position, before.position, 1e-12);
            assert_near(after.speed, before.speed, 1e-12);
        }
    }

    #[test]
    fn the_speed_is_the_one_at_which_the_position_really_changes() {
        for spring in FORMS {
            let measured = slope(|ms| spring_at(spring, FROM_REST, ms).position, 100.0);
            assert!(measured > 1.0, "{spring:?} moves after 100 ms: {measured}");
            assert_near(spring_at(spring, FROM_REST, 100.0).speed, measured, 1e-4);
        }
    }

    #[test]
    fn one_step_of_250_ms_ends_where_250_steps_of_1_ms_do() {
        for spring in FORMS {
            let mut state = spring_at(spring, FROM_REST, 1.0);
            for _ in 1..250 {
                let next = MotionStart {
                    position: state.position,
                    target: 1.0,
                    speed: state.speed,
                };
                state = spring_at(spring, next, 1.0);
            }
            assert!(state.position > 0.5, "{spring:?} has moved: {state:?}");
            assert_near(
                state.position,
                spring_at(spring, FROM_REST, 250.0).position,
                0.0001,
            );
        }
    }

    #[test]
    fn press_passes_its_target_and_has_not_settled_there() {
        let state = spring_at(PRESS, FROM_REST, 200.0);
        assert!(state.position > 1.0, "{state:?}");
        assert!(!state.settled);
    }

    #[test]
    fn a_spring_that_crosses_its_target_at_speed_has_not_settled() {
        let crossing = MotionStart {
            position: 1.0,
            target: 1.0,
            speed: 8.0,
        };
        let state = spring_at(PRESS, crossing, 0.0);
        assert_near(state.position, 1.0, 1e-12);
        assert_near(state.speed, 8.0, 1e-12);
        assert!(!state.settled);
    }

    #[test]
    fn after_a_very_long_time_it_is_exactly_at_its_target_and_rests() {
        let start = MotionStart {
            position: 0.1,
            target: 0.7,
            speed: 8.0,
        };
        for spring in FORMS {
            for ms in [10_000.0, 1e9] {
                assert_eq!(
                    spring_at(spring, start, ms),
                    at_rest(0.7),
                    "{spring:?} after {ms} ms"
                );
            }
        }
    }

    #[test]
    fn a_time_before_the_start_is_the_start() {
        let state = spring_at(
            GLIDE,
            MotionStart {
                position: 0.2,
                target: 1.0,
                speed: 3.0,
            },
            -50.0,
        );
        assert_near(state.position, 0.2, 1e-12);
        assert_near(state.speed, 3.0, 1e-12);
    }

    #[test]
    fn a_transition_on_a_spring_answers_as_the_spring_does() {
        let answer = transition_at(Transition::Spring(PRESS), WAY, 60.0);
        assert_eq!(answer, spring_at(PRESS, WAY, 60.0));
        assert!(answer.position > 11.0, "{answer:?}");
    }

    #[test]
    fn a_transition_with_a_duration_stands_where_its_curve_is() {
        assert_near(
            transition_at(TIMED, WAY, 50.0).position,
            10.0 + 20.0 * 0.236_587,
            0.0005,
        );
        assert_near(
            transition_at(TIMED, WAY, 100.0).position,
            10.0 + 20.0 * 0.775_561,
            0.0005,
        );
    }

    #[test]
    fn a_transition_with_a_duration_says_the_speed_at_which_its_position_changes() {
        let measured = slope(|ms| transition_at(TIMED, WAY, ms).position, 80.0);
        assert!(measured > 1.0, "{measured}");
        assert_near(transition_at(TIMED, WAY, 80.0).speed, measured, 0.005);
    }

    #[test]
    fn a_transition_with_a_duration_settles_when_it_is_over_and_not_before() {
        assert!(!transition_at(TIMED, WAY, 199.0).settled);
        assert_eq!(transition_at(TIMED, WAY, 200.0), at_rest(30.0));
        assert_eq!(transition_at(TIMED, WAY, 1e9), at_rest(30.0));
    }

    #[test]
    fn a_duration_of_0_answers_with_the_target() {
        let curve = Motion::BASE.curve_standard;
        let at_once = Transition::Timed {
            duration: Duration::ZERO,
            curve,
        };
        assert_eq!(transition_at(at_once, WAY, 0.0), at_rest(30.0));
    }

    #[test]
    fn a_duration_of_0_answers_with_the_target_also_at_a_time_before_the_start() {
        let curve = Motion::BASE.curve_standard;
        let at_once = Transition::Timed {
            duration: Duration::ZERO,
            curve,
        };
        assert_eq!(transition_at(at_once, WAY, -3.0), at_rest(30.0));
    }
}
