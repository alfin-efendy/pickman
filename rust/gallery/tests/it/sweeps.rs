//! What holds for every example of every page: it comes to rest, and it holds at twice the size. And what holds
//! for every page with something that opens: it leaves nothing behind. A new page is found by itself. What a sweep finds is written down too, so that `bun run check` can name the
//! page and the example.

mod leaks;
mod rest;
mod size;
mod trials;
mod view;
mod wheel;

use std::fs;
use std::path::Path;

use pickman_gallery::pages::PAGES;
use serde_json::json;

use crate::runner::Fault;
use crate::shown::{self, Shown};

/// Goes over every example of the gallery that is not left out.
#[track_caller]
fn sweep(name: &str, is_left_out: fn(&Shown) -> bool, look: fn(&Shown) -> Result<(), Fault>) {
    let all = PAGES.iter().flat_map(Shown::of_page);
    let (left_out, examples): (Vec<_>, Vec<_>) = all.partition(is_left_out);
    sweep_over(name, &examples, left_out.len(), look);
}

/// Goes over these examples. `tools/check/checks/49-rust-sweeps.ts` reads the file that it writes.
#[track_caller]
fn sweep_over(name: &str, examples: &[Shown], left_out: usize, look: fn(&Shown) -> Result<(), Fault>) {
    let failures = shown::each(examples, look);
    let written: Vec<_> = failures
        .iter()
        .map(|one| json!({ "page": one.page, "example": one.example, "fault": one.fault }))
        .collect();
    let folder = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../build/sweeps/egui");
    let file = folder.join(format!("{name}.json"));
    let written = json!({
        "examples": examples.len(),
        "leftOut": left_out,
        "failures": written,
    });
    fs::create_dir_all(&folder)
        .and_then(|()| fs::write(&file, format!("{written:#}\n")))
        .unwrap_or_else(|error| panic!("{}: {error}", file.display()));
    shown::assert_none(&failures);
}

#[test]
fn every_page_comes_to_rest() {
    sweep("rest", |shown| shown.moves, rest::comes_to_rest);
}

#[test]
fn every_page_that_opens_leaves_nothing_behind() {
    sweep_over(
        "leaks",
        &leaks::pages_that_open(),
        0,
        leaks::leaves_nothing_behind,
    );
}

#[test]
fn every_page_holds_at_twice_the_size() {
    sweep("size", |_| false, size::holds_at_twice_the_size);
}
