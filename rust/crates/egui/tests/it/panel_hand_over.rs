//! When one frame closes a panel and opens another one, the focus ends in the one that has opened (P5, P26), whichever
//! of them the application draws first. One that closes alone gives it back to its trigger as before.

use std::cell::{Cell, RefCell};

use egui::{Event, Id, Key, Pos2, Rect, Ui, UiBuilder, pos2, vec2};
use pickman_egui::shared::{panel_stack, use_as};
use pickman_egui::{Button, ButtonSize, Popover, PopoverEvent};

use crate::stage::{Stage, button, key_event, light, tab_back};

/// Beside every control and every panel.
const NOWHERE: Pos2 = pos2(120.0, 550.0);

/// An application that says by one value which of its Popovers is open.
struct Page {
    /// In the order in which they are drawn.
    names: &'static [&'static str],
    which: Cell<&'static str>,
    /// Every change that the user has made.
    told: RefCell<Vec<(&'static str, bool)>>,
    /// Which one the application opens as soon as it hears that the user has closed one.
    next: Cell<&'static str>,
    no_trigger: Cell<&'static str>,
    disabled: Cell<&'static str>,
    /// The one without a control in it.
    empty: Cell<&'static str>,
    /// Whether egui draws each frame once more.
    redraws: Cell<bool>,
}

const ORDERS: [&[&str]; 2] = [&["a", "b", "c"], &["c", "b", "a"]];

/// How egui draws the frames: how many passes it may take, and whether the application asks for a second one.
const WAYS: [(usize, bool); 3] = [(1, false), (2, false), (2, true)];

impl Page {
    fn new(names: &'static [&'static str]) -> Self {
        Self {
            names,
            which: Cell::new(""),
            told: RefCell::default(),
            next: Cell::new(""),
            no_trigger: Cell::new(""),
            disabled: Cell::new(""),
            empty: Cell::new(""),
            redraws: Cell::new(false),
        }
    }

    fn button(ui: &mut Ui, name: &str, disabled: bool) {
        let button = Button::new(name).size(ButtonSize::Sm).disabled(disabled);
        use_as(ui, name, |ui| button.show(ui));
    }

    fn show(&self, ui: &mut Ui) {
        for (index, name) in self.names.iter().copied().enumerate() {
            let place = Rect::from_min_size(pos2(120.0 + 200.0 * index as f32, 200.0), vec2(150.0, 40.0));
            let mut open = self.which.get() == name;
            let popover = Popover::new(name)
                .id(Id::unique(name))
                .open(&mut open)
                .trigger(|ui| {
                    if self.no_trigger.get() != name {
                        Self::button(ui, name, self.disabled.get() == name);
                    }
                });
            let answer = ui.scope_builder(UiBuilder::new().max_rect(place), |ui| {
                popover.show(ui, |ui| {
                    ui.allocate_space(vec2(80.0, 10.0));
                    if self.empty.get() != name {
                        Self::button(ui, &format!("in {name}"), false);
                    }
                })
            });
            for PopoverEvent::OpenChange(to) in answer.inner.events {
                self.told.borrow_mut().push((name, to));
                if to {
                    self.which.set(name);
                } else if self.which.get() == name {
                    self.which.set(self.next.get());
                }
            }
        }
        let place = Rect::from_min_size(pos2(600.0, 120.0), vec2(150.0, 40.0));
        ui.scope_builder(UiBuilder::new().max_rect(place), |ui| {
            Self::button(ui, "after", false);
        });
        if self.redraws.get() && ui.ctx().current_pass_index() == 0 {
            ui.ctx().request_discard("a test");
        }
    }

    fn stage(&self, (passes, redraws): (usize, bool)) -> Stage<'_> {
        let stage = Stage::open(|ui| self.show(ui));
        stage.draws_at_most(passes);
        self.redraws.set(redraws);
        stage
    }

    /// The application opens this one, and it comes to rest.
    fn opened(&self, way: (usize, bool), name: &'static str) -> Stage<'_> {
        let mut stage = self.stage(way);
        self.which.set(name);
        stage.wait(400.0);
        self.assert_in(&stage, name, "it has opened");
        stage
    }

    /// The focus is in this one, and it is the only one that is open.
    #[track_caller]
    fn assert_in(&self, stage: &Stage<'_>, name: &str, about: &str) {
        let about = format!("{about}, drawn as {:?}", self.names);
        let open: Vec<_> = panel_stack(&stage.ctx).panels.iter().map(|one| one.id).collect();
        assert_eq!(open, [Id::unique(name)], "{about}");
        if self.empty.get() == name {
            assert_eq!(
                stage.focused(),
                Some(Id::unique(name)),
                "{about}: the panel itself"
            );
        } else {
            assert_eq!(stage.focus(), Some(format!("in {name}.control")), "{about}");
        }
    }
}

