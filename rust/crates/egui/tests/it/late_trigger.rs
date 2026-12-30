//! The trigger of an open panel changes while the user holds it, and behind the lift comes something that closes a
//! panel. Which one that is depends on whether the lift was still a press, and only the trigger knows it.

use std::cell::{Cell, RefCell};

use egui::{Event, Id, Key, Pos2, Rect, TouchDeviceId, TouchId, TouchPhase, Ui, UiBuilder, pos2, vec2};
use pickman_egui::shared::{panel_stack, use_as};
use pickman_egui::{Button, ButtonSize, Input, Popover, PopoverEvent, PopoverSide};

use crate::stage::{Stage, button, key_event};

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

/// Those that take no press any more, while the panel stands there as before.
const TAKES_NONE: [Turns; 5] = [
    Turns::Disabled,
    Turns::Moved,
    Turns::Other,
    Turns::OtherWithItsId,
    Turns::EnabledAgain,
];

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
    turns: Cell<Turns>,
    /// Whether the application opens again what the user has closed.
    refuses: Cell<bool>,
    open: [Cell<bool>; 3],
    /// In the first panel.
    text: RefCell<String>,
    heard: RefCell<Vec<String>>,
    /// How often Escape has reached the application itself.
    escapes: Cell<usize>,
}

