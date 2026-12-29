//! What a development build writes to the console. The test starts itself again as a program of its
//! own, because only there the console can be read.

use std::process::Command;

use egui::Context;
use pickman_egui::theme::report;
use pickman_egui::{Button, ButtonSize, Color, Fonts, Icon, Theme};

use crate::frames::{frame, rested};

/// Set in the second program: it then makes the mistakes instead of reading them.
const INSIDE: &str = "PICKMAN_TEST_MAKES_THE_MISTAKES";

/// Runs `mistakes` in a program of its own and gives the lines of its console that name pickman.
fn reported(test: &str, mistakes: impl FnOnce()) -> Option<Vec<String>> {
    if std::env::var_os(INSIDE).is_some() {
        mistakes();
        return None;
    }
    let ran = std::env::current_exe().and_then(|program| {
        Command::new(program)
            .args([&format!("reports::{test}"), "--exact", "--nocapture"])
            .env(INSIDE, "1")
            .output()
    });
    let ran = ran.unwrap_or_else(|error| panic!("the test cannot start itself: {error}"));
    assert!(ran.status.success(), "{ran:?}");
    let console = String::from_utf8_lossy(&ran.stderr);
    let lines = console.lines().filter(|line| line.contains("pickman"));
    Some(lines.map(str::to_owned).collect())
}

#[test]
fn a_mistake_is_one_line_for_each_place() {
    let lines = reported("a_mistake_is_one_line_for_each_place", || {
        let ctx = Context::default();
        for _ in 0..3 {
            report(&ctx, "Select", "\"merlin\" is not among the options.");
            report(&ctx, "Button", "It has no label.");
        }
    });
    let Some(lines) = lines else { return };
    assert_eq!(
        lines,
        [
            "pickman: Select: \"merlin\" is not among the options.",
            "pickman: Button: It has no label.",
        ]
    );
}

#[test]
fn an_accent_with_transparency_is_one_line() {
    let lines = reported("an_accent_with_transparency_is_one_line", || {
        let ctx = rested();
        let theme = Theme {
            primary: Color::new(0x02, 0x85, 0xf7, 0x80).into(),
            ..Theme::default()
        };
        for ms in [16.0, 32.0, 48.0] {
            frame(&ctx, ms, |ui| theme.apply(ui.ctx()));
        }
    });
    let Some(lines) = lines else { return };
    assert_eq!(
        lines,
        [
            "pickman: Theme.primary: #0285f780 has transparency, so the last accent stays. An accent is opaque."
        ]
    );
}

#[test]
fn a_family_that_the_application_never_loads_is_one_line() {
    let lines = reported("a_family_that_the_application_never_loads_is_one_line", || {
        let ctx = rested();
        let theme = Theme {
            fonts: Fonts {
                sans: Some(egui::FontFamily::Name("Plus Jakarta Sans".into())),
                mono: None,
            },
            ..Theme::default()
        };
        for ms in [16.0, 32.0, 48.0] {
            frame(&ctx, ms, |ui| theme.apply(ui.ctx()));
        }
    });
    let Some(lines) = lines else { return };
    assert_eq!(lines.len(), 1, "{lines:?}");
    assert!(lines[0].contains("Plus Jakarta Sans"), "{lines:?}");
}

#[test]
fn a_button_that_shows_only_an_icon_and_has_none_is_one_line() {
    let lines = reported(
        "a_button_that_shows_only_an_icon_and_has_none_is_one_line",
        || {
            let ctx = rested();
            for ms in [16.0, 32.0, 48.0] {
                frame(&ctx, ms, |ui| {
                    Button::new("Show key").size(ButtonSize::IconSm).show(ui);
                    // These two are right.
                    Button::new("Close")
                        .size(ButtonSize::Icon)
                        .icon(Icon::Close)
                        .show(ui);
                    Button::new("Save changes").show(ui);
                });
            }
        },
    );
    let Some(lines) = lines else { return };
    assert_eq!(
        lines,
        ["pickman: Button \"Show key\": the size iconSm shows only an icon, and there is none."]
    );
}
