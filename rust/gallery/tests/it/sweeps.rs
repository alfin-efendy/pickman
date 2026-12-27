//! What holds for every example of every page: it comes to rest, and it holds at twice the size. A new
//! page is found by itself. What a sweep finds is written down too, so that `bun run check` can name the
//! page and the example.

mod rest;
mod size;
mod trials;

use std::fs;
use std::path::Path;

use pickman_gallery::pages::PAGES;
use serde_json::json;

use crate::runner::Fault;
use crate::shown::{self, Shown};

/// Goes over every example of the gallery. `tools/check/checks/49-rust-sweeps.ts` reads the file.
#[track_caller]
fn sweep(name: &str, look: impl Fn(&Shown) -> Result<(), Fault> + Sync) {
    let examples: Vec<_> = PAGES.iter().flat_map(Shown::of_page).collect();
    let failures = shown::each(&examples, look);
    let written: Vec<_> = failures
        .iter()
        .map(|one| json!({ "page": one.page, "example": one.example, "fault": one.fault }))
        .collect();
    let folder = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../build/sweeps/egui");
    let file = folder.join(format!("{name}.json"));
    let written = json!({ "examples": examples.len(), "failures": written });
    fs::create_dir_all(&folder)
        .and_then(|()| fs::write(&file, format!("{written:#}\n")))
        .unwrap_or_else(|error| panic!("{}: {error}", file.display()));
    shown::assert_none(&failures);
}

#[test]
fn every_page_comes_to_rest() {
    sweep("rest", rest::comes_to_rest);
}

#[test]
fn every_page_holds_at_twice_the_size() {
    sweep("size", size::holds_at_twice_the_size);
}