impl App {
    fn new(stand: Stand, is_reversed: bool) -> Self {
        Self {
            stand,
            is_reversed,
            turns: Cell::default(),
            refuses: Cell::default(),
            open: Default::default(),
            text: RefCell::default(),
            heard: RefCell::default(),
            escapes: Cell::default(),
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
                if at == 0 {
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
        let escapes = ui.input(|input| input.num_presses(Key::Escape));
        self.escapes.set(self.escapes.get() + escapes);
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

    /// Holds the trigger of the topmost one while that `turns`, and sends these frames. Gives what the application has
    /// heard, and holds that its values say the same.
    #[track_caller]
    fn after(&self, stage: &mut Stage<'_>, held: &Held, turns: Turns, frames: &[Vec<Event>]) -> Vec<String> {
        self.opens(stage);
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
        assert!(self.heard.borrow().is_empty(), "nothing has closed yet");
        if turns == Turns::EnabledAgain {
            self.turns.set(Turns::Disabled);
            stage.frame(16.0, Vec::new());
        }
        self.turns.set(turns);
        for events in frames {
            stage.frame(16.0, events.clone());
        }
        // At most one more frame, and all of it is done.
        stage.frame(16.0, Vec::new());
        let heard = self.heard.borrow().clone();
        stage.rest();
        stage.frame(LONG, Vec::new());
        assert_eq!(*self.heard.borrow(), heard, "nothing comes later");
        for (at, name) in NAMES.iter().enumerate().take(self.count()) {
            let mut said = heard.iter().rev().filter(|said| said.starts_with(name));
            let is_open = said.next().is_none_or(|last| last.ends_with("true"));
            assert_eq!(self.open[at].get(), is_open, "{name}");
        }
        heard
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

const STANDS: [Stand; 4] = [
    Stand::Beside(1),
    Stand::Beside(2),
    Stand::Beside(3),
    Stand::Within,
];

fn click(at: Pos2) -> Vec<Event> {
    vec![Event::PointerMoved(at), button(at, true), button(at, false)]
}

fn key(key: Key) -> Vec<Event> {
    vec![key_event(key, true, false), key_event(key, false, false)]
}

/// All in one frame, in two that follow each other, and with a quiet one between them.
fn frames(lift: Vec<Event>, then: Vec<Event>) -> [Vec<Vec<Event>>; 3] {
    [
        vec![[lift.clone(), then.clone()].concat()],
        vec![lift.clone(), then.clone()],
        vec![lift, Vec::new(), then],
    ]
}

#[test]
fn a_dismissal_behind_the_lift_on_a_trigger_that_takes_none_closes_the_topmost_panel_alone() {
    for stand in STANDS {
        for (is_reversed, passes) in [(false, 2), (false, 1), (true, 1)] {
            let app = App::new(stand, is_reversed);
            let wanted = [format!("{}=false", NAMES[app.top()])];
            let (mut stage, at) = app.stage(passes);
            for held in &HOLDS {
                for turns in TAKES_NONE {
                    // A key has no place: it presses the trigger, wherever and whatever that is by now. A finger is
                    // a mouse here.
                    if held.name != "the mouse" && turns != Turns::Disabled {
                        continue;
                    }
                    for (name, then) in [("Escape", key(Key::Escape)), ("beside", click(NOWHERE))] {
                        for frames in frames((held.lift)(at), then) {
                            let about = format!(
                                "{stand:?}, {}, {turns:?}, then {name}, reversed: {is_reversed}, {passes} \
                                 passes, {} frames",
                                held.name,
                                frames.len()
                            );
                            let heard = app.after(&mut stage, held, turns, &frames);
                            assert_eq!(heard, wanted, "{about}");
                        }
                    }
                }
            }
        }
    }
}

/// With the trigger as it was, or gone, the topmost panel closes by the lift. Then the dismissal closes the next one.
#[test]
fn a_dismissal_behind_a_lift_that_closes_the_topmost_panel_closes_the_next_one() {
    for stand in STANDS {
        for (is_reversed, passes) in [(false, 2), (false, 1), (true, 1)] {
            let app = App::new(stand, is_reversed);
            let names = NAMES[..app.count()].iter().rev().take(2);
            let mut wanted: Vec<_> = names.map(|name| format!("{name}=false")).collect();
            wanted.sort();
            let (mut stage, at) = app.stage(passes);
            for held in &HOLDS {
                for turns in [Turns::Stays, Turns::Gone] {
                    for (name, then) in [("Escape", key(Key::Escape)), ("beside", click(NOWHERE))] {
                        for frames in frames((held.lift)(at), then) {
                            let about = format!(
                                "{stand:?}, {}, {turns:?}, then {name}, reversed: {is_reversed}, {passes} \
                                 passes, {} frames",
                                held.name,
                                frames.len()
                            );
                            // In one frame, the application hears of them in the order of the drawing.
                            let mut heard = app.after(&mut stage, held, turns, &frames);
                            heard.sort();
                            assert_eq!(heard, wanted, "{about}");
                        }
                    }
                }
            }
        }
    }
}

/// A click on the trigger itself opens its panel again. The order of what the user did stays, also where a panel has
/// to wait for a trigger that is drawn behind it.
#[test]
fn a_press_on_a_trigger_behind_a_dismissal_that_waits_comes_behind_it() {
    for passes in [2, 1] {
        let app = App::new(Stand::Beside(2), false);
        let (mut stage, at) = app.stage(passes);
        let lower = stage.part("left.control").center();
        for (turns, wanted) in [
            // Escape closes the lower one, and its trigger opens it again.
            (Turns::Stays, vec!["middle=false", "left=false", "left=true"]),
            // Escape closes the upper one, and the trigger closes the lower one.
            (Turns::Disabled, vec!["middle=false", "left=false"]),
        ] {
            let lift = (HOLDS[0].lift)(at);
            let events = [lift, key(Key::Escape), click(lower)].concat();
            let mut heard = app.after(&mut stage, &HOLDS[0], turns, &[events]);
            // The lower one is drawn first. Where it does not wait, it is told first.
            heard.sort_by_key(|said| !said.starts_with("middle"));
            assert_eq!(heard, wanted, "{turns:?}, {passes} passes");
        }
        // Escape for the upper one, and a letter: nobody types.
        let events = [
            (HOLDS[0].lift)(at),
            key(Key::Escape),
            vec![Event::Text("x".to_owned())],
        ];
        let heard = app.after(&mut stage, &HOLDS[0], Turns::Disabled, &[events.concat()]);
        assert_eq!(heard, ["middle=false"], "{passes} passes");
        assert_eq!(*app.text.borrow(), "", "{passes} passes");
    }
}

/// While a panel waits for a trigger that is drawn behind it, nothing in it is pressed that may come behind its end. When it
/// turns out to be open still, that press is lost. A panel behind the trigger does not have to wait.
#[test]
fn a_press_behind_what_may_have_closed_a_panel_does_not_reach_its_content() {
    for passes in [2, 1] {
        for (turns, is_reversed, wanted) in [
            (Turns::Stays, false, vec!["left=false", "middle=false"]),
            (Turns::Stays, true, vec!["left=false", "middle=false"]),
            (Turns::Disabled, false, vec!["middle=false"]),
            (Turns::Disabled, true, vec!["in left", "middle=false"]),
        ] {
            let app = App::new(Stand::Beside(2), is_reversed);
            let (mut stage, at) = app.stage(passes);
            let inside = stage.part("in left.control").center();
            let events = [(HOLDS[0].lift)(at), key(Key::Escape), click(inside)].concat();
            let mut heard = app.after(&mut stage, &HOLDS[0], turns, &[events]);
            heard.sort();
            assert_eq!(
                heard, wanted,
                "{turns:?}, reversed: {is_reversed}, {passes} passes"
            );
        }
    }
}

/// A finger closes the panel that was the topmost when it went down (P18), and that is the one whose trigger took nothing.
#[test]
fn a_finger_beside_behind_such_a_lift_closes_the_topmost_panel_when_it_is_lifted() {
    let finger = &HOLDS[1];
    for passes in [2, 1] {
        for (turns, wanted) in [
            (Turns::Disabled, vec!["middle=false"]),
            (Turns::Stays, vec!["middle=false", "left=false"]),
        ] {
            let app = App::new(Stand::Beside(2), false);
            let (mut stage, at) = app.stage(passes);
            let first = [(finger.lift)(at), (finger.down)(NOWHERE)].concat();
            let frames = [first, (finger.lift)(NOWHERE)];
            let heard = app.after(&mut stage, finger, turns, &frames);
            assert_eq!(heard, wanted, "{turns:?}, {passes} passes");
        }
    }
}

/// Who gets Escape is settled before the trigger is drawn, as if that took the press. `Popover::open` says so.
#[test]
fn escape_that_closes_a_lone_panel_behind_such_a_lift_reaches_the_application_too() {
    for passes in [2, 1] {
        for (stand, turns, wanted) in [
            (Stand::Beside(1), Turns::Disabled, 1),
            (Stand::Beside(1), Turns::Stays, 1),
            (Stand::Beside(2), Turns::Disabled, 0),
            (Stand::Beside(2), Turns::Stays, 0),
        ] {
            let app = App::new(stand, false);
            let (mut stage, at) = app.stage(passes);
            let events = [(HOLDS[0].lift)(at), key(Key::Escape)].concat();
            app.after(&mut stage, &HOLDS[0], turns, &[events]);
            assert_eq!(app.escapes.get(), wanted, "{stand:?}, {turns:?}, {passes} passes");
        }
    }
}

/// The application has refused the close of the frame before, so the panel is still there for Escape.
#[test]
fn escape_behind_such_a_lift_asks_a_panel_that_the_application_keeps_open_once_more() {
    for passes in [2, 1] {
        let app = App::new(Stand::Beside(1), false);
        let (mut stage, at) = app.stage(passes);
        let trigger = (HOLDS[0].down)(at);
        stage.frame(16.0, [vec![Event::PointerMoved(at)], trigger].concat());
        app.turns.set(Turns::Disabled);
        app.refuses.set(true);
        stage.frame(16.0, key(Key::Escape));
        stage.frame(16.0, [(HOLDS[0].lift)(at), key(Key::Escape)].concat());
        stage.rest();
        assert_eq!(
            *app.heard.borrow(),
            ["left=false", "left=false"],
            "{passes} passes"
        );
        assert!(app.open[0].get());
    }
}

/// A key with Shift is no dismissal, so it takes no panel away before the lift.
#[test]
fn a_shortcut_before_the_lift_closes_nothing() {
    for passes in [2, 1] {
        for stand in STANDS {
            let app = App::new(stand, false);
            let (mut stage, at) = app.stage(passes);
            let shortcut = [true, false].map(|pressed| Event::Key {
                key: Key::Escape,
                physical_key: None,
                pressed,
                repeat: false,
                modifiers: egui::Modifiers::SHIFT,
            });
            let events = [shortcut.to_vec(), (HOLDS[0].lift)(at), key(Key::Escape)].concat();
            let heard = app.after(&mut stage, &HOLDS[0], Turns::Disabled, &[events]);
            let wanted = [format!("{}=false", NAMES[app.top()])];
            assert_eq!(heard, wanted, "{stand:?}, {passes} passes");
        }
    }
}
