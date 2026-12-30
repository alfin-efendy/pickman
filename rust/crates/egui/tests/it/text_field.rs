//! What Input and Textarea have in common: what they remember, and how they take keys, an input method and the
//! pointer.

use std::cell::{Cell, RefCell};

use egui::accesskit::{Action, ActionData, ActionRequest, TreeId};
use egui::text_edit::TextEditState;
use egui::{
    Context, CursorIcon, Event, Id, ImeEvent, Key, Modifiers, Pos2, RawInput, Rect, Stroke, Ui, ViewportId,
    ViewportInfo, pos2, vec2,
};
use pickman_egui::theme::color32;
use pickman_egui::{Input, InputEvent, InputKind, Textarea, TextareaEvent};
use pickman_tokens::Colors;

use crate::stage::{Stage, key_event, light};

fn text(text: &str) -> Event {
    Event::Text(text.to_owned())
}

fn with_command(key: Key) -> Event {
    Event::Key {
        key,
        physical_key: None,
        pressed: true,
        repeat: false,
        modifiers: Modifiers::CTRL | Modifiers::COMMAND,
    }
}

fn undo(stage: &mut Stage<'_>) {
    stage.frame(0.0, vec![with_command(Key::Z)]);
    stage.rest();
}

fn show(ui: &mut Ui, label: &str, kind: InputKind, value: &mut String) -> Vec<InputEvent> {
    Input::new(value).label(label).kind(kind).show(ui).events
}

/// A letter before a click must never be copied to the field which the click will reach.
#[test]
fn a_field_pressed_after_tab_does_not_read_the_letter_before_the_press() {
    for passes in [1, 2] {
        let values = ["name", "password", "other"].map(|_| RefCell::new(String::new()));
        let mut stage = Stage::open(|ui| {
            for (index, name) in ["name", "password", "other"].into_iter().enumerate() {
                let mut value = values[index].borrow_mut();
                let mut input = Input::new(&mut value).label(name).id(Id::unique(name));
                if index == 1 {
                    input = input.kind(InputKind::Password);
                }
                pickman_egui::shared::use_as(ui, name, |ui| input.show(ui));
            }
        });
        stage.draws_at_most(passes);
        stage.key(Key::Tab);
        assert_eq!(stage.focus().as_deref(), Some("name.control"));
        let at = stage.part("other.control").center();
        let events = vec![
            text("a"),
            key_event(Key::Tab, true, false),
            key_event(Key::Tab, false, false),
            text("b"),
            Event::PointerMoved(at),
            crate::stage::button(at, true),
            crate::stage::button(at, false),
            text("c"),
        ];
        stage.frame(16.0, events);
        assert_eq!(stage.focus().as_deref(), Some("other.control"));
        assert!(!values[2].borrow().contains('b'), "{passes} passes: {values:?}");
    }
}

/// The text field drawn last must not put its own input method over that of the password.
#[test]
fn the_input_method_stays_with_the_password_when_the_user_leaves_a_field_below_it() {
    for passes in [1, 2] {
        let (password, name) = (RefCell::new(String::new()), RefCell::new(String::new()));
        let ime = Cell::new(None);
        let mut stage = Stage::open(|ui| {
            pickman_egui::shared::use_as(ui, "password", |ui| {
                show(ui, "Password", InputKind::Password, &mut password.borrow_mut());
            });
            pickman_egui::shared::use_as(ui, "name", |ui| {
                show(ui, "Name", InputKind::Text, &mut name.borrow_mut());
            });
            ime.set(ui.output(|output| output.ime.as_ref().map(|ime| ime.rect.center())));
        });
        stage.draws_at_most(passes);
        stage.click(stage.part("name.control").center());
        let field = stage.part("password.control");
        let at = field.center();
        let events = vec![
            text("a"),
            Event::PointerMoved(at),
            crate::stage::button(at, true),
            crate::stage::button(at, false),
            text("b"),
        ];
        stage.frame(16.0, events);
        assert_eq!(stage.focus().as_deref(), Some("password.control"));
        assert!(
            ime.get().is_some_and(|at| field.contains(at)),
            "{passes} passes: {ime:?}"
        );
    }
}

// What it remembers

/// Long enough for egui to remember the text for its undo.
const SETTLES: f64 = 1600.0;

/// Two fields of which one stands there at a time, in the same place.
#[derive(Default)]
struct Pages {
    /// The first, none at all, or the second.
    page: Cell<usize>,
    first: RefCell<String>,
    second: RefCell<String>,
}

impl Pages {
    /// Shows the first and puts the focus into it.
    fn open<'a>(&'a self, draw: impl Fn(&mut Ui, usize, &mut String) + 'a) -> Stage<'a> {
        let mut stage = Stage::open(move |ui| match self.page.get() {
            0 => draw(ui, 0, &mut self.first.borrow_mut()),
            1 => (),
            _ => draw(ui, 1, &mut self.second.borrow_mut()),
        });
        stage.key(Key::Tab);
        stage
    }
}

#[test]
fn undo_does_not_bring_the_text_of_a_field_that_has_gone_into_the_next_one() {
    for kind in [InputKind::Password, InputKind::Text] {
        let pages = Pages::default();
        let mut stage = pages.open(|ui, page, value| {
            let kind = if page == 0 { kind } else { InputKind::Text };
            show(ui, "Key", kind, value);
        });
        stage.frame(0.0, vec![text("pretend")]);
        stage.wait(SETTLES);
        pages.page.set(1);
        stage.rest();
        pages.page.set(2);
        stage.rest();
        stage.key(Key::Tab);
        assert_eq!(stage.focus().as_deref(), Some("control"));
        undo(&mut stage);
        assert_eq!(*pages.second.borrow(), "", "{kind:?}");
    }
}

