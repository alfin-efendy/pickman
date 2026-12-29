//! Card: what a case of its contract cannot say.

use std::cell::Cell;

use egui::accesskit::Role;
use egui::{Rect, Sense, Ui, Vec2, vec2};
use pickman_egui::theme::color32;
use pickman_egui::{Button, ButtonSize, Card, CardVariant};
use pickman_tokens::Colors;

use crate::stage::Stage;

const LIGHT: Colors = Colors::LIGHT;

/// A content of this size, whose place is a part.
fn block(ui: &mut Ui, name: &str, size: Vec2) {
    let (rect, response) = ui.allocate_exact_size(size, Sense::empty());
    assert_eq!(rect.size(), size);
    pickman_egui::shared::part(ui, name, &response);
}

fn parts<const N: usize>(stage: &Stage<'_>, names: [&str; N]) -> [Rect; N] {
    names.map(|name| stage.part(name))
}

#[test]
fn its_padding_is_smaller_below_the_breakpoint_compact() {
    let mut stage = Stage::open(|ui| {
        Card::new().show(ui, |ui| block(ui, "block", vec2(40.0, 20.0)));
    });
    for (window, padding) in [(640.0, 24.0), (639.0, 16.0), (640.0, 24.0)] {
        stage.resize(vec2(window, 600.0));
        let [card, block] = parts(&stage, ["card", "block"]);
        assert_eq!(block.min - card.min, Vec2::splat(padding), "{window}");
        assert_eq!(card.height(), 20.0 + 2.0 * padding, "{window}");
        assert_eq!(card.width(), 600.0, "as wide as its parent");
    }
}

#[test]
fn its_parts_stand_where_the_contract_has_them() {
    let stage = Stage::open(|ui| {
        // The spacing of the application stands between its own widgets only.
        ui.spacing_mut().item_spacing = vec2(30.0, 30.0);
        ui.spacing_mut().interact_size = vec2(70.0, 70.0);
        Card::new()
            .title("Notifications")
            .description("Sounds and messages on this device.")
            .action(|ui| block(ui, "in the action", vec2(80.0, 32.0)))
            .footer(|ui| block(ui, "in the footer", vec2(90.0, 40.0)))
            .show(ui, |ui| {
                block(ui, "one", vec2(100.0, 20.0));
                block(ui, "two", vec2(100.0, 20.0));
            });
    });
    let [card, title, description] = parts(&stage, ["card", "title", "description"]);
    let [action, inside, content, one, two] =
        parts(&stage, ["action", "in the action", "content", "one", "two"]);
    let [footer, in_footer] = parts(&stage, ["footer", "in the footer"]);
    assert_eq!(title.min, card.min + vec2(24.0, 24.0));
    assert_eq!((title.height(), description.height()), (24.0, 16.0));
    assert_eq!(description.top() - title.bottom(), 2.0);
    // The action stands at the end, centred beside both texts, and has its own size.
    assert_eq!(action, inside);
    assert_eq!(action.right(), card.right() - 24.0);
    assert_eq!(action.center().y, (title.top() + description.bottom()) / 2.0);
    // Header, content and footer, and the entries of the content, are 16 apart.
    assert_eq!(one.top() - description.bottom(), 16.0);
    assert_eq!(two.top() - one.bottom(), 16.0);
    assert_eq!((content.top(), content.bottom()), (one.top(), two.bottom()));
    assert_eq!(in_footer.top() - two.bottom(), 16.0);
    // The footer stands at the start and keeps its own size.
    assert_eq!(footer, in_footer);
    assert_eq!((footer.left(), footer.width()), (card.left() + 24.0, 90.0));
    assert_eq!(card.bottom() - in_footer.bottom(), 24.0);
}

