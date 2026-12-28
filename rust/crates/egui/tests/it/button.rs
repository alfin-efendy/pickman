//! Button: what a case of its contract cannot say.

use std::cell::Cell;

use egui::accesskit::{Action, ActionRequest, Invalid, Role, TreeId};
use egui::{Color32, Event, Id, Key, Rect, TouchPhase, Ui, pos2, vec2};
use pickman_egui::shared::FieldScope;
use pickman_egui::theme::color32;
use pickman_egui::{Button, ButtonSize, ButtonVariant, Icon, MotionPreference, Theme};
use pickman_tokens::{Color, Colors, Opacity};

use crate::stage::{Seen, Stage, assert_near, assert_same_place, button, key_event, light};

const LIGHT: Colors = Colors::LIGHT;

fn show(ui: &mut Ui, button: Button<'_>, presses: &Cell<u32>) {
    if button.show(ui).pressed() {
        presses.set(presses.get() + 1);
    }
}

fn save() -> Button<'static> {
    Button::new("Save changes")
}

/// A Button "Save changes" alone, which counts its presses.
fn one(presses: &Cell<u32>) -> Stage<'_> {
    Stage::open(move |ui| show(ui, save(), presses))
}

// What presses it.

#[test]
fn a_mouse_that_lets_go_outside_presses_nothing() {
    let presses = Cell::new(0);
    let mut stage = one(&presses);
    let place = stage.part("control");
    // Far away, and only just outside, where egui itself would still take it.
    for outside in [
        place.right_bottom() + vec2(200.0, 200.0),
        place.right_center() + vec2(2.0, 0.0),
    ] {
        stage.press_down(place.right_center() - vec2(1.0, 0.0));
        stage.point(outside);
        stage.let_go(outside);
        stage.rest();
        assert_eq!(presses.get(), 0, "at {outside}");
    }
}

#[test]
fn a_mouse_that_comes_back_before_it_lets_go_presses() {
    let presses = Cell::new(0);
    let mut stage = one(&presses);
    let middle = stage.part("control").center();
    stage.press_down(middle);
    stage.point(middle + vec2(0.0, 200.0));
    stage.point(middle);
    stage.let_go(middle);
    assert_eq!(presses.get(), 1);
}

#[test]
fn however_long_and_wherever_in_it_the_mouse_is_held_it_presses() {
    let presses = Cell::new(0);
    let mut stage = one(&presses);
    let place = stage.part("control");
    stage.press_down(place.left_center() + vec2(4.0, 0.0));
    stage.wait(3000.0);
    let far = place.right_center() - vec2(4.0, 0.0);
    stage.point(far);
    assert_eq!(presses.get(), 0, "it waits until the mouse lets go");
    stage.let_go(far);
    assert_eq!(presses.get(), 1);
}

#[test]
fn a_click_that_takes_no_longer_than_a_frame_presses_once() {
    let presses = Cell::new(0);
    let mut stage = one(&presses);
    let middle = stage.part("control").center();
    stage.point(middle);
    stage.frame(0.0, vec![button(middle, true), button(middle, false)]);
    stage.rest();
    assert_eq!(presses.get(), 1);
    // The mouse is somewhere else already when the frame is drawn in which it let go.
    stage.press_down(middle);
    let away = Event::PointerMoved(middle + vec2(0.0, 200.0));
    stage.frame(0.0, vec![button(middle, false), away]);
    stage.rest();
    assert_eq!(presses.get(), 2);
}

#[test]
fn a_click_counts_however_its_events_fall_into_frames() {
    let id = Id::unique("save");
    let presses = Cell::new(0);
    // The pointer comes, goes down, lets go and leaves the window.
    for cuts in [&[1, 2, 3][..], &[1, 2], &[1, 3], &[2, 3], &[1], &[2], &[3]] {
        presses.set(0);
        let mut stage = Stage::open(|ui| show(ui, save().id(id), &presses));
        let middle = stage.part("control").center();
        let events = [
            Event::PointerMoved(middle),
            button(middle, true),
            button(middle, false),
            Event::PointerGone,
        ];
        let ends = cuts.iter().copied().chain([events.len()]);
        let mut from = 0;
        for end in ends {
            stage.frame(16.0, events[from..end].to_vec());
            from = end;
        }
        stage.rest();
        assert_eq!((presses.get(), stage.focused()), (1, Some(id)), "cut at {cuts:?}");
    }
}

#[test]
fn a_mouse_that_was_pressed_beside_it_presses_nothing() {
    let presses = Cell::new(0);
    let mut stage = one(&presses);
    let place = stage.part("control");
    // So close to it, egui itself would take it.
    for beside in [60.0, 2.0] {
        stage.press_down(place.right_center() + vec2(beside, 0.0));
        stage.point(place.center());
        stage.let_go(place.center());
        stage.rest();
        assert_eq!(presses.get(), 0, "{beside} beside it");
    }
}

