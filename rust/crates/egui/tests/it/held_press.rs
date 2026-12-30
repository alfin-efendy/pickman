//! A press that is held belongs to its control and not to its place. What it began on may move, go, become disabled or
//! give way to something else before the pointer lets go.

use std::cell::{Cell, RefCell};

use egui::{Event, Id, Pos2, Rect, TouchPhase, Ui, UiBuilder, vec2};
use pickman_egui::shared::use_as;
use pickman_egui::{
    Button, ButtonSize, Checkbox, Field, Input, InputGroup, Label, Popover, RadioGroup, RadioGroupItem,
    Switch, Tabs, TabsItem, Toggle, ToggleGroup, ToggleGroupItem,
};

use crate::stage::{Stage, button, key_event};

fn touch(phase: TouchPhase, pos: Pos2) -> Event {
    Event::Touch {
        device_id: egui::TouchDeviceId(1),
        id: egui::TouchId(1),
        phase,
        pos,
        force: None,
    }
}

/// The pointer goes down, or lets go: a mouse or a finger.
fn hold(at: Pos2, by_finger: bool) -> Vec<Event> {
    if by_finger {
        vec![touch(TouchPhase::Start, at), button(at, true)]
    } else {
        vec![Event::PointerMoved(at), button(at, true)]
    }
}

fn lift(at: Pos2, by_finger: bool) -> Vec<Event> {
    if by_finger {
        vec![touch(TouchPhase::End, at), button(at, false), Event::PointerGone]
    } else {
        vec![button(at, false)]
    }
}

/// What of a record is pressed.
#[derive(Clone, Copy, Debug, PartialEq)]
enum What {
    /// The label of a Field around a Switch.
    FieldLabel,
    /// A Label that names a Switch.
    Label,
    /// The text beside the Input of a group.
    Ground,
    /// A Button in a group, without an id of the application.
    Button,
    /// The same with one.
    ButtonWithId,
}

const EVERYTHING: [What; 5] = [
    What::FieldLabel,
    What::Label,
    What::Ground,
    What::Button,
    What::ButtonWithId,
];

/// A list of records, and what a press has done to which of them.
#[derive(Default)]
struct Records {
    names: RefCell<Vec<&'static str>>,
    done: RefCell<Vec<&'static str>>,
}

