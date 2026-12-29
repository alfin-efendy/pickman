//! Typography: what a case of its contract cannot say.

use egui::FontFamily;
use egui::accesskit::Role;
use pickman_egui::theme::color32;
use pickman_egui::{Color, Typography, TypographyTone, TypographyVariant};
use pickman_tokens::{Colors, Text};

use crate::stage::{Stage, assert_near};

const LIGHT: Colors = Colors::LIGHT;
const TEXT: Text = Text::BASE;

/// Size, line, weight, tracking and whether it is the family of code, as the tokens have them.
fn tokens(variant: TypographyVariant) -> (f32, f32, u16, f32, bool) {
    macro_rules! of {
        ($size:ident, $line:ident, $weight:ident, $tracking:ident, $family:ident) => {
            (
                TEXT.$size,
                TEXT.$line,
                TEXT.$weight,
                TEXT.$tracking,
                TEXT.$family == TEXT.family_mono,
            )
        };
    }
    match variant {
        TypographyVariant::Display => of!(
            display_size,
            display_line,
            display_weight,
            display_tracking,
            display_family
        ),
        TypographyVariant::Title => {
            of!(title_size, title_line, title_weight, title_tracking, title_family)
        }
        TypographyVariant::Heading => of!(
            heading_size,
            heading_line,
            heading_weight,
            heading_tracking,
            heading_family
        ),
        TypographyVariant::Subheading => of!(
            subheading_size,
            subheading_line,
            subheading_weight,
            subheading_tracking,
            subheading_family
        ),
        TypographyVariant::Body => of!(body_size, body_line, body_weight, body_tracking, body_family),
        TypographyVariant::Label => {
            of!(label_size, label_line, label_weight, label_tracking, label_family)
        }
        TypographyVariant::Caption => of!(
            caption_size,
            caption_line,
            caption_weight,
            caption_tracking,
            caption_family
        ),
        TypographyVariant::CaptionStrong => of!(
            caption_strong_size,
            caption_strong_line,
            caption_strong_weight,
            caption_strong_tracking,
            caption_strong_family
        ),
        TypographyVariant::Micro => {
            of!(micro_size, micro_line, micro_weight, micro_tracking, micro_family)
        }
        TypographyVariant::Code => of!(code_size, code_line, code_weight, code_tracking, code_family),
    }
}

const TONES: [(TypographyTone, Color); 6] = [
    (TypographyTone::Neutral, LIGHT.foreground),
    (TypographyTone::Muted, LIGHT.muted_foreground),
    (TypographyTone::Primary, LIGHT.primary_text),
    (TypographyTone::Success, LIGHT.success_text),
    (TypographyTone::Warning, LIGHT.warning_text),
    (TypographyTone::Destructive, LIGHT.destructive_text),
];

#[test]
fn each_variant_in_each_tone_has_the_values_of_the_tokens() {
    for variant in TypographyVariant::ALL {
        let (size, line, weight, tracking, is_mono) = tokens(variant);
        for (tone, color) in TONES {
            let stage = Stage::open(|ui| Typography::new("Hello").variant(variant).tone(tone).show(ui));
            let said = format!("{variant:?} {tone:?}");
            let text = stage.text();
            assert_eq!(text.color, color32(color), "{said}");
            assert_eq!(text.rect.height(), line, "{said}");
            let [section] = &text.galley.job.sections[..] else {
                panic!("one section")
            };
            let format = &section.format;
            assert_eq!(format.font_id.size, size, "{said}");
            assert_eq!(format.line_height, Some(line), "{said}");
            assert_near(format.extra_letter_spacing, size * tracking, 0.001);
            // Each weight of the kit is a family of its own in egui.
            let name = if is_mono { "JetBrains Mono" } else { "Inter" };
            let family = FontFamily::Name(format!("pickman {name} {weight}").into());
            assert_eq!(format.font_id.family, family, "{said}");
        }
    }
}

#[test]
fn with_a_level_it_is_a_heading_and_else_plain_text() {
    for level in 1_u8..=6 {
        let stage = Stage::open(|ui| Typography::new("Welcome").level(f32::from(level)).show(ui));
        let node = stage.node(Role::Heading);
        assert_eq!(node.label(), Some("Welcome"));
        assert_eq!(node.level(), Some(level.into()));
    }
    let stage = Stage::open(|ui| Typography::new("Hello world").show(ui));
    assert_eq!(stage.node(Role::Label).value(), Some("Hello world"));
    assert!(stage.nodes(Role::Heading).is_empty());
}

const LONG: &str = "This is a long paragraph that should be truncated after two lines. It keeps going \
                    and going to make sure it overflows.";

#[test]
fn after_its_last_line_a_longer_text_ends_with_an_ellipsis() {
    for level in [None, Some(2.0)] {
        let stage = Stage::open(|ui| {
            ui.set_max_width(200.0);
            let text = Typography::new(LONG).max_lines(2.0);
            level.map_or(text.clone(), |level| text.level(level)).show(ui);
        });
        let text = stage.text();
        assert_eq!(text.galley.rows.len(), 2);
        assert!(text.is_cut);
        let last = text.galley.rows[1].glyphs.last().map(|glyph| glyph.chr);
        assert_eq!(last, Some('…'));
        assert_eq!(stage.part("text").height(), 2.0 * TEXT.body_line);
        // A screen reader gets all of it.
        let node = stage.node_of("text");
        assert_eq!(node.label().or(node.value()), Some(LONG));
    }
    let stage = Stage::open(|ui| Typography::new("Short").max_lines(2.0).show(ui));
    assert!(!stage.text().is_cut);
}

#[test]
fn it_is_as_wide_as_its_text_and_wraps_in_its_parent() {
    let stage = Stage::open(|ui| Typography::new("Short").show(ui));
    let place = stage.part("text");
    assert_eq!(place, stage.text().rect);
    assert!(place.width() < 60.0);
    let stage = Stage::open(|ui| {
        ui.set_max_width(200.0);
        Typography::new(LONG).show(ui);
    });
    let text = stage.text();
    assert!(!text.is_cut && text.galley.rows.len() > 2);
    assert!(stage.part("text").width() <= 200.0);
}
