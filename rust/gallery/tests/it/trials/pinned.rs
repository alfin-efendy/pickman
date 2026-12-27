//! Ways in which a wrong component could pass a case. The runners of all three platforms report them.

use std::sync::Arc;

use eframe::egui::accesskit::Role;
use eframe::egui::{Area, Id, Sense, Ui, WidgetInfo, vec2};
use pickman_egui::shared::use_as;
use pickman_gallery::mounts::Mount;
use pickman_gallery::options::Options;
use serde_json::{Value as Json, json};

use super::{SIZE, button, case, control, element, piece, piece_at, run};

/// After a press the right component passes, and the wrong one fails with this line.
#[track_caller]
fn assert_fault(expect: &Json, right: Mount, wrong: Mount, fault: &str) {
    let case = case(&json!([{ "press": "control" }]), expect);
    assert_eq!(run(right, &case), Vec::<String>::new(), "the right one");
    assert_eq!(run(wrong, &case), [fault], "the wrong one");
}

/// A card that a press opens, with a row in it. One of the two takes the focus.
fn card(ui: &mut Ui, options: &mut Options, takes: &str, is_of_another: bool) {
    let has_opened = control(ui, options).clicked();
    if has_opened {
        options.set("open", true);
    }
    if options.flag("open") != Some(true) {
        return;
    }
    let card = piece(ui, "card", vec2(200.0, 100.0), Sense::click());
    card.widget_info(|| WidgetInfo::labeled(Role::Button, true, "Card"));
    let place = card.rect.shrink(20.0);
    let draw = |ui: &mut Ui| {
        let row = piece_at(ui, "row", place, Sense::click());
        row.widget_info(|| WidgetInfo::labeled(Role::Button, true, "Row"));
        row
    };
    let row = if is_of_another {
        use_as(ui, "field", draw)
    } else {
        draw(ui)
    };
    if has_opened {
        let taking = if takes == "card" { card } else { row };
        taking.request_focus();
    }
}

#[test]
fn the_focus_in_a_nested_part_does_not_stand_for_the_outer_one() {
    assert_fault(
        &json!({ "focus": "card" }),
        |ui, options, _| card(ui, options, "card", false),
        |ui, options, _| card(ui, options, "row", false),
        "focus: expected card, found row",
    );
}

#[test]
fn the_focus_in_a_component_inside_does_not_stand_for_the_part_around_it() {
    assert_fault(
        &json!({ "focus": "card" }),
        |ui, options, _| card(ui, options, "card", true),
        |ui, options, _| card(ui, options, "row", true),
        "focus: expected card, found field.row",
    );
}