#[test]
fn enter_and_space_press_on_the_way_down_and_once_while_they_are_held() {
    let presses = Cell::new(0);
    let mut stage = one(&presses);
    stage.key(Key::Tab);
    for (before, key) in [(0, Key::Enter), (1, Key::Space)] {
        assert_eq!(presses.get(), before);
        stage.frame(0.0, vec![key_event(key, true, false)]);
        assert_eq!(presses.get(), before + 1, "{key:?} is down");
        stage.frame(500.0, vec![key_event(key, true, true)]);
        stage.frame(0.0, vec![key_event(key, false, false)]);
        stage.rest();
        assert_eq!(presses.get(), before + 1, "{key:?} was held");
    }
}

#[test]
fn a_shortcut_presses_nothing() {
    let presses = Cell::new(0);
    let mut stage = one(&presses);
    stage.key(Key::Tab);
    let modifiers = egui::Modifiers::COMMAND;
    let shortcut = Event::Key {
        key: Key::Enter,
        physical_key: None,
        pressed: true,
        repeat: false,
        modifiers,
    };
    stage.frame(0.0, vec![Event::ModifiersChanged(modifiers), shortcut]);
    stage.rest();
    assert_eq!(presses.get(), 0);
}

#[test]
fn a_key_that_brings_the_focus_does_not_press_as_well() {
    // As when Enter closes a panel, and the focus goes back to what has opened it.
    let presses = Cell::new(0);
    let opener = Id::unique("opener");
    let mut stage = Stage::open(|ui| {
        if ui.input(|input| input.key_pressed(Key::Enter)) {
            ui.memory_mut(|memory| memory.request_focus(opener));
        }
        show(ui, save().id(opener), &presses);
    });
    stage.key(Key::Enter);
    assert_eq!(stage.focused(), Some(opener));
    assert_eq!(presses.get(), 0);
}

#[test]
fn a_screen_reader_can_press_it() {
    let presses = Cell::new(0);
    let id = Id::unique("save");
    let mut stage = Stage::open(|ui| show(ui, save().id(id), &presses));
    let request = ActionRequest {
        action: Action::Click,
        target_tree: TreeId::ROOT,
        target_node: id.accesskit_id(),
        data: None,
    };
    stage.frame(0.0, vec![Event::AccessKitActionRequest(request)]);
    assert_eq!(presses.get(), 1);
}

// The keyboard.

#[test]
fn tab_reaches_a_button_and_skips_a_disabled_one() {
    let ids = ["first", "disabled", "last"].map(Id::unique);
    let mut stage = Stage::open(|ui| {
        for id in ids {
            save().id(id).disabled(id == ids[1]).show(ui);
        }
    });
    stage.key(Key::Tab);
    assert_eq!(stage.focused(), Some(ids[0]));
    stage.key(Key::Tab);
    assert_eq!(stage.focused(), Some(ids[2]));
}

/// Nine Buttons in three rows, so that the one in the middle has a neighbour on every side.
fn nine<'a>(ids: &'a [Id], presses: &'a Cell<u32>) -> Stage<'a> {
    Stage::open(move |ui| {
        egui::Grid::new("nine").show(ui, |ui| {
            for row in ids.chunks(3) {
                for id in row {
                    show(ui, save().id(*id), presses);
                }
                ui.end_row();
            }
        });
    })
}

#[test]
fn the_arrow_keys_and_escape_do_nothing() {
    let presses = Cell::new(0);
    let ids: Vec<_> = (0..9).map(Id::unique).collect();
    let mut stage = nine(&ids, &presses);
    for key in [
        Key::ArrowLeft,
        Key::ArrowRight,
        Key::ArrowUp,
        Key::ArrowDown,
        Key::Escape,
    ] {
        stage.ctx.memory_mut(|memory| memory.request_focus(ids[4]));
        stage.rest();
        stage.key(key);
        assert_eq!(stage.focused(), Some(ids[4]), "{key:?}");
    }
    assert_eq!(presses.get(), 0);
}

#[test]
fn an_arrow_key_right_behind_the_tab_that_brought_the_focus_does_nothing() {
    let presses = Cell::new(0);
    let ids: Vec<_> = (0..9).map(Id::unique).collect();
    let mut stage = nine(&ids, &presses);
    stage.ctx.memory_mut(|memory| memory.request_focus(ids[3]));
    stage.rest();
    stage.frame(0.0, vec![key_event(Key::Tab, true, false)]);
    while stage.focused() != Some(ids[4]) {
        stage.frame(0.0, Vec::new());
    }
    stage.frame(0.0, vec![key_event(Key::ArrowRight, true, false)]);
    stage.rest();
    assert_eq!(stage.focused(), Some(ids[4]));
}

// The focus line.

fn focus_line(stage: &Stage<'_>) -> Option<Seen> {
    // Nothing else on the page has this colour.
    stage.line(color32(LIGHT.ring))
}

