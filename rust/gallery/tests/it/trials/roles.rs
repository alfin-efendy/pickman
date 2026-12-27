//! One test for each row of the two tables in section 8 of
//! `docs/specs/2026-12-26-ui-kit-foundation/contracts/components.md`: an element with what stands in the
//! column of AccessKit is read by the name of the contracts.

use eframe::egui::accesskit::{Invalid, Live, Node, Role, Toggled};
use eframe::egui::{Id, Sense, Ui};
use pickman_gallery::mounts::Mount;
use serde_json::{Value as Json, json};

use super::{SIZE, button, case, control, element, piece, run};

/// The column of AccessKit beside the names in the contracts.
const ROLES: &[(&str, Role)] = &[
    ("button", Role::Button),
    ("link", Role::Link),
    ("switch", Role::Switch),
    ("checkbox", Role::CheckBox),
    ("radio", Role::RadioButton),
    ("radiogroup", Role::RadioGroup),
    ("group", Role::Group),
    ("tablist", Role::TabList),
    ("tab", Role::Tab),
    ("tabpanel", Role::TabPanel),
    ("textbox", Role::TextInput),
    ("textbox", Role::MultilineTextInput),
    ("textbox", Role::PasswordInput),
    ("combobox", Role::ComboBox),
    ("combobox", Role::EditableComboBox),
    ("listbox", Role::ListBox),
    ("option", Role::ListBoxOption),
    ("dialog", Role::Dialog),
    ("alertdialog", Role::AlertDialog),
    ("menu", Role::Menu),
    ("menuitem", Role::MenuItem),
    ("menuitemcheckbox", Role::MenuItemCheckBox),
    ("menuitemradio", Role::MenuItemRadio),
    ("tooltip", Role::Tooltip),
    ("status", Role::Status),
    ("alert", Role::Alert),
    ("separator", Role::Splitter),
    ("heading", Role::Heading),
];

/// Each element of the table with this name has the role, for the component and for its part.
#[track_caller]
fn assert_role(name: &str) {
    let rows: Vec<_> = ROLES
        .iter()
        .enumerate()
        .filter(|(_, row)| row.0 == name)
        .collect();
    assert!(!rows.is_empty(), "the table has no {name}");
    for (index, (_, role)) in rows {
        let mount: Mount = |ui, options, _| {
            let row = options.number("row").unwrap_or_default() as usize;
            element(ui, "control", |node| {
                node.set_role(ROLES[row].1);
                node.set_label("Trial");
            });
        };
        let expected = |role: &str| {
            let tree = json!({ "role": role, "name": "Trial" });
            let mut one = case(
                &json!([]),
                &json!({ "access": tree, "accessOf": { "control": tree } }),
            );
            one["with"] = json!({ "row": index });
            one
        };
        assert_eq!(run(mount, &expected(name)), Vec::<String>::new(), "{role:?}");
        // The runner has not agreed to whatever it was asked for.
        let other = if name == "button" { "link" } else { "button" };
        let differs = format!("role: expected \"{other}\", found \"{name}\"");
        assert_eq!(
            run(mount, &expected(other)),
            [
                format!("access: {differs}"),
                format!("accessOf: control: {differs}")
            ],
            "{role:?}"
        );
    }
}

#[test]
fn role_button() {
    assert_role("button");
}

#[test]
fn role_link() {
    assert_role("link");
}

#[test]
fn role_switch() {
    assert_role("switch");
}

#[test]
fn role_checkbox() {
    assert_role("checkbox");
}

#[test]
fn role_radio_and_radiogroup() {
    assert_role("radio");
    assert_role("radiogroup");
}

#[test]
fn role_group() {
    assert_role("group");
}

#[test]
fn role_tablist_tab_and_tabpanel() {
    assert_role("tablist");
    assert_role("tab");
    assert_role("tabpanel");
}

#[test]
fn role_textbox() {
    assert_role("textbox");
}

#[test]
fn role_combobox() {
    assert_role("combobox");
}

#[test]
fn role_listbox_and_option() {
    assert_role("listbox");
    assert_role("option");
}

#[test]
fn role_dialog_and_alertdialog() {
    assert_role("dialog");
    assert_role("alertdialog");
}

#[test]
fn role_menu_and_its_items() {
    assert_role("menu");
    assert_role("menuitem");
    assert_role("menuitemcheckbox");
    assert_role("menuitemradio");
}

#[test]
fn role_tooltip() {
    assert_role("tooltip");
}

