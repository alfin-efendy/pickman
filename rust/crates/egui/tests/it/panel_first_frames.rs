//! The first frames of a panel, and those in which its content gets another size, where egui draws each of them only
//! once or draws them again: what is seen stands in its place, what is seen takes the press, and what nobody has seen
//! leaves nothing.

use std::cell::{Cell, RefCell};

use egui::accesskit::Role;
use egui::{Event, Id, Key, Pos2, Rect, TouchDeviceId, TouchId, TouchPhase, Ui, UiBuilder, pos2, vec2};
use pickman_egui::shared::{panel_stack, use_as};
use pickman_egui::{Button, ButtonSize, Input, Popover, PopoverEvent, PopoverSide};

use crate::stage::{Stage, assert_same_place, button, key_event, light};

const SIDES: [PopoverSide; 4] = [
    PopoverSide::Top,
    PopoverSide::Right,
    PopoverSide::Bottom,
    PopoverSide::Left,
];

/// A Popover of an application, which hears what the user does with it.
struct Pop {
    name: &'static str,
    side: PopoverSide,
    open: Cell<bool>,
    told: RefCell<Vec<bool>>,
}

impl Pop {
    fn new(name: &'static str, side: PopoverSide) -> Self {
        Self {
            name,
            side,
            open: Cell::new(true),
            told: RefCell::default(),
        }
    }

    fn show(&self, ui: &mut Ui, content: impl FnOnce(&mut Ui)) {
        let mut open = self.open.get();
        let popover = Popover::new(self.name)
            .id(Id::unique((self.name, "panel")))
            .side(self.side)
            .open(&mut open)
            .trigger(|ui| {
                small(ui, self.name);
            });
        let answer = popover.show(ui, content);
        self.open.set(open);
        let events = answer.events.into_iter();
        let events = events.map(|PopoverEvent::OpenChange(to)| to);
        self.told.borrow_mut().extend(events);
    }

    fn show_at(&self, ui: &mut Ui, at: Pos2, content: impl FnOnce(&mut Ui)) {
        let place = Rect::from_min_size(at, vec2(160.0, 40.0));
        ui.scope_builder(UiBuilder::new().max_rect(place), |ui| self.show(ui, content));
    }
}

fn small(ui: &mut Ui, name: &str) -> bool {
    let button = Button::new(name).size(ButtonSize::Sm).id(Id::unique(name));
    use_as(ui, name, |ui| button.show(ui)).pressed()
}

/// The panels as they are seen, from the bottom to the top: their places, and how much of them is there.
fn looks(stage: &Stage<'_>) -> Vec<(Rect, u8)> {
    let rects = stage.rects().into_iter();
    let panels = rects.filter(|seen| {
        let is_filled = seen.fill.a() > 0 && seen.line.width == 0.0;
        is_filled && seen.rect.height() > 40.0 && seen.radius < seen.rect.height() / 2.0
    });
    panels.map(|seen| (seen.rect, seen.fill.a())).collect()
}

fn open_ones(stage: &Stage<'_>) -> usize {
    panel_stack(&stage.ctx).panels.len()
}

/// Where a text is seen in the first frame that shows it. That is the one that was just drawn, or with a single pass the
/// next one.
#[track_caller]
fn first_seen(stage: &mut Stage<'_>, passes: usize, text: &str) -> Rect {
    let find = |stage: &Stage<'_>| {
        let mut texts = stage.texts().into_iter().filter(|seen| seen.text == text);
        texts.next().map(|seen| seen.shown)
    };
    if let Some(place) = find(stage) {
        return place;
    }
    assert_eq!(passes, 1, "{text} is not seen");
    assert_eq!(
        looks(stage),
        [],
        "nothing of the panels is seen, and egui is asked for a frame"
    );
    assert_eq!(stage.next_frame(), Some(0.0));
    stage.frame(16.0, Vec::new());
    find(stage).unwrap_or_else(|| panic!("{text} is not seen"))
}

