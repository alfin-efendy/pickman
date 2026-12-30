//! What the user does in one frame, or in two that follow each other, counts one after the other. The frames of
//! these tests hold what a slow application gets, and no quiet frame stands between them.

use std::cell::{Cell, RefCell};

use egui::accesskit::Role;
use egui::{Event, Id, Key, Pos2, Rect, Ui, UiBuilder, pos2, vec2};
use pickman_egui::shared::{panel_stack, part, remembered, use_as};
use pickman_egui::{Button, ButtonSize, Popover, PopoverEvent, PopoverSide};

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
}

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

/// A key goes down and up again.
fn key(key: Key) -> Vec<Event> {
    vec![key_event(key, true, false), key_event(key, false, false)]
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
    let ways: [(&str, fn(&Stage<'_>) -> Vec<Event>, usize); 6] = [
        ("Escape", |_| key(Key::Escape), 1),
        ("the trigger", |stage| click(at(stage, "one")), 1),
        ("outside", |_| click(NOWHERE), 1),
        ("Tab", |_| key(Key::Tab), 2),
        ("Shift and Tab", |_| vec![tab_back()], 1),
        ("no trigger", |_| Vec::new(), 1),
    ];
    for is_own in [true, false] {
        for redraws in 0..=2 {
            for ms in [0.0, 60.0] {
                for (name, events, times) in &ways {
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

fn two() -> (Page, One, One) {
    let inner = One {
        side: PopoverSide::Right,
        ..One::new("inner", pos2(320.0, 300.0))
    };
    (Page::default(), One::new("outer", pos2(300.0, 200.0)), inner)
}
