//! The text in a text field. It cannot wrap in one line and follows the caret, so it may be longer than the
//! field shows, but never higher.

use eframe::egui::{Frame, Id, ScrollArea, Sense, TextEdit, Ui, UiBuilder, vec2};
use pickman_egui::shared::part;
use pickman_gallery::options::{Emit, Options};
use serde_json::{Value as Json, json};

use super::size::{LONG, says};
use super::trial;
use crate::trials::piece;

/// A field of one line that is as high as the option says.
fn input(ui: &mut Ui, options: &mut Options, _: &mut Emit<'_>) {
    let height = options.number("height").unwrap_or_default();
    let place = piece(ui, "control", vec2(208.0, height), Sense::empty()).rect;
    let mut inside = ui.new_child(UiBuilder::new().max_rect(place));
    inside.set_clip_rect(place);
    let mut text = LONG.to_owned();
    inside.add(TextEdit::singleline(&mut text).frame(Frame::NONE));
}

#[test]
fn a_field_that_is_lower_than_its_line_cuts_the_text() {
    let of = |height: f32| {
        let example = json!({ "name": "line", "with": { "height": height } });
        says(&trial(input, &example))
    };
    assert_eq!(of(20.0), "");
    // It shows the upper half of the letters.
    assert!(of(9.0).contains("is cut"));
}

/// Twenty lines in a field that is eight lines high, and scrolls or not.
fn textarea(ui: &mut Ui, options: &mut Options, _: &mut Emit<'_>) {
    let id = Id::unique("text");
    let mut text = ui.data(|data| data.get_temp::<String>(id));
    let text = text.get_or_insert_with(|| vec!["One line of the text"; 20].join("\n"));
    let height = 128.0;
    if options.flag("scrolls") == Some(true) {
        ScrollArea::vertical().max_height(height).show(ui, |ui| {
            let field = ui.add(TextEdit::multiline(text).frame(Frame::NONE));
            part(ui, "control", &field);
        });
    } else {
        let place = piece(ui, "box", vec2(280.0, height), Sense::empty()).rect;
        let mut inside = ui.new_child(UiBuilder::new().max_rect(place));
        inside.set_clip_rect(place);
        let field = inside.add(TextEdit::multiline(text).frame(Frame::NONE));
        part(&inside, "control", &field);
    }
    ui.data_mut(|data| data.insert_temp(id, text.clone()));
}

#[test]
fn a_field_of_several_lines_scrolls_to_all_of_them() {
    let of = |scrolls: bool, steps: &str| {
        let steps: Json = serde_json::from_str(steps).unwrap_or_default();
        let example = json!({ "name": "long", "with": { "scrolls": scrolls }, "do": steps });
        says(&trial(textarea, &example))
    };
    assert_eq!(of(true, "[]"), "");
    // The caret stands at the end, and the field has followed it.
    let typed = r#"[{ "press": "control" }, { "key": "Control+End" }, { "type": "!" }]"#;
    assert_eq!(of(true, typed), "");
    assert!(of(false, "[]").contains("is cut"));
}

/// The same field at the lower end of a dialog that scrolls, so that two edges hide it.
#[test]
fn a_field_of_several_lines_scrolls_in_a_dialog_that_scrolls_too() {
    let of = |scrolls: bool| {
        let example = json!({ "name": "long", "with": { "scrolls": scrolls } });
        says(&trial(
            |ui, options, emit| {
                ScrollArea::vertical()
                    .id_salt("dialog")
                    .max_height(150.0)
                    .show(ui, |ui| {
                        ui.set_width(300.0);
                        ui.add_space(100.0);
                        textarea(ui, options, emit);
                    });
            },
            &example,
        ))
    };
    assert_eq!(of(true), "");
    assert!(of(false).contains("is cut"));
}