#[test]
fn a_step_does_not_give_the_focus_to_something_inside_the_part() {
    let mount: Mount = |ui, _, _| {
        let card = piece(ui, "card", vec2(200.0, 100.0), Sense::hover());
        let row = piece_at(ui, "row", card.rect.shrink(20.0), Sense::click());
        row.widget_info(|| WidgetInfo::labeled(Role::Button, true, "Row"));
    };
    let steps = json!([{ "focus": "card" }]);
    assert_eq!(
        run(mount, &case(&steps, &json!({ "events": [] }))),
        [r#"step {"focus":"card"}: card does not take the focus"#]
    );
}

/// A press shows something in a layer of its own, which is no part and may take the focus.
fn layer(ui: &mut Ui, options: &mut Options, takes: bool) {
    if control(ui, options).clicked() {
        options.set("open", true);
    }
    if options.flag("open") != Some(true) {
        return;
    }
    Area::new(Id::unique("layer")).show(ui.ctx(), |ui| {
        let (_, note) = ui.allocate_exact_size(SIZE, Sense::click());
        note.widget_info(|| WidgetInfo::labeled(Role::Button, true, "Undo"));
        if takes && !note.has_focus() {
            note.request_focus();
        }
    });
}

#[test]
fn the_focus_in_a_layer_of_the_component_is_not_nowhere() {
    assert_fault(
        &json!({ "focus": null }),
        |ui, options, _| layer(ui, options, false),
        |ui, options, _| layer(ui, options, true),
        "focus: expected nothing, found something that is no part",
    );
}

/// The case of a Button with something more in it, at the top or below a key.
fn with(place: &str, key: &str, value: Json) -> Vec<String> {
    let steps = json!([{ "press": "control" }]);
    let mut wrong = case(&steps, &json!({ "events": [["onPress"]] }));
    if place.is_empty() {
        wrong[key] = value;
    } else {
        wrong[place][key] = value;
    }
    run(button, &wrong)
}

#[test]
fn a_key_of_a_case_that_the_runner_does_not_know_is_a_fault() {
    let unknown = |key: &str| [format!("the runner does not know {key}")];
    assert_eq!(with("", "it", json!("presses")), Vec::<String>::new());
    assert_eq!(with("", "wind", json!("strong")), unknown("wind"));
    assert_eq!(with("window", "depth", json!(3)), unknown("depth"));
    assert_eq!(with("", "motion", json!("none")), unknown("the motion \"none\""));
    assert_eq!(with("expect", "sound", json!("click")), unknown("sound"));
}

#[test]
fn a_key_inside_an_expectation_that_the_runner_does_not_know_is_a_fault() {
    let sound = json!({ "sound": "click" });
    for (key, value, fault) in [
        (
            "size",
            json!({ "control": { "depth": 32 } }),
            "size: control: depth: the runner does not know depth",
        ),
        (
            "access",
            sound.clone(),
            "access: sound: the runner does not know sound",
        ),
        (
            "accessOf",
            json!({ "control": sound }),
            "accessOf: control: sound: the runner does not know sound",
        ),
        (
            "place",
            json!([["control", "near", "control"]]),
            "place: the runner does not know near",
        ),
    ] {
        assert_eq!(with("expect", key, value), [fault]);
    }
}

#[test]
fn a_step_that_the_runner_does_not_know_is_a_fault() {
    let step = |step: Json| run(button, &case(&json!([step]), &json!({ "events": [] })));
    assert_eq!(
        step(json!({ "swipe": "control" })),
        [r#"step {"swipe":"control"}: the runner does not know swipe"#]
    );
    assert_eq!(
        step(json!({ "hold": { "hard": true, "ms": 1, "part": "control" } })),
        [r#"step {"hold":{"hard":true,"ms":1,"part":"control"}}: the runner does not know hard"#]
    );
}

#[test]
fn a_role_that_is_missing_in_the_table_is_not_none() {
    fn text(ui: &mut Ui, role: Role) {
        element(ui, "control", |node| {
            node.set_role(role);
            node.set_label("Half of it");
            node.set_value("Half of it");
        });
    }
    let tree = json!({ "role": "none", "name": "Half of it" });
    let one = case(
        &json!([]),
        &json!({ "access": tree, "accessOf": { "control": tree } }),
    );
    assert_eq!(run(|ui, _, _| text(ui, Role::Label), &one), Vec::<String>::new());
    let wrong: [(Mount, &str); 4] = [
        (|ui, _, _| text(ui, Role::ProgressIndicator), "ProgressIndicator"),
        (|ui, _, _| text(ui, Role::Image), "Image"),
        (|ui, _, _| text(ui, Role::Pane), "Pane"),
        (|ui, _, _| text(ui, Role::Window), "Window"),
    ];
    for (mount, found) in wrong {
        let fault = format!(r#"role: expected "none", found "{found}""#);
        let faults = [format!("access: {fault}"), format!("accessOf: control: {fault}")];
        assert_eq!(run(mount, &one), faults);
    }
}

#[test]
fn a_text_inside_does_not_hide_the_role_around_it() {
    fn badge(ui: &mut Ui, role: Role) {
        ui.scope(|ui| {
            let around = ui.unique_id();
            ui.ctx().accesskit_node_builder(around, |node| {
                node.set_role(role);
                if role == Role::Status {
                    node.set_label("Connected");
                }
            });
            ui.label("Connected");
        });
    }
    let expect = json!({ "access": { "role": "none", "name": "Connected" } });
    let one = case(&json!([]), &expect);
    let right = run(|ui, _, _| badge(ui, Role::GenericContainer), &one);
    assert_eq!(right, Vec::<String>::new());
    let wrong = run(|ui, _, _| badge(ui, Role::Status), &one);
    assert_eq!(wrong, [r#"access: role: expected "none", found "status""#]);
}

#[test]
fn a_part_with_a_role_in_the_contract_gives_none_to_the_component() {
    let card: Mount = |ui, _, _| {
        element(ui, "title", |node| {
            node.set_role(Role::Heading);
            node.set_label("Appearance");
        });
        ui.label("For this device.");
    };
    let expect = json!({
        "access": { "role": "none" },
        "accessOf": { "title": { "role": "heading", "name": "Appearance" } }
    });
    let right = run(card, &case(&json!([]), &expect));
    assert_eq!(right, Vec::<String>::new());
    // One that the contract does not name is one too many.
    let wrong: Mount = |ui, _, _| {
        element(ui, "note", |node| node.set_role(Role::Heading));
    };
    let wrong = run(wrong, &case(&json!([]), &json!({ "access": { "role": "none" } })));
    assert_eq!(wrong, [r#"access: role: expected "none", found "heading""#]);
}

/// A button that has `gone` called at the end of each frame in which it is not drawn.
fn watched(ui: &mut Ui, options: &mut Options, gone: fn(&Ui)) {
    control(ui, options);
    let ctx = ui.ctx().clone();
    let drawn = Id::unique("drawn");
    if options.flag("watched").is_none() {
        options.set("watched", true);
        let watch = move |ui: &mut Ui| {
            let last = ui.data(|data| data.get_temp::<u64>(drawn));
            if last != Some(ui.ctx().cumulative_pass_nr()) {
                gone(ui);
            }
        };
        ctx.on_end_pass("trial", Arc::new(watch));
    }
    let now = ctx.cumulative_pass_nr();
    ctx.data_mut(|data| data.insert_temp(drawn, now));
}

#[test]
fn a_component_that_breaks_down_when_it_is_taken_away_has_not_passed() {
    let one = case(&json!([]), &json!({ "access": { "name": "Save" } }));
    let right = run(|ui, options, _| watched(ui, options, |_| ()), &one);
    assert_eq!(right, Vec::<String>::new());
    let wrong = run(
        |ui, options, _| watched(ui, options, |_| panic!("the trial is gone")),
        &one,
    );
    assert_eq!(wrong, ["it breaks down: the trial is gone"]);
}

#[test]
fn a_component_that_moves_on_when_it_is_taken_away_has_not_passed() {
    let wrong = run(
        |ui, options, _| watched(ui, options, |ui| ui.ctx().request_repaint()),
        &case(&json!([]), &json!({ "access": { "name": "Save" } })),
    );
    let still = "something still moves after 10 s. A loop goes through `looping`";
    assert_eq!(wrong, [format!("taken away: {still}")]);
}

#[test]
fn an_option_that_was_set_to_nothing_is_not_its_default() {
    assert_fault(
        &json!({ "options": { "checked": false } }),
        |ui, options, _| {
            if control(ui, options).clicked() {
                options.set("checked", false);
            }
        },
        |ui, options, _| {
            if control(ui, options).clicked() {
                options.set("checked", None::<bool>);
            }
        },
        "options: checked: expected false, found nothing",
    );
}
