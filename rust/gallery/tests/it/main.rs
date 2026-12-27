//! The integration tests of the gallery, in the harness of egui_kittest.
//!
//! `cases` has one test for each built component, and calls `run_cases` of this file.

mod cases;
mod choices;
mod components;
mod pages;
mod pictures;
mod runner;
mod shown;
mod sweeps;
mod trials;
mod window;

use std::path::Path;

use pickman_gallery::mounts::COMPONENTS;

use runner::contract::Contract;
use runner::record;

/// Runs every case of a component, straight from its contract, and writes down what became of each.
///
/// `cargo test --package pickman-gallery --test it cases::button` runs those of Button.
#[track_caller]
pub fn run_cases(name: &str) {
    let component = COMPONENTS.iter().find(|component| component.name == name);
    let component = component.unwrap_or_else(|| panic!("the gallery does not mount {name}"));
    let record = record::run_contract(&Contract::read(name), component);
    let build = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../build/cases/egui");
    record::write(&record, &build);
    let failures = record::failures(&record);
    assert!(failures.is_empty(), "{name}\n{}", failures.join("\n"));
}
