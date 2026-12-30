//! A slow frame holds letters, something that moves the focus, and letters again. Each text field reads its own part of
//! it, whatever is drawn first. What has to come out stands here for one frame, for two or three that follow each other,
//! and for frames with a quiet one between them.

use std::cell::{Cell, RefCell};

use egui::accesskit::{Action, ActionData, ActionRequest, TreeId};
use egui::{Event, Id, ImeEvent, Key, Modifiers, Pos2, TouchDeviceId, TouchId, TouchPhase, Ui, pos2, vec2};
use pickman_egui::shared::{focused_by_key, use_as};
use pickman_egui::{
    Button, ButtonSize, Field, Input, InputEvent, InputGroup, InputKind, Label, Textarea, TextareaEvent,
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
    /// What the application has heard, in its order.
    heard: RefCell<Vec<String>>,
}

/// What has come of some frames.
#[derive(Debug, PartialEq)]
struct Came {
    /// By the name of what has told it. In one frame the application hears of its controls in the order of the drawing,
    /// so only the order of one control counts.
    heard: Vec<String>,
    focus: Option<String>,
}

fn came(heard: &[&str], focus: Option<&str>) -> Came {
    let mut heard: Vec<_> = heard.iter().map(|&heard| heard.to_owned()).collect();
    heard.sort_by_key(|heard| name_in(heard));
    Came {
        heard,
        focus: focus.map(str::to_owned),
    }
}

