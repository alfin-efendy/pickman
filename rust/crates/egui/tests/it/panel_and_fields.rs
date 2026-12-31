//! One frame closes a panel by a press on something to type in, and another panel opens. A text field takes the focus in
//! its own way, and not as a Button does. The panel that has opened has the focus all the same, and gets what is typed.

use std::cell::{Cell, RefCell};

use egui::accesskit::{Action, ActionRequest, TreeId};
use egui::{Event, Id, Pos2, Rect, TextEdit, TouchDeviceId, TouchId, TouchPhase, Ui, UiBuilder, pos2, vec2};
use pickman_egui::shared::{panel_stack, use_as};
use pickman_egui::{Button, ButtonSize, Field, Input, InputGroup, Label, Popover, PopoverEvent, Textarea};

use crate::stage::{SeenLine, Stage, button};

/// Beside every control and every panel.
const NOWHERE: Pos2 = pos2(120.0, 550.0);

/// Something to type in, and where the user presses it.
#[derive(Clone, Copy, Debug, PartialEq)]
enum Writes {
    Input,
    Textarea,
    /// The free room of an Input Group.
    Group,
    /// The label of a Field.
    Field,
    /// A Label that stands alone.
    Label,
    /// A text field of egui, which knows nothing of the kit.
    Egui,
}

const WRITES: [Writes; 6] = [
    Writes::Input,
    Writes::Textarea,
    Writes::Group,
    Writes::Field,
    Writes::Label,
    Writes::Egui,
];

fn field() -> Id {
    Id::unique("writes")
}

impl Writes {
    fn show(self, ui: &mut Ui, value: &mut String) {
        let id = field();
        let place = Rect::from_min_max(pos2(550.0, 60.0), pos2(750.0, 140.0));
        ui.scope_builder(UiBuilder::new().max_rect(place), |ui| match self {
            Self::Input => {
                Input::new(value).label("Name").id(id).show(ui);
            }
            Self::Textarea => {
                Textarea::new(value).label("Name").id(id).show(ui);
            }
            Self::Group => {
                InputGroup::new().start("$").show(ui, |ui| {
                    Input::new(value).label("Name").id(id).show(ui);
                });
            }
            Self::Field => {
                Field::new("Name").show(ui, |ui| {
                    Input::new(value).id(id).show(ui);
                });
            }
            Self::Label => {
                Label::new("Name").control(id).show(ui);
                Input::new(value).id(id).show(ui);
            }
            Self::Egui => {
                ui.add(TextEdit::singleline(value).id(id));
            }
        });
    }

    /// Where the user presses it.
    fn at(self, stage: &Stage<'_>) -> Pos2 {
        let wanted = match self {
            Self::Group => "$",
            Self::Field | Self::Label => "Name",
            _ => "ab",
        };
        let mut texts = stage.texts().into_iter().filter(|text| text.text == wanted);
        let text = texts.next().unwrap_or_else(|| panic!("no {wanted}"));
        text.rect.center()
    }
}

/// How egui draws the frames: how many passes it may take, and whether the application asks for a second one.
const WAYS: [(usize, bool); 3] = [(1, false), (2, false), (2, true)];

/// An application with something to type in and two Popovers.
struct Page {
    writes: Writes,
    /// Whether that is drawn before the Popovers.
    is_before: bool,
    names: [&'static str; 2],
    way: (usize, bool),
    value: RefCell<String>,
    /// The Popover that is open.
    which: Cell<&'static str>,
    /// The one that the application opens as soon as it hears that the user has closed one.
    next: Cell<&'static str>,
}

impl Page {
    fn show(&self, ui: &mut Ui) {
        if self.is_before {
            self.writes.show(ui, &mut self.value.borrow_mut());
        }
        for name in self.names {
            let left = if name == "a" { 120.0 } else { 320.0 };
            let place = Rect::from_min_size(pos2(left, 200.0), vec2(150.0, 40.0));
            let small = |ui: &mut Ui, name: &str| {
                let button = Button::new(name).size(ButtonSize::Sm);
                use_as(ui, name, |ui| button.show(ui));
            };
            let mut open = self.which.get() == name;
            let popover = Popover::new(name).id(Id::unique(name)).open(&mut open);
            let popover = popover.trigger(|ui| small(ui, name));
            let answer = ui.scope_builder(UiBuilder::new().max_rect(place), |ui| {
                popover.show(ui, |ui| small(ui, &format!("in {name}")))
            });
            for PopoverEvent::OpenChange(to) in answer.inner.events {
                if to {
                    self.which.set(name);
                } else if self.which.get() == name {
                    self.which.set(self.next.get());
                }
            }
        }
        if !self.is_before {
            self.writes.show(ui, &mut self.value.borrow_mut());
        }
        if self.way.1 && ui.ctx().current_pass_index() == 0 {
            ui.ctx().request_discard("a test");
        }
    }