#[test]
fn tab_shows_the_focus_line_2_wide_and_2_outside_the_edge() {
    let presses = Cell::new(0);
    let mut stage = one(&presses);
    assert_eq!(focus_line(&stage), None);
    stage.key(Key::Tab);
    let (part, line) = (stage.fill(), focus_line(&stage).unwrap());
    assert_eq!(line.line.width, 2.0);
    // Its line lies inside its rectangle, so 2 of the 4 are the gap.
    assert_same_place(line.rect, part.rect.expand(4.0));
    assert_eq!((part.radius, line.radius), (20.0, 24.0));
}

#[test]
fn a_click_gives_the_focus_and_shows_no_focus_line() {
    let presses = Cell::new(0);
    let id = Id::unique("save");
    let mut stage = Stage::open(|ui| show(ui, save().id(id), &presses));
    let middle = stage.part("control").center();
    stage.click(middle);
    assert_eq!((presses.get(), stage.focused()), (1, Some(id)));
    assert_eq!(focus_line(&stage), None);
    // A key presses it now, but its focus still came from the mouse.
    stage.key(Key::Enter);
    assert_eq!((presses.get(), focus_line(&stage)), (2, None));
    // The keyboard brings the focus anew, and a click takes the line away again.
    stage.key(Key::Tab);
    assert!(focus_line(&stage).is_some());
    stage.click(middle);
    assert_eq!((stage.focused(), focus_line(&stage)), (Some(id), None));
}

#[test]
fn a_focus_that_the_application_gives_shows_the_line_behind_a_key_and_not_behind_a_click() {
    let id = Id::unique("save");
    let gives = Cell::new(false);
    let mut stage = Stage::open(|ui| {
        if gives.take() {
            ui.memory_mut(|memory| memory.request_focus(id));
        }
        save().id(id).show(ui);
    });
    let given = |stage: &mut Stage<'_>| {
        stage.ctx.memory_mut(|memory| memory.surrender_focus(id));
        stage.rest();
        gives.set(true);
        stage.rest();
        assert_eq!(stage.focused(), Some(id));
        focus_line(stage).is_some()
    };
    // Also behind the very first thing that the user does.
    stage.click(pos2(600.0, 400.0));
    assert!(!given(&mut stage));
    stage.key(Key::Enter);
    assert!(given(&mut stage));
    stage.click(pos2(600.0, 400.0));
    assert!(!given(&mut stage));
}

#[test]
fn the_first_control_that_comes_with_a_click_and_gets_the_focus_shows_no_line() {
    // Such as "Cancel" in a Dialog, on a page that has nothing else of the kit.
    let id = Id::unique("cancel");
    for (by_click, wanted) in [(true, false), (false, true)] {
        let is_open = Cell::new(false);
        let mut stage = Stage::open(|ui| {
            if is_open.get() {
                if ui.memory(|memory| memory.focused().is_none()) {
                    ui.memory_mut(|memory| memory.request_focus(id));
                }
                Button::new("Cancel").id(id).show(ui);
            }
        });
        if by_click {
            stage.click(pos2(600.0, 400.0));
        } else {
            stage.key(Key::Enter);
        }
        is_open.set(true);
        stage.rest();
        assert_eq!(stage.focused(), Some(id));
        assert_eq!(focus_line(&stage).is_some(), wanted, "by a click: {by_click}");
    }
}

#[test]
fn the_focus_line_is_as_before_when_the_user_comes_back_from_another_window() {
    let presses = Cell::new(0);
    let id = Id::unique("save");
    let mut stage = Stage::open(|ui| show(ui, save().id(id), &presses));
    let middle = stage.part("control").center();
    let goes_and_comes = |stage: &mut Stage<'_>| {
        // With Alt+Tab, whose Tab this window may still get.
        let tab = Event::Key {
            key: Key::Tab,
            physical_key: None,
            pressed: true,
            repeat: false,
            modifiers: egui::Modifiers::ALT,
        };
        stage.frame(0.0, vec![tab]);
        stage.activate(false);
        stage.activate(true);
        assert_eq!(stage.focused(), Some(id));
        focus_line(stage).is_some()
    };
    stage.click(middle);
    assert!(!goes_and_comes(&mut stage));
    stage.key(Key::Tab);
    assert!(goes_and_comes(&mut stage));
}

#[test]
fn where_the_focus_came_from_is_forgotten_while_there_is_no_control() {
    let id = Id::unique("save");
    let is_there = Cell::new(true);
    let mut stage = Stage::open(|ui| {
        if is_there.get() {
            save().id(id).show(ui);
        }
    });
    let middle = stage.part("control").center();
    stage.click(middle);
    is_there.set(false);
    stage.rest();
    stage.key(Key::Enter);
    is_there.set(true);
    stage.ctx.memory_mut(|memory| memory.request_focus(id));
    stage.rest();
    assert_eq!(stage.focused(), Some(id));
    assert!(focus_line(&stage).is_some());
}

