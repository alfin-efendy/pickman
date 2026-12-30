//! What of a content that is too high a panel shows, for a user with a keyboard.

use std::cell::{Cell, RefCell};

use egui::{Event, Id, Key, Modifiers, Rect, Ui, UiBuilder, pos2, vec2};
use pickman_egui::shared::{part, use_as};
use pickman_egui::{Button, ButtonSize, Popover, PopoverSide, RadioGroup, RadioGroupItem};

use crate::stage::{Stage, assert_near, key_event};

/// An open Popover with a Button behind it. A test changes its place and what stands in it.
struct Held {
    open: Cell<bool>,
    at: Cell<egui::Pos2>,
    side: Cell<PopoverSide>,
    /// How much room there is above the content.
    above: Cell<f32>,
}

impl Default for Held {
    fn default() -> Self {
        Self {
            open: Cell::new(false),
            at: Cell::new(pos2(300.0, 200.0)),
            side: Cell::default(),
            above: Cell::new(0.0),
        }
    }
}

fn named(ui: &mut Ui, name: &str) {
    use_as(ui, name, |ui| Button::new(name).size(ButtonSize::Sm).show(ui));
}

impl Held {
    fn stage<'a>(&'a self, content: impl Fn(&mut Ui) + 'a) -> Stage<'a> {
        Stage::open(move |ui| {
            let mut open = self.open.get();
            let place = UiBuilder::new().max_rect(Rect::from_min_size(self.at.get(), vec2(200.0, 40.0)));
            ui.scope_builder(place, |ui| {
                let popover = Popover::new("Settings").open(&mut open).side(self.side.get());
                popover.trigger(|ui| named(ui, "trigger")).show(ui, |ui| {
                    if self.above.get() > 0.0 {
                        ui.allocate_space(vec2(100.0, self.above.get()));
                    }
                    content(ui);
                });
            });
            self.open.set(open);
            let place = Rect::from_min_size(pos2(600.0, 100.0), vec2(200.0, 40.0));
            ui.scope_builder(UiBuilder::new().max_rect(place), |ui| named(ui, "after"));
        })
    }

    /// With the panel open and at rest.
    fn opened<'a>(&'a self, content: impl Fn(&mut Ui) + 'a) -> Stage<'a> {
        let mut stage = self.stage(content);
        stage.key(Key::Tab);
        stage.key(Key::Enter);
        stage.wait(400.0);
        assert!(self.open.get());
        stage
    }
}

/// 60 rows of text.
fn rows(ui: &mut Ui) {
    for row in 0..60 {
        let text = ui.label(format!("Row {row}"));
        part(ui, &format!("row {row}"), &text);
    }
}

/// How far the first row has gone up since `start`.
fn scrolled(stage: &Stage<'_>, start: f32) -> f32 {
    start - stage.part("row 0").top()
}

fn down(key: Key) -> Vec<Event> {
    vec![key_event(key, true, false)]
}

// The keys that scroll.

#[test]
fn the_keys_scroll_it_also_while_a_control_in_it_has_the_focus() {
    for ms in [0.0, 16.0, 250.0] {
        let held = Held::default();
        let mut stage = held.opened(|ui| {
            named(ui, "Apply");
            rows(ui);
        });
        assert_eq!(stage.focus().as_deref(), Some("Apply.control"));
        let (panel, start) = (stage.part("panel"), stage.part("row 0").top());
        let page = panel.height();
        let last = stage.part("row 59").bottom() - panel.bottom() + 16.0;
        assert!(stage.seen("row 59").is_none());
        let steps: [(&[Key], f32); 9] = [
            (&[Key::ArrowDown], 20.0),
            (&[Key::PageDown], 20.0 + page),
            (&[Key::ArrowUp], page),
            (&[Key::PageUp], 0.0),
            (&[Key::End], last),
            (&[Key::PageUp], last - page),
            (&[Key::Home], 0.0),
            // One after the other, and never past an end.
            (&[Key::End, Key::PageDown, Key::ArrowUp], last - 20.0),
            (&[Key::PageUp, Key::Home, Key::PageUp, Key::PageDown], page),
        ];
        for (keys, wanted) in steps {
            stage.frame(ms, keys.iter().flat_map(|key| down(*key)).collect());
            stage.frame(ms, Vec::new());
            let now = scrolled(&stage, start);
            assert!(
                (now - wanted).abs() < 5.0,
                "{keys:?}: {now} and not {wanted}, {ms} ms"
            );
        }
        stage.key(Key::End);
        let row = stage.part("row 59");
        assert_eq!(stage.seen("row 59"), Some(row), "all of the last one");
        assert_eq!(
            stage.focus().as_deref(),
            Some("Apply.control"),
            "it keeps the focus"
        );
        // Tab leads on from there as before.
        stage.key(Key::Tab);
        assert_eq!(stage.focus().as_deref(), Some("after.control"));
        assert!(!held.open.get());
    }
}

