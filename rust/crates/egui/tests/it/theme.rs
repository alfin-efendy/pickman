//! What an application sets, and what `Theme::of` gives.

use std::collections::BTreeMap;
use std::sync::Arc;

use egui::epaint::text::VariationCoords;
use egui::{Color32, Context, FontData, FontDefinitions, FontFamily, RawInput};
use pickman_egui::theme::{Kind, TextStyle, Transition, color32, moving};
use pickman_egui::{Color, Fonts, Mode, ModeInForce, MotionPreference, Primary, Theme, Words};
use pickman_tokens::fonts::JETBRAINS_MONO;
use pickman_tokens::{Colors, Motion, Radius, Shadow, Space, Text};

use crate::frames::{frame, frame_with, rested};

const SKY: Color = Color::new(0x02, 0x85, 0xf7, 0xff);
const VIOLET: Color = Color::new(0x7c, 0x4d, 0xff, 0xff);
const BLACK: Color = Color::new(0, 0, 0, 0xff);

/// An application that brings one font, which it uses for everything and for a family of its own.
fn application_fonts() -> FontDefinitions {
    let own = FontFamily::Name("application".into());
    FontDefinitions {
        font_data: BTreeMap::from([(
            "application".to_owned(),
            Arc::new(FontData::from_static(JETBRAINS_MONO)),
        )]),
        families: [own, FontFamily::Proportional, FontFamily::Monospace]
            .map(|family| (family, vec!["application".to_owned()]))
            .into(),
    }
}

fn definitions(ctx: &Context) -> FontDefinitions {
    ctx.fonts(|fonts| fonts.definitions().clone())
}

#[track_caller]
fn assert_holds_the_fonts_of(ctx: &Context, wanted: &FontDefinitions) {
    let now = definitions(ctx);
    for (family, fonts) in &wanted.families {
        assert_eq!(now.families.get(family), Some(fonts), "{family:?}");
    }
    for (name, data) in &wanted.font_data {
        assert_eq!(now.font_data.get(name), Some(data), "{name}");
    }
}

/// How wide a text is in a style of the theme in force.
fn width(ctx: &Context, style: TextStyle, text: &str) -> f32 {
    let format = Theme::of(ctx).format(style, BLACK);
    let job = egui::text::LayoutJob::single_section(text.to_owned(), format);
    ctx.fonts_mut(|fonts| fonts.layout_job(job).size().x)
}

#[test]
fn the_theme_of_the_kit_is_in_force_until_an_application_sets_one() {
    let ctx = Context::default();
    let input = RawInput {
        system_theme: Some(egui::Theme::Dark),
        ..RawInput::default()
    };
    let theme = frame_with(&ctx, input, |ui| Theme::of(ui.ctx())).value;
    assert_eq!(theme.mode, ModeInForce::Dark);
    assert!(!theme.reduced);
    assert_eq!(theme.words, Words::english());
    assert_eq!(theme.colors, Colors::DARK);
    assert_eq!(theme.space, Space::BASE);
    assert_eq!(theme.radius, Radius::BASE);
    assert_eq!(theme.text, Text::BASE);
    assert_eq!(theme.shadow, Shadow::BASE);
    assert_eq!(theme.motion, Motion::BASE);
}

#[test]
fn a_mode_of_its_own_wins_over_the_system() {
    let ctx = Context::default();
    for (mode, in_force, colors) in [
        (Mode::Light, ModeInForce::Light, Colors::LIGHT),
        (Mode::Dark, ModeInForce::Dark, Colors::DARK),
    ] {
        for system in [egui::Theme::Light, egui::Theme::Dark] {
            let input = RawInput {
                system_theme: Some(system),
                ..RawInput::default()
            };
            let theme = frame_with(&ctx, input, |ui| {
                Theme {
                    mode,
                    ..Theme::default()
                }
                .apply(ui.ctx());
                Theme::of(ui.ctx())
            })
            .value;
            assert_eq!(
                (theme.mode, theme.colors),
                (in_force, colors),
                "system {system:?}"
            );
        }
    }
}

