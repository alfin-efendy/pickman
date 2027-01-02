//! Textarea: what a case of its contract cannot say.

use std::cell::{Cell, RefCell};

use egui::accesskit::{Invalid, Role};
use egui::{Event, Key, Modifiers, Rect, ScrollArea, Stroke, Ui, pos2, vec2};
use pickman_egui::shared::FieldScope;
use pickman_egui::theme::color32;
use pickman_egui::{Button, Textarea, TextareaEvent};
use pickman_tokens::{Colors, Opacity, Radius};

use crate::stage::{Seen, Stage, assert_near, key_event};

const LIGHT: Colors = Colors::LIGHT;

/// Between the edge and the first row.
const PADDING: f32 = 12.0;
const ROW: f32 = 20.0;

fn show(ui: &mut Ui, notes: &RefCell<String>) -> Vec<TextareaEvent> {
    let mut notes = notes.borrow_mut();
    Textarea::new(&mut notes).label("Notes").show(ui).events
}

fn height(stage: &Stage<'_>) -> f32 {
    stage.part("control").height()
}

/// As many rows as this, numbered from 1 on.
fn rows(count: usize) -> String {
    let rows: Vec<_> = (1..=count).map(|row| row.to_string()).collect();
    rows.join("\n")
}

/// The place of a row in the window, from 0 on.
fn row(stage: &Stage<'_>, index: usize) -> Rect {
    let top = stage.text().rect.top() + ROW * index as f32;
    Rect::from_min_size(pos2(stage.text().rect.left(), top), vec2(1.0, ROW))
}

fn line(stage: &Stage<'_>) -> Seen {
    let control = stage.part("control");
    let mut rects = stage.rects().into_iter();
    let line = rects.find(|seen| seen.line.width > 0.0 && seen.rect == control);
    line.unwrap_or_else(|| panic!("the control has no line: {:?}", stage.rects()))
}

fn enter(stage: &mut Stage<'_>) {
    stage.frame(0.0, vec![key_event(Key::Enter, true, false)]);
}

fn wheel(stage: &mut Stage<'_>, way: f32) {
    let event = Event::MouseWheel {
        unit: egui::MouseWheelUnit::Point,
        delta: vec2(0.0, way),
        phase: egui::TouchPhase::Move,
        source: egui::MouseWheelSource::Wheel,
        modifiers: Modifiers::NONE,
    };
    stage.frame(16.0, vec![event]);
    stage.wait(600.0);
}

#[test]
fn it_grows_with_its_text_in_the_same_frame_and_scrolls_beyond_eight_rows() {
    let notes = RefCell::new(String::new());
    let mut stage = Stage::open(|ui| {
        show(ui, &notes);
    });
    assert_eq!(height(&stage), 64.0);
    stage.key(Key::Tab);
    for row_number in 1..=9 {
        stage.frame(0.0, vec![Event::Text(row_number.to_string())]);
        let high = 2.0 * PADDING + ROW * (row_number as f32).clamp(2.0, 8.0);
        assert_eq!(height(&stage), high, "with {row_number} rows");
        assert_eq!(line(&stage).rect.height(), high);
        let control = stage.part("control");
        let last = row(&stage, row_number - 1);
        assert!(
            last.bottom() <= control.bottom() - PADDING + 0.01,
            "{last} in {control}"
        );
        if row_number < 9 {
            assert_near(row(&stage, 0).top(), control.top() + PADDING, 0.01);
            enter(&mut stage);
        }
    }
    assert_eq!(*notes.borrow(), rows(9));
    // The ninth row stands where the eighth was, and the first has gone up.
    let control = stage.part("control");
    assert_near(row(&stage, 8).bottom(), control.bottom() - PADDING, 0.01);
    // It shrinks in the same frame too.
    stage.frame(0.0, vec![with_command(Key::A)]);
    stage.frame(0.0, vec![key_event(Key::Backspace, true, false)]);
    assert_eq!(height(&stage), 64.0);
}

