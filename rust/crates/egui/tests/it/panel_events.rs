//! What the user does in one frame, or in two that follow each other, counts one after the other. The frames of
//! these tests hold what a slow application gets, and no quiet frame stands between them.

use std::cell::{Cell, RefCell};

use egui::accesskit::{Action, ActionRequest, Role, TreeId};
use egui::{
    Event, Id, Key, Pos2, Rect, TextEdit, TouchDeviceId, TouchId, TouchPhase, Ui, UiBuilder, pos2, vec2,
};
use pickman_egui::shared::{panel_stack, part, remembered, use_as};
use pickman_egui::{Button, ButtonSize, Input, Popover, PopoverEvent, PopoverSide};

use crate::stage::{Stage, button, key_event, tab_back};

/// How long a frame takes, in milliseconds.
const FRAMES: [f64; 5] = [0.0, 4.0, 16.0, 60.0, 250.0];

/// Beside every control and every panel.
const NOWHERE: Pos2 = pos2(120.0, 450.0);

/// One Popover of an application, and what came of it.
struct One {
    name: &'static str,
    at: Pos2,
    side: PopoverSide,
    /// Whether the Popover knows by itself whether it is open.
    is_own: bool,
    open: Cell<bool>,
    has_trigger: Cell<bool>,
    events: RefCell<Vec<bool>>,
}

impl One {
    fn new(name: &'static str, at: Pos2) -> Self {
        Self {
            name,
            at,
            side: PopoverSide::Bottom,
            is_own: false,
            open: Cell::new(false),
            has_trigger: Cell::new(true),
            events: RefCell::default(),
        }
    }

    fn show(&self, page: &Page, ui: &mut Ui, content: impl FnOnce(&mut Ui)) {
        let place = UiBuilder::new().max_rect(Rect::from_min_size(self.at, vec2(200.0, 40.0)));
        let mut open = self.open.get();
        let mut popover = Popover::new(self.name)
            .id(Id::unique(self.name))
            .side(self.side)
            .trigger(|ui| {
                if self.has_trigger.get() {
                    page.button(ui, self.name);
                }
            });
        if !self.is_own {
            popover = popover.open(&mut open);
        }
        let answer = ui.scope_builder(place, |ui| popover.show(ui, content));
        self.open.set(open);
        let events = answer.inner.events.into_iter();
        let events = events.map(|PopoverEvent::OpenChange(to)| to);
        self.events.borrow_mut().extend(events);
    }

    /// Opens it as the application does. One that knows itself whether it is open gets a click.
    fn opens(&self, stage: &mut Stage<'_>) {
        if self.is_own {
            stage.click(at(stage, self.name));
        } else {
            self.open.set(true);
        }
        stage.wait(400.0);
        assert!(is_shown(stage, self.name));
        self.events.borrow_mut().clear();
    }

    #[track_caller]
    fn assert(&self, stage: &Stage<'_>, events: &[bool], open: bool, about: &str) {
        assert_eq!(*self.events.borrow(), events, "{}: {about}", self.name);
        assert_eq!(is_shown(stage, self.name), open, "{}: {about}", self.name);
        if !self.is_own {
            assert_eq!(self.open.get(), open, "{}: {about}", self.name);
        }
    }
}

/// What stands around the Popovers.
#[derive(Default)]
struct Page {
    /// Every Button that was pressed, by its name.
    pressed: RefCell<Vec<String>>,
    /// How often egui draws each frame anew.
    redraws: Cell<usize>,
}

impl Page {
    fn button(&self, ui: &mut Ui, name: &str) {
        let button = Button::new(name).size(ButtonSize::Sm);
        if use_as(ui, name, |ui| button.show(ui)).pressed() {
            self.pressed.borrow_mut().push(name.to_owned());
        }
    }

    fn button_at(&self, ui: &mut Ui, name: &str, at: Pos2) {
        let place = UiBuilder::new().max_rect(Rect::from_min_size(at, vec2(200.0, 40.0)));
        ui.scope_builder(place, |ui| self.button(ui, name));
    }

    fn redraw(&self, ui: &Ui) {
        if ui.ctx().current_pass_index() < self.redraws.get() {
            ui.ctx().request_discard("a test");
        }
    }

    /// A Button, the Popover with two Buttons in it, and a Button.
    fn stage<'a>(&'a self, one: &'a One) -> Stage<'a> {
        Stage::open(move |ui| {
            self.button_at(ui, "before", pos2(100.0, 100.0));
            one.show(self, ui, |ui| {
                self.button(ui, "first");
                self.button(ui, "second");
            });
            self.button_at(ui, "after", pos2(600.0, 100.0));
            self.redraw(ui);
        })
    }

    /// One in another. The panel of the inner one stands beside that of the outer one.
    fn nested<'a>(&'a self, outer: &'a One, inner: &'a One) -> Stage<'a> {
        Stage::open(move |ui| {
            outer.show(self, ui, |ui| {
                self.button(ui, "first");
                inner.show(self, ui, |ui| self.button(ui, "deep"));
            });
            self.button_at(ui, "after", pos2(600.0, 100.0));
            self.redraw(ui);
        })
    }
}