    fn stage(&self) -> Stage<'_> {
        let mut stage = Stage::open(|ui| self.show(ui));
        stage.draws_at_most(self.way.0);
        stage.rest();
        stage
    }

    /// The focus is in this one, and it is the only one that is open.
    #[track_caller]
    fn assert_in(&self, stage: &Stage<'_>, name: &str, about: &str) {
        let open: Vec<_> = panel_stack(&stage.ctx).panels.iter().map(|one| one.id).collect();
        assert_eq!(open, [Id::unique(name)], "{about}");
        assert_eq!(stage.focus(), Some(format!("in {name}.control")), "{about}");
    }

    /// Nobody writes into the field.
    #[track_caller]
    fn type_in_vain(&self, stage: &mut Stage<'_>, about: &str) {
        stage.frame(16.0, vec![Event::Text("X".to_owned())]);
        assert_eq!(self.value.borrow().as_str(), "ab", "{about}");
    }
}

/// Every page, in both orders of its Popovers and in each way of drawing.
fn each(writes: &[Writes], mut test: impl FnMut(&Page, &str)) {
    for writes in writes {
        for is_before in [false, true] {
            for names in [["a", "b"], ["b", "a"]] {
                for way in WAYS {
                    let page = Page {
                        writes: *writes,
                        is_before,
                        names,
                        way,
                        value: RefCell::new("ab".to_owned()),
                        which: Cell::new(""),
                        next: Cell::new(""),
                    };
                    let about = format!("{writes:?}, before {is_before}, {names:?}, {way:?}");
                    test(&page, &about);
                }
            }
        }
    }
}

fn finger(phase: TouchPhase, pos: Pos2) -> Event {
    Event::Touch {
        device_id: TouchDeviceId(0),
        id: TouchId(1),
        phase,
        pos,
        force: None,
    }
}

/// The pointer goes down here, and lets go.
fn press(at: Pos2, is_finger: bool) -> [Vec<Event>; 2] {
    let mut down = vec![Event::PointerMoved(at), button(at, true)];
    let mut up = vec![button(at, false)];
    if is_finger {
        down.insert(0, finger(TouchPhase::Start, at));
        up.insert(0, finger(TouchPhase::End, at));
        up.push(Event::PointerGone);
    }
    [down, up]
}

#[test]
fn a_press_on_a_text_field_takes_no_focus_from_the_one_that_opens() {
    each(&WRITES, |page, about| {
        let mut stage = page.stage();
        for (is_finger, held) in [(false, None), (false, Some(3)), (true, Some(0))] {
            for is_told in [false, true] {
                let about = format!("{about}, finger {is_finger}, held {held:?}, told {is_told}");
                page.value.replace("ab".to_owned());
                page.which.set("a");
                stage.wait(48.0);
                page.assert_in(&stage, "a", &about);
                let [down, up] = press(page.writes.at(&stage), is_finger);
                page.next.set("b");
                if !is_told {
                    page.which.set("b");
                }
                if let Some(frames) = held {
                    stage.frame(16.0, down);
                    (0..frames).for_each(|_| stage.frame(16.0, Vec::new()));
                    stage.frame(16.0, up);
                } else {
                    stage.frame(16.0, [down, up].concat());
                }
                if is_told {
                    // Where egui draws only once, it opens in this frame, and the field had the focus until then.
                    stage.frame(16.0, Vec::new());
                }
                (0..4).for_each(|_| page.type_in_vain(&mut stage, &about));
                page.assert_in(&stage, "b", &about);
                stage.wait(200.0);
                page.assert_in(&stage, "b", &about);

                // The next press there is one like any other.
                page.next.set("");
                stage.click(page.writes.at(&stage));
                stage.rest();
                assert_eq!(page.which.get(), "", "{about}: it closes");
                assert_eq!(stage.focused(), Some(field()), "{about}");
                stage.frame(16.0, vec![Event::Text("X".to_owned())]);
                assert!(page.value.borrow().contains('X'), "{about}");
            }
        }
    });
}

