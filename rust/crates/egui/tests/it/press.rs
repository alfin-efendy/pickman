//! What the shared parts of a control owe to a component that is smaller than its press area, or that
//! stands somewhere else than on a plain page.

use std::cell::Cell;

use egui::emath::TSTransform;
use egui::{Event, Id, Key, Rect, ScrollArea, Sense, TouchPhase, Ui, Vec2, vec2};
use pickman_egui::shared::{PressOptions, Surface, part, pressable};
use pickman_egui::theme::color32;
use pickman_tokens::Colors;

use crate::stage::{Stage, button};

/// A control of 10 by 10 whose press area is 24 by 24. It counts its presses.
fn small(ui: &mut Ui, id: Id, presses: &Cell<u32>) {
    let (rect, _) = ui.allocate_exact_size(vec2(10.0, 10.0), Sense::empty());
    let press = pressable(ui, id, rect, PressOptions::new(24.0));
    part(ui, "control", &press.response);
    if press.fires {
        presses.set(presses.get() + 1);
    }
}

#[test]
fn a_small_control_takes_a_press_in_24_by_24_and_only_its_own_room() {
    let presses = Cell::new(0);
    let next = Cell::new(Rect::NOTHING);
    let mut stage = Stage::open(|ui| {
        ui.spacing_mut().item_spacing = vec2(0.0, 0.0);
        small(ui, Id::unique("small"), &presses);
        next.set(ui.allocate_exact_size(vec2(10.0, 10.0), Sense::empty()).0);
    });
    let place = stage.part("control");
    assert_eq!(place.size(), vec2(10.0, 10.0));
    assert_eq!(next.get().top(), place.bottom());
    for (away, wanted) in [(11.0, 1), (13.0, 0)] {
        for side in [
            vec2(away, 0.0),
            vec2(-away, 0.0),
            vec2(0.0, away),
            vec2(0.0, -away),
        ] {
            presses.set(0);
            stage.click(place.center() + side);
            assert_eq!(presses.get(), wanted, "at {side}");
        }
    }
}

/// A small control in the middle of 60 by 60, close to four widgets of the application or to none. The two
/// on the left and above are there before the control, and the others come behind it.
fn among(ui: &mut Ui, others: &[(Vec2, Sense)], presses: &Cell<u32>, taken: &Cell<u32>, hover: &Cell<bool>) {
    let (place, _) = ui.allocate_exact_size(vec2(60.0, 60.0), Sense::empty());
    let other = |ui: &mut Ui, (way, sense): (Vec2, Sense)| {
        // Its edge is 2 from the edge of the control.
        let rect = Rect::from_center_size(place.center() + way * 17.0, vec2(20.0, 20.0));
        let response = ui.interact(rect, Id::unique(("other", way.x as i32, way.y as i32)), sense);
        if response.clicked() || response.drag_started() {
            taken.set(taken.get() + 1);
        }
    };
    let is_before = |way: Vec2| way.x < 0.0 || way.y < 0.0;
    for one in others.iter().filter(|(way, _)| is_before(*way)) {
        other(ui, *one);
    }
    let rect = Rect::from_center_size(place.center(), vec2(10.0, 10.0));
    let press = pressable(ui, Id::unique("small"), rect, PressOptions::new(24.0));
    part(ui, "control", &press.response);
    hover.set(press.states.hover);
    if press.fires {
        presses.set(presses.get() + 1);
    }
    for one in others.iter().filter(|(way, _)| !is_before(*way)) {
        other(ui, *one);
    }
}

const SIDES: [Vec2; 4] = [vec2(-1.0, 0.0), vec2(0.0, -1.0), vec2(1.0, 0.0), vec2(0.0, 1.0)];

