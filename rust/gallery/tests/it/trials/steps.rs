//! The eight steps, and how they find the parts of a component and of its fixture.

use eframe::egui::accesskit::{Live, Role};
use eframe::egui::{Event, EventFilter, Id, Key, Sense, TextEdit, Ui, WidgetInfo};
use pickman_egui::shared::{part, use_as};
use pickman_gallery::mounts::{Mount, Mounted};
use pickman_gallery::options::{Emit, Options};
use serde_json::{Value as Json, json};

use crate::runner::run_case;

use super::{SIZE, button, case, contract, control, element, piece, piece_at, run};

/// The steps lead to what is expected, and without them it is not there.
#[track_caller]
fn assert_leads_to(mount: Mount, steps: &Json, expect: &Json) {
    assert_eq!(run(mount, &case(steps, expect)), Vec::<String>::new());
    let without = run(mount, &case(&json!([]), expect));
    assert_ne!(without, Vec::<String>::new(), "it holds without a step");
}

/// Buttons below each other. A press tells which one it was, and gives it the focus.
fn rows(ui: &mut Ui, names: &[&str], emit: &mut Emit<'_>) {
    for name in names {
        let row = piece(ui, name, SIZE, Sense::click());
        row.widget_info(|| WidgetInfo::labeled(Role::Button, true, name));
        if row.clicked() {
            row.request_focus();
            emit(&format!("{name}.onPress"), None);
        }
    }
}

#[test]
fn focus_shows_the_focus_line_as_the_keyboard_does() {
    let expect = json!({ "focus": "control", "visible": { "ring": true }, "events": [] });
    assert_leads_to(button, &json!([{ "focus": "control" }]), &expect);
}

#[test]
fn focus_shows_the_line_also_on_what_a_press_has_given_the_focus() {
    let mount: Mount = |ui, options, _| {
        let control = control(ui, options);
        if control.clicked() {
            control.request_focus();
        }
    };
    let press = json!({ "press": "control" });
    let without_line = json!({ "focus": "control", "visible": { "ring": false } });
    assert_leads_to(mount, &json!([press]), &without_line);
    let with_line = json!({ "focus": "control", "visible": { "ring": true } });
    assert_leads_to(mount, &json!([press, { "focus": "control" }]), &with_line);
}

#[test]
fn focus_reaches_a_part_behind_others_and_one_that_tab_leaves_out() {
    let mount: Mount = |ui, _, emit| {
        rows(ui, &["row/a", "row/b"], emit);
        // A radio that is not chosen stands in the order of Tab only while it has the focus.
        let id = ui.unique_id().with("radio");
        let has_focus = ui.memory(|memory| memory.has_focus(id));
        let sense = if has_focus { Sense::click() } else { Sense::CLICK };
        let radio = piece(ui, "radio", SIZE, sense);
        if radio.has_focus() {
            piece_at(ui, "ring", radio.rect, Sense::empty());
        }
    };
    let expect = json!({ "focus": "row/b", "events": [] });
    assert_leads_to(mount, &json!([{ "focus": "row/b" }]), &expect);
    let expect = json!({ "focus": "radio", "visible": { "ring": true }, "events": [] });
    assert_leads_to(mount, &json!([{ "focus": "radio" }]), &expect);
}