#[test]
fn undo_does_not_bring_it_into_a_field_that_takes_its_place_at_once() {
    // Another name, another kind, or only another text of the application.
    for (label, kind, second) in [
        ("Name", InputKind::Password, ""),
        ("Name", InputKind::Password, "pretend"),
        ("Key", InputKind::Text, "pretend"),
        ("Key", InputKind::Password, ""),
        ("Key", InputKind::Password, "other"),
        ("Key", InputKind::Password, "pretend"),
    ] {
        let pages = Pages::default();
        *pages.second.borrow_mut() = second.to_owned();
        let mut stage = pages.open(|ui, page, value| {
            let (label, kind) = if page == 0 {
                ("Key", InputKind::Password)
            } else {
                (label, kind)
            };
            show(ui, label, kind, value);
        });
        stage.frame(0.0, vec![text("before")]);
        stage.wait(SETTLES);
        stage.frame(0.0, vec![with_command(Key::A)]);
        stage.frame(0.0, vec![text("pretend")]);
        if second.is_empty() {
            stage.frame(0.0, vec![with_command(Key::A)]);
            stage.frame(0.0, vec![key_event(Key::Backspace, true, false)]);
        }
        stage.wait(SETTLES);
        stage.frame(0.0, vec![with_command(Key::A)]);
        pages.page.set(2);
        stage.rest();
        undo(&mut stage);
        assert_eq!(*pages.second.borrow(), second, "{label} {kind:?}");
        // The first undo could have merely undone Select All.
        undo(&mut stage);
        assert_eq!(*pages.second.borrow(), second, "{label} {kind:?}");
        // Nor is a selection left.
        stage.frame(0.0, vec![text("!")]);
        assert_eq!(*pages.second.borrow(), format!("{second}!"), "{label} {kind:?}");
    }
}

#[test]
fn a_second_password_in_the_same_place_keeps_nothing_of_the_first_even_when_equal() {
    for next in ["", "shared"] {
        let value = RefCell::new(String::new());
        let events = RefCell::new(Vec::new());
        let mut stage = Stage::open(|ui| {
            let changes = show(ui, "Key", InputKind::Password, &mut value.borrow_mut());
            events.borrow_mut().extend(changes);
        });
        stage.key(Key::Tab);
        stage.frame(0.0, vec![text("pretend")]);
        stage.wait(SETTLES);
        let replace = if next.is_empty() {
            key_event(Key::Backspace, true, false)
        } else {
            text(next)
        };
        stage.frame(0.0, vec![with_command(Key::A), replace]);
        stage.wait(SETTLES);
        assert_eq!(*value.borrow(), next);
        events.take();
        // The next account's password occupies the very same slot in the application.
        *value.borrow_mut() = next.to_owned();
        undo(&mut stage);
        assert_eq!(events.take(), []);
        assert_eq!(*value.borrow(), next);
    }
}

#[test]
fn redo_does_not_restore_a_password_in_a_second_empty_field_in_the_same_place() {
    let value = RefCell::new(String::new());
    let mut stage = Stage::open(|ui| {
        show(ui, "Key", InputKind::Password, &mut value.borrow_mut());
    });
    stage.key(Key::Tab);
    stage.frame(0.0, vec![text("pretend")]);
    stage.wait(SETTLES);
    undo(&mut stage);
    assert_eq!(*value.borrow(), "");
    *value.borrow_mut() = String::new();
    stage.frame(0.0, vec![with_command(Key::Y)]);
    assert_eq!(*value.borrow(), "");
}

#[test]
fn a_password_set_and_deleted_in_one_frame_does_not_reach_the_next_account() {
    let value = RefCell::new(String::new());
    let mut stage = Stage::open(|ui| {
        show(ui, "Key", InputKind::Password, &mut value.borrow_mut());
    });
    stage.key(Key::Tab);
    *value.borrow_mut() = "pretend".to_owned();
    stage.frame(
        0.0,
        vec![with_command(Key::A), key_event(Key::Backspace, true, false)],
    );
    assert_eq!(*value.borrow(), "");
    *value.borrow_mut() = String::new();
    undo(&mut stage);
    assert_eq!(*value.borrow(), "");
}

#[test]
fn the_same_scratch_buffer_does_not_pass_a_password_between_accounts() {
    for command in [Key::Z, Key::Y] {
        let passwords = RefCell::new([String::new(), String::new()]);
        let account = Cell::new(0);
        let mut scratch = String::new();
        let mut stage = Stage::open(|ui| {
            let password = &mut passwords.borrow_mut()[account.get()];
            scratch.clone_from(password);
            let events = show(ui, "Key", InputKind::Password, &mut scratch);
            if !events.is_empty() {
                password.clone_from(&scratch);
            }
        });
        stage.key(Key::Tab);
        stage.frame(0.0, vec![text("pretend")]);
        stage.wait(SETTLES);
        if command == Key::Z {
            stage.frame(
                0.0,
                vec![with_command(Key::A), key_event(Key::Backspace, true, false)],
            );
        } else {
            undo(&mut stage);
        }
        stage.wait(SETTLES);
        assert_eq!(passwords.borrow()[0], "");
        account.set(1);
        stage.frame(0.0, vec![with_command(command)]);
        assert_eq!(passwords.borrow()[1], "", "{command:?}");
    }
}