#[test]
fn what_belongs_to_a_widget_of_the_application_beside_it_stays_there() {
    let (presses, taken, hover) = (Cell::new(0), Cell::new(0), Cell::new(false));
    // One that is pressed, one that is dragged such as a slider, and one that does both such as a text field.
    for sense in [Sense::click(), Sense::drag(), Sense::click_and_drag()] {
        let others = SIDES.map(|way| (way, sense));
        let mut stage = Stage::open(|ui| among(ui, &others, &presses, &taken, &hover));
        let middle = stage.part("control").center();
        for way in SIDES {
            presses.set(0);
            taken.set(0);
            // Within 12 of the middle, so without the other one it would be a press on the control.
            let at = middle + way * 9.0;
            stage.point(at);
            assert!(!hover.get(), "{sense:?}, at {way}");
            stage.click(at);
            assert_eq!((presses.get(), taken.get()), (0, 1), "{sense:?}, at {way}");
        }
        presses.set(0);
        stage.click(middle + vec2(4.0, 4.0));
        assert_eq!(presses.get(), 1);
    }
}

#[test]
fn where_nothing_is_beside_it_the_press_area_stays_24() {
    let (presses, taken, hover) = (Cell::new(0), Cell::new(0), Cell::new(false));
    let others = [(vec2(-1.0, 0.0), Sense::click())];
    let mut stage = Stage::open(|ui| among(ui, &others, &presses, &taken, &hover));
    let middle = stage.part("control").center();
    // A row around it that can be pressed too, or a list that scrolls, holds it and is not beside it.
    for way in &SIDES[1..] {
        presses.set(0);
        stage.click(middle + *way * 11.0);
        assert_eq!((presses.get(), taken.get()), (1, 0), "at {way}");
    }
}

#[test]
fn a_ground_that_holds_the_control_does_not_make_its_press_area_smaller() {
    let presses = Cell::new(0);
    let mut stage = Stage::open(|ui| {
        let row = Rect::from_min_size(ui.min_rect().min, vec2(200.0, 40.0));
        ui.interact(row, Id::unique("row"), Sense::click_and_drag());
        ui.add_space(15.0);
        ui.horizontal(|ui| {
            ui.add_space(15.0);
            small(ui, Id::unique("small"), &presses);
        });
    });
    let middle = stage.part("control").center();
    for way in SIDES {
        presses.set(0);
        stage.click(middle + way * 11.0);
        assert_eq!(presses.get(), 1, "at {way}");
    }
}

#[test]
fn between_two_small_controls_the_nearer_one_takes_the_press() {
    let presses = [Cell::new(0), Cell::new(0)];
    let mut stage = Stage::open(|ui| {
        ui.horizontal(|ui| {
            ui.spacing_mut().item_spacing.x = 6.0;
            for (index, presses) in presses.iter().enumerate() {
                small(ui, Id::unique(index), presses);
            }
        });
    });
    // From one middle to the other it is 16, and each reaches out by 7 of the 6 between them.
    let left = stage.part("control").center();
    for (away, wanted) in [(7.0, [1, 0]), (9.0, [0, 1])] {
        // It stays so from frame to frame.
        for _ in 0..3 {
            presses.iter().for_each(|presses| presses.set(0));
            stage.click(left + vec2(away, 0.0));
            assert_eq!(
                presses.each_ref().map(Cell::get),
                wanted,
                "{away} from the left one"
            );
            stage.frame(0.0, Vec::new());
        }
    }
}

#[test]
fn a_control_takes_only_the_keys_that_it_names() {
    let presses = Cell::new(0);
    let id = Id::unique("one");
    let mut stage = Stage::open(|ui| {
        let (rect, _) = ui.allocate_exact_size(vec2(30.0, 30.0), Sense::empty());
        let options = PressOptions {
            keys: &[Key::Space],
            ..PressOptions::new(24.0)
        };
        if pressable(ui, id, rect, options).fires {
            presses.set(presses.get() + 1);
        }
    });
    stage.key(Key::Tab);
    assert_eq!(stage.focused(), Some(id));
    stage.key(Key::Enter);
    assert_eq!(presses.get(), 0);
    stage.key(Key::Space);
    assert_eq!(presses.get(), 1);
}

