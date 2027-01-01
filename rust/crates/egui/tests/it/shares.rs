//! What egui gives a field when the focus moves in a slow frame.

use std::cell::{Cell, RefCell};

use egui::accesskit::{Action, ActionRequest, TreeId};
use egui::{Event, Id, Key, Pos2, TouchDeviceId, TouchId, TouchPhase, Ui, vec2};
use pickman_egui::shared::use_as;
use pickman_egui::{
    Button, ButtonSize, Field, Input, InputEvent, InputGroup, InputKind, Label, Textarea, TextareaEvent,
};

use crate::stage::{Stage, button, key_event, tab_back};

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

/// A letter as a keyboard gives it.
fn letter(key: Key) -> Vec<Event> {
    let text = Event::Text(key.name().to_lowercase());
    vec![key_event(key, true, false), text, key_event(key, false, false)]
}

fn place(stage: &Stage<'_>, part: &str) -> Pos2 {
    if part == "$" {
        let texts = stage.some_texts();
        let text = texts.iter().find(|text| text.text == "$");
        return text.unwrap_or_else(|| panic!("no text")).rect.center();
    }
    stage.part(part).center()
}

fn page(mut test: impl FnMut(&Page, &mut Stage<'_>, usize)) {
    for passes in [2, 1] {
        let page = Page::default();
        let mut stage = Stage::open(|ui| page.show(ui));
        stage.draws_at_most(passes);
        test(&page, &mut stage, passes);
    }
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

/// The Input already has the focus. A press beside its text keeps it there even with Tab in the same frame.
#[test]
fn returning_to_the_group_after_tab_does_not_lose_the_next_letter() {
    page(|page, stage, passes| {
        for (tab, part) in [
            (key_event(Key::Tab, true, false), "field.label"),
            (key_event(Key::Tab, true, false), "$"),
            (tab_back(), "field.label"),
        ] {
            page.begins(stage, "group");
            let key = vec![tab, key_event(Key::Tab, false, false)];
            let events = [key, click(place(stage, part)), letter(Key::A)].concat();
            let wanted = came(&["group=a"], Some("group.control"));
            assert_eq!(page.after(stage, &[events]), wanted, "{part}, {passes} passes");
        }
    });
}

#[test]
fn a_key_between_two_clicks_does_not_break_a_double_click() {
    page(|page, stage, passes| {
        page.begins(stage, "one");
        page.set("two", "hello world");
        stage.rest();
        let at = stage.part("two.control").left_center() + vec2(26.0, 0.0);
        stage.frame(16.0, click(at));
        let f1 = vec![key_event(Key::F1, true, false), key_event(Key::F1, false, false)];
        stage.frame(200.0, [f1, click(at)].concat());
        stage.frame(200.0, Vec::new());
        stage.frame(16.0, vec![Event::Copy]);
        assert_eq!(stage.copied(), Some("hello"), "{passes} passes");
    });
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
