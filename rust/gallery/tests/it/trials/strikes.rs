//! The point at which `press`, `hold` and `hover` strike a part: the middle, unless that belongs to another
//! part and a point beside it does not.

use eframe::egui::{Area, Context, Id, LayerId, Order, Rect, Role, Sense, Ui, WidgetInfo, pos2, vec2};
use pickman_gallery::mounts::Mount;
use pickman_gallery::options::{Emit, Options};
use serde_json::{Value as Json, json};

use super::{case, piece_at, run};

/// A part that takes a press.
fn pressed(ui: &Ui, name: &str, place: Rect) -> bool {
    let part = piece_at(ui, name, place, Sense::click());
    part.widget_info(|| WidgetInfo::labeled(Role::Button, true, name));
    part.clicked()
}

/// A layer over the whole window. One that is not `interactable` lets every press through.
fn layer(ctx: &Context, name: &str, order: Order, interactable: bool, draw: impl FnOnce(&mut Ui)) {
    let area = Area::new(Id::unique(name))
        .order(order)
        .interactable(interactable)
        .fixed_pos(pos2(0.0, 0.0));
    area.show(ctx, |ui| {
        ui.set_min_size(ctx.content_rect().size());
        draw(ui);
    });
}

/// The place of the card, in the middle of the window.
fn place_of_card(ctx: &Context) -> Rect {
    Rect::from_center_size(ctx.content_rect().center(), vec2(416.0, 200.0))
}

/// The card in a layer of its own, as large as itself.
fn card_above(ctx: &Context) -> LayerId {
    let place = place_of_card(ctx);
    let area = Area::new(Id::unique("card"))
        .order(Order::Tooltip)
        .fixed_pos(place.min);
    let shown = area.show(ctx, |ui| {
        ui.set_min_size(place.size());
        pressed(ui, "card", place);
    });
    shown.response.layer_id
}

/// Whether the user presses beside the card, whatever gets the press there.
fn is_pressed_beside_card(ctx: &Context) -> bool {
    let place = place_of_card(ctx);
    ctx.input(|input| {
        let at = input.pointer.interact_pos();
        input.pointer.any_click() && at.is_some_and(|at| !place.contains(at))
    })
}

/// Draws a scrim with its card, and says whether the scrim was pressed.
type Dialog = fn(&Context) -> bool;

const FORMS: [(&str, Dialog); 5] = [
    ("below the card", |ctx| {
        let mut is_pressed = false;
        let whole = ctx.content_rect();
        layer(ctx, "scrim", Order::Foreground, true, |ui| {
            is_pressed = pressed(ui, "scrim", whole);
        });
        card_above(ctx);
        is_pressed
    }),
    ("in one layer with the card", |ctx| {
        let mut is_pressed = false;
        layer(ctx, "dialog", Order::Foreground, true, |ui| {
            is_pressed = pressed(ui, "scrim", ctx.content_rect());
            pressed(ui, "card", place_of_card(ctx));
        });
        is_pressed
    }),
    ("around the card, without a press of its own", |ctx| {
        layer(ctx, "dialog", Order::Foreground, true, |ui| {
            piece_at(ui, "scrim", ctx.content_rect(), Sense::empty());
            pressed(ui, "card", place_of_card(ctx));
        });
        is_pressed_beside_card(ctx)
    }),
    ("in a layer that lets every press through", |ctx| {
        layer(ctx, "dialog", Order::Foreground, false, |ui| {
            piece_at(ui, "scrim", ctx.content_rect(), Sense::empty());
            piece_at(ui, "card", place_of_card(ctx), Sense::empty());
        });
        is_pressed_beside_card(ctx)
    }),
    ("below a card that shuts off every other layer", |ctx| {
        layer(ctx, "scrim", Order::Foreground, true, |ui| {
            pressed(ui, "scrim", ctx.content_rect());
        });
        let card = card_above(ctx);
        ctx.memory_mut(|memory| memory.set_modal_layer(card));
        is_pressed_beside_card(ctx)
    }),
];

