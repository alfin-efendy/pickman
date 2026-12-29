//! When time goes on in a case, and when it stands still.

use core::time::Duration;

use eframe::egui::{Id, Sense, Ui};
use pickman_egui::theme::{Kind, Loop, Theme, Transition, looping, moving};
use pickman_gallery::mounts::Mount;
use pickman_gallery::options::{Emit, Options};
use serde_json::{Value as Json, json};

use super::{SIZE, button, case, control, piece, run};

/// Something that moves for ever, as a Spinner does.
pub fn turns(ui: &Ui) {
    let theme = Theme::of(ui.ctx());
    let values = Loop {
        values: &[0.0, 1.0],
        keep: true,
    };
    let (duration, curve) = (Duration::from_millis(1000), theme.motion.curve_standard);
    looping(ui.ctx(), Id::unique("turns"), values, duration, curve);
}

/// How long the component is there, in milliseconds. The first frame is at 0.
fn since(ui: &Ui, options: &mut Options) -> f32 {
    let now = ui.input(|input| input.time) as f32;
    if options.get("began").is_none() {
        options.set("began", now);
    }
    ((now - options.number("began").unwrap_or_default()) * 1000.0).round()
}

/// A Toast that goes after 4000 ms. It asks for a frame only when its time is over.
fn toast(ui: &mut Ui, options: &mut Options, emit: &mut Emit<'_>) {
    let left = 4000.0 - since(ui, options);
    if left > 0.0 {
        piece(ui, "toast", SIZE, Sense::empty());
        ui.ctx().request_repaint_after_secs(left / 1000.0);
    } else if options.flag("closed").is_none() {
        options.set("closed", true);
        emit("onClose", None);
    }
}

/// What the runner says of a component that never rests.
const WITHOUT_AN_END: &str = "something still moves after 10 s. A loop goes through `looping`";

/// After the steps it is as `right` says, and not as `wrong` does.
#[track_caller]
fn assert_ends(mount: Mount, steps: &Json, right: &Json, wrong: &Json) {
    assert_eq!(run(mount, &case(steps, right)), Vec::<String>::new());
    assert_ne!(run(mount, &case(steps, wrong)), Vec::<String>::new(), "{wrong}");
}

#[test]
fn a_timer_that_only_waits_stands_still_until_a_step_waits() {
    let runs = json!({ "events": [], "visible": { "toast": true }, "moving": false });
    let is_over = json!({ "events": [["onClose"]], "visible": { "toast": false } });
    assert_ends(toast, &json!([]), &runs, &is_over);
    assert_ends(toast, &json!([{ "wait": 3999 }]), &runs, &is_over);
    assert_ends(toast, &json!([{ "wait": 4000 }]), &is_over, &runs);
    assert_ends(toast, &json!([{ "wait": 3999 }, { "wait": 1 }]), &is_over, &runs);
}

#[test]
fn a_loop_beside_it_does_not_set_a_timer_on() {
    let mount: Mount = |ui, options, emit| {
        turns(ui);
        toast(ui, options, emit);
    };
    let runs = json!({ "events": [], "visible": { "toast": true }, "moving": true });
    let is_over = json!({ "events": [["onClose"]] });
    assert_ends(mount, &json!([]), &runs, &is_over);
    assert_ends(mount, &json!([{ "hover": "toast" }]), &runs, &is_over);
}

#[test]
fn a_wait_ends_exactly_at_its_time() {
    // The harness itself would set the clock on by 250 ms with every frame.
    let mount: Mount = |ui, options, _| {
        let count = since(ui, options);
        options.set("count", count);
        control(ui, options);
    };
    for ms in [0, 1, 50, 250, 1001] {
        let steps = json!([{ "wait": ms }, { "hover": "control" }]);
        let faults = run(mount, &case(&steps, &json!({ "options": { "count": ms } })));
        assert_eq!(faults, Vec::<String>::new(), "after {ms}");
    }
    // A press takes no time.
    let steps = json!([{ "wait": 50 }, { "press": "control" }, { "wait": 50 }]);
    let faults = run(mount, &case(&steps, &json!({ "options": { "count": 250 } })));
    assert_eq!(faults, ["options: count: expected 250, found 100"]);
}

/// Tells when the panel of a Toggle has come to its end.
fn slides(ui: &mut Ui, options: &mut Options, emit: &mut Emit<'_>) {
    let ms = since(ui, options);
    if control(ui, options).clicked() {
        options.set("open", true);
    }
    let theme = Theme::of(ui.ctx());
    let target = f32::from(u8::from(options.flag("open") == Some(true)));
    let slide = Transition::Timed {
        duration: theme.motion.duration_d300,
        curve: theme.motion.curve_standard,
    };
    let at = moving(ui.ctx(), Id::unique("slides"), target, slide, Kind::Place);
    if at == 1.0 && options.flag("told").is_none() {
        options.set("told", true);
        emit("onEnd", Some((300.0..=320.0).contains(&ms).into()));
    }
}