fn with_command(key: Key) -> Event {
    Event::Key {
        key,
        physical_key: None,
        pressed: true,
        repeat: false,
        modifiers: if cfg!(target_os = "macos") {
            Modifiers::MAC_CMD | Modifiers::COMMAND
        } else {
            Modifiers::CTRL | Modifiers::COMMAND
        },
    }
}

#[test]
fn where_egui_draws_no_second_pass_it_is_right_in_the_next_frame() {
    let notes = RefCell::new(rows(8));
    let mut stage = Stage::open(|ui| {
        show(ui, &notes);
    });
    stage.draws_at_most(1);
    stage.key(Key::Tab);
    enter(&mut stage);
    assert!(!stage.is_at_rest(), "it asks for the next frame");
    stage.frame(0.0, Vec::new());
    let control = stage.part("control");
    assert_near(row(&stage, 8).bottom(), control.bottom() - PADDING, 0.01);
}

#[test]
fn a_pasted_text_shows_its_end_and_the_keys_bring_the_start_back() {
    let notes = RefCell::new(String::new());
    let mut stage = Stage::open(|ui| {
        show(ui, &notes);
    });
    stage.key(Key::Tab);
    stage.frame(0.0, vec![Event::Paste(rows(20))]);
    let control = stage.part("control");
    assert_eq!(control.height(), 184.0);
    assert_near(row(&stage, 19).bottom(), control.bottom() - PADDING, 0.01);
    let to_start = if cfg!(target_os = "macos") {
        Key::ArrowUp
    } else {
        Key::Home
    };
    stage.frame(0.0, vec![with_command(to_start)]);
    assert_near(row(&stage, 0).top(), control.top() + PADDING, 0.01);
}

#[test]
fn the_wheel_scrolls_it_and_leaves_the_caret() {
    let notes = RefCell::new(rows(20));
    let mut stage = Stage::open(|ui| {
        show(ui, &notes);
    });
    let control = stage.part("control");
    assert_near(row(&stage, 0).top(), control.top() + PADDING, 0.01);
    stage.point(control.center());
    wheel(&mut stage, -60.0);
    assert_near(row(&stage, 0).top(), control.top() + PADDING - 60.0, 1.0);
    // Further than its end it does not go.
    wheel(&mut stage, -2000.0);
    assert_near(row(&stage, 19).bottom(), control.bottom() - PADDING, 1.0);
    stage.wait(100.0);
    assert!(stage.is_at_rest());
    assert_eq!(stage.next_frame(), None);
}

#[test]
fn a_shorter_text_that_the_application_sets_is_seen_at_once() {
    let notes = RefCell::new(rows(20));
    let events = RefCell::new(Vec::new());
    let mut stage = Stage::open(|ui| events.borrow_mut().extend(show(ui, &notes)));
    stage.key(Key::Tab);
    let control = stage.part("control");
    assert_near(row(&stage, 19).bottom(), control.bottom() - PADDING, 0.01);
    *notes.borrow_mut() = rows(3);
    stage.frame(0.0, Vec::new());
    let control = stage.part("control");
    assert_eq!(control.height(), 84.0);
    assert_near(row(&stage, 0).top(), control.top() + PADDING, 0.01);
    assert!(events.borrow().is_empty());
}

#[test]
fn the_rows_are_those_of_its_options() {
    for (min, max, text, wanted) in [
        (4.0, 8.0, 1, 4.0),
        (1.0, 1.0, 5, 1.0),
        (3.0, 5.0, 9, 5.0),
        // One that asks for more at the start than at most has them.
        (4.0, 2.0, 9, 4.0),
        (0.0, 8.0, 1, 1.0),
    ] {
        let mut notes = rows(text);
        let stage = Stage::open(|ui| {
            let area = Textarea::new(&mut notes).label("Notes");
            area.min_rows(min).max_rows(max).show(ui);
        });
        assert_eq!(height(&stage), 2.0 * PADDING + ROW * wanted, "{min} to {max}");
    }
}

