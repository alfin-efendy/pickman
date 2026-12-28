//! The fonts of the kit in egui. Each weight has a family of its own, because a widget of egui
//! takes a family and a size, and knows no weight.
//!
//! The families of the application stay as they are. They stand behind the font of the kit, so that
//! a letter it lacks, such as an emoji, still finds a font.

use std::sync::{Arc, LazyLock};

use egui::epaint::text::{FontInsert, FontPriority, InsertFontFamily, VariationCoords};
use egui::{Context, FontData, FontDefinitions, FontFamily, FontTweak};
use pickman_tokens::fonts::{INTER, JETBRAINS_MONO};

use super::{Fonts, TextStyle};

/// One font of the kit in one weight.
struct Face {
    /// What egui calls the font, and its family.
    name: String,
    family: FontFamily,
    is_mono: bool,
    weight: u16,
    data: Arc<FontData>,
}

/// Every weight that a text style asks for.
static FACES: LazyLock<Vec<Face>> = LazyLock::new(|| {
    let mut faces: Vec<Face> = Vec::new();
    for tokens in TextStyle::ALL.map(TextStyle::tokens) {
        let (is_mono, weight) = (tokens.is_mono, tokens.weight);
        if faces
            .iter()
            .any(|face| (face.is_mono, face.weight) == (is_mono, weight))
        {
            continue;
        }
        let (font, bytes) = if is_mono {
            ("JetBrains Mono", JETBRAINS_MONO)
        } else {
            ("Inter", INTER)
        };
        let name = format!("pickman {font} {weight}");
        faces.push(Face {
            family: FontFamily::Name(name.as_str().into()),
            name,
            is_mono,
            weight,
            data: Arc::new(FontData::from_static(bytes).tweak(FontTweak {
                coords: weighing(weight),
                ..FontTweak::default()
            })),
        });
    }
    faces
});

/// The axis of a variable font that makes it heavier.
fn weighing(weight: u16) -> VariationCoords {
    VariationCoords::new([(b"wght", f32::from(weight))])
}

/// The family that a style is drawn in, and the weight where the family does not carry it.
#[derive(Clone, Debug)]
pub(super) struct Font {
    pub family: FontFamily,
    pub coords: VariationCoords,
}

/// Which families egui has a font for. It panics at a text in any other one.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub(super) struct Bound {
    pub kit: bool,
    pub sans: bool,
    pub mono: bool,
}

impl Bound {
    pub fn now(ctx: &Context, fonts: &Fonts) -> Self {
        ctx.fonts(|view| {
            let families = &view.definitions().families;
            let has = |family: &Option<FontFamily>| {
                family
                    .as_ref()
                    .is_some_and(|family| families.contains_key(family))
            };
            Self {
                kit: FACES.iter().all(|face| families.contains_key(&face.family)),
                sans: has(&fonts.sans),
                mono: has(&fonts.mono),
            }
        })
    }

    /// The font of a style: the one of the application, else the one of the kit, else what egui
    /// draws with until the fonts of the kit are there.
    pub fn font(self, style: TextStyle, fonts: &Fonts) -> Font {
        let tokens = style.tokens();
        let (own, is_bound, last) = if tokens.is_mono {
            (&fonts.mono, self.mono, FontFamily::Monospace)
        } else {
            (&fonts.sans, self.sans, FontFamily::Proportional)
        };
        let face = FACES
            .iter()
            .find(|face| (face.is_mono, face.weight) == (tokens.is_mono, tokens.weight));
        match (own, face) {
            (Some(own), _) if is_bound => Font {
                family: own.clone(),
                coords: weighing(tokens.weight),
            },
            (_, Some(face)) if self.kit => Font {
                family: face.family.clone(),
                coords: VariationCoords::default(),
            },
            _ => Font {
                family: last,
                coords: weighing(tokens.weight),
            },
        }
    }
}

/// The fonts of the application that stand behind one of the kit.
fn behind(definitions: &FontDefinitions, is_mono: bool) -> &[String] {
    let family = if is_mono {
        FontFamily::Monospace
    } else {
        FontFamily::Proportional
    };
    definitions.families.get(&family).map_or(&[], Vec::as_slice)
}

/// Gives egui the fonts of the kit when it lacks them, as after the application has set its own.
/// Only when no fonts of the application are waiting for the next pass, because these would take
/// their place: at the start of a pass, and when `bring` has brought the fonts at once.
pub(super) fn complete(ctx: &Context) {
    let completed = ctx.fonts(|view| {
        let definitions = view.definitions();
        let is_complete = FACES.iter().all(|face| {
            definitions.font_data.contains_key(&face.name)
                && definitions
                    .families
                    .get(&face.family)
                    .and_then(|fonts| fonts.split_first())
                    .is_some_and(|(first, rest)| {
                        *first == face.name && rest == behind(definitions, face.is_mono)
                    })
        });
        (!is_complete).then(|| {
            let mut completed = definitions.clone();
            for face in FACES.iter() {
                let mut fonts = vec![face.name.clone()];
                fonts.extend_from_slice(behind(definitions, face.is_mono));
                completed.families.insert(face.family.clone(), fonts);
                completed
                    .font_data
                    .insert(face.name.clone(), Arc::clone(&face.data));
            }
            completed
        })
    });
    if let Some(completed) = completed {
        ctx.set_fonts(completed);
    }
}

/// Brings the fonts of the kit in the middle of a pass, beside whatever the application has set in
/// it. They are there at once when no text was laid out yet, else in the next pass.
pub(super) fn bring(ctx: &Context) {
    for face in FACES.iter() {
        let family = InsertFontFamily {
            family: face.family.clone(),
            priority: FontPriority::Highest,
        };
        let data = FontData::clone(&face.data);
        ctx.add_font(FontInsert::new(&face.name, data, vec![family]));
    }
}