#[test]
fn the_words_and_the_motion_of_the_application_are_in_force() {
    let ctx = Context::default();
    let words = Words {
        close: "Tutup".to_owned(),
        ..Words::english()
    };
    Theme {
        words: words.clone(),
        motion: MotionPreference::Reduced,
        ..Theme::default()
    }
    .apply(&ctx);
    assert_eq!(Theme::of(&ctx).words, words);
    assert!(Theme::of(&ctx).reduced);
}

#[test]
fn apply_leaves_the_style_and_the_fonts_of_the_application() {
    let ctx = Context::default();
    ctx.set_fonts(application_fonts());
    ctx.all_styles_mut(|style| {
        style.spacing.item_spacing = egui::vec2(17.0, 3.0);
        style.visuals.panel_fill = Color32::GOLD;
    });
    ctx.set_theme(egui::Theme::Light);
    ctx.set_zoom_factor(1.5);
    for ms in [0.0, 8.0] {
        frame(&ctx, ms, |ui| {
            ui.label("Settings");
        });
    }
    let styles = || [egui::Theme::Dark, egui::Theme::Light].map(|theme| ctx.style_of(theme));
    let (before, wanted) = (styles(), definitions(&ctx));

    let theme = Theme {
        mode: Mode::Dark,
        primary: SKY.into(),
        ..Theme::default()
    };
    let mut in_force = None;
    for ms in [16.0, 32.0] {
        frame(&ctx, ms, |ui| {
            theme.apply(ui.ctx());
            ui.label("Settings");
            in_force = Some(Theme::of(ui.ctx()).colors.primary_fill);
        });
    }

    assert_eq!(in_force, Some(SKY));
    assert_eq!(styles(), before);
    assert_eq!(ctx.theme(), egui::Theme::Light);
    assert_eq!(ctx.zoom_factor(), 1.5);
    assert_holds_the_fonts_of(&ctx, &wanted);
}

#[test]
fn fonts_that_the_application_sets_in_the_frame_of_the_first_apply_are_not_lost() {
    let ctx = rested();
    let families = frame(&ctx, 16.0, |ui| {
        // The text makes egui keep its fonts until the next frame.
        ui.ctx().fonts_mut(|fonts| {
            fonts.layout_no_wrap("Settings".to_owned(), egui::FontId::default(), Color32::BLACK)
        });
        ui.ctx().set_fonts(application_fonts());
        Theme::default().apply(ui.ctx());
        assert!(width(ui.ctx(), TextStyle::Body, "Settings") >= 0.0);
        Theme::of(ui.ctx()).format(TextStyle::Body, BLACK).font_id.family
    });
    let next = frame(&ctx, 32.0, |ui| {
        Theme::of(ui.ctx()).format(TextStyle::Body, BLACK).font_id.family
    });
    assert_holds_the_fonts_of(&ctx, &application_fonts());
    assert_ne!(families.value, next.value, "Inter comes with the next frame");
    assert!(families.asks, "and that frame is asked for");
}

#[test]
fn inter_comes_back_after_the_application_has_replaced_all_fonts() {
    let ctx = rested();
    Theme::default().apply(&ctx);
    let inter = width(&ctx, TextStyle::Body, "Settings");
    ctx.set_fonts(application_fonts());
    let after = frame(&ctx, 16.0, |ui| width(ui.ctx(), TextStyle::Body, "Settings")).value;
    assert_eq!(after, inter);
    assert_ne!(after, width(&ctx, TextStyle::Code, "Settings"));
    assert_holds_the_fonts_of(&ctx, &application_fonts());
}