/// Draws the dialog of this form until its scrim is pressed. An Alert Dialog has no answer to that.
fn dialog(ui: &Ui, options: &mut Options, emit: &mut Emit<'_>) {
    let form = options.number("form").unwrap_or_default() as usize;
    if options.flag("closed") != Some(true) && FORMS[form].1(ui.ctx()) && options.flag("alert") != Some(true)
    {
        options.set("closed", true);
        emit("onPress", None);
    }
}

#[test]
fn a_scrim_is_struck_beside_its_card() {
    let mount: Mount = |ui, options, emit| dialog(ui, options, emit);
    let closes = json!({ "events": [["onPress"]], "visible": { "card": false } });
    let stays = json!({ "events": [], "visible": { "card": true } });
    // On a phone, the card leaves 16 on each side.
    let windows = [
        json!({ "width": 1200, "height": 800 }),
        json!({ "width": 448, "height": 232 }),
    ];
    for (form, (what, _)) in FORMS.iter().enumerate() {
        for window in &windows {
            let said = |alert: bool, expect: &Json| {
                let mut one = case(&json!([{ "press": "scrim" }]), expect);
                one["with"] = json!({ "form": form, "alert": alert });
                one["window"] = window.clone();
                run(mount, &one)
            };
            assert_eq!(said(false, &closes), Vec::<String>::new(), "a scrim {what}");
            assert_eq!(said(true, &stays), Vec::<String>::new(), "a scrim {what}");
            // So a case finds the Alert Dialog that closes on its scrim, and the Dialog that does not.
            let too_many = r#"events: expected [], found [["onPress"]]: ["onPress"] is too many"#;
            let gone = "visible: card: expected true, found false";
            assert_eq!(said(false, &stays), [too_many, gone], "a scrim {what}");
            assert_eq!(said(true, &closes).len(), 2, "a scrim {what}");
        }
    }
}

/// The place of the part `control` in the trials below. Its middle is at 150, 120.
const WHOLE: Rect = Rect::from_min_max(pos2(100.0, 100.0), pos2(200.0, 140.0));

/// Tells where the pointer goes down and where it lets go.
fn tell(ui: &Ui, emit: &mut Emit<'_>) {
    let pointer = ui.input(|input| input.pointer.clone());
    let kind = match (pointer.any_pressed(), pointer.any_released()) {
        (true, _) => "onDown",
        (_, true) => "onUp",
        _ => return,
    };
    let at = pointer.interact_pos().unwrap_or_default();
    emit(kind, Some(format!("{}, {}", at.x, at.y).into()));
}

#[track_caller]
fn assert_strikes(at: &str, mount: Mount) {
    let expect = json!({ "events": [["onDown", at], ["onUp", at]] });
    let hold = json!({ "hold": { "part": "control", "ms": 500 } });
    for step in [json!({ "press": "control" }), hold] {
        assert_eq!(run(mount, &case(&json!([step]), &expect)), Vec::<String>::new());
    }
}

const MIDDLE: &str = "150, 120";

#[test]
fn a_part_whose_middle_is_free_is_struck_there() {
    assert_strikes(MIDDLE, |ui, _, emit| {
        pressed(ui, "control", WHOLE);
        pressed(ui, "panel", WHOLE.with_max_x(120.0));
        tell(ui, emit);
    });
}

#[test]
fn a_part_that_is_full_of_what_stands_inside_it_is_struck_in_its_middle() {
    assert_strikes(MIDDLE, |ui, _, emit| {
        pressed(ui, "control", WHOLE);
        pressed(ui, "panel", WHOLE);
        tell(ui, emit);
    });
    // As the items of a group.
    assert_strikes(MIDDLE, |ui, _, emit| {
        pressed(ui, "control", WHOLE);
        pressed(ui, "row/a", WHOLE.with_max_x(150.0));
        pressed(ui, "row/b", WHOLE.with_min_x(150.0));
        tell(ui, emit);
    });
}

