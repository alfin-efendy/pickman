//! Item: what a case of its contract cannot say.

use egui::accesskit::Role;
use egui::{Event, Rect, Sense, Ui, Vec2, vec2};
use pickman_egui::shared::part;
use pickman_egui::theme::color32;
use pickman_egui::{Item, ItemOrientation, ItemVariant, Switch, Typography};
use pickman_tokens::Colors;

use crate::stage::{Stage, button};

const LIGHT: Colors = Colors::LIGHT;

fn block(ui: &mut Ui, size: Vec2) {
    ui.allocate_exact_size(size, Sense::empty());
}

/// An Item with media of 16 by 16 and actions of 80 by 60.
fn full(ui: &mut Ui, orientation: ItemOrientation, variant: ItemVariant) {
    // The spacing of the application stands between its own widgets only.
    ui.spacing_mut().item_spacing = vec2(30.0, 30.0);
    ui.spacing_mut().interact_size = vec2(70.0, 70.0);
    Item::new("Text size")
        .description("Applies to the whole app.")
        .media(|ui| block(ui, vec2(16.0, 16.0)))
        .actions(|ui| block(ui, vec2(80.0, 60.0)))
        .orientation(orientation)
        .variant(variant)
        .show(ui);
}

fn parts<const N: usize>(stage: &Stage<'_>, names: [&str; N]) -> [Rect; N] {
    names.map(|name| stage.part(name))
}

const PARTS: [&str; 5] = ["item", "media", "title", "description", "actions"];

#[test]
fn in_a_row_everything_is_centred_and_16_apart() {
    let stage = Stage::open(|ui| full(ui, ItemOrientation::Horizontal, ItemVariant::Outline));
    let [item, media, title, description, actions] = parts(&stage, PARTS);
    assert_eq!(item.size(), vec2(600.0, 92.0));
    assert_eq!(media.left(), item.left() + 16.0);
    assert_eq!(media.center().y, item.center().y);
    assert_eq!(title.left() - media.right(), 16.0);
    assert_eq!(description.left(), title.left());
    assert_eq!(description.top() - title.bottom(), 2.0);
    assert_eq!((title.top() + description.bottom()) / 2.0, item.center().y);
    assert_eq!(actions.size(), vec2(80.0, 60.0));
    assert_eq!(actions.right(), item.right() - 16.0);
    assert_eq!(actions.center().y, item.center().y);
}

#[test]
fn in_a_column_the_actions_stand_below_over_the_whole_width() {
    let stage = Stage::open(|ui| full(ui, ItemOrientation::Vertical, ItemVariant::Outline));
    let [item, media, title, description, actions] = parts(&stage, PARTS);
    assert_eq!(title.left() - media.right(), 16.0);
    let texts = stage.part("texts");
    assert_eq!(media.center().y, texts.center().y);
    assert_eq!(actions.top() - description.bottom(), 8.0);
    assert_eq!(
        (actions.left(), actions.right()),
        (item.left() + 16.0, item.right() - 16.0)
    );
    assert_eq!(item.bottom() - actions.bottom(), 16.0);
}

#[test]
fn several_actions_are_8_apart_beside_the_text_and_below_it() {
    for orientation in [ItemOrientation::Horizontal, ItemOrientation::Vertical] {
        let stage = Stage::open(|ui| {
            ui.spacing_mut().item_spacing = vec2(30.0, 30.0);
            Item::new("git status")
                .actions(|ui| {
                    for name in ["one", "two"] {
                        let (_, response) = ui.allocate_exact_size(vec2(40.0, 32.0), Sense::empty());
                        part(ui, name, &response);
                    }
                })
                .orientation(orientation)
                .show(ui);
        });
        let [one, two] = parts(&stage, ["one", "two"]);
        assert_eq!(two.left() - one.right(), 8.0, "{orientation:?}");
        assert_eq!(two.top(), one.top());
    }
}