#[test]
fn a_password_with_its_own_id_can_undo_a_deletion_and_redo_it() {
    let value = RefCell::new(String::new());
    let mut stage = Stage::open(|ui| {
        Input::new(&mut value.borrow_mut())
            .kind(InputKind::Password)
            .label("Key")
            .id(Id::unique("first account"))
            .show(ui);
    });
    stage.key(Key::Tab);
    stage.frame(0.0, vec![text("pretend")]);
    stage.wait(SETTLES);
    stage.key(Key::Backspace);
    stage.wait(SETTLES);
    assert_eq!(*value.borrow(), "preten");
    undo(&mut stage);
    assert_eq!(*value.borrow(), "pretend");
    stage.frame(0.0, vec![with_command(Key::Y)]);
    assert_eq!(*value.borrow(), "preten");
}

#[test]
fn a_password_that_is_shown_as_a_plain_text_brings_nothing_back_that_was_a_password() {
    let (value, kind) = (RefCell::new(String::new()), Cell::new(InputKind::Password));
    let mut stage = Stage::open(|ui| {
        let mut value = value.borrow_mut();
        let input = Input::new(&mut value).label("Key").id(Id::unique("key"));
        input.kind(kind.get()).show(ui);
    });
    stage.key(Key::Tab);
    stage.frame(0.0, vec![text("pretend")]);
    stage.wait(SETTLES);
    stage.frame(0.0, vec![with_command(Key::A)]);
    stage.frame(0.0, vec![text("shown")]);
    stage.wait(SETTLES);
    kind.set(InputKind::Text);
    stage.rest();
    undo(&mut stage);
    assert_eq!(*value.borrow(), "shown");
}

#[test]
fn undo_does_not_bring_it_into_another_window() {
    let ctx = Context::default();
    light().apply(&ctx);
    let id = Id::unique("key");
    let windows = [ViewportId::ROOT, ViewportId::from_hash_of("second")];
    let mut values = [String::new(), String::new()];
    for frame in 0..120 {
        for (index, window) in windows.into_iter().enumerate() {
            let events = match (index, frame) {
                (0, 5) | (1, 110) => vec![key_event(Key::Tab, true, false)],
                (0, 8) => vec![text("pretend")],
                (1, 114) => vec![with_command(Key::Z)],
                _ => Vec::new(),
            };
            let mut input = RawInput {
                viewport_id: window,
                time: Some(f64::from(frame) * 0.016),
                screen_rect: Some(Rect::from_min_size(Pos2::ZERO, vec2(800.0, 600.0))),
                events,
                ..RawInput::default()
            };
            for window in windows {
                input.viewports.insert(window, ViewportInfo::default());
            }
            let kind = [InputKind::Password, InputKind::Text][index];
            let value = &mut values[index];
            let output = ctx.run_ui(input, |ui| {
                Input::new(value).label("Key").kind(kind).id(id).show(ui);
                assert!(index == 0 || frame < 114 || ui.memory(|memory| memory.has_focus(id)));
            });
            output.drop_without_applying_deltas();
        }
    }
    assert_eq!(values, ["pretend", ""]);
}

#[test]
fn egui_keeps_nothing_of_a_text_and_still_knows_that_one_is_typed() {
    let value = RefCell::new(String::new());
    let mut stage = Stage::open(|ui| {
        show(ui, "Key", InputKind::Password, &mut value.borrow_mut());
    });
    assert!(!stage.ctx.text_edit_focused());
    stage.key(Key::Tab);
    stage.frame(0.0, vec![text("pretend")]);
    stage.wait(SETTLES);
    // An application asks this before it takes a key for a shortcut.
    assert!(stage.ctx.text_edit_focused());
    let left = TextEditState::load(&stage.ctx, stage.id_of("control")).unwrap_or_default();
    assert_eq!(left.cursor.char_range(), None);
    let now = (egui::text::CCursorRange::default(), String::new());
    assert!(!left.undoer().has_undo(&now), "its undo holds the password");
}

#[test]
fn undo_works_in_a_field_that_stays_also_when_the_application_moves_its_text() {
    let values = RefCell::new(vec![String::new()]);
    let mut stage = Stage::open(|ui| {
        show(ui, "Key", InputKind::Text, &mut values.borrow_mut()[0]);
    });
    stage.key(Key::Tab);
    for part in ["one", " two"] {
        stage.frame(0.0, vec![text(part)]);
        stage.wait(SETTLES);
    }
    let before = values.borrow().as_ptr();
    values.borrow_mut().extend(vec!["another".to_owned(); 100]);
    assert_ne!(values.borrow().as_ptr(), before);
    stage.rest();
    undo(&mut stage);
    assert_eq!(values.borrow()[0], "one");
    // A text that the application has set in it can be undone too.
    values.borrow_mut()[0] = "set".to_owned();
    stage.wait(SETTLES);
    undo(&mut stage);
    assert_eq!(values.borrow()[0], "one");
}

// What it fires

fn changed(value: &str) -> InputEvent {
    InputEvent::ValueChange(value.to_owned())
}

fn enter() -> Event {
    key_event(Key::Enter, true, false)
}

/// An Input "Name" whose value the application holds, with everything that it has fired.
#[derive(Default)]
struct Name {
    value: RefCell<String>,
    events: RefCell<Vec<InputEvent>>,
    read_only: Cell<bool>,
}

