//! What the user types, and a press or Tab in the same slow frame: each acts in its turn, as if each had come in a frame
//! of its own.

use std::cell::{Cell, RefCell};

use egui::{Event, Id, ImeEvent, Key, Modifiers, Pos2, TouchDeviceId, TouchId, TouchPhase, Ui, pos2};
use pickman_egui::shared::use_as;
use pickman_egui::{
    Button, ButtonSize, Field, Input, InputEvent, InputGroup, InputKind, Label, Popover, Textarea,
    TextareaEvent,
};

use crate::stage::{Stage, button, key_event, tab_back};

/// Beside every control.
const NOWHERE: Pos2 = pos2(20.0, 580.0);

/// The text fields, from the top to the bottom.
const FIELDS: [&str; 7] = ["one", "two", "area", "password", "read", "disabled", "group"];

/// A page with each kind of text field, and a Button above and below them.
#[derive(Default)]
struct Page {
    values: [RefCell<String>; FIELDS.len()],
    /// Whether egui draws each frame once more.
    redraws: Cell<bool>,
    /// What the application has heard, in its order.
    heard: RefCell<Vec<String>>,
}

impl Page {
    fn hear(&self, what: String) {
        self.heard.borrow_mut().push(what);
    }

    fn button(&self, ui: &mut Ui, name: &str) {
        let button = Button::new(name).size(ButtonSize::Sm);
        if use_as(ui, name, |ui| button.show(ui)).pressed() {
            self.hear(name.to_owned());
        }
    }

