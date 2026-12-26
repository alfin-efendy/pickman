//! The fonts of pickman-tokens in egui, which reads their bytes.

use std::collections::BTreeMap;
use std::sync::Arc;

use egui::epaint::text::{Fonts, VariationCoords};
use egui::{Color32, FontData, FontDefinitions, FontFamily, FontId, FontTweak};
use pickman_tokens::fonts::{INTER, JETBRAINS_MONO};

/// How wide a text is in a font at a weight, and whether the font has every letter of it.
fn measure(font: &'static [u8], weight: f32, text: &str) -> (f32, bool) {
    let coords = VariationCoords::new([(b"wght", weight)]);
    let data = FontData::from_static(font).tweak(FontTweak {
        coords,
        ..FontTweak::default()
    });
    let family = FontFamily::Name("kit".into());
    let definitions = FontDefinitions {
        font_data: BTreeMap::from([("kit".to_owned(), Arc::new(data))]),
        families: BTreeMap::from([
            (family.clone(), vec!["kit".to_owned()]),
            (FontFamily::Proportional, vec!["kit".to_owned()]),
            (FontFamily::Monospace, vec!["kit".to_owned()]),
        ]),
    };
    let mut fonts = Fonts::new(Default::default(), definitions);
    let mut view = fonts.with_pixels_per_point(1.0);
    let id = FontId::new(100.0, family);
    let has_all = view.has_glyphs(&id, text);
    let galley = view.layout_no_wrap(text.to_owned(), id, Color32::BLACK);
    (galley.size().x, has_all)
}

#[test]
fn inter_has_another_width_in_each_of_the_weights_400_500_and_600() {
    let widths = [400.0, 500.0, 600.0].map(|weight| measure(INTER, weight, "Settings").0);
    assert!(
        widths[0] < widths[1] && widths[1] < widths[2],
        "the widths are {widths:?}"
    );
}

#[test]
fn both_fonts_draw_latin_greek_cyrillic_punctuation_and_currency() {
    for (name, font) in [("Inter", INTER), ("JetBrains Mono", JETBRAINS_MONO)] {
        assert!(
            measure(font, 400.0, "Ağ Ωμέγα Жизнь … • € ₫").1,
            "{name} misses a letter"
        );
    }
}
