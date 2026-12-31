//! A panel that is open from its first moment on the page stands there at once. It does not move, takes no focus and
//! tells nothing (P23). From then on it is a panel like any other.

use std::cell::{Cell, RefCell};

use egui::accesskit::{Action, ActionRequest, Role, TreeId};
use egui::{Event, Id, Key, Pos2, Rect, Ui, UiBuilder, pos2, vec2};
use pickman_egui::shared::{panel_stack, use_as};
use pickman_egui::theme::color32;
use pickman_egui::{
    Button, ButtonSize, Input, InputEvent, MotionPreference, Popover, PopoverEvent, PopoverSide, Theme,
};
use pickman_tokens::Colors;

use crate::stage::{Seen, Stage, assert_same_place, button, key_event, light};

/// Beside every control and every panel.
const NOWHERE: Pos2 = pos2(120.0, 550.0);

/// How often egui may draw a frame.
const PASSES: [usize; 2] = [1, 2];

/// A Popover of an application that opens it before anybody sees it.
struct One {
    name: &'static str,
    at: Pos2,
    side: PopoverSide,
    controls: &'static [&'static str],
    open: Cell<bool>,
    disabled: Cell<bool>,
    events: RefCell<Vec<bool>>,
}

impl One {
    fn new(name: &'static str, at: Pos2, controls: &'static [&'static str]) -> Self {
        Self {
            name,
            at,
            side: PopoverSide::Bottom,
            controls,
            open: Cell::new(true),
            disabled: Cell::new(false),
            events: RefCell::default(),
        }
    }

    fn show(&self, ui: &mut Ui, more: impl FnOnce(&mut Ui)) {
        let place = UiBuilder::new().max_rect(Rect::from_min_size(self.at, vec2(200.0, 40.0)));
        let mut open = self.open.get();
        let popover = Popover::new(self.name)
            .id(Id::unique(self.name))
            .side(self.side)
            .open(&mut open)
            .trigger(|ui| small(ui, self.name, self.disabled.get()));
        let content = |ui: &mut Ui| {
            ui.allocate_space(vec2(120.0, 10.0));
            self.controls.iter().for_each(|name| small(ui, name, false));
            more(ui);
        };
        let answer = ui.scope_builder(place, |ui| popover.show(ui, content));
        self.open.set(open);
        let events = answer.inner.events.into_iter();
        let events = events.map(|PopoverEvent::OpenChange(to)| to);
        self.events.borrow_mut().extend(events);
    }

    #[track_caller]
    fn assert(&self, stage: &Stage<'_>, open: bool, events: &[bool], about: &str) {
        assert_eq!(*self.events.borrow(), events, "{}: {about}", self.name);
        assert_eq!(self.open.get(), open, "{}: {about}", self.name);
        assert_eq!(is_shown(stage, self.name), open, "{}: {about}", self.name);
    }
}

fn small(ui: &mut Ui, name: &str, disabled: bool) {
    let button = Button::new(name).size(ButtonSize::Sm).disabled(disabled);
    use_as(ui, name, |ui| button.show(ui));
}

fn small_at(ui: &mut Ui, name: &str, at: Pos2) {
    let place = UiBuilder::new().max_rect(Rect::from_min_size(at, vec2(200.0, 40.0)));
    ui.scope_builder(place, |ui| small(ui, name, false));
}

fn one() -> One {
    One::new("one", pos2(300.0, 200.0), &["first", "second"])
}

fn page(ui: &mut Ui, one: &One) {
    small_at(ui, "before", pos2(100.0, 100.0));
    one.show(ui, |_| ());
    small_at(ui, "after", pos2(600.0, 100.0));
}

/// The very first frame of a window.
fn first_frame<'a>(passes: usize, theme: &Theme, draw: impl FnMut(&mut Ui) + 'a) -> Stage<'a> {
    let mut stage = Stage::unseen(theme, draw);
    stage.draws_at_most(passes);
    stage.frame(0.0, Vec::new());
    stage
}

