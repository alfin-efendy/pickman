//! The gallery of egui: every page of every component, with switches for mode, accent and
//! reduced motion. Ticket 12 fills it; today it is an empty program that builds.

// The pages of a later ticket are drawn with these two: pickman-egui draws them, eframe opens the
// window and runs the event loop.
use eframe as _;
use pickman_egui as _;

fn main() {
    println!("pickman gallery for egui, version {}", env!("CARGO_PKG_VERSION"));
    println!("pages: not built yet");
    println!(
        "the page is drawn on {:?}",
        pickman_tokens::Colors::LIGHT.background
    );
}