#[test]
fn the_focus_line_has_the_radius_of_its_part_and_4_more() {
    let place = Cell::new(Rect::NOTHING);
    let ring = Colors::LIGHT.ring;
    let stage = Stage::open(|ui| {
        let (rect, response) = ui.allocate_exact_size(vec2(200.0, 100.0), Sense::empty());
        place.set(rect);
        let surface = Surface {
            radius: 8.0,
            ring: Some(ring),
            ring_width: 2.0,
            ring_gap: 2.0,
            ..Surface::default()
        };
        surface.paint(ui, response.id, rect);
    });
    let line = stage.line(color32(ring)).unwrap();
    assert_eq!((line.rect, line.radius), (place.get().expand(4.0), 12.0));
}

#[test]
fn a_finger_that_scrolls_the_page_presses_nothing() {
    let presses = Cell::new(0);
    let looks_pressed = Cell::new(false);
    let mut stage = Stage::open(|ui| {
        looks_pressed.set(false);
        ScrollArea::vertical().max_height(200.0).show(ui, |ui| {
            for index in 0..30 {
                let (rect, _) = ui.allocate_exact_size(vec2(100.0, 40.0), Sense::empty());
                let press = pressable(ui, Id::unique(index), rect, PressOptions::new(24.0));
                part(ui, "control", &press.response);
                presses.set(presses.get() + u32::from(press.fires));
                looks_pressed.set(looks_pressed.get() || press.states.pressed);
            }
        });
    });
    let touch = |phase, pos| Event::Touch {
        device_id: egui::TouchDeviceId(0),
        id: egui::TouchId(0),
        phase,
        pos,
        force: None,
    };
    let down = |at| {
        vec![
            touch(TouchPhase::Start, at),
            Event::PointerMoved(at),
            button(at, true),
        ]
    };
    let up = |at| vec![button(at, false), touch(TouchPhase::End, at), Event::PointerGone];
    let first = stage.part("control");
    let start = first.center() + vec2(0.0, 90.0);
    // egui scrolls with a finger only when it knows that there is a touch screen.
    let beside = start + vec2(400.0, 0.0);
    stage.frame(16.0, down(beside));
    stage.frame(16.0, up(beside));
    stage.rest();

    stage.frame(16.0, down(start));
    assert!(looks_pressed.get());
    let mut finger = start;
    for _ in 0..8 {
        finger.y -= 6.0;
        stage.frame(
            16.0,
            vec![touch(TouchPhase::Move, finger), Event::PointerMoved(finger)],
        );
        // A finger that rests moves a little too. egui takes up to 6 for that, and so does the kit.
        let went = start.y - finger.y;
        assert_eq!(looks_pressed.get(), went <= 6.0, "after {went}");
    }
    stage.frame(16.0, Vec::new());
    // The page goes with the finger, which is still on the same Button when it lets go.
    let scrolled = first.top() - stage.part("control").top();
    assert!((scrolled - 48.0).abs() < 1.0, "{scrolled}");
    stage.frame(16.0, up(finger));
    stage.rest();
    assert_eq!(presses.get(), 0);
    // A finger that stays where it is presses.
    stage.wait(1000.0);
    stage.frame(16.0, down(start));
    stage.wait(100.0);
    stage.frame(16.0, up(start));
    stage.rest();
    assert_eq!(presses.get(), 1);
}

#[test]
fn a_press_ends_with_the_control_that_was_held() {
    // The control goes away while it is held, and comes back under a mouse that was pressed elsewhere.
    let presses = Cell::new(0);
    let is_there = Cell::new(true);
    let mut stage = Stage::open(|ui| {
        if is_there.get() {
            small(ui, Id::unique("small"), &presses);
        }
    });
    let middle = stage.part("control").center();
    stage.press_down(middle);
    is_there.set(false);
    stage.rest();
    stage.let_go(middle);
    let elsewhere = middle + vec2(300.0, 200.0);
    stage.press_down(elsewhere);
    is_there.set(true);
    stage.rest();
    stage.point(middle);
    stage.let_go(middle);
    stage.rest();
    assert_eq!(presses.get(), 0);
}

