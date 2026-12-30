//! The trigger of an open panel changes while the user holds it, and behind the lift comes something that depends on
//! whether that was a press. Each acts in its turn, as if it had come in a frame of its own.

use std::cell::{Cell, RefCell};

use egui::{Event, Id, Key, Pos2, Rect, TouchDeviceId, TouchId, TouchPhase, Ui, UiBuilder, pos2, vec2};
use pickman_egui::shared::{panel_stack, use_as};
use pickman_egui::{Button, ButtonSize, Input, Popover, PopoverEvent, PopoverSide};

use crate::stage::{Stage, button, key_event, tab_back};

/// Beside every control and every panel.
const NOWHERE: Pos2 = pos2(60.0, 560.0);

/// Longer than any movement, in milliseconds.
const LONG: f64 = 400.0;

const NAMES: [&str; 3] = ["left", "middle", "right"];

/// What becomes of the trigger of the topmost panel while the user holds it.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
enum Turns {
    #[default]
    Stays,
    Disabled,
    Gone,
    Moved,
    /// Another Button stands in its place, with an id of its own or with the one of the place.
    Other,
    OtherWithItsId,
    /// It was disabled for a frame, and is not any more.
    EnabledAgain,
}

/// Where the panels stand.
#[derive(Clone, Copy, Debug, PartialEq)]
enum Stand {
    /// So many side by side.
    Beside(usize),
    /// The second one is opened from inside the first.
    Within,
}

struct App {
    stand: Stand,
    /// Whether the topmost panel is drawn before the others.
    is_reversed: bool,
    /// Whether a text field stands in the first panel. Then keys and presses have their turns in any case.
    has_text: bool,
    turns: Cell<Turns>,
    /// Whether the application opens again what the user has closed.
    refuses: Cell<bool>,
    open: [Cell<bool>; 3],
    text: RefCell<String>,
    heard: RefCell<Vec<String>>,
}

/// What came of it.
#[derive(Debug, PartialEq)]
struct Came {
    heard: Vec<String>,
    open: [bool; 3],
    text: String,
    focus: Option<String>,
}

impl App {
    fn new(stand: Stand, is_reversed: bool, has_text: bool) -> Self {
        Self {
            stand,
            is_reversed,
            has_text,
            turns: Cell::default(),
            refuses: Cell::default(),
            open: Default::default(),
            text: RefCell::default(),
            heard: RefCell::default(),
        }
    }

    fn count(&self) -> usize {
        match self.stand {
            Stand::Beside(count) => count,
            Stand::Within => 2,
        }
    }

    fn top(&self) -> usize {
        self.count() - 1
    }

    fn hear(&self, what: String) {
        self.heard.borrow_mut().push(what);
    }