#[test]
fn role_status_and_alert() {
    assert_role("status");
    assert_role("alert");
}

#[test]
fn role_separator() {
    assert_role("separator");
}

#[test]
fn role_heading_with_its_level() {
    assert_role("heading");
    let mount: Mount = |ui, _, _| {
        element(ui, "control", |node| {
            node.set_role(Role::Heading);
            node.set_level(2);
        });
    };
    assert_told(
        mount,
        &json!({ "role": "heading", "level": 2 }),
        &json!({ "level": 3 }),
    );
}

#[test]
fn a_part_with_a_role_of_its_own_does_not_stand_for_the_component() {
    // The contract gives the part `title` a role, and here it is a button that comes first.
    let faults = |mount: Mount| {
        let expect = json!({ "access": { "role": "button", "name": "Save" } });
        run(mount, &case(&json!([]), &expect))
    };
    let link: Mount = |ui, _, _| {
        for (name, role) in [("title", Role::Button), ("control", Role::Link)] {
            element(ui, name, |node| {
                node.set_role(role);
                node.set_label("Save");
            });
        }
    };
    assert_eq!(faults(link), [r#"access: role: expected "button", found "link""#]);
    let right: Mount = |ui, _, _| {
        for (name, label) in [("title", "Close"), ("control", "Save")] {
            element(ui, name, |node| {
                node.set_role(Role::Button);
                node.set_label(label);
            });
        }
    };
    assert_eq!(faults(right), Vec::<String>::new());
}

#[test]
fn the_text_of_a_part_with_a_role_of_its_own_does_not_name_the_component() {
    let mount: Mount = |ui, _, _| {
        element(ui, "title", |node| {
            node.set_role(Role::Label);
            node.set_value("Save");
        });
    };
    let faults = run(mount, &case(&json!([]), &json!({ "access": { "name": "Save" } })));
    assert_eq!(faults, [r#"access: name: expected "Save", found nothing"#]);
}

/// The component is told so to a screen reader, and not as `wrong` says.
#[track_caller]
fn assert_told(mount: Mount, right: &Json, wrong: &Json) {
    let faults = |access: &Json| run(mount, &case(&json!([]), &json!({ "access": access })));
    assert_eq!(faults(right), Vec::<String>::new());
    assert_eq!(faults(wrong).len(), 1, "{wrong}");
}

/// An element with a role and a name, and what `describe` adds.
fn told(ui: &mut Ui, role: Role, describe: impl FnOnce(&mut Node)) {
    element(ui, "control", |node| {
        node.set_role(role);
        node.set_label("Trial");
        describe(node);
    });
}

#[test]
fn state_name() {
    assert_told(button, &json!({ "name": "Save" }), &json!({ "name": "save" }));
    // Another element may give it, as a Label does.
    let labelled: Mount = |ui, _, _| {
        let label = ui.label("Command");
        let field = piece(ui, "input", SIZE, Sense::click());
        ui.ctx().accesskit_node_builder(field.id, |node| {
            node.set_role(Role::TextInput);
            node.push_labelled_by(label.id.accesskit_id());
        });
    };
    let right = json!({ "role": "textbox", "name": "Command" });
    assert_told(labelled, &right, &json!({ "name": null }));
}

#[test]
fn state_name_of_a_plain_text() {
    let text: Mount = |ui, _, _| drop(ui.label("Connected"));
    let right = json!({ "role": "none", "name": "Connected", "value": null });
    assert_told(text, &right, &json!({ "name": "Offline" }));
}

#[test]
fn state_description() {
    let mount: Mount = |ui, _, _| told(ui, Role::TextInput, |node| node.set_description("In seconds."));
    let right = json!({ "description": "In seconds." });
    assert_told(mount, &right, &json!({ "description": "In minutes." }));
    assert_told(button, &json!({ "description": null }), &right);
}

#[test]
fn state_pressed_on_a_button() {
    let on: Mount = |ui, _, _| told(ui, Role::Button, |node| node.set_toggled(Toggled::True));
    assert_told(
        on,
        &json!({ "pressed": true, "checked": null }),
        &json!({ "pressed": false }),
    );
    let off: Mount = |ui, _, _| told(ui, Role::Button, |node| node.set_toggled(Toggled::False));
    assert_told(off, &json!({ "pressed": false }), &json!({ "checked": false }));
    // One that never stays on has no such state.
    assert_told(button, &json!({ "pressed": null }), &json!({ "pressed": false }));
}

#[test]
fn state_checked_and_mixed_on_the_others() {
    let on: Mount = |ui, _, _| told(ui, Role::Switch, |node| node.set_toggled(Toggled::True));
    let right = json!({ "checked": true, "mixed": false, "pressed": null });
    assert_told(on, &right, &json!({ "checked": false }));
    let mixed: Mount = |ui, _, _| told(ui, Role::CheckBox, |node| node.set_toggled(Toggled::Mixed));
    assert_told(
        mixed,
        &json!({ "checked": false, "mixed": true }),
        &json!({ "mixed": false }),
    );
}

#[test]
fn state_busy() {
    let mount: Mount = |ui, _, _| told(ui, Role::Button, Node::set_busy);
    assert_told(mount, &json!({ "busy": true }), &json!({ "busy": false }));
    assert_told(button, &json!({ "busy": false }), &json!({ "busy": true }));
}

#[test]
fn state_invalid() {
    let mount: Mount = |ui, _, _| told(ui, Role::TextInput, |node| node.set_invalid(Invalid::True));
    assert_told(mount, &json!({ "invalid": true }), &json!({ "invalid": false }));
    assert_told(button, &json!({ "invalid": false }), &json!({ "invalid": true }));
}

#[test]
fn state_required() {
    let mount: Mount = |ui, _, _| told(ui, Role::TextInput, Node::set_required);
    assert_told(mount, &json!({ "required": true }), &json!({ "required": false }));
    assert_told(
        button,
        &json!({ "required": false }),
        &json!({ "required": true }),
    );
}

#[test]
fn states_that_are_called_the_same_everywhere() {
    let mount: Mount = |ui, _, _| {
        told(ui, Role::ComboBox, |node| {
            node.set_expanded(true);
            node.set_disabled();
            node.set_selected(false);
            node.set_value("Light");
        });
    };
    let right = json!({ "expanded": true, "disabled": true, "selected": false, "value": "Light" });
    for wrong in [
        json!({ "expanded": false }),
        json!({ "disabled": false }),
        json!({ "selected": true }),
        json!({ "value": "Dark" }),
    ] {
        assert_told(mount, &right, &wrong);
    }
}

/// A press writes the next of these texts into an element that is live, or stands in one that is.
fn announces(ui: &mut Ui, presses: usize) {
    ui.scope(|ui| {
        ui.ctx()
            .accesskit_node_builder(ui.unique_id(), |node| node.set_live(Live::Polite));
        ui.label(["", "Copied", "Copied twice"][presses.min(2)]);
    });
    ui.label("Nobody hears this");
    element(ui, "hidden", |node| {
        node.set_role(Role::Status);
        node.set_live(Live::Assertive);
        node.set_hidden();
        node.set_label(format!("Pressed {presses} times"));
    });
}

#[test]
fn state_announced_by_itself() {
    let mount: Mount = |ui, options, _| {
        let presses = options.number("presses").unwrap_or_default();
        if control(ui, options).clicked() {
            options.set("presses", presses + 1.0);
        }
        announces(ui, presses as usize);
    };
    let press = json!({ "press": "control" });
    for (steps, announced) in [
        (json!([]), json!([])),
        (json!([press]), json!(["Copied"])),
        (json!([press, press]), json!(["Copied", "Copied twice"])),
        // The same text once more is not said again.
        (json!([press, press, press]), json!(["Copied", "Copied twice"])),
    ] {
        let faults = run(mount, &case(&steps, &json!({ "announced": announced })));
        assert_eq!(faults, Vec::<String>::new(), "{steps}");
    }
    let faults = run(mount, &case(&json!([press]), &json!({ "announced": [] })));
    assert_eq!(faults, [r#"announced: expected [], found ["Copied"]"#]);
}

#[test]
fn what_is_hidden_from_a_screen_reader_is_not_there() {
    let mount: Mount = |ui, _, _| {
        element(ui, "panel", |node| {
            node.set_role(Role::Dialog);
            node.set_label("Gone");
            node.set_hidden();
        });
        ui.interact(ui.max_rect(), Id::unique("page"), Sense::empty());
    };
    let expect = json!({ "accessOf": { "panel": { "role": "dialog" } }, "access": { "role": "dialog" } });
    assert_eq!(
        run(mount, &case(&json!([]), &expect)),
        [
            r#"access: role: expected "dialog", found nothing"#,
            r#"accessOf: panel: role: expected "dialog", found nothing"#,
        ]
    );
}
