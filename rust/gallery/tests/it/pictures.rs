//! The pictures of the examples: each one alone, after its steps, in light and in dark. `make` writes
//! them for `tools/pictures/egui.ts`. It stands among the tests because the steps of an example are
//! those of the runner of the cases.

mod painter;
#[cfg(windows)]
mod trials;

use std::fs;
use std::path::{Path, PathBuf};

use pickman_egui::theme::color32;
use pickman_egui::{Mode, Theme};
use pickman_gallery::pages::PAGES;
use serde_json::Value as Json;

use crate::runner::Fault;
use crate::runner::stage::Setting;
use crate::shown::{self, Shown};
use painter::{Painter, Picture};

const MODES: [(&str, Mode); 2] = [("light", Mode::Light), ("dark", Mode::Dark)];

/// An example as its picture shows it: after its steps, with all motion at its end and every loop at
/// its start. `scale` is how many pixels of the picture are one pixel of the window.
fn picture(shown: &Shown, mode: Mode, scale: f32) -> Result<Picture, Fault> {
    let setting = Setting {
        mode,
        loops_rest: true,
        ..shown.setting()?
    };
    let canvas = Painter::get()?.canvas();
    let renderer = canvas.clone();
    let mut stage = shown.start(&setting, |harness| {
        harness.with_pixels_per_point(scale).renderer(renderer)
    });
    shown.go(&mut stage)?;
    stage.settle()?;
    let background = Theme::of(&stage.window.ctx).colors.background;
    canvas.paint(&stage.window, color32(background))
}

/// What `tools/pictures/egui.ts` asks for.
struct Wish {
    /// The names of the pages. Without one, every page is wanted.
    pages: Vec<String>,
    folder: PathBuf,
    scale: f32,
}

impl Wish {
    fn read(text: &str) -> Option<Self> {
        let wish: Json = serde_json::from_str(text).ok()?;
        let pages = wish["pages"].as_array()?.iter();
        Some(Self {
            pages: pages.filter_map(Json::as_str).map(str::to_owned).collect(),
            folder: wish["folder"].as_str()?.into(),
            scale: wish["scale"].as_f64()? as f32,
        })
    }
}

/// Paints an example in both modes, each into a file.
fn write(shown: &Shown, folder: &Path, scale: f32) -> Result<(), Fault> {
    fs::create_dir_all(folder).map_err(|error| format!("{}: {error}", folder.display()))?;
    for (name, mode) in MODES {
        let picture = picture(shown, mode, scale)?;
        let file = folder.join(format!("{}.{name}.png", shown.name));
        fs::write(&file, picture.png()?).map_err(|error| format!("{}: {error}", file.display()))?;
    }
    Ok(())
}

#[test]
#[ignore = "`bun run pictures egui` starts it"]
fn make() {
    let wish = std::env::var("PICKMAN_PICTURES").ok();
    let wish = wish.and_then(|wish| Wish::read(&wish));
    let Some(Wish { pages, folder, scale }) = wish else {
        panic!("`bun run pictures egui` starts it, and says in PICKMAN_PICTURES what it wants");
    };
    let is_wanted = |name: &str| pages.is_empty() || pages.iter().any(|page| page == name);
    let wanted = PAGES.iter().filter(|page| is_wanted(page.name));
    let examples: Vec<_> = wanted.flat_map(Shown::of_page).collect();
    let failures = shown::each(&examples, |shown| write(shown, &folder.join(&shown.page), scale));
    shown::assert_none(&failures);
}

#[test]
fn every_example_stands_in_its_window_as_a_whole() {
    let examples: Vec<_> = PAGES.iter().flat_map(Shown::of_page).collect();
    assert!(examples.len() > 40, "{}", examples.len());
    for shown in &examples {
        let setting = shown.setting().unwrap_or_else(|fault| panic!("{fault}"));
        let stage = shown.start(&setting, |harness| harness);
        let (size, window) = (stage.window.state().size, setting.size / setting.text_scale);
        assert!(
            size.x <= window.x && size.y <= window.y,
            "{} of {} is {size:?} in a window of {window:?}",
            shown.name,
            shown.page
        );
    }
}