#[test]
fn a_page_scrolls_to_the_button_that_the_keyboard_reaches() {
    let view = Cell::new(Rect::NOTHING);
    let mut stage = Stage::open(|ui| {
        // egui leaves the spacing of the page free beside what it scrolls to.
        ui.spacing_mut().item_spacing.y = 0.0;
        let area = egui::ScrollArea::vertical().max_height(200.0).show(ui, |ui| {
            for _ in 0..30 {
                save().show(ui);
            }
        });
        view.set(area.inner_rect);
    });
    for _ in 0..12 {
        stage.key(Key::Tab);
    }
    let (view, line) = (view.get(), focus_line(&stage).unwrap());
    let seen = view.y_range().expand(0.01);
    assert!(
        seen.contains(line.rect.top()) && seen.contains(line.rect.bottom()),
        "{} in {view}",
        line.rect
    );
}

// Hover and pressed.

#[test]
fn the_fill_follows_the_mouse_in_160_ms() {
    let presses = Cell::new(0);
    let mut stage = one(&presses);
    let middle = stage.part("control").center();
    stage.point(stage.part("control").right_center() + vec2(2.0, 0.0));
    stage.wait(200.0);
    assert_eq!(stage.fill().fill, color32(LIGHT.primary_fill), "just beside it");
    stage.point(middle);
    stage.wait(80.0);
    // `standard` is at 0.775561 after half of its duration, on the way from 0x17 to 0x2e.
    let halfway = 23.0 + 0.775_561 * 23.0;
    assert_near(f32::from(stage.fill().fill.r()), halfway, 1.0);
    stage.wait(80.0);
    assert_eq!(stage.fill().fill, color32(LIGHT.primary_hover));

    stage.press_down(middle);
    stage.wait(200.0);
    assert_eq!(stage.fill().fill, color32(LIGHT.primary_pressed));
    // The pressed look ends when the mouse leaves, and comes back with it.
    stage.point(middle + vec2(0.0, 200.0));
    stage.wait(200.0);
    assert_eq!(stage.fill().fill, color32(LIGHT.primary_fill));
    stage.point(middle);
    stage.wait(200.0);
    assert_eq!(stage.fill().fill, color32(LIGHT.primary_pressed));
}

/// The fill and the colour of the label.
type Colored = (Option<Color>, Color);

/// Looks at a Button of this variant at rest, under the mouse and pressed.
#[track_caller]
fn assert_colors(variant: ButtonVariant, states: [Colored; 3], line: Option<Color>) {
    let mut stage = Stage::open(|ui| {
        save().variant(variant).show(ui);
    });
    let middle = stage.part("control").center();
    for (state, (fill, label)) in ["rest", "hover", "pressed"].into_iter().zip(states) {
        match state {
            "hover" => stage.point(middle),
            "pressed" => stage.press_down(middle),
            _ => (),
        }
        stage.wait(300.0);
        let (fills, lines): (Vec<_>, Vec<_>) =
            stage.rects().into_iter().partition(|seen| seen.line.width == 0.0);
        let fills = fills.into_iter().map(|seen| seen.fill);
        let fills: Vec<_> = fills.filter(|fill| *fill != Color32::TRANSPARENT).collect();
        let wanted: Vec<_> = fill.into_iter().map(color32).collect();
        assert_eq!(fills, wanted, "the fill, {state}");
        let lines: Vec<_> = lines
            .iter()
            .map(|seen| (seen.line.width, seen.line.color))
            .collect();
        let wanted: Vec<_> = line.into_iter().map(|line| (1.0, color32(line))).collect();
        assert_eq!(lines, wanted, "the line, {state}");
        assert_eq!(stage.text().color, color32(label), "the label, {state}");
    }
}

#[test]
fn primary_has_its_colours() {
    let on = LIGHT.primary_on;
    let fills = [LIGHT.primary_fill, LIGHT.primary_hover, LIGHT.primary_pressed];
    let states = fills.map(|fill| (Some(fill), on));
    assert_colors(ButtonVariant::Primary, states, Some(LIGHT.primary_outline));
}

#[test]
fn secondary_has_its_colours() {
    let states = [LIGHT.card, LIGHT.hover, LIGHT.pressed].map(|fill| (Some(fill), LIGHT.foreground));
    assert_colors(ButtonVariant::Secondary, states, Some(LIGHT.border));
}

#[test]
fn outline_has_its_colours() {
    let states = [None, Some(LIGHT.hover), Some(LIGHT.pressed)].map(|fill| (fill, LIGHT.foreground));
    assert_colors(ButtonVariant::Outline, states, Some(LIGHT.border_strong));
}

#[test]
fn ghost_has_its_colours() {
    let states = [
        (None, LIGHT.muted_foreground),
        (Some(LIGHT.hover), LIGHT.foreground),
        (Some(LIGHT.pressed), LIGHT.foreground),
    ];
    assert_colors(ButtonVariant::Ghost, states, None);
}

