//! One fault for each thing that a case can expect. Each stands beside the component that does it right,
//! so that a runner that finds a fault everywhere fails as well.

use eframe::egui::accesskit::{Live, Node, Role};
use eframe::egui::text::{CCursor, CCursorRange};
use eframe::egui::{Id, Sense, TextEdit, Ui, WidgetInfo, vec2};
use pickman_egui::shared::part;
use pickman_gallery::mounts::{Mount, Mounted};
use pickman_gallery::options::{Emit, Options};
use serde_json::{Value as Json, json};

use crate::runner::run_case;

use super::time::turns;
use super::{SIZE, button, case, contract, control, element, piece, piece_at, run};

/// The right component passes the case, and the wrong one fails it with this line.
#[track_caller]
fn assert_fault(steps: &Json, expect: &Json, right: Mount, wrong: Mount, fault: &str) {
    let case = case(steps, expect);
    assert_eq!(run(right, &case), Vec::<String>::new(), "the right one");
    assert_eq!(run(wrong, &case), [fault], "the wrong one");
}

fn press() -> Json {
    json!([{ "press": "control" }])
}

#[test]
fn an_event_is_missing() {
    assert_fault(
        &press(),
        &json!({ "events": [["onPress"]] }),
        button,
        |ui, options, _| drop(control(ui, options)),
        r#"events: expected [["onPress"]], found []: ["onPress"] is missing"#,
    );
}

#[test]
fn an_event_is_too_many() {
    assert_fault(
        &press(),
        &json!({ "events": [["onPress"]] }),
        button,
        |ui, options, emit| {
            let control = control(ui, options);
            // On the way down, and again when it lets go.
            if control.is_pointer_button_down_on() || control.clicked() {
                emit("onPress", None);
            }
        },
        r#"events: expected [["onPress"]], found [["onPress"],["onPress"]]: ["onPress"] is too many"#,
    );
}

/// Tells two events of one press.
fn choose(ui: &mut Ui, options: &Options, emit: &mut Emit<'_>, order: [usize; 2]) {
    if !control(ui, options).clicked() {
        return;
    }
    for index in order {
        let (name, value) = [("onMixedChange", false), ("onCheckedChange", true)][index];
        emit(name, Some(value.into()));
    }
}

#[test]
fn two_events_are_out_of_order() {
    assert_fault(
        &press(),
        &json!({ "events": [["onMixedChange", false], ["onCheckedChange", true]] }),
        |ui, options, emit| choose(ui, options, emit, [0, 1]),
        |ui, options, emit| choose(ui, options, emit, [1, 0]),
        concat!(
            r#"events: expected [["onMixedChange",false],["onCheckedChange",true]], "#,
            r#"found [["onCheckedChange",true],["onMixedChange",false]]: they are out of order"#
        ),
    );
}

#[test]
fn an_event_has_another_value() {
    assert_fault(
        &press(),
        &json!({ "events": [["onMixedChange", false], ["onCheckedChange", true]] }),
        |ui, options, emit| choose(ui, options, emit, [0, 1]),
        |ui, options, emit| {
            if control(ui, options).clicked() {
                emit("onMixedChange", Some(false.into()));
                emit("onCheckedChange", Some(false.into()));
            }
        },
        concat!(
            r#"events: expected [["onMixedChange",false],["onCheckedChange",true]], "#,
            r#"found [["onMixedChange",false],["onCheckedChange",false]]: "#,
            r#"["onCheckedChange",true] is missing, ["onCheckedChange",false] is too many"#
        ),
    );
}

#[test]
fn an_option_has_another_value() {
    assert_fault(
        &press(),
        &json!({ "options": { "checked": true } }),
        |ui, options, _| {
            if control(ui, options).clicked() {
                options.set("checked", true);
            }
        },
        |ui, options, _| drop(control(ui, options)),
        "options: checked: expected true, found false",
    );
}

#[test]
fn the_focus_is_nowhere() {
    assert_fault(
        &press(),
        &json!({ "focus": "control" }),
        |ui, options, _| {
            let control = control(ui, options);
            if control.clicked() {
                control.request_focus();
            }
        },
        |ui, options, _| drop(control(ui, options)),
        "focus: expected control, found nothing",
    );
}

#[test]
fn the_focus_is_in_another_part() {
    fn rows(ui: &mut Ui, focused: &str) {
        for name in ["row/a", "row/b"] {
            let row = piece(ui, name, SIZE, Sense::click());
            row.widget_info(|| WidgetInfo::labeled(Role::Button, true, name));
            if name == focused {
                row.request_focus();
            }
        }
    }
    assert_fault(
        &json!([]),
        &json!({ "focus": "row/b" }),
        |ui, _, _| rows(ui, "row/b"),
        |ui, _, _| rows(ui, "row/a"),
        "focus: expected row/b, found row/a",
    );
    assert_fault(
        &json!([]),
        &json!({ "focus": null }),
        |ui, _, _| rows(ui, ""),
        |ui, _, _| rows(ui, "row/a"),
        "focus: expected nothing, found row/a",
    );
}

