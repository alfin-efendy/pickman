//! What became of each case of one component in this run. `bun run check` and the tools read it in
//! `build/cases/egui/<component>.json`, which the next run writes anew.

use std::fs;
use std::path::Path;

use pickman_gallery::mounts::Mounted;
use serde_json::{Value as Json, json};

use super::contract::{Contract, platforms};
use super::run_case;

/// Runs every case of a contract, but for those that are for other platforms only.
pub fn run_contract(contract: &Contract, component: &Mounted) -> Json {
    let cases = contract.cases().iter().map(|case| {
        let name = &case["it"];
        if let Some(only) = platforms(case).filter(|only| !only.contains(&"egui")) {
            let reason = format!("only on {}", only.join(" and "));
            return json!({ "name": name, "result": "left out", "reason": reason });
        }
        let faults = run_case(contract, component, case);
        if faults.is_empty() {
            json!({ "name": name, "result": "passed" })
        } else {
            json!({ "name": name, "result": "failed", "reason": faults.join("; ") })
        }
    });
    let cases: Json = cases.collect();
    json!({ "component": component.name, "platform": "egui", "cases": cases })
}

/// Writes the file of the component into the folder.
pub fn write(record: &Json, folder: &Path) {
    let name = record["component"].as_str().unwrap_or_default();
    let file = folder.join(format!("{name}.json"));
    let written = fs::create_dir_all(folder).and_then(|()| fs::write(&file, format!("{record:#}\n")));
    written.unwrap_or_else(|error| panic!("{}: {error}", file.display()));
}

/// One line for each case that has failed.
pub fn failures(record: &Json) -> Vec<String> {
    let cases = record["cases"].as_array().into_iter().flatten();
    let failed = cases.filter(|case| case["result"] == "failed");
    let word = |json: &Json| json.as_str().unwrap_or_default().to_owned();
    failed
        .map(|case| format!("{}: {}", word(&case["name"]), word(&case["reason"])))
        .collect()
}