#[test]
fn destructive_has_its_colours() {
    let (rest, other) = (LIGHT.destructive_tint, LIGHT.destructive_tint_hover);
    let states = [rest, other, other].map(|fill| (Some(fill), LIGHT.destructive_text));
    assert_colors(ButtonVariant::Destructive, states, None);
}

#[test]
fn a_link_has_no_fill_and_is_underlined_under_the_mouse() {
    assert_colors(ButtonVariant::Link, [(None, LIGHT.primary_text); 3], None);
    let mut stage = Stage::open(|ui| {
        save().variant(ButtonVariant::Link).show(ui);
    });
    assert_eq!(stage.underlines(), []);
    let middle = stage.part("control").center();
    stage.point(middle);
    stage.rest();
    let [line] = stage.underlines()[..] else {
        panic!("one line: {:?}", stage.underlines())
    };
    let label = stage.part("label");
    assert_eq!(
        (line.left(), line.right(), line.height()),
        (label.left(), label.right(), 1.0)
    );
    // The letters of 14 have their baseline 15.1 below the top of their line of 20, and Inter wants the line
    // 348 of 2048 below that. The other two toolkits ask the font too.
    assert_near(line.top() - label.top(), 15.1 + 14.0 * 348.0 / 2048.0, 0.5);
}

#[test]
fn a_finger_shows_pressed_and_no_hover() {
    let presses = Cell::new(0);
    let mut stage = one(&presses);
    let middle = stage.part("control").center();
    let touch = |phase| Event::Touch {
        device_id: egui::TouchDeviceId(0),
        id: egui::TouchId(0),
        phase,
        pos: middle,
        force: None,
    };
    // It comes from beside the Button, so that it holds nothing.
    let beside = middle + vec2(0.0, 200.0);
    let down = vec![
        touch(TouchPhase::Start),
        Event::PointerMoved(beside),
        button(beside, true),
    ];
    stage.frame(0.0, down);
    stage.point(middle);
    stage.wait(200.0);
    assert_eq!(stage.fill().fill, color32(LIGHT.primary_fill));
    let up = |at| vec![button(at, false), touch(TouchPhase::End), Event::PointerGone];
    stage.frame(0.0, up(middle));
    stage.rest();

    let down = vec![
        touch(TouchPhase::Start),
        Event::PointerMoved(middle),
        button(middle, true),
    ];
    stage.frame(0.0, down);
    stage.wait(200.0);
    assert_eq!(stage.fill().fill, color32(LIGHT.primary_pressed));
    assert_eq!(presses.get(), 0);
    stage.frame(0.0, up(middle));
    stage.wait(200.0);
    assert_eq!(stage.fill().fill, color32(LIGHT.primary_fill));
    assert_eq!(presses.get(), 1);
}

#[test]
fn a_button_that_loads_shows_hover_and_never_pressed() {
    let mut stage = Stage::open(|ui| {
        save().loading(true).show(ui);
    });
    let place = stage.part("control");
    let assert_seen = |stage: &Stage<'_>, fill: Color| {
        assert_eq!((stage.fill().rect, stage.fill().fill), (place, color32(fill)));
    };
    stage.press_down(place.center());
    // Also when egui does not take it for a click any more.
    for ms in [200.0, 2000.0] {
        stage.wait(ms);
        assert_seen(&stage, LIGHT.primary_hover);
    }
    stage.let_go(place.center());
    stage.frame(0.0, vec![Event::PointerGone]);
    stage.wait(200.0);
    assert_seen(&stage, LIGHT.primary_fill);
    let touch = Event::Touch {
        device_id: egui::TouchDeviceId(0),
        id: egui::TouchId(0),
        phase: TouchPhase::Start,
        pos: place.center(),
        force: None,
    };
    stage.frame(0.0, vec![touch, button(place.center(), true)]);
    stage.wait(200.0);
    assert_seen(&stage, LIGHT.primary_fill);
}

#[test]
fn a_pressed_button_shrinks_as_a_whole_and_keeps_its_room() {
    let below = Cell::new(Rect::NOTHING);
    let mut stage = Stage::open(|ui| {
        save().variant(ButtonVariant::Outline).show(ui);
        below.set(ui.label("below").rect);
    });
    let middle = stage.part("control").center();
    stage.point(middle);
    stage.wait(300.0);
    let of = |stage: &Stage<'_>| {
        let line = stage.line(color32(LIGHT.border_strong)).unwrap();
        [stage.fill().rect, line.rect, stage.texts()[0].rect]
    };
    let (control, rest, beneath) = (stage.part("control"), of(&stage), below.get());
    assert_same_place(rest[0], control);

    let assert_scale = |stage: &Stage<'_>, scale: f32| {
        for (now, rest) in of(stage).into_iter().zip(rest) {
            // All of it goes to the middle of the Button, and not each piece to its own.
            let corner = |at: egui::Pos2| middle + (at - middle) * scale;
            assert_same_place(now, Rect::from_min_max(corner(rest.min), corner(rest.max)));
        }
        assert_eq!((stage.part("control"), below.get()), (control, beneath));
    };
    stage.press_down(middle);
    // `press` is at 0.45708 after 50 ms.
    stage.wait(50.0);
    assert_scale(&stage, 1.0 - 0.03 * 0.457_08);
    stage.wait(500.0);
    assert_scale(&stage, 0.97);
    stage.let_go(middle);
    stage.wait(500.0);
    assert_scale(&stage, 1.0);
}

