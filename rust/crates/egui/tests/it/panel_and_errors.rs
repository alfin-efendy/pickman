//! A panel on its way out says nothing any more: neither an error that comes because the focus has left the text field in
//! it, nor one that has come just before. A live Badge in it is silent too.

use std::cell::Cell;

use egui::{Event, Id, Key, Pos2, Rect, Ui, UiBuilder, pos2, vec2};
use pickman_egui::shared::use_as;
use pickman_egui::{Badge, Button, Field, Input, Popover, PopoverEvent};

use crate::stage::{Stage, button, key_event};

/// Beside every control and every panel.
const NOWHERE: Pos2 = pos2(700.0, 550.0);
const ERROR: &str = "Enter a colour.";

#[derive(Clone, Copy, Debug)]
enum Way {
    Escape,
    Press,
    Tab,
    Application,
}

const WAYS: [Way; 4] = [Way::Escape, Way::Press, Way::Tab, Way::Application];

/// An application with a text field in a Popover, whose text it checks when the focus has left it.
#[derive(Default)]
struct Page {
    open: Cell<bool>,
    /// Whether it does not follow what the Popover says.
    refuses: Cell<bool>,
    /// Whether the field stands in a Popover in the Popover.
    is_deep: Cell<bool>,
    checks: Cell<bool>,
    error: Cell<Option<&'static str>>,
    badge: Cell<&'static str>,
    is_inner_open: Cell<bool>,
    /// Whether the field had the focus in the last frame.
    had_focus: Cell<bool>,
}

impl Page {
    fn show(&self, ui: &mut Ui) {
        let mut open = self.open.get();
        let place = Rect::from_min_size(pos2(120.0, 100.0), vec2(150.0, 40.0));
        let popover = Popover::new("Settings").open(&mut open).trigger(|ui| {
            Button::new("Settings").show(ui);
        });
        let answer = ui.scope_builder(UiBuilder::new().max_rect(place), |ui| {
            popover.show(ui, |ui| {
                if !self.is_deep.get() {
                    return self.show_content(ui);
                }
                let mut open = self.is_inner_open.get();
                let inner = Popover::new("Inner").open(&mut open);
                let inner = inner.trigger(|ui| {
                    Button::new("Inner").show(ui);
                });
                let answer = use_as(ui, "inner", |ui| inner.show(ui, |ui| self.show_content(ui)));
                for PopoverEvent::OpenChange(to) in answer.events {
                    self.is_inner_open.set(to);
                }
            })
        });
        for PopoverEvent::OpenChange(to) in answer.inner.events {
            self.open.set(to || self.refuses.get());
        }
        let has_focus = ui.memory(|memory| memory.has_focus(input()));
        if self.checks.get() && self.had_focus.replace(has_focus) && !has_focus {
            self.error.set(Some(ERROR));
        }
    }

    fn show_content(&self, ui: &mut Ui) {
        use_as(ui, "before", |ui| Button::new("Go on").show(ui));
        let mut value = "#0".to_owned();
        let field = Field::new("Your own").error(self.error.get().unwrap_or_default());
        field.show(ui, |ui| Input::new(&mut value).id(input()).show(ui));
        Badge::new(self.badge.get()).live(true).show(ui);
    }

    fn stage(&self, passes: usize) -> Stage<'_> {
        self.badge.set("Saved");
        self.open.set(true);
        self.is_inner_open.set(true);
        let mut stage = Stage::open(|ui| self.show(ui));
        stage.draws_at_most(passes);
        stage.wait(400.0);
        stage.ctx.memory_mut(|memory| memory.request_focus(input()));
        stage.rest();
        assert_eq!(stage.focused(), Some(input()));
        stage
    }

    fn close(&self, stage: &mut Stage<'_>, way: Way) {
        let events = match way {
            Way::Escape => vec![key_event(Key::Escape, true, false)],
            Way::Press => vec![
                Event::PointerMoved(NOWHERE),
                button(NOWHERE, true),
                button(NOWHERE, false),
            ],
            Way::Tab => vec![key_event(Key::Tab, true, false)],
            Way::Application => {
                self.open.set(false);
                Vec::new()
            }
        };
        stage.frame(16.0, events);
    }
}

