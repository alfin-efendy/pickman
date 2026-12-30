//! A Popover beside an Input in its group, or in a Field: what stands in the panel is on its own (P2, F14). And what a
//! press on a group or on the label of a Field does to a panel that is open somewhere else.

use std::cell::{Cell, RefCell};

use egui::{Event, Id, Key, Rect, Ui, UiBuilder, vec2};
use pickman_egui::shared::use_as;
use pickman_egui::theme::color32;
use pickman_egui::{Button, ButtonSize, Field, Input, InputGroup, Popover, PopoverEvent, Switch};
use pickman_tokens::Colors;

use crate::stage::{Stage, button, key_event, tab_back};

const LIGHT: Colors = Colors::LIGHT;
const LONG: &str = "Take the limit of the whole project";

/// Where a Popover stands.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
enum Place {
    /// Among the Buttons before the Input of a group.
    Start,
    #[default]
    End,
    /// Beside the Input, where the group itself expects no more than that.
    BesideTheInput,
    /// In a Field without a group.
    Field,
}

/// An application with a Popover in an Input Group, in a Field that says everything that a Field can say.
#[derive(Default)]
struct App {
    place: Place,
    is_open: Cell<bool>,
    is_disabled: Cell<bool>,
    events: RefCell<Vec<PopoverEvent>>,
    pressed: RefCell<Vec<&'static str>>,
}

impl App {
    fn opened(place: Place) -> Self {
        Self {
            place,
            is_open: Cell::new(true),
            ..Self::default()
        }
    }

    fn button(&self, ui: &mut Ui, name: &'static str) {
        let button = Button::new(name).size(ButtonSize::Sm);
        if use_as(ui, name, |ui| button.show(ui)).pressed() {
            self.pressed.borrow_mut().push(name);
        }
    }

    fn popover(&self, ui: &mut Ui) {
        let mut is_open = self.is_open.get();
        let popover = Popover::new("Limits")
            .id(Id::unique("popover"))
            .open(&mut is_open);
        let answer = popover.trigger(|ui| self.button(ui, "Limits")).show(ui, |ui| {
            use_as(ui, "own", |ui| {
                Input::new(&mut String::new()).label("Own").show(ui)
            });
            self.button(ui, LONG);
            Field::new("Inner").description("Its own text.").show(ui, |ui| {
                use_as(ui, "inner", |ui| Input::new(&mut String::new()).show(ui));
            });
        });
        self.is_open.set(is_open);
        self.events.borrow_mut().extend(answer.events);
    }

    /// The group is so narrow that its own Button is cut in it.
    fn show(&self, ui: &mut Ui) {
        let place = Rect::from_min_size(ui.max_rect().min, vec2(100.0, 100.0));
        ui.scope_builder(UiBuilder::new().max_rect(place), |ui| {
            let field = Field::new("Limit").error("Enter an amount.").required(true);
            field.disabled(self.is_disabled.get()).show(ui, |ui| {
                let group = InputGroup::new().end("per day");
                let group = match self.place {
                    Place::Start => group.start_buttons(|ui| self.popover(ui)),
                    Place::End => group.end_buttons(|ui| self.popover(ui)),
                    Place::BesideTheInput => group,
                    Place::Field => return self.popover(ui),
                };
                group.show(ui, |ui| {
                    use_as(ui, "input", |ui| Input::new(&mut String::new()).show(ui));
                    if self.place == Place::BesideTheInput {
                        self.popover(ui);
                    }
                });
            });
        });
    }
}

