//! Switch: what a case of its contract cannot say.

use std::cell::Cell;

use egui::accesskit::{Invalid, Node, Role, Toggled};
use egui::{Id, Key, Rect, Ui, pos2, vec2};
use pickman_egui::shared::FieldScope;
use pickman_egui::theme::color32;
use pickman_egui::{MotionPreference, Switch, SwitchEvent, Theme};
use pickman_tokens::{Colors, Opacity};

use crate::stage::{Stage, assert_near, assert_same_place, light};

const LIGHT: Colors = Colors::LIGHT;

/// Draws a Switch "Reduce motion" with the value that `checked` holds.
fn show(ui: &mut Ui, checked: &Cell<bool>) {
    let mut value = checked.get();
    Switch::new("Reduce motion", &mut value).show(ui);
    checked.set(value);
}

fn one(checked: &Cell<bool>) -> Stage<'_> {
    Stage::open(move |ui| show(ui, checked))
}

/// How far the thumb is from the start of the track.
fn way(stage: &Stage<'_>) -> f32 {
    let rects = stage.rects();
    let drawn = rects.last().map_or(Rect::NOTHING, |seen| seen.rect);
    assert_near(stage.part("thumb").center().x, drawn.center().x, 0.01);
    drawn.center().x - stage.part("track").left() - 14.0
}

#[test]
fn it_is_48_by_28_with_a_thumb_of_20() {
    for (value, travelled) in [(false, 0.0), (true, 20.0)] {
        let checked = Cell::new(value);
        let stage = one(&checked);
        let (track, thumb) = (stage.part("track"), stage.part("thumb"));
        assert_eq!(track.size(), vec2(48.0, 28.0));
        let start = track.min + vec2(4.0 + travelled, 4.0);
        assert_same_place(thumb, Rect::from_min_size(start, vec2(20.0, 20.0)));
        let seen: Vec<_> = stage
            .rects()
            .iter()
            .map(|seen| (seen.rect, seen.radius))
            .collect();
        assert!(
            seen.contains(&(track, 14.0)) && seen.contains(&(thumb, 10.0)),
            "{seen:?}"
        );
    }
}

#[test]
fn its_colours_are_there_200_ms_after_it_is_turned_on() {
    let checked = Cell::new(false);
    let mut stage = one(&checked);
    let fills = |stage: &Stage<'_>| -> Vec<_> {
        let rects = stage.rects().into_iter().filter(|seen| seen.line.width == 0.0);
        rects.map(|seen| seen.fill).collect()
    };
    assert_eq!(fills(&stage), [LIGHT.outline, LIGHT.background].map(color32));
    assert_eq!(stage.line(color32(LIGHT.primary_outline)), None);
    let track = stage.part("track");
    stage.click(track.center());
    stage.wait(100.0);
    // `standard` is at 0.775561 after half of its duration, on the way from 0x7e to 0x17.
    let halfway = 126.0 - 0.775_561 * 103.0;
    assert_near(f32::from(stage.fill().fill.r()), halfway, 1.0);
    stage.wait(100.0);
    assert_eq!(fills(&stage), [LIGHT.primary_fill, LIGHT.primary_on].map(color32));
    let line = stage.line(color32(LIGHT.primary_outline)).unwrap();
    assert_eq!((line.rect, line.line.width), (track, 1.0));
}

#[test]
fn the_thumb_travels_20_on_its_own_spring() {
    let checked = Cell::new(false);
    let mut stage = one(&checked);
    let middle = stage.part("track").center();
    stage.click(middle);
    assert_eq!(way(&stage), 0.0);
    // Its spring is at 0.491674 after 100 ms and at 1.042263 after 300 ms.
    stage.wait(100.0);
    assert_near(way(&stage), 20.0 * 0.491_674, 0.01);
    stage.wait(200.0);
    assert_near(way(&stage), 20.0 * 1.042_263, 0.01);
    stage.wait(1000.0);
    assert_near(way(&stage), 20.0, 0.001);
}