fn input() -> Id {
    Id::unique("colour")
}

/// What a screen reader says by itself in this frame, apart from what it has said before.
fn said(stage: &Stage<'_>) -> Vec<String> {
    stage.said().into_iter().map(|(_, text)| text).collect()
}

/// Draws frames until the panel has gone, and gives what was said in them.
fn said_until_it_has_gone(stage: &mut Stage<'_>) -> Vec<String> {
    let mut all = said(stage);
    for _ in 0..20 {
        stage.frame(16.0, Vec::new());
        all.extend(said(stage));
    }
    assert!(stage.maybe("before.control").is_none() && stage.maybe("inner.before.control").is_none());
    all.retain(|text| text != "Saved");
    all
}

/// Each way out, with one pass for each frame and with two, of one Popover and of one with another one in it.
fn each(test: impl Fn(&Page, Way, usize, &str)) {
    for way in WAYS {
        for passes in [1, 2] {
            for is_deep in [false, true] {
                let page = Page::default();
                page.is_deep.set(is_deep);
                let about = format!("{way:?}, {passes} passes, one in another: {is_deep}");
                test(&page, way, passes, &about);
            }
        }
    }
}

#[test]
fn an_error_that_comes_because_the_focus_has_left_is_not_said() {
    each(|page, way, passes, about| {
        page.checks.set(true);
        let mut stage = page.stage(passes);
        page.close(&mut stage, way);
        let said = said_until_it_has_gone(&mut stage);
        assert_eq!(page.error.get(), Some(ERROR), "{about}");
        assert_eq!(said, Vec::<String>::new(), "{about}");
    });
}

#[test]
fn an_error_that_has_come_just_before_is_not_said() {
    each(|page, way, passes, about| {
        let mut stage = page.stage(passes);
        page.error.set(Some(ERROR));
        stage.frame(16.0, Vec::new());
        page.close(&mut stage, way);
        let said = said_until_it_has_gone(&mut stage);
        assert_eq!(said, Vec::<String>::new(), "{about}");
    });
}

#[test]
fn an_application_that_keeps_the_panel_open_has_the_error_said() {
    for way in [Way::Escape, Way::Press] {
        for passes in [1, 2] {
            let page = Page::default();
            page.refuses.set(true);
            let mut stage = page.stage(passes);
            page.error.set(Some(ERROR));
            stage.frame(16.0, Vec::new());
            page.close(&mut stage, way);
            stage.rest();
            assert!(stage.maybe("panel").is_some(), "{way:?}, {passes}");
            assert_eq!(said(&stage), [ERROR, "Saved"], "{way:?}, {passes}");
        }
    }
}

#[test]
fn a_panel_that_turns_round_speaks_again() {
    for passes in [1, 2] {
        let page = Page::default();
        let mut stage = page.stage(passes);
        page.close(&mut stage, Way::Application);
        page.badge.set("Lost");
        stage.wait(32.0);
        assert_eq!(said(&stage), Vec::<String>::new(), "{passes}");
        page.open.set(true);
        stage.wait(400.0);
        assert_eq!(said(&stage), ["Lost"], "{passes}");
        page.error.set(Some(ERROR));
        stage.rest();
        assert_eq!(said(&stage), [ERROR, "Lost"], "{passes}");
    }
}

#[test]
fn one_that_stays_open_says_the_error() {
    for passes in [1, 2] {
        let page = Page::default();
        page.checks.set(true);
        let mut stage = page.stage(passes);
        stage.click(stage.part("before.control").center());
        assert_eq!(said(&stage), [ERROR, "Saved"], "{passes}");
    }
}