#[test]
fn the_text_takes_the_room_that_is_left_and_wraps() {
    let stage = Stage::open(|ui| {
        ui.set_max_width(300.0);
        Item::new("When the agent needs an answer before it can go on")
            .description("With a sound, also while the app is hidden. The message stays.")
            .media(|ui| block(ui, vec2(16.0, 16.0)))
            .actions(|ui| block(ui, vec2(80.0, 32.0)))
            .show(ui);
    });
    let [item, _, title, description, actions] = parts(&stage, PARTS);
    let room = 300.0 - 16.0 - 80.0 - 32.0;
    for text in [title, description] {
        assert!(text.width() <= room && text.width() > room - 50.0, "{text}");
        assert!(text.right() <= actions.left() - 16.0);
    }
    assert!(title.height() >= 40.0);
    assert!(stage.texts().iter().all(|text| !text.is_cut));
    assert_eq!(item.height(), title.height() + 2.0 + description.height());
}

#[test]
fn it_has_the_colours_and_the_padding_of_its_variant() {
    for (variant, padding, fill, has_line) in [
        (ItemVariant::Ghost, 0.0, None, false),
        (ItemVariant::Outline, 16.0, None, true),
        (ItemVariant::Muted, 16.0, Some(LIGHT.card), false),
    ] {
        let stage = Stage::open(|ui| Item::new("Reduce motion").variant(variant).show(ui));
        let [item, title] = parts(&stage, ["item", "title"]);
        assert_eq!(title.min - item.min, Vec2::splat(padding), "{variant:?}");
        assert_eq!(item.height(), 20.0 + 2.0 * padding);
        let rects = stage.rects();
        let mut fills = rects.iter().filter(|seen| seen.fill.a() > 0);
        assert_eq!(fills.next().map(|seen| seen.fill), fill.map(color32));
        let line = stage.line(color32(LIGHT.border));
        assert_eq!(line.map(|seen| seen.radius), has_line.then_some(16.0));
        assert_eq!(stage.text().color, color32(LIGHT.foreground));
    }
}

#[test]
fn its_texts_are_plain_text() {
    let stage = Stage::open(|ui| Item::new("Session").description("Active").show(ui));
    let texts = stage.nodes(Role::Label).into_iter();
    let texts: Vec<_> = texts.map(|node| node.value()).collect();
    assert_eq!(texts, [Some("Session"), Some("Active")]);
}

/// Drags with the mouse over a text and copies what is selected.
fn select_and_copy(stage: &mut Stage<'_>, text: Rect) -> Option<String> {
    let [from, to] = [text.left_center(), text.right_center()].map(|at| at + vec2(0.0, 1.0));
    stage.press_down(from);
    for step in 1_u8..=4 {
        let at = from + (to - from) * f32::from(step) / 4.0;
        stage.frame(16.0, vec![Event::PointerMoved(at)]);
    }
    stage.frame(16.0, vec![button(to, false)]);
    stage.frame(16.0, vec![Event::Copy]);
    stage.copied().map(str::to_owned)
}

#[test]
fn a_plain_text_can_be_selected_and_copied() {
    let mut stage = Stage::open(|ui| {
        Item::new("Reduce motion")
            .description("Panels appear in place.")
            .actions(|ui| {
                Switch::new("Reduce motion", &mut false).show(ui);
            })
            .show(ui);
    });
    let description = stage.part("description");
    let copied = select_and_copy(&mut stage, description);
    assert_eq!(copied.as_deref(), Some("Panels appear in place."));
    assert_eq!(stage.focus(), None, "a text takes no focus");

    let mut stage = Stage::open(|ui| Typography::new("bun run check").show(ui));
    let text = stage.part("text");
    let copied = select_and_copy(&mut stage, text);
    assert_eq!(copied.as_deref(), Some("bun run check"));

    // An application can switch it off for all texts.
    let mut stage = Stage::open(|ui| {
        ui.style_mut().interaction.selectable_labels = false;
        Item::new("Reduce motion").show(ui);
    });
    let title = stage.part("title");
    assert_eq!(select_and_copy(&mut stage, title), None);
}
