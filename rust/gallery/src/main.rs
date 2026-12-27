//! Opens the gallery of egui in a window:
//! `pickman-gallery [page] [--mode <mode>] [--accent <accent>] [--motion <motion>]`.

use std::process::ExitCode;

use eframe::NativeOptions;
use eframe::egui::ViewportBuilder;
use pickman_gallery::choices::Choices;
use pickman_gallery::frame::Gallery;

/// The name in the bar of the window.
const NAME: &str = "pickman gallery";

fn main() -> ExitCode {
    let choices = match Choices::read(std::env::args().skip(1)) {
        Ok(choices) => choices,
        Err(refused) => {
            eprintln!("{refused}");
            return ExitCode::from(2);
        }
    };
    let options = NativeOptions {
        viewport: ViewportBuilder::default()
            .with_title(NAME)
            .with_inner_size([1200.0, 800.0])
            .with_min_inner_size([320.0, 320.0]),
        ..NativeOptions::default()
    };
    match eframe::run_native(NAME, options, Box::new(|_| Ok(Box::new(Gallery::new(choices))))) {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("The gallery cannot open a window: {error}");
            ExitCode::FAILURE
        }
    }
}