/// `one=a` and `one submits` come from `one`.
fn name_in(heard: &str) -> String {
    let name = heard.split(['=', ' ']).next();
    name.unwrap_or_default().to_owned()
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

    fn set(&self, name: &str, value: &str) {
        let at = FIELDS.iter().position(|field| *field == name);
        let at = at.unwrap_or_else(|| panic!("no field {name}"));
        value.clone_into(&mut self.values[at].borrow_mut());
    }

    /// Begins anew: every field is empty but the one that is read, and nothing stays of the last time.
    fn begins(&self, stage: &mut Stage<'_>, start: &str) {
        for name in FIELDS {
            self.set(name, if name == "read" { "read" } else { "" });
        }
        stage.frame(1000.0, vec![Event::PointerGone]);
        let start = Id::unique(start);
        stage.ctx.memory_mut(|memory| memory.request_focus(start));
        stage.rest();
        self.heard.borrow_mut().clear();
    }

    /// What has come of these frames, and holds that each value is the one that was told last.
    #[track_caller]
    fn after(&self, stage: &mut Stage<'_>, frames: &[Vec<Event>]) -> Came {
        for events in frames {
            stage.frame(16.0, events.clone());
        }
        stage.rest();
        let mut heard = self.heard.take();
        for (name, value) in FIELDS.iter().zip(&self.values) {
            let told = heard
                .iter()
                .rev()
                .find_map(|heard| heard.strip_prefix(&format!("{name}=")));
            if let Some(told) = told {
                assert_eq!(*value.borrow(), told, "{name}");
            }
        }
        heard.sort_by_key(|heard| name_in(heard));
        let focus = stage.focus();
        Came { heard, focus }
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

fn place(stage: &Stage<'_>, part: &str) -> Pos2 {
    if part == "$" {
        let texts = stage.some_texts();
        let text = texts.iter().find(|text| text.text == "$");
        return text.unwrap_or_else(|| panic!("no text")).rect.center();
    }
    stage.part(part).center()
}

/// All in one frame, each in one of its own, and with quiet ones between them.
fn frames(acts: &[Vec<Event>]) -> [Vec<Vec<Event>>; 3] {
    let quiet = acts.iter().flat_map(|act| [act.clone(), Vec::new()]);
    [vec![acts.concat()], acts.to_vec(), quiet.collect()]
}

fn page(mut test: impl FnMut(&Page, &mut Stage<'_>, usize)) {
    for passes in [2, 1] {
        let page = Page::default();
        let mut stage = Stage::open(|ui| page.show(ui));
        stage.draws_at_most(passes);
        test(&page, &mut stage, passes);
    }
}

#[test]
fn letters_before_a_press_elsewhere_are_typed() {
    // The part, what the application hears of the press, and what has the focus then.
    let presses = [
        ("above.control", Some("above"), Some("above.control")),
        ("below.control", Some("below"), Some("below.control")),
        ("two.control", None, Some("two.control")),
        ("area.control", None, Some("area.control")),
        ("read.control", None, Some("read.control")),
        ("disabled.control", None, None),
        ("label.text", None, Some("two.control")),
        ("field.label", None, Some("group.control")),
        ("$", None, Some("group.control")),
    ];
    page(|page, stage, passes| {
        for start in ["one", "area", "password", "group"] {
            for (part, tells, focus) in presses {
                if part.starts_with(start) || start == "group" && ["field.label", "$"].contains(&part) {
                    continue;
                }
                let at = place(stage, part);
                for (way, press) in [("a click", click(at)), ("a finger", tap(at))] {
                    let acts = [letter(Key::A), letter(Key::B), press];
                    for (index, frames) in frames(&acts).iter().enumerate() {
                        page.begins(stage, start);
                        let first = format!("{start}=a");
                        let second = format!("{start}=ab");
                        let mut wanted = vec![first.as_str(), second.as_str()];
                        wanted.extend(tells);
                        let about = format!("{start}, then {way} on {part}, way {index}, {passes} passes");
                        assert_eq!(page.after(stage, frames), came(&wanted, focus), "{about}");
                    }
                }
            }
            // On the free page.
            for (index, frames) in frames(&[letter(Key::A), click(NOWHERE)]).iter().enumerate() {
                page.begins(stage, start);
                let first = format!("{start}=a");
                let about = format!("{start}, then nowhere, way {index}, {passes} passes");
                assert_eq!(page.after(stage, frames), came(&[&first], None), "{about}");
            }
        }
    });
}

#[test]
fn letters_behind_a_press_belong_to_the_field_that_was_pressed() {
    page(|page, stage, passes| {
        for (start, to) in [
            ("one", "two"),
            ("one", "area"),
            ("one", "password"),
            ("one", "group"),
            ("group", "one"),
            ("area", "one"),
            ("password", "area"),
        ] {
            let at = place(stage, &format!("{to}.control"));
            for (way, press) in [("a click", click(at)), ("a finger", tap(at))] {
                let acts = [letter(Key::A), press, letter(Key::B), letter(Key::C)];
                for (index, frames) in frames(&acts).iter().enumerate() {
                    page.begins(stage, start);
                    let wanted = [format!("{start}=a"), format!("{to}=b"), format!("{to}=bc")];
                    let wanted = wanted.each_ref().map(String::as_str);
                    let focus = format!("{to}.control");
                    let about = format!("{start}, then {way} on {to}, way {index}, {passes} passes");
                    let came_out = page.after(stage, frames);
                    assert_eq!(came_out, came(&wanted, Some(&focus)), "{about}");
                }
            }
        }
        // Nobody takes them.
        for (part, tells, focus) in [
            ("above.control", Some("above"), Some("above.control")),
            ("below.control", Some("below"), Some("below.control")),
            ("read.control", None, Some("read.control")),
            ("disabled.control", None, None),
        ] {
            let press = click(place(stage, part));
            let acts = [letter(Key::A), press, letter(Key::B)];
            for (index, frames) in frames(&acts).iter().enumerate() {
                page.begins(stage, "two");
                let wanted: Vec<_> = ["two=a"].into_iter().chain(tells).collect();
                let about = format!("two, then {part}, way {index}, {passes} passes");
                assert_eq!(page.after(stage, frames), came(&wanted, focus), "{about}");
            }
        }
    });
}

#[test]
fn two_presses_give_each_field_its_letters() {
    page(|page, stage, passes| {
        let [one, two] = ["one.control", "two.control"].map(|part| click(place(stage, part)));
        let acts = [
            letter(Key::A),
            two.clone(),
            letter(Key::B),
            one,
            letter(Key::C),
            two,
            letter(Key::D),
        ];
        for (index, frames) in frames(&acts).iter().enumerate() {
            page.begins(stage, "one");
            // Each press puts the caret where the pointer is, which is behind the text.
            let wanted = came(&["one=a", "one=ac", "two=b", "two=bd"], Some("two.control"));
            assert_eq!(page.after(stage, frames), wanted, "way {index}, {passes} passes");
        }
    });
}

#[test]
fn letters_behind_tab_belong_to_the_next_field() {
    page(|page, stage, passes| {
        for (start, to, wanted) in [
            ("one", "two", vec!["one=a", "two=b"]),
            ("two", "area", vec!["two=a", "area=b"]),
            ("area", "password", vec!["area=a", "password=b"]),
            ("password", "read", vec!["password=a"]),
            ("read", "group", vec!["group=b"]),
            ("group", "below", vec!["group=a"]),
        ] {
            let acts = [letter(Key::A), key(Key::Tab), letter(Key::B)];
            for (index, frames) in frames(&acts).iter().enumerate() {
                page.begins(stage, start);
                let focus = format!("{to}.control");
                let about = format!("{start}, way {index}, {passes} passes");
                let came_out = page.after(stage, frames);
                assert_eq!(came_out, came(&wanted, Some(&focus)), "{about}");
            }
        }
    });
}

/// egui moves the focus once in a frame, so not every order comes out as in frames of their own. No letter goes to a field
/// that does not have the focus at the end.
#[test]
fn tab_and_a_press_in_one_frame_give_no_letter_to_a_wrong_field() {
    page(|page, stage, passes| {
        let [one, two] = ["one.control", "two.control"].map(|part| click(place(stage, part)));
        let (tab, x) = (key(Key::Tab), letter(Key::X));
        for (acts, heard, focus) in [
            ([one, tab.clone(), x.clone()], &["two=x"][..], "two.control"),
            ([tab.clone(), two.clone(), x.clone()], &["two=x"], "two.control"),
            // The press decides, and what is typed behind the Tab is lost.
            ([two.clone(), tab.clone(), x.clone()], &[], "two.control"),
            ([x.clone(), tab, two], &["one=x"], "two.control"),
        ] {
            page.begins(stage, "one");
            let came_out = page.after(stage, &[acts.concat()]);
            assert_eq!(came_out, came(heard, Some(focus)), "{acts:?}, {passes} passes");
        }
        // Against the order of the drawing.
        let one = click(place(stage, "one.control"));
        page.begins(stage, "two");
        let came_out = page.after(stage, &[[key(Key::Tab), one, x].concat()]);
        assert_eq!(came_out, came(&["one=x"], Some("one.control")), "{passes} passes");
    });
}

/// The focus comes to these only in the next frame. What is typed behind it in the same one is lost, as `Input` says, and
/// never goes to the field that was left.
#[test]
fn letters_behind_a_label_or_shift_and_tab_wait_for_the_next_frame_or_are_lost() {
    page(|page, stage, passes| {
        for (start, step, to) in [
            ("one", click(place(stage, "label.text")), "two"),
            ("one", click(place(stage, "field.label")), "group"),
            ("one", click(place(stage, "$")), "group"),
            ("two", shift_tab(), "one"),
        ] {
            let acts = [letter(Key::A), step, letter(Key::B)];
            for (index, frames) in frames(&acts).iter().enumerate() {
                page.begins(stage, start);
                let (first, second) = (format!("{start}=a"), format!("{to}=b"));
                let mut wanted = vec![first.as_str()];
                wanted.extend((index > 0).then_some(second.as_str()));
                let focus = format!("{to}.control");
                let about = format!("{start} to {to}, way {index}, {passes} passes");
                let came_out = page.after(stage, frames);
                assert_eq!(came_out, came(&wanted, Some(&focus)), "{about}");
            }
        }
    });
}

/// The limits that `Input` names, beside those of a Label: what a frame cannot know of a field that it draws for the first
/// time, and a screen reader, whose wish egui follows before it draws anything.
#[test]
fn a_new_field_gets_no_letters_and_the_one_of_a_screen_reader_gets_all_of_them() {
    for passes in [2, 1] {
        let (value, is_there) = (RefCell::new(String::new()), Cell::new(false));
        let mut stage = Stage::open(|ui| {
            let is_new = use_as(ui, "edit", |ui| Button::new("Edit").show(ui)).pressed();
            is_there.set(is_there.get() || is_new);
            if is_there.get() {
                let mut value = value.borrow_mut();
                let id = Id::unique("new");
                use_as(ui, "new", |ui| {
                    Input::new(&mut value).label("New").id(id).show(ui);
                });
                if is_new {
                    ui.ctx().memory_mut(|memory| memory.request_focus(id));
                }
            }
        });
        stage.draws_at_most(passes);
        let edit = click(place(&stage, "edit.control"));
        stage.frame(50.0, [edit, letter(Key::A)].concat());
        stage.frame(16.0, letter(Key::B));
        assert_eq!(stage.focus().as_deref(), Some("new.control"));
        assert_eq!(*value.borrow(), "b", "{passes} passes");
    }
    page(|page, stage, passes| {
        let goes = Event::AccessKitActionRequest(ActionRequest {
            action: Action::Focus,
            target_tree: TreeId::ROOT,
            target_node: Id::unique("two").accesskit_id(),
            data: None,
        });
        page.begins(stage, "one");
        let events = [letter(Key::A), vec![goes], letter(Key::B)].concat();
        let wanted = came(&["two=a", "two=ab"], Some("two.control"));
        assert_eq!(page.after(stage, &[events]), wanted, "{passes} passes");
    });
}

#[test]
fn every_kind_of_edit_counts_on_its_side_of_the_press() {
    let replace = |field: &str| {
        Event::AccessKitActionRequest(ActionRequest {
            action: Action::ReplaceSelectedText,
            target_tree: TreeId::ROOT,
            target_node: Id::unique(field).accesskit_id(),
            data: Some(ActionData::Value("hello".into())),
        })
    };
    let paste = || vec![Event::Paste("x\ny".to_owned())];
    let word = || vec![composed("ni"), composed(""), commits("に")];
    page(|page, stage, passes| {
        let two = place(stage, "two.control");
        for (before, behind, wanted) in [
            (paste(), paste(), vec!["one=x y", "two=x y"]),
            (
                key(Key::Enter),
                key(Key::Enter),
                vec!["one submits", "two submits"],
            ),
            (vec![replace("one")], vec![], vec!["one=hello"]),
            (vec![composed("ni")], letter(Key::B), vec!["one=ni", "two=b"]),
            (word(), word(), vec!["one=ni", "one=に", "two=ni", "two=に"]),
            (
                [letter(Key::A), letter(Key::B), key(Key::Backspace)].concat(),
                [letter(Key::C), key(Key::Backspace), letter(Key::D)].concat(),
                vec!["one=a", "one=ab", "one=a", "two=c", "two=", "two=d"],
            ),
        ] {
            for (index, frames) in frames(&[before, click(two), behind]).iter().enumerate() {
                page.begins(stage, "one");
                let came_out = page.after(stage, frames);
                let wanted = came(&wanted, Some("two.control"));
                assert_eq!(came_out, wanted, "way {index}, {passes} passes");
            }
        }
        // A word that was begun in an earlier frame ends before the press, also when a Button above takes that.
        for part in ["above", "below"] {
            let press = click(place(stage, &format!("{part}.control")));
            page.begins(stage, "one");
            stage.frame(16.0, vec![composed("ni")]);
            let ends = [vec![composed(""), commits("に")], press].concat();
            let focus = format!("{part}.control");
            let wanted = came(&["one=ni", "one=に", part], Some(&focus));
            assert_eq!(page.after(stage, &[ends]), wanted, "{part}, {passes} passes");
        }
    });
}

/// egui takes the focus for the lift, and a Button of the kit when the pointer goes down.
#[test]
fn a_press_over_several_frames_leaves_the_letters_to_who_has_the_focus() {
    page(|page, stage, passes| {
        let about = format!("{passes} passes");
        page.begins(stage, "one");
        let nowhere = [
            [
                letter(Key::A),
                vec![Event::PointerMoved(NOWHERE), button(NOWHERE, true)],
            ]
            .concat(),
            [letter(Key::B), vec![button(NOWHERE, false)], letter(Key::C)].concat(),
        ];
        assert_eq!(
            page.after(stage, &nowhere),
            came(&["one=a", "one=ab"], None),
            "{about}"
        );
        // Never in both, wherever the lift comes.
        for part in ["two", "below"] {
            let at = place(stage, &format!("{part}.control"));
            page.begins(stage, "one");
            let events = [
                [
                    letter(Key::A),
                    vec![Event::PointerMoved(at), button(at, true)],
                    letter(Key::B),
                ]
                .concat(),
                vec![button(at, false)],
            ];
            let heard = match part {
                "two" => vec!["one=a", "two=b"],
                _ => vec!["one=a", "below"],
            };
            let focus = format!("{part}.control");
            assert_eq!(page.after(stage, &events), came(&heard, Some(&focus)), "{about}");
        }
    });
}

/// Two fields and nothing else, so that no other control has asked for the focus before.
#[test]
fn it_is_so_where_no_other_control_stands() {
    for passes in [2, 1] {
        let values = [RefCell::new(String::new()), RefCell::new(String::new())];
        let mut stage = Stage::open(|ui| {
            for (name, value) in ["one", "two"].into_iter().zip(&values) {
                let mut value = value.borrow_mut();
                let input = Input::new(&mut value).label(name).id(Id::unique(name));
                use_as(ui, name, |ui| input.show(ui));
            }
        });
        stage.draws_at_most(passes);
        stage
            .ctx
            .memory_mut(|memory| memory.request_focus(Id::unique("one")));
        stage.rest();
        let [one, two] = ["one.control", "two.control"].map(|part| place(&stage, part));
        let moves = vec![Event::PointerMoved(one)];
        let events = [letter(Key::A), click(two), moves, letter(Key::B)];
        stage.frame(16.0, events.concat());
        let values = values.each_ref().map(|value| value.borrow().clone());
        assert_eq!(values, ["a", "b"], "{passes} passes");
        assert_eq!(stage.focus().as_deref(), Some("two.control"), "{passes} passes");
    }
}

/// It may still scroll the page. The focus comes only when it is lifted where it was.
#[test]
fn a_finger_that_goes_down_on_a_field_takes_no_letters_yet() {
    page(|page, stage, passes| {
        let two = place(stage, "two.control");
        let touch = tap(two);
        let (down, lift) = touch.split_at(3);
        page.begins(stage, "one");
        let events = [down.to_vec(), letter(Key::X)].concat();
        let wanted = came(&["one=x"], Some("one.control"));
        assert_eq!(page.after(stage, &[events]), wanted, "{passes} passes");
        let wanted = came(&["two=x"], Some("two.control"));
        let events = [lift.to_vec(), Vec::new(), letter(Key::X)];
        assert_eq!(page.after(stage, &events), wanted, "{passes} passes");
    });
}

/// What a Label was pressed for in the last frame has the focus from the beginning of this one.
#[test]
fn letters_in_the_frame_behind_a_press_on_a_label_belong_to_its_control() {
    page(|page, stage, passes| {
        let label = click(place(stage, "label.text"));
        let below = click(place(stage, "below.control"));
        page.begins(stage, "one");
        let frames = [label, [letter(Key::A), below].concat()];
        let wanted = came(&["below", "two=a"], Some("below.control"));
        assert_eq!(page.after(stage, &frames), wanted, "{passes} passes");
    });
}

/// The next frame begins with the pointer elsewhere. It has nothing to do with the press before.
#[test]
fn what_the_pointer_does_behind_a_press_changes_nothing_of_it() {
    page(|page, stage, passes| {
        let [one, two] = ["one.control", "two.control"].map(|part| place(stage, part));
        let moves = || vec![Event::PointerMoved(one)];
        for frames in [
            vec![[letter(Key::A), click(two), moves(), letter(Key::B)].concat()],
            vec![
                [letter(Key::A), click(two)].concat(),
                [moves(), letter(Key::B)].concat(),
            ],
        ] {
            page.begins(stage, "one");
            let wanted = came(&["one=a", "two=b"], Some("two.control"));
            assert_eq!(page.after(stage, &frames), wanted, "{passes} passes");
        }
        // An Enter of the next frame is one of the user, also behind a word that came with the press.
        page.begins(stage, "one");
        let word = vec![composed("ni"), composed(""), commits("に")];
        let frames = [[click(two), word].concat(), key(Key::Enter)];
        let wanted = came(&["two=ni", "two=に", "two submits"], Some("two.control"));
        assert_eq!(page.after(stage, &frames), wanted, "{passes} passes");
    });
}

#[test]
fn letters_behind_a_press_stand_where_the_pointer_has_put_the_caret() {
    page(|page, stage, passes| {
        for field in ["two", "area"] {
            for (index, wanted) in (0..3).zip(["xhello"; 3]) {
                let first = stage.part(&format!("{field}.control")).left_top() + vec2(13.0, 16.0);
                let acts = [click(first), letter(Key::X)];
                page.begins(stage, "one");
                page.set(field, "hello");
                stage.rest();
                let told = format!("{field}={wanted}");
                let focus = format!("{field}.control");
                let came_out = page.after(stage, &frames(&acts)[index]);
                assert_eq!(came_out, came(&[&told], Some(&focus)), "{passes} passes");
                let id = Id::unique(field);
                assert!(!focused_by_key(&stage.ctx, id), "the pointer brought the focus");
            }
        }
    });
}

/// Nothing typed: a click, a double click and a drag select as egui does it, and a key that types nothing does not
/// change that.
#[test]
fn a_press_without_letters_is_that_of_egui() {
    page(|page, stage, passes| {
        page.begins(stage, "one");
        page.set("two", "hello world");
        stage.rest();
        let at = stage.part("two.control").left_center() + vec2(26.0, 0.0);
        stage.frame(16.0, click(at));
        stage.frame(200.0, [key(Key::F1), click(at)].concat());
        stage.frame(200.0, Vec::new());
        stage.frame(16.0, vec![Event::Copy]);
        assert_eq!(stage.copied(), Some("hello"), "{passes} passes");
        // What is copied before a press is what was selected then.
        let above = click(place(stage, "above.control"));
        page.begins(stage, "read");
        let all = Event::Key {
            key: Key::A,
            physical_key: None,
            pressed: true,
            repeat: false,
            modifiers: Modifiers::COMMAND | Modifiers::CTRL,
        };
        stage.frame(16.0, [vec![all, Event::Copy], above].concat());
        assert_eq!(stage.copied(), Some("read"), "{passes} passes");
    });
}