/// The press began before, and the application opens one while it is held.
#[test]
fn a_press_that_is_still_held_takes_no_focus_from_one_that_opens_later() {
    each(&WRITES, |page, about| {
        let mut stage = page.stage();
        let at = page.writes.at(&stage);
        stage.press_down(at);
        stage.frame(16.0, Vec::new());
        page.which.set("b");
        for frame in 0..6 {
            // With each step of the pointer, egui would take the focus back to select letters.
            stage.frame(
                16.0,
                vec![Event::PointerMoved(at + vec2(8.0 * frame as f32, 0.0))],
            );
            page.assert_in(&stage, "b", &format!("{about}, held, frame {frame}"));
            // In the frame in which it opens, a field before it was drawn already.
            if page.writes != Writes::Egui && frame > 0 {
                let is_caret =
                    |line: &SeenLine| line.points.len() == 2 && line.points[0].x == line.points[1].x;
                let carets = stage.lines().into_iter().filter(is_caret).count();
                assert_eq!(carets, 0, "{about}: only the panel looks as if it had the focus");
            }
            page.type_in_vain(&mut stage, about);
        }
        stage.let_go(at);
        (0..4).for_each(|_| page.type_in_vain(&mut stage, about));
        page.assert_in(&stage, "b", about);
    });
}

/// The left button still holds a field when the user presses the right one inside the panel.
#[test]
fn another_mouse_button_does_not_give_the_held_field_the_focus_back() {
    each(&[Writes::Input, Writes::Textarea, Writes::Egui], |page, about| {
        let mut stage = page.stage();
        let at = page.writes.at(&stage);
        stage.press_down(at);
        page.which.set("b");
        stage.wait(48.0);
        page.assert_in(&stage, "b", about);
        let inside = stage.part("in b.control").center();
        for pressed in [true, false] {
            let other = Event::PointerButton {
                pos: inside,
                button: egui::PointerButton::Secondary,
                pressed,
                modifiers: egui::Modifiers::NONE,
            };
            stage.frame(16.0, vec![Event::PointerMoved(inside), other]);
            page.assert_in(&stage, "b", about);
            page.type_in_vain(&mut stage, about);
        }
        stage.frame(16.0, vec![Event::PointerMoved(at)]);
        stage.let_go(at);
        page.assert_in(&stage, "b", about);
        page.type_in_vain(&mut stage, about);
    });
}

/// The next press comes at once, all of it in the frame behind the one that has ended the first.
#[test]
fn a_second_press_on_a_text_field_right_behind_the_first_gives_it_the_focus() {
    each(&[Writes::Input, Writes::Textarea, Writes::Egui], |page, about| {
        let mut stage = page.stage();
        page.which.set("a");
        stage.wait(48.0);
        page.which.set("b");
        let [down, up] = press(page.writes.at(&stage), false);
        stage.frame(16.0, down.clone());
        stage.frame(16.0, up.clone());
        page.assert_in(&stage, "b", about);
        stage.frame(16.0, [down, up].concat());
        stage.rest();
        assert_eq!(page.which.get(), "", "{about}: it closes");
        assert_eq!(stage.focused(), Some(field()), "{about}");
    });
}

/// The panel has gone again before the press has ended. So the field that is held has the focus, as without a panel.
#[test]
fn a_press_that_outlasts_the_panel_ends_as_always() {
    each(&[Writes::Input, Writes::Textarea, Writes::Egui], |page, about| {
        let mut stage = page.stage();
        let at = page.writes.at(&stage);
        stage.press_down(at);
        page.which.set("b");
        stage.wait(48.0);
        page.assert_in(&stage, "b", about);
        page.which.set("");
        stage.wait(48.0);
        stage.let_go(at);
        stage.rest();
        assert_eq!(stage.focused(), Some(field()), "{about}");
        stage.frame(16.0, vec![Event::Text("X".to_owned())]);
        assert!(page.value.borrow().contains('X'), "{about}");
    });
}

