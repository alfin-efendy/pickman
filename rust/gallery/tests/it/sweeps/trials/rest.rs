//! A page at rest asks for no frame.

use core::time::Duration;

use eframe::egui::{Id, Sense, TextEdit, Ui};
use pickman_egui::shared::part;
use pickman_egui::theme::{Kind, Transition, looping, moving};
use pickman_gallery::options::{Emit, Options};
use pickman_tokens::Motion;
use serde_json::json;

use super::super::rest::comes_to_rest;
use super::{plain, said, trial};
use crate::trials::{SIZE, piece};

/// How many frames have been drawn, this one included.
fn frames(ui: &Ui) -> u32 {
    ui.data_mut(|data| {
        let count = data.get_temp_mut_or_default::<u32>(Id::unique("frames"));
        *count += 1;
        *count
    })
}

/// How long the example is there, in milliseconds.
fn since(ui: &Ui) -> f64 {
    let now = ui.input(|input| input.time);
    let began = ui.data_mut(|data| *data.get_temp_mut_or(Id::unique("began"), now));
    (now - began) * 1000.0
}

fn ask_after(ui: &Ui, ms: f64) {
    ui.ctx()
        .request_repaint_after(Duration::from_secs_f64(ms / 1000.0));
}

fn still(ui: &mut Ui, _: &mut Options, _: &mut Emit<'_>) {
    piece(ui, "control", SIZE, Sense::click());
}

#[test]
fn a_page_that_asks_for_nothing_rests() {
    assert_eq!(said(&trial(still, &plain()), comes_to_rest), "");
}

#[test]
fn a_page_that_always_asks_for_a_frame_is_named_with_the_example() {
    let always = trial(
        |ui, options, emit| {
            still(ui, options, emit);
            ui.ctx().request_repaint();
        },
        &plain(),
    );
    let said = said(&always, comes_to_rest);
    assert!(said.starts_with("trial, plain: something still moves"), "{said}");
}

type When = fn(&Ui) -> bool;

const NOW_AND_THEN: [(&str, When); 5] = [
    ("in every third frame", |ui| frames(ui).is_multiple_of(3)),
    ("in the frame after it", |ui| frames(ui) % 3 == 1),
    ("in every fourth frame", |ui| frames(ui).is_multiple_of(4)),
    ("in every twentieth frame", |ui| frames(ui).is_multiple_of(20)),
    ("for a moment in every second", |ui| since(ui) % 1000.0 > 950.0),
];

#[test]
fn a_page_that_asks_for_a_frame_only_now_and_then_does_not_rest() {
    for (when, _) in NOW_AND_THEN {
        for ms in [0, 16, 100] {
            let asks = trial(
                |ui, options, emit| {
                    still(ui, options, emit);
                    let when = options.text("when").unwrap_or_default();
                    let (_, is_now) = NOW_AND_THEN.iter().find(|(name, _)| *name == when).unwrap();
                    if is_now(ui) {
                        ask_after(ui, f64::from(options.number("ms").unwrap_or_default()));
                    }
                },
                &json!({ "name": "asks", "with": { "when": when, "ms": ms } }),
            );
            let said = said(&asks, comes_to_rest);
            assert!(said.starts_with("trial, asks: "), "{when}, after {ms} ms: {said}");
        }
    }
}

#[test]
fn a_page_that_asks_for_a_later_frame_again_and_again_does_not_rest() {
    // Such as a clock, or a caret that blinks.
    let clock = trial(
        |ui, options, emit| {
            still(ui, options, emit);
            ask_after(ui, 500.0 - since(ui) % 500.0);
        },
        &plain(),
    );
    let said = said(&clock, comes_to_rest);
    assert!(said.starts_with("trial, plain: "), "{said}");
}

/// It is there for 4 s, as a toast, and fades away in 300 ms. `every` says whether it asks for its end in
/// every frame, or only once.
fn toast(ui: &mut Ui, options: &mut Options, _: &mut Emit<'_>) {
    let left = 4000.0 - since(ui);
    if left > 0.0 && (options.flag("every") == Some(true) || frames(ui) == 1) {
        ask_after(ui, left);
    }
    let transition = Transition::Timed {
        duration: Motion::BASE.duration_d300,
        curve: Motion::BASE.curve_out,
    };
    let target = if left > 0.0 { 1.0 } else { 0.0 };
    let opacity = moving(ui.ctx(), ui.unique_id(), target, transition, Kind::Look);
    if opacity > 0.0 {
        ui.set_opacity(opacity);
        piece(ui, "toast", SIZE, Sense::hover());
    } else if options.flag("then-asks") == Some(true) {
        ui.ctx().request_repaint();
    }
}