    fn trigger(&self, ui: &mut Ui, at: usize) {
        let name = NAMES[at];
        let turns = if at == self.top() {
            self.turns.get()
        } else {
            Turns::Stays
        };
        let place = ui.max_rect();
        let show = |ui: &mut Ui, button: Button<'_>| {
            use_as(ui, name, |ui| button.size(ButtonSize::Sm).show(ui));
        };
        match turns {
            Turns::Stays | Turns::EnabledAgain => show(ui, Button::new(name)),
            Turns::Disabled => show(ui, Button::new(name).disabled(true)),
            Turns::Gone => (),
            Turns::Moved => {
                let away = UiBuilder::new().max_rect(place.translate(vec2(0.0, 300.0)));
                ui.scope_builder(away, |ui| show(ui, Button::new(name)));
            }
            Turns::Other => show(ui, Button::new("Other").id(Id::unique("other"))),
            Turns::OtherWithItsId => show(ui, Button::new("Other")),
        }
    }

    fn panel(&self, ui: &mut Ui, at: usize) {
        let name = NAMES[at];
        let is_inner = at == 1 && self.stand == Stand::Within;
        let place = Rect::from_min_size(pos2(120.0 + 220.0 * at as f32, 120.0), vec2(120.0, 40.0));
        let place = if is_inner {
            ui.available_rect_before_wrap()
        } else {
            place
        };
        let mut open = self.open[at].get();
        let answer = ui.scope_builder(UiBuilder::new().max_rect(place), |ui| {
            let side = if is_inner {
                PopoverSide::Right
            } else {
                PopoverSide::Bottom
            };
            let popover = Popover::new(name).id(Id::unique(name)).open(&mut open).side(side);
            popover.trigger(|ui| self.trigger(ui, at)).show(ui, |ui| {
                let inside = Button::new("Do it").size(ButtonSize::Sm);
                if use_as(ui, &format!("in {name}"), |ui| inside.show(ui)).pressed() {
                    self.hear(format!("in {name}"));
                }
                if at == 0 && self.has_text {
                    let mut text = self.text.borrow_mut();
                    use_as(ui, "text", |ui| Input::new(&mut text).label("Text").show(ui));
                }
                if at == 0 && self.stand == Stand::Within {
                    self.panel(ui, 1);
                }
            })
        });
        self.open[at].set(open || self.refuses.get());
        for PopoverEvent::OpenChange(to) in answer.inner.events {
            self.hear(format!("{name}={to}"));
        }
    }

    fn show(&self, ui: &mut Ui) {
        let count = match self.stand {
            Stand::Beside(count) => count,
            Stand::Within => 1,
        };
        let mut order: Vec<_> = (0..count).collect();
        if self.is_reversed {
            order.reverse();
        }
        for at in order {
            self.panel(ui, at);
        }
        // What nobody else has taken is a key of the application.
        let escapes = ui.input(|input| {
            let events = input.events.iter();
            let escapes = events.filter(|event| {
                matches!(
                    event,
                    Event::Key {
                        key: Key::Escape,
                        pressed: true,
                        ..
                    }
                )
            });
            escapes.count()
        });
        for _ in 0..escapes {
            self.hear("Escape".to_owned());
        }
    }

    /// The window, and where the trigger of the topmost panel stands in it.
    fn stage(&self, passes: usize) -> (Stage<'_>, Pos2) {
        let mut stage = Stage::open(|ui| self.show(ui));
        stage.draws_at_most(passes);
        self.opens(&mut stage);
        let trigger = stage.part(&format!("{}.control", NAMES[self.top()]));
        (stage, trigger.center())
    }

    /// Opens all of them, the topmost one last. Nothing stays of the time before.
    fn opens(&self, stage: &mut Stage<'_>) {
        self.turns.set(Turns::Stays);
        self.open.iter().for_each(|open| open.set(false));
        stage.frame(LONG, vec![Event::PointerGone]);
        stage.frame(LONG, Vec::new());
        for open in &self.open[..self.count()] {
            open.set(true);
            stage.frame(LONG, Vec::new());
            stage.frame(LONG, Vec::new());
        }
        let top = Some(Id::unique(NAMES[self.top()]));
        assert_eq!(panel_stack(&stage.ctx).top().map(|top| top.id), top);
        self.text.borrow_mut().clear();
        self.heard.borrow_mut().clear();
    }

    /// Holds the trigger of the topmost one while that `turns`, and sends these frames.
    fn after(&self, stage: &mut Stage<'_>, held: &Held, turns: Turns, frames: &[Vec<Event>]) -> Came {
        self.opens(stage);
        self.after_opening(stage, held, turns, frames)
    }

    fn after_opening(&self, stage: &mut Stage<'_>, held: &Held, turns: Turns, frames: &[Vec<Event>]) -> Came {
        let trigger = format!("{}.control", NAMES[self.top()]);
        if held.is_key {
            let id = stage.id_of(&trigger);
            stage.ctx.memory_mut(|memory| memory.request_focus(id));
            stage.rest();
        } else {
            let at = stage.part(&trigger).center();
            stage.frame(16.0, vec![Event::PointerMoved(at)]);
            stage.frame(16.0, (held.down)(at));
        }
        assert!(self.heard.take().is_empty(), "nothing has closed yet");
        if turns == Turns::EnabledAgain {
            self.turns.set(Turns::Disabled);
            stage.frame(16.0, Vec::new());
        }
        self.turns.set(turns);
        if held.is_key {
            // Without the focus of before, Enter is no press. What comes behind it finds what the user has seen.
            stage.frame(16.0, Vec::new());
        }
        for events in frames {
            stage.frame(16.0, events.clone());
        }
        stage.rest();
        stage.frame(LONG, Vec::new());
        stage.rest();
        Came {
            heard: self.heard.take(),
            open: self.open.each_ref().map(Cell::get),
            text: self.text.borrow().clone(),
            focus: stage.focus(),
        }
    }
}

/// How the user presses the trigger: what comes before it changes, and what comes with the change.
struct Held {
    name: &'static str,
    is_key: bool,
    down: fn(Pos2) -> Vec<Event>,
    lift: fn(Pos2) -> Vec<Event>,
}

fn touch(phase: TouchPhase, pos: Pos2) -> Event {
    Event::Touch {
        device_id: TouchDeviceId(0),
        id: TouchId(1),
        phase,
        pos,
        force: None,
    }
}

const HOLDS: [Held; 3] = [
    Held {
        name: "the mouse",
        is_key: false,
        down: |at| vec![button(at, true)],
        lift: |at| vec![button(at, false)],
    },
    Held {
        name: "a finger",
        is_key: false,
        down: |at| vec![touch(TouchPhase::Start, at), button(at, true)],
        lift: |at| vec![touch(TouchPhase::End, at), button(at, false), Event::PointerGone],
    },
    Held {
        name: "Enter",
        is_key: true,
        down: |_| Vec::new(),
        lift: |_| key(Key::Enter),
    },
];