#[test]
fn a_long_line_wraps_between_the_paddings() {
    let notes = RefCell::new("Answer in Indonesian and run the tests afterwards.".to_owned());
    let stage = Stage::open(|ui| {
        ui.set_max_width(160.0);
        show(ui, &notes);
    });
    let control = stage.part("control");
    let text = stage.text();
    assert_eq!(text.rect.left(), control.left() + 16.0);
    assert!(text.rect.right() <= control.right() - 16.0);
    assert!(text.galley.rows.len() > 2);
    assert_eq!(
        control.height(),
        2.0 * PADDING + ROW * text.galley.rows.len() as f32
    );
    assert_eq!(line(&stage).radius, Radius::BASE.container);
}

#[test]
fn all_of_a_placeholder_can_be_read() {
    let placeholder = "Answer in Indonesian. Say what you will change, and run the tests afterwards.";
    let notes = RefCell::new(String::new());
    let mut stage = Stage::open(|ui| {
        ui.set_max_width(200.0);
        let mut notes = notes.borrow_mut();
        let area = Textarea::new(&mut notes).label("Notes");
        area.placeholder(placeholder).show(ui);
    });
    let inner = stage.part("control").shrink2(vec2(16.0, PADDING));
    let shown = stage.part("placeholder");
    assert!(shown.height() > 2.0 * ROW);
    assert!(inner.expand(0.01).contains_rect(shown), "{shown} in {inner}");
    let texts = stage.texts();
    assert_eq!(texts[texts.len() - 1].color, color32(LIGHT.muted_foreground));
    stage.key(Key::Tab);
    stage.frame(0.0, vec![Event::Text("k".to_owned())]);
    assert_eq!(height(&stage), 64.0);
}

#[test]
fn tab_goes_to_the_next_control_and_enter_adds_a_line() {
    let notes = RefCell::new("one".to_owned());
    let events = RefCell::new(Vec::new());
    let mut stage = Stage::open(|ui| {
        events.borrow_mut().extend(show(ui, &notes));
        pickman_egui::shared::use_as(ui, "save", |ui| Button::new("Save").show(ui));
    });
    stage.key(Key::Tab);
    enter(&mut stage);
    let added = TextareaEvent::ValueChange("one\n".to_owned());
    assert_eq!(events.take(), [added]);
    stage.key(Key::Tab);
    assert_eq!(stage.focus().as_deref(), Some("save.control"));
    assert_eq!(*notes.borrow(), "one\n");
    stage.tab_back();
    assert_eq!(stage.focus().as_deref(), Some("control"));
    assert_eq!(events.take(), []);
}

#[test]
fn shift_and_enter_add_a_line_as_on_the_other_platforms() {
    let notes = RefCell::new("one".to_owned());
    let mut stage = Stage::open(|ui| {
        show(ui, &notes);
    });
    stage.key(Key::Tab);
    let with = |modifiers| Event::Key {
        key: Key::Enter,
        physical_key: None,
        pressed: true,
        repeat: false,
        modifiers,
    };
    stage.frame(0.0, vec![with(Modifiers::SHIFT)]);
    assert_eq!(
        *notes.borrow(),
        "one
"
    );
    // This is a shortcut of the application.
    stage.frame(0.0, vec![with(Modifiers::CTRL | Modifiers::COMMAND)]);
    assert_eq!(
        *notes.borrow(),
        "one
"
    );
}

#[test]
fn it_has_the_states_of_an_input_and_moves_at_an_error() {
    let notes = RefCell::new("one".to_owned());
    let error = Cell::new(false);
    let mut stage = Stage::open(|ui| {
        let scope = FieldScope {
            label: Some("Instructions".to_owned()),
            error: error.get().then(|| "Say something.".to_owned()),
            required: true,
            ..FieldScope::default()
        };
        scope.show(ui, |ui| show(ui, &notes));
    });
    let settled = |stage: &mut Stage<'_>| {
        stage.wait(500.0);
        line(stage).line
    };
    let of = |width: f32, color| Stroke::new(width, color32(color));
    assert_eq!(settled(&mut stage), of(1.0, LIGHT.border));
    let at = stage.part("control").center();
    stage.point(at);
    assert_eq!(settled(&mut stage), of(1.0, LIGHT.border_strong));
    stage.click(at);
    assert_eq!(settled(&mut stage), of(2.0, LIGHT.ring));
    error.set(true);
    stage.frame(0.0, Vec::new());
    stage.frame(75.0, Vec::new());
    let way = stage.text().rect.left() - stage.part("control").left() - 16.0;
    assert_near(way, -6.0, 0.05);
    assert_eq!(settled(&mut stage), of(2.0, LIGHT.destructive_outline));

    let node = stage.node_of("control");
    assert_eq!(node.role(), Role::MultilineTextInput);
    assert_eq!(node.label(), Some("Instructions"));
    assert_eq!(node.description(), Some("Say something."));
    assert_eq!(node.invalid(), Some(Invalid::True));
    assert!(node.is_required());
}