/// What the user does in one frame, as the window stands then.
type Does = fn(&Stage<'_>) -> Vec<Event>;

/// Whether a panel is open: a screen reader finds it, and it stands in the stack.
#[track_caller]
fn is_shown(stage: &Stage<'_>, name: &str) -> bool {
    let nodes = stage.nodes(Role::Dialog).into_iter();
    let announced = nodes.filter(|node| node.label() == Some(name)).count() == 1;
    assert_eq!(
        announced,
        is_stacked(stage, name),
        "{name}: announced, in the stack"
    );
    announced
}

fn is_stacked(stage: &Stage<'_>, name: &str) -> bool {
    let panels = panel_stack(&stage.ctx).panels.into_iter();
    panels.filter(|panel| panel.id == Id::unique(name)).count() == 1
}

fn at(stage: &Stage<'_>, name: &str) -> Pos2 {
    stage.part(&format!("{name}.control")).center()
}

fn click(at: Pos2) -> Vec<Event> {
    vec![Event::PointerMoved(at), button(at, true), button(at, false)]
}

fn tap(at: Pos2) -> Vec<Event> {
    let touch = |phase| Event::Touch {
        device_id: TouchDeviceId(0),
        id: TouchId(1),
        phase,
        pos: at,
        force: None,
    };
    vec![
        touch(TouchPhase::Start),
        Event::PointerMoved(at),
        button(at, true),
        touch(TouchPhase::End),
        button(at, false),
        Event::PointerGone,
    ]
}

/// A key goes down and up again.
fn key(key: Key) -> Vec<Event> {
    vec![key_event(key, true, false), key_event(key, false, false)]
}

fn both(one: Vec<Event>, other: Vec<Event>) -> Vec<Event> {
    [one, other].concat()
}

fn popover(is_own: bool) -> One {
    One {
        is_own,
        ..One::new("one", pos2(300.0, 200.0))
    }
}

// A frame that is drawn more than once.

#[test]
fn it_stays_closed_when_egui_draws_the_frame_again() {
    let ways: [((&str, Does), usize); 6] = [
        (("Escape", |_| key(Key::Escape)), 1),
        (("the trigger", |stage| click(at(stage, "one"))), 1),
        (("outside", |_| click(NOWHERE)), 1),
        (("Tab", |_| key(Key::Tab)), 2),
        (("Shift and Tab", |_| vec![tab_back()]), 1),
        (("no trigger", |_| Vec::new()), 1),
    ];
    for is_own in [true, false] {
        for redraws in 0..=2 {
            for ms in [0.0, 60.0] {
                for ((name, events), times) in &ways {
                    let (page, one) = (Page::default(), popover(is_own));
                    let mut stage = page.stage(&one);
                    stage.draws_at_most(4);
                    one.opens(&mut stage);
                    page.redraws.set(redraws);
                    one.has_trigger.set(*name != "no trigger");
                    for _ in 0..*times {
                        let events = events(&stage);
                        stage.frame(ms, events);
                    }
                    one.has_trigger.set(true);
                    // Shift and Tab takes egui one frame more.
                    stage.frame(ms, Vec::new());
                    let about = format!("{name}, {redraws} times more, {ms} ms, by itself {is_own}");
                    assert_eq!(*one.events.borrow(), [false], "{about}");
                    stage.wait(400.0);
                    one.assert(&stage, &[false], false, &about);
                    let trigger = stage.node_of("one.control");
                    assert_eq!(trigger.is_expanded(), Some(false), "{about}");
                }
            }
        }
    }
}

#[test]
fn it_opens_and_turns_round_when_egui_draws_the_frame_again() {
    for redraws in 0..=2 {
        let (page, one) = (Page::default(), popover(true));
        let mut stage = page.stage(&one);
        stage.draws_at_most(4);
        page.redraws.set(redraws);
        let trigger = at(&stage, "one");
        for (events, open) in [(vec![true], true), (vec![true, false], false)] {
            stage.frame(16.0, click(trigger));
            stage.frame(16.0, Vec::new());
            one.assert(&stage, &events, open, &format!("{redraws} times more"));
        }
        stage.frame(16.0, click(trigger));
        stage.wait(400.0);
        one.assert(
            &stage,
            &[true, false, true],
            true,
            &format!("{redraws} times more"),
        );
        assert_eq!(stage.focus().as_deref(), Some("first.control"));
    }
}

#[test]
fn one_that_is_no_longer_there_keeps_nothing() {
    for opens in [false, true] {
        let (page, one, is_there) = (Page::default(), popover(true), Cell::new(false));
        let mut stage = Stage::open(|ui| {
            if is_there.get() {
                one.show(&page, ui, |ui| page.button(ui, "first"));
            }
        });
        let before = remembered(&stage.ctx);
        is_there.set(true);
        stage.rest();
        if opens {
            one.opens(&mut stage);
        }
        is_there.set(false);
        stage.wait(400.0);
        assert_eq!(remembered(&stage.ctx), before);
        is_there.set(true);
        stage.wait(400.0);
        one.assert(&stage, &[], false, "it begins anew");
    }
}

// The very first panel.

#[test]
fn the_first_panel_of_a_window_stands_in_the_stack_at_once() {
    for ms in FRAMES {
        let (page, one, is_there) = (Page::default(), popover(false), Cell::new(false));
        let mut stage = Stage::open(|ui| {
            if is_there.get() {
                one.show(&page, ui, |ui| page.button(ui, "first"));
            }
        });
        is_there.set(true);
        one.open.set(true);
        stage.frame(ms, Vec::new());
        assert!(is_shown(&stage, "one"), "{ms} ms");
        stage.frame(ms, key(Key::Escape));
        stage.wait(400.0);
        one.assert(&stage, &[false], false, &format!("{ms} ms"));
    }
}

/// Both are open.
fn both_open<'a>(page: &'a Page, outer: &'a One, inner: &'a One) -> Stage<'a> {
    let mut stage = page.nested(outer, inner);
    outer.opens(&mut stage);
    inner.opens(&mut stage);
    stage
}

fn two() -> (Page, One, One) {
    let inner = One {
        side: PopoverSide::Right,
        ..One::new("inner", pos2(320.0, 300.0))
    };
    (Page::default(), One::new("outer", pos2(300.0, 200.0)), inner)
}

// One frame after the other.

#[test]
fn what_closes_a_panel_in_the_next_frame_closes_the_next_one() {
    let ways: [(&str, Does); 3] = [
        ("Escape", |_| key(Key::Escape)),
        ("a click", |_| click(NOWHERE)),
        ("a finger", |_| tap(NOWHERE)),
    ];
    for ms in FRAMES {
        for redraws in 0..=1 {
            for (first, one) in &ways {
                for (then, other) in &ways {
                    let (page, outer, inner) = two();
                    let mut stage = both_open(&page, &outer, &inner);
                    page.redraws.set(redraws);
                    let about = format!("{first}, then {then}, {ms} ms, {redraws} times more");
                    let events = one(&stage);
                    stage.frame(ms, events);
                    let stacked = ["outer", "inner"].map(|name| is_stacked(&stage, name));
                    assert_eq!(stacked, [true, false], "it is out at once: {about}");
                    assert_eq!(*inner.events.borrow(), [false], "{about}");
                    let events = other(&stage);
                    stage.frame(ms, events);
                    assert!(panel_stack(&stage.ctx).panels.is_empty(), "{about}");
                    stage.wait(400.0);
                    inner.assert(&stage, &[false], false, &about);
                    outer.assert(&stage, &[false], false, &about);
                    assert_eq!(stage.focus().as_deref(), Some("outer.control"), "{about}");
                }
            }
        }
    }
}

#[test]
fn its_trigger_opens_it_again_in_the_next_frame_and_it_takes_the_focus() {
    let ways: [(&str, Does); 4] = [
        ("a click", |stage| click(at(stage, "one"))),
        ("a finger", |stage| tap(at(stage, "one"))),
        ("Space", |_| key(Key::Space)),
        ("Enter", |_| key(Key::Enter)),
    ];
    for ms in FRAMES {
        for (name, opens) in &ways {
            let (page, one) = (Page::default(), popover(false));
            let mut stage = page.stage(&one);
            one.opens(&mut stage);
            stage.frame(ms, key(Key::Escape));
            let events = opens(&stage);
            stage.frame(ms, events);
            let about = format!("Escape, then {name}, {ms} ms");
            one.assert(&stage, &[false, true], true, &about);
            assert_eq!(stage.focus().as_deref(), Some("first.control"), "{about}");
            stage.wait(400.0);
            one.assert(&stage, &[false, true], true, &about);
            assert_eq!(stage.focus().as_deref(), Some("first.control"), "{about}");
        }
    }
}

#[test]
fn a_press_in_the_next_frame_goes_through_a_panel_that_has_closed() {
    let page = Page::default();
    // Its panel lies over the Button behind it.
    let one = One::new("one", pos2(580.0, 40.0));
    let mut stage = page.stage(&one);
    one.opens(&mut stage);
    let inside = at(&stage, "first");
    assert!(stage.part("after.control").contains(inside));
    stage.frame(16.0, key(Key::Escape));
    stage.frame(16.0, click(inside));
    stage.wait(400.0);
    assert_eq!(*page.pressed.borrow(), ["after"]);
    one.assert(&stage, &[false], false, "and it stays closed");
}

/// The application refuses a close after seeing the answer. What stands below must not get the next press.
#[test]
fn a_press_cannot_go_through_a_panel_that_the_application_keeps_open() {
    for before in [false, true] {
        let page = Page::default();
        let one = One::new("one", pos2(580.0, 40.0));
        let below = |ui: &mut Ui| page.button_at(ui, "below", pos2(600.0, 100.0));
        let mut stage = Stage::open(|ui| {
            if before {
                below(ui);
            }
            one.show(&page, ui, |ui| page.button(ui, "first"));
            if one.events.borrow().last() == Some(&false) {
                one.open.set(true);
            }
            if !before {
                below(ui);
            }
        });
        one.opens(&mut stage);
        let inside = at(&stage, "first");
        assert!(stage.part("below.control").contains(inside));
        stage.frame(16.0, key(Key::Escape));
        let still_open = is_stacked(&stage, "one");
        stage.frame(16.0, click(inside));
        assert_eq!(*page.pressed.borrow(), ["first"], "drawn before: {before}");
        assert!(still_open, "it never left the stack");
        one.assert(&stage, &[false], true, "the application did not close it");
    }
}