/// Every page, in both orders and in each way of drawing.
fn each(mut test: impl FnMut(&Page, (usize, bool), &str)) {
    for names in ORDERS {
        for way in WAYS {
            test(&Page::new(names), way, &format!("{way:?}"));
        }
    }
}

#[test]
fn the_focus_goes_from_the_one_that_closes_into_the_one_that_opens_and_stays_there() {
    each(|page, way, about| {
        for by_key in [false, true] {
            let mut stage = page.opened(way, "a");
            if by_key {
                // The last thing that the user did was no press.
                stage.key(Key::ArrowDown);
            }
            for name in ["b", "a", "c", "b"] {
                page.which.set(name);
                stage.frame(16.0, Vec::new());
                page.assert_in(&stage, name, &format!("{about}, the first frame of {name}"));
                for _ in 0..25 {
                    stage.frame(16.0, Vec::new());
                    page.assert_in(&stage, name, &format!("{about}, {name}"));
                }
            }
            assert!(page.told.borrow().is_empty(), "the application did it");
            page.which.set("");
            stage.wait(400.0);
        }
    });
}

/// Also while the one before is still on its way in or out, and when that turns round.
#[test]
fn it_is_so_when_the_change_comes_on_the_way() {
    each(|page, way, about| {
        for ms in [0.0, 16.0, 48.0] {
            let mut stage = page.stage(way);
            for name in ["a", "b", "a", "b", "c", "a", "", "b", "", "a"] {
                page.which.set(name);
                stage.frame(ms, Vec::new());
                if !name.is_empty() {
                    page.assert_in(&stage, name, &format!("{about}, {ms} ms, {name}"));
                }
            }
            stage.wait(400.0);
            page.assert_in(&stage, "a", &format!("{about}, {ms} ms, at rest"));
            page.which.set("");
            stage.wait(400.0);
        }
    });
}

#[test]
fn one_without_a_control_takes_it_itself() {
    each(|page, way, about| {
        for (from, to) in [("a", "b"), ("b", "a")] {
            page.empty.set(to);
            let mut stage = page.opened(way, from);
            page.which.set(to);
            for _ in 0..25 {
                stage.frame(16.0, Vec::new());
                page.assert_in(&stage, to, &format!("{about}, {from} to {to}"));
            }
            // And hands it on.
            page.which.set(from);
            stage.frame(16.0, Vec::new());
            page.assert_in(&stage, from, &format!("{about}, back to {from}"));
            page.which.set("");
            stage.wait(400.0);
        }
    });
}

#[test]
fn it_does_not_matter_whether_the_trigger_of_the_closed_one_is_still_there() {
    each(|page, way, about| {
        for (from, to) in [("a", "b"), ("b", "a")] {
            for is_gone in [false, true] {
                let mut stage = page.opened(way, from);
                let trigger = if is_gone { &page.no_trigger } else { &page.disabled };
                trigger.set(from);
                page.which.set(to);
                for _ in 0..25 {
                    stage.frame(16.0, Vec::new());
                    page.assert_in(&stage, to, &format!("{about}, {from} to {to}, gone {is_gone}"));
                }
                trigger.set("");
                page.which.set("");
                stage.wait(400.0);
            }
        }
    });
}

