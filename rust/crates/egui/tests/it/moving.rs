//! `moving` and `looping`, frame by frame.

use core::time::Duration;

use egui::{Context, Id};
use pickman_egui::theme::{Kind, Loop, Spring, Transition, looping, moving, requests_of_loops, rest_loops};
use pickman_egui::{Color, MotionPreference, Theme};
use pickman_tokens::Motion;

use crate::frames::{Frame, frame, rested};

const PRESS: Transition = Transition::Spring(Spring {
    stiffness: Motion::BASE.spring_press_stiffness,
    damping: Motion::BASE.spring_press_damping,
    mass: Motion::BASE.spring_press_mass,
});
/// The longest of the durations, so that a step of 250 ms ends inside it.
const LONG: Transition = Transition::Timed {
    duration: Motion::BASE.duration_d300,
    curve: Motion::BASE.curve_standard,
};

fn apply(ctx: &Context, motion: MotionPreference) {
    Theme {
        motion,
        ..Theme::default()
    }
    .apply(ctx);
}

/// One frame in which one number is asked for.
fn number(ctx: &Context, ms: f64, target: f32, transition: Transition, kind: Kind) -> Frame<f32> {
    frame(ctx, ms, |ui| {
        moving(ui.ctx(), Id::unique("number"), target, transition, kind)
    })
}

#[track_caller]
fn assert_near(got: f32, wanted: f32) {
    assert!((got - wanted).abs() <= 0.001, "{got} against {wanted}");
}

#[test]
fn a_value_begins_at_its_target_and_asks_for_no_frame() {
    let ctx = rested();
    let first = number(&ctx, 250.0, 8.0, PRESS, Kind::Place);
    assert_eq!((first.value, first.asks), (8.0, false));
}

#[test]
fn a_new_target_is_reached_along_the_curve_and_then_no_frame_is_asked_for() {
    let ctx = rested();
    number(&ctx, 250.0, 10.0, LONG, Kind::Look);
    let begins = number(&ctx, 500.0, 30.0, LONG, Kind::Look);
    assert_eq!((begins.value, begins.asks), (10.0, true));
    // design/vectors/curves.json has `standard` at 0.775561 after half of its duration.
    let halfway = number(&ctx, 650.0, 30.0, LONG, Kind::Look);
    assert_near(halfway.value, 10.0 + 20.0 * 0.775_561);
    assert!(halfway.asks);
    assert_eq!(number(&ctx, 800.0, 30.0, LONG, Kind::Look).value, 30.0);
    // egui itself draws one more frame after one that was asked for.
    let rests = number(&ctx, 816.0, 30.0, LONG, Kind::Look);
    assert_eq!((rests.value, rests.asks), (30.0, false));
}

#[test]
fn with_motion_from_the_system_a_place_takes_its_time() {
    let ctx = rested();
    apply(&ctx, MotionPreference::System);
    number(&ctx, 250.0, 0.0, LONG, Kind::Place);
    number(&ctx, 500.0, 1.0, LONG, Kind::Place);
    let next = number(&ctx, 750.0, 1.0, LONG, Kind::Place);
    assert!(0.5 < next.value && next.value < 1.0, "{}", next.value);
}

#[test]
fn under_reduced_motion_a_place_is_at_its_target_in_the_next_frame_and_a_look_takes_its_time() {
    let ctx = rested();
    apply(&ctx, MotionPreference::Reduced);
    let both = |ms, target: f32| {
        frame(&ctx, ms, |ui| {
            [Kind::Place, Kind::Look]
                .map(|kind| moving(ui.ctx(), Id::unique(("both", kind)), target, LONG, kind))
        })
        .value
    };
    both(250.0, 0.0);
    both(500.0, 1.0);
    let [place, look] = both(750.0, 1.0);
    assert_eq!(place, 1.0);
    assert!(0.5 < look && look < 1.0, "{look}");
    assert_eq!(both(1000.0, 1.0), [1.0, 1.0]);
}

#[test]
fn a_place_on_its_way_jumps_to_its_end_when_motion_is_reduced() {
    let ctx = rested();
    apply(&ctx, MotionPreference::System);
    number(&ctx, 0.0, 0.0, PRESS, Kind::Place);
    number(&ctx, 16.0, 1.0, PRESS, Kind::Place);
    assert_ne!(number(&ctx, 60.0, 1.0, PRESS, Kind::Place).value, 1.0);
    apply(&ctx, MotionPreference::Reduced);
    assert_eq!(number(&ctx, 76.0, 1.0, PRESS, Kind::Place).value, 1.0);
}

