//! What the runner writes down of a whole contract.

use std::fs;

use pickman_gallery::mounts::Mounted;
use serde_json::{Value as Json, json};

use crate::runner::contract::Contract;
use crate::runner::record::{failures, run_contract, write};

use super::button;

fn contract() -> Contract {
    let press = json!([{ "press": "control" }]);
    Contract::new(json!({
        "name": "Trial",
        "options": { "label": { "type": "string", "default": "Save" } },
        "access": { "role": "button", "name": "label" },
        "cases": [
            { "it": "presses", "do": press, "expect": { "events": [["onPress"]] } },
            { "it": "has a name", "do": [], "expect": { "access": { "name": "Send", "role": "link" } } },
            { "it": "opens a page", "do": press, "expect": { "events": [] }, "only": ["web"] },
            { "it": "vibrates", "do": press, "expect": { "events": [] }, "only": ["web", "flutter"] },
            { "it": "has a button", "do": press, "expect": { "events": [["onPress"]] }, "only": ["egui"] }
        ]
    }))
}

const TRIAL: Mounted = Mounted {
    name: "dropdown-menu",
    mount: Some(button),
    example: ("trial", |_| ()),
    fixtures: &[],
};

#[test]
fn each_case_is_passed_failed_or_left_out_with_the_reason() {
    let record = run_contract(&contract(), &TRIAL);
    let reason = concat!(
        r#"access: name: expected "Send", found "Save"; "#,
        r#"access: role: expected "link", found "button""#
    );
    let wanted = json!({
        "component": "dropdown-menu",
        "platform": "egui",
        "cases": [
            { "name": "presses", "result": "passed" },
            { "name": "has a name", "result": "failed", "reason": reason },
            { "name": "opens a page", "result": "left out", "reason": "only on web" },
            { "name": "vibrates", "result": "left out", "reason": "only on web and flutter" },
            { "name": "has a button", "result": "passed" }
        ]
    });
    assert_eq!(record, wanted);
    assert_eq!(failures(&record), [format!("has a name: {reason}")]);
}

#[test]
fn the_file_of_a_component_is_written_whole_by_each_run() {
    let folder = std::env::temp_dir().join(format!("pickman-cases-{}", std::process::id()));
    let record = |name: &str| {
        json!({
            "component": "dropdown-menu",
            "platform": "egui",
            "cases": [{ "name": name, "result": "passed" }]
        })
    };
    write(&record("a name that is longer than the next one"), &folder);
    write(&record("opens"), &folder);
    let text = fs::read_to_string(folder.join("dropdown-menu.json"));
    let _ = fs::remove_dir_all(&folder);
    let text = text.unwrap_or_else(|error| panic!("{error}"));
    let read: Json = serde_json::from_str(&text).unwrap_or_else(|error| panic!("{error}"));
    assert_eq!(read, record("opens"));
    assert!(text.ends_with("}\n"), "{text}");
}