#[test]
fn a_part_cannot_be_seen() {
    assert_fault(
        &press(),
        &json!({ "visible": { "panel": true, "control": true } }),
        |ui, options, _| panel(ui, options, true),
        |ui, options, _| panel(ui, options, false),
        "visible: panel: expected true, found false",
    );
    assert_fault(
        &json!([]),
        &json!({ "visible": { "panel": false } }),
        |ui, options, _| panel(ui, options, true),
        |ui, _, _| drop(piece(ui, "panel", SIZE, Sense::empty())),
        "visible: panel: expected false, found true",
    );
}

/// A press opens a panel, if it opens.
fn panel(ui: &mut Ui, options: &mut Options, opens: bool) {
    if control(ui, options).clicked() && opens {
        options.set("open", true);
    }
    if options.flag("open") == Some(true) {
        piece(ui, "panel", SIZE, Sense::empty());
    }
}

#[test]
fn the_role_is_another_one() {
    assert_fault(
        &json!([]),
        &json!({ "access": { "role": "switch", "name": "Save" } }),
        |ui, _, _| {
            element(ui, "control", |node| {
                node.set_role(Role::Switch);
                node.set_label("Save");
            });
        },
        button,
        r#"access: role: expected "switch", found "button""#,
    );
}

#[test]
fn the_name_is_another_one() {
    assert_fault(
        &json!([]),
        &json!({ "access": { "role": "button", "name": "Save" } }),
        button,
        |ui, _, _| drop(control(ui, &Options::default().with("label", "Send"))),
        r#"access: name: expected "Save", found "Send""#,
    );
}

/// A button with something more that a screen reader gets.
fn told(ui: &mut Ui, options: &Options, tell: impl FnOnce(&mut Node)) {
    let control = control(ui, options);
    ui.ctx().accesskit_node_builder(control.id, tell);
}

#[test]
fn the_description_is_missing() {
    assert_fault(
        &json!([]),
        &json!({ "access": { "description": "The agent waits." } }),
        |ui, options, _| told(ui, options, |node| node.set_description("The agent waits.")),
        button,
        r#"access: description: expected "The agent waits.", found nothing"#,
    );
}

#[test]
fn a_state_is_missing() {
    assert_fault(
        &json!([]),
        &json!({ "access": { "busy": true, "disabled": false } }),
        |ui, options, _| told(ui, options, Node::set_busy),
        button,
        "access: busy: expected true, found false",
    );
}

#[test]
fn a_single_part_is_announced_as_something_else() {
    fn row(ui: &mut Ui, is_selected: bool) {
        element(ui, "row/a", |node| {
            node.set_role(Role::ListBoxOption);
            node.set_label("Light");
            node.set_selected(is_selected);
        });
    }
    assert_fault(
        &json!([]),
        &json!({ "accessOf": { "row/a": { "role": "option", "selected": true } } }),
        |ui, _, _| row(ui, true),
        |ui, _, _| row(ui, false),
        "accessOf: row/a: selected: expected true, found false",
    );
}

#[test]
fn an_announcement_is_missing() {
    fn copies(ui: &mut Ui, options: &mut Options, live: Live) {
        if control(ui, options).clicked() {
            options.set("copied", true);
        }
        let text = options.flag("copied").map_or("Copy it", |_| "Copied");
        element(ui, "note", |node| {
            node.set_role(Role::Status);
            node.set_label(text);
            node.set_live(live);
        });
    }
    assert_fault(
        &press(),
        &json!({ "announced": ["Copied"] }),
        |ui, options, _| copies(ui, options, Live::Polite),
        |ui, options, _| copies(ui, options, Live::Off),
        r#"announced: expected ["Copied"], found []"#,
    );
}

#[test]
fn the_selected_text_is_another_one() {
    fn field(ui: &mut Ui, selected: usize) {
        let id = Id::unique("field");
        let mut text = "kes to go".to_owned();
        let mut field = TextEdit::singleline(&mut text).id(id).show(ui);
        part(ui, "input", &field.response);
        ui.ctx()
            .accesskit_node_builder(id, |node| node.set_label("Command"));
        if field.response.gained_focus() {
            let range = CCursorRange::two(CCursor::new(0), CCursor::new(selected));
            field.state.cursor.set_char_range(Some(range));
            field.state.store(ui.ctx(), id);
        }
    }
    assert_fault(
        &json!([{ "focus": "input" }]),
        &json!({ "selection": "kes" }),
        |ui, _, _| field(ui, 3),
        |ui, _, _| field(ui, 2),
        r#"selection: expected "kes", found "ke""#,
    );
}

#[test]
fn the_size_is_another_one() {
    assert_fault(
        &json!([]),
        &json!({ "size": { "control": { "width": 80, "height": 32 } } }),
        // Half a pixel more is no fault.
        |ui, _, _| drop(piece(ui, "control", vec2(80.5, 32.0), Sense::empty())),
        |ui, _, _| drop(piece(ui, "control", vec2(80.0, 32.75), Sense::empty())),
        "size: control: height: expected 32, found 32.75",
    );
}