#[test]
fn what_stands_in_a_panel_sees_neither_the_group_nor_the_field_nor_the_room_of_the_buttons() {
    for place in [Place::Start, Place::End, Place::BesideTheInput, Place::Field] {
        // The application may keep the panel open, although its trigger is disabled.
        for is_disabled in [false, true] {
            let app = App::opened(place);
            let mut stage = Stage::open(|ui| {
                app.is_open.set(true);
                app.show(ui);
            });
            stage.wait(400.0);
            app.is_disabled.set(is_disabled);
            stage.rest();
            stage.wait(400.0);
            let case = format!("{place:?}, disabled: {is_disabled}");

            let own = stage.node_of("own.control");
            assert_eq!(own.label(), Some("Own"), "{case}");
            assert_eq!((own.description(), own.invalid()), (None, None), "{case}");
            assert!(!own.is_required() && !own.is_disabled(), "{case}");
            let inner = stage.node_of("inner.control");
            assert_eq!(inner.label(), Some("Inner"), "{case}");
            assert_eq!(inner.description(), Some("Its own text."), "{case}");
            assert!(inner.invalid().is_none() && !inner.is_disabled(), "{case}");

            // Each Input in the panel has a frame of its own, which is not dimmed.
            for part in ["own.control", "inner.control"] {
                let place = stage.part(part);
                let mut lines = stage.rects().into_iter().filter(|seen| seen.line.width > 0.0);
                let frame = lines.find(|seen| (seen.rect.center() - place.center()).length() < 1.0);
                let color = frame.map(|frame| frame.line.color);
                let wanted = [LIGHT.border, LIGHT.ring].map(color32);
                assert!(
                    color.is_some_and(|color| wanted.contains(&color)),
                    "{case}: {part}"
                );
            }
            // The Button has all of its room.
            let texts = stage.some_texts();
            let text = texts.iter().find(|text| text.text == LONG);
            assert_eq!(text.map(|text| text.is_cut), Some(false), "{case}");

            // It is pressed, also while the Field is disabled.
            app.pressed.take();
            stage.click(stage.part(&format!("{LONG}.control")).center());
            assert_eq!(app.pressed.take(), [LONG], "{case}");

            // The focus in the panel is not that of the group.
            stage.click(stage.part("own.control").center());
            assert_eq!(stage.focus().as_deref(), Some("own.control"), "{case}");
            stage.wait(300.0);
            let ring = stage.line(color32(LIGHT.ring)).map(|seen| seen.rect);
            let own = stage.part("own.control");
            assert!(
                ring.is_some_and(|ring| (ring.center() - own.center()).length() < 1.0),
                "{case}"
            );
        }
    }
}

#[test]
fn a_popover_in_a_field_is_not_the_control_of_it() {
    // The first control that is drawn in the Field is the one of its label, and one in a panel is not in it.
    let (is_open, is_on) = (Cell::new(true), Cell::new(false));
    let mut stage = Stage::open(|ui| {
        Field::new("Sound").show(ui, |ui| {
            let mut open = is_open.get();
            let popover = Popover::new("More").open(&mut open);
            popover.trigger(|_| ()).show(ui, |ui| {
                Switch::new("In the panel", &mut false).show(ui);
            });
            is_open.set(open);
            let mut value = is_on.get();
            use_as(ui, "own", |ui| Switch::new("On", &mut value).show(ui));
            is_on.set(value);
        });
    });
    stage.wait(400.0);
    stage.click(stage.part("label").center());
    assert!(is_on.get());
    assert_eq!(stage.focus().as_deref(), Some("own.track"));
}

#[test]
fn a_press_on_a_group_or_a_label_closes_a_popover_that_is_open_elsewhere_once() {
    for part in ["limit.endText", "limit.startText", "name.label"] {
        for is_slow in [false, true] {
            for passes in [2, 1] {
                let app = App::opened(Place::End);
                let mut stage = Stage::open(|ui| {
                    use_as(ui, "limit", |ui| {
                        InputGroup::new().start("$").end("per day").show(ui, |ui| {
                            let mut value = String::new();
                            Input::new(&mut value)
                                .label("Limit")
                                .id(Id::unique("limit"))
                                .show(ui);
                        });
                    });
                    use_as(ui, "name", |ui| {
                        Field::new("Name").show(ui, |ui| {
                            Input::new(&mut String::new()).id(Id::unique("name")).show(ui);
                        });
                    });
                    ui.add_space(20.0);
                    app.popover(ui);
                });
                stage.draws_at_most(passes);
                stage.wait(400.0);
                app.events.take();
                assert!(app.is_open.get());
                let at = stage.part(part).center();
                stage.point(at);
                if is_slow {
                    stage.frame(10.0, vec![button(at, true), button(at, false)]);
                } else {
                    stage.frame(10.0, vec![button(at, true)]);
                    stage.frame(10.0, vec![button(at, false)]);
                }
                stage.wait(400.0);
                let case = format!("{part}, slow: {is_slow}, {passes} passes");
                assert_eq!(app.events.take(), [PopoverEvent::OpenChange(false)], "{case}");
                assert!(!app.is_open.get(), "{case}");
                // What was pressed still gets its press.
                let wanted = Id::unique(if part == "name.label" { "name" } else { "limit" });
                assert_eq!(stage.focused(), Some(wanted), "{case}");
                stage.frame(10.0, vec![Event::Text("1".to_owned())]);
                assert_eq!(stage.focused(), Some(wanted), "{case}");
            }
        }
    }
}