impl Name {
    /// Opens it with the focus.
    fn open(&self) -> Stage<'_> {
        let mut stage = Stage::open(|ui| {
            let mut value = self.value.borrow_mut();
            let input = Input::new(&mut value).label("Name");
            let answer = input.read_only(self.read_only.get()).show(ui);
            let has_changed = answer
                .events
                .iter()
                .any(|event| matches!(event, InputEvent::ValueChange(_)));
            assert_eq!(answer.response.changed(), has_changed);
            self.events.borrow_mut().extend(answer.events);
        });
        stage.key(Key::Tab);
        stage
    }
}

/// The same for a Textarea.
#[derive(Default)]
struct Notes {
    value: RefCell<String>,
    events: RefCell<Vec<TextareaEvent>>,
}

impl Notes {
    fn open(&self) -> Stage<'_> {
        let mut stage = Stage::open(|ui| {
            let mut value = self.value.borrow_mut();
            let answer = Textarea::new(&mut value).label("Notes").show(ui);
            self.events.borrow_mut().extend(answer.events);
        });
        stage.key(Key::Tab);
        stage
    }
}

#[test]
fn a_slow_frame_fires_each_change_and_each_enter_in_their_order() {
    let name = Name::default();
    let mut stage = name.open();
    let release = key_event(Key::Enter, false, false);
    stage.frame(50.0, vec![text("a"), enter(), release, text("b"), enter()]);
    let events = [
        changed("a"),
        InputEvent::Submit,
        changed("ab"),
        InputEvent::Submit,
    ];
    assert_eq!(name.events.take(), events);
    // Also when the text is in the end what it was.
    let back = key_event(Key::Backspace, true, false);
    stage.frame(50.0, vec![text("c"), back]);
    assert_eq!(name.events.take(), [changed("abc"), changed("ab")]);

    let notes = Notes::default();
    let mut stage = notes.open();
    stage.frame(50.0, vec![text("a"), enter(), text("b")]);
    let events = ["a", "a\n", "a\nb"].map(|value| TextareaEvent::ValueChange(value.to_owned()));
    assert_eq!(notes.events.take(), events);
}

#[test]
fn what_takes_the_place_of_a_selection_is_one_change() {
    let name = Name::default();
    let mut stage = name.open();
    stage.frame(0.0, vec![text("one")]);
    name.events.take();
    let all = || with_command(Key::A);
    // Enter leaves the selection as it is.
    stage.frame(0.0, vec![all(), enter(), text("two")]);
    assert_eq!(name.events.take(), [InputEvent::Submit, changed("two")]);
    stage.frame(0.0, vec![all(), Event::Paste("three".to_owned())]);
    assert_eq!(name.events.take(), [changed("three")]);
    // The same text once more is no change.
    stage.frame(0.0, vec![all(), Event::Paste("three".to_owned())]);
    assert_eq!(name.events.take(), []);
}

#[test]
fn a_word_that_an_input_method_gives_is_one_change() {
    let name = Name::default();
    let mut stage = name.open();
    stage.frame(0.0, vec![preedit("ni")]);
    assert_eq!(name.events.take(), [changed("ni")]);
    // Most of them empty their own text first.
    stage.frame(0.0, vec![preedit(""), commit("に")]);
    assert_eq!(name.events.take(), [changed("に")]);
    stage.frame(0.0, vec![preedit("ho")]);
    stage.frame(0.0, vec![preedit("")]);
    assert_eq!(name.events.take(), [changed("にho"), changed("に")]);
}

fn preedit(text: &str) -> Event {
    let text = text.to_owned();
    Event::Ime(ImeEvent::Preedit {
        text,
        active_range_chars: None,
    })
}

fn commit(text: &str) -> Event {
    Event::Ime(ImeEvent::Commit(text.to_owned()))
}

// An input method

fn shows_a_caret(stage: &Stage<'_>) -> bool {
    stage.lines().iter().any(|line| line.width > 0.0)
}

fn release() -> Event {
    key_event(Key::Enter, false, false)
}

#[test]
fn enter_submits_nothing_when_the_application_sets_a_text_while_it_ends_a_composition() {
    let name = Name::default();
    let mut stage = name.open();
    stage.frame(0.0, vec![preedit("ni")]);
    name.events.take();
    *name.value.borrow_mut() = "Alfina".to_owned();
    stage.frame(0.0, vec![preedit(""), commit("に"), enter()]);
    stage.frame(0.0, vec![release()]);
    // The word belongs to the text that is no longer there.
    assert_eq!(*name.value.borrow(), "Alfina");
    assert_eq!(name.events.take(), []);
    assert!(shows_a_caret(&stage));
    // The next word and the next Enter are the user's again.
    stage.frame(0.0, vec![preedit("ho")]);
    stage.frame(0.0, vec![preedit(""), commit("ほ"), enter()]);
    stage.frame(0.0, vec![release()]);
    assert_eq!(name.value.borrow().replace('ほ', ""), "Alfina");
    name.events.take();
    stage.frame(0.0, vec![enter()]);
    assert_eq!(name.events.take(), [InputEvent::Submit]);
}

#[test]
fn a_commit_between_enter_and_its_release_cannot_change_the_replacement_text() {
    for key_first in [false, true] {
        let name = Name::default();
        let mut stage = name.open();
        stage.frame(0.0, vec![preedit("ni")]);
        name.events.take();
        if key_first {
            stage.frame(0.0, vec![enter()]);
        }
        *name.value.borrow_mut() = "Alfina".to_owned();
        stage.frame(0.0, if key_first { vec![] } else { vec![enter()] });
        stage.frame(16.0, vec![preedit(""), commit("に"), release()]);
        assert_eq!(*name.value.borrow(), "Alfina");
        assert_eq!(name.events.take(), []);
        stage.frame(16.0, vec![commit("a"), enter()]);
        assert_eq!(name.events.take(), [changed("Alafina"), InputEvent::Submit]);
    }
}