#[test]
fn a_screen_reader_gets_the_place_of_the_control_and_not_that_of_the_whole_text() {
    let notes = RefCell::new(rows(20));
    let stage = Stage::open(|ui| {
        show(ui, &notes);
    });
    let place = stage.node_of("control").bounds().map(|place| place.height());
    assert_eq!(place, Some(184.0));
}

#[test]
fn disabled_by_a_field_it_is_not_dimmed_again_and_takes_nothing() {
    let notes = RefCell::new("one".to_owned());
    let mut stage = Stage::open(|ui| {
        let scope = FieldScope {
            disabled: true,
            ..FieldScope::default()
        };
        scope.show(ui, |ui| show(ui, &notes));
        let mut other = "two".to_owned();
        Textarea::new(&mut other).label("Other").disabled(true).show(ui);
    });
    let colors: Vec<_> = stage.some_texts().iter().map(|text| text.color).collect();
    let whole = color32(LIGHT.foreground);
    assert_eq!(colors, [whole, whole.gamma_multiply(Opacity::BASE.disabled)]);
    stage.click(stage.part("control").center());
    stage.frame(0.0, vec![Event::Text("x".to_owned())]);
    assert_eq!(stage.focused(), None);
    assert_eq!(*notes.borrow(), "one");
}

#[test]
fn a_page_that_scrolls_follows_the_caret() {
    let notes = RefCell::new(rows(2));
    let mut stage = Stage::open(|ui| {
        ScrollArea::vertical().max_height(100.0).show(ui, |ui| {
            ui.add_space(30.0);
            show(ui, &notes);
        });
    });
    stage.key(Key::Tab);
    for _ in 0..4 {
        enter(&mut stage);
        stage.wait(300.0);
    }
    let page = Rect::from_min_size(pos2(100.0, 100.0), vec2(600.0, 100.0));
    let last = row(&stage, 5);
    assert!(page.expand(1.0).contains_rect(last), "{last} in {page}");
}

/// The row of the caret, between the paddings of the control.
#[track_caller]
fn assert_the_caret_is_seen(stage: &Stage<'_>) {
    let inner = stage.part("control").shrink2(vec2(0.0, PADDING));
    let lines = stage.lines();
    let caret = lines.iter().find(|line| line.width > 0.0);
    let caret = caret.unwrap_or_else(|| panic!("there is no caret"));
    let row = Rect::from_points(&caret.points);
    // egui lets it stand a little out of its row.
    assert!(inner.expand(2.0).contains_rect(row), "{row} in {inner}");
}

#[test]
fn the_caret_stays_in_view_when_the_text_gets_other_rows() {
    // Another text of the application, with the caret behind as many letters as before.
    let notes = RefCell::new("a".repeat(20));
    let mut stage = Stage::open(|ui| {
        show(ui, &notes);
    });
    stage.key(Key::Tab);
    *notes.borrow_mut() = "x\n".repeat(10);
    stage.frame(0.0, Vec::new());
    assert_the_caret_is_seen(&stage);

    // Another width, another number of rows at most.
    let notes = RefCell::new("abcdefghijklmnopq ".repeat(60));
    let (width, most) = (Cell::new(600.0), Cell::new(8.0));
    let mut stage = Stage::open(|ui| {
        ui.set_max_width(width.get());
        let mut notes = notes.borrow_mut();
        Textarea::new(&mut notes)
            .label("Notes")
            .max_rows(most.get())
            .show(ui);
    });
    stage.key(Key::Tab);
    for (wide, rows) in [(150.0, 8.0), (150.0, 3.0), (600.0, 3.0), (300.0, 8.0)] {
        width.set(wide);
        most.set(rows);
        stage.frame(0.0, Vec::new());
        assert_the_caret_is_seen(&stage);
    }
}

