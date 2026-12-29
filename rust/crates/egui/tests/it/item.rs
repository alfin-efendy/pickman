//! Item: what a case of its contract cannot say.

use std::cell::Cell;

use egui::accesskit::Role;
use egui::{Color32, Event, Key, Rect, Sense, Ui, Vec2, vec2};
use pickman_egui::shared::part;
use pickman_egui::theme::color32;
use pickman_egui::{
    Button, Checkbox, Item, ItemOrientation, ItemVariant, Separator, SeparatorOrientation, Switch, Typography,
};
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
    assert!(stage.some_texts().iter().all(|text| !text.is_cut));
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

/// A content whose place is a part, such as a control that gets another size.
fn sized(ui: &mut Ui, name: &str, size: Vec2) {
    let (_, response) = ui.allocate_exact_size(size, Sense::empty());
    part(ui, name, &response);
}

#[test]
fn what_gets_lower_makes_the_row_lower_again() {
    for is_media in [false, true] {
        let size = Cell::new(vec2(50.0, 20.0));
        let mut stage = Stage::open(|ui| {
            let item = Item::new("test");
            let item = if is_media {
                item.media(|ui| sized(ui, "inside", size.get()))
            } else {
                item.actions(|ui| sized(ui, "inside", size.get()))
            };
            item.show(ui);
        });
        let name = if is_media { "media" } else { "actions" };
        for height in [60.0, 20.0, 30.0, 20.0, 60.0, 8.0] {
            size.set(vec2(50.0, height));
            stage.frame(0.0, Vec::new());
            let [item, part, inside] = parts(&stage, ["item", name, "inside"]);
            // The title is 20 high.
            assert_eq!(item.height(), height.max(20.0), "{name}");
            assert_eq!((part, inside.size()), (inside, vec2(50.0, height)), "{name}");
            assert_eq!(inside.center().y, item.center().y, "{name}");
        }
        stage.rest();
        assert!(stage.is_at_rest());
    }
}

#[test]
fn entries_of_another_height_are_centred_whatever_holds_them() {
    // Each is measured in a piece of its own too, as a fixture of the gallery has it.
    for is_nested in [false, true] {
        let heights = Cell::new([20.0, 60.0]);
        let mut stage = Stage::open(|ui| {
            Item::new("test")
                .actions(|ui| {
                    let draw = |ui: &mut Ui| {
                        for (name, height) in ["one", "two"].into_iter().zip(heights.get()) {
                            sized(ui, name, vec2(30.0, height));
                        }
                    };
                    if is_nested {
                        ui.scope(draw);
                    } else {
                        draw(ui);
                    }
                })
                .show(ui);
        });
        for now in [
            [20.0, 60.0],
            [20.0, 30.0],
            [40.0, 24.0],
            [24.0, 24.0],
            [10.0, 22.0],
        ] {
            heights.set(now);
            stage.frame(0.0, Vec::new());
            let [item, one, two] = parts(&stage, ["item", "one", "two"]);
            assert_eq!(item.height(), now[0].max(now[1]).max(20.0), "{now:?}");
            assert_eq!([one.center().y, two.center().y], [item.center().y; 2], "{now:?}");
        }
    }
}

#[test]
fn a_content_without_any_widget_makes_the_row_lower_too() {
    let height = Cell::new(60.0);
    let mut stage = Stage::open(|ui| {
        Item::new("test")
            .actions(|ui| {
                ui.allocate_space(vec2(50.0, height.get()));
            })
            .show(ui);
    });
    assert_eq!(stage.part("item").height(), 60.0);
    height.set(24.0);
    stage.rest();
    assert_eq!(stage.part("item").height(), 24.0);
    assert!(stage.is_at_rest());
}

/// An action that is painted and can be pressed.
fn action(ui: &mut Ui, size: Vec2, presses: &Cell<u32>) {
    let (rect, response) = ui.allocate_exact_size(size, Sense::click());
    ui.painter().rect_filled(rect, 0.0, Color32::RED);
    part(ui, "inside", &response);
    presses.set(presses.get() + u32::from(response.clicked()));
}

fn painted(stage: &Stage<'_>) -> Option<Rect> {
    let mut rects = stage.rects().into_iter();
    rects.find(|seen| seen.fill == Color32::RED).map(|seen| seen.rect)
}