#[test]
fn under_reduced_motion_it_is_small_at_once() {
    let theme = Theme {
        motion: MotionPreference::Reduced,
        ..light()
    };
    let mut stage = Stage::with(&theme, |ui| {
        save().show(ui);
    });
    let control = stage.part("control");
    stage.press_down(control.center());
    stage.frame(16.0, Vec::new());
    let small = Rect::from_center_size(control.center(), control.size() * 0.97);
    assert_same_place(stage.fill().rect, small);
}

// Loading.

#[test]
fn the_spinner_grows_from_nothing_and_the_label_moves_with_it() {
    let presses = Cell::new(0);
    let loading = Cell::new(false);
    let id = Id::unique("save");
    let mut stage = Stage::open(|ui| show(ui, save().id(id).loading(loading.get()), &presses));
    stage.key(Key::Tab);
    let (control, label) = (stage.part("control"), stage.part("label"));
    assert_eq!(stage.maybe("spinner"), None);
    assert!(!stage.node(Role::Button).is_busy());

    loading.set(true);
    stage.frame(0.0, Vec::new());
    // What it has taken at a share of its way, of its own 16 and of the gap of 8.
    let assert_share = |stage: &Stage<'_>, share: f32| {
        let taken = 24.0 * share;
        assert_near(stage.part("control").width(), control.width() + taken, 0.05);
        assert_near(stage.part("label").left(), label.left() + taken, 0.05);
        assert_near(stage.part("label").width(), label.width(), 0.05);
        assert_near(stage.part("spinner").left(), label.left(), 0.05);
        assert_near(stage.part("spinner").width(), 16.0 * share, 0.05);
    };
    // `swap` is at 0.437866 after 50 ms.
    stage.wait(50.0);
    assert_share(&stage, 0.437_866);
    stage.wait(1000.0);
    assert_share(&stage, 1.0);
    assert!(stage.node(Role::Button).is_busy());
    assert_eq!(stage.focused(), Some(id), "it keeps the focus");

    let middle = stage.part("control").center();
    stage.click(middle);
    stage.key(Key::Enter);
    assert_eq!((presses.get(), stage.focused()), (0, Some(id)));

    loading.set(false);
    stage.wait(1000.0);
    assert_eq!(stage.maybe("spinner"), None);
    assert_same_place(stage.part("label"), label);
    assert!(!stage.node(Role::Button).is_busy());
}

#[test]
fn the_ring_of_the_spinner_grows_from_seven_tenths() {
    let loading = Cell::new(false);
    let mut stage = Stage::open(|ui| {
        save().loading(loading.get()).show(ui);
    });
    loading.set(true);
    stage.frame(0.0, Vec::new());
    stage.wait(50.0);
    // The middle of its line is 1 inside its edge.
    let radius = |scale: f32| 16.0 * scale / 2.0 - 1.0;
    assert_near(stage.ring_radius(), radius(0.7 + 0.3 * 0.437_866), 0.05);
    stage.wait(1000.0);
    assert_near(stage.ring_radius(), radius(1.0), 0.05);
}

#[test]
fn in_an_icon_size_the_spinner_takes_the_place_of_the_icon() {
    let loading = Cell::new(false);
    let mut stage = Stage::open(|ui| {
        let eye = Button::new("Show key").size(ButtonSize::IconSm).icon(Icon::Eye);
        eye.loading(loading.get()).show(ui);
    });
    let (control, icon) = (stage.part("control"), stage.part("icon"));
    assert_eq!(control.size(), vec2(32.0, 32.0));
    assert_same_place(icon, Rect::from_center_size(control.center(), vec2(16.0, 16.0)));
    assert!(stage.texts().is_empty(), "its label is only announced");
    loading.set(true);
    stage.wait(1000.0);
    assert_eq!(stage.part("control"), control);
    assert_same_place(stage.part("spinner"), icon);
    assert_eq!(stage.maybe("icon"), None);
}