#[test]
fn a_text_that_gets_other_rows_stays_where_the_wheel_has_brought_it() {
    let notes = RefCell::new(rows(20));
    let mut stage = Stage::open(|ui| {
        show(ui, &notes);
    });
    stage.key(Key::Tab);
    stage.point(stage.part("control").center());
    wheel(&mut stage, 2000.0);
    let top = row(&stage, 0).top();
    assert_near(top, stage.part("control").top() + PADDING, 1.0);
    let longer = format!("{}\n21\n22", notes.borrow().replacen('\n', "\n\n", 3));
    *notes.borrow_mut() = longer;
    stage.rest();
    assert_eq!(row(&stage, 0).top(), top);
    // The next letter brings the caret back.
    stage.frame(0.0, vec![Event::Text("!".to_owned())]);
    assert_the_caret_is_seen(&stage);
}

#[test]
fn the_rows_are_cut_at_the_padding_above_and_below() {
    let notes = RefCell::new(rows(20));
    let mut stage = Stage::open(|ui| {
        show(ui, &notes);
    });
    let control = stage.part("control");
    let inner = control.shrink2(vec2(0.0, PADDING));
    let shown = |stage: &Stage<'_>| stage.text().shown.y_range();
    assert_eq!(shown(&stage), inner.y_range(), "at the start");
    // Half a row, so that one is cut at each end.
    stage.point(control.center());
    wheel(&mut stage, -30.0);
    assert_near(row(&stage, 0).top(), inner.top() - 30.0, 1.0);
    assert_eq!(shown(&stage), inner.y_range(), "in the middle");
    // The part is the whole text, of which this piece is seen.
    assert_eq!(stage.part("text").height(), 20.0 * ROW);
    assert_eq!(
        stage.seen("text").map(|seen| seen.y_range()),
        Some(inner.y_range())
    );
    wheel(&mut stage, -2000.0);
    assert_eq!(shown(&stage), inner.y_range(), "at the end");

    // The paddings still take a press, and a selection stands in the rows alone.
    for at in [
        control.center_bottom() - vec2(0.0, 3.0),
        control.center_top() + vec2(0.0, 3.0),
    ] {
        stage.click(pos2(20.0, 20.0));
        assert_eq!(stage.focused(), None);
        stage.click(at);
        assert_eq!(stage.focus().as_deref(), Some("control"), "{at}");
    }
    stage.frame(0.0, vec![with_command(Key::A)]);
    assert_eq!(shown(&stage), inner.y_range());
}

#[test]
fn a_caret_is_cut_with_its_row_and_whole_in_a_whole_one() {
    let notes = RefCell::new(rows(20));
    let mut stage = Stage::open(|ui| {
        ui.visuals_mut().text_cursor.blink = false;
        show(ui, &notes);
    });
    let control = stage.part("control");
    let inner = control.shrink2(vec2(0.0, PADDING));
    stage.key(Key::Tab);
    let caret = |stage: &Stage<'_>| {
        let mut lines = stage.lines().into_iter();
        let line = lines.find(|line| line.width > 0.0);
        let line = line.unwrap_or_else(|| panic!("there is no caret"));
        (Rect::from_points(&line.points).y_range(), line.clip.y_range())
    };
    let (place, clip) = caret(&stage);
    // egui itself cuts half a point of it at the end of the text.
    assert!(
        clip.min <= place.min && place.max - clip.max <= 0.5,
        "{place:?} in {clip:?}"
    );
    // The last row goes down by half of its height.
    stage.point(control.center());
    wheel(&mut stage, 10.0);
    let (place, clip) = caret(&stage);
    assert!(
        place.min < inner.bottom() && place.max > inner.bottom(),
        "{place:?}"
    );
    assert_eq!(clip.max, inner.bottom());
}
