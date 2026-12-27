//! What a gallery can be opened with, on the command line and in its three switches.

use pickman_egui::{Color, Mode, MotionPreference, Primary};

use crate::pages::{self, PAGES, Page};

/// One thing to choose: its name on the command line, its name in the switch, and what it sets.
pub struct Choice<T: 'static> {
    pub key: &'static str,
    pub label: &'static str,
    pub value: T,
}

const fn choice<T>(key: &'static str, label: &'static str, value: T) -> Choice<T> {
    Choice { key, label, value }
}

pub const MODES: [Choice<Mode>; 3] = [
    choice("system", "System", Mode::System),
    choice("light", "Light", Mode::Light),
    choice("dark", "Dark", Mode::Dark),
];

/// The six accents of the settings screen. "Black and white" is the accent of the kit itself.
pub const ACCENTS: [Choice<Option<Color>>; 6] = [
    choice("black-and-white", "Black and white", None),
    choice("sky", "Sky", Some(Color::new(0x02, 0x85, 0xf7, 0xff))),
    choice("violet", "Violet", Some(Color::new(0x7c, 0x4d, 0xff, 0xff))),
    choice("green", "Green", Some(Color::new(0x00, 0xbe, 0x6a, 0xff))),
    choice("amber", "Amber", Some(Color::new(0xf9, 0xa3, 0x00, 0xff))),
    choice("red", "Red", Some(Color::new(0xee, 0x34, 0x3b, 0xff))),
];

pub const MOTIONS: [Choice<MotionPreference>; 2] = [
    choice("system", "System", MotionPreference::System),
    choice("reduced", "Reduced", MotionPreference::Reduced),
];

/// The accent as the theme takes it.
#[must_use]
pub fn primary(accent: Option<Color>) -> Primary {
    accent.map_or_else(Primary::default, Primary::from)
}

/// What the gallery opens with.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Choices {
    /// The page, or the list of all pages.
    pub page: Option<&'static Page>,
    pub mode: Mode,
    pub accent: Option<Color>,
    pub motion: MotionPreference,
}

impl Choices {
    /// Reads `[page] [--mode <mode>] [--accent <accent>] [--motion <motion>]`.
    ///
    /// # Errors
    /// A sentence that names what is wrong and what there is instead.
    pub fn read(arguments: impl IntoIterator<Item = String>) -> Result<Self, String> {
        let mut choices = Self::default();
        let mut arguments = arguments.into_iter();
        while let Some(argument) = arguments.next() {
            if !argument.starts_with("--") {
                if choices.page.is_some() {
                    return Err(format!("{argument} is one page too many."));
                }
                let page = pages::find(&argument).ok_or_else(|| {
                    let names = PAGES.iter().map(|page| page.name);
                    format!("{argument} is no page. The pages are {}.", listed(names))
                })?;
                choices.page = Some(page);
                continue;
            }
            let mut value = || {
                arguments
                    .next()
                    .ok_or_else(|| format!("{argument} wants a value."))
            };
            match argument.as_str() {
                "--mode" => choices.mode = pick("mode", &MODES, &value()?)?,
                "--accent" => choices.accent = pick("accent", &ACCENTS, &value()?)?,
                "--motion" => choices.motion = pick("motion", &MOTIONS, &value()?)?,
                _ => {
                    return Err(format!(
                        "{argument} is no choice of the gallery of egui. The choices are --mode, --accent and --motion."
                    ));
                }
            }
        }
        Ok(choices)
    }
}

/// The value of the choice with that key.
fn pick<T: Copy>(what: &str, choices: &[Choice<T>], key: &str) -> Result<T, String> {
    let found = choices.iter().find(|choice| choice.key == key);
    found.map(|choice| choice.value).ok_or_else(|| {
        let keys = choices.iter().map(|choice| choice.key);
        format!("{key} is no {what}. There are {}.", listed(keys))
    })
}

fn listed<'a>(names: impl Iterator<Item = &'a str>) -> String {
    names.collect::<Vec<_>>().join(", ")
}
