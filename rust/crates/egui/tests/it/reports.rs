//! What a development build writes to the console. The test starts itself again as a program of its
//! own, because only there the console can be read.

use std::process::Command;

use egui::{Context, Id, Ui};
use pickman_egui::shared::FieldScope;
use pickman_egui::theme::report;
use pickman_egui::{
    Button, ButtonSize, Color, Fonts, Icon, Input, Label, RadioGroup, RadioGroupItem, Tabs, TabsItem,
    Textarea, Theme, Toggle, ToggleGroup, ToggleGroupItem,
};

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

#[test]
fn a_group_without_a_name_is_one_line_unless_a_field_or_a_label_names_it() {
    let test = "a_group_without_a_name_is_one_line_unless_a_field_or_a_label_names_it";
    let lines = reported(test, || {
        let ctx = rested();
        let radio = |ui: &mut Ui, id: &str| {
            let items = vec![RadioGroupItem::new("a", "A")];
            RadioGroup::new(items, &mut None).id(Id::unique(id)).show(ui);
        };
        let toggle = |ui: &mut Ui, id: &str| {
            let items = vec![ToggleGroupItem::new("a", "A")];
            ToggleGroup::new(items, &mut None).id(Id::unique(id)).show(ui);
        };
        let text = |ui: &mut Ui, id: &str| {
            Input::new(&mut String::new())
                .id(Id::unique(("input", id)))
                .show(ui);
            Textarea::new(&mut String::new())
                .id(Id::unique(("area", id)))
                .show(ui);
        };
        // These are named: by a Field, by a Label before them and by one after them.
        for ms in [16.0, 32.0] {
            frame(&ctx, ms, |ui| {
                let field = FieldScope {
                    label: Some("Speed".into()),
                    ..FieldScope::default()
                };
                field.clone().show(ui, |ui| radio(ui, "in a field"));
                field.clone().show(ui, |ui| text(ui, "in a field"));
                field.show(ui, |ui| toggle(ui, "in a field too"));
                Label::new("Speed").control(Id::unique("behind")).show(ui);
                radio(ui, "behind");
                toggle(ui, "before");
                Label::new("Theme").control(Id::unique("before")).show(ui);
            });
        }
        eprintln!("pickman: up to here nothing was wrong");
        for ms in [48.0, 64.0] {
            frame(&ctx, ms, |ui| {
                radio(ui, "alone");
                toggle(ui, "alone too");
                text(ui, "alone");
            });
        }
    });
    let Some(lines) = lines else { return };
    assert_eq!(
        lines,
        [
            "pickman: up to here nothing was wrong",
            "pickman: RadioGroup: it has no `label`, and neither a Field nor a Label names it.",
            "pickman: ToggleGroup: it has no `label`, and neither a Field nor a Label names it.",
            "pickman: Input: it has no `label`, and neither a Field nor a Label names it.",
            "pickman: Textarea: it has no `label`, and neither a Field nor a Label names it.",
        ]
    );
}

#[test]
fn a_value_that_no_item_has_or_two_have_is_one_line() {
    let lines = reported("a_value_that_no_item_has_or_two_have_is_one_line", || {
        let ctx = rested();
        for ms in [16.0, 32.0] {
            frame(&ctx, ms, |ui| {
                let items = ["light", "light", "dark"].map(|value| ToggleGroupItem::new(value, value));
                let mut value = Some("sepia".to_owned());
                ToggleGroup::new(items.into(), &mut value).label("Theme").show(ui);
                let items = ["quick", "deep"].map(|value| RadioGroupItem::new(value, value));
                RadioGroup::new(items.into(), &mut Some("slow".to_owned()))
                    .label("Speed")
                    .show(ui);
                let items = vec![TabsItem::new("general", "General")];
                Tabs::new("Settings", items, &mut Some("keys".to_owned())).show(ui);
            });
        }
    });
    let Some(lines) = lines else { return };
    assert_eq!(
        lines,
        [
            "pickman: ToggleGroup \"light\": two items have this value, and the first one counts.",
            "pickman: ToggleGroup: \"sepia\" is the value of no item.",
            "pickman: RadioGroup: \"slow\" is the value of no item.",
            "pickman: Tabs: \"keys\" is the value of no item.",
        ]
    );
}

#[test]
fn a_hidden_label_without_an_icon_is_one_line() {
    let lines = reported("a_hidden_label_without_an_icon_is_one_line", || {
        let ctx = rested();
        for ms in [16.0, 32.0] {
            frame(&ctx, ms, |ui| {
                Toggle::new("Bold", &mut false).label_hidden(true).show(ui);
                let items = vec![
                    ToggleGroupItem::new("italic", "Italic").label_hidden(true),
                    ToggleGroupItem::new("wide", "Wide")
                        .label_hidden(true)
                        .icon(Icon::Eye),
                ];
                ToggleGroup::new(items, &mut None).label("Format").show(ui);
            });
        }
    });
    let Some(lines) = lines else { return };
    assert_eq!(
        lines,
        [
            "pickman: Toggle \"Bold\": labelHidden is true, and there is no icon.",
            "pickman: ToggleGroup \"Italic\": labelHidden is true, and there is no icon.",
        ]
    );
}