#[test]
fn a_press_ends_also_when_the_application_has_taken_the_lift_out_of_the_events() {
    let (looks_pressed, takes) = (Cell::new(false), Cell::new(false));
    let mut stage = Stage::open(|ui| {
        if takes.get() {
            ui.input_mut(|input| input.events.clear());
        }
        let (rect, _) = ui.allocate_exact_size(vec2(30.0, 30.0), Sense::empty());
        let press = pressable(ui, Id::unique("one"), rect, PressOptions::new(24.0));
        part(ui, "control", &press.response);
        looks_pressed.set(press.states.pressed);
    });
    let middle = stage.part("control").center();
    stage.press_down(middle);
    assert!(looks_pressed.get());
    takes.set(true);
    stage.let_go(middle);
    assert!(!looks_pressed.get());
}

#[test]
fn a_panel_over_a_held_control_keeps_the_press_from_it() {
    let presses = Cell::new(0);
    let is_covered = Cell::new(false);
    let mut stage = Stage::open(|ui| {
        small(ui, Id::unique("small"), &presses);
        if is_covered.get() {
            egui::Area::new(Id::unique("panel"))
                .fixed_pos(ui.min_rect().min - vec2(50.0, 50.0))
                .show(ui.ctx(), |ui| {
                    ui.allocate_exact_size(vec2(200.0, 200.0), Sense::click());
                });
        }
    });
    let middle = stage.part("control").center();
    // A mouse is still there when it has let go, and a finger is not.
    for gone in [vec![], vec![Event::PointerGone]] {
        is_covered.set(false);
        stage.rest();
        stage.press_down(middle);
        is_covered.set(true);
        stage.rest();
        stage.frame(0.0, [vec![button(middle, false)], gone].concat());
        stage.rest();
        assert_eq!(presses.get(), 0);
    }
}

#[test]
fn what_covers_a_control_keeps_the_press_from_it_also_when_the_pointer_leaves_at_once() {
    let presses = Cell::new(0);
    let is_covered = Cell::new(false);
    for is_panel in [true, false] {
        let mut stage = Stage::open(|ui| {
            small(ui, Id::unique("small"), &presses);
            let cover = Rect::from_min_size(ui.min_rect().min, vec2(30.0, 30.0));
            if is_covered.get() && is_panel {
                egui::Area::new(Id::unique("cover"))
                    .fixed_pos(cover.min)
                    .show(ui.ctx(), |ui| {
                        ui.allocate_exact_size(cover.size(), Sense::empty())
                    });
            } else if is_covered.get() {
                ui.interact(cover, Id::unique("cover"), Sense::click());
            }
        });
        let middle = stage.part("control").center();
        for (covered, wanted) in [(true, 0), (false, 1)] {
            presses.set(0);
            is_covered.set(covered);
            stage.rest();
            let away = Event::PointerMoved(middle + vec2(200.0, 0.0));
            stage.frame(0.0, vec![Event::PointerMoved(middle), button(middle, true), away]);
            is_covered.set(false);
            stage.rest();
            stage.point(middle);
            stage.let_go(middle);
            assert_eq!(
                presses.get(),
                wanted,
                "covered: {covered}, by a panel: {is_panel}"
            );
        }
    }
}

#[test]
fn a_control_in_a_layer_that_is_moved_takes_a_press_where_it_is_seen() {
    let presses = Cell::new(0);
    let mut stage = Stage::open(|ui| {
        let panel = egui::Area::new(Id::unique("panel")).fixed_pos(ui.min_rect().min);
        let panel = panel.show(ui.ctx(), |ui| small(ui, Id::unique("small"), &presses));
        let half = TSTransform::new(vec2(200.0, 100.0), 0.5);
        ui.ctx().set_transform_layer(panel.response.layer_id, half);
    });
    // As the window shows it: 10 by 10 at half of the scale, with 12 on each side of its middle in there.
    let place = stage.part("control");
    assert_eq!(place.size(), vec2(5.0, 5.0));
    for (away, wanted) in [(0.0, 1), (5.5, 1), (6.5, 0)] {
        presses.set(0);
        stage.click(place.center() + vec2(away, 0.0));
        assert_eq!(presses.get(), wanted, "{away} from its middle");
    }
}