/// A screen reader finds it, and it stands in the stack.
#[track_caller]
fn is_shown(stage: &Stage<'_>, name: &str) -> bool {
    let nodes = stage.nodes(Role::Dialog).into_iter();
    let is_announced = nodes.filter(|node| node.label() == Some(name)).count() == 1;
    let panels = panel_stack(&stage.ctx).panels.into_iter();
    let is_stacked = panels.filter(|panel| panel.id == Id::unique(name)).count() == 1;
    assert_eq!(is_announced, is_stacked, "{name}: announced, in the stack");
    is_announced
}

/// The fills of the panels as they are seen, from the bottom to the top.
fn panels(stage: &Stage<'_>) -> Vec<Seen> {
    let is_panel = |seen: &Seen| {
        let is_filled = seen.fill.a() > 0 && seen.line.width == 0.0;
        is_filled && seen.rect.height() > 40.0 && seen.radius < seen.rect.height() / 2.0
    };
    stage.rects().into_iter().filter(is_panel).collect()
}

/// What of the panels is seen, to compare one frame with another: where they stand and how much of them is there.
fn looks(stage: &Stage<'_>) -> Vec<(Rect, u8)> {
    let panels = panels(stage).into_iter();
    panels.map(|seen| (seen.rect, seen.fill.a())).collect()
}

fn has_focus_line(stage: &Stage<'_>) -> bool {
    stage.line(color32(Colors::LIGHT.ring)).is_some()
}

#[test]
fn it_stands_there_whole_in_the_very_first_frame_and_nothing_follows() {
    let sides = [
        PopoverSide::Top,
        PopoverSide::Right,
        PopoverSide::Bottom,
        PopoverSide::Left,
    ];
    for passes in PASSES {
        for side in sides {
            let one = One { side, ..one() };
            let mut stage = first_frame(passes, &light(), |ui| page(ui, &one));
            let about = format!("{side:?}, {passes} passes");
            if passes == 1 && matches!(side, PopoverSide::Top | PopoverSide::Left) {
                // Its place hangs on its size, and egui goes by that only in the next frame.
                assert_eq!(looks(&stage), [], "{about}");
                assert_eq!(stage.next_frame(), Some(0.0), "{about}: it asks for that");
                stage.frame(16.0, Vec::new());
            }
            let first = looks(&stage);
            assert_eq!(first.len(), 1, "{about}");
            assert_eq!(first[0].1, 255, "{about}: all of it is there");
            assert_eq!(stage.focus(), None, "{about}");
            for frame in 1..30 {
                stage.frame(16.0, Vec::new());
                assert_eq!(looks(&stage), first, "{about}, frame {frame}");
                assert_eq!(stage.focus(), None, "{about}, frame {frame}");
                assert!(!has_focus_line(&stage), "{about}, frame {frame}");
            }
            assert_same_place(first[0].0, stage.part("panel"));
            assert!(stage.is_at_rest(), "{about}");
            one.assert(&stage, true, &[], &about);
        }
    }
}

#[test]
fn one_that_comes_onto_a_page_later_leaves_the_focus_where_it_is() {
    for passes in PASSES {
        for by_key in [false, true] {
            let (one, is_there) = (one(), Cell::new(false));
            let mut stage = Stage::open(|ui| {
                small_at(ui, "before", pos2(100.0, 100.0));
                if is_there.get() {
                    one.show(ui, |_| ());
                }
            });
            stage.draws_at_most(passes);
            let about = format!("{passes} passes, by a key {by_key}");
            let before = Some("before.control".to_owned());
            if by_key {
                stage.key(Key::Tab);
            } else {
                stage.click(stage.part("before.control").center());
            }
            assert_eq!(stage.focus(), before);
            is_there.set(true);
            stage.frame(16.0, Vec::new());
            let first = looks(&stage);
            assert_eq!(first.len(), 1, "{about}");
            assert_eq!(first[0].1, 255, "{about}");
            for _ in 0..30 {
                stage.frame(16.0, Vec::new());
                assert_eq!(looks(&stage), first, "{about}");
                assert_eq!(stage.focus(), before, "{about}");
            }
            // It closes, and that takes the focus nowhere either.
            stage.key(Key::Escape);
            stage.wait(400.0);
            one.assert(&stage, false, &[false], "Escape");
            assert_eq!(stage.focus(), before, "{about}");
        }
    }
}