#[test]
fn a_frame_that_is_asked_for_once_at_a_later_time_comes_first() {
    for every in [true, false] {
        let toast = trial(toast, &json!({ "name": "toast", "with": { "every": every } }));
        assert_eq!(said(&toast, comes_to_rest), "", "in every frame: {every}");
    }
}

#[test]
fn what_begins_to_ask_after_a_later_frame_is_found() {
    for every in [true, false] {
        let with = json!({ "every": every, "then-asks": true });
        let toast = trial(toast, &json!({ "name": "toast", "with": with }));
        let said = said(&toast, comes_to_rest);
        assert!(said.starts_with("trial, toast: something still moves"), "{said}");
    }
}

#[test]
fn several_toasts_that_go_one_after_the_other_rest_at_the_end() {
    let toasts = trial(
        |ui, _, _| {
            let ends = [4000.0, 5000.0, 6000.0, 10_000.0, 10_100.0];
            for (index, end) in ends.into_iter().enumerate() {
                let left = end - since(ui);
                if left > 0.0 {
                    ask_after(ui, left);
                    piece(ui, &format!("toast/{index}"), SIZE, Sense::hover());
                }
            }
        },
        &plain(),
    );
    assert_eq!(said(&toasts, comes_to_rest), "");
}

fn turning(ui: &mut Ui, _: &mut Options, _: &mut Emit<'_>) {
    let curve = Motion::BASE.curve_in_out;
    let at = looping(
        ui.ctx(),
        ui.unique_id(),
        &[0.0, 1.0],
        Duration::from_secs(1),
        curve,
    );
    ui.set_opacity(at);
    piece(ui, "control", SIZE, Sense::hover());
}

#[test]
fn an_example_that_moves_for_ever_is_left_out_only_when_it_says_so() {
    let says_so = trial(turning, &json!({ "name": "turns", "moves": true }));
    assert_eq!(said(&says_so, comes_to_rest), "");
    let said = said(&trial(turning, &json!({ "name": "turns" })), comes_to_rest);
    assert!(said.starts_with("trial, turns: "), "{said}");
    assert!(said.contains("`moves`"), "{said}");
}

#[test]
fn an_example_is_looked_at_before_its_steps_and_after_them() {
    fn asks(ui: &mut Ui, options: &mut Options, _: &mut Emit<'_>) {
        let response = piece(ui, "control", SIZE, Sense::click());
        let is_asking = match options.text("asks") {
            Some("before") => !response.hovered(),
            Some("after") => response.hovered(),
            _ => false,
        };
        if is_asking {
            ui.ctx().request_repaint();
        }
    }
    let example = |asks: &str| {
        let steps = json!([{ "hover": "control" }]);
        json!({ "name": "hover", "with": { "asks": asks }, "do": steps })
    };
    assert_eq!(said(&trial(asks, &example("never")), comes_to_rest), "");
    for when in ["before", "after"] {
        let said = said(&trial(asks, &example(when)), comes_to_rest);
        assert!(said.starts_with("trial, hover: "), "{when}: {said}");
        assert_eq!(said.contains("after its steps"), when == "after", "{said}");
    }
}

/// A text field, which has the focus as soon as it is pressed.
fn field(ui: &mut Ui, _: &mut Options, _: &mut Emit<'_>) {
    let mut text = "A name".to_owned();
    let response = ui.add(TextEdit::singleline(&mut text));
    part(ui, "field", &response);
}

#[test]
fn the_caret_of_a_text_field_is_switched_off() {
    let steps = json!([{ "press": "field" }, { "wait": 1000 }]);
    let field = trial(field, &json!({ "name": "focus", "do": steps }));
    assert_eq!(said(&field, comes_to_rest), "");
}

#[test]
fn a_part_that_is_held_down_or_has_the_focus_rests() {
    let hold = json!([{ "hold": { "part": "control", "ms": 500 } }]);
    for steps in [
        hold,
        json!([{ "hover": "control" }]),
        json!([{ "focus": "control" }]),
    ] {
        let example = json!({ "name": "state", "do": steps });
        assert_eq!(said(&trial(still, &example), comes_to_rest), "", "{steps}");
    }
}