fn finger(phase: TouchPhase, pos: Pos2) -> Event {
    Event::Touch {
        device_id: TouchDeviceId(0),
        id: TouchId(1),
        phase,
        pos,
        force: None,
    }
}

/// The pointer goes down here, and lets go.
fn press(at: Pos2, is_finger: bool) -> [Vec<Event>; 2] {
    let mut down = vec![Event::PointerMoved(at), button(at, true)];
    let mut up = vec![button(at, false)];
    if is_finger {
        down.insert(0, finger(TouchPhase::Start, at));
        up.insert(0, finger(TouchPhase::End, at));
        up.push(Event::PointerGone);
    }
    [down, up]
}

/// The kit hears of the end of a pass only from the second frame on in which it has shown a panel. With `is_warm`, it has
/// been asked for one before.
fn first_frame<'a>(passes: usize, is_warm: bool, draw: impl FnMut(&mut Ui) + 'a) -> Stage<'a> {
    let mut stage = Stage::unseen(&light(), draw);
    if is_warm {
        assert_eq!(open_ones(&stage), 0);
    }
    stage.draws_at_most(passes);
    stage.frame(0.0, Vec::new());
    stage
}

#[test]
fn a_press_on_the_trigger_of_one_that_is_open_from_the_start_closes_it_once() {
    for passes in [1, 2, 3] {
        for side in SIDES {
            for redraws in [false, true] {
                for is_warm in [false, true] {
                    for way in ["mouse", "finger", "key", "Escape"] {
                        let one = Pop::new("one", side);
                        let mut stage = first_frame(passes, is_warm, |ui| {
                            one.show_at(ui, pos2(300.0, 250.0), |ui| {
                                small(ui, "first");
                            });
                            if redraws && ui.ctx().current_pass_index() + 1 < passes {
                                ui.ctx().request_discard("a test");
                            }
                        });
                        let about =
                            format!("{passes} passes, {side:?}, again {redraws}, warm {is_warm}, {way}");
                        assert_eq!(open_ones(&stage), 1, "{about}");
                        let trigger = stage.part("one.control").center();
                        if way == "key" {
                            stage
                                .ctx
                                .memory_mut(|memory| memory.request_focus(Id::unique("one")));
                            stage.frame(0.0, Vec::new());
                        }
                        let events = match way {
                            "key" => vec![key_event(Key::Enter, true, false)],
                            "Escape" => vec![key_event(Key::Escape, true, false)],
                            _ => press(trigger, way == "finger").concat(),
                        };
                        stage.frame(16.0, events);
                        stage.wait(400.0);
                        assert_eq!(*one.told.borrow(), [false], "{about}");
                        assert!(!one.open.get(), "{about}");
                        assert_eq!((looks(&stage), open_ones(&stage)), (vec![], 0), "{about}");
                        assert_ne!(stage.focus().as_deref(), Some("first.control"), "{about}");
                    }
                }
            }
        }
    }
}