fn pair(ui: &mut Ui) {
    ui.spacing_mut().item_spacing = vec2(0.0, 0.0);
    for name in ["text", "actions"] {
        piece(ui, name, SIZE, Sense::empty());
    }
}

#[test]
fn a_part_stands_at_another_place() {
    assert_fault(
        &json!([]),
        &json!({ "place": [["text", "above", "actions"]] }),
        |ui, _, _| pair(ui),
        |ui, _, _| drop(ui.horizontal(pair)),
        // Both together stand in the middle of a window of 1200 by 800.
        concat!(
            "place: expected text above actions, ",
            "found text at 520, 384 to 600, 416 and actions at 600, 384 to 680, 416"
        ),
    );
}

#[test]
fn each_relation_of_two_places_is_told_from_the_others() {
    let column: Mount = |ui, _, _| pair(ui);
    let row: Mount = |ui, _, _| drop(ui.horizontal(pair));
    let nested: Mount = |ui, _, _| {
        let outer = piece(ui, "actions", SIZE, Sense::empty());
        piece_at(ui, "text", outer.rect.shrink(2.0), Sense::empty());
    };
    for (mount, holds) in [
        (
            column,
            [["text", "above", "actions"], ["actions", "below", "text"]].as_slice(),
        ),
        (
            row,
            &[["text", "before", "actions"], ["actions", "after", "text"]],
        ),
        (nested, &[["text", "inside", "actions"]]),
    ] {
        for how in ["above", "below", "before", "after", "inside"] {
            for [one, other] in [["text", "actions"], ["actions", "text"]] {
                let relation = [one, how, other];
                let faults = run(mount, &case(&json!([]), &json!({ "place": [relation] })));
                assert_eq!(
                    faults.is_empty(),
                    holds.contains(&relation),
                    "{relation:?}: {faults:?}"
                );
            }
        }
    }
}

#[test]
fn something_still_moves() {
    assert_fault(
        &json!([]),
        &json!({ "moving": false }),
        button,
        |ui, options, _| {
            control(ui, options);
            turns(ui);
        },
        "moving: expected false, found true",
    );
}

#[test]
fn every_difference_is_named_and_each_with_its_key() {
    let faults = run(
        |ui, options, _| drop(control(ui, options)),
        &case(
            &press(),
            &json!({
                "events": [["onPress"]],
                "options": { "checked": true, "label": "Save" },
                "access": { "role": "switch", "name": "Send" }
            }),
        ),
    );
    assert_eq!(
        faults,
        [
            "options: checked: expected true, found false",
            r#"events: expected [["onPress"]], found []: ["onPress"] is missing"#,
            r#"access: name: expected "Send", found "Save""#,
            r#"access: role: expected "switch", found "button""#,
        ]
    );
}

#[test]
fn a_part_that_is_not_there_is_a_fault_wherever_it_is_named() {
    let expect = json!({
        "accessOf": { "row/a": { "role": "option" } },
        "size": { "row/a": { "width": 1 } },
        "place": [["control", "above", "row/a"]]
    });
    assert_eq!(
        run(button, &case(&json!([]), &expect)),
        [
            "accessOf: row/a: there is no such part on the screen",
            "size: row/a: there is no such part on the screen",
            "place: expected control above row/a: there is no part row/a on the screen",
        ]
    );
    let steps = json!([{ "press": "row/a" }]);
    assert_eq!(
        run(button, &case(&steps, &json!({ "events": [] }))),
        [r#"step {"press":"row/a"}: there is no part row/a to be seen"#]
    );
}

#[test]
fn a_control_without_a_name_fails_its_case() {
    let faults = run(
        |ui, _, _| drop(control(ui, &Options::default())),
        &case(&json!([]), &json!({ "access": { "role": "button" } })),
    );
    assert_eq!(faults.len(), 1, "{faults:?}");
    assert!(
        faults[0].starts_with("a control has no name: Button at "),
        "{faults:?}"
    );
}

#[test]
fn a_component_that_panics_fails_its_case_and_no_other() {
    let faults = run(
        |ui, options, _| {
            ui.label(options.needed("href", options.text("href")));
        },
        &case(&json!([]), &json!({ "events": [] })),
    );
    // An option of another platform has no default here.
    assert_eq!(
        faults,
        ["it breaks down: the option href is required, and nobody set it"]
    );
}

#[test]
fn a_case_without_its_fixture_or_its_component_says_so() {
    let alone = case(&json!([]), &json!({ "events": [] }));
    let mut in_a_dialog = alone.clone();
    in_a_dialog["fixture"] = json!("in-a-dialog");
    let nothing = Mounted {
        name: "trial",
        mount: None,
        example: ("trial", |_| ()),
        fixtures: &[],
    };
    assert_eq!(
        run_case(&contract(), &nothing, &alone),
        ["Trial cannot stand alone, so this case needs a fixture"]
    );
    assert_eq!(
        run_case(&contract(), &nothing, &in_a_dialog),
        ["Trial has no fixture in-a-dialog"]
    );
}
