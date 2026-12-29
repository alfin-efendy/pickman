//! Card: what a case of its contract cannot say.

use std::cell::Cell;

use egui::accesskit::Role;
use egui::{Rect, Sense, Ui, Vec2, vec2};
use pickman_egui::theme::color32;
use pickman_egui::{Button, ButtonSize, Card, CardVariant, Item};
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
    assert!(stage.some_texts().iter().all(|text| !text.is_cut));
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

#[test]
fn an_action_and_a_footer_that_get_lower_make_the_card_lower_again() {
    let [action, footer] = [Cell::new(40.0), Cell::new(40.0)];
    let mut stage = Stage::open(|ui| {
        Card::new()
            .title("Notifications")
            .action(|ui| block(ui, "in the action", vec2(50.0, action.get())))
            .footer(|ui| block(ui, "in the footer", vec2(50.0, footer.get())))
            .show(ui, |ui| block(ui, "block", vec2(40.0, 20.0)));
    });
    for [in_action, in_footer] in [[60.0, 30.0], [30.0, 60.0], [30.0, 20.0], [24.0, 20.0]] {
        action.set(in_action);
        footer.set(in_footer);
        stage.frame(0.0, Vec::new());
        let [card, header, title] = parts(&stage, ["card", "header", "title"]);
        let [inside, below] = parts(&stage, ["in the action", "in the footer"]);
        assert_eq!(header.height(), in_action, "{in_footer}");
        assert_eq!([inside.center().y, title.center().y], [header.center().y; 2]);
        assert_eq!((stage.part("footer"), below.height()), (below, in_footer));
        assert_eq!(card.height(), 48.0 + in_action + 16.0 + 20.0 + 16.0 + in_footer);
    }
}

/// Filled in red, so that a test finds what is painted.
fn painted_block(ui: &mut Ui, name: &str, size: Vec2) {
    let (rect, response) = ui.allocate_exact_size(size, Sense::empty());
    ui.painter().rect_filled(rect, 0.0, egui::Color32::RED);
    pickman_egui::shared::part(ui, name, &response);
}

#[test]
fn an_item_in_a_card_and_what_stands_around_it_settle_together() {
    for passes in [1, 2] {
        let size = Cell::new(vec2(40.0, 30.0));
        let draw = |ui: &mut Ui| {
            let item = |ui: &mut Ui, name: &str| {
                Item::new("In a row")
                    .actions(|ui| painted_block(ui, name, size.get()))
                    .show(ui);
            };
            Card::new()
                .title("Notifications")
                .action(|ui| painted_block(ui, "in the action", size.get()))
                .footer(|ui| item(ui, "in the footer"))
                .show(ui, |ui| item(ui, "in the content"));
        };
        let mut settled = Stage::open(draw);
        let mut stage = Stage::open(draw);
        stage.draws_at_most(passes);
        let names = ["in the action", "in the content", "in the footer"];
        for now in [
            vec2(120.0, 60.0),
            vec2(20.0, 24.0),
            vec2(60.0, 24.0),
            vec2(60.0, 50.0),
        ] {
            size.set(now);
            settled.rest();
            for frame in 0..4 {
                stage.frame(0.0, Vec::new());
                let seen = stage
                    .rects()
                    .into_iter()
                    .filter(|seen| seen.fill == egui::Color32::RED);
                for seen in seen {
                    let is_right = names.iter().any(|name| settled.part(name) == seen.rect);
                    assert!(is_right, "{} in frame {frame}, {passes} passes, {now}", seen.rect);
                }
            }
            for name in names {
                assert_eq!(
                    stage.seen(name),
                    Some(settled.part(name)),
                    "{name}, {passes} passes"
                );
            }
        }
        stage.rest();
        assert!(stage.is_at_rest());
    }
}

#[test]
fn an_item_in_the_footer_keeps_its_action_visible_and_pressable_as_it_changes_size() {
    use pickman_egui::{Badge, Tabs, TabsItem};

    let height = Cell::new(48.0);
    let label = Cell::new("Connected");
    let presses = Cell::new(0);
    let mut stage = Stage::open(|ui| {
        egui::ScrollArea::vertical().show(ui, |ui| {
            let tab = TabsItem::new("model", "Model").content(|ui| {
                Card::new()
                    .footer(|ui| {
                        Item::new("Connection")
                            .actions(|ui| {
                                Badge::new(label.get()).show(ui);
                                ui.allocate_exact_size(vec2(32.0, height.get()), Sense::empty());
                                let answer = Button::new("Replace").show(ui);
                                presses.set(presses.get() + answer.events.len());
                            })
                            .show(ui);
                    })
                    .show(ui, |_| ());
            });
            Tabs::new("Settings", vec![tab], &mut None).show(ui);
        });
    });
    label.set("Not connected");
    for size in (49..64).chain((48..64).rev()) {
        height.set(size as f32);
        stage.frame(16.0, Vec::new());
        let button = stage.part("control");
        assert_eq!(stage.seen("control"), Some(button), "height: {size}");
        assert!(stage.texts().iter().any(|text| text.text == "Replace"));
        let footer = stage.part("footer");
        assert_eq!(footer.height(), height.get());
        assert_eq!(button.center().y, footer.center().y);
        assert_eq!(button.right(), footer.right());
    }
    stage.click(stage.part("control").center());
    assert_eq!(presses.get(), 1);
    stage.wait(1600.0);
    assert!(stage.is_at_rest());
}

#[test]
fn a_title_ends_12_before_the_action() {
    let stage = Stage::open(|ui| {
        ui.spacing_mut().item_spacing = vec2(30.0, 30.0);
        Card::new()
            // Narrow letters without a space, so that each line is as long as it can be.
            .title("i".repeat(400))
            .action(|ui| block(ui, "in the action", vec2(80.0, 32.0)))
            .show(ui, |_| ());
    });
    let [title, action] = parts(&stage, ["title", "in the action"]);
    let gap = action.left() - title.right();
    assert!((12.0..18.0).contains(&gap), "{gap}");
}