#[test]
fn under_reduced_motion_the_thumb_is_there_at_once() {
    let checked = Cell::new(false);
    let theme = Theme {
        motion: MotionPreference::Reduced,
        ..light()
    };
    let mut stage = Stage::with(&theme, |ui| show(ui, &checked));
    let middle = stage.part("track").center();
    stage.click(middle);
    assert_eq!((checked.get(), way(&stage)), (true, 20.0));
}

#[test]
fn pressed_twice_within_50_ms_it_ends_off_and_its_thumb_turns_round_on_its_way() {
    let checked = Cell::new(false);
    let mut stage = one(&checked);
    let middle = stage.part("track").center();
    stage.click(middle);
    assert!(checked.get());
    let mut ways = Vec::new();
    let mut go = |stage: &mut Stage<'_>, ms: u32| {
        for _ in 0..ms / 5 {
            stage.wait(5.0);
            ways.push(way(stage));
        }
    };
    go(&mut stage, 40);
    stage.click(middle);
    assert!(!checked.get());
    go(&mut stage, 1000);
    let turned = ways.iter().copied().fold(0.0, f32::max);
    // It goes on a little with the speed that it has, and never gets to the other end.
    assert!(turned > ways[7] && turned < 10.0, "it turns round at {turned}");
    let leaps = ways.windows(2).map(|pair| (pair[1] - pair[0]).abs());
    assert!(leaps.fold(0.0, f32::max) < 1.5, "it never leaps: {ways:?}");
    assert_near(way(&stage), 0.0, 0.001);
}

#[test]
fn a_press_makes_only_the_thumb_smaller() {
    let checked = Cell::new(true);
    let mut stage = one(&checked);
    let (track, thumb) = (stage.part("track"), stage.part("thumb"));
    stage.press_down(track.center());
    // `press` is at 0.848546 after 100 ms.
    for (ms, scale) in [(100.0, 1.0 - 0.1 * 0.848_546), (500.0, 0.9)] {
        stage.wait(ms);
        let rects = stage.rects();
        assert_eq!(rects[0].rect, track);
        let small = Rect::from_center_size(thumb.center(), thumb.size() * scale);
        assert_same_place(rects.last().unwrap().rect, small);
    }
}

#[test]
fn tab_reaches_it_and_shows_its_focus_line_and_a_click_does_not() {
    let checked = Cell::new(false);
    let id = Id::unique("reduce");
    let mut stage = Stage::open(|ui| {
        let mut value = checked.get();
        Switch::new("Reduce motion", &mut value).id(id).show(ui);
        checked.set(value);
    });
    let track = stage.part("track");
    stage.click(track.center());
    assert_eq!(stage.focused(), Some(id));
    assert_eq!(stage.line(color32(LIGHT.ring)), None);
    stage.key(Key::Tab);
    assert_eq!(stage.focused(), Some(id));
    let line = stage.line(color32(LIGHT.ring)).unwrap();
    assert_same_place(line.rect, track.expand(4.0));
    assert_eq!((line.line.width, line.radius), (2.0, 18.0));
}

#[test]
fn enter_and_the_arrow_keys_do_nothing() {
    let checked = Cell::new(false);
    let ids = ["left", "middle", "right"].map(Id::unique);
    let mut stage = Stage::open(|ui| {
        ui.horizontal(|ui| {
            for id in ids {
                let mut value = checked.get();
                Switch::new("Reduce motion", &mut value).id(id).show(ui);
                checked.set(value);
            }
        });
    });
    for key in [Key::Enter, Key::ArrowLeft, Key::ArrowRight, Key::Escape] {
        stage.ctx.memory_mut(|memory| memory.request_focus(ids[1]));
        stage.rest();
        stage.key(key);
        assert_eq!((stage.focused(), checked.get()), (Some(ids[1]), false), "{key:?}");
    }
}

#[test]
fn the_answer_says_that_it_has_changed_and_to_what() {
    let checked = Cell::new(false);
    let answers = Cell::new(Vec::new());
    let mut stage = Stage::open(|ui| {
        let mut value = checked.get();
        let answer = Switch::new("Reduce motion", &mut value).show(ui);
        assert_eq!(answer.changed(), answer.response.changed());
        if answer.changed() {
            answers.set([answers.take(), answer.events].concat());
        }
        checked.set(value);
    });
    let middle = stage.part("track").center();
    stage.click(middle);
    stage.click(middle);
    let changes = [true, false].map(SwitchEvent::CheckedChange);
    assert_eq!(answers.take(), changes);
    // What the application sets is no change of the user.
    checked.set(true);
    stage.rest();
    assert!(answers.take().is_empty());
}