#[test]
fn the_spinner_stands_before_the_icon_and_nothing_stands_behind_the_icon_of_an_icon_size() {
    let loading = Stage::open(|ui| {
        let button = save().icon(Icon::Check).loading(true);
        button.show(ui);
    });
    let [spinner, icon, label] = ["spinner", "icon", "label"].map(|name| loading.part(name));
    assert_near(spinner.left(), loading.part("control").left() + 20.0, 0.05);
    assert_near(icon.left(), spinner.right() + 8.0, 0.05);
    assert_near(label.left(), icon.right() + 8.0, 0.05);

    let small = Stage::open(|ui| {
        let more = Button::new("More").size(ButtonSize::Icon).icon(Icon::More);
        more.icon_end(Icon::Chevron).show(ui);
    });
    assert_eq!(small.pictures().len(), 1);
    assert_eq!(small.part("control").size(), vec2(40.0, 40.0));
}

// What stands in it.

#[test]
fn icons_stand_around_the_label_in_its_colour_and_its_gap() {
    let stage = Stage::open(|ui| {
        let button = save().variant(ButtonVariant::Destructive);
        button.icon(Icon::Trash).icon_end(Icon::Chevron).show(ui);
    });
    let (control, label) = (stage.part("control"), stage.part("label"));
    let top = control.center().y - 8.0;
    let place = |left: f32| Rect::from_min_size(pos2(left, top), vec2(16.0, 16.0));
    let wanted = [place(control.left() + 20.0), place(control.right() - 36.0)];
    let pictures = stage.pictures();
    assert_eq!(pictures.len(), 2, "{pictures:?}");
    for ((icon, color), wanted) in pictures.into_iter().zip(wanted) {
        // An icon stands on whole pixels.
        assert!((icon.min - wanted.min).length() < 1.0, "{icon} against {wanted}");
        assert_eq!(icon.size(), wanted.size());
        assert_eq!(color, color32(LIGHT.destructive_text));
    }
    assert_near(label.left(), wanted[0].right() + 8.0, 0.05);
    assert_near(label.right(), wanted[1].left() - 8.0, 0.05);
}

#[test]
fn an_icon_of_the_application_gets_its_place_and_the_colour_of_the_label() {
    let drawn = Cell::new((Rect::NOTHING, Color32::TRANSPARENT));
    let stage = Stage::open(|ui| {
        let own = |_: &mut Ui, place: Rect, color: Color32| drawn.set((place, color));
        save().size(ButtonSize::Sm).icon(own).show(ui);
    });
    let icon = stage.part("icon");
    assert_eq!(icon.size(), vec2(14.0, 14.0));
    assert_eq!(drawn.get(), (icon, color32(LIGHT.primary_on)));
}

#[test]
fn every_size_has_its_height_and_its_padding() {
    for (size, height, padding) in [
        (ButtonSize::Sm, 32.0, 12.0),
        (ButtonSize::Md, 40.0, 20.0),
        (ButtonSize::Lg, 48.0, 24.0),
    ] {
        let stage = Stage::open(|ui| {
            save().size(size).show(ui);
        });
        let (control, label) = (stage.part("control"), stage.part("label"));
        assert_eq!(control.height(), height, "{size:?}");
        assert_near(label.left() - control.left(), padding, 0.05);
        assert_near(control.right() - label.right(), padding, 0.05);
        assert_near(label.center().y, control.center().y, 0.05);
    }
}

#[test]
fn an_icon_behind_a_cut_label_stands_at_the_end() {
    let mut stage = Stage::open(|ui| {
        ui.set_max_width(200.0);
        Button::new("Save changes and run the tests of every project")
            .icon_end(Icon::Chevron)
            .show(ui);
    });
    stage.rest();
    let (control, label, icon) = (stage.part("control"), stage.part("label"), stage.part("icon"));
    assert_eq!(control.width(), 200.0);
    assert_eq!(
        (label.left(), icon.right()),
        (control.left() + 20.0, control.right() - 20.0)
    );
    assert_eq!(icon.left() - label.right(), 8.0);
}

#[test]
fn a_label_that_is_too_long_ends_with_an_ellipsis_and_is_announced_whole() {
    let label = "Save changes and run the tests of every project on this device";
    let width = Cell::new(200.0);
    let mut stage = Stage::open(|ui| {
        ui.set_max_width(width.get());
        Button::new(label).icon(Icon::Check).show(ui);
    });
    let (control, text) = (stage.part("control"), stage.text());
    assert!(text.is_cut);
    assert_eq!(control.width(), 200.0, "as wide as its room");
    let inside = control.shrink2(vec2(20.0, 0.0)).expand(0.05);
    assert!(inside.contains_rect(text.rect), "{} in {inside}", text.rect);
    assert_eq!(stage.node(Role::Button).label(), Some(label));

    width.set(600.0);
    stage.rest();
    assert!(!stage.text().is_cut);
    assert!(
        stage.part("control").width() < 600.0,
        "it is as wide as its content"
    );
}

// Disabled, and what is around it.

fn opacity(stage: &Stage<'_>) -> f32 {
    f32::from(stage.fill().fill.a()) / 255.0
}