#[test]
fn after_the_last_step_all_motion_ends_and_no_more_time_goes_by() {
    let steps = json!([{ "press": "control" }]);
    let expect = json!({ "events": [["onEnd", true]], "moving": false });
    assert_ends(slides, &steps, &expect, &json!({ "events": [] }));
}

#[test]
fn the_state_in_the_middle_of_a_movement_can_be_seen() {
    let mount: Mount = |ui, options, emit| {
        slides(ui, options, emit);
        // A second press before the end, as in a Switch that is pressed twice.
        if options.flag("told").is_none() && options.flag("open") == Some(true) {
            piece(ui, "between", SIZE, Sense::empty());
        }
    };
    let steps = json!([{ "press": "control" }, { "wait": 50 }, { "hover": "between" }]);
    assert_ends(
        mount,
        &steps,
        &json!({ "events": [["onEnd", true]] }),
        &json!({ "events": [] }),
    );
}

#[test]
fn a_loop_passes_a_case_however_long_it_goes_on() {
    let mount: Mount = |ui, options, emit| {
        turns(ui);
        button(ui, options, emit);
    };
    // The harness would give up after four frames.
    let steps = json!([{ "press": "control" }, { "wait": 5000 }]);
    let expect = json!({ "events": [["onPress"]], "moving": true });
    assert_ends(mount, &steps, &expect, &json!({ "moving": false }));
}

#[test]
fn a_movement_without_an_end_is_a_fault() {
    let faults = run(
        |ui, options, _| {
            control(ui, options);
            ui.ctx().request_repaint();
        },
        &case(&json!([]), &json!({ "events": [] })),
    );
    assert_eq!(faults, [WITHOUT_AN_END]);
}

#[test]
fn what_asks_for_a_frame_within_100_ms_moves_and_what_asks_for_a_later_one_is_a_timer() {
    let faults_after = |ms: u32| {
        let mount: Mount = |ui, options, _| {
            control(ui, options);
            let ms = options.number("after").unwrap_or_default();
            ui.ctx().request_repaint_after(Duration::from_millis(ms as u64));
        };
        let mut one = case(&json!([]), &json!({ "moving": false }));
        one["with"] = json!({ "after": ms });
        run(mount, &one)
    };
    for ms in [1, 16, 100] {
        assert_eq!(faults_after(ms), [WITHOUT_AN_END], "after {ms}");
    }
    for ms in [101, 4000] {
        assert_eq!(faults_after(ms), Vec::<String>::new(), "after {ms}");
    }
}

#[test]
fn what_moves_beside_a_timer_moves_until_the_timer_ends() {
    // Its last frame but one asks for the same moment as the timer: both are due after 4000 ms.
    let mount: Mount = |ui, options, emit| {
        toast(ui, options, emit);
        if options.flag("closed").is_none() {
            ui.ctx().request_repaint_after(Duration::from_millis(16));
        }
    };
    let is_over = json!({ "events": [["onClose"]], "moving": false });
    assert_ends(mount, &json!([]), &is_over, &json!({ "events": [] }));
}

#[test]
fn what_asks_for_a_frame_within_100_ms_moves_beside_a_later_request_too() {
    // A frame later, 16 ms on, the short request is due when the long one of this frame was.
    let mount: Mount = |ui, options, _| {
        control(ui, options);
        for ms in [100, 116] {
            ui.ctx().request_repaint_after(Duration::from_millis(ms));
        }
    };
    let faults = run(mount, &case(&json!([]), &json!({ "moving": false })));
    assert_eq!(faults, [WITHOUT_AN_END]);
}

#[test]
fn under_reduced_motion_the_theme_is_reduced() {
    let mount: Mount = |ui, options, _| {
        options.set("reduced", Theme::of(ui.ctx()).reduced);
        control(ui, options);
    };
    let mut one = case(&json!([]), &json!({ "options": { "reduced": true } }));
    assert_eq!(run(mount, &one), ["options: reduced: expected true, found false"]);
    one["motion"] = json!("reduced");
    assert_eq!(run(mount, &one), Vec::<String>::new());
}

#[test]
fn the_window_and_the_size_of_the_text_are_those_of_the_case() {
    let mount: Mount = |ui, options, _| {
        let window = ui.ctx().content_rect().size();
        options.set("window", format!("{} by {}", window.x, window.y));
        control(ui, options);
    };
    let mut one = case(
        &json!([]),
        &json!({
            "options": { "window": "1200 by 800" },
            "size": { "control": { "width": 80, "height": 32 } }
        }),
    );
    assert_eq!(run(mount, &one), Vec::<String>::new());
    let wrong = one["expect"].clone();
    // Twice the text: the window has room for half as many points, and a control has twice the pixels.
    one["window"] = json!({ "width": 640, "height": 400 });
    one["textScale"] = json!(2);
    one["expect"] = json!({
        "options": { "window": "320 by 200" },
        "size": { "control": { "width": 160, "height": 64 } }
    });
    assert_eq!(run(mount, &one), Vec::<String>::new());
    one["expect"] = wrong;
    assert_eq!(run(mount, &one).len(), 3);
}