/// The user closes one, and the application opens another one as soon as it hears of that, or in that very frame.
#[test]
fn it_is_so_when_the_user_has_closed_the_first_one_in_that_frame() {
    fn at(stage: &Stage<'_>, name: &str) -> Pos2 {
        stage.part(&format!("{name}.control")).center()
    }
    fn down(at: Pos2) -> Vec<Event> {
        vec![Event::PointerMoved(at), button(at, true)]
    }
    type Does = fn(&Stage<'_>, &str) -> Vec<Event>;
    let ways: [(&str, Does, Does); 5] = [
        (
            "Escape",
            |_, _| vec![key_event(Key::Escape, true, false)],
            |_, _| vec![key_event(Key::Escape, false, false)],
        ),
        (
            "Tab",
            |_, _| vec![key_event(Key::Tab, true, false)],
            |_, _| vec![key_event(Key::Tab, false, false)],
        ),
        ("Shift and Tab", |_, _| vec![tab_back()], |_, _| Vec::new()),
        (
            "a press beside it",
            |_, _| down(NOWHERE),
            |_, _| vec![button(NOWHERE, false)],
        ),
        (
            "a press on another control",
            |stage, _| down(at(stage, "after")),
            |stage, _| vec![button(at(stage, "after"), false)],
        ),
    ];
    each(|page, way, about| {
        for (from, to) in [("a", "b"), ("b", "a")] {
            for (name, does, then) in &ways {
                for is_told in [false, true] {
                    let mut stage = page.opened(way, from);
                    page.told.take();
                    page.next.set(to);
                    let events = does(&stage, from);
                    if !is_told {
                        // It has made up its mind before it hears of the user.
                        page.which.set(to);
                    }
                    stage.frame(16.0, events);
                    let events = then(&stage, from);
                    stage.frame(16.0, events);
                    let about = format!("{about}, {name}, {from} to {to}, told first {is_told}");
                    stage.frame(16.0, Vec::new());
                    page.assert_in(&stage, to, &about);
                    stage.wait(400.0);
                    page.assert_in(&stage, to, &about);
                    // What the application has closed already is not told.
                    let told: &[_] = if is_told { &[(from, false)] } else { &[] };
                    assert_eq!(*page.told.borrow(), told, "{about}");
                    page.next.set("");
                    page.which.set("");
                    stage.wait(400.0);
                }
            }
        }
    });
}

#[test]
fn one_that_closes_alone_still_gives_it_back_and_a_press_elsewhere_keeps_it() {
    each(|page, way, about| {
        let mut stage = page.opened(way, "a");
        page.which.set("");
        stage.frame(16.0, Vec::new());
        assert_eq!(stage.focus().as_deref(), Some("a.control"), "{about}");
        stage.wait(400.0);
        assert_eq!(stage.focus().as_deref(), Some("a.control"), "{about}");
        // It has the focus since then, and the next one that opens takes it.
        page.which.set("b");
        stage.frame(16.0, Vec::new());
        page.assert_in(&stage, "b", about);
        stage.wait(400.0);
        stage.click(stage.part("after.control").center());
        stage.wait(400.0);
        assert_eq!(stage.focus().as_deref(), Some("after.control"), "{about}");
        assert_eq!(page.which.get(), "");
    });
}

/// An inner one closes, and an outer one opens elsewhere.
#[test]
fn the_focus_leaves_an_inner_one_for_an_outer_one_that_opens_elsewhere() {
    let small = |ui: &mut Ui, name: &str| {
        use_as(ui, name, |ui| {
            Button::new(name)
                .id(Id::unique(name))
                .size(ButtonSize::Sm)
                .show(ui)
        });
    };
    for is_first in [false, true] {
        for (passes, redraws) in WAYS {
            for closes_both in [false, true] {
                let open = [true, true, false].map(Cell::new);
                let is_there = Cell::new(false);
                let popover = |ui: &mut Ui, index: usize, at: Pos2, content: &mut dyn FnMut(&mut Ui)| {
                    let name = ["outer", "inner", "other"][index];
                    let mut is_open = is_there.get() && open[index].get();
                    let place = UiBuilder::new().max_rect(Rect::from_min_size(at, vec2(150.0, 40.0)));
                    let popover = Popover::new(name).id(Id::unique((name, "panel")));
                    ui.scope_builder(place, |ui| {
                        let popover = popover.open(&mut is_open).trigger(|ui| small(ui, name));
                        popover.show(ui, |ui| content(ui))
                    });
                    if is_there.get() {
                        open[index].set(is_open);
                    }
                };
                let mut stage = Stage::open(|ui| {
                    let other = |ui: &mut Ui| {
                        popover(ui, 2, pos2(550.0, 200.0), &mut |ui| small(ui, "in other"));
                    };
                    if is_first {
                        other(ui);
                    }
                    popover(ui, 0, pos2(150.0, 200.0), &mut |ui| {
                        small(ui, "in outer");
                        popover(ui, 1, pos2(170.0, 300.0), &mut |ui| small(ui, "in inner"));
                    });
                    if !is_first {
                        other(ui);
                    }
                    if redraws && ui.ctx().current_pass_index() == 0 {
                        ui.ctx().request_discard("a test");
                    }
                });
                stage.draws_at_most(passes);
                is_there.set(true);
                stage.wait(400.0);
                let deepest = Id::unique("in inner");
                stage.ctx.memory_mut(|memory| memory.request_focus(deepest));
                stage.rest();
                assert_eq!(stage.focused(), Some(deepest));

                open[2].set(true);
                open[1].set(false);
                open[0].set(!closes_both);
                let about = format!("{passes} passes, again {redraws}, first {is_first}, both {closes_both}");
                for frame in 0..25 {
                    stage.frame(16.0, Vec::new());
                    let focus = stage.focus();
                    assert_eq!(focus.as_deref(), Some("in other.control"), "{about}, {frame}");
                }
                assert_eq!(open[0].get(), !closes_both, "{about}");
                assert!(open[2].get() && !open[1].get(), "{about}");
            }
        }
    }
}

/// The application gives the focus to a control of its own while one closes and another one opens.
#[test]
fn a_wish_of_the_application_still_wins() {
    for names in ORDERS {
        for way in WAYS {
            let (page, asks) = (Page::new(names), Cell::new(false));
            let mut stage = Stage::open(|ui| {
                page.show(ui);
                let own = use_as(ui, "own", |ui| Button::new("Own").show(ui));
                if asks.take() {
                    own.response.request_focus();
                }
            });
            stage.draws_at_most(way.0);
            page.redraws.set(way.1);
            page.which.set("a");
            stage.wait(400.0);
            page.which.set("b");
            asks.set(true);
            for _ in 0..25 {
                stage.frame(16.0, Vec::new());
                assert_eq!(
                    stage.focus().as_deref(),
                    Some("own.control"),
                    "{names:?}, {way:?}"
                );
            }
        }
    }
}

/// Popovers side by side that may all be open, drawn in the order of `names`.
fn several<'a>(names: [&'static str; 3], open: &'a [Cell<bool>; 3], way: (usize, bool)) -> Stage<'a> {
    let stage = Stage::unseen(&light(), move |ui| {
        for name in names {
            let index = ["a", "b", "c"]
                .iter()
                .position(|one| *one == name)
                .unwrap_or_else(|| panic!("no {name}"));
            let place = Rect::from_min_size(pos2(120.0 + 200.0 * index as f32, 200.0), vec2(150.0, 40.0));
            let mut is_open = open[index].get();
            let popover = Popover::new(name).id(Id::unique(name)).open(&mut is_open);
            let popover = popover.trigger(|ui| Page::button(ui, name, false));
            ui.scope_builder(UiBuilder::new().max_rect(place), |ui| {
                popover.show(ui, |ui| Page::button(ui, &format!("in {name}"), false));
            });
            open[index].set(is_open);
        }
        if way.1 && ui.ctx().current_pass_index() == 0 {
            ui.ctx().request_discard("a test");
        }
    });
    stage.draws_at_most(way.0);
    stage
}