#[test]
fn enter_then_a_commit_in_the_next_frame_finishes_the_word_only() {
    let name = Name::default();
    let mut stage = name.open();
    stage.frame(0.0, vec![preedit("ni")]);
    stage.frame(16.0, vec![enter()]);
    stage.frame(16.0, vec![commit("に"), release()]);
    assert_eq!(name.events.take(), [changed("ni"), changed("に")]);
    stage.key(Key::Enter);
    assert_eq!(name.events.take(), [InputEvent::Submit]);
}

#[test]
fn a_press_in_the_field_ends_a_composition_and_the_next_enter_submits() {
    let name = Name::default();
    let mut stage = name.open();
    stage.frame(0.0, vec![preedit("ni")]);
    stage.click(stage.part("control").center());
    name.events.take();
    stage.key(Key::Enter);
    assert_eq!(name.events.take(), [InputEvent::Submit]);
    stage.frame(0.0, vec![text("k")]);
    stage.key(Key::Enter);
    assert_eq!(name.events.take(), [changed("nik"), InputEvent::Submit]);
}

#[test]
fn a_composition_ends_when_the_field_becomes_read_only() {
    let name = Name::default();
    let mut stage = name.open();
    stage.frame(0.0, vec![preedit("ni")]);
    name.events.take();
    name.read_only.set(true);
    stage.frame(0.0, vec![preedit(""), commit("に")]);
    name.read_only.set(false);
    stage.key(Key::Enter);
    assert_eq!(name.events.take(), [InputEvent::Submit]);
    // Its letters are a text like any other now, and nothing is selected.
    stage.frame(0.0, vec![text("k")]);
    assert_eq!(name.events.take(), [changed("nik")]);
}

#[test]
fn an_empty_paste_or_text_does_not_end_a_composition_for_enter() {
    for empty in [Event::Paste(String::new()), text(""), text("\n"), text("\r")] {
        let name = Name::default();
        let mut stage = name.open();
        stage.frame(0.0, vec![preedit("ni")]);
        stage.frame(16.0, vec![empty.clone(), enter()]);
        assert_eq!(name.events.take(), [changed("ni")], "{empty:?}");
    }
}

#[test]
fn only_the_key_that_ends_a_composition_submits_nothing() {
    // In one slow frame, a word, its key and another Enter.
    for (events, fired) in [
        (vec![enter(), commit("に"), release(), enter()], 1),
        (vec![commit("に"), enter(), release(), enter()], 1),
        (vec![commit("に"), enter(), release()], 0),
        // A letter behind the word: this Enter is one of the user.
        (vec![commit("に"), text("!"), enter()], 1),
        // It only chose a word, and the composition goes on.
        (vec![enter(), release(), enter()], 0),
    ] {
        let name = Name::default();
        let mut stage = name.open();
        stage.frame(0.0, vec![preedit("ni")]);
        stage.frame(50.0, events.clone());
        let submits = name.events.take();
        let submits = submits
            .iter()
            .filter(|event| **event == InputEvent::Submit)
            .count();
        assert_eq!(submits, fired, "{events:?}");
    }
    // A letter or a paste takes the place of the word, which is over by that.
    for (typed, value) in [(text("a"), "a"), (Event::Paste("x".to_owned()), "x")] {
        let name = Name::default();
        let mut stage = name.open();
        stage.frame(0.0, vec![preedit("ni")]);
        name.events.take();
        stage.frame(50.0, vec![typed, enter()]);
        assert_eq!(name.events.take(), [changed(value), InputEvent::Submit]);
    }
    // A word without a composition, as some input methods give each letter.
    let name = Name::default();
    let mut stage = name.open();
    stage.frame(50.0, vec![commit("a"), enter()]);
    assert_eq!(name.events.take(), [changed("a"), InputEvent::Submit]);
}

#[test]
fn in_a_textarea_the_key_that_ends_a_composition_adds_no_line() {
    for (events, value) in [
        (vec![commit("に"), enter()], "に"),
        (vec![preedit(""), commit("に"), enter()], "に"),
        (vec![enter(), commit("に")], "に"),
        // The next one adds a line, also in the same slow frame.
        (vec![commit("に"), enter(), release(), enter()], "に\n"),
        (vec![commit("に"), text("!"), enter()], "に!\n"),
    ] {
        let notes = Notes::default();
        let mut stage = notes.open();
        stage.frame(0.0, vec![preedit("ni")]);
        stage.frame(50.0, events.clone());
        assert_eq!(*notes.value.borrow(), value, "{events:?}");
        // Nor does it while it is still held.
        if value == "に" {
            stage.frame(50.0, vec![enter()]);
            assert_eq!(*notes.value.borrow(), value, "{events:?}");
        }
        stage.frame(0.0, vec![release()]);
        stage.frame(0.0, vec![enter()]);
        assert_eq!(*notes.value.borrow(), format!("{value}\n"), "{events:?}");
        // One that is held adds a line each time.
        stage.frame(50.0, vec![enter()]);
        assert_eq!(*notes.value.borrow(), format!("{value}\n\n"), "{events:?}");
    }
}