#[test]
fn from_then_on_it_closes_as_any_other_and_moves_and_takes_the_focus_when_it_opens_again() {
    type Closes = fn(&One, &mut Stage<'_>);
    let ways: [(&str, Closes, &[bool], Option<&str>); 5] = [
        ("Escape", |_, stage| stage.key(Key::Escape), &[false], None),
        ("beside it", |_, stage| stage.click(NOWHERE), &[false], None),
        (
            "another control",
            |_, stage| stage.click(stage.part("after.control").center()),
            &[false],
            Some("after.control"),
        ),
        (
            "its trigger",
            |_, stage| stage.click(stage.part("one.control").center()),
            &[false],
            Some("one.control"),
        ),
        (
            "the application",
            |one, stage| {
                one.open.set(false);
                stage.rest();
            },
            &[],
            None,
        ),
    ];
    for passes in PASSES {
        for frames in [0, 1, 30] {
            for (name, closes, told, focus) in &ways {
                let one = one();
                let mut stage = first_frame(passes, &light(), |ui| page(ui, &one));
                (0..frames).for_each(|_| stage.frame(16.0, Vec::new()));
                let about = format!("{name}, {frames} frames later, {passes} passes");
                let whole = looks(&stage);
                closes(&one, &mut stage);
                assert_eq!(stage.focus().as_deref(), *focus, "{about}");
                stage.wait(48.0);
                let leaving = looks(&stage);
                assert_eq!(leaving.len(), 1, "{about}: it leaves with its motion");
                assert!(leaving[0].1 < 255 && leaving[0].0 != whole[0].0, "{about}");
                stage.wait(400.0);
                one.assert(&stage, false, told, &about);
                assert!(looks(&stage).is_empty(), "{about}");

                one.open.set(true);
                stage.frame(16.0, Vec::new());
                stage.frame(32.0, Vec::new());
                assert!(looks(&stage)[0].1 < 255, "{about}: it comes with its motion");
                stage.wait(400.0);
                assert_eq!(looks(&stage), whole, "{about}");
                assert_eq!(stage.focus().as_deref(), Some("first.control"), "{about}");
                stage.key(Key::Escape);
                assert_eq!(stage.focus().as_deref(), Some("one.control"), "{about}");
            }
        }
    }
}

#[test]
fn tab_goes_into_it_and_out_of_it_and_so_does_shift_with_tab() {
    for passes in PASSES {
        let one = one();
        let mut stage = first_frame(passes, &light(), |ui| page(ui, &one));
        let mut way = Vec::new();
        for _ in 0..5 {
            stage.key(Key::Tab);
            way.push(stage.focus().unwrap_or_default());
        }
        let wanted = ["before", "one", "first", "second", "after"].map(|name| format!("{name}.control"));
        assert_eq!(way, wanted, "{passes} passes");
        one.assert(&stage, false, &[false], "past its last control");

        let one = self::one();
        let mut stage = first_frame(passes, &light(), |ui| page(ui, &one));
        (0..3).for_each(|_| stage.key(Key::Tab));
        assert_eq!(stage.focus().as_deref(), Some("first.control"));
        stage.tab_back();
        assert_eq!(stage.focus().as_deref(), Some("one.control"));
        one.assert(&stage, false, &[false], "before its first control");
    }
}

#[test]
fn closed_and_opened_again_in_the_first_frames_it_moves_and_takes_the_focus() {
    for passes in PASSES {
        for closed in [1, 2] {
            let one = one();
            let mut stage = first_frame(passes, &light(), |ui| page(ui, &one));
            let whole = looks(&stage);
            one.open.set(false);
            for _ in 0..closed {
                stage.frame(32.0, Vec::new());
                assert_eq!(stage.focus(), None);
            }
            one.open.set(true);
            stage.frame(32.0, Vec::new());
            stage.frame(16.0, Vec::new());
            let about = format!("{closed} frames, {passes} passes");
            assert_eq!(stage.focus().as_deref(), Some("first.control"), "{about}");
            assert!(looks(&stage) != whole, "{about}: it is on its way");
            stage.wait(400.0);
            assert_eq!(looks(&stage), whole);
            one.assert(&stage, true, &[], &about);
        }
        // One that is closed at first opens as always, already in the second frame.
        let one = one();
        one.open.set(false);
        let mut stage = first_frame(passes, &light(), |ui| page(ui, &one));
        one.open.set(true);
        stage.frame(16.0, Vec::new());
        stage.frame(16.0, Vec::new());
        assert!(looks(&stage).iter().all(|(_, alpha)| *alpha < 255));
        assert_eq!(stage.focus().as_deref(), Some("first.control"));
    }
}

/// An application may close it in the frame in which it comes, when egui draws that once more. Then nobody has seen it.
#[test]
fn one_that_closes_before_anybody_has_seen_it_shows_nothing() {
    let one = one();
    let mut stage = Stage::unseen(&light(), |ui| {
        if ui.ctx().current_pass_index() > 0 {
            one.open.set(false);
        }
        page(ui, &one);
        if ui.ctx().current_pass_index() == 0 {
            ui.ctx().request_discard("a test");
        }
    });
    for ms in [0.0, 16.0, 16.0] {
        stage.frame(ms, Vec::new());
        assert_eq!(looks(&stage), []);
        assert_eq!(stage.focus(), None);
    }
    one.assert(&stage, false, &[], "the application did it");
}

#[test]
fn with_a_disabled_trigger_it_stands_there_too_and_closes() {
    for passes in PASSES {
        let one = one();
        one.disabled.set(true);
        let mut stage = first_frame(passes, &light(), |ui| page(ui, &one));
        let whole = looks(&stage);
        assert_eq!(whole.len(), 1);
        assert_eq!(whole[0].1, 255);
        stage.wait(100.0);
        assert_eq!(looks(&stage), whole);
        assert_eq!(stage.focus(), None);
        one.assert(&stage, true, &[], "nothing has happened");
        stage.key(Key::Escape);
        stage.wait(400.0);
        one.assert(&stage, false, &[false], "Escape");
        assert_eq!(stage.focus(), None);
    }
}

#[test]
fn it_is_the_same_under_reduced_motion() {
    let theme = Theme {
        motion: MotionPreference::Reduced,
        ..light()
    };
    for passes in PASSES {
        let one = one();
        let mut stage = first_frame(passes, &theme, |ui| page(ui, &one));
        let whole = looks(&stage);
        assert_eq!(whole.len(), 1);
        assert_eq!(whole[0].1, 255);
        stage.wait(100.0);
        assert_eq!((looks(&stage), stage.focus()), (whole.clone(), None));
        one.open.set(false);
        stage.frame(16.0, Vec::new());
        stage.frame(48.0, Vec::new());
        assert!((1..255).contains(&looks(&stage)[0].1), "its opacity still goes");
    }
}

#[test]
fn of_two_the_later_one_lies_in_front_from_the_first_frame_on() {
    for passes in PASSES {
        let left = One::new("left", pos2(200.0, 200.0), &["in left"]);
        let right = One::new("right", pos2(280.0, 220.0), &["in right"]);
        let mut stage = first_frame(passes, &light(), |ui| {
            left.show(ui, |_| ());
            right.show(ui, |_| ());
        });
        for frame in 0..4 {
            let lefts: Vec<_> = looks(&stage).iter().map(|(rect, _)| rect.left()).collect();
            assert_eq!(lefts, [200.0, 280.0], "{passes} passes, frame {frame}");
            assert_eq!(stage.focus(), None);
            assert!(looks(&stage).iter().all(|(_, alpha)| *alpha == 255));
            stage.frame(16.0, Vec::new());
        }
        stage.key(Key::Escape);
        stage.wait(400.0);
        right.assert(&stage, false, &[false], "the topmost");
        left.assert(&stage, true, &[], "the one below");
        assert_eq!(stage.focus(), None);
        stage.key(Key::Escape);
        stage.wait(400.0);
        left.assert(&stage, false, &[false], "then this one");
    }
}

fn two() -> (One, One) {
    let inner = One {
        side: PopoverSide::Right,
        ..One::new("inner", pos2(330.0, 290.0), &["deep"])
    };
    (One::new("outer", pos2(300.0, 200.0), &["first"]), inner)
}

#[test]
fn an_inner_one_and_its_outer_one_both_stand_there_and_the_inner_one_is_the_topmost() {
    for passes in PASSES {
        let (outer, inner) = two();
        let mut stage = first_frame(passes, &light(), |ui| {
            outer.show(ui, |ui| inner.show(ui, |_| ()));
        });
        let first = looks(&stage);
        assert_eq!(first.len(), 2, "{passes} passes");
        assert!(first.iter().all(|(_, alpha)| *alpha == 255));
        assert!(
            first[0].0.left() < first[1].0.left(),
            "{passes} passes: the inner one is in front"
        );
        for _ in 0..10 {
            stage.frame(16.0, Vec::new());
            assert_eq!((looks(&stage), stage.focus()), (first.clone(), None));
        }
        stage.key(Key::Escape);
        stage.wait(400.0);
        inner.assert(&stage, false, &[false], "the topmost");
        outer.assert(&stage, true, &[], "it stays");
        assert_eq!(stage.focus(), None);
        stage.key(Key::Escape);
        stage.wait(400.0);
        outer.assert(&stage, false, &[false], "then this one");
    }
}

/// As on the web: the inner one comes onto the page with the content of the outer one, and is open from that moment on.
#[test]
fn an_inner_one_that_comes_up_with_an_outer_one_that_opens_leaves_the_focus_to_that() {
    for passes in PASSES {
        let (outer, inner) = two();
        outer.open.set(false);
        let mut stage = Stage::open(|ui| outer.show(ui, |ui| inner.show(ui, |_| ())));
        stage.draws_at_most(passes);
        outer.open.set(true);
        stage.frame(0.0, Vec::new());
        stage.frame(16.0, Vec::new());
        let shown: Vec<_> = looks(&stage).iter().map(|(_, alpha)| *alpha).collect();
        assert_eq!(shown.len(), 2, "{passes} passes");
        assert!(shown[0] < 255, "the outer one comes with its motion");
        assert_eq!(shown[1], 255, "the inner one stands there");
        assert_eq!(stage.focus().as_deref(), Some("first.control"));
        stage.wait(400.0);
        assert_eq!(stage.focus().as_deref(), Some("first.control"));
        let top = panel_stack(&stage.ctx).top().map(|top| top.id);
        assert_eq!(top, Some(Id::unique("inner")));
        outer.assert(&stage, true, &[], "the application did it");
        inner.assert(&stage, true, &[], "it was open");
    }
}

#[test]
fn one_that_goes_with_its_page_and_comes_back_stands_there_at_once_each_time() {
    for passes in PASSES {
        for away in [16.0, 48.0, 400.0] {
            let (one, is_there) = (one(), Cell::new(true));
            let mut stage = first_frame(passes, &light(), |ui| {
                small_at(ui, "before", pos2(100.0, 100.0));
                if is_there.get() {
                    one.show(ui, |_| ());
                }
            });
            let whole = looks(&stage);
            for _ in 0..2 {
                stage.wait(400.0);
                // The focus is in it when it goes.
                (0..3).for_each(|_| stage.key(Key::Tab));
                assert_eq!(stage.focus().as_deref(), Some("first.control"));
                is_there.set(false);
                stage.frame(away, Vec::new());
                stage.frame(away, Vec::new());
                assert_eq!(stage.focus(), None, "its control has gone");
                is_there.set(true);
                let about = format!("{away} ms, {passes} passes");
                for _ in 0..10 {
                    stage.frame(16.0, Vec::new());
                    assert_eq!(looks(&stage), whole, "{about}");
                    assert_eq!(stage.focus(), None, "{about}");
                }
                one.assert(&stage, true, &[], &about);
            }
        }
    }
}

/// The user opens it in the very frame in which it comes, as with a screen reader that still knows its trigger.
#[test]
fn one_that_the_user_opens_in_its_first_frame_moves_and_takes_the_focus() {
    for passes in PASSES {
        let (one, is_there) = (one(), Cell::new(true));
        one.open.set(false);
        let mut stage = first_frame(passes, &light(), |ui| {
            if is_there.get() {
                one.show(ui, |_| ());
            }
        });
        stage.rest();
        let press = Event::AccessKitActionRequest(ActionRequest {
            action: Action::Click,
            target_tree: TreeId::ROOT,
            target_node: stage.id_of("one.control").accesskit_id(),
            data: None,
        });
        is_there.set(false);
        stage.rest();
        is_there.set(true);
        stage.frame(16.0, vec![press]);
        stage.frame(16.0, Vec::new());
        assert!(
            looks(&stage).iter().all(|(_, alpha)| *alpha < 255),
            "{passes} passes"
        );
        assert_eq!(stage.focus().as_deref(), Some("first.control"), "{passes} passes");
        one.assert(&stage, true, &[true], "the user did it");
    }
}

/// That is a wish of the application, as `autofocus` is on the web.
#[test]
fn an_input_in_it_that_asks_for_the_focus_has_it() {
    for passes in PASSES {
        let one = One::new("one", pos2(300.0, 200.0), &["first"]);
        let (asks, name, told) = (Cell::new(true), RefCell::new(String::new()), Cell::new(0));
        let mut stage = first_frame(passes, &light(), |ui| {
            one.show(ui, |ui| {
                let mut name = name.borrow_mut();
                let input = Input::new(&mut name).label("Name").id(Id::unique("name"));
                let answer = use_as(ui, "name", |ui| input.show(ui));
                if asks.take() {
                    answer.response.request_focus();
                }
                let is_change = |event: &&InputEvent| matches!(event, InputEvent::ValueChange(_));
                told.set(told.get() + answer.events.iter().filter(is_change).count());
            });
        });
        let whole = looks(&stage);
        assert_eq!(whole[0].1, 255);
        for _ in 0..10 {
            assert_eq!(stage.focus().as_deref(), Some("name.control"), "{passes} passes");
            assert_eq!(looks(&stage), whole);
            stage.frame(16.0, Vec::new());
        }
        stage.frame(16.0, vec![Event::Text("a".to_owned())]);
        assert_eq!((name.borrow().as_str(), told.get()), ("a", 1));
        one.assert(&stage, true, &[], "nobody has closed it");
        stage.key(Key::Escape);
        one.assert(&stage, false, &[false], "Escape");
        assert_eq!(stage.focus().as_deref(), Some("one.control"), "it had the focus");
    }
}

#[test]
fn one_without_a_control_takes_no_focus_either() {
    for passes in PASSES {
        let one = One::new("one", pos2(300.0, 200.0), &[]);
        let mut stage = first_frame(passes, &light(), |ui| page(ui, &one));
        let whole = looks(&stage);
        assert_eq!(whole.len(), 1);
        for _ in 0..10 {
            assert_eq!((looks(&stage), stage.focus()), (whole.clone(), None));
            stage.frame(16.0, Vec::new());
        }
        one.open.set(false);
        stage.wait(400.0);
        one.open.set(true);
        stage.wait(400.0);
        assert_eq!(stage.focused(), Some(Id::unique("one")), "it opens as always");
    }
}

/// What the user does in the frame behind the first one already finds it.
#[test]
fn a_press_and_a_key_in_the_second_frame_close_it() {
    let press = [
        Event::PointerMoved(NOWHERE),
        button(NOWHERE, true),
        button(NOWHERE, false),
    ];
    let escape = [key_event(Key::Escape, true, false)];
    for passes in PASSES {
        for (events, about) in [(press.to_vec(), "a press beside it"), (escape.to_vec(), "Escape")] {
            let one = one();
            let mut stage = first_frame(passes, &light(), |ui| page(ui, &one));
            stage.frame(16.0, events);
            assert_eq!(*one.events.borrow(), [false], "{about}, {passes} passes");
            stage.wait(400.0);
            one.assert(&stage, false, &[false], about);
            assert_eq!(stage.focus(), None, "{about}, {passes} passes");
        }
    }
}
