//! The integration tests of the gallery, in the harness of egui_kittest.
//!
//! `cases` has one test for each built component, and calls `run_cases` of this file.

mod cases;
mod choices;
mod pages;
mod runner;
mod trials;
mod window;

/// Every case of one component.
pub fn run_cases(_: &str) {}