#[test]
fn a_long_title_wraps_beside_the_action_which_keeps_its_size() {
    let stage = Stage::open(|ui| {
        ui.set_max_width(360.0);
        Card::new()
            .title("Commands that the agent may run in this project without asking first")
            .description("These run without asking. Everything else waits until you have answered.")
            .action(|ui| {
                Button::new("Add command").size(ButtonSize::Sm).show(ui);
            })
            .show(ui, |ui| block(ui, "block", vec2(40.0, 20.0)));
    });
    let alone = Stage::open(|ui| {
        Button::new("Add command").size(ButtonSize::Sm).show(ui);
    });
    let [title, description, texts, action] = parts(&stage, ["title", "description", "texts", "action"]);
    assert!(title.height() >= 48.0, "it wraps: {title}");
    assert_eq!(action.size(), alone.part("control").size());
    assert_eq!(action.center().y, texts.center().y);
    // The texts take the room that the action and 12 before it leave.
    let card = stage.part("card");
    let room = card.width() - 48.0 - action.width() - 12.0;
    assert!(title.width() <= room && description.width() <= room);
    assert!(
        title.width().max(description.width()) > room - 60.0,
        "they take it"
    );
    assert!(stage.texts().iter().all(|text| !text.is_cut));
}

#[test]
fn an_action_that_gets_another_size_is_never_seen_in_a_wrong_place() {
    let width = Cell::new(40.0);
    let mut stage = Stage::open(|ui| {
        Card::new()
            .title("Notifications")
            .action(|ui| block(ui, "in the action", vec2(width.get(), 32.0)))
            .show(ui, |ui| block(ui, "block", vec2(40.0, 20.0)));
    });
    for size in [120.0, 60.0] {
        width.set(size);
        stage.frame(0.0, Vec::new());
        let [card, action] = parts(&stage, ["card", "in the action"]);
        assert_eq!(action.width(), size);
        assert_eq!(action.right(), card.right() - 24.0);
    }
}

#[test]
fn without_a_header_nothing_is_kept_free_for_it() {
    let stage = Stage::open(|ui| {
        Card::new().show(ui, |ui| block(ui, "block", vec2(40.0, 20.0)));
    });
    for name in ["header", "texts", "title", "description", "action", "footer"] {
        assert_eq!(stage.maybe(name), None, "{name}");
    }
    let [card, block] = parts(&stage, ["card", "block"]);
    assert_eq!(card, block.expand(24.0).with_max_x(card.right()));
}

#[test]
fn its_title_is_a_heading_and_its_description_plain_text() {
    let stage = Stage::open(|ui| {
        Card::new()
            .title("Notifications")
            .description("Sounds and messages.")
            .level(3.0)
            .show(ui, |_| ());
    });
    let title = stage.node(Role::Heading);
    assert_eq!((title.label(), title.level()), (Some("Notifications"), Some(3)));
    assert_eq!(stage.node(Role::Label).value(), Some("Sounds and messages."));
}

#[test]
fn it_has_the_colours_of_its_variant() {
    for (variant, fill, line) in [
        (CardVariant::Outline, LIGHT.background, true),
        (CardVariant::Muted, LIGHT.card, false),
    ] {
        let stage = Stage::open(|ui| {
            Card::new()
                .title("Notifications")
                .variant(variant)
                .show(ui, |ui| {
                    // Everything in it is painted above it.
                    let (rect, _) = ui.allocate_exact_size(vec2(40.0, 20.0), Sense::empty());
                    ui.painter().rect_filled(rect, 0.0, egui::Color32::RED);
                });
        });
        let rects = stage.rects();
        assert_eq!(rects[0].fill, color32(fill), "{variant:?}");
        assert_eq!((rects[0].rect, rects[0].radius), (stage.part("card"), 16.0));
        assert_eq!(rects.last().map(|seen| seen.fill), Some(egui::Color32::RED));
        let found = stage.line(color32(LIGHT.border)).map(|seen| seen.rect);
        assert_eq!(found, line.then_some(stage.part("card")), "{variant:?}");
        assert_eq!(stage.text().color, color32(LIGHT.foreground));
    }
}

#[test]
fn what_comes_after_it_stands_behind_it() {
    let stage = Stage::open(|ui| {
        ui.spacing_mut().item_spacing.y = 10.0;
        Card::new().show(ui, |ui| block(ui, "block", vec2(40.0, 20.0)));
        block(ui, "next", vec2(40.0, 20.0));
    });
    let [card, next] = parts(&stage, ["card", "next"]);
    assert_eq!(next.min, card.left_bottom() + vec2(0.0, 10.0));
    assert!(stage.is_at_rest());
}