/// As the documentation of `Popover::open` says: a second pass saves the press of the next frame, and nothing in the frame of
/// the close itself.
#[test]
fn a_second_pass_saves_the_next_press_of_a_panel_that_the_application_keeps_open() {
    for (passes, in_one_frame, wanted) in [
        (2, false, &["first"][..]),
        (1, false, &["below"]),
        (2, true, &[]),
        (1, true, &[]),
    ] {
        let page = Page::default();
        let one = One::new("one", pos2(580.0, 40.0));
        let mut stage = Stage::open(|ui| {
            page.button_at(ui, "below", pos2(600.0, 100.0));
            one.show(&page, ui, |ui| page.button(ui, "first"));
            one.open.set(one.open.get() || !one.events.borrow().is_empty());
        });
        stage.draws_at_most(passes);
        one.opens(&mut stage);
        let inside = at(&stage, "first");
        assert!(stage.part("below.control").contains(inside));
        if in_one_frame {
            stage.frame(100.0, both(key(Key::Escape), click(inside)));
        } else {
            stage.frame(16.0, key(Key::Escape));
            stage.frame(16.0, click(inside));
        }
        stage.wait(400.0);
        let about = format!("{passes} passes, in one frame: {in_one_frame}");
        assert_eq!(*page.pressed.borrow(), wanted, "{about}");
        assert!(one.open.get(), "{about}");
    }
}

/// A close in the last pass would leave no pass for the application to refuse it before the next hit test.
#[test]
fn a_refused_close_behind_a_trigger_press_does_not_let_the_next_click_through() {
    let page = Page::default();
    let lower = One::new("lower", pos2(580.0, 40.0));
    let upper = One::new("upper", pos2(300.0, 40.0));
    let mut stage = Stage::open(|ui| {
        page.button_at(ui, "below", pos2(600.0, 100.0));
        lower.show(&page, ui, |ui| page.button(ui, "first"));
        lower
            .open
            .set(lower.open.get() || !lower.events.borrow().is_empty());
        upper.show(&page, ui, |ui| page.button(ui, "second"));
    });
    stage.draws_at_most(2);
    lower.opens(&mut stage);
    upper.opens(&mut stage);
    let inside = at(&stage, "first");
    assert!(stage.part("below.control").contains(inside));
    let trigger = at(&stage, "upper");
    stage.press_down(trigger);
    stage.frame(16.0, both(vec![button(trigger, false)], key(Key::Escape)));
    stage.frame(16.0, click(inside));
    assert_eq!(*page.pressed.borrow(), ["upper", "first"]);
    lower.assert(&stage, &[false], true, "the application kept it open");
    upper.assert(&stage, &[false], false, "the trigger closed it");
}

/// A later decision by the application must not turn a completed gesture into a new request to open.
#[test]
fn a_trigger_press_behind_escape_cannot_reopen_a_panel_the_application_has_since_closed() {
    let page = Page::default();
    let lower = One::new("lower", pos2(580.0, 40.0));
    let upper = One::new("upper", pos2(300.0, 40.0));
    let mut stage = Stage::open(|ui| {
        lower.show(&page, ui, |ui| page.button(ui, "first"));
        upper.show(&page, ui, |ui| page.button(ui, "second"));
    });
    stage.draws_at_most(1);
    lower.opens(&mut stage);
    upper.opens(&mut stage);
    let trigger = at(&stage, "upper");
    stage.press_down(trigger);
    let events = [
        vec![button(trigger, false)],
        key(Key::Escape),
        click(at(&stage, "lower")),
    ];
    stage.frame(16.0, events.concat());
    lower.open.set(false);
    stage.frame(16.0, Vec::new());
    assert!(!lower.open.get(), "the application closed it");
    assert_eq!(*lower.events.borrow(), [false, true]);
    assert_eq!(*upper.events.borrow(), [false]);
}

#[test]
fn the_second_escape_of_a_frame_closes_the_panel_below_one_that_the_application_keeps_open() {
    for passes in [2, 1] {
        for in_one_frame in [true, false] {
            let page = Page::default();
            let lower = One::new("lower", pos2(100.0, 100.0));
            let upper = One::new("upper", pos2(400.0, 100.0));
            let keeps = Cell::new(false);
            let mut stage = Stage::open(|ui| {
                lower.show(&page, ui, |ui| page.button(ui, "in lower"));
                upper.show(&page, ui, |ui| page.button(ui, "in upper"));
                upper.open.set(upper.open.get() || keeps.get());
            });
            stage.draws_at_most(passes);
            lower.opens(&mut stage);
            upper.opens(&mut stage);
            keeps.set(true);
            let escape = || key(Key::Escape);
            if in_one_frame {
                stage.frame(100.0, both(escape(), escape()));
            } else {
                stage.frame(16.0, escape());
                stage.frame(16.0, escape());
            }
            stage.wait(400.0);
            let about = format!("{passes} passes, in one frame: {in_one_frame}");
            // Only a second pass tells the stack in time that the upper one is still there.
            let is_saved = passes == 2 && !in_one_frame;
            let of_lower: &[bool] = if is_saved { &[] } else { &[false] };
            lower.assert(&stage, of_lower, is_saved, &about);
            assert!(upper.open.get(), "{about}");
            if passes == 2 {
                let of_upper: &[bool] = if is_saved { &[false, false] } else { &[false] };
                upper.assert(&stage, of_upper, true, &about);
            }
        }
    }
}

/// It says that the user has closed it, and the application does not follow.
#[test]
fn a_panel_that_the_application_keeps_open_stays_the_topmost() {
    for ms in FRAMES {
        let (page, outer, inner) = two();
        let keeps = Cell::new(false);
        let mut stage = Stage::open(|ui| {
            outer.show(&page, ui, |ui| {
                page.button(ui, "first");
                inner.show(&page, ui, |ui| page.button(ui, "deep"));
                inner.open.set(inner.open.get() || keeps.get());
            });
        });
        outer.opens(&mut stage);
        inner.opens(&mut stage);
        keeps.set(true);
        for times in 1..=3 {
            stage.frame(ms, key(Key::Escape));
            assert_eq!(inner.events.borrow().len(), times, "{ms} ms");
            assert!(outer.events.borrow().is_empty(), "{ms} ms");
        }
        stage.frame(ms, Vec::new());
        let stacked = ["outer", "inner"].map(|name| is_stacked(&stage, name));
        assert_eq!(stacked, [true, true], "{ms} ms");
        assert_eq!(stage.focus().as_deref(), Some("deep.control"), "{ms} ms");
        stage.wait(400.0);
        inner.assert(&stage, &[false; 3], true, &format!("{ms} ms"));
        outer.assert(&stage, &[], true, &format!("{ms} ms"));
    }
}