impl Records {
    fn new(names: &[&'static str]) -> Self {
        Self {
            names: RefCell::new(names.to_vec()),
            done: RefCell::default(),
        }
    }

    fn show(&self, ui: &mut Ui, what: What) {
        for name in self.names.borrow().clone() {
            use_as(ui, name, |ui| self.record(ui, what, name));
        }
    }

    /// Every record looks alike. Only its control has an id of its own.
    fn record(&self, ui: &mut Ui, what: What, name: &'static str) {
        let id = Id::unique(name);
        let switch = |ui: &mut Ui| {
            let mut is_on = false;
            Switch::new("On", &mut is_on).id(id).show(ui);
            if is_on {
                self.done.borrow_mut().push(name);
            }
        };
        match what {
            What::FieldLabel => Field::new("Active").show(ui, switch),
            What::Label => {
                Label::new("Active").control(id).show(ui);
                switch(ui);
            }
            What::Ground | What::Button | What::ButtonWithId => {
                let delete = |ui: &mut Ui| {
                    let mut delete = Button::new("Delete").size(ButtonSize::Sm);
                    if what == What::ButtonWithId {
                        delete = delete.id(id.with("delete"));
                    }
                    if use_as(ui, &format!("{name} delete"), |ui| delete.show(ui)).pressed() {
                        self.done.borrow_mut().push(name);
                    }
                };
                let group = InputGroup::new().end("per day").start_buttons(delete);
                group.show(ui, |ui| {
                    Input::new(&mut String::new()).label("Limit").id(id).show(ui);
                });
            }
        }
    }

    /// The middle of what is pressed in a record.
    fn point(stage: &Stage<'_>, what: What, name: &str) -> Pos2 {
        let part = match what {
            What::FieldLabel => ".label",
            What::Label => ".text",
            What::Ground => ".endText",
            What::Button | What::ButtonWithId => " delete.control",
        };
        stage.part(&format!("{name}{part}")).center()
    }

    /// Of what a press on the free room of a group does, only the focus shows.
    fn take(&self, stage: &Stage<'_>, what: What) -> Vec<&'static str> {
        let mut done = self.done.take();
        if what == What::Ground {
            let names = ["blue", "red", "green"].into_iter();
            done.extend(names.filter(|name| stage.focused() == Some(Id::unique(name))));
        }
        done
    }
}

type Change = (&'static str, &'static [&'static str]);

/// Red was there before, so it is no other control in the place of blue.
const CHANGES: [Change; 3] = [
    ("another order", &["red", "blue"]),
    ("blue goes", &["red"]),
    ("one more comes before", &["green", "blue", "red"]),
];

#[test]
fn a_press_that_is_held_does_nothing_to_another_record_that_comes_under_the_pointer() {
    let mut wrong = Vec::new();
    for passes in [1, 2] {
        for what in EVERYTHING {
            for by_finger in [false, true] {
                for (change, after) in CHANGES {
                    for comes_back in [false, true] {
                        let records = Records::new(&["blue", "red"]);
                        let mut stage = Stage::open(|ui| records.show(ui, what));
                        stage.draws_at_most(passes);
                        let at = Records::point(&stage, what, "blue");
                        stage.point(at);
                        stage.frame(10.0, hold(at, by_finger));
                        stage.frame(10.0, Vec::new());
                        *records.names.borrow_mut() = after.to_vec();
                        stage.frame(10.0, Vec::new());
                        if comes_back {
                            // A press that is over once does not come back with its record.
                            *records.names.borrow_mut() = vec!["blue", "red"];
                            stage.frame(10.0, Vec::new());
                        }
                        stage.frame(10.0, lift(at, by_finger));
                        stage.rest();
                        let done = records.take(&stage, what);
                        if !done.is_empty() {
                            wrong.push(format!(
                                "{passes} passes, {what:?}, finger {by_finger}, {change}, back {comes_back}: {done:?}"
                            ));
                        }
                        // The next press is one of its own.
                        let at = Records::point(&stage, what, "red");
                        stage.ctx.memory_mut(|memory| memory.stop_text_input());
                        stage.point(at);
                        stage.frame(10.0, hold(at, by_finger));
                        stage.frame(10.0, lift(at, by_finger));
                        stage.rest();
                        let done = records.take(&stage, what);
                        if done != ["red"] {
                            wrong.push(format!(
                                "{passes} passes, {what:?}, {change}, the next one: {done:?}"
                            ));
                        }
                    }
                }
            }
        }
    }
    assert!(wrong.is_empty(), "{} wrong:\n{}", wrong.len(), wrong.join("\n"));
}

#[test]
fn a_button_that_moves_to_another_row_and_back_loses_its_press_even_when_the_mouse_moves_too() {
    for passes in [1, 2] {
        for moves in [false, true] {
            let records = Records::new(&["blue", "red"]);
            let what = What::ButtonWithId;
            let mut stage = Stage::open(|ui| records.show(ui, what));
            stage.draws_at_most(passes);
            let at = Records::point(&stage, what, "blue");
            stage.press_down(at);
            if moves {
                records.names.borrow_mut().reverse();
            }
            stage.frame(10.0, vec![Event::PointerMoved(at + vec2(120.0, 0.0))]);
            if moves {
                records.names.borrow_mut().reverse();
            }
            stage.frame(10.0, Vec::new());
            stage.point(at);
            stage.let_go(at);
            stage.rest();
            // Leaving and returning to a stationary Button still counts.
            let wanted: &[&str] = if moves { &[] } else { &["blue"] };
            assert_eq!(records.take(&stage, what), wanted, "{passes} {moves}");
        }
    }
}

#[test]
fn a_new_record_takes_no_press_from_the_one_before_that_has_moved_up() {
    // Red stood here, and is drawn before the new one now.
    for passes in [1, 2] {
        for what in EVERYTHING {
            for is_at_once in [false, true] {
                let records = Records::new(&["blue", "red"]);
                let mut stage = Stage::open(|ui| records.show(ui, what));
                stage.draws_at_most(passes);
                let at = Records::point(&stage, what, "red");
                stage.point(at);
                stage.frame(10.0, hold(at, false));
                stage.frame(10.0, Vec::new());
                *records.names.borrow_mut() = vec!["red", "green"];
                if !is_at_once {
                    stage.frame(10.0, Vec::new());
                }
                stage.frame(10.0, lift(at, false));
                stage.rest();
                // In the frame of letting go, the press is that of the one that the user saw.
                let wanted: &[&str] = if is_at_once && what != What::Button {
                    &["red"]
                } else {
                    &[]
                };
                let case = format!("{what:?}, at once: {is_at_once}, {passes} passes");
                assert_eq!(records.take(&stage, what), wanted, "{case}");
            }
        }
    }
}

#[test]
fn what_changes_in_the_frame_of_letting_go_leaves_the_press_to_what_the_user_saw() {
    let mut wrong = Vec::new();
    for passes in [1, 2] {
        for what in EVERYTHING {
            for (change, after) in CHANGES {
                let records = Records::new(&["blue", "red"]);
                let mut stage = Stage::open(|ui| records.show(ui, what));
                stage.draws_at_most(passes);
                let at = Records::point(&stage, what, "blue");
                stage.point(at);
                stage.frame(10.0, hold(at, false));
                stage.frame(10.0, Vec::new());
                *records.names.borrow_mut() = after.to_vec();
                stage.frame(10.0, lift(at, false));
                stage.rest();
                let done = records.take(&stage, what);
                // A Button without an id cannot be told from the one that has its place now.
                let is_known = after.contains(&"blue") && what != What::Button;
                let wanted: &[&str] = if is_known { &["blue"] } else { &[] };
                if done != wanted {
                    wrong.push(format!("{passes} passes, {what:?}, {change}: {done:?}"));
                }
            }
        }
    }
    assert!(wrong.is_empty(), "{} wrong:\n{}", wrong.len(), wrong.join("\n"));
}

#[test]
fn a_control_disabled_on_release_is_not_replaced_by_a_new_record_above_it() {
    for passes in [1, 2] {
        for what in [What::FieldLabel, What::Label, What::Ground] {
            let insert = Cell::new(false);
            let records = Records::default();
            let mut stage = Stage::open(|ui| {
                if insert.get() {
                    use_as(ui, "red", |ui| records.record(ui, what, "red"));
                    ui.disable();
                }
                use_as(ui, "blue", |ui| records.record(ui, what, "blue"));
            });
            stage.draws_at_most(passes);
            let at = Records::point(&stage, what, "blue");
            stage.press_down(at);
            insert.set(true);
            stage.let_go(at);
            stage.rest();
            assert_eq!(
                records.take(&stage, what),
                Vec::<&str>::new(),
                "{passes} {what:?}"
            );
        }
    }
}

#[test]
fn another_control_in_the_same_field_or_group_takes_the_press_of_the_one_before() {
    for passes in [1, 2] {
        for what in ["Field", "group"] {
            for is_at_once in [true, false] {
                let is_second = Cell::new(false);
                let mut stage = Stage::open(|ui| {
                    let id = Id::unique(if is_second.get() { "second" } else { "first" });
                    let input = |ui: &mut Ui| {
                        Input::new(&mut String::new()).label("Limit").id(id).show(ui);
                    };
                    if what == "Field" {
                        Field::new("Limit").show(ui, input);
                    } else {
                        InputGroup::new().end("per day").show(ui, input);
                    }
                });
                stage.draws_at_most(passes);
                let part = if what == "Field" { "label" } else { "endText" };
                let at = stage.part(part).center();
                stage.press_down(at);
                is_second.set(true);
                if !is_at_once {
                    stage.frame(10.0, Vec::new());
                    stage.frame(10.0, Vec::new());
                }
                stage.let_go(at);
                stage.rest();
                assert_eq!(stage.focused(), Some(Id::unique("second")), "{what}");
            }
        }
    }
}

/// A Button on its own or in a group, whose label the application changes.
fn one_button(ui: &mut Ui, place: &str, label: &str, presses: &RefCell<Vec<String>>) {
    let draw = |ui: &mut Ui| {
        let button = Button::new(label).size(ButtonSize::Sm);
        if use_as(ui, "it", |ui| button.show(ui)).pressed() {
            presses.borrow_mut().push(label.to_owned());
        }
    };
    let input = |ui: &mut Ui| {
        Input::new(&mut String::new()).label("Key").show(ui);
    };
    match place {
        "start" => InputGroup::new().start_buttons(draw).show(ui, input),
        "end" => InputGroup::new().end_buttons(draw).show(ui, input),
        _ => draw(ui),
    }
}

#[test]
fn a_button_that_takes_the_place_of_another_one_gets_no_press_wherever_the_pointer_went() {
    for passes in [1, 2] {
        for place in ["start", "end", "page"] {
            // Within the Button, just out of it, and far away, in the very frame in which the button goes down.
            for way in [0.0, 2.0, 20.0, 100.0] {
                let label = Cell::new("Save");
                let presses = RefCell::default();
                let mut stage = Stage::open(|ui| one_button(ui, place, label.get(), &presses));
                stage.draws_at_most(passes);
                let at = stage.part("it.control").left_center() + vec2(1.0, 0.0);
                stage.point(at);
                let away = Event::PointerMoved(at - vec2(way, 0.0));
                stage.frame(10.0, vec![button(at, true), away]);
                label.set("Wipe");
                stage.frame(10.0, vec![Event::PointerMoved(at)]);
                stage.let_go(at);
                stage.rest();
                assert!(presses.borrow().is_empty(), "{place} {way}: {presses:?}");
                // One that stays takes it, also when the pointer comes back.
                let at = stage.part("it.control").left_center() + vec2(1.0, 0.0);
                stage.point(at);
                let away = Event::PointerMoved(at - vec2(way, 0.0));
                stage.frame(10.0, vec![button(at, true), away]);
                stage.frame(10.0, vec![Event::PointerMoved(at)]);
                stage.let_go(at);
                stage.rest();
                assert_eq!(presses.take(), ["Wipe"], "{place} {way}");
            }
        }
    }
}

#[test]
fn a_button_that_counts_something_in_its_label_keeps_its_press() {
    let seconds = Cell::new(8);
    let presses = RefCell::default();
    let mut stage = Stage::open(|ui| {
        let label = format!("Stop after {} s", seconds.get());
        one_button(ui, "page", &label, &presses);
    });
    let at = stage.part("it.control").center();
    stage.press_down(at);
    for next in [9, 10] {
        seconds.set(next);
        stage.frame(10.0, Vec::new());
    }
    stage.let_go(at);
    assert_eq!(presses.take(), ["Stop after 10 s"]);
}

/// Something that is pressed, with a switch of the application that disables it. It gives whether it was pressed.
type Pressed = fn(&mut Ui, bool) -> bool;

/// Each with the part on which it is pressed.
const CONTROLS: [(&str, &str, Pressed); 11] = [
    ("Label before a disabled control", "text", |ui, disabled| {
        let id = Id::unique("switch");
        let mut is_on = false;
        Label::new("Active").control(id).show(ui);
        Switch::new("On", &mut is_on).id(id).disabled(disabled).show(ui);
        is_on
    }),
    ("Label behind a disabled control", "text", |ui, disabled| {
        let id = Id::unique("switch");
        let mut is_on = false;
        Switch::new("On", &mut is_on).id(id).disabled(disabled).show(ui);
        Label::new("Active").control(id).show(ui);
        is_on
    }),
    ("Button", "control", |ui, disabled| {
        Button::new("Save").disabled(disabled).show(ui).pressed()
    }),
    ("Button of a group", "control", |ui, disabled| {
        let mut is_pressed = false;
        let group = InputGroup::new().start_buttons(|ui| {
            is_pressed = Button::new("Save").size(ButtonSize::Sm).show(ui).pressed();
        });
        group.show(ui, |ui| {
            use_as(ui, "input", |ui| {
                let mut value = String::new();
                Input::new(&mut value).label("Key").disabled(disabled).show(ui)
            });
        });
        is_pressed
    }),
    ("ground of a group", "endText", |ui, disabled| {
        let group = InputGroup::new().end("per day");
        let input = group.show(ui, |ui| {
            let mut value = String::new();
            let input = Input::new(&mut value).label("Key").disabled(disabled);
            input.show(ui).response
        });
        input.gained_focus()
    }),
    ("label of a Field", "label", |ui, disabled| {
        let mut is_on = false;
        Field::new("Active").disabled(disabled).show(ui, |ui| {
            Switch::new("On", &mut is_on).show(ui);
        });
        is_on
    }),
    (
        "label of a Field around a disabled control",
        "label",
        |ui, disabled| {
            let mut is_on = false;
            Field::new("Active").show(ui, |ui| {
                Switch::new("On", &mut is_on).disabled(disabled).show(ui);
            });
            is_on
        },
    ),
    ("Checkbox", "square", |ui, disabled| {
        let mut is_on = false;
        Checkbox::new("On", &mut is_on).disabled(disabled).show(ui);
        is_on
    }),
    ("Toggle", "control", |ui, disabled| {
        let mut is_on = false;
        Toggle::new("On", &mut is_on).disabled(disabled).show(ui);
        is_on
    }),
    ("Radio Group", "ring/one", |ui, disabled| {
        let mut value = None;
        let items = vec![
            RadioGroupItem::new("one", "One"),
            RadioGroupItem::new("two", "Two"),
        ];
        let group = RadioGroup::new(items, &mut value).label("Which");
        group.disabled(disabled).show(ui);
        value.is_some()
    }),
    ("Toggle Group", "item/one", |ui, disabled| {
        let mut value = Some("two".to_owned());
        let items = vec![
            ToggleGroupItem::new("one", "One"),
            ToggleGroupItem::new("two", "Two"),
        ];
        let group = ToggleGroup::new(items, &mut value).label("Which");
        group.disabled(disabled).show(ui);
        value.as_deref() == Some("one")
    }),
];

#[test]
fn a_press_that_meets_a_disabled_control_is_over() {
    // In each frame, whether it is disabled: before the press, when the pointer goes down, while it holds, and when it
    // lets go.
    let ways = [
        ([false, false, false, false], true),
        ([false, false, true, false], false),
        ([false, true, false, false], false),
        ([true, true, false, false], false),
        ([true, false, false, false], false),
        ([false, false, false, true], false),
    ];
    let mut wrong = Vec::new();
    for passes in [1, 2] {
        for (name, part, control) in CONTROLS {
            for by_finger in [false, true] {
                for (disabled, wanted) in ways {
                    let (is_disabled, pressed) = (Cell::new(disabled[0]), Cell::new(false));
                    let mut stage = Stage::open(|ui| {
                        if control(ui, is_disabled.get()) {
                            pressed.set(true);
                        }
                    });
                    stage.draws_at_most(passes);
                    let at = stage.part(part).center();
                    let frames = [hold(at, by_finger), Vec::new(), lift(at, by_finger)];
                    for (events, disabled) in frames.into_iter().zip(&disabled[1..]) {
                        is_disabled.set(*disabled);
                        stage.frame(10.0, events);
                        if *disabled && stage.focused().is_some() {
                            wrong.push(format!("{name}, {passes} passes, {disabled:?}: it has the focus"));
                        }
                    }
                    is_disabled.set(false);
                    stage.rest();
                    if pressed.get() != wanted {
                        wrong.push(format!(
                            "{name}, {passes} passes, finger {by_finger}, {disabled:?}: {}",
                            pressed.get()
                        ));
                    }
                }
            }
        }
    }
    assert!(wrong.is_empty(), "{} wrong:\n{}", wrong.len(), wrong.join("\n"));
}

#[test]
fn a_button_that_is_disabled_when_the_pointer_goes_down_never_tells_of_a_focus() {
    for passes in [1, 2] {
        for by_finger in [false, true] {
            for at_the_start in [false, true] {
                let is_disabled = Cell::new(false);
                let has_had_focus = Cell::new(false);
                let mut stage = Stage::open(|ui| {
                    let buttons = |ui: &mut Ui| {
                        let answer = Button::new("Save").size(ButtonSize::Sm).show(ui);
                        has_had_focus.set(has_had_focus.get() || answer.response.has_focus());
                    };
                    let group = InputGroup::new();
                    let group = if at_the_start {
                        group.start_buttons(buttons)
                    } else {
                        group.end_buttons(buttons)
                    };
                    group.show(ui, |ui| {
                        let input = |ui: &mut Ui| {
                            let mut value = String::new();
                            let input = Input::new(&mut value).label("Key");
                            input.disabled(is_disabled.get()).show(ui)
                        };
                        use_as(ui, "input", input);
                    });
                });
                stage.draws_at_most(passes);
                let at = stage.part("control").center();
                stage.point(at);
                is_disabled.set(true);
                stage.frame(10.0, hold(at, by_finger));
                assert_eq!(stage.focused(), None);
                assert!(!has_had_focus.get(), "{passes} {by_finger} {at_the_start}");
            }
        }
    }
}

#[test]
fn a_press_ends_when_its_control_goes_or_moves_away_and_not_when_only_a_discarded_pass_says_so() {
    /// What happens to the control while the pointer holds it.
    #[derive(Clone, Copy, Debug, PartialEq)]
    enum Meanwhile {
        Nothing,
        ItGoes,
        ItMoves,
        ItIsDisabled,
    }
    use Meanwhile::{ItGoes, ItIsDisabled, ItMoves, Nothing};
    for is_discarded in [false, true] {
        for what in [Nothing, ItGoes, ItMoves, ItIsDisabled] {
            let (now, presses) = (Cell::new(Nothing), Cell::new(0));
            let discards = Cell::new(false);
            let mut stage = Stage::open(|ui| {
                if now.get() != ItGoes {
                    let way = if now.get() == ItMoves { 200.0 } else { 0.0 };
                    let place = Rect::from_min_size(ui.max_rect().min + vec2(way, 0.0), vec2(200.0, 50.0));
                    ui.scope_builder(UiBuilder::new().max_rect(place), |ui| {
                        let save = Button::new("Save").id(Id::unique("save"));
                        let answer = save.disabled(now.get() == ItIsDisabled).show(ui);
                        presses.set(presses.get() + u32::from(answer.pressed()));
                    });
                }
                if discards.take() {
                    now.set(Nothing);
                    ui.ctx().request_discard("the application has changed its mind");
                }
            });
            let at = stage.part("control").center();
            stage.press_down(at);
            now.set(what);
            discards.set(is_discarded);
            stage.frame(10.0, Vec::new());
            now.set(Nothing);
            stage.frame(10.0, Vec::new());
            stage.let_go(at);
            stage.rest();
            let wanted = u32::from(is_discarded || what == Nothing);
            assert_eq!(presses.get(), wanted, "{what:?}, discarded: {is_discarded}");
        }
    }
}

#[test]
fn a_control_that_moves_in_the_frame_of_letting_go_still_gets_the_press() {
    for passes in [1, 2] {
        for by_finger in [false, true] {
            let (has_moved, presses) = (Cell::new(false), Cell::new(0));
            let mut stage = Stage::open(|ui| {
                if has_moved.get() {
                    ui.add_space(200.0);
                }
                let answer = Button::new("Save").id(Id::unique("save")).show(ui);
                presses.set(presses.get() + u32::from(answer.pressed()));
                if !has_moved.get() {
                    ui.add_space(200.0);
                }
                // This one comes to where the user saw the other.
                let answer = Button::new("Wipe").id(Id::unique("wipe")).show(ui);
                presses.set(presses.get() + 100 * u32::from(answer.pressed()));
            });
            stage.draws_at_most(passes);
            let at = stage.part("control").center();
            stage.point(at);
            stage.frame(10.0, hold(at, by_finger));
            has_moved.set(true);
            stage.frame(10.0, lift(at, by_finger));
            stage.rest();
            assert_eq!(presses.get(), 1, "{passes} {by_finger}");
        }
    }
}

#[test]
fn a_page_that_goes_while_it_is_pressed_leaves_nothing_in_the_memory_of_egui() {
    for what in EVERYTHING {
        for is_held in [false, true] {
            let shown = Cell::new(None);
            let records = Records::new(&["blue"]);
            let mut stage = Stage::open(|ui| {
                if let Some(page) = shown.get() {
                    ui.push_id(page, |ui| records.show(ui, what));
                }
            });
            let size = |stage: &Stage<'_>| stage.ctx.data(|data| data.len());
            let before = size(&stage);
            for page in 0..3 {
                shown.set(Some(page));
                stage.rest();
                let at = Records::point(&stage, what, "blue");
                stage.point(at);
                if is_held {
                    stage.frame(10.0, hold(at, false));
                }
                shown.set(None);
                stage.frame(10.0, Vec::new());
                if is_held {
                    stage.frame(10.0, lift(at, false));
                }
                stage.rest();
                assert_eq!(size(&stage), before, "{what:?}, page {page}, held: {is_held}");
            }
            assert!(records.take(&stage, What::Button).is_empty());
        }
    }
}

#[test]
fn a_control_without_an_id_is_told_by_its_name_while_it_is_held() {
    type Draw = fn(&mut Ui, &str) -> bool;
    let controls: [(&str, &str, Draw); 6] = [
        ("Button", ".control", |ui, name| {
            Button::new(format!("Delete {name}")).show(ui).pressed()
        }),
        ("Checkbox", ".square", |ui, name| {
            let mut is_on = false;
            Checkbox::new(name, &mut is_on).show(ui);
            is_on
        }),
        ("Switch", ".track", |ui, name| {
            let mut is_on = false;
            Switch::new(name, &mut is_on).show(ui);
            is_on
        }),
        ("Toggle", ".control", |ui, name| {
            let mut is_on = false;
            Toggle::new(name, &mut is_on).show(ui);
            is_on
        }),
        ("Radio Group", ".ring/one", |ui, name| {
            let mut value = None;
            let items = vec![RadioGroupItem::new("one", "One")];
            RadioGroup::new(items, &mut value).label(name).show(ui);
            value.is_some()
        }),
        // This one gets its name from a Field.
        ("Toggle Group", ".item/one", |ui, name| {
            let mut value = Some("two".to_owned());
            let items = vec![
                ToggleGroupItem::new("one", "One"),
                ToggleGroupItem::new("two", "Two"),
            ];
            Field::new(name).show(ui, |ui| ToggleGroup::new(items, &mut value).show(ui));
            value.as_deref() == Some("one")
        }),
    ];
    for (control, part, draw) in controls {
        for is_at_once in [false, true] {
            let is_turned = Cell::new(false);
            let done = RefCell::new(Vec::new());
            let mut stage = Stage::open(|ui| {
                let order = if is_turned.get() {
                    ["red", "blue"]
                } else {
                    ["blue", "red"]
                };
                for name in order {
                    if use_as(ui, name, |ui| draw(ui, name)) {
                        done.borrow_mut().push(name);
                    }
                }
            });
            let at = stage.part(&format!("blue{part}")).center();
            stage.press_down(at);
            is_turned.set(true);
            if !is_at_once {
                stage.frame(10.0, Vec::new());
            }
            stage.let_go(at);
            stage.rest();
            assert!(done.take().is_empty(), "{control}, at once: {is_at_once}");
            stage.click(at);
            assert_eq!(done.take(), ["red"], "{control}");
        }
    }
}

/// Draws a control that is off or not, and gives whether it was pressed. The part is the one that takes the press.
type Draws = fn(&mut Ui, bool) -> bool;

#[test]
fn a_control_that_was_off_for_a_moment_while_it_was_held_does_nothing() {
    let controls: [(&str, &str, Draws); 9] = [
        ("Button", "control", |ui, off| {
            Button::new("Two").disabled(off).show(ui).pressed()
        }),
        ("Button that loads", "control", |ui, off| {
            Button::new("Two").loading(off).show(ui).pressed()
        }),
        ("Switch", "track", |ui, off| {
            let mut is_on = false;
            Switch::new("Two", &mut is_on).disabled(off).show(ui);
            is_on
        }),
        ("Toggle", "control", |ui, off| {
            let mut is_on = false;
            Toggle::new("Two", &mut is_on).disabled(off).show(ui);
            is_on
        }),
        ("Checkbox", "square", |ui, off| {
            let mut is_on = false;
            Checkbox::new("Two", &mut is_on).disabled(off).show(ui);
            is_on
        }),
        ("RadioGroup", "ring/two", |ui, off| {
            let mut value = Some("one".to_owned());
            let items = ["one", "two"].map(|it| RadioGroupItem::new(it, it));
            RadioGroup::new(items.into(), &mut value)
                .label("Group")
                .disabled(off)
                .show(ui);
            value.as_deref() == Some("two")
        }),
        ("ToggleGroup", "item/two", |ui, off| {
            let mut value = Some("one".to_owned());
            let items = ["one", "two"].map(|it| ToggleGroupItem::new(it, it));
            ToggleGroup::new(items.into(), &mut value)
                .label("Group")
                .disabled(off)
                .show(ui);
            value.as_deref() == Some("two")
        }),
        ("Tabs", "tab/two", |ui, off| {
            let mut value = Some("one".to_owned());
            let items = ["one", "two"].map(|it| TabsItem::new(it, it).disabled(off));
            Tabs::new("Group", items.into(), &mut value).show(ui);
            value.as_deref() == Some("two")
        }),
        ("Popover", "control", |ui, off| {
            let mut open = false;
            Popover::new("More")
                .open(&mut open)
                .trigger(|ui| {
                    Button::new("Two").disabled(off).show(ui);
                })
                .show(ui, |_| {});
            open
        }),
    ];
    let mut wrong = Vec::new();
    for (control, part, draw) in controls {
        for passes in [1, 2] {
            for by_finger in [false, true] {
                for is_off_first in [false, true] {
                    let (is_off, count) = (Cell::new(is_off_first), Cell::new(0));
                    let mut stage = Stage::open(|ui| {
                        if draw(ui, is_off.get()) {
                            count.set(count.get() + 1);
                        }
                    });
                    stage.draws_at_most(passes);
                    let case =
                        format!("{control}, {passes} passes, finger {by_finger}, off before {is_off_first}");
                    let at = stage.part(part).center();
                    stage.point(at);
                    stage.frame(10.0, hold(at, by_finger));
                    is_off.set(true);
                    stage.frame(10.0, Vec::new());
                    is_off.set(false);
                    stage.frame(10.0, Vec::new());
                    stage.frame(10.0, lift(at, by_finger));
                    stage.rest();
                    if count.take() != 0 {
                        wrong.push(case.clone());
                    }
                    stage.point(at);
                    stage.frame(10.0, hold(at, by_finger));
                    stage.frame(10.0, lift(at, by_finger));
                    stage.rest();
                    let next = count.take();
                    if next != 1 {
                        wrong.push(format!("{case}, the next one: {next}"));
                    }
                }
            }
        }
    }
    assert!(wrong.is_empty(), "{} wrong:\n{}", wrong.len(), wrong.join("\n"));
}

#[test]
fn a_key_that_is_held_while_a_control_is_off_for_a_moment_presses_nothing_more() {
    for key in [egui::Key::Space, egui::Key::Enter] {
        for is_off_first in [false, true] {
            let (is_off, count) = (Cell::new(false), Cell::new(0));
            let id = Id::unique("held");
            let mut stage = Stage::open(|ui| {
                if Button::new("Two")
                    .id(id)
                    .disabled(is_off.get())
                    .show(ui)
                    .pressed()
                {
                    count.set(count.get() + 1);
                }
            });
            stage.key(egui::Key::Tab);
            is_off.set(is_off_first);
            stage.rest();
            stage.frame(10.0, vec![key_event(key, true, false)]);
            let before = u32::from(!is_off_first);
            assert_eq!(count.get(), before, "{key:?}");
            is_off.set(true);
            stage.rest();
            is_off.set(false);
            stage.ctx.memory_mut(|memory| memory.request_focus(id));
            stage.rest();
            stage.frame(10.0, vec![key_event(key, true, true)]);
            stage.frame(10.0, vec![key_event(key, false, false)]);
            stage.rest();
            assert_eq!(count.get(), before, "{key:?}, off before: {is_off_first}");
            stage.frame(10.0, vec![key_event(key, true, false)]);
            assert_eq!(count.get(), before + 1, "{key:?}, the next one");
        }
    }
}
