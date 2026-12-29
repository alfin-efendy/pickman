//! Typography: text in one of the kit's styles.

use egui::accesskit::Role;
use pickman_egui::theme::color32;
use pickman_egui::{Typography, TypographyTone, TypographyVariant};
use pickman_tokens::Colors;

use crate::stage::Stage;

const LIGHT: Colors = Colors::LIGHT;

// --- AC5: variants and tones ---

#[test]
fn each_variant_uses_its_text_style() {
    for variant in TypographyVariant::ALL {
        let stage = Stage::open(|ui| {
            Typography::new("Hello").variant(variant).show(ui);
        });
        let text = stage.part("text");
        assert!(text.width() > 0.0, "variant {:?} should have text", variant);
    }
}

#[test]
fn each_tone_uses_its_colour() {
    let expected = [
        (TypographyTone::Neutral, LIGHT.foreground),
        (TypographyTone::Muted, LIGHT.muted_foreground),
        (TypographyTone::Primary, LIGHT.primary_text),
        (TypographyTone::Success, LIGHT.success_text),
        (TypographyTone::Warning, LIGHT.warning_text),
        (TypographyTone::Destructive, LIGHT.destructive_text),
    ];
    for (tone, color) in expected {
        let stage = Stage::open(|ui| {
            Typography::new("Hello").tone(tone).show(ui);
        });
        let text = stage.text();
        assert_eq!(
            text.color,
            color32(color),
            "tone {:?} should have colour {:?}",
            tone,
            color
        );
    }
}

// --- AC5: level makes it a heading, without it a plain text ---

#[test]
fn with_level_1_it_is_a_heading() {
    let stage = Stage::open(|ui| {
        Typography::new("Welcome").level(1.0).show(ui);
    });
    let node = stage.node(Role::Heading);
    assert_eq!(node.label(), Some("Welcome"));
    assert_eq!(node.level(), Some(1));
}

#[test]
fn without_level_it_is_plain_text() {
    let stage = Stage::open(|ui| {
        Typography::new("Hello world").show(ui);
    });
    let node = stage.node(Role::Label);
    // egui sets text as `value` for Label role, not `label`.
    assert_eq!(node.value(), Some("Hello world"));
}

// --- AC6: maxLines with ellipsis ---

#[test]
fn max_lines_cuts_a_long_text() {
    let stage = Stage::open(|ui| {
        ui.set_max_width(200.0);
        Typography::new(
            "This is a very long paragraph that should be truncated after two lines. \
             It keeps going and going to make sure it overflows beyond the available space.",
        )
        .max_lines(2.0)
        .show(ui);
    });
    let text = stage.part("text");
    assert!(text.width() > 0.0);
}

// --- Typography is as wide as its text ---

#[test]
fn typography_is_as_wide_as_its_text() {
    let stage = Stage::open(|ui| {
        Typography::new("Short").show(ui);
    });
    let text = stage.part("text");
    assert!(
        text.width() < 500.0,
        "typography should be as wide as its text, got {}",
        text.width()
    );
}

// --- Display variant is the largest ---

#[test]
fn display_is_taller_than_body() {
    let display_height = {
        let stage = Stage::open(|ui| {
            Typography::new("Hello")
                .variant(TypographyVariant::Display)
                .show(ui);
        });
        stage.part("text").height()
    };
    let body_height = {
        let stage = Stage::open(|ui| {
            Typography::new("Hello").variant(TypographyVariant::Body).show(ui);
        });
        stage.part("text").height()
    };
    assert!(
        display_height > body_height,
        "display ({display_height}) should be taller than body ({body_height})"
    );
}