#[test]
fn a_spring_that_gets_a_new_target_goes_on_from_its_position_and_its_speed() {
    let ctx = rested();
    let at = |ms, target| number(&ctx, ms, target, PRESS, Kind::Place).value;
    at(0.0, 0.0);
    at(16.0, 1.0);
    let (before, turned) = (at(75.0, 1.0), at(76.0, 0.0));
    let after = at(77.0, 0.0);
    let speed = turned - before;
    assert!(speed > 0.005, "it is fast: {speed}");
    assert!(
        after > turned,
        "it still goes forward for a moment: {turned}, {after}"
    );
    assert!((after - turned - speed).abs() < speed / 2.0);
}

#[test]
fn a_frame_of_250_ms_ends_where_many_short_ones_do() {
    let (long, short) = (rested(), rested());
    for ctx in [&long, &short] {
        number(ctx, 0.0, 0.0, PRESS, Kind::Place);
        number(ctx, 1.0, 1.0, PRESS, Kind::Place);
    }
    for ms in 2..251 {
        number(&short, f64::from(ms), 1.0, PRESS, Kind::Place);
    }
    let once = number(&long, 251.0, 1.0, PRESS, Kind::Place).value;
    assert_ne!(once, 1.0);
    assert_near(number(&short, 251.0, 1.0, PRESS, Kind::Place).value, once);
}

#[test]
fn a_frame_that_is_drawn_twice_moves_nothing_twice() {
    // The clock of a harness goes on with each pass, unlike the one of a window.
    let ctx = rested();
    let mut passes = Vec::new();
    let mut step = |target: f32, twice: bool| {
        passes.clear();
        let input = egui::RawInput {
            predicted_dt: 0.05,
            ..egui::RawInput::default()
        };
        crate::frames::frame_with(&ctx, input, |ui| {
            passes.push((
                moving(ui.ctx(), Id::unique("number"), target, LONG, Kind::Look),
                looping(
                    ui.ctx(),
                    Id::unique("loop"),
                    &[0.0, 1.0],
                    Motion::BASE.duration_d300,
                    Motion::BASE.curve_standard,
                ),
            ));
            if twice && passes.len() == 1 {
                ui.ctx().request_discard("the test draws it twice");
            }
        });
        passes.clone()
    };
    step(0.0, false);
    step(1.0, false);
    let twice = step(1.0, true);
    assert_eq!(twice.len(), 2);
    assert!(0.0 < twice[0].0 && twice[0].0 < 1.0, "{twice:?}");
    assert_eq!(twice[0], twice[1]);
}

#[test]
fn a_value_that_is_not_asked_for_any_more_is_forgotten() {
    let ctx = rested();
    number(&ctx, 0.0, 0.0, LONG, Kind::Look);
    // A frame without it, and it is new again: it begins at its target instead of going there.
    frame(&ctx, 16.0, |_| ());
    let again = number(&ctx, 32.0, 1.0, LONG, Kind::Look);
    assert_eq!((again.value, again.asks), (1.0, false));
}

#[test]
fn a_colour_fades_with_its_opacity_and_never_through_black() {
    let ctx = rested();
    let red = Color::new(0xff, 0, 0, 0xff);
    let at = |ms, target| {
        frame(&ctx, ms, |ui| {
            moving(ui.ctx(), Id::unique("colour"), target, LONG, Kind::Look)
        })
        .value
    };
    at(0.0, Color::new(0, 0, 0, 0));
    at(16.0, red);
    let halfway = at(166.0, red);
    // 0.775561 of 255, as the curve has it after half of its duration.
    assert_eq!(halfway, Color::new(0xff, 0, 0, 198));
    assert_eq!(at(316.0, red), red);
}

/// One frame of the pulse of a Spinner.
fn pulse(ctx: &Context, ms: f64, keep: bool) -> Frame<f32> {
    frame(ctx, ms, |ui| {
        let values = Loop {
            values: &[1.0, 0.4, 1.0],
            keep,
        };
        looping(
            ui.ctx(),
            Id::unique("pulse"),
            values,
            Duration::from_millis(1400),
            Motion::BASE.curve_in_out,
        )
    })
}