#[test]
fn an_enter_that_a_textarea_does_not_take_stays_there_for_the_application() {
    let notes = Notes::default();
    let seen = Cell::new(0);
    let mut stage = Stage::open(|ui| {
        let mut value = notes.value.borrow_mut();
        Textarea::new(&mut value).label("Notes").show(ui);
        seen.set(seen.get() + ui.input(|input| input.num_presses(Key::Enter)));
    });
    stage.key(Key::Tab);
    stage.frame(0.0, vec![preedit("ni")]);
    stage.frame(0.0, vec![commit("に"), enter()]);
    assert_eq!((notes.value.borrow().as_str(), seen.get()), ("に", 1));
}

// One line

fn by_a_reader(action: Action, id: Id, text: &str) -> Event {
    Event::AccessKitActionRequest(ActionRequest {
        action,
        target_tree: TreeId::ROOT,
        target_node: id.accesskit_id(),
        data: Some(ActionData::Value(text.into())),
    })
}

#[test]
fn a_paste_at_the_pointer_takes_its_turn_between_keys() {
    let name = Name::default();
    let mut stage = name.open();
    let at = stage.part("control").left_center() + vec2(3.0, 0.0);
    stage.point(at);
    let paste = |text: &str| Event::MiddleClickPaste {
        pos: at,
        text: text.to_owned(),
    };
    stage.frame(
        50.0,
        vec![text("z"), paste("a\r\nb"), enter(), text("!"), paste("c")],
    );
    assert_eq!(
        name.events.take(),
        [
            changed("z"),
            changed("a bz"),
            InputEvent::Submit,
            changed("a b!z"),
            changed("ca b!z")
        ]
    );
    assert_eq!(*name.value.borrow(), "ca b!z");

    let notes = Notes::default();
    let mut stage = notes.open();
    stage.frame(0.0, vec![text("one\ntwo")]);
    notes.events.take();
    let pos = stage.part("control").left_center() + vec2(3.0, 5.0);
    stage.point(pos);
    stage.frame(
        50.0,
        vec![
            Event::MiddleClickPaste {
                pos,
                text: "a".to_owned(),
            },
            text("!"),
        ],
    );
    let expected = ["one\natwo", "one\na!two"].map(|s| TextareaEvent::ValueChange(s.to_owned()));
    assert_eq!(notes.events.take(), expected);
}

#[test]
fn a_middle_paste_into_an_unfocused_field_takes_the_focus_for_the_following_keys() {
    let name = Name::default();
    let mut stage = name.open();
    stage.click(pos2(20.0, 20.0));
    let pos = stage.part("control").center();
    stage.point(pos);
    let paste = Event::MiddleClickPaste {
        pos,
        text: "a".to_owned(),
    };
    stage.frame(50.0, vec![text("before"), paste, text("!")]);
    assert_eq!(name.events.take(), [changed("a"), changed("a!")]);
    assert_eq!(stage.focused(), Some(stage.id_of("control")));
}

#[test]
fn a_paste_that_moves_the_focus_does_not_copy_the_following_letters_to_both_fields() {
    for reverse in [false, true] {
        let plain = RefCell::new(String::new());
        let password = RefCell::new(String::new());
        let at = Cell::new(Pos2::ZERO);
        let mut stage = Stage::open(|ui| {
            let name = |ui: &mut Ui| show(ui, "Name", InputKind::Text, &mut plain.borrow_mut());
            if !reverse {
                name(ui);
            }
            let input = Input::new(&mut password.borrow_mut())
                .label("Key")
                .kind(InputKind::Password)
                .show(ui);
            at.set(input.response.rect.center());
            if reverse {
                name(ui);
            }
        });
        stage.key(Key::Tab);
        if reverse {
            stage.key(Key::Tab);
        }
        stage.point(at.get());
        let paste = Event::MiddleClickPaste {
            pos: at.get(),
            text: "a".to_owned(),
        };
        stage.frame(50.0, vec![text("before"), paste, text("!")]);
        assert_eq!(*password.borrow(), "a!");
        assert_eq!(*plain.borrow(), "before");
        stage.frame(0.0, vec![text("?")]);
        assert_eq!(*password.borrow(), "a!?");
    }
}

#[test]
fn each_value_from_a_screen_reader_takes_its_turn() {
    for focused in [true, false] {
        let name = Name::default();
        let mut stage = name.open();
        let id = stage.id_of("control");
        let set = |value| by_a_reader(Action::SetValue, id, value);
        if !focused {
            stage.click(pos2(20.0, 20.0));
        }
        stage.frame(50.0, vec![set("a"), enter(), set("b\r\nc"), set("")]);
        let mut expected = vec![changed("a")];
        if focused {
            expected.push(InputEvent::Submit);
        }
        expected.extend([changed("b c"), changed("")]);
        assert_eq!(name.events.take(), expected);
        assert_eq!(stage.focused().is_some(), focused);
    }
}