#[test]
fn a_key_that_the_application_uses_does_not_scroll_it() {
    let held = Held::default();
    let mut stage = held.opened(|ui| {
        named(ui, "Apply");
        ui.input_mut(|input| input.consume_key(Modifiers::NONE, Key::PageDown));
        rows(ui);
    });
    let start = stage.part("row 0").top();
    stage.frame(16.0, down(Key::PageDown));
    stage.rest();
    assert_near(scrolled(&stage, start), 0.0, 0.01);
    stage.frame(16.0, down(Key::End));
    stage.rest();
    assert!(scrolled(&stage, start) > 100.0, "and only that one");
}

#[test]
fn a_key_that_a_group_of_the_kit_uses_does_not_scroll_it() {
    let (held, chosen) = (Held::default(), RefCell::new(Some("one".to_owned())));
    let mut stage = held.opened(|ui| {
        let items = ["one", "two", "three"].map(|name| RadioGroupItem::new(name, name));
        RadioGroup::new(items.into(), &mut chosen.borrow_mut())
            .label("Rows")
            .show(ui);
        rows(ui);
    });
    let start = stage.part("row 0").top();
    for (key, wanted) in [
        (Key::ArrowDown, "two"),
        (Key::ArrowDown, "three"),
        (Key::ArrowUp, "two"),
    ] {
        stage.frame(16.0, down(key));
        stage.rest();
        assert_eq!(chosen.borrow().as_deref(), Some(wanted));
        assert_near(scrolled(&stage, start), 0.0, 0.01);
    }
    stage.frame(16.0, down(Key::PageDown));
    stage.rest();
    assert!(scrolled(&stage, start) > 100.0);
}

#[test]
fn a_text_field_and_the_arrows_of_egui_do_not_scroll_it() {
    let (held, text) = (Held::default(), RefCell::new("text".to_owned()));
    let mut stage = held.opened(|ui| {
        let field = ui.text_edit_singleline(&mut *text.borrow_mut());
        part(ui, "field", &field);
        for name in ["plain", "other"] {
            let button = ui.button(name);
            part(ui, name, &button);
        }
        rows(ui);
    });
    let start = stage.part("row 0").top();
    assert_eq!(stage.focus().as_deref(), Some("field"));
    for key in [Key::PageDown, Key::PageUp, Key::End, Key::Home, Key::ArrowUp] {
        stage.frame(16.0, down(key));
        stage.rest();
        assert_near(scrolled(&stage, start), 0.0, 0.01);
    }
    // An arrow leads egui from one of its own controls to the next.
    let plain = stage.id_of("plain");
    stage.ctx.memory_mut(|memory| memory.request_focus(plain));
    stage.rest();
    stage.frame(16.0, down(Key::ArrowDown));
    stage.rest();
    assert_eq!(stage.focus().as_deref(), Some("other"));
    assert_near(scrolled(&stage, start), 0.0, 0.01);
    stage.frame(16.0, down(Key::PageDown));
    stage.rest();
    assert!(scrolled(&stage, start) > 100.0);
}

/// Only the panel that the focus stands in scrolls, and not the one around it.
#[test]
fn a_panel_around_the_one_with_the_focus_does_not_scroll() {
    let (held, inner) = (Held::default(), Cell::new(false));
    let mut stage = held.opened(|ui| {
        let mut open = inner.get();
        let popover = Popover::new("Inner").id(Id::unique("inner")).open(&mut open);
        let popover = popover.side(PopoverSide::Right);
        popover
            .trigger(|ui| named(ui, "inner"))
            .show(ui, |ui| named(ui, "deep"));
        inner.set(open);
        rows(ui);
    });
    let start = stage.part("row 0").top();
    stage.key(Key::Enter);
    stage.wait(400.0);
    assert_eq!(stage.focus().as_deref(), Some("deep.control"));
    stage.frame(16.0, down(Key::PageDown));
    stage.rest();
    assert_near(scrolled(&stage, start), 0.0, 0.01);
}