#[test]
fn each_weight_of_inter_has_a_family_of_its_own() {
    let ctx = rested();
    // Body and label have the same size and weigh 400 and 500.
    assert!(width(&ctx, TextStyle::Body, "Settings") < width(&ctx, TextStyle::Label, "Settings"));
    // A widget that takes only a family gets the weight too. Display weighs 600.
    let families = [TextStyle::Body, TextStyle::Label, TextStyle::Display]
        .map(|style| Theme::of(&ctx).format(style, BLACK).font_id.family);
    assert!(
        families[0] != families[1] && families[1] != families[2] && families[0] != families[2],
        "{families:?}"
    );
}

#[test]
fn a_style_is_laid_out_with_its_size_its_line_and_its_tracking() {
    let ctx = rested();
    let format = Theme::of(&ctx).format(TextStyle::Title, SKY);
    assert_eq!(format.font_id.size, 30.0);
    assert_eq!(format.line_height, Some(36.0));
    assert_eq!(format.extra_letter_spacing, 30.0 * -0.025);
    assert_eq!(format.color, Color32::from_rgb(0x02, 0x85, 0xf7));
}

#[test]
fn the_fonts_of_the_application_stand_behind_the_one_of_the_kit() {
    // So a letter that Inter lacks, such as an arrow, is not drawn as a box.
    let ctx = rested();
    ctx.set_fonts(application_fonts());
    frame(&ctx, 16.0, |_| ());
    for style in TextStyle::ALL {
        let family = Theme::of(&ctx).format(style, BLACK).font_id.family;
        let families = definitions(&ctx).families;
        let fonts = families.get(&family).cloned().unwrap_or_default();
        assert_eq!(fonts.len(), 2, "{style:?}: {fonts:?}");
        assert_eq!(fonts[1], "application", "{style:?}");
    }
}

#[test]
fn a_family_of_the_application_replaces_inter_in_every_style_but_code() {
    let ctx = rested();
    ctx.set_fonts(application_fonts());
    let own = FontFamily::Name("application".into());
    Theme {
        fonts: Fonts {
            sans: Some(own.clone()),
            mono: None,
        },
        ..Theme::default()
    }
    .apply(&ctx);
    for style in TextStyle::ALL {
        let family = Theme::of(&ctx).format(style, BLACK).font_id.family;
        assert_eq!(family == own, style != TextStyle::Code, "{style:?}: {family:?}");
    }
    // A font of the application that has weights is drawn in the weight of the style.
    let label = Theme::of(&ctx).format(TextStyle::Label, BLACK);
    assert_eq!(label.coords, VariationCoords::new([(b"wght", 500.0)]));
}

#[test]
fn a_family_that_the_application_has_not_loaded_yet_takes_over_once_it_has() {
    let own = FontFamily::Name("application".into());
    let ctx = rested();
    Theme {
        fonts: Fonts {
            sans: None,
            mono: Some(own.clone()),
        },
        ..Theme::default()
    }
    .apply(&ctx);
    // egui panics at a family that has no font.
    assert!(width(&ctx, TextStyle::Code, "bun test") > 0.0);
    ctx.set_fonts(application_fonts());
    let family = frame(&ctx, 16.0, |ui| {
        Theme::of(ui.ctx()).format(TextStyle::Code, BLACK).font_id.family
    });
    assert_eq!(family.value, own);
}

#[test]
fn an_accent_fills_with_exactly_its_colour_and_works_out_its_family() {
    let ctx = Context::default();
    Theme {
        mode: Mode::Light,
        primary: SKY.into(),
        ..Theme::default()
    }
    .apply(&ctx);
    let colors = Theme::of(&ctx).colors;
    assert_eq!(colors.primary_fill, SKY);
    assert_eq!(colors.primary_on, BLACK);
    assert_eq!(colors.selection, Color { a: 0x40, ..SKY });
    // The rest of the family is the one of the rule, whose own tests hold its numbers.
    assert_ne!(colors.primary_text, Colors::LIGHT.primary_text);
    assert_ne!(colors.primary_outline, Colors::LIGHT.primary_outline);
    // No other colour follows the accent.
    assert_eq!(colors.destructive_fill, Colors::LIGHT.destructive_fill);
    assert_eq!(colors.background, Colors::LIGHT.background);
}

