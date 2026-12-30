//! What Input and Textarea have in common: what they remember, and how they take keys, an input method and the
//! pointer.

use std::cell::{Cell, RefCell};

use egui::text_edit::TextEditState;
use egui::{Context, Event, Id, Key, Modifiers, Pos2, RawInput, Rect, Ui, ViewportId, ViewportInfo, vec2};
use pickman_egui::{Input, InputEvent, InputKind};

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
        // Nor is a selection left.
        stage.frame(0.0, vec![text("!")]);
        assert_eq!(*pages.second.borrow(), format!("{second}!"), "{label} {kind:?}");
    }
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