#[test]
fn where_egui_draws_once_an_action_in_a_wrong_place_is_neither_seen_nor_pressed() {
    let (width, size, presses) = (Cell::new(600.0), Cell::new(vec2(48.0, 40.0)), Cell::new(0));
    let mut stage = Stage::open(|ui| {
        ui.set_max_width(600.0);
        Item::new("test")
            .actions(|ui| action(ui, size.get(), &presses))
            .show(ui);
        width.set(ui.min_rect().width());
    });
    stage.draws_at_most(1);
    stage.rest();
    let item = stage.part("item");
    assert_eq!(painted(&stage).map(|rect| rect.right()), Some(item.right()));

    size.set(vec2(120.0, 40.0));
    stage.frame(0.0, Vec::new());
    assert_eq!(painted(&stage), None, "its place would be wrong");
    assert_eq!(stage.seen("inside"), None);
    // A press in the next frame, where it would have stood.
    let wrong = stage.part("inside");
    let outside = wrong.right_center() - vec2(4.0, 0.0);
    assert!(!item.contains(outside), "{wrong} in {item}");
    stage.frame(0.0, vec![Event::PointerMoved(outside), button(outside, true)]);
    let right = Rect::from_min_size(item.right_top() - vec2(120.0, 0.0), vec2(120.0, 40.0));
    assert_eq!(painted(&stage), Some(right), "it comes in the next frame");
    assert_eq!(stage.seen("inside"), Some(right));
    stage.frame(0.0, vec![button(outside, false)]);
    stage.rest();
    assert_eq!(presses.get(), 0);
    stage.click(right.center());
    assert_eq!(presses.get(), 1);
    assert!(stage.is_at_rest());
}

#[test]
fn where_egui_draws_once_the_first_frame_shows_no_action_in_a_wrong_place() {
    let (is_there, presses) = (Cell::new(false), Cell::new(0));
    let mut stage = Stage::open(|ui| {
        if is_there.get() {
            Item::new("test")
                .actions(|ui| action(ui, vec2(48.0, 40.0), &presses))
                .show(ui);
        }
    });
    stage.draws_at_most(1);
    is_there.set(true);
    stage.frame(0.0, Vec::new());
    assert_eq!(painted(&stage), None);
    stage.frame(0.0, Vec::new());
    let item = stage.part("item");
    let right = Rect::from_min_size(item.right_top() - vec2(48.0, 0.0), vec2(48.0, 40.0));
    assert_eq!(painted(&stage), Some(right));
    stage.rest();
    assert!(stage.is_at_rest());
}

#[test]
fn a_line_between_two_actions_is_as_high_as_they_are_now() {
    let height = Cell::new(60.0);
    let mut stage = Stage::open(|ui| {
        Item::new("test")
            .actions(|ui| {
                sized(ui, "one", vec2(30.0, height.get()));
                Separator::new()
                    .orientation(SeparatorOrientation::Vertical)
                    .show(ui);
                sized(ui, "two", vec2(30.0, 20.0));
            })
            .show(ui);
    });
    for now in [60.0, 24.0, 40.0, 20.0] {
        height.set(now);
        stage.rest();
        let [item, line] = parts(&stage, ["item", "line"]);
        assert_eq!((item.height(), line.y_range()), (now, item.y_range()));
        assert!(stage.is_at_rest());
    }
}

#[test]
fn a_control_that_is_lower_than_its_press_area_keeps_the_row_as_low_as_itself() {
    let is_tall = Cell::new(true);
    let mut stage = Stage::open(|ui| {
        Item::new("test")
            .actions(|ui| {
                if is_tall.get() {
                    Button::new("Replace").show(ui);
                } else {
                    Checkbox::new("Own", &mut false).label_hidden(true).show(ui);
                }
            })
            .show(ui);
    });
    assert!(stage.part("item").height() > 30.0);
    is_tall.set(false);
    stage.frame(0.0, Vec::new());
    assert_eq!(stage.part("item").height(), 20.0);
    assert_eq!(stage.part("square"), stage.part("actions"));
}

#[test]
fn an_action_keeps_the_focus_through_the_frame_in_which_it_is_not_seen() {
    let label = Cell::new("Add");
    let mut stage = Stage::open(|ui| {
        Item::new("test")
            .actions(|ui| {
                Button::new(label.get()).show(ui);
            })
            .show(ui);
    });
    stage.draws_at_most(1);
    stage.key(Key::Tab);
    label.set("Add another command");
    stage.frame(0.0, Vec::new());
    assert_eq!(stage.seen("control"), None);
    assert_eq!(stage.focus().as_deref(), Some("control"));
    stage.frame(0.0, Vec::new());
    let (button, item) = (stage.part("control"), stage.part("item"));
    assert_eq!(
        (stage.seen("control"), button.right()),
        (Some(button), item.right())
    );
    assert_eq!(stage.focus().as_deref(), Some("control"));
}

#[test]
fn a_title_ends_16_before_the_actions() {
    let stage = Stage::open(|ui| {
        ui.spacing_mut().item_spacing = vec2(30.0, 30.0);
        // Narrow letters without a space, so that each line is as long as it can be.
        Item::new("i".repeat(400))
            .actions(|ui| block(ui, vec2(80.0, 32.0)))
            .show(ui);
    });
    let [title, actions] = parts(&stage, ["title", "actions"]);
    let gap = actions.left() - title.right();
    assert!((16.0..22.0).contains(&gap), "{gap}");
}