const TURNS: [Turns; 7] = [
    Turns::Stays,
    Turns::Disabled,
    Turns::Gone,
    Turns::Moved,
    Turns::Other,
    Turns::OtherWithItsId,
    Turns::EnabledAgain,
];

fn click(at: Pos2) -> Vec<Event> {
    vec![Event::PointerMoved(at), button(at, true), button(at, false)]
}

fn key(key: Key) -> Vec<Event> {
    vec![key_event(key, true, false), key_event(key, false, false)]
}

/// What comes behind the lift.
fn behind(at: Pos2) -> Vec<(&'static str, Vec<Event>)> {
    vec![
        ("Escape", key(Key::Escape)),
        ("Tab", key(Key::Tab)),
        (
            "Shift and Tab",
            vec![tab_back(), key_event(Key::Tab, false, false)],
        ),
        ("a click beside", click(NOWHERE)),
        ("a click on the trigger", click(at)),
        ("a letter", vec![Event::Text("x".to_owned())]),
    ]
}

#[test]
fn escape_behind_the_lift_on_a_disabled_trigger_closes_the_topmost_panel_alone() {
    for (stand, wanted) in [
        (Stand::Beside(1), "left=false"),
        (Stand::Beside(2), "middle=false"),
        (Stand::Beside(3), "right=false"),
        (Stand::Within, "middle=false"),
    ] {
        for is_reversed in [false, true] {
            for passes in [2, 1] {
                let app = App::new(stand, is_reversed, false);
                let (mut stage, at) = app.stage(passes);
                for held in &HOLDS {
                    let frame = [(held.lift)(at), key(Key::Escape)].concat();
                    let came = app.after(&mut stage, held, Turns::Disabled, &[frame]);
                    let about = format!(
                        "{stand:?}, {}, reversed: {is_reversed}, {passes} passes",
                        held.name
                    );
                    assert_eq!(came.heard, [wanted], "{about}");
                }
            }
        }
    }
}

#[test]
fn whatever_becomes_of_the_trigger_what_comes_behind_the_lift_acts_in_its_turn() {
    let [mouse, finger, enter] = &HOLDS;
    for (stand, held, passes, has_text) in [
        (Stand::Beside(1), mouse, 1, false),
        (Stand::Beside(2), mouse, 2, false),
        (Stand::Beside(2), enter, 1, false),
        (Stand::Within, finger, 2, true),
    ] {
        let app = App::new(stand, false, has_text);
        let (mut stage, at) = app.stage(passes);
        for turns in TURNS {
            for (name, then) in behind(at) {
                let lift = (held.lift)(at);
                let at_once = [lift.clone(), then.clone()].concat();
                let one_by_one = app.after(&mut stage, held, turns, &[lift, then]);
                let at_once = app.after(&mut stage, held, turns, &[at_once]);
                let about = format!(
                    "{stand:?}, {}, {turns:?}, then {name}, {passes} passes",
                    held.name
                );
                assert_eq!(at_once, one_by_one, "{about}");
            }
        }
    }
}

/// With one pass, the panel is out of the stack until the application shows it again.
#[test]
fn it_does_so_too_when_the_application_has_just_refused_a_close() {
    let app = App::new(Stand::Beside(1), false, false);
    let (mut stage, at) = app.stage(1);
    let [mouse, ..] = &HOLDS;
    let lift = (mouse.lift)(at);
    let escape = || key(Key::Escape);
    let mut after = |frames: &[Vec<Event>]| {
        app.refuses.set(false);
        app.opens(&mut stage);
        app.refuses.set(true);
        app.after_opening(&mut stage, mouse, Turns::Disabled, frames)
    };
    let one_by_one = after(&[escape(), lift.clone(), escape()]);
    assert_eq!(one_by_one.heard, ["left=false", "left=false"]);
    let at_once = after(&[escape(), [lift, escape()].concat()]);
    assert_eq!(at_once, one_by_one);
}

/// The trigger is pressed with Space too, but not while the focus is in a text field.
#[test]
fn a_space_in_a_text_ends_no_frame() {
    let app = App::new(Stand::Beside(1), false, true);
    let (mut stage, _) = app.stage(2);
    let field = stage.id_of("text.control");
    stage.ctx.memory_mut(|memory| memory.request_focus(field));
    stage.rest();
    let types = |key: Key, text: &str| {
        let text = Event::Text(text.to_owned());
        vec![key_event(key, true, false), text, key_event(key, false, false)]
    };
    let events = [types(Key::A, "a"), types(Key::Space, " "), types(Key::B, "b")].concat();
    stage.frame(100.0, events);
    assert_eq!(*app.text.borrow(), "a b");
}