#[test]
fn a_disabled_button_is_dimmed_once() {
    let plain = Stage::open(|ui| {
        save().disabled(true).show(ui);
    });
    assert_near(opacity(&plain), Opacity::BASE.disabled, 0.005);
    assert!(plain.node(Role::Button).is_disabled());
    // Where the application disables a piece of the window, egui dims all that stands in it.
    let in_disabled = Stage::open(|ui| {
        ui.add_enabled_ui(false, |ui| save().disabled(true).show(ui));
    });
    let of_egui = in_disabled.ctx.global_style().visuals.disabled_alpha();
    assert_near(opacity(&in_disabled), of_egui, 0.005);
    assert!(in_disabled.node(Role::Button).is_disabled());
}

#[test]
fn a_disabled_button_is_seen_through_as_one_piece() {
    // Half of each colour and half of the page, as where the whole is drawn first and made see-through then.
    // The fill does not shine through the line and the label.
    let page = f32::from(LIGHT.background.r);
    let half_of = |color: Color| (f32::from(color.r) + page) / 2.0;
    let primary = Stage::open(|ui| {
        save().disabled(true).show(ui);
    });
    let line = primary.rects().last().unwrap().line;
    assert_eq!((line.width, line.color.a()), (1.0, 255));
    assert_near(f32::from(line.color.r()), half_of(LIGHT.primary_outline), 1.0);
    let label = primary.text().color;
    assert_eq!(label.a(), 255);
    assert_near(f32::from(label.r()), half_of(LIGHT.primary_on), 1.0);
    // Without a fill, the page itself shines through.
    let outline = Stage::open(|ui| {
        save().variant(ButtonVariant::Outline).disabled(true).show(ui);
    });
    assert_near(f32::from(outline.text().color.a()), 127.5, 1.0);
    let line = outline.rects().last().unwrap().line;
    assert_near(
        f32::from(line.color.a()),
        f32::from(LIGHT.border_strong.a) / 2.0,
        1.0,
    );
}

#[test]
fn an_icon_of_the_application_is_dimmed_in_whatever_colour_it_has() {
    let violet = Color32::from_rgb(0x7c, 0x4d, 0xff);
    let stage = Stage::open(|ui| {
        let own = move |ui: &mut Ui, place: Rect, _: Color32| {
            ui.painter().rect_filled(place, 0.0, violet);
        };
        save().icon(own).disabled(true).show(ui);
    });
    let icon = stage.part("icon");
    let icon = stage.rects().into_iter().find(|seen| seen.rect == icon).unwrap();
    assert_near(f32::from(icon.fill.a()), 127.5, 1.0);
}

#[test]
fn in_a_disabled_field_it_does_nothing_and_leaves_the_dimming_to_the_field() {
    let presses = Cell::new(0);
    let scope = FieldScope {
        label: Some("Sessions".into()),
        description: Some("Cannot be undone.".into()),
        disabled: true,
        ..FieldScope::default()
    };
    let mut stage = Stage::open(|ui| scope.clone().show(ui, |ui| show(ui, save(), &presses)));
    let middle = stage.part("control").center();
    stage.click(middle);
    stage.key(Key::Tab);
    assert_eq!((presses.get(), stage.focused()), (0, None));
    assert_eq!(opacity(&stage), 1.0);
    let node = stage.node(Role::Button);
    assert!(node.is_disabled());
    // Its name has to hold the text that it shows.
    assert_eq!(node.label(), Some("Save changes"));
    assert_eq!(node.description(), Some("Cannot be undone."));
}

#[test]
fn in_a_field_with_an_error_it_keeps_its_name_and_is_announced_as_invalid() {
    let scope = FieldScope {
        label: Some("Sessions".into()),
        description: Some("Cannot be undone.".into()),
        error: Some("Choose a session first.".into()),
        ..FieldScope::default()
    };
    let stage = Stage::open(|ui| {
        scope.clone().show(ui, |ui| save().show(ui));
    });
    let node = stage.node(Role::Button);
    assert_eq!(node.label(), Some("Save changes"));
    assert_eq!(node.description(), Some("Choose a session first."));
    assert_eq!(node.invalid(), Some(Invalid::True));
}

#[test]
fn at_rest_it_asks_for_no_frame() {
    let presses = Cell::new(0);
    let mut stage = one(&presses);
    stage.wait(300.0);
    assert!(stage.is_at_rest());
    let middle = stage.part("control").center();
    stage.point(middle);
    stage.wait(1000.0);
    assert!(stage.is_at_rest(), "under the mouse too");
}

#[test]
fn a_new_accent_is_there_at_once() {
    let presses = Cell::new(0);
    let mut stage = one(&presses);
    let violet = Color::new(0x7c, 0x4d, 0xff, 0xff);
    let theme = Theme {
        primary: violet.into(),
        ..light()
    };
    theme.apply(&stage.ctx);
    stage.frame(0.0, Vec::new());
    assert_eq!(stage.fill().fill, color32(violet));
}
