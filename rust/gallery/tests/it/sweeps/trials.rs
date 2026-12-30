//! The tests of the sweeps, with trial examples that each break one rule, or look as if they did.

mod fields;
mod heights;
mod hidden;
mod leaks;
mod panels;
mod pills;
mod rest;
mod size;

use pickman_gallery::mounts::Mount;
use serde_json::{Value as Json, json};

use crate::runner::Fault;
use crate::shown::{Draw, Shown};

/// An example of the page `trial`.
fn trial(mount: Mount, example: &Json) -> Shown {
    on_the_page("trial", mount, example)
}

fn on_the_page(page: &str, mount: Mount, example: &Json) -> Shown {
    Shown::new(page, Draw::Mounted(mount), example).unwrap_or_else(|fault| panic!("{fault}"))
}

fn plain() -> Json {
    json!({ "name": "plain" })
}

/// What a sweep says of an example, and nothing when it finds nothing.
fn said(shown: &Shown, look: fn(&Shown) -> Result<(), Fault>) -> String {
    let outcome = shown.attempt(|| look(shown));
    outcome
        .err()
        .map_or_else(String::new, |failure| failure.to_string())
}