#[test]
fn of_a_pair_light_and_dark_take_one_colour_each() {
    let ctx = Context::default();
    let primary = Primary {
        light: SKY,
        dark: VIOLET,
    };
    for (mode, wanted) in [(Mode::Light, SKY), (Mode::Dark, VIOLET)] {
        Theme {
            mode,
            primary,
            ..Theme::default()
        }
        .apply(&ctx);
        assert_eq!(Theme::of(&ctx).colors.primary_fill, wanted, "{mode:?}");
    }
}

#[test]
fn an_accent_with_transparency_leaves_the_last_valid_one_and_the_rest_is_set() {
    let light = Theme {
        mode: Mode::Light,
        primary: SKY.into(),
        ..Theme::default()
    };
    let glass = Color { a: 0xfe, ..VIOLET };
    let half = Primary {
        light: VIOLET,
        dark: glass,
    };
    for primary in [glass.into(), half] {
        let ctx = Context::default();
        light.apply(&ctx);
        Theme {
            primary,
            motion: MotionPreference::Reduced,
            ..light.clone()
        }
        .apply(&ctx);
        assert_eq!(Theme::of(&ctx).colors.primary_fill, SKY);
        assert!(Theme::of(&ctx).reduced);
    }
}

#[test]
fn a_new_mode_or_accent_shows_at_once_in_a_shape_that_is_fading_its_fill() {
    let fade = Transition::Timed {
        duration: Motion::BASE.duration_d160,
        curve: Motion::BASE.curve_standard,
    };
    let light = Theme {
        mode: Mode::Light,
        ..Theme::default()
    };
    let dark = Theme {
        mode: Mode::Dark,
        ..light.clone()
    };
    let violet = Theme {
        primary: VIOLET.into(),
        ..light.clone()
    };
    for change in [dark, violet] {
        let ctx = rested();
        light.apply(&ctx);
        let fill = |ms: f64, hovered: bool| {
            let shapes = frame(&ctx, ms, |ui| {
                let colors = Theme::of(ui.ctx()).colors;
                let target = if hovered {
                    colors.primary_hover
                } else {
                    colors.primary_fill
                };
                let color = moving(ui.ctx(), ui.scope_id().with("fill"), target, fade, Kind::Look);
                let rect = egui::Rect::from_min_size(ui.max_rect().min, egui::vec2(40.0, 40.0));
                ui.painter().rect_filled(rect, 0, color32(color));
            })
            .shapes;
            let [egui::Shape::Rect(rect)] = &shapes[..] else {
                panic!("one rectangle: {shapes:?}")
            };
            rect.fill
        };
        let (rest, hover) = (Colors::LIGHT.primary_fill, Colors::LIGHT.primary_hover);
        assert_eq!(fill(16.0, false), color32(rest));
        fill(32.0, true);
        let halfway = fill(112.0, true);
        assert!(
            halfway != color32(rest) && halfway != color32(hover),
            "it fades: {halfway:?}"
        );
        change.apply(&ctx);
        let wanted = Theme::of(&ctx).colors.primary_hover;
        assert_ne!(wanted, hover);
        assert_eq!(fill(128.0, true), color32(wanted));
        assert_eq!(fill(144.0, true), color32(wanted));
    }
}

#[test]
fn a_new_theme_asks_for_a_frame_and_the_same_one_again_does_not() {
    let ctx = rested();
    let dark = Theme {
        primary: SKY.into(),
        ..Theme::default()
    };
    let apply = |ms| frame(&ctx, ms, |ui| dark.apply(ui.ctx())).asks;
    assert!(apply(16.0));
    // egui draws once more after a frame that was asked for.
    apply(32.0);
    apply(48.0);
    assert!(!apply(64.0));
}