/// One that is open from the start has never had the focus. So it neither keeps it from another one that opens, nor
/// takes it from the trigger of one that closes.
#[test]
fn one_that_is_open_from_the_start_without_the_focus_leaves_it_to_the_others() {
    for names in [["a", "b", "c"], ["c", "b", "a"]] {
        for way in WAYS {
            for frames in [0, 1, 30] {
                let open = [true, false, false].map(Cell::new);
                let mut stage = several(names, &open, way);
                stage.frame(0.0, Vec::new());
                (0..frames).for_each(|_| stage.frame(16.0, Vec::new()));
                let about = format!("{names:?}, {way:?}, {frames} frames later");
                assert_eq!(stage.focus(), None, "{about}");
                open[1].set(true);
                for _ in 0..25 {
                    stage.frame(16.0, Vec::new());
                    assert_eq!(stage.focus().as_deref(), Some("in b.control"), "{about}");
                }
                open[1].set(false);
                for _ in 0..25 {
                    stage.frame(16.0, Vec::new());
                    assert_eq!(stage.focus().as_deref(), Some("b.control"), "{about}");
                }
                assert!(open[0].get(), "{about}");
            }
        }
    }
}

/// Of two that open in one frame, the topmost one takes it, whatever the one that closes in it gives back.
#[test]
fn the_topmost_of_those_that_open_takes_it_behind_the_one_that_closes() {
    for names in [["a", "b", "c"], ["c", "b", "a"], ["b", "a", "c"]] {
        for way in WAYS {
            let open = [false, false, false].map(Cell::new);
            let mut stage = several(names, &open, way);
            stage.rest();
            open[0].set(true);
            stage.wait(400.0);
            assert_eq!(stage.focus().as_deref(), Some("in a.control"));
            open[0].set(false);
            open[1].set(true);
            open[2].set(true);
            for _ in 0..25 {
                stage.frame(16.0, Vec::new());
                let top = panel_stack(&stage.ctx).top().expect("two are open").id;
                let last = names.into_iter().rfind(|name| *name != "a").expect("two of them");
                assert_eq!(top, Id::unique(last), "{names:?}, {way:?}");
                assert_eq!(
                    stage.focus(),
                    Some(format!("in {last}.control")),
                    "{names:?}, {way:?}"
                );
            }
        }
    }
}

/// Tab goes from the trigger into a panel that is open and has not got the focus, and past its last control to what
/// follows.
#[test]
fn tab_goes_from_the_trigger_into_an_open_panel_without_the_focus() {
    for way in WAYS {
        let open = [true, false, false].map(Cell::new);
        let mut stage = several(["a", "b", "c"], &open, way);
        stage.rest();
        let mut passed = Vec::new();
        for _ in 0..4 {
            stage.key(Key::Tab);
            passed.push(stage.focus().unwrap_or_default());
        }
        assert_eq!(
            passed,
            ["a.control", "in a.control", "b.control", "c.control"],
            "{way:?}"
        );
        assert!(!open[0].get());
    }
}