#[test]
fn a_loop_goes_through_its_values_and_begins_again() {
    let ctx = rested();
    // It begins with the frame that asks for it first, at 250 ms.
    for (ms, wanted) in [
        (250.0, 1.0),
        (950.0, 0.4),
        (1650.0, 1.0),
        (2350.0, 0.4),
        (3050.0, 1.0),
    ] {
        let now = pulse(&ctx, ms, false);
        assert_near(now.value, wanted);
        assert!(now.asks, "it asks for the next frame at {ms} ms");
    }
    // The curve runs once between two values: a quarter of the way is half of the first curve.
    let half = pulse(&ctx, 3400.0, false).value;
    assert!(0.4 < half && half < 1.0, "{half}");
    assert_near(pulse(&ctx, 3400.0 + 1400.0, false).value, half);
}

#[test]
fn under_reduced_motion_a_loop_rests_at_its_last_value() {
    let ctx = rested();
    apply(&ctx, MotionPreference::Reduced);
    frame(&ctx, 1.0, |_| ());
    frame(&ctx, 2.0, |_| ());
    for ms in [250.0, 600.0, 950.0] {
        let now = pulse(&ctx, ms, false);
        assert_eq!((now.value, now.asks), (1.0, false), "at {ms} ms");
    }
}

#[test]
fn under_reduced_motion_a_loop_that_is_kept_goes_on() {
    let ctx = rested();
    apply(&ctx, MotionPreference::Reduced);
    pulse(&ctx, 250.0, true);
    let now = pulse(&ctx, 950.0, true);
    assert_near(now.value, 0.4);
    assert!(now.asks);
}

#[test]
fn a_loop_without_a_way_rests() {
    let ctx = rested();
    for (ms, values, wanted) in [(1.0, &[][..], 0.0), (2.0, &[0.7][..], 0.7)] {
        let now = frame(&ctx, ms, |ui| {
            let duration = Motion::BASE.duration_d300;
            let curve = Motion::BASE.curve_out;
            looping(
                ui.ctx(),
                Id::unique("loop"),
                Loop { values, keep: false },
                duration,
                curve,
            )
        });
        assert_eq!((now.value, now.asks), (wanted, false));
    }
}

#[test]
fn a_test_can_tell_the_requests_of_loops_from_the_others() {
    let ctx = rested();
    let requests = |draw: &dyn Fn()| {
        let before = requests_of_loops(&ctx);
        draw();
        requests_of_loops(&ctx) - before
    };
    number(&ctx, 0.0, 0.0, LONG, Kind::Look);
    let ends = || assert!(number(&ctx, 16.0, 1.0, LONG, Kind::Look).asks);
    assert_eq!(requests(&ends), 0);
    let repeats = || assert!(pulse(&ctx, 32.0, false).asks);
    assert_eq!(requests(&repeats), 1);
    // One that rests asks for nothing.
    apply(&ctx, MotionPreference::Reduced);
    let rests = || assert_eq!(pulse(&ctx, 48.0, false).value, 1.0);
    assert_eq!(requests(&rests), 0);
}

#[test]
fn loops_that_a_picture_rests_stand_at_their_start_and_ask_for_nothing() {
    let ctx = rested();
    rest_loops(&ctx);
    // From 1 to 0.4 and back: this one would be at 0.4 after 700 ms.
    for ms in [250.0, 950.0, 1650.0] {
        let now = pulse(&ctx, ms, false);
        assert_eq!((now.value, now.asks), (1.0, false), "{ms}");
    }
    // What comes to an end still moves.
    number(&ctx, 1666.0, 0.0, LONG, Kind::Look);
    assert!(number(&ctx, 1682.0, 1.0, LONG, Kind::Look).asks);
}

#[test]
fn a_loop_at_rest_shows_its_first_value_and_under_reduced_motion_its_last() {
    let ctx = rested();
    rest_loops(&ctx);
    let turn = |ms| {
        let shown = frame(&ctx, ms, |ui| {
            let (id, second) = (Id::unique("turn"), Duration::from_secs(1));
            looping(ui.ctx(), id, &[0.0, 360.0], second, Motion::BASE.curve_out)
        });
        (shown.value, shown.asks)
    };
    assert_eq!(turn(250.0), (0.0, false));
    assert_eq!(turn(600.0), (0.0, false));
    // A theme that is applied asks for a frame itself.
    apply(&ctx, MotionPreference::Reduced);
    turn(616.0);
    turn(632.0);
    assert_eq!(turn(648.0), (360.0, false));
}