/// The page shows something else when egui draws the frame once more.
#[test]
fn what_only_a_discarded_pass_has_drawn_is_never_seen_and_takes_no_key() {
    for is_warm in [false, true] {
        for has_inner in [false, true] {
            for always in [false, true] {
                let outer = Pop::new("outer", PopoverSide::Top);
                let inner = Pop::new("inner", PopoverSide::Right);
                let (is_there, heard) = (Cell::new(true), Cell::new(0));
                let mut stage = Stage::unseen(&light(), |ui| {
                    let is_first = ui.ctx().current_pass_index() == 0;
                    if is_first && (is_there.take() || always) {
                        outer.show_at(ui, pos2(300.0, 300.0), |ui| {
                            small(ui, "first");
                            if has_inner {
                                inner.show(ui, |ui| {
                                    small(ui, "deep");
                                });
                            }
                        });
                        ui.ctx().request_discard("another page");
                    } else if ui.input(|input| input.key_pressed(Key::Escape)) {
                        heard.set(heard.get() + 1);
                    }
                });
                if is_warm {
                    assert_eq!(open_ones(&stage), 0);
                }
                for frame in 0..6 {
                    let events = if frame == 1 && !always {
                        vec![key_event(Key::Escape, true, false)]
                    } else {
                        Vec::new()
                    };
                    stage.frame(16.0, events);
                    let about = format!("warm {is_warm}, inner {has_inner}, always {always}, frame {frame}");
                    assert_eq!(looks(&stage), [], "{about}");
                    assert_eq!(open_ones(&stage), 0, "{about}");
                    assert!(stage.nodes(Role::Dialog).is_empty(), "{about}");
                }
                assert_eq!(heard.get(), usize::from(!always), "the application hears Escape");
                assert!(outer.told.borrow().is_empty() && outer.open.get());
            }
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
enum Then {
    IsGone,
    IsClosed,
}

/// What is seen of a panel that leaves in one of two ways, while a pass that nobody gets to see brings it back, or not.
fn seen_of_one_that_leaves(goes: Then, returns: Option<Then>) -> Vec<Vec<(Rect, u8)>> {
    let one = Pop::new("one", PopoverSide::Bottom);
    let (is_there, is_back) = (Cell::new(true), Cell::new(false));
    let mut stage = Stage::open(|ui| {
        let show = |ui: &mut Ui, open: bool| {
            one.open.set(open);
            one.show_at(ui, pos2(300.0, 200.0), |ui| {
                small(ui, "first");
            });
        };
        if is_back.get() && ui.ctx().current_pass_index() == 0 {
            show(ui, true);
            ui.ctx().request_discard("another page");
        } else if is_there.get() {
            show(ui, true);
        } else if goes == Then::IsClosed || is_back.get() && returns == Some(Then::IsClosed) {
            show(ui, false);
        }
    });
    stage.wait(400.0);
    is_there.set(false);
    stage.frame(16.0, Vec::new());
    stage.frame(32.0, Vec::new());
    is_back.set(returns.is_some());
    let mut seen = Vec::new();
    for _ in 0..12 {
        stage.frame(16.0, Vec::new());
        is_back.set(false);
        seen.push(looks(&stage));
    }
    seen
}

/// One that still leaves comes back in a pass that nobody gets to see. It goes on leaving, as if that had not been.
#[test]
fn one_that_leaves_goes_on_when_only_a_discarded_pass_has_brought_it_back() {
    for goes in [Then::IsGone, Then::IsClosed] {
        let wanted = seen_of_one_that_leaves(goes, None);
        assert!(wanted[0].iter().any(|(_, alpha)| (1..255).contains(alpha)));
        assert!(wanted[11].is_empty());
        for returns in [Then::IsGone, Then::IsClosed] {
            let seen = seen_of_one_that_leaves(goes, Some(returns));
            assert_eq!(seen, wanted, "it goes {goes:?}, and then {returns:?}");
        }
    }
}

/// The replacement page can lay the same panel out elsewhere, with different content, then discard that pass.
#[test]
fn a_discarded_reopening_does_not_move_the_picture_that_is_leaving() {
    let seen = |moves: bool, grows: bool| {
        let one = Pop::new("one", PopoverSide::Top);
        let (leaves, returns) = (Cell::new(false), Cell::new(false));
        let mut stage = Stage::open(|ui| {
            let back = returns.take();
            if !leaves.get() || back {
                let x = if back && moves { 500.0 } else { 300.0 };
                one.show_at(ui, pos2(x, 300.0), |ui| {
                    small(ui, "first");
                    if back && grows {
                        small(ui, "extra");
                    }
                });
                if back {
                    ui.ctx().request_discard("another page");
                }
            }
        });
        stage.rest();
        leaves.set(true);
        stage.frame(16.0, Vec::new());
        stage.frame(16.0, Vec::new());
        returns.set(moves || grows);
        std::array::from_fn::<_, 4, _>(|_| {
            stage.frame(16.0, Vec::new());
            looks(&stage)
        })
    };
    let wanted = seen(false, false);
    assert!(wanted[0].iter().any(|(_, alpha)| (1..255).contains(alpha)));
    assert_eq!(seen(true, false), wanted);
    assert_eq!(seen(false, true), wanted);
}

/// How high a content may be is known only when it is laid out. Where egui draws only once, it is seen in the next frame.
#[test]
fn a_high_one_is_seen_whole_or_not_at_all() {
    for passes in [1, 2] {
        for is_closed in [false, true] {
            let outer = Pop::new("outer", PopoverSide::Bottom);
            let inner = Pop::new("inner", PopoverSide::Right);
            let mut stage = Stage::unseen(&light(), |ui| {
                outer.show_at(ui, pos2(253.0, 100.0), |ui| {
                    inner.show(ui, |ui| {
                        small(ui, "deep");
                    });
                    for name in ["r1", "r2", "r3", "r4", "r5", "r6", "r7", "r8"] {
                        small(ui, name);
                    }
                });
            });
            stage.size(vec2(600.0, 240.0));
            stage.draws_at_most(passes);
            stage.frame(0.0, Vec::new());
            let first = looks(&stage);
            assert_eq!(first.len(), if passes == 1 { 0 } else { 2 }, "{passes} passes");
            if is_closed {
                outer.open.set(false);
                inner.open.set(false);
                stage.frame(16.0, Vec::new());
                if passes == 1 {
                    assert_eq!(looks(&stage), [], "nobody has seen it, so nothing leaves");
                }
                continue;
            }
            for _ in 0..5 {
                stage.frame(16.0, Vec::new());
                let now = looks(&stage);
                assert_eq!(now.len(), 2, "{passes} passes");
                assert!(
                    now.iter()
                        .all(|(place, alpha)| *alpha == 255 && place.bottom() <= 232.0)
                );
                assert!(first.is_empty() || first == now, "{passes} passes");
            }
            // The parts are marked as their panels end, so that of the inner one comes first.
            assert_same_place(looks(&stage)[1].0, stage.part("panel"));
        }
    }
}

#[test]
fn an_inner_one_is_never_seen_in_a_wrong_place() {
    for passes in [1, 2] {
        for side in SIDES {
            for inner_side in SIDES {
                for opens in [false, true] {
                    let (outer, inner) = (Pop::new("outer", side), Pop::new("inner", inner_side));
                    let deepest = Pop::new("deepest", PopoverSide::Top);
                    outer.open.set(!opens);
                    let mut stage = first_frame(passes, false, |ui| {
                        outer.show_at(ui, pos2(380.0, 300.0), |ui| {
                            small(ui, "first");
                            inner.show(ui, |ui| {
                                deepest.show(ui, |ui| {
                                    small(ui, "deep");
                                });
                            });
                            small(ui, "last");
                        });
                    });
                    if opens {
                        stage.rest();
                        outer.open.set(true);
                        stage.frame(16.0, Vec::new());
                    }
                    let mut frames = vec![looks(&stage)];
                    for _ in 0..25 {
                        stage.frame(16.0, Vec::new());
                        frames.push(looks(&stage));
                    }
                    let about = format!("{passes} passes, {side:?}, {inner_side:?}, opens {opens}");
                    let last = frames.last().expect("many").clone();
                    assert_eq!(last.len(), 3, "{about}");
                    for (index, frame) in frames.iter().enumerate() {
                        for (place, alpha) in frame {
                            // An outer one that opens is on its way.
                            let is_near = (place.center() - last[0].0.center()).length() < 8.0;
                            let is_on_its_way = opens && (*alpha < 255 || is_near);
                            assert!(
                                is_on_its_way || last.iter().any(|(there, _)| there == place),
                                "{about}, frame {index}: {place} is none of {last:?}"
                            );
                        }
                        let is_late = passes == 1 && index == 0;
                        let inner_ones = last[1..].iter().filter(|one| frame.contains(one)).count();
                        assert!(is_late || inner_ones == 2, "{about}, frame {index}: {frame:?}");
                    }
                }
            }
        }
    }
}

/// What the user does in the next frame with what he sees there.
#[test]
fn a_press_on_what_is_seen_in_a_panel_is_a_press_in_it_from_its_first_frame_on() {
    for passes in [1, 2] {
        for side in SIDES {
            for (x, y) in [(380.0, 300.0), (20.0, 550.0), (700.0, 20.0)] {
                for is_finger in [false, true] {
                    for at_once in [false, true] {
                        let (one, fired) = (Pop::new("one", side), Cell::new(0));
                        let mut stage = first_frame(passes, false, |ui| {
                            one.show_at(ui, pos2(x, y), |ui| {
                                small(ui, "first");
                                fired.set(fired.get() + usize::from(small(ui, "second")));
                                small(ui, "third");
                            });
                        });
                        let about =
                            format!("{passes} passes, {side:?} of {x}, finger {is_finger}, {at_once}");
                        let at = first_seen(&mut stage, passes, "second").center();
                        let parts = ["second.control", "panel"].map(|part| stage.part(part).contains(at));
                        let [down, up] = press(at, is_finger);
                        if at_once {
                            stage.frame(16.0, [down, up].concat());
                        } else {
                            stage.frame(16.0, down);
                            stage.frame(16.0, up);
                        }
                        stage.wait(400.0);
                        assert_eq!((fired.get(), one.open.get()), (1, true), "{about}");
                        assert!(one.told.borrow().is_empty(), "{about}");
                        assert_eq!(stage.focus().as_deref(), Some("second.control"), "{about}");
                        assert_eq!(parts, [true; 2], "{about}: the parts stand where they are seen");
                    }
                }
            }
        }
    }
}

/// It has long been open, and stands elsewhere because its content has got another size. With one pass egui looks for its
/// controls in the old place in the next frame. A press in that frame is none for them, but it is one in the panel.
#[test]
fn a_press_where_a_new_size_has_put_a_panel_never_meets_anything_else() {
    for passes in [1, 2] {
        for side in SIDES {
            for (is_finger, waits) in [(false, 0), (false, 1), (true, 0), (true, 1)] {
                let one = Pop::new("one", side);
                let (is_long, fired) = (Cell::new(true), RefCell::new(Vec::new()));
                let mut stage = Stage::open(|ui| {
                    let press = |ui: &mut Ui, name: &'static str| {
                        if small(ui, name) {
                            fired.borrow_mut().push(name);
                        }
                    };
                    // What lies under the panel.
                    for row in 0..16 {
                        for column in 0..4 {
                            let at = pos2(140.0 + 150.0 * column as f32, 40.0 + 60.0 * row as f32);
                            let place = Rect::from_min_size(at, vec2(140.0, 50.0));
                            if ui.put(place, egui::Button::new("")).clicked() {
                                fired.borrow_mut().push("below");
                            }
                        }
                    }
                    one.show_at(ui, pos2(380.0, 500.0), |ui| {
                        if is_long.get() {
                            ui.allocate_space(vec2(150.0, 90.0));
                        }
                        for name in ["first", "second", "third"] {
                            press(ui, name);
                        }
                    });
                });
                // It has room on every side.
                stage.size(vec2(800.0, 1000.0));
                stage.draws_at_most(passes);
                stage.wait(400.0);
                for is_long_now in [false, true, false] {
                    is_long.set(is_long_now);
                    stage.frame(16.0, Vec::new());
                    let about = format!(
                        "{passes} passes, {side:?}, long {is_long_now}, finger {is_finger}, {waits} later"
                    );
                    let at = first_seen(&mut stage, 2, "second").center();
                    (0..waits).for_each(|_| stage.frame(16.0, Vec::new()));
                    let [down, up] = press(at, is_finger);
                    stage.frame(16.0, down);
                    stage.frame(16.0, up);
                    stage.rest();
                    let is_lost = passes == 1 && waits == 0 && fired.borrow().is_empty();
                    assert!(
                        is_lost || *fired.borrow() == ["second"],
                        "{about}: {:?}",
                        fired.borrow()
                    );
                    assert!(one.open.get() && one.told.borrow().is_empty(), "{about}");
                    fired.take();
                    stage.rest();
                }
            }
        }
    }
}

/// The cover over a panel that moved takes no press beside it, not even in the place used for measuring it.
#[test]
fn a_panel_that_moves_does_not_block_its_trigger_or_the_page() {
    for passes in [1, 2] {
        for arrives in [false, true] {
            for finger in [false, true] {
                for target in ["one", "beside", "above"] {
                    let one = Pop::new("one", PopoverSide::Top);
                    let (long, fired) = (Cell::new(!arrives), RefCell::new(Vec::new()));
                    let mut stage = Stage::unseen(&light(), |ui| {
                        for (name, x, y) in [("beside", 50.0, 50.0), ("above", 316.0, 190.0)] {
                            let place = Rect::from_min_size(pos2(x, y), vec2(120.0, 32.0));
                            ui.scope_builder(UiBuilder::new().max_rect(place), |ui| {
                                if small(ui, name) {
                                    fired.borrow_mut().push(name);
                                }
                            });
                        }
                        one.show_at(ui, pos2(300.0, 300.0), |ui| {
                            if small(ui, "first") {
                                fired.borrow_mut().push("first");
                            }
                            if long.get() {
                                small(ui, "extra");
                            }
                        });
                    });
                    stage.draws_at_most(passes);
                    if !arrives {
                        stage.rest();
                        long.set(false);
                    }
                    stage.frame(16.0, Vec::new());
                    let at = stage.part(&format!("{target}.control")).center();
                    assert!(!looks(&stage).iter().any(|(place, _)| place.contains(at)));
                    stage.frame(16.0, press(at, finger).concat());
                    let about = format!("{passes} passes, arrives {arrives}, finger {finger}, {target}");
                    assert_eq!(*one.told.borrow(), [false], "{about}");
                    let wanted = if target == "one" { vec![] } else { vec![target] };
                    assert_eq!(*fired.borrow(), wanted, "{about}");
                }
            }
        }
    }
}

/// The content gets longer above or below the control while it is held. A panel above its trigger grows upwards. So the
/// control stays under the pointer, or it moves away from there, and then the press is over.
#[test]
fn a_press_on_a_control_that_moves_away_with_a_new_size_is_over() {
    for passes in [1, 2] {
        for (side, is_above, wanted) in [
            (PopoverSide::Top, true, 1),
            (PopoverSide::Top, false, 0),
            (PopoverSide::Bottom, true, 0),
            (PopoverSide::Bottom, false, 1),
        ] {
            for frames in [0, 1, 5] {
                let one = Pop::new("one", side);
                let (is_long, fired) = (Cell::new(false), Cell::new(0));
                let mut stage = Stage::open(|ui| {
                    one.show_at(ui, pos2(380.0, 300.0), |ui| {
                        let more = |ui: &mut Ui, is_here: bool| {
                            let height = if is_here && is_long.get() { 100.0 } else { 10.0 };
                            ui.allocate_space(vec2(100.0, height));
                        };
                        more(ui, is_above);
                        fired.set(fired.get() + usize::from(small(ui, "first")));
                        more(ui, !is_above);
                    });
                });
                stage.draws_at_most(passes);
                stage.wait(400.0);
                let at = first_seen(&mut stage, passes, "first").center();
                let [down, up] = press(at, false);
                stage.frame(16.0, down);
                is_long.set(true);
                (0..=frames).for_each(|_| stage.frame(16.0, Vec::new()));
                stage.frame(16.0, up);
                stage.rest();
                let about = format!("{passes} passes, {side:?}, above {is_above}, {frames} frames later");
                // With one pass, the place in which it was drawn first may already have ended it.
                let is_lost = passes == 1 && side == PopoverSide::Top && fired.get() == 0;
                assert!(is_lost || fired.get() == wanted, "{about}: {}", fired.get());
                assert!(one.open.get(), "{about}");
            }
        }
    }
}

/// It still leaves while the panel that it was opened from gets another size and goes up with that.
#[test]
fn an_inner_one_that_leaves_goes_with_its_outer_one() {
    for passes in [1, 2] {
        let outer = Pop::new("outer", PopoverSide::Top);
        let inner = Pop::new("inner", PopoverSide::Right);
        let is_long = Cell::new(false);
        let mut stage = Stage::open(|ui| {
            outer.show_at(ui, pos2(300.0, 400.0), |ui| {
                inner.show(ui, |ui| {
                    small(ui, "deep");
                });
                let height = if is_long.get() { 110.0 } else { 10.0 };
                ui.allocate_space(vec2(100.0, height));
            });
        });
        stage.draws_at_most(passes);
        stage.wait(400.0);
        let before = looks(&stage);
        inner.open.set(false);
        stage.frame(16.0, Vec::new());
        stage.frame(16.0, Vec::new());
        is_long.set(true);
        for frame in 0..3 {
            stage.frame(16.0, Vec::new());
            let seen = looks(&stage);
            assert_same_place(seen[0].0, before[0].0.with_min_y(before[0].0.top() - 100.0));
            if frame > 0 || passes == 2 {
                assert_eq!(seen.len(), 2, "{passes} passes, frame {frame}");
            }
            for (place, _) in &seen[1..] {
                let way = place.center().y - before[1].0.center().y;
                assert!((way + 100.0).abs() < 4.0, "{passes} passes, frame {frame}: {way}");
            }
        }
    }
}

#[test]
fn a_press_puts_the_caret_into_an_input_of_a_panel_that_has_just_come() {
    for passes in [1, 2] {
        for side in SIDES {
            let (one, name) = (Pop::new("one", side), RefCell::new("ab".to_owned()));
            let mut stage = first_frame(passes, false, |ui| {
                one.show_at(ui, pos2(380.0, 300.0), |ui| {
                    let mut name = name.borrow_mut();
                    let input = Input::new(&mut name).label("Name").id(Id::unique("name"));
                    use_as(ui, "name", |ui| input.show(ui));
                });
            });
            let at = first_seen(&mut stage, passes, "ab").left_center() + vec2(1.0, 0.0);
            let [down, up] = press(at, false);
            stage.frame(16.0, down);
            stage.frame(16.0, up);
            stage.frame(16.0, vec![Event::Text("X".to_owned())]);
            let about = format!("{passes} passes, {side:?}");
            assert_eq!(name.borrow().as_str(), "Xab", "{about}");
            assert!(one.open.get() && one.told.borrow().is_empty(), "{about}");
        }
    }
}

/// Such as in the place where the kit has laid it out before it stood in its own.
#[test]
fn a_press_beside_what_is_seen_closes_it() {
    for passes in [1, 2] {
        let one = Pop::new("one", PopoverSide::Top);
        let mut stage = first_frame(passes, false, |ui| {
            one.show_at(ui, pos2(380.0, 300.0), |ui| {
                for name in ["first", "second", "third"] {
                    small(ui, name);
                }
            });
        });
        first_seen(&mut stage, passes, "first");
        let panel = looks(&stage)[0].0;
        assert!(panel.bottom() < 300.0);
        let below = pos2(panel.center().x, 345.0);
        stage.frame(16.0, press(below, false).concat());
        assert_eq!(*one.told.borrow(), [false], "{passes} passes");
    }
}