#[test]
fn tab_goes_through_a_group_in_a_panel_as_one_sees_it() {
    // The Button before the Input is drawn behind it, and yet it is the first control of the panel.
    for passes in [2, 1] {
        let is_open = Cell::new(false);
        let events = RefCell::new(Vec::new());
        let mut stage = Stage::open(|ui| {
            let mut open = is_open.get();
            let popover = Popover::new("Limits").open(&mut open);
            let trigger = |ui: &mut Ui| {
                use_as(ui, "trigger", |ui| Button::new("Limits").show(ui));
            };
            let answer = popover.trigger(trigger).show(ui, |ui| {
                let group = InputGroup::new().start_buttons(|ui| {
                    let paste = Button::new("Paste").size(ButtonSize::Sm);
                    use_as(ui, "paste", |ui| paste.show(ui));
                });
                group.show(ui, |ui| {
                    use_as(ui, "input", |ui| {
                        Input::new(&mut String::new()).label("Limit").show(ui)
                    });
                });
            });
            is_open.set(open);
            events.borrow_mut().extend(answer.events);
        });
        stage.draws_at_most(passes);
        let focus_after = |stage: &mut Stage<'_>, event: Event| {
            stage.frame(10.0, vec![event]);
            stage.wait(300.0);
            stage.focus()
        };
        stage.key(Key::Tab);
        assert_eq!(stage.focus().as_deref(), Some("trigger.control"));
        stage.key(Key::Enter);
        stage.wait(300.0);
        events.borrow_mut().clear();
        assert_eq!(stage.focus().as_deref(), Some("paste.control"), "{passes}");
        let next = focus_after(&mut stage, key_event(Key::Tab, true, false));
        assert_eq!(next.as_deref(), Some("input.control"), "{passes}");
        assert!(
            is_open.get() && events.borrow().is_empty(),
            "{passes}: it is still open"
        );
        // Past the last one it closes, and so it does before the first one.
        focus_after(&mut stage, key_event(Key::Tab, true, false));
        assert_eq!(events.take(), [PopoverEvent::OpenChange(false)], "{passes}");

        is_open.set(true);
        stage.wait(300.0);
        let mut steps = 0;
        while is_open.get() && steps < 4 {
            steps += 1;
            let before = focus_after(&mut stage, tab_back());
            if is_open.get() {
                assert_eq!(before.as_deref(), Some("paste.control"), "{passes}");
            }
        }
        assert_eq!(events.take(), [PopoverEvent::OpenChange(false)], "{passes}");
        assert_eq!(stage.focus().as_deref(), Some("trigger.control"), "{passes}");
    }
}

#[test]
fn a_key_behind_a_step_back_out_of_a_panel_presses_no_button_before_an_input_in_it() {
    // The Button is drawn last and yet comes first, so this Tab leads out of the panel.
    for passes in [2, 1] {
        let (is_open, presses) = (Cell::new(true), Cell::new(0));
        let events = RefCell::new(Vec::new());
        let mut stage = Stage::open(|ui| {
            let mut open = is_open.get();
            let popover = Popover::new("Limits").open(&mut open);
            let trigger = |ui: &mut Ui| {
                Button::new("Limits").show(ui);
            };
            let answer = popover.trigger(trigger).show(ui, |ui| {
                let group = InputGroup::new().start_buttons(|ui| {
                    let paste = Button::new("Paste").size(ButtonSize::Sm).id(Id::unique("paste"));
                    presses.set(presses.get() + u32::from(paste.show(ui).pressed()));
                });
                group.show(ui, |ui| {
                    Input::new(&mut String::new()).label("Limit").show(ui);
                });
            });
            is_open.set(open);
            events.borrow_mut().extend(answer.events);
        });
        stage.draws_at_most(passes);
        stage.wait(300.0);
        let paste = Id::unique("paste");
        stage.ctx.memory_mut(|memory| memory.request_focus(paste));
        stage.rest();
        stage.frame(10.0, vec![tab_back(), key_event(Key::Enter, true, false)]);
        stage.wait(300.0);
        assert_eq!(presses.get(), 0, "{passes}");
        // The trigger has the focus behind that Tab, so Enter is for the trigger.
        let changes = [false, true].map(PopoverEvent::OpenChange);
        assert_eq!(events.take(), changes, "{passes}");
    }
}