#[test]
fn a_part_that_takes_no_press_is_struck_in_its_middle() {
    assert_strikes(MIDDLE, |ui, _, emit| {
        piece_at(ui, "control", WHOLE, Sense::empty());
        tell(ui, emit);
    });
    // Also on another part, as the check in its box.
    assert_strikes(MIDDLE, |ui, _, emit| {
        pressed(ui, "panel", WHOLE.expand(8.0));
        piece_at(ui, "control", WHOLE, Sense::empty());
        tell(ui, emit);
    });
}

#[test]
fn what_takes_no_press_around_a_part_or_has_no_name_does_not_move_the_point() {
    // The focus line, and what holds the control, which is often marked after it.
    assert_strikes(MIDDLE, |ui, _, emit| {
        pressed(ui, "control", WHOLE);
        piece_at(ui, "ring", WHOLE.expand(4.0), Sense::empty());
        piece_at(ui, "panel", WHOLE.expand(50.0), Sense::hover());
        tell(ui, emit);
    });
    // A label, whose row takes the press for all that stands in it.
    assert_strikes(MIDDLE, |ui, _, emit| {
        piece_at(ui, "control", WHOLE, Sense::empty());
        pressed(ui, "row/a", WHOLE.expand(8.0));
        tell(ui, emit);
    });
    // It gets the press instead of the part.
    assert_strikes(MIDDLE, |ui, _, emit| {
        pressed(ui, "control", WHOLE);
        layer(ui.ctx(), "over", Order::Foreground, true, |ui| tell(ui, emit));
    });
}

/// A part with another one in its middle, which takes a press too.
fn covered(ui: &mut Ui, _: &mut Options, emit: &mut Emit<'_>) {
    pressed(ui, "control", WHOLE);
    pressed(
        ui,
        "panel",
        Rect::from_center_size(WHOLE.center(), vec2(20.0, 20.0)),
    );
    tell(ui, emit);
}

#[test]
fn a_part_under_another_one_is_struck_at_the_nearest_point_beside_it() {
    // A quarter of the way up and down lies under the other part, and a quarter of the way to the side not.
    assert_strikes("137.75, 120", covered);
}

#[test]
fn hover_strikes_the_same_point() {
    let mount: Mount = |ui, options, emit| {
        covered(ui, options, emit);
        let at = ui.input(|input| input.pointer.latest_pos());
        if let Some(at) = at {
            options.set("at", format!("{}, {}", at.x, at.y));
        }
    };
    let expect = json!({ "options": { "at": "137.75, 120" }, "events": [] });
    let one = case(&json!([{ "hover": "control" }]), &expect);
    assert_eq!(run(mount, &one), Vec::<String>::new());
}

#[test]
fn a_part_that_lies_wholly_under_another_one_is_a_fault_that_names_that_one() {
    let mounts: [Mount; 2] = [
        |ui, _, _| {
            pressed(ui, "control", WHOLE);
            layer(ui.ctx(), "over", Order::Foreground, true, |ui| {
                pressed(ui, "panel", WHOLE);
            });
        },
        |ui, _, _| {
            pressed(ui, "control", WHOLE);
            pressed(ui, "panel", WHOLE.expand(8.0));
        },
    ];
    let steps = [
        json!({ "press": "control" }),
        json!({ "hold": { "part": "control", "ms": 500 } }),
        json!({ "hover": "control" }),
    ];
    for mount in mounts {
        for step in &steps {
            let one = case(&json!([step]), &json!({ "events": [] }));
            assert_eq!(
                run(mount, &one),
                [format!("step {step}: control lies under panel")]
            );
        }
        // The focus needs no point.
        let expect = json!({ "focus": "control", "events": [] });
        let focus = case(&json!([{ "focus": "control" }]), &expect);
        assert_eq!(run(mount, &focus), Vec::<String>::new());
    }
}