/// What the user does in one frame, what the Popover tells, and what has the focus in the end.
type Slow = (&'static str, Does, &'static [bool], &'static str);

#[track_caller]
fn in_one_frame(is_open: bool, cases: &[Slow]) {
    for ms in FRAMES {
        for redraws in 0..=1 {
            for (name, events, told, focus) in cases {
                let (page, one) = (Page::default(), popover(false));
                let mut stage = page.stage(&one);
                stage.draws_at_most(3);
                stage.key(Key::Tab);
                stage.key(Key::Tab);
                assert_eq!(stage.focus().as_deref(), Some("one.control"));
                if is_open {
                    one.opens(&mut stage);
                }
                page.redraws.set(redraws);
                let events = events(&stage);
                stage.frame(ms, events);
                let about = format!("{name}, {ms} ms, {redraws} times more");
                assert_eq!(*one.events.borrow(), *told, "{about}");
                stage.wait(400.0);
                let is_open = told.last().copied().unwrap_or(is_open);
                one.assert(&stage, told, is_open, &about);
                assert_eq!(stage.focus().as_deref(), Some(*focus), "{about}");
            }
        }
    }
}

// Several things in one frame.

#[test]
fn each_press_on_a_trigger_and_each_dismissal_counts_in_its_order() {
    let cases: [Slow; 9] = [
        (
            "click, Escape",
            |stage| both(click(at(stage, "one")), key(Key::Escape)),
            &[true, false],
            "one.control",
        ),
        (
            "tap, Escape",
            |stage| both(tap(at(stage, "one")), key(Key::Escape)),
            &[true, false],
            "one.control",
        ),
        (
            "Enter, Escape",
            |_| both(key(Key::Enter), key(Key::Escape)),
            &[true, false],
            "one.control",
        ),
        (
            "Escape, click",
            |stage| both(key(Key::Escape), click(at(stage, "one"))),
            &[true],
            "first.control",
        ),
        (
            "two clicks",
            |stage| both(click(at(stage, "one")), click(at(stage, "one"))),
            &[true, false],
            "one.control",
        ),
        (
            "two taps",
            |stage| both(tap(at(stage, "one")), tap(at(stage, "one"))),
            &[true, false],
            "one.control",
        ),
        (
            "three clicks",
            |stage| {
                let at = at(stage, "one");
                [click(at), click(at), click(at)].concat()
            },
            &[true, false, true],
            "first.control",
        ),
        (
            "click, click beside",
            |stage| both(click(at(stage, "one")), click(NOWHERE)),
            &[true, false],
            "one.control",
        ),
        (
            "Enter, click beside",
            |_| both(key(Key::Enter), click(NOWHERE)),
            &[true, false],
            "one.control",
        ),
    ];
    in_one_frame(false, &cases);
}

#[test]
fn an_open_one_closes_and_opens_in_the_order_of_what_the_user_does() {
    let cases: [Slow; 8] = [
        (
            "Escape, click",
            |stage| both(key(Key::Escape), click(at(stage, "one"))),
            &[false, true],
            "first.control",
        ),
        (
            "click, Escape",
            |stage| both(click(at(stage, "one")), key(Key::Escape)),
            &[false],
            "one.control",
        ),
        (
            "two clicks",
            |stage| both(click(at(stage, "one")), click(at(stage, "one"))),
            &[false, true],
            "first.control",
        ),
        (
            "click beside, click",
            |stage| both(click(NOWHERE), click(at(stage, "one"))),
            &[false, true],
            "first.control",
        ),
        (
            "tap beside, tap",
            |stage| both(tap(NOWHERE), tap(at(stage, "one"))),
            &[false, true],
            "first.control",
        ),
        (
            "Escape, click, Escape",
            |stage| [key(Key::Escape), click(at(stage, "one")), key(Key::Escape)].concat(),
            &[false, true, false],
            "one.control",
        ),
        (
            "Escape, Enter",
            |_| both(key(Key::Escape), key(Key::Enter)),
            &[false, true],
            "first.control",
        ),
        (
            "Escape twice",
            |_| both(key(Key::Escape), key(Key::Escape)),
            &[false],
            "one.control",
        ),
    ];
    in_one_frame(true, &cases);
}

#[test]
fn a_trigger_and_a_dismissal_find_the_panel_that_is_open_then() {
    for ms in FRAMES {
        // The press on the second trigger closes the first one, and Escape the second.
        let page = Page::default();
        let one = One::new("one", pos2(120.0, 200.0));
        let other = One::new("other", pos2(500.0, 200.0));
        let mut stage = Stage::open(|ui| {
            for one in [&one, &other] {
                one.show(&page, ui, |ui| page.button(ui, &format!("in {}", one.name)));
            }
        });
        one.opens(&mut stage);
        let trigger = at(&stage, "other");
        stage.frame(ms, both(click(trigger), key(Key::Escape)));
        stage.wait(400.0);
        one.assert(&stage, &[false], false, "the click");
        other.assert(&stage, &[true, false], false, "the click and Escape");
        assert_eq!(stage.focus().as_deref(), Some("other.control"));

        // Also with the trigger inside a panel: Escape closes what it has opened, and not the outer one.
        let (page, outer, inner) = two();
        let mut stage = page.nested(&outer, &inner);
        outer.opens(&mut stage);
        let trigger = at(&stage, "inner");
        stage.frame(ms, both(click(trigger), key(Key::Escape)));
        stage.wait(400.0);
        inner.assert(&stage, &[true, false], false, "opened and closed");
        outer.assert(&stage, &[], true, "it stays");
        assert_eq!(stage.focus().as_deref(), Some("inner.control"));

        // Escape closes the inner one, and its trigger opens it again.
        inner.opens(&mut stage);
        stage.frame(ms, both(key(Key::Escape), click(trigger)));
        stage.wait(400.0);
        inner.assert(&stage, &[false, true], true, "closed and opened");
        outer.assert(&stage, &[], true, "it stays");
        assert_eq!(stage.focus().as_deref(), Some("deep.control"));

        // The trigger of the outer one closes the inner one when the button goes down, and then its own.
        inner.events.borrow_mut().clear();
        let trigger = at(&stage, "outer");
        stage.frame(ms, click(trigger));
        stage.wait(400.0);
        inner.assert(&stage, &[false], false, "a press outside");
        outer.assert(&stage, &[false], false, "its trigger");
        assert_eq!(stage.focus().as_deref(), Some("outer.control"));
    }
}

/// What the user does in one frame with an open panel, and what is pressed by it.
type Behind = (&'static str, Does, &'static [&'static str]);

/// A screen reader presses a control wherever the pointer and the focus are.
fn by_screen_reader(stage: &Stage<'_>, name: &str) -> Event {
    Event::AccessKitActionRequest(ActionRequest {
        action: Action::Click,
        target_tree: TreeId::ROOT,
        target_node: stage.id_of(&format!("{name}.control")).accesskit_id(),
        data: None,
    })
}

#[test]
fn of_two_that_open_in_one_frame_the_later_one_is_the_topmost() {
    let page = Page::default();
    let one = One::new("one", pos2(120.0, 200.0));
    let other = One::new("other", pos2(500.0, 200.0));
    let mut stage = Stage::open(|ui| {
        for one in [&one, &other] {
            one.show(&page, ui, |ui| page.button(ui, &format!("in {}", one.name)));
        }
    });
    let events = ["other", "one"].map(|name| by_screen_reader(&stage, name));
    stage.frame(16.0, events.into());
    let stack = panel_stack(&stage.ctx).panels.into_iter();
    let stack: Vec<_> = stack.map(|panel| panel.id).collect();
    assert_eq!(stack, ["other", "one"].map(Id::unique));
    assert_eq!(stage.focus().as_deref(), Some("in one.control"));
    stage.frame(16.0, key(Key::Escape));
    stage.wait(400.0);
    one.assert(&stage, &[true, false], false, "the topmost");
    other.assert(&stage, &[true], true, "the one below");
}

#[test]
fn when_the_application_opens_two_together_the_top_one_takes_the_focus() {
    let page = Page::default();
    let one = One::new("one", pos2(120.0, 200.0));
    let other = One::new("other", pos2(500.0, 200.0));
    let mut stage = Stage::open(|ui| {
        for one in [&one, &other] {
            one.show(&page, ui, |ui| page.button(ui, &format!("in {}", one.name)));
        }
    });
    one.open.set(true);
    other.open.set(true);
    stage.frame(16.0, Vec::new());
    assert_eq!(
        panel_stack(&stage.ctx).top().map(|top| top.id),
        Some(Id::unique("other"))
    );
    assert_eq!(stage.focus().as_deref(), Some("in other.control"));
}

#[test]
fn a_trigger_goes_with_the_panel_that_it_stands_in() {
    let (page, outer, inner) = two();
    let heard = Cell::new(0);
    let mut stage = Stage::open(|ui| {
        outer.show(&page, ui, |ui| {
            inner.show(&page, ui, |ui| page.button(ui, "deep"));
        });
        let escapes = ui.input(|input| input.num_presses(Key::Escape));
        heard.set(heard.get() + escapes);
    });
    outer.opens(&mut stage);
    let press = by_screen_reader(&stage, "inner");
    let events = [key(Key::Escape), vec![press], key(Key::Escape)];
    stage.frame(100.0, events.concat());
    stage.wait(400.0);
    outer.assert(&stage, &[false], false, "the first Escape");
    inner.assert(&stage, &[], false, "it was gone with the outer one");
    assert_eq!(heard.get(), 1, "the second Escape is that of the application");
}

#[test]
fn a_press_where_a_panel_has_just_stood_is_beside_the_one_below() {
    for ms in FRAMES {
        let (page, outer, inner) = two();
        let mut stage = both_open(&page, &outer, &inner);
        let inside = at(&stage, "deep");
        let below = stage.ctx.memory(|memory| memory.area_rect(Id::unique("outer")));
        assert!(below.is_some_and(|below| !below.contains(inside)));
        stage.frame(ms, both(key(Key::Escape), click(inside)));
        stage.wait(400.0);
        inner.assert(&stage, &[false], false, "Escape");
        outer.assert(&stage, &[false], false, "the click");
    }
}

// What comes behind the end of a panel.

#[test]
fn what_comes_behind_its_end_does_not_reach_the_content() {
    let cases: [Behind; 8] = [
        (
            "Escape, the lift",
            |stage| both(key(Key::Escape), vec![button(at(stage, "first"), false)]),
            &[],
        ),
        (
            "Escape, a click",
            |stage| both(key(Key::Escape), click(at(stage, "second"))),
            &[],
        ),
        (
            "Escape, a tap",
            |stage| both(key(Key::Escape), tap(at(stage, "second"))),
            &[],
        ),
        // Enter reaches the trigger, which has the focus by then.
        ("Escape, Enter", |_| both(key(Key::Escape), key(Key::Enter)), &[]),
        (
            "a click beside, Enter",
            |_| both(click(NOWHERE), key(Key::Enter)),
            &[],
        ),
        // What comes before it does.
        (
            "the lift, Escape",
            |stage| both(vec![button(at(stage, "first"), false)], key(Key::Escape)),
            &["first"],
        ),
        (
            "Enter, Escape",
            |_| both(key(Key::Enter), key(Key::Escape)),
            &["first"],
        ),
        (
            "a click on another Button",
            |stage| click(at(stage, "after")),
            &["after"],
        ),
    ];
    for ms in FRAMES {
        for (name, events, pressed) in &cases {
            let (page, one) = (Page::default(), popover(false));
            let mut stage = page.stage(&one);
            one.opens(&mut stage);
            if name.contains("the lift") {
                stage.press_down(at(&stage, "first"));
            }
            let events = events(&stage);
            stage.frame(ms, events);
            stage.wait(400.0);
            let about = format!("{name}, {ms} ms");
            assert_eq!(one.events.borrow().first(), Some(&false), "{about}");
            assert_eq!(*page.pressed.borrow(), *pressed, "{about}");
        }
    }
}

/// The lift must not activate the last control after Tab has led out of the panel.
#[test]
fn a_press_after_tab_past_the_last_control_does_not_reach_it() {
    for plain in [false, true] {
        for held in [false, true] {
            let (page, one) = (Page::default(), popover(false));
            let mut stage = Stage::open(|ui| {
                one.show(&page, ui, |ui| {
                    page.button(ui, "first");
                    if plain {
                        let response = ui.button("Last");
                        part(ui, "last.control", &response);
                        if response.clicked() {
                            page.pressed.borrow_mut().push("last".into());
                        }
                    } else {
                        page.button(ui, "last");
                    }
                });
                page.button_at(ui, "after", pos2(600.0, 100.0));
            });
            one.opens(&mut stage);
            stage.key(Key::Tab);
            assert_eq!(stage.focus().as_deref(), Some("last.control"));
            let last = at(&stage, "last");
            let press = if held {
                stage.press_down(last);
                vec![button(last, false)]
            } else {
                click(last)
            };
            let about = format!("plain {plain}, held {held}");
            stage.frame(100.0, both(key(Key::Tab), press));
            assert!(
                page.pressed.borrow().is_empty(),
                "{about}: {:?}",
                page.pressed.borrow()
            );
            stage.wait(400.0);
            one.assert(&stage, &[false], false, &about);
        }
    }
}

/// egui itself moves the focus for a Tab wherever that stands in the frame.
#[test]
fn a_tab_behind_its_end_does_not_lead_out_of_the_content() {
    for ms in FRAMES {
        let (page, one) = (Page::default(), popover(false));
        let mut stage = page.stage(&one);
        one.opens(&mut stage);
        stage.key(Key::Tab);
        assert_eq!(stage.focus().as_deref(), Some("second.control"));
        stage.frame(ms, both(key(Key::Escape), key(Key::Tab)));
        stage.wait(400.0);
        one.assert(&stage, &[false], false, "Escape");
        assert_eq!(stage.focus().as_deref(), Some("one.control"), "{ms} ms");
    }
}

/// Neither does it reach a widget of egui, which asks egui and not the kit.
#[test]
fn what_comes_behind_its_end_does_not_reach_a_widget_of_egui() {
    let (clicks, text) = (Cell::new(0), RefCell::new(String::new()));
    let (page, one) = (Page::default(), popover(false));
    let mut stage = Stage::open(|ui| {
        one.show(&page, ui, |ui| {
            let response = ui.button("Plain");
            clicks.set(clicks.get() + u32::from(response.clicked()));
            part(ui, "plain", &response);
            let response = ui.add(TextEdit::singleline(&mut *text.borrow_mut()));
            part(ui, "text", &response);
        });
    });
    one.opens(&mut stage);
    let place = stage.part("plain").center();
    stage.frame(100.0, both(key(Key::Escape), click(place)));
    stage.wait(400.0);
    one.assert(&stage, &[false], false, "Escape");
    assert_eq!(clicks.get(), 0);

    one.opens(&mut stage);
    stage.press_down(place);
    stage.frame(100.0, both(vec![button(place, false)], key(Key::Escape)));
    stage.wait(400.0);
    one.assert(&stage, &[false], false, "Escape");
    assert_eq!(clicks.get(), 1, "what comes before it does");

    one.opens(&mut stage);
    stage.click(stage.part("text").center());
    let events = [
        vec![Event::Text("in".into())],
        key(Key::Escape),
        vec![Event::Text("behind".into())],
    ];
    stage.frame(100.0, events.concat());
    stage.wait(400.0);
    one.assert(&stage, &[false], false, "Escape");
    assert_eq!(*text.borrow(), "in");
}

/// The first Escape belongs to the word in work, the next one to the panel.
#[test]
fn escape_cancels_a_composition_before_it_closes_the_panel() {
    let preedit = || {
        Event::Ime(egui::ImeEvent::Preedit {
            text: "ni".into(),
            active_range_chars: None,
        })
    };
    for kind in ["input", "textarea", "egui"] {
        for same_frame in [false, true] {
            let (text, page, one) = (RefCell::new(String::new()), Page::default(), popover(false));
            let mut stage = Stage::open(|ui| {
                one.show(&page, ui, |ui| {
                    let mut text = text.borrow_mut();
                    match kind {
                        "input" => {
                            Input::new(&mut text).label("Name").show(ui);
                        }
                        "textarea" => {
                            pickman_egui::Textarea::new(&mut text).label("Name").show(ui);
                        }
                        _ => {
                            let response = ui.text_edit_singleline(&mut *text);
                            part(ui, "control", &response);
                        }
                    }
                });
                page.redraw(ui);
            });
            one.opens(&mut stage);
            page.redraws.set(1);
            if same_frame {
                stage.frame(100.0, both(vec![preedit()], key(Key::Escape)));
            } else {
                stage.frame(16.0, vec![preedit()]);
                stage.rest();
                assert_eq!(*text.borrow(), "ni", "{kind}");
                stage.frame(16.0, key(Key::Escape));
            }
            let about = format!("{kind}, in one frame: {same_frame}");
            one.assert(&stage, &[], true, &about);
            assert_eq!(stage.focus().as_deref(), Some("control"), "{about}");
            assert_eq!(*text.borrow(), "", "{about}");
            stage.frame(16.0, key(Key::Escape));
            stage.wait(400.0);
            one.assert(&stage, &[false], false, &about);
            assert_eq!(stage.focus().as_deref(), Some("one.control"), "{about}");
        }
    }
}

#[test]
fn escape_after_a_committed_word_closes_the_panel() {
    let (text, page, one) = (RefCell::new(String::new()), Page::default(), popover(false));
    let mut stage = Stage::open(|ui| {
        one.show(&page, ui, |ui| {
            Input::new(&mut text.borrow_mut()).label("Name").show(ui);
        });
    });
    one.opens(&mut stage);
    let preedit = egui::ImeEvent::Preedit {
        text: "ni".into(),
        active_range_chars: None,
    };
    stage.frame(16.0, vec![Event::Ime(preedit)]);
    let commit = Event::Ime(egui::ImeEvent::Commit("に".into()));
    stage.frame(100.0, both(vec![commit], key(Key::Escape)));
    stage.wait(400.0);
    one.assert(&stage, &[false], false, "the word was already finished");
    assert_eq!(*text.borrow(), "に");
}

#[test]
fn escape_after_the_application_ends_a_composition_closes_the_panel() {
    let (text, page, one) = (RefCell::new(String::new()), Page::default(), popover(false));
    let mut stage = Stage::open(|ui| {
        one.show(&page, ui, |ui| {
            Input::new(&mut text.borrow_mut()).label("Name").show(ui);
        });
    });
    one.opens(&mut stage);
    let preedit = egui::ImeEvent::Preedit {
        text: "ni".into(),
        active_range_chars: None,
    };
    stage.frame(16.0, vec![Event::Ime(preedit)]);
    *text.borrow_mut() = "new".into();
    stage.rest();
    stage.frame(16.0, key(Key::Escape));
    stage.wait(400.0);
    one.assert(&stage, &[false], false, "the application ended the composition");
    assert_eq!(*text.borrow(), "new");
}

#[test]
fn an_empty_paste_or_text_does_not_end_a_composition_for_escape() {
    for empty in [
        Event::Paste(String::new()),
        Event::Text(String::new()),
        Event::Text("\n".into()),
        Event::Text("\r".into()),
        Event::Text("\r\n".into()),
    ] {
        let (text, page, one) = (RefCell::new(String::new()), Page::default(), popover(false));
        let mut stage = Stage::open(|ui| {
            one.show(&page, ui, |ui| {
                Input::new(&mut text.borrow_mut()).label("Name").show(ui);
            });
        });
        one.opens(&mut stage);
        let word = egui::ImeEvent::Preedit {
            text: "ni".into(),
            active_range_chars: None,
        };
        stage.frame(16.0, vec![Event::Ime(word)]);
        assert_eq!(*text.borrow(), "ni");
        stage.frame(16.0, both(vec![empty.clone()], key(Key::Escape)));
        one.assert(&stage, &[], true, &format!("{empty:?}"));
        assert_eq!(*text.borrow(), "");
    }
}

/// A letter or a paste takes the place of the unfinished word. So the word is over, and Escape belongs to the panel.
#[test]
fn escape_after_a_text_in_place_of_a_word_closes_the_panel() {
    for (typed, value) in [(Event::Text("a".into()), "a"), (Event::Paste("x".into()), "x")] {
        // In one frame, in two that follow each other, and with a quiet one between them.
        for frames in [
            vec![both(vec![typed.clone()], key(Key::Escape))],
            vec![vec![typed.clone()], key(Key::Escape)],
            vec![vec![typed.clone()], Vec::new(), key(Key::Escape)],
        ] {
            let (text, page, one) = (RefCell::new(String::new()), Page::default(), popover(false));
            let mut stage = Stage::open(|ui| {
                one.show(&page, ui, |ui| {
                    Input::new(&mut text.borrow_mut()).label("Name").show(ui);
                });
            });
            one.opens(&mut stage);
            let preedit = egui::ImeEvent::Preedit {
                text: "ni".into(),
                active_range_chars: None,
            };
            stage.frame(16.0, vec![Event::Ime(preedit)]);
            let about = format!("{frames:?}");
            for events in frames {
                stage.frame(16.0, events);
            }
            stage.wait(400.0);
            one.assert(&stage, &[false], false, &about);
            assert_eq!(*text.borrow(), value, "{about}");
            assert_eq!(stage.focus().as_deref(), Some("one.control"), "{about}");
        }
    }
}

/// The Input of the kit goes through the events by itself.
#[test]
fn an_input_takes_the_letters_before_its_end_and_none_behind() {
    for ms in FRAMES {
        let (text, page, one) = (RefCell::new(String::new()), Page::default(), popover(false));
        let mut stage = Stage::open(|ui| {
            one.show(&page, ui, |ui| {
                Input::new(&mut text.borrow_mut()).label("Name").show(ui);
            });
        });
        one.opens(&mut stage);
        assert_eq!(stage.focus().as_deref(), Some("control"));
        let events = [
            vec![Event::Text("in".into())],
            key(Key::Escape),
            vec![Event::Text("behind".into())],
        ];
        stage.frame(ms, events.concat());
        stage.wait(400.0);
        one.assert(&stage, &[false], false, "Escape");
        assert_eq!(*text.borrow(), "in", "{ms} ms");
        assert_eq!(stage.focus().as_deref(), Some("one.control"));
        // Open again, it goes on from there.
        one.opens(&mut stage);
        stage.frame(ms, vec![Event::Text("side".into())]);
        stage.rest();
        assert_eq!(text.borrow().len(), "inside".len(), "{ms} ms");
    }
}

/// Each panel gets what came before its own Escape. Nothing that the outer one has already put aside counts twice.
#[test]
fn a_field_in_a_nested_panel_keeps_the_letters_before_the_first_of_two_escapes() {
    for passes in [1, 2] {
        let (page, outer, inner) = two();
        let text = RefCell::new(String::new());
        let heard = RefCell::new(Vec::new());
        let mut stage = Stage::open(|ui| {
            outer.show(&page, ui, |ui| {
                inner.show(&page, ui, |ui| {
                    Input::new(&mut text.borrow_mut()).label("Name").show(ui);
                });
            });
            ui.input(|input| heard.borrow_mut().extend(input.events.clone()));
        });
        outer.opens(&mut stage);
        inner.opens(&mut stage);
        stage.draws_at_most(passes);
        let events = [
            vec![Event::Text("before".into())],
            key(Key::Escape),
            vec![Event::Text("between".into())],
            key(Key::Escape),
            vec![Event::Text("after".into())],
        ];
        stage.frame(100.0, events.concat());
        assert_eq!(*text.borrow(), "before", "{passes} passes");
        let left = events
            .concat()
            .into_iter()
            .filter(|event| !matches!(event, Event::Key { pressed: true, .. }));
        assert_eq!(*heard.borrow(), left.collect::<Vec<_>>());
        stage.wait(400.0);
        inner.assert(&stage, &[false], false, "first Escape");
        outer.assert(&stage, &[false], false, "second Escape");
    }
}

#[test]
fn a_key_taken_after_escape_does_not_cost_the_field_a_letter_before_it() {
    let (page, one) = (Page::default(), popover(false));
    let text = RefCell::new(String::new());
    let mut stage = Stage::open(|ui| {
        ui.input_mut(|input| input.consume_key(egui::Modifiers::NONE, Key::B));
        one.show(&page, ui, |ui| {
            Input::new(&mut text.borrow_mut()).label("Name").show(ui);
        });
    });
    one.opens(&mut stage);
    let events = [vec![Event::Text("in".into())], key(Key::Escape), key(Key::B)];
    stage.frame(100.0, events.concat());
    assert_eq!(*text.borrow(), "in");
}

/// The page hears all of the frame, and so does what the application draws behind the panel.
#[test]
fn what_comes_behind_its_end_reaches_the_rest() {
    let (page, one, heard) = (Page::default(), popover(false), RefCell::new(Vec::new()));
    let mut stage = Stage::open(|ui| {
        one.show(&page, ui, |ui| {
            page.button(ui, "first");
            ui.input_mut(|input| input.consume_key(egui::Modifiers::NONE, Key::A));
        });
        page.button_at(ui, "after", pos2(600.0, 100.0));
        let keys = ui.input(|input| {
            let keys = input.events.iter().filter_map(|event| match event {
                Event::Key {
                    key, pressed: true, ..
                } => Some(*key),
                _ => None,
            });
            keys.collect::<Vec<_>>()
        });
        heard.borrow_mut().extend(keys);
    });
    one.opens(&mut stage);
    let down = |key| key_event(key, true, false);
    let keys = [Key::A, Key::B, Key::Escape, Key::C].map(down);
    let after = at(&stage, "after");
    stage.frame(100.0, both(keys.into(), click(after)));
    stage.wait(400.0);
    one.assert(&stage, &[false], false, "Escape");
    assert_eq!(*page.pressed.borrow(), ["after"]);
    assert_eq!(*heard.borrow(), [Key::B, Key::C], "what the panel has not taken");
}

// The focus of several panels at once, and that of the application.

/// The content of the outer one comes with it, and so does the Popover in there. That is open from its first moment on
/// the page, so it stands there and takes no focus, as on the web.
#[test]
fn an_outer_one_that_opens_has_the_focus_also_with_an_open_one_in_it() {
    for redraws in 0..=2 {
        for ms in FRAMES {
            let (page, outer, inner) = two();
            let mut stage = page.nested(&outer, &inner);
            stage.draws_at_most(4);
            page.redraws.set(redraws);
            outer.open.set(true);
            inner.open.set(true);
            for how in ["at once", "again", "again while they leave"] {
                stage.frame(ms, Vec::new());
                stage.frame(ms, Vec::new());
                let about = format!("{how}, {ms} ms, {redraws} times more");
                assert_eq!(stage.focus().as_deref(), Some("first.control"), "{about}");
                stage.wait(400.0);
                assert_eq!(stage.focus().as_deref(), Some("first.control"), "{about}");
                assert_eq!(
                    panel_stack(&stage.ctx).top().map(|top| top.id),
                    Some(Id::unique("inner"))
                );
                outer.open.set(false);
                stage.frame(16.0, Vec::new());
                if how == "at once" {
                    stage.wait(400.0);
                }
                outer.open.set(true);
                inner.open.set(true);
            }
        }
    }
}

#[test]
fn a_control_that_the_application_gives_the_focus_wins() {
    for redraws in 0..=2 {
        for wanted in ["before", "second", "after"] {
            let (page, one, asks) = (Page::default(), popover(false), Cell::new(false));
            let mut stage = Stage::open(|ui| {
                let button = |ui: &mut Ui, name: &str| {
                    let answer = use_as(ui, name, |ui| Button::new(name).show(ui));
                    // It asks once, and not again when egui draws the frame anew.
                    if name == wanted && asks.take() {
                        answer.response.request_focus();
                    }
                };
                button(ui, "before");
                one.show(&page, ui, |ui| {
                    button(ui, "first");
                    button(ui, "second");
                });
                let place = Rect::from_min_size(pos2(600.0, 100.0), vec2(100.0, 40.0));
                ui.scope_builder(UiBuilder::new().max_rect(place), |ui| button(ui, "after"));
                page.redraw(ui);
            });
            stage.draws_at_most(4);
            page.redraws.set(redraws);
            for how in ["its first time", "again"] {
                asks.set(true);
                one.open.set(true);
                stage.frame(16.0, Vec::new());
                let focus = Some(format!("{wanted}.control"));
                let about = format!("{how}, {redraws} times more");
                assert_eq!(stage.focus(), focus, "{about}");
                stage.wait(400.0);
                assert_eq!(stage.focus(), focus, "{about}");
                one.open.set(false);
                stage.wait(400.0);
                // To another control, so that the next wish is a change.
                stage.key(Key::Tab);
            }
        }
    }
}

/// Neither is a Tab of the user.
#[test]
fn a_panel_that_opens_while_the_user_presses_tab_takes_the_focus() {
    for ms in FRAMES {
        let (page, one) = (Page::default(), popover(false));
        let mut stage = page.stage(&one);
        assert_eq!(stage.focus(), None);
        one.open.set(true);
        stage.frame(ms, key(Key::Tab));
        stage.wait(400.0);
        assert_eq!(stage.focus().as_deref(), Some("first.control"), "{ms} ms");
        one.assert(&stage, &[], true, "the application did it");
    }
}

/// A press gives a Button the focus too. That is no wish of the application.
#[test]
fn a_button_of_the_application_that_opens_it_does_not_keep_the_focus() {
    let (page, one) = (Page::default(), popover(false));
    let mut stage = Stage::open(|ui| {
        if use_as(ui, "opens", |ui| Button::new("Open").show(ui)).pressed() {
            one.open.set(true);
        }
        one.show(&page, ui, |ui| page.button(ui, "first"));
    });
    let opens = at(&stage, "opens");
    for ms in FRAMES {
        stage.frame(ms, click(opens));
        stage.wait(400.0);
        assert_eq!(stage.focus().as_deref(), Some("first.control"), "{ms} ms");
        stage.key(Key::Escape);
        stage.wait(400.0);
    }
}

// A panel inside one that leaves.

#[test]
fn an_inner_one_is_told_once_when_the_outer_one_begins_to_leave() {
    type Closes = fn(&One, &mut Stage<'_>, f64);
    let ways: [(&str, Closes, &[bool]); 3] = [
        (
            "the application",
            |outer, stage, ms| {
                outer.open.set(false);
                stage.frame(ms, Vec::new());
            },
            &[],
        ),
        (
            "its trigger, from which the focus never went away",
            |_, stage, ms| {
                let trigger = stage.id_of("outer.control");
                stage.ctx.memory_mut(|memory| memory.request_focus(trigger));
                stage.rest();
                stage.frame(ms, key(Key::Enter));
                stage.frame(ms, Vec::new());
            },
            &[false],
        ),
        (
            "Tab from its last control",
            |_, stage, ms| {
                let last = stage.id_of("last.control");
                stage.ctx.memory_mut(|memory| memory.request_focus(last));
                stage.rest();
                stage.frame(ms, key(Key::Tab));
                stage.frame(ms, Vec::new());
            },
            &[false],
        ),
    ];
    for redraws in 0..=2 {
        for ms in [0.0, 16.0, 60.0] {
            for (name, closes, told) in &ways {
                let (page, outer, inner) = two();
                let deepest = One {
                    side: PopoverSide::Right,
                    ..One::new("deepest", pos2(500.0, 400.0))
                };
                let mut stage = Stage::open(|ui| {
                    outer.show(&page, ui, |ui| {
                        inner.show(&page, ui, |ui| {
                            page.button(ui, "deep");
                            deepest.show(&page, ui, |ui| page.button(ui, "deeper"));
                        });
                        page.button(ui, "last");
                    });
                    page.redraw(ui);
                });
                stage.draws_at_most(4);
                [&outer, &inner, &deepest]
                    .iter()
                    .for_each(|one| one.opens(&mut stage));
                page.redraws.set(redraws);
                closes(&outer, &mut stage, ms);
                let about = format!("{name}, {ms} ms, {redraws} times more");
                // Already now, and not when they are gone.
                for one in [&inner, &deepest] {
                    assert_eq!(*one.events.borrow(), [false], "{}: {about}", one.name);
                }
                assert_eq!(*outer.events.borrow(), *told, "{about}");
                assert!(stage.nodes(Role::Dialog).is_empty(), "{about}");
                assert!(panel_stack(&stage.ctx).panels.is_empty(), "{about}");

                // It turns round without them.
                stage.frame(16.0, Vec::new());
                outer.open.set(true);
                stage.wait(400.0);
                outer.assert(&stage, told, true, &about);
                inner.assert(&stage, &[false], false, &about);
                deepest.assert(&stage, &[false], false, &about);
                assert_eq!(stage.focus().as_deref(), Some("inner.control"), "{about}");
            }
        }
    }
}

/// Its content is asked once more for that, and hears nothing of what the user does meanwhile.
#[test]
fn a_content_that_is_drawn_for_the_last_time_gets_no_press() {
    for passes in [1, 2] {
        let (page, outer, inner) = two();
        let mut stage = both_open(&page, &outer, &inner);
        stage.draws_at_most(passes);
        page.pressed.borrow_mut().clear();
        let events = both(click(at(&stage, "first")), key(Key::Enter));
        outer.open.set(false);
        stage.frame(16.0, events);
        stage.wait(400.0);
        assert!(page.pressed.borrow().is_empty(), "{:?}", page.pressed.borrow());
        outer.assert(&stage, &[], false, "the application did it");
        inner.assert(&stage, &[false], false, "with the outer one");
        assert_eq!(stage.focus().as_deref(), Some("outer.control"));
        assert!(stage.is_at_rest());
    }
}

// What stays behind.

/// What egui and the kit remember. The list of the areas is left out: egui never takes one out of it.
fn all_values(stage: &Stage<'_>) -> [usize; 2] {
    [stage.ctx.data(|data| data.len()), remembered(&stage.ctx)]
}

#[test]
fn a_focused_input_in_a_panel_leaves_no_marker_behind() {
    field_leaves_nothing(false);
}

#[test]
fn a_focused_textarea_in_a_panel_leaves_no_marker_or_scroll_area_behind() {
    field_leaves_nothing(true);
}

fn field_leaves_nothing(multiline: bool) {
    let (page, open, opening) = (Page::default(), Cell::new(false), Cell::new(0));
    let text = RefCell::new("Text\n".repeat(20));
    let mut stage = Stage::open(|ui| {
        let mut value = open.get();
        let id = Id::unique(("panel", opening.get()));
        Popover::new("Settings")
            .id(id)
            .open(&mut value)
            .trigger(|ui| page.button(ui, "trigger"))
            .show(ui, |ui| {
                if multiline {
                    pickman_egui::Textarea::new(&mut text.borrow_mut())
                        .label("Notes")
                        .show(ui);
                } else {
                    Input::new(&mut text.borrow_mut()).label("Name").show(ui);
                }
            });
        open.set(value);
    });
    let before = all_values(&stage);
    for times in 1..=3 {
        opening.set(times);
        stage.rest();
        open.set(true);
        stage.wait(400.0);
        assert!(stage.ctx.text_edit_focused());
        let field = stage.id_of("control");
        match times {
            1 => open.set(false),
            2 => stage.frame(16.0, key(Key::Escape)),
            _ => stage.frame(16.0, click(NOWHERE)),
        }
        stage.wait(400.0);
        let marker = egui::text_edit::TextEditState::load(&stage.ctx, field).is_some();
        assert_eq!(
            (all_values(&stage), marker),
            (before, false),
            "multiline {multiline}, opening {times}"
        );
    }
}

#[test]
fn a_panel_and_what_was_held_down_in_it_leave_nothing_behind() {
    type Place = fn(&Stage<'_>) -> Pos2;
    let places: [(&str, Place); 3] = [
        ("nowhere", |_| NOWHERE),
        ("a control", |stage| at(stage, "control")),
        ("the scroll bar", |stage| {
            stage.part("panel").right_center() - vec2(4.0, 0.0)
        }),
    ];
    // Whether each opening has a panel of its own.
    for is_other in [false, true] {
        for (name, place) in places {
            let (page, open, opening) = (Page::default(), Cell::new(false), Cell::new(0));
            let mut stage = Stage::open(|ui| {
                let mut value = open.get();
                let id = Id::unique(("panel", if is_other { opening.get() } else { 0 }));
                let popover = Popover::new("Settings").id(id).open(&mut value);
                popover.trigger(|ui| page.button(ui, "trigger")).show(ui, |ui| {
                    let id = Id::unique(("control", opening.get()));
                    use_as(ui, "control", |ui| Button::new("Apply").id(id).show(ui));
                    ui.allocate_space(vec2(10.0, 900.0));
                });
                open.set(value);
            });
            let mut first = None;
            for times in 1..=5 {
                opening.set(times);
                open.set(true);
                stage.wait(300.0);
                let place = place(&stage);
                stage.point(place);
                stage.wait(300.0);
                // It is held down while the panel closes, and lets go when nothing of it is left.
                stage.frame(16.0, vec![button(place, true)]);
                open.set(false);
                stage.wait(400.0);
                stage.frame(16.0, vec![button(place, false), Event::PointerGone]);
                stage.wait(400.0);
                let now = all_values(&stage);
                let first = *first.get_or_insert(now);
                assert_eq!(now, first, "opening {times}, another panel {is_other}, on {name}");
            }
        }
    }
}