type Way<'a> = &'a dyn Fn(&Stage<'_>) -> Event;

#[test]
fn no_way_brings_the_end_of_a_line_into_an_input() {
    let lines = "one\r\ntwo\nthree\rfour";
    let joined = "one two three four";
    let middle = |stage: &Stage<'_>| Event::MiddleClickPaste {
        pos: stage.part("control").center(),
        text: lines.to_owned(),
    };
    let set = |stage: &Stage<'_>| by_a_reader(Action::SetValue, stage.id_of("control"), lines);
    let replace = |stage: &Stage<'_>| by_a_reader(Action::ReplaceSelectedText, stage.id_of("control"), lines);
    let ways: [(&str, bool, Way<'_>); 7] = [
        ("a press with the wheel", false, &middle),
        ("a press with the wheel in the focus", true, &middle),
        ("a screen reader", false, &set),
        ("a screen reader in the focus", true, &set),
        ("a screen reader at the caret", true, &replace),
        ("a typed text", true, &|_| text(lines)),
        ("a word", true, &|_| commit(lines)),
    ];
    for (way, has_focus, event) in ways {
        let name = Name::default();
        let mut stage = name.open();
        if !has_focus {
            stage.click(pos2(20.0, 20.0));
            assert_eq!(stage.focused(), None);
        }
        stage.point(stage.part("control").center());
        let event = event(&stage);
        stage.frame(0.0, vec![event]);
        assert_eq!(*name.value.borrow(), joined, "{way}");
        assert_eq!(name.events.take(), [changed(joined)], "{way}");
        stage.rest();
        assert_eq!(name.events.take(), [], "{way}");
    }
}

#[test]
fn what_comes_with_the_key_enter_is_no_text() {
    let name = Name::default();
    let mut stage = name.open();
    for end in ["\n", "\r", "\r\n"] {
        stage.frame(0.0, vec![text(end), commit(end)]);
        assert_eq!(*name.value.borrow(), "", "{end:?}");
    }
    assert_eq!(name.events.take(), []);
    // Nor does a word that is on its way hold one.
    stage.frame(0.0, vec![preedit("a\r\nb")]);
    assert_eq!(*name.value.borrow(), "a b");
    stage.frame(0.0, vec![commit("c")]);
    assert_eq!(*name.value.borrow(), "c");
}

// The pointer

/// The colour and the width of the line, once it has faded.
#[track_caller]
fn line(stage: &mut Stage<'_>) -> Stroke {
    stage.wait(250.0);
    let control = stage.part("control");
    let mut rects = stage.rects().into_iter();
    let line = rects.find(|seen| seen.line.width > 0.0 && seen.rect == control);
    line.unwrap_or_else(|| panic!("the control has no line")).line
}

/// Just outside of each side. egui takes a pointer there for one on the field.
fn beside(control: Rect) -> [Pos2; 4] {
    [
        control.left_center() - vec2(2.0, 0.0),
        control.right_center() + vec2(2.0, 0.0),
        control.center_top() - vec2(0.0, 2.0),
        control.center_bottom() + vec2(0.0, 2.0),
    ]
}

#[test]
fn a_pointer_beside_it_brings_neither_hover_nor_the_focus() {
    let name = Name::default();
    let mut stage = name.open();
    let control = stage.part("control");
    stage.click(pos2(20.0, 20.0));
    let at_rest = line(&mut stage);
    for at in beside(control) {
        stage.point(at);
        assert_eq!(line(&mut stage), at_rest, "over {at}");
        assert_eq!(stage.cursor(), CursorIcon::Default, "over {at}");
        stage.press_down(at);
        assert_eq!(stage.focused(), None, "pressed at {at}");
        // Nor does it when the pointer goes on into the field.
        stage.point(control.center());
        stage.let_go(control.center());
        stage.rest();
        assert_eq!(stage.focused(), None, "drawn from {at}");
        stage.click(at);
        assert_eq!(stage.focused(), None, "clicked at {at}");
    }
    stage.point(control.center());
    assert_ne!(line(&mut stage), at_rest);
    assert_eq!(stage.cursor(), CursorIcon::Text);
}

#[test]
fn a_press_beside_the_field_does_not_paste_or_report_a_hit() {
    for multiline in [false, true] {
        let value = RefCell::new(String::new());
        let hit = Cell::new(false);
        let mut stage = Stage::open(|ui| {
            let mut value = value.borrow_mut();
            let response = if multiline {
                Textarea::new(&mut value).label("Notes").show(ui).response
            } else {
                Input::new(&mut value).label("Name").show(ui).response
            };
            if response.contains_pointer() || response.clicked() {
                hit.set(true);
            }
        });
        let control = stage.part("control");
        let paste = |pos| Event::MiddleClickPaste {
            pos,
            text: "a".to_owned(),
        };
        for pos in beside(control) {
            stage.point(pos);
            stage.frame(0.0, vec![paste(pos)]);
            assert_eq!(*value.borrow(), "", "{pos}");
            assert_eq!(stage.focused(), None, "{pos}");
            stage.click(pos);
            assert!(!hit.get(), "{pos}");
        }
        // The pointer has already moved on by the time the field sees this paste.
        stage.point(control.center());
        stage.frame(0.0, vec![paste(beside(control)[0])]);
        assert_eq!(*value.borrow(), "");
        stage.frame(0.0, vec![paste(control.center())]);
        assert_eq!(*value.borrow(), "a");
        assert!(hit.get());
    }
}

#[test]
fn a_click_beside_it_takes_the_focus_away_as_any_click_elsewhere() {
    let name = Name::default();
    let mut stage = name.open();
    for at in beside(stage.part("control")) {
        stage.key(Key::Tab);
        assert!(stage.focused().is_some());
        // egui does so when the button goes up.
        stage.press_down(at);
        stage.let_go(at);
        assert_eq!(stage.focused(), None, "{at}");
        assert!(!shows_a_caret(&stage), "{at}");
    }
}

#[test]
fn a_selection_goes_on_when_the_pointer_leaves_the_field() {
    let name = Name::default();
    let mut stage = name.open();
    stage.frame(0.0, vec![text("Alfina")]);
    let control = stage.part("control");
    // From the padding on, which belongs to the field.
    stage.press_down(control.left_center() + vec2(3.0, 0.0));
    for at in [control.center(), control.right_center() + vec2(60.0, 30.0)] {
        stage.frame(20.0, vec![Event::PointerMoved(at)]);
    }
    stage.let_go(control.right_center() + vec2(60.0, 30.0));
    stage.frame(0.0, vec![Event::Copy]);
    assert_eq!(stage.copied(), Some("Alfina"));
}

#[test]
fn a_very_narrow_field_has_the_press_area_of_every_control() {
    let mut value = String::new();
    let mut stage = Stage::open(|ui| {
        ui.set_max_width(16.0);
        show(ui, "Name", InputKind::Text, &mut value);
    });
    let middle = stage.part("control").center();
    stage.click(middle + vec2(14.0, 0.0));
    assert_eq!(stage.focused(), None);
    stage.click(middle + vec2(11.0, 0.0));
    assert_eq!(stage.focus().as_deref(), Some("control"));
}

// Read-only

/// The place of the caret, from its top to its bottom.
#[track_caller]
fn caret(stage: &Stage<'_>) -> Rect {
    let mut lines = stage.lines().into_iter();
    let line = lines.find(|line| line.width > 0.0);
    let line = line.unwrap_or_else(|| panic!("there is no caret"));
    assert_eq!((line.width, line.color), (1.0, color32(Colors::LIGHT.foreground)));
    Rect::from_points(&line.points)
}

#[test]
fn the_caret_of_a_read_only_field_stands_where_that_of_another_one_does() {
    let places = |read_only: bool| {
        let name = Name::default();
        *name.value.borrow_mut() = "hk-7f2c".to_owned();
        name.read_only.set(read_only);
        let mut stage = name.open();
        let mut places = vec![caret(&stage)];
        for key in [
            Key::ArrowLeft,
            Key::ArrowLeft,
            Key::Home,
            Key::ArrowRight,
            Key::End,
        ] {
            stage.key(key);
            places.push(caret(&stage));
        }
        let text = stage.text().rect;
        stage.click(pos2(text.center().x, text.center().y));
        places.push(caret(&stage));
        assert_eq!(*name.value.borrow(), "hk-7f2c");
        assert_eq!(name.events.take(), []);
        places
    };
    let places_of_it = places(true);
    assert_eq!(places_of_it, places(false));
    assert!(places_of_it[1].left() < places_of_it[0].left());

    // In several lines too, where it goes with its row.
    let rows = |read_only: bool| {
        let mut value = "one\ntwo\nthree".to_owned();
        let mut stage = Stage::open(|ui| {
            let area = Textarea::new(&mut value).label("Notes");
            area.read_only(read_only).show(ui);
        });
        stage.key(Key::Tab);
        let last = caret(&stage);
        stage.key(Key::ArrowUp);
        [last, caret(&stage)]
    };
    assert_eq!(rows(true), rows(false));
}

#[test]
fn the_caret_of_a_read_only_field_blinks_and_is_gone_without_the_focus() {
    let name = Name::default();
    name.read_only.set(true);
    let mut stage = name.open();
    // Also without a text.
    caret(&stage);
    stage.wait(400.0);
    assert!(stage.is_at_rest(), "only the caret still asks");
    caret(&stage);
    let next = stage.next_frame().unwrap_or_default();
    stage.frame(next, Vec::new());
    assert!(!shows_a_caret(&stage));
    stage.frame(0.0, vec![key_event(Key::ArrowLeft, true, false)]);
    caret(&stage);
    stage.activate(false);
    assert!(!shows_a_caret(&stage), "in a window that the user has left");
    assert_eq!(stage.next_frame(), None);
    stage.activate(true);
    stage.click(pos2(20.0, 20.0));
    assert!(!shows_a_caret(&stage));
    stage.wait(250.0);
    assert_eq!(stage.next_frame(), None);
}

#[test]
fn a_password_that_the_application_sets_keeps_the_caret_but_not_the_undo() {
    let value = RefCell::new("abc".to_owned());
    let events = RefCell::new(Vec::new());
    let mut stage = Stage::open(|ui| {
        let changes = show(ui, "Key", InputKind::Password, &mut value.borrow_mut());
        events.borrow_mut().extend(changes);
    });
    stage.key(Key::Tab);
    stage.key(Key::Home);
    stage.key(Key::ArrowRight);
    *value.borrow_mut() = "other".to_owned();
    stage.rest();
    undo(&mut stage);
    assert_eq!(events.take(), []);
    stage.frame(0.0, vec![text("!")]);
    assert_eq!(events.take(), [changed("o!ther")]);
    *value.borrow_mut() = "x".to_owned();
    stage.frame(0.0, vec![text("!")]);
    assert_eq!(events.take(), [changed("x!")]);
}

#[test]
fn undo_does_not_bring_back_a_password_that_the_application_has_replaced() {
    let value = RefCell::new(String::new());
    let mut stage = Stage::open(|ui| {
        show(ui, "Key", InputKind::Password, &mut value.borrow_mut());
    });
    stage.key(Key::Tab);
    for part in ["one", " two"] {
        stage.frame(0.0, vec![text(part)]);
        stage.wait(SETTLES);
    }
    // What the user has typed since can still be undone.
    undo(&mut stage);
    assert_eq!(*value.borrow(), "one");
    *value.borrow_mut() = "another".to_owned();
    stage.wait(SETTLES);
    undo(&mut stage);
    assert_eq!(*value.borrow(), "another");
}