#[test]
fn what_cannot_take_the_focus_is_a_fault() {
    let steps = json!([{ "focus": "panel" }]);
    let faults = run(
        |ui, _, _| drop(piece(ui, "panel", SIZE, Sense::hover())),
        &case(&steps, &json!({ "events": [] })),
    );
    assert_eq!(
        faults,
        [r#"step {"focus":"panel"}: panel does not take the focus"#]
    );
}

#[test]
fn a_part_that_goes_away_when_tab_comes_does_not_take_the_focus() {
    // A menu that Tab closes, and the step strikes Tab. Then there is no row, and nothing has the focus.
    let mount: Mount = |ui, options, emit| {
        if ui.input(|input| input.key_pressed(Key::Tab)) {
            options.set("closed", true);
        }
        if options.flag("closed") != Some(true) {
            rows(ui, &["row/a"], emit);
        }
    };
    let steps = json!([{ "focus": "row/a" }]);
    let expect = json!({ "focus": null, "visible": { "row/a": false }, "events": [] });
    assert_eq!(
        run(mount, &case(&steps, &expect)),
        [r#"step {"focus":"row/a"}: row/a does not take the focus"#]
    );
}

#[test]
fn press_lets_go_on_the_part() {
    let expect = json!({ "events": [["onPress"]] });
    assert_leads_to(button, &json!([{ "press": "control" }]), &expect);
    let twice = json!([{ "press": "control" }, { "press": "control" }]);
    let expect = json!({ "events": [["onPress"], ["onPress"]] });
    assert_leads_to(button, &twice, &expect);
}

#[test]
fn hold_lets_go_after_its_time() {
    let mount: Mount = |ui, options, emit| {
        let now = ui.input(|input| input.time);
        let control = control(ui, options);
        if control.is_pointer_button_down_on() {
            if options.get("since").is_none() {
                options.set("since", now as f32);
            }
        } else if let Some(since) = options.number("since") {
            let held = (now as f32 - since) * 1000.0;
            emit("onHold", Some(held.round().into()));
            options.set("since", None::<f32>);
        }
    };
    let steps = json!([{ "hold": { "part": "control", "ms": 700 } }]);
    assert_leads_to(mount, &steps, &json!({ "events": [["onHold", 700]] }));
}

#[test]
fn hover_stands_on_the_part_and_presses_nothing() {
    let mount: Mount = |ui, options, emit| {
        let control = control(ui, options);
        if control.hovered() {
            piece_at(ui, "hint", control.rect, Sense::empty());
        }
        if control.clicked() {
            emit("onPress", None);
        }
    };
    let expect = json!({ "visible": { "hint": true }, "events": [], "focus": null });
    assert_leads_to(mount, &json!([{ "hover": "control" }]), &expect);
}

#[test]
fn key_goes_to_what_has_the_focus() {
    let expect = json!({ "events": [["onPress"], ["onPress"]] });
    let steps = json!([{ "focus": "control" }, { "key": "Enter" }, { "key": "Space" }]);
    assert_leads_to(button, &steps, &expect);
}

#[test]
fn the_keys_have_the_names_of_the_web() {
    let mount: Mount = |ui, _, emit| {
        let events = ui.input(|input| input.events.clone());
        for event in events {
            if let Event::Key {
                key,
                pressed: true,
                modifiers,
                ..
            } = event
            {
                let held = [
                    (modifiers.shift, "Shift"),
                    (modifiers.ctrl && modifiers.command, "Control"),
                    (modifiers.alt, "Alt"),
                ];
                let held = held.iter().filter(|(is_held, _)| *is_held);
                let mut name: Vec<_> = held.map(|(_, name)| (*name).to_owned()).collect();
                name.push(format!("{key:?}"));
                emit("onKey", Some(name.join("+").into()));
            }
        }
    };
    let keys = [
        ("ArrowDown", "ArrowDown"),
        ("ArrowLeft", "ArrowLeft"),
        ("Escape", "Escape"),
        ("Home", "Home"),
        ("PageUp", "PageUp"),
        ("F6", "F6"),
        ("Space", "Space"),
        ("a", "A"),
        ("Shift+Tab", "Shift+Tab"),
        ("Control+a", "Control+A"),
        ("+", "Plus"),
    ];
    let steps: Json = keys.iter().map(|(key, _)| json!({ "key": key })).collect();
    let events: Json = keys.iter().map(|(_, got)| json!(["onKey", got])).collect();
    assert_leads_to(mount, &steps, &json!({ "events": events }));

    let unknown = run(mount, &case(&json!([{ "key": "Up!" }]), &json!({ "events": [] })));
    assert_eq!(unknown, [r#"step {"key":"Up!"}: no keyboard has a key Up!"#]);
    let unknown = run(
        mount,
        &case(&json!([{ "key": "Hyper+a" }]), &json!({ "events": [] })),
    );
    assert_eq!(
        unknown,
        [r#"step {"key":"Hyper+a"}: there is no key Hyper to hold"#]
    );
}

#[test]
fn tab_and_shift_tab_move_the_focus() {
    let mount: Mount = |ui, _, emit| rows(ui, &["row/a", "row/b", "row/c"], emit);
    let tab = json!({ "key": "Tab" });
    let expect = json!({ "focus": "row/a", "events": [] });
    assert_leads_to(mount, &json!([tab]), &expect);
    let expect = json!({ "focus": "row/b", "events": [] });
    assert_leads_to(mount, &json!([tab, tab, tab, { "key": "Shift+Tab" }]), &expect);
}

/// A text field that tells every change.
fn field(ui: &mut Ui, options: &mut Options, emit: &mut Emit<'_>) {
    let mut text = options.text("value").unwrap_or_default().to_owned();
    let id = Id::unique("field");
    let field = TextEdit::singleline(&mut text).id(id).show(ui).response;
    part(ui, "input", &field);
    ui.ctx()
        .accesskit_node_builder(id, |node| node.set_label("Command"));
    if field.changed() {
        options.set("value", text.clone());
        emit("onValueChange", Some(text.into()));
    }
}

#[test]
fn type_writes_one_letter_after_the_other_each_with_its_event() {
    let expect = json!({
        "options": { "value": "kes" },
        "events": [["onValueChange", "k"], ["onValueChange", "ke"], ["onValueChange", "kes"]]
    });
    let steps = json!([{ "press": "input" }, { "type": "kes" }]);
    assert_leads_to(field, &steps, &expect);
}

#[test]
fn a_line_break_that_is_typed_begins_a_line() {
    let mount: Mount = |ui, options, _| {
        let mut text = options.text("value").unwrap_or_default().to_owned();
        let id = Id::unique("area");
        let area = TextEdit::multiline(&mut text).id(id).show(ui).response;
        part(ui, "input", &area);
        ui.ctx()
            .accesskit_node_builder(id, |node| node.set_label("Prompt"));
        options.set("value", text);
    };
    let steps = json!([{ "press": "input" }, { "type": "a\nb" }]);
    assert_leads_to(mount, &steps, &json!({ "options": { "value": "a\nb" } }));
}

#[test]
fn what_is_typed_also_reaches_what_is_no_text_field() {
    let mount: Mount = |ui, options, emit| {
        let control = control(ui, options);
        if !control.has_focus() {
            return;
        }
        for event in ui.input(|input| input.events.clone()) {
            if let Event::Text(letter) = event {
                emit("onLetter", Some(letter.into()));
            }
        }
    };
    let expect = json!({ "events": [["onLetter", "ß"], ["onLetter", "e"], ["onLetter", " "]] });
    let steps = json!([{ "focus": "control" }, { "type": "ße" }, { "key": "Space" }]);
    assert_leads_to(mount, &steps, &expect);
}

#[test]
fn the_keyboard_can_select_a_text() {
    let steps = json!([{ "press": "input" }, { "type": "kes" }, { "key": "Shift+Home" }]);
    assert_leads_to(field, &steps, &json!({ "selection": "kes" }));
    let steps = json!([{ "press": "input" }, { "type": "kes" }, { "key": "Shift+ArrowLeft" }]);
    assert_leads_to(field, &steps, &json!({ "selection": "s" }));
}

#[test]
fn set_changes_an_option_and_fires_nothing() {
    let expect = json!({ "options": { "label": "Send" }, "events": [], "access": { "name": "Send" } });
    assert_leads_to(button, &json!([{ "set": { "label": "Send" } }]), &expect);
    let back = json!([{ "set": { "value": "a" } }, { "set": { "value": null, "label": "Send" } }]);
    let expect = json!({ "options": { "value": null, "label": "Send" } });
    assert_leads_to(button, &back, &expect);
}

#[test]
fn with_sets_what_differs_from_the_defaults() {
    let mut one = case(&json!([]), &json!({ "access": { "name": "Send" } }));
    assert_eq!(
        run(button, &one),
        [r#"access: name: expected "Send", found "Save""#]
    );
    one["with"] = json!({ "label": "Send" });
    assert_eq!(run(button, &one), Vec::<String>::new());
}

#[test]
fn a_part_is_found_by_its_mark_when_its_id_changes() {
    // Each press puts one more piece before the button, so egui counts to another id.
    let mount: Mount = |ui, options, emit| {
        let before = options.number("before").unwrap_or_default();
        for _ in 0..before as usize {
            ui.allocate_exact_size(SIZE, Sense::click());
        }
        let (_, response) = ui.allocate_exact_size(SIZE, Sense::click());
        response.widget_info(|| WidgetInfo::labeled(Role::Button, true, "Add"));
        part(ui, "control", &response);
        if response.clicked() {
            options.set("before", before + 1.0);
            emit("onPress", None);
        }
    };
    let steps = json!([{ "press": "control" }, { "press": "control" }]);
    let expect = json!({
        "events": [["onPress"], ["onPress"]],
        "accessOf": { "control": { "role": "button", "name": "Add" } }
    });
    assert_leads_to(mount, &steps, &expect);
}

#[test]
fn a_panel_that_comes_with_time_can_be_pressed() {
    use pickman_egui::theme::{Kind, Transition, moving};
    use pickman_tokens::Motion;
    let mount: Mount = |ui, options, emit| {
        if control(ui, options).clicked() {
            options.set("open", true);
        }
        let is_open = options.flag("open") == Some(true);
        let fade = Transition::Timed {
            duration: Motion::BASE.duration_d300,
            curve: Motion::BASE.curve_in_out,
        };
        let target = f32::from(u8::from(is_open));
        let opacity = moving(ui.ctx(), Id::unique("panel"), target, fade, Kind::Look);
        ui.set_opacity(opacity);
        let row = piece(ui, "row/a", SIZE, Sense::click());
        row.widget_info(|| WidgetInfo::labeled(Role::Button, true, "A"));
        if row.clicked() {
            emit("onPress", None);
        }
    };
    let steps = json!([{ "press": "control" }, { "press": "row/a" }]);
    let expect = json!({ "events": [["onPress"]], "visible": { "row/a": true } });
    assert_leads_to(mount, &steps, &expect);
}

/// A trial in a fixture with another component, which the contract calls `field`.
fn in_a_form(ui: &mut Ui, options: &mut Options, emit: &mut Emit<'_>) {
    use_as(ui, "field", |ui| {
        let field = control(ui, &Options::default().with("label", "Command"));
        // The other component has an event of its own, which goes to the application.
        if field.clicked() {
            options.set("label", "Pressed");
        }
        element(ui, "error", |node| {
            node.set_role(Role::Alert);
            node.set_live(Live::Assertive);
            node.set_label(options.text("label").unwrap_or_default());
        });
    });
    button(ui, options, emit);
}

#[test]
fn a_step_and_an_expectation_reach_the_part_of_another_component_in_a_fixture() {
    let component = Mounted {
        name: "trial",
        mount: None,
        example: ("trial", |_| ()),
        fixtures: &[("in-a-form", in_a_form)],
    };
    let mut one = case(
        &json!([{ "press": "field.control" }]),
        &json!({
            "accessOf": { "field.control": { "role": "button", "name": "Command" } },
            // The component itself, and not the one that comes first.
            "access": { "role": "button", "name": "Pressed" },
            "visible": { "field.control": true, "control": true },
            "place": [["field.control", "above", "control"]],
            // What the other one fires and announces does not count.
            "events": [],
            "announced": []
        }),
    );
    one["fixture"] = json!("in-a-form");
    assert_eq!(run_case(&contract(), &component, &one), Vec::<String>::new());
    one["do"] = json!([{ "press": "control" }]);
    assert_eq!(
        run_case(&contract(), &component, &one),
        [
            r#"events: expected [], found [["onPress"]]: ["onPress"] is too many"#,
            r#"access: name: expected "Pressed", found "Save""#,
        ]
    );
    one["do"] = json!([{ "focus": "field.control" }]);
    one["expect"] = json!({ "focus": "field.control" });
    assert_eq!(run_case(&contract(), &component, &one), Vec::<String>::new());
}

#[test]
fn a_key_that_a_component_keeps_for_itself_does_not_move_the_focus() {
    // What a menu does with the arrow keys, which move the focus in egui.
    let mount: Mount = |ui, options, emit| {
        let control = control(ui, options);
        let keeps = EventFilter {
            vertical_arrows: true,
            ..EventFilter::default()
        };
        ui.memory_mut(|memory| memory.set_focus_lock_filter(control.id, keeps));
        if control.has_focus() && ui.input(|input| input.key_pressed(Key::ArrowDown)) {
            emit("onNext", None);
        }
        rows(ui, &["row/a"], emit);
    };
    let steps = json!([{ "focus": "control" }, { "key": "ArrowDown" }]);
    let expect = json!({ "events": [["onNext"]], "focus": "control" });
    assert_leads_to(mount, &steps, &expect);
}