fn dimmed(stage: &Stage<'_>) -> f32 {
    f32::from(stage.fill().fill.a()) / 255.0
}

#[test]
fn a_disabled_switch_is_dimmed() {
    let stage = Stage::open(|ui| {
        Switch::new("Reduce motion", &mut true).disabled(true).show(ui);
    });
    assert_near(dimmed(&stage), Opacity::BASE.disabled, 0.005);
    // Half of its colour and half of the page: the track does not shine through it.
    let thumb = stage.rects().last().unwrap().fill;
    let seen = (f32::from(LIGHT.primary_on.r) + f32::from(LIGHT.background.r)) / 2.0;
    assert_eq!(thumb.a(), 255);
    assert_near(f32::from(thumb.r()), seen, 1.0);
}

/// A Switch in a Field, and what a screen reader gets of it.
fn in_field(scope: &FieldScope) -> (Vec<crate::stage::Seen>, Node) {
    let stage = Stage::open(|ui| {
        scope.clone().show(ui, |ui| show(ui, &Cell::new(true)));
    });
    (stage.rects(), stage.node(Role::Switch).clone())
}

#[test]
fn in_a_field_it_keeps_its_label_and_is_announced_with_the_rest() {
    let described = FieldScope {
        label: Some("Motion".into()),
        description: Some("Panels appear in place.".into()),
        required: true,
        ..FieldScope::default()
    };
    let (look, node) = in_field(&described);
    assert_eq!(node.label(), Some("Reduce motion"));
    assert_eq!(node.toggled(), Some(Toggled::True));
    assert_eq!(node.description(), Some("Panels appear in place."));
    assert!(node.is_required());
    assert_eq!(node.invalid(), None);
    assert!(!node.is_disabled());

    // The error takes the place of the description, and changes nothing about the look.
    let wrong = FieldScope {
        error: Some("Turn it on first.".into()),
        ..described
    };
    let (look_of_wrong, node) = in_field(&wrong);
    assert_eq!(node.label(), Some("Reduce motion"));
    assert_eq!(node.description(), Some("Turn it on first."));
    assert_eq!(node.invalid(), Some(Invalid::True));
    assert_eq!(look_of_wrong, look);

    // The Field dims all that stands in it, so the Switch does not.
    let disabled = FieldScope {
        disabled: true,
        ..wrong
    };
    let (look_of_disabled, node) = in_field(&disabled);
    assert!(node.is_disabled());
    assert_eq!(look_of_disabled, look);

    let (look_alone, node) = in_field(&FieldScope::default());
    assert_eq!(look_alone, look);
    assert_eq!((node.description(), node.is_required()), (None, false));
}

#[test]
fn a_disabled_field_turns_it_off_for_the_mouse_and_for_the_keyboard() {
    let checked = Cell::new(false);
    let scope = FieldScope {
        disabled: true,
        ..FieldScope::default()
    };
    let mut stage = Stage::open(|ui| scope.clone().show(ui, |ui| show(ui, &checked)));
    let middle = stage.part("track").center();
    stage.click(middle);
    stage.key(Key::Tab);
    stage.key(Key::Space);
    assert_eq!((checked.get(), stage.focused()), (false, None));
}

#[test]
fn a_switch_in_a_row_leaves_its_neighbours_where_they_are() {
    let checked = Cell::new(false);
    let beside = Cell::new(pos2(0.0, 0.0));
    let mut stage = Stage::open(|ui| {
        ui.horizontal(|ui| {
            show(ui, &checked);
            beside.set(ui.label("Reduce motion").rect.min);
        });
    });
    let (track, rest) = (stage.part("track"), beside.get());
    stage.press_down(track.center());
    for _ in 0..20 {
        stage.wait(16.0);
        assert_eq!((stage.part("track"), beside.get()), (track, rest));
    }
}
