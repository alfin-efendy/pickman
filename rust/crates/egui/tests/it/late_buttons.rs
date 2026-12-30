//! The Buttons of an Input Group, which come and go: who gets the focus with Tab, whose id stays, and how wide they
//! are. The first ones are drawn behind the Input that they stand before.

use std::cell::{Cell, RefCell};

use egui::{Color32, Event, Id, Key, Rect, Ui, UiBuilder, vec2};
use pickman_egui::shared::use_as;
use pickman_egui::{Button, ButtonSize, Icon, Input, InputGroup};

use crate::stage::{Stage, assert_near, key_event, tab_back};

fn tab() -> Event {
    key_event(Key::Tab, true, false)
}

/// A Button whose id is that of its name.
fn named(ui: &mut Ui, name: &str, disabled: bool) {
    let button = Button::new(name).size(ButtonSize::Sm).id(Id::unique(name));
    use_as(ui, name, |ui| button.disabled(disabled).show(ui));
}

/// What stands in a row of `Before`, a group with `A`, `B`, `Input` and `C`, and `After`.
#[derive(Clone, Copy, Debug, PartialEq)]
enum Now {
    All,
    Without(&'static str),
    Disabled(&'static str),
    /// Not even an option for Buttons before the Input.
    NoneBefore,
    GroupDisabled,
}

fn row(ui: &mut Ui, now: Now) {
    let button = |ui: &mut Ui, name: &'static str| {
        if now != Now::Without(name) {
            named(ui, name, now == Now::Disabled(name));
        }
    };
    named(ui, "Before", false);
    let mut group = InputGroup::new();
    if now != Now::NoneBefore {
        group = group.start_buttons(|ui| {
            button(ui, "A");
            button(ui, "B");
        });
    }
    group.end_buttons(|ui| button(ui, "C")).show(ui, |ui| {
        let mut value = String::new();
        let input = Input::new(&mut value).id(Id::unique("Input")).label("Input");
        input.disabled(now == Now::GroupDisabled).show(ui);
    });
    named(ui, "After", false);
}

#[test]
fn tab_goes_by_the_buttons_that_are_there_in_this_very_frame() {
    use Now::{All, Disabled, GroupDisabled, NoneBefore, Without};
    let forward = [
        (All, All, "Before", "A"),
        (All, All, "B", "Input"),
        (All, Disabled("A"), "Before", "B"),
        (All, Disabled("B"), "A", "Input"),
        (All, Without("A"), "Before", "B"),
        (All, Without("B"), "A", "Input"),
        (Without("A"), All, "Before", "A"),
        (Without("B"), All, "A", "B"),
        (Disabled("A"), All, "Before", "A"),
        (NoneBefore, All, "Before", "A"),
        (NoneBefore, All, "Input", "C"),
        (All, NoneBefore, "Before", "Input"),
        (All, Without("A"), "Input", "C"),
        (All, Without("C"), "Input", "After"),
        (All, GroupDisabled, "Before", "After"),
        (GroupDisabled, All, "Before", "A"),
        // The one that has the focus goes, in the frame of the key.
        (All, Without("A"), "A", "B"),
        (All, Without("B"), "B", "Input"),
        (All, NoneBefore, "A", "Input"),
        (All, NoneBefore, "B", "Input"),
    ];
    let back = [
        (All, NoneBefore, "A", "Before"),
        (All, NoneBefore, "B", "Before"),
        (All, Disabled("B"), "B", "A"),
        (All, Without("B"), "B", "A"),
        (All, All, "Input", "B"),
        (All, All, "A", "Before"),
        (All, All, "C", "Input"),
        (All, Without("B"), "Input", "A"),
        (All, Disabled("B"), "Input", "A"),
        (All, NoneBefore, "Input", "Before"),
        (NoneBefore, All, "Input", "B"),
        (Without("B"), All, "Input", "B"),
        (All, Without("A"), "Input", "B"),
        (All, Without("A"), "B", "Before"),
        (All, Disabled("A"), "B", "Before"),
        (Without("A"), All, "B", "A"),
        (All, Disabled("B"), "C", "Input"),
        (All, Without("C"), "After", "Input"),
        (All, GroupDisabled, "After", "Before"),
        (GroupDisabled, All, "After", "C"),
    ];
    let forward = forward.map(|case| (case, false));
    let back = back.map(|case| (case, true));
    let mut wrong = Vec::new();
    for passes in [1, 2] {
        for &((old, new, from, wanted), is_back) in forward.iter().chain(&back) {
            let now = Cell::new(old);
            let mut stage = Stage::open(|ui| row(ui, now.get()));
            stage.draws_at_most(passes);
            let from_id = Id::unique(from);
            stage.ctx.memory_mut(|memory| memory.request_focus(from_id));
            stage.rest();
            assert_eq!(stage.focused(), Some(from_id));
            now.set(new);
            stage.frame(10.0, vec![if is_back { tab_back() } else { tab() }]);
            // Shift and Tab take one frame more in egui.
            stage.frame(10.0, Vec::new());
            if stage.focused() != Some(Id::unique(wanted)) {
                let got = stage.focus();
                wrong.push(format!(
                    "{passes} passes, {old:?} to {new:?}, back {is_back}, from {from}: {got:?} and not {wanted}"
                ));
            }
        }
    }
    assert!(wrong.is_empty(), "{} wrong:\n{}", wrong.len(), wrong.join("\n"));
}

#[test]
fn the_first_tab_goes_to_the_first_button_and_goes_round_the_window() {
    for passes in [1, 2] {
        for has_been_there in [false, true] {
            let is_there = Cell::new(has_been_there);
            let mut stage = Stage::open(|ui| {
                if is_there.get() {
                    let group = InputGroup::new().start_buttons(|ui| named(ui, "A", false));
                    group.show(ui, |ui| {
                        let mut value = String::new();
                        let input = Input::new(&mut value).id(Id::unique("Input"));
                        input.label("Input").show(ui);
                    });
                }
            });
            stage.draws_at_most(passes);
            is_there.set(true);
            let mut seen = Vec::new();
            for event in [tab(), tab(), tab(), tab_back(), tab_back()] {
                stage.frame(10.0, vec![event]);
                stage.frame(10.0, Vec::new());
                seen.push(stage.focused());
            }
            let [a, input] = ["A", "Input"].map(|name| Some(Id::unique(name)));
            assert_eq!(seen, [a, input, a, input, a], "{passes} {has_been_there}");
        }
    }
}

#[test]
fn a_disabled_group_at_the_end_of_a_window_holds_no_focus_back() {
    // Nothing has the focus, so Shift and Tab begin with the last control.
    for passes in [1, 2] {
        let mut stage = Stage::open(|ui| {
            named(ui, "Before", false);
            let group = InputGroup::new().start_buttons(|ui| named(ui, "A", false));
            group.show(ui, |ui| {
                let mut value = String::new();
                Input::new(&mut value).label("Input").disabled(true).show(ui);
            });
        });
        stage.draws_at_most(passes);
        stage.rest();
        stage.tab_back();
        assert_eq!(stage.focused(), Some(Id::unique("Before")), "{passes}");
        stage.wait(300.0);
        assert!(stage.is_at_rest());
    }
}

#[test]
fn an_input_that_tab_reaches_past_a_button_that_has_gone_learns_of_it() {
    for passes in [1, 2] {
        let (has_button, gained) = (Cell::new(true), Cell::new(0));
        let mut stage = Stage::open(|ui| {
            named(ui, "Before", false);
            let group = InputGroup::new().start_buttons(|ui| {
                if has_button.get() {
                    named(ui, "A", false);
                }
            });
            group.show(ui, |ui| {
                let mut value = String::new();
                let answer = Input::new(&mut value).label("Input").show(ui);
                gained.set(gained.get() + u32::from(answer.response.gained_focus()));
            });
        });
        stage.draws_at_most(passes);
        stage.key(Key::Tab);
        assert_eq!(stage.focused(), Some(Id::unique("Before")));
        has_button.set(false);
        stage.frame(10.0, vec![tab()]);
        stage.rest();
        assert_eq!(stage.focus().as_deref(), Some("control"));
        assert_eq!(gained.get(), 1, "{passes}");
    }
}

#[test]
fn a_button_keeps_its_id_and_its_focus_when_a_text_or_an_icon_comes_beside_it() {
    for at_the_start in [true, false] {
        for beside in ["text", "own icon", "icon"] {
            let has = Cell::new(false);
            let mut stage = Stage::open(|ui| {
                // Without an id of the application.
                let buttons = |ui: &mut Ui| {
                    let button = Button::new("Paste").size(ButtonSize::Sm);
                    use_as(ui, "paste", |ui| button.show(ui));
                };
                let mut group = InputGroup::new();
                if has.get() {
                    let own = |_: &mut Ui, _: Rect, _: Color32| {};
                    group = match beside {
                        "text" => group.start("$").end("per day"),
                        "icon" => group.start_icon(Icon::Search).end_icon(Icon::Info),
                        _ => group.start_icon(own).end_icon(own),
                    };
                }
                let group = if at_the_start {
                    group.start_buttons(buttons)
                } else {
                    group.end_buttons(buttons)
                };
                group.show(ui, |ui| {
                    Input::new(&mut String::new()).label("Amount").show(ui);
                });
            });
            let id = stage.id_of("paste.control");
            stage.ctx.memory_mut(|memory| memory.request_focus(id));
            stage.rest();
            for has_it in [true, false] {
                has.set(has_it);
                stage.frame(0.0, Vec::new());
                assert_eq!(stage.id_of("paste.control"), id, "{at_the_start} {beside}");
                stage.rest();
                assert_eq!(stage.focus().as_deref(), Some("paste.control"));
            }
        }
    }
}

#[test]
fn its_buttons_are_seen_at_every_width_and_come_to_rest() {
    let long = "Replace this entry with a much longer value";
    // At 311 and 485, a cut text is a little wider than the room that it was given.
    let near = |width: u32| (width - 3)..=(width + 3);
    let cases = [
        (1.0, 1, (300..=400).chain(near(485)).collect::<Vec<_>>()),
        (1.0, 2, near(373).chain(near(583)).collect()),
        (1.0, 3, near(527).chain(near(751)).collect()),
        (2.0, 1, near(311).chain(near(464)).collect()),
        (2.0, 3, near(527).chain(near(744)).collect()),
    ];
    for (zoom, count, widths) in cases {
        for passes in [2, 1] {
            let width = Cell::new(700);
            let mut stage = Stage::open(|ui| {
                let place = Rect::from_min_size(ui.max_rect().min, vec2(width.get() as f32, 100.0));
                ui.scope_builder(UiBuilder::new().max_rect(place), |ui| {
                    let buttons = |ui: &mut Ui, side: &str| {
                        for index in 0..count {
                            let button = Button::new(long).size(ButtonSize::Sm);
                            use_as(ui, &format!("{side}{index}"), |ui| button.show(ui));
                        }
                    };
                    let group = InputGroup::new().start("$").end("per day");
                    let group = group.start_icon(Icon::Search).end_icon(Icon::Info);
                    let group = group.start_buttons(|ui| buttons(ui, "start"));
                    group.end_buttons(|ui| buttons(ui, "end")).show(ui, |ui| {
                        Input::new(&mut String::new()).label("Amount").show(ui);
                    });
                });
            });
            stage.ctx.set_zoom_factor(zoom);
            stage.resize(vec2(1600.0, 1200.0));
            stage.draws_at_most(passes);
            for &next in &widths {
                width.set(next);
                stage.frame(10.0, Vec::new());
                if passes == 1 {
                    // egui draws no second time, so it may be right only in the next one.
                    stage.frame(10.0, Vec::new());
                }
                for name in ["start0.control", "end0.control"] {
                    assert!(
                        stage.seen(name).is_some(),
                        "{zoom} {count} {next}, {passes} passes: {name}"
                    );
                }
                // The paddings, the icons, and the gaps: between two Buttons, to the icon and to the text on each side, and
                // to the Input. Of the rest the Buttons take two thirds at most, and the texts half of what they leave.
                let room = next as f32 - 8.0 - 32.0 - 8.0 * (count + 1) as f32 - 16.0;
                let input = stage.part("control").width();
                assert!(
                    input >= room / 6.0 - 0.1,
                    "{zoom} {count} {next}: {input} of {room}"
                );
                let gap = stage.part("control").left() - stage.part("startText").right();
                assert_near(gap, 8.0, 0.1);
            }
            // Something else on the page moves on, and draws the group again and again.
            let places = RefCell::new(Vec::new());
            for _ in 0..4 {
                stage.frame(200.0, Vec::new());
                places.borrow_mut().push(stage.part("start0.control"));
            }
            stage.rest();
            assert!(stage.is_at_rest(), "{zoom} {count}, {passes} passes");
            assert!(places.borrow().windows(2).all(|pair| pair[0] == pair[1]));
        }
    }
}
