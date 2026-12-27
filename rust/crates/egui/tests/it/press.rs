//! What the shared parts of a control owe to a component that is smaller than its press area, or that
//! stands somewhere else than on a plain page.

use std::cell::Cell;

use egui::emath::TSTransform;
use egui::{Event, Id, Key, Rect, ScrollArea, Sense, TouchPhase, Ui, vec2};
use pickman_egui::Button;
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
    let mut stage = Stage::open(|ui| {
        ScrollArea::vertical().max_height(200.0).show(ui, |ui| {
            for index in 0..30 {
                let answer = Button::new("Save changes").id(Id::unique(index)).show(ui);
                presses.set(presses.get() + u32::from(answer.pressed()));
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
    let mut finger = start;
    for _ in 0..8 {
        finger.y -= 6.0;
        stage.frame(
            16.0,
            vec![touch(TouchPhase::Move, finger), Event::PointerMoved(finger)],
        );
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