    fn input(&self, ui: &mut Ui, at: usize, options: impl FnOnce(Input<'_>) -> Input<'_>) {
        let name = FIELDS[at];
        let mut value = self.values[at].borrow_mut();
        let input = options(Input::new(&mut value).label(name).id(Id::unique(name)));
        for event in use_as(ui, name, |ui| input.show(ui)).events {
            self.hear(match event {
                InputEvent::ValueChange(value) => format!("{name}={value}"),
                InputEvent::Submit => format!("{name} submits"),
            });
        }
    }

    fn area(&self, ui: &mut Ui) {
        let mut value = self.values[2].borrow_mut();
        let area = Textarea::new(&mut value).label("area").id(Id::unique("area"));
        for TextareaEvent::ValueChange(value) in use_as(ui, "area", |ui| area.show(ui)).events {
            self.hear(format!("area={value}"));
        }
    }

    fn show(&self, ui: &mut Ui) {
        if self.redraws.get() && ui.ctx().current_pass_index() == 0 {
            ui.ctx().request_discard("a test");
        }
        ui.spacing_mut().item_spacing.y = 2.0;
        self.button(ui, "above");
        self.input(ui, 0, |input| input);
        self.input(ui, 1, |input| input);
        self.area(ui);
        self.input(ui, 3, |input| input.kind(InputKind::Password));
        self.input(ui, 4, |input| input.read_only(true));
        self.input(ui, 5, |input| input.disabled(true));
        use_as(ui, "label", |ui| {
            Label::new("Name").control(Id::unique("two")).show(ui);
        });
        use_as(ui, "field", |ui| {
            Field::new("Limit").show(ui, |ui| {
                let group = InputGroup::new().start("$");
                group.show(ui, |ui| self.input(ui, 6, |input| input));
            });
        });
        self.button(ui, "below");
    }

    fn value(&self, name: &str) -> String {
        let at = FIELDS.iter().position(|field| *field == name);
        self.values[at.unwrap_or_else(|| panic!("no field {name}"))]
            .borrow()
            .clone()
    }

    /// What has come of these frames, which begin with the focus in a field.
    fn after(&self, stage: &mut Stage<'_>, start: &str, frames: &[Vec<Event>]) -> Came {
        // Nothing stays of the last time: no focus, no key that is down, and no first click of two.
        if let Some(focused) = stage.focused() {
            stage.ctx.memory_mut(|memory| memory.surrender_focus(focused));
        }
        for value in &self.values {
            value.borrow_mut().clear();
        }
        "read".clone_into(&mut self.values[4].borrow_mut());
        stage.frame(1000.0, vec![Event::PointerGone]);
        stage.frame(0.0, Vec::new());
        stage
            .ctx
            .memory_mut(|memory| memory.request_focus(Id::unique(start)));
        stage.frame(0.0, Vec::new());
        stage.frame(0.0, Vec::new());
        self.heard.borrow_mut().clear();

        for events in frames {
            stage.frame(4.0, events.clone());
        }
        for _ in 0..8 {
            stage.frame(4.0, Vec::new());
        }
        Came {
            heard: self.heard.take(),
            values: FIELDS.map(|name| self.value(name)),
            focus: stage.focus(),
        }
    }
}

#[derive(Debug, PartialEq)]
struct Came {
    heard: Vec<String>,
    values: [String; FIELDS.len()],
    focus: Option<String>,
}

/// Something that the user does, with all of its events.
#[derive(Clone)]
struct Act {
    name: String,
    events: Vec<Event>,
}

impl Act {
    fn new(name: &str, events: Vec<Event>) -> Self {
        let name = name.to_owned();
        Self { name, events }
    }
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

fn key(key: Key) -> Vec<Event> {
    vec![key_event(key, true, false), key_event(key, false, false)]
}

/// A letter as a keyboard gives it.
fn letter(key: Key) -> Vec<Event> {
    let text = Event::Text(key.name().to_lowercase());
    vec![key_event(key, true, false), text, key_event(key, false, false)]
}

fn shift_tab() -> Vec<Event> {
    vec![tab_back(), key_event(Key::Tab, false, false)]
}

fn composed(text: &str) -> Event {
    Event::Ime(ImeEvent::Preedit {
        text: text.to_owned(),
        active_range_chars: None,
    })
}

fn commits(text: &str) -> Event {
    Event::Ime(ImeEvent::Commit(text.to_owned()))
}

/// What the user does with the keys.
fn typed() -> Vec<Act> {
    vec![
        Act::new("a", letter(Key::A)),
        Act::new("b", letter(Key::B)),
        Act::new("Backspace", key(Key::Backspace)),
        Act::new("Enter", key(Key::Enter)),
        Act::new("paste", vec![Event::Paste("x\ny".to_owned())]),
        Act::new("composes", vec![composed("ni")]),
        Act::new("commits", vec![composed(""), commits("に")]),
        Act::new("Escape", key(Key::Escape)),
        Act::new("Tab", key(Key::Tab)),
        Act::new("Shift and Tab", shift_tab()),
    ]
}

/// Every press on the page: on each control and on each part that hands its press on.
fn presses(stage: &Stage<'_>) -> Vec<Act> {
    let at = |name: &str| stage.part(name).center();
    let fields = FIELDS.iter().map(|name| (*name, format!("{name}.control")));
    let others = [
        ("above", "above.control"),
        ("below", "below.control"),
        ("the Label", "label.text"),
        ("the label of the Field", "field.label"),
        ("the text of the group", "group.startText"),
    ];
    let others = others.map(|(name, part)| (name, part.to_owned()));
    let mut all: Vec<_> = fields
        .chain(others)
        .map(|(name, part)| Act::new(name, click(place(stage, &part))))
        .collect();
    all.push(Act::new("nowhere", click(NOWHERE)));
    all.push(Act::new("a finger below", tap(at("below.control"))));
    all.push(Act::new("a finger on two", tap(at("two.control"))));
    all
}

fn place(stage: &Stage<'_>, part: &str) -> Pos2 {
    if part == "group.startText" {
        let texts = stage.some_texts();
        let text = texts.iter().find(|text| text.text == "$");
        return text.unwrap_or_else(|| panic!("no text")).rect.center();
    }
    stage.part(part).center()
}

/// Compares one frame that holds all of it with one frame for each.
#[track_caller]
fn compare(page: &Page, stage: &mut Stage<'_>, start: &str, acts: &[&Act], wrong: &mut Vec<String>) {
    let each: Vec<_> = acts.iter().map(|act| act.events.clone()).collect();
    let one_by_one = page.after(stage, start, &each);
    let at_once = page.after(stage, start, &[each.concat()]);
    if at_once != one_by_one {
        let names: Vec<_> = acts.iter().map(|act| act.name.as_str()).collect();
        wrong.push(format!(
            "{start}: {names:?}\n  one by one {one_by_one:?}\n  at once    {at_once:?}"
        ));
    }
}

#[track_caller]
fn assert_none(wrong: &[String], all: usize) {
    let some: Vec<_> = wrong.iter().take(12).cloned().collect();
    assert!(
        wrong.is_empty(),
        "{} of {all} are wrong:\n{}",
        wrong.len(),
        some.join("\n")
    );
}

fn page(passes: usize, test: impl FnOnce(&Page, &mut Stage<'_>)) {
    let page = Page::default();
    let mut stage = Stage::open(|ui| page.show(ui));
    stage.draws_at_most(passes);
    test(&page, &mut stage);
}

#[test]
fn letters_are_typed_before_the_press_behind_them() {
    let two = || [letter(Key::A), letter(Key::B)].concat();
    for (passes, redraws) in [(2, false), (2, true), (1, false)] {
        page(passes, |page, stage| {
            page.redraws.set(redraws);
            for act in presses(stage) {
                for (start, first, second) in [
                    ("one", "one=a", "one=ab"),
                    ("area", "area=a", "area=ab"),
                    ("password", "password=a", "password=ab"),
                    ("group", "group=a", "group=ab"),
                ] {
                    let came = page.after(stage, start, &[[two(), act.events.clone()].concat()]);
                    let mut wanted = vec![first, second];
                    let is_button = ["above", "below", "a finger below"].contains(&act.name.as_str());
                    let button = act.name.rsplit(' ').next().unwrap_or_default();
                    wanted.extend(is_button.then_some(button));
                    let about = format!("{start}, then {}, {passes} passes", act.name);
                    assert_eq!(came.heard, wanted, "{about}");
                }
            }
        });
    }
}

#[test]
fn letters_behind_a_press_or_tab_belong_to_what_has_the_focus_then() {
    let ways: [(&str, Vec<&str>); 12] = [
        ("two", vec!["one=a", "two=b"]),
        ("area", vec!["one=a", "area=b"]),
        ("password", vec!["one=a", "password=b"]),
        ("group", vec!["one=a", "group=b"]),
        ("the Label", vec!["one=a", "two=b"]),
        ("the label of the Field", vec!["one=a", "group=b"]),
        ("the text of the group", vec!["one=a", "group=b"]),
        ("a finger on two", vec!["one=a", "two=b"]),
        // Neither takes a text.
        ("read", vec!["one=a"]),
        ("disabled", vec!["one=a"]),
        ("above", vec!["one=a", "above"]),
        ("nowhere", vec!["one=a"]),
    ];
    for (passes, redraws) in [(2, false), (2, true), (1, false)] {
        page(passes, |page, stage| {
            page.redraws.set(redraws);
            let all = presses(stage);
            let mut ways: Vec<_> = ways
                .iter()
                .map(|(name, wanted)| {
                    let act = all.iter().find(|act| act.name == *name);
                    let act = act.unwrap_or_else(|| panic!("nobody presses {name}"));
                    (*name, act.events.clone(), wanted.clone())
                })
                .collect();
            ways.push(("Tab", key(Key::Tab), vec!["one=a", "two=b"]));
            for (name, moves, wanted) in ways {
                let events = [letter(Key::A), moves, letter(Key::B)].concat();
                let came = page.after(stage, "one", &[events]);
                assert_eq!(came.heard, wanted, "{name}, {passes} passes");
            }
            let events = [letter(Key::A), shift_tab(), letter(Key::B)].concat();
            let came = page.after(stage, "two", &[events]);
            assert_eq!(came.heard, ["two=a", "one=b"], "Shift and Tab");
        });
    }
}

/// A press on the group ends the word, and its letters stay as they are. What still comes of the word is lost.
#[test]
fn what_waits_of_a_word_that_a_press_on_its_group_has_ended_is_lost() {
    for (passes, redraws) in [(2, false), (2, true), (1, false)] {
        page(passes, |page, stage| {
            page.redraws.set(redraws);
            let press = click(place(stage, "group.startText"));
            let next = commits("な");
            let commits = vec![composed(""), commits("に")];
            let events = [vec![composed("ni")], press, commits].concat();
            let came = page.after(stage, "group", &[events]);
            assert_eq!(came.heard, ["group=ni"], "{passes} passes, again: {redraws}");
            // The next word is another one.
            stage.frame(4.0, vec![composed("na")]);
            stage.frame(4.0, vec![next]);
            assert_eq!(page.value("group"), "niな");
        });
    }
}

#[test]
fn a_word_of_an_input_method_belongs_to_the_field_in_which_it_was_typed() {
    for passes in [2, 1] {
        page(passes, |page, stage| {
            let press = click(stage.part("below.control").center());
            // The frame ends the word, or leaves it open: then its letters stay.
            let ends = vec![composed("ni"), composed(""), commits("に")];
            let came = page.after(stage, "one", &[[ends, press.clone()].concat()]);
            assert_eq!(came.heard, ["one=ni", "one=に", "below"], "{passes} passes");
            let open = vec![composed("ni")];
            let came = page.after(stage, "one", &[[open, press.clone()].concat()]);
            assert_eq!(came.heard, ["one=ni", "below"], "{passes} passes");
            // A letter over the word ends it, and Enter is for the text again.
            let over = [vec![composed("ni")], letter(Key::A), key(Key::Enter)].concat();
            let came = page.after(stage, "one", &[over]);
            assert_eq!(came.heard, ["one=ni", "one=a", "one submits"], "{passes} passes");
            // An Enter submits once, and before the press.
            let submits = [letter(Key::A), key(Key::Enter), press].concat();
            let came = page.after(stage, "one", &[submits]);
            assert_eq!(came.heard, ["one=a", "one submits", "below"], "{passes} passes");
        });
    }
}

/// A press or Tab, with something else that the user does with the keys before it and behind it.
fn each_key_around_each_move(passes: usize, order: fn([&Act; 3]) -> [&Act; 3]) {
    page(passes, |page, stage| {
        let mut keys = typed();
        let tabs = keys.split_off(8);
        let mut wrong = Vec::new();
        let moves = [presses(stage), tabs].concat();
        for moves in &moves {
            for key in &keys {
                compare(page, stage, "one", &order([key, moves, &keys[0]]), &mut wrong);
            }
        }
        assert_none(&wrong, moves.len() * keys.len());
    });
}

#[test]
fn one_frame_does_what_one_frame_for_each_does_with_every_key_before_a_press() {
    each_key_around_each_move(2, |row| row);
}

#[test]
fn one_frame_does_what_one_frame_for_each_does_with_every_key_behind_a_press() {
    each_key_around_each_move(2, |[key, moves, letter]| [letter, moves, key]);
}

#[test]
fn it_does_so_with_one_pass_and_every_key_before_a_press() {
    each_key_around_each_move(1, |row| row);
}

#[test]
fn it_does_so_with_one_pass_and_every_key_behind_a_press() {
    each_key_around_each_move(1, |[key, moves, letter]| [letter, moves, key]);
}

/// The user may type into any of them, and move on twice.
#[test]
fn it_does_so_from_every_field_and_behind_several_presses() {
    for passes in [2, 1] {
        page(passes, |page, stage| {
            let (keys, presses) = (typed(), presses(stage));
            let (letter, tab, tab_back) = (&keys[0], &keys[8], &keys[9]);
            let (mut wrong, mut all) = (Vec::new(), 0);
            for (at, press) in presses.iter().enumerate() {
                let next = &presses[(at + 1) % presses.len()];
                let start = ["area", "password", "read", "group"][at % 4];
                for row in [
                    [letter, press, next, letter],
                    [letter, press, tab, letter],
                    [letter, tab_back, press, letter],
                ] {
                    compare(page, stage, start, &row, &mut wrong);
                    all += 1;
                }
            }
            for row in [
                [tab, tab, letter],
                [tab_back, tab, letter],
                [tab_back, tab_back, letter],
            ] {
                compare(page, stage, "area", &row, &mut wrong);
                all += 1;
            }
            assert_none(&wrong, all);
        });
    }
}

/// Wherever a slow application cuts what the user does into frames, the same comes of it.
#[test]
fn it_does_not_matter_where_a_frame_ends() {
    for passes in [2, 1] {
        page(passes, |page, stage| {
            let at = |name: &str| click(stage.part(&format!("{name}.control")).center());
            let events = [
                letter(Key::A),
                at("two"),
                letter(Key::B),
                key(Key::Tab),
                vec![composed("ni"), composed(""), commits("に")],
                at("below"),
            ]
            .concat();
            let wanted = ["one=a", "two=b", "area=ni", "area=に", "below"];
            for cut in 0..events.len() {
                for other in (cut..events.len()).step_by(3) {
                    let (first, rest) = events.split_at(cut);
                    let (second, third) = rest.split_at(other - cut);
                    let frames = [first, second, third].map(<[_]>::to_vec);
                    let came = page.after(stage, "one", &frames);
                    assert_eq!(came.heard, wanted, "cut at {cut} and {other}, {passes} passes");
                }
            }
        });
    }
}

#[test]
fn what_waits_for_the_next_frame_asks_for_it_and_comes_before_what_that_brings() {
    page(2, |page, stage| {
        let two = click(stage.part("two.control").center());
        page.after(stage, "one", &[]);
        stage.frame(4.0, [letter(Key::A), two, letter(Key::B)].concat());
        assert_eq!(*page.heard.borrow(), ["one=a"]);
        assert!(!stage.is_at_rest(), "the rest of it waits");
        stage.frame(4.0, letter(Key::C));
        assert!(!stage.is_at_rest(), "it still does");
        stage.frame(4.0, Vec::new());
        assert_eq!(*page.heard.borrow(), ["one=a", "two=b", "two=bc"]);
    });
}

/// egui takes the focus with Escape from a field that has got it only in the last frame.
#[test]
fn escape_leaves_the_focus_in_a_field_that_was_pressed_in_the_same_frame() {
    for passes in [2, 1] {
        page(passes, |page, stage| {
            for (start, field) in [("one", "two"), ("two", "two"), ("one", "area"), ("area", "area")] {
                let press = click(stage.part(&format!("{field}.control")).center());
                let events = [press, letter(Key::A), key(Key::Escape), letter(Key::B)].concat();
                let came = page.after(stage, start, &[events]);
                let wanted = ["a", "ab"].map(|text| format!("{field}={text}"));
                assert_eq!(came.heard, wanted, "from {start}, {passes} passes");
                let focus = format!("{field}.control");
                assert_eq!(came.focus, Some(focus), "from {start}, {passes} passes");
            }
        });
    }
}

/// The press brings the field itself, and it stands nowhere before.
#[test]
fn letters_behind_a_press_reach_a_field_that_comes_with_it() {
    for passes in [2, 1] {
        for in_a_panel in [true, false] {
            let (is_open, value) = (Cell::new(false), RefCell::new(String::new()));
            let mut stage = Stage::open(|ui| {
                let field = |ui: &mut Ui| {
                    let mut value = value.borrow_mut();
                    use_as(ui, "field", |ui| Input::new(&mut value).label("Name").show(ui)).response
                };
                let mut open = is_open.get();
                if in_a_panel {
                    let popover = Popover::new("Edit").open(&mut open).trigger(|ui| {
                        use_as(ui, "edit", |ui| Button::new("Edit").show(ui));
                    });
                    popover.show(ui, |ui| {
                        field(ui);
                    });
                } else if use_as(ui, "edit", |ui| Button::new("Edit").show(ui)).pressed() {
                    open = true;
                    field(ui).request_focus();
                } else if open {
                    field(ui);
                }
                is_open.set(open);
            });
            stage.draws_at_most(passes);
            let edit = stage.part("edit.control").center();
            stage.frame(16.0, [click(edit), letter(Key::A), letter(Key::B)].concat());
            stage.wait(400.0);
            let about = format!("in a panel: {in_a_panel}, {passes} passes");
            assert_eq!(*value.borrow(), "ab", "{about}");
        }
    }
}

/// Where nothing moves the focus, all of it acts in the frame in which it comes.
#[test]
fn a_frame_with_only_keys_or_only_one_press_is_not_cut() {
    page(2, |page, stage| {
        let above = click(stage.part("above.control").center());
        page.after(stage, "one", &[]);
        let shortcut = Event::Key {
            key: Key::A,
            physical_key: None,
            pressed: true,
            repeat: false,
            modifiers: Modifiers::CTRL | Modifiers::COMMAND,
        };
        let keys = [letter(Key::A), key(Key::Enter), vec![shortcut], letter(Key::B)].concat();
        stage.frame(4.0, keys);
        assert_eq!(*page.heard.borrow(), ["one=a", "one submits", "one=b"]);
        page.heard.borrow_mut().clear();
        stage.frame(4.0, above);
        assert_eq!(*page.heard.borrow(), ["above"]);
    });
}