/// The user moves the focus there in another way than with that press, or the application does.
#[test]
fn a_text_field_still_gets_the_focus_from_a_screen_reader_and_the_application() {
    for by_application in [false, true] {
        each(&[Writes::Input, Writes::Egui], |page, about| {
            let mut stage = page.stage();
            page.which.set("a");
            stage.wait(400.0);
            // It closes with a press beside everything, which is held for the whole time.
            page.next.set("b");
            stage.press_down(NOWHERE);
            stage.wait(48.0);
            page.assert_in(&stage, "b", about);
            if by_application {
                stage.ctx.memory_mut(|memory| memory.request_focus(field()));
                stage.frame(16.0, Vec::new());
            } else {
                let focus = Event::AccessKitActionRequest(ActionRequest {
                    action: Action::Focus,
                    target_tree: TreeId::ROOT,
                    target_node: field().accesskit_id(),
                    data: None,
                });
                stage.frame(16.0, vec![focus]);
            }
            stage.rest();
            assert_eq!(stage.focused(), Some(field()), "{about}, {by_application}");
        });
    }
}

/// What is typed goes into the field of the panel that has opened, also while the press on the other one is held.
#[test]
fn what_is_typed_goes_into_the_panel_that_has_opened() {
    for passes in [1, 2] {
        for is_before in [false, true] {
            let is_open = Cell::new(false);
            let [outside, inside] = ["ab", "cd"].map(|text| RefCell::new(text.to_owned()));
            let mut stage = Stage::open(|ui| {
                let field = |ui: &mut Ui| Writes::Input.show(ui, &mut outside.borrow_mut());
                if is_before {
                    field(ui);
                }
                let mut open = is_open.get();
                let popover = Popover::new("one").open(&mut open).trigger(|ui| {
                    Button::new("one").show(ui);
                });
                popover.show(ui, |ui| {
                    Input::new(&mut inside.borrow_mut()).label("Inside").show(ui);
                });
                is_open.set(open);
                if !is_before {
                    field(ui);
                }
            });
            stage.draws_at_most(passes);
            let at = Writes::Input.at(&stage);
            stage.press_down(at);
            is_open.set(true);
            stage.frame(16.0, Vec::new());
            for letter in ["e", "f"] {
                stage.frame(16.0, vec![Event::Text(letter.to_owned())]);
            }
            stage.let_go(at);
            stage.frame(16.0, Vec::new());
            stage.frame(16.0, vec![Event::Text("g".to_owned())]);
            let about = format!("{passes} passes, before {is_before}");
            assert_eq!(outside.borrow().as_str(), "ab", "{about}");
            assert_eq!(inside.borrow().as_str(), "cdefg", "{about}");
        }
    }
}

/// It closes alone, so what the user has pressed has the focus.
#[test]
fn a_text_field_that_was_pressed_keeps_the_focus_when_one_closes_alone() {
    for is_finger in [false, true] {
        each(&WRITES, |page, about| {
            let mut stage = page.stage();
            page.which.set("a");
            stage.wait(400.0);
            let [down, up] = press(page.writes.at(&stage), is_finger);
            stage.frame(16.0, down);
            stage.frame(16.0, up);
            stage.wait(400.0);
            let about = format!("{about}, finger {is_finger}");
            assert_eq!(page.which.get(), "", "{about}");
            assert_eq!(stage.focused(), Some(field()), "{about}");
            stage.frame(16.0, vec![Event::Text("X".to_owned())]);
            assert!(page.value.borrow().contains('X'), "{about}");
        });
    }
}

/// The press that has opened b goes on, and lets go on the trigger of b: that closes it again.
#[test]
fn a_press_that_opens_one_and_ends_on_its_trigger_leaves_the_focus_there() {
    each(&[Writes::Input], |page, about| {
        let mut stage = page.stage();
        page.which.set("a");
        stage.wait(400.0);
        page.next.set("b");
        let at = stage.part("b.control").center();
        stage.frame(16.0, vec![Event::PointerMoved(at), button(at, true)]);
        stage.wait(48.0);
        page.assert_in(&stage, "b", about);
        page.next.set("");
        stage.frame(16.0, vec![button(at, false)]);
        stage.wait(400.0);
        assert_eq!(page.which.get(), "", "{about}");
        assert_eq!(stage.focus().as_deref(), Some("b.control"), "{about}");
    });
}
