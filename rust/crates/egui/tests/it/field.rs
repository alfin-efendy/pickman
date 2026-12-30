//! Field: what a case of its contract cannot say.

use std::cell::{Cell, RefCell};

use egui::accesskit::{Action, ActionRequest, Invalid, NodeId, Role, TreeId};
use egui::{Color32, Event, Id, Key, Rect, Ui, UiBuilder, vec2};
use pickman_behavior::curve::curve_at;
use pickman_egui::shared::{FieldScope, use_as};
use pickman_egui::theme::color32;
use pickman_egui::{
    Button, Card, Checkbox, Field, Input, InputGroup, MotionPreference, RadioGroup, RadioGroupItem, Switch,
    Textarea, Theme, Toggle, ToggleGroup, ToggleGroupItem,
};
use pickman_tokens::{Colors, Motion, Opacity};

use crate::stage::{SeenText, Stage, assert_near, button, key_event, light, tab_back};

const LIGHT: Colors = Colors::LIGHT;
const HELP: &str = "Shown to the agent.";
const WRONG: &str = "Enter a name.";
const WRONG_TOO: &str = "Enter another name.";

/// A Field of an application, whose options a test changes between two frames.
struct Name {
    label: &'static str,
    description: RefCell<String>,
    error: Cell<Option<&'static str>>,
    disabled: Cell<bool>,
}

impl Default for Name {
    fn default() -> Self {
        Self {
            label: "Name",
            description: RefCell::new(HELP.to_owned()),
            error: Cell::default(),
            disabled: Cell::default(),
        }
    }
}

impl Name {
    fn show<R>(&self, ui: &mut Ui, control: impl FnOnce(&mut Ui) -> R) -> R {
        let mut field = Field::new(self.label).disabled(self.disabled.get());
        field = field.description(self.description.borrow().as_str());
        if let Some(error) = self.error.get() {
            field = field.error(error);
        }
        field.show(ui, control)
    }

    fn input() -> Id {
        Id::unique("the name")
    }

    /// Around an Input.
    fn around_an_input(&self, ui: &mut Ui) {
        self.show(ui, |ui| {
            use_as(ui, "input", |ui| {
                Input::new(&mut "Alfina".to_owned()).id(Self::input()).show(ui)
            });
        });
    }
}

type Draw = fn(&mut Ui);

/// Every control that a Field can hold until now, with the role that it has for a screen reader.
const CONTROLS: [(&str, Role, Draw); 8] = [
    ("Input", Role::TextInput, |ui| {
        Input::new(&mut String::new()).show(ui);
    }),
    ("Textarea", Role::MultilineTextInput, |ui| {
        Textarea::new(&mut String::new()).show(ui);
    }),
    ("InputGroup", Role::TextInput, |ui| {
        InputGroup::new().show(ui, |ui| Input::new(&mut String::new()).show(ui));
    }),
    ("RadioGroup", Role::RadioGroup, |ui| {
        RadioGroup::new(places(), &mut Some("project".to_owned())).show(ui);
    }),
    ("ToggleGroup", Role::RadioGroup, |ui| {
        ToggleGroup::new(modes(), &mut Some("light".to_owned())).show(ui);
    }),
    ("Checkbox", Role::CheckBox, |ui| {
        Checkbox::new("Own", &mut true).show(ui);
    }),
    ("Switch", Role::Switch, |ui| {
        Switch::new("Own", &mut true).show(ui);
    }),
    ("Toggle", Role::Button, |ui| {
        Toggle::new("Own", &mut true).show(ui);
    }),
];

fn places() -> Vec<RadioGroupItem> {
    vec![
        RadioGroupItem::new("project", "This project"),
        RadioGroupItem::new("everywhere", "Everywhere"),
    ]
}

fn modes() -> Vec<ToggleGroupItem<'static>> {
    vec![
        ToggleGroupItem::new("light", "Light"),
        ToggleGroupItem::new("dark", "Dark"),
    ]
}

#[track_caller]
fn text(stage: &Stage<'_>, wanted: &str) -> SeenText {
    let mut texts = stage.some_texts().into_iter();
    let text = texts.find(|seen| seen.text == wanted);
    text.unwrap_or_else(|| panic!("nobody sees \"{wanted}\""))
}

fn shows(stage: &Stage<'_>, wanted: &str) -> bool {
    stage.some_texts().iter().any(|seen| seen.text == wanted)
}

/// What a screen reader has said by itself since the start, each once.
#[derive(Default)]
struct Heard(Vec<(NodeId, String)>);

impl Heard {
    fn listen(&mut self, stage: &Stage<'_>) {
        for said in stage.said() {
            if !self.0.contains(&said) {
                self.0.push(said);
            }
        }
    }

    /// Draws frames with these events and listens in each.
    fn frames(&mut self, stage: &mut Stage<'_>, frames: Vec<Vec<Event>>) {
        for events in frames {
            stage.frame(0.0, events);
            self.listen(stage);
        }
    }

    fn rest(&mut self, stage: &mut Stage<'_>) {
        self.frames(stage, vec![vec![]; 4]);
    }

    fn texts(&self) -> Vec<&str> {
        self.0.iter().map(|(_, text)| text.as_str()).collect()
    }
}

fn tab() -> Event {
    key_event(Key::Tab, true, false)
}

#[test]
fn a_control_takes_the_label_and_three_keep_their_own() {
    for (name, role, control) in CONTROLS {
        let field = Name::default();
        field.error.set(Some(WRONG));
        let mut stage = Stage::open(|ui| field.show(ui, control));
        let own = matches!(name, "Checkbox" | "Switch" | "Toggle");
        let wanted = if own { "Own" } else { "Name" };
        assert_eq!(stage.node(role).label(), Some(wanted), "{name}");
        assert_eq!(stage.node(role).description(), Some(WRONG), "{name}");
        assert_eq!(stage.node(role).invalid(), Some(Invalid::True), "{name}");
        field.error.set(None);
        stage.frame(0.0, Vec::new());
        assert_eq!(stage.node(role).description(), Some(HELP), "{name}");
        assert_eq!(stage.node(role).invalid(), None, "{name}");
    }
}

#[test]
fn the_name_reaches_the_control_in_the_very_first_frame_and_stands_before_it() {
    let is_there = Cell::new(false);
    let mut stage = Stage::open(|ui| {
        if is_there.get() {
            Name::default().around_an_input(ui);
        }
    });
    stage.draws_at_most(1);
    is_there.set(true);
    stage.frame(0.0, Vec::new());
    let read = [(Role::TextInput, "Name"), (Role::Label, HELP)];
    let read = read.map(|(role, name)| (role, name.to_owned()));
    assert_eq!(stage.read(), read);
    assert_eq!(stage.node(Role::TextInput).description(), Some(HELP));
}

/// Whether an error is there of which nothing is seen yet: egui paints nothing with an opacity of 0.
fn has_just_begun(stage: &Stage<'_>, error: &str) -> bool {
    !shows(stage, error) && stage.maybe("error").is_some() && !stage.is_at_rest()
}

/// How much of the error is there, and how far it stands above its place.
fn entrance(stage: &Stage<'_>, place: Rect) -> (f32, f32) {
    let error = text(stage, WRONG);
    let share = f32::from(error.color.a()) / f32::from(color32(LIGHT.destructive_text).a());
    (share, place.top() - error.rect.top())
}

#[test]
fn an_error_enters_from_above_in_the_place_of_the_description() {
    // However long the frames are, it is the same after the same time.
    for frames in [
        vec![100.0, 100.0],
        vec![10.0; 20],
        vec![40.0, 60.0, 90.0, 10.0],
        vec![250.0],
    ] {
        let field = Name::default();
        let mut stage = Stage::open(|ui| field.around_an_input(ui));
        let place = text(&stage, HELP).rect;
        field.error.set(Some(WRONG));
        stage.frame(0.0, Vec::new());
        assert!(!shows(&stage, HELP), "it has taken the place");
        assert!(has_just_begun(&stage, WRONG));
        assert_eq!(stage.part("error").min, place.min);
        let mut passed = 0.0;
        for ms in frames {
            passed += ms;
            stage.frame(ms, Vec::new());
            let there = curve_at(Motion::BASE.curve_out, f64::min(passed / 200.0, 1.0)) as f32;
            let (share, above) = entrance(&stage, place);
            assert_near(share, there, 0.01);
            assert_near(above, 4.0 * (1.0 - there), 0.05);
        }
        assert_eq!(entrance(&stage, place), (1.0, 0.0));
        field.error.set(None);
        stage.frame(0.0, Vec::new());
        assert!(!shows(&stage, WRONG));
        assert_eq!(text(&stage, HELP).rect, place);
        assert_eq!(
            text(&stage, HELP).color,
            color32(LIGHT.muted_foreground),
            "it is there at once"
        );
    }
}

#[test]
fn under_reduced_motion_an_error_only_fades() {
    let field = Name::default();
    let theme = Theme {
        motion: MotionPreference::Reduced,
        ..light()
    };
    let mut stage = Stage::with(&theme, |ui| field.around_an_input(ui));
    let place = text(&stage, HELP).rect;
    field.error.set(Some(WRONG));
    stage.frame(0.0, Vec::new());
    assert!(has_just_begun(&stage, WRONG));
    stage.frame(100.0, Vec::new());
    let (share, above) = entrance(&stage, place);
    assert!(share > 0.5 && share < 1.0, "{share}");
    assert_eq!(above, 0.0);
}

#[test]
fn a_field_that_starts_with_an_error_stands_still_and_says_nothing() {
    let field = Name::default();
    field.error.set(Some(WRONG));
    let is_there = Cell::new(false);
    let mut stage = Stage::open(|ui| {
        if is_there.get() {
            field.around_an_input(ui);
        }
    });
    for _ in 0..2 {
        // The second time, nothing is left of the Field that was there before.
        let mut heard = Heard::default();
        is_there.set(true);
        stage.frame(0.0, Vec::new());
        heard.listen(&stage);
        let place = text(&stage, WRONG).rect;
        assert_eq!(entrance(&stage, place), (1.0, 0.0));
        assert_eq!(place.top(), stage.part("input.control").bottom() + 6.0);
        heard.rest(&mut stage);
        assert!(heard.texts().is_empty());

        is_there.set(false);
        stage.rest();
    }
    // It went while nobody saw the Field, and is another one now.
    field.error.set(None);
    is_there.set(true);
    stage.rest();
    is_there.set(false);
    stage.frame(0.0, Vec::new());
    field.error.set(Some(WRONG));
    is_there.set(true);
    let mut heard = Heard::default();
    heard.rest(&mut stage);
    assert!(heard.texts().is_empty());
}

#[test]
fn an_error_says_itself_each_time_that_it_comes_and_another_text_does_not_move() {
    let field = Name::default();
    let mut stage = Stage::open(|ui| field.around_an_input(ui));
    let place = text(&stage, HELP).rect;
    let mut heard = Heard::default();
    field.error.set(Some(WRONG));
    heard.rest(&mut stage);
    stage.wait(300.0);
    heard.listen(&stage);
    assert_eq!(heard.texts(), [WRONG]);

    field.error.set(Some(WRONG_TOO));
    stage.frame(0.0, Vec::new());
    let other = text(&stage, WRONG_TOO);
    assert_eq!(
        (other.rect.min, other.color),
        (place.min, color32(LIGHT.destructive_text))
    );
    heard.rest(&mut stage);
    assert_eq!(heard.texts(), [WRONG, WRONG_TOO]);

    field.error.set(None);
    heard.rest(&mut stage);
    field.error.set(Some(WRONG_TOO));
    stage.frame(0.0, Vec::new());
    heard.listen(&stage);
    assert!(has_just_begun(&stage, WRONG_TOO), "it enters once more");
    heard.rest(&mut stage);
    assert_eq!(heard.texts(), [WRONG, WRONG_TOO, WRONG_TOO]);
    // The Input moves for longer than its error enters.
    stage.wait(500.0);
    assert!(stage.is_at_rest());
}

#[test]
fn an_error_that_comes_with_the_focus_is_said_with_the_control_only() {
    /// How the focus comes, with the frame in which the error does.
    type Way = fn(&Name, &mut Stage<'_>) -> Vec<Vec<Event>>;
    let ways: [(&str, bool, Way); 8] = [
        ("Tab in the same frame", false, |_, _| vec![vec![tab()]]),
        ("the application, before the Field is drawn", false, |_, stage| {
            stage.ctx.memory_mut(|memory| memory.request_focus(Name::input()));
            vec![vec![]]
        }),
        ("Shift and Tab, which take a frame more", false, |_, stage| {
            stage
                .ctx
                .memory_mut(|memory| memory.request_focus(Id::unique("send")));
            stage.rest();
            vec![vec![tab_back()]]
        }),
        (
            "a press on the label, which takes a frame more",
            false,
            |_, stage| {
                let at = stage.part("label").center();
                stage.press_down(at);
                vec![vec![button(at, false)]]
            },
        ),
        ("a screen reader", false, |_, _| {
            let focus = ActionRequest {
                action: Action::Focus,
                target_tree: TreeId::ROOT,
                target_node: Name::input().accesskit_id(),
                data: None,
            };
            vec![vec![Event::AccessKitActionRequest(focus)]]
        }),
        ("nobody", true, |_, _| vec![vec![]]),
        ("it was there before", true, |_, stage| {
            stage.key(Key::Tab);
            vec![vec![]]
        }),
        ("it goes away", true, |_, stage| {
            stage.key(Key::Tab);
            vec![vec![tab()]]
        }),
    ];
    for (name, says_itself, way) in ways {
        let field = Name::default();
        let mut stage = Stage::open(|ui| {
            field.around_an_input(ui);
            Button::new("Send").id(Id::unique("send")).show(ui);
        });
        let frames = way(&field, &mut stage);
        let mut heard = Heard::default();
        field.error.set(Some(WRONG));
        heard.frames(&mut stage, frames);
        heard.rest(&mut stage);
        stage.wait(300.0);
        heard.listen(&stage);
        let wanted: &[&str] = if says_itself { &[WRONG] } else { &[] };
        assert_eq!(heard.texts(), wanted, "{name}");
        assert_eq!(stage.node(Role::TextInput).description(), Some(WRONG), "{name}");
        let is_focused = stage.focused() == Some(Name::input());
        assert_eq!(
            is_focused,
            !says_itself || name == "it was there before",
            "{name}"
        );
    }
}

#[test]
fn an_error_that_a_button_below_brings_with_the_focus_is_said_with_the_control_only() {
    // The Button is drawn behind the Field. So the Field shows the error one frame after the focus has come.
    for takes_focus in [true, false] {
        let field = Name::default();
        let mut stage = Stage::open(|ui| {
            field.around_an_input(ui);
            if use_as(ui, "send", |ui| Button::new("Send").show(ui)).pressed() {
                field.error.set(Some(WRONG));
                if takes_focus {
                    ui.memory_mut(|memory| memory.request_focus(Name::input()));
                }
            }
        });
        let at = stage.part("send.control").center();
        stage.press_down(at);
        let mut heard = Heard::default();
        heard.frames(&mut stage, vec![vec![button(at, false)]]);
        heard.rest(&mut stage);
        stage.wait(300.0);
        assert!(shows(&stage, WRONG));
        let wanted: &[&str] = if takes_focus { &[] } else { &[WRONG] };
        assert_eq!(heard.texts(), wanted);
    }
}

#[test]
fn a_tab_that_comes_back_to_the_only_control_brings_no_new_focus() {
    // An error that comes when the Input loses the focus, as an application sets it.
    let error = Cell::new(false);
    let mut stage = Stage::open(|ui| {
        let mut field = Field::new("Name");
        if error.get() {
            field = field.error(WRONG);
        }
        let answer = field.show(ui, |ui| Input::new(&mut String::new()).show(ui));
        error.set(error.get() || answer.response.lost_focus());
    });
    stage.key(Key::Tab);
    assert!(!error.get());
    let mut heard = Heard::default();
    heard.frames(
        &mut stage,
        vec![vec![tab()], vec![key_event(Key::Tab, false, false)]],
    );
    heard.rest(&mut stage);
    assert_eq!(stage.focus().as_deref(), Some("control"));
    assert_eq!(heard.texts(), [WRONG]);
}

#[test]
fn an_error_that_a_slow_press_beside_brings_with_the_focus_is_said_with_the_control_only() {
    // The Input had the focus, and the press takes it away and brings it back in one frame.
    let field = Name::default();
    let mut stage = Stage::open(|ui| {
        field.around_an_input(ui);
        if use_as(ui, "send", |ui| Button::new("Send").show(ui)).pressed() {
            field.error.set(Some(WRONG));
            ui.memory_mut(|memory| memory.request_focus(Name::input()));
        }
    });
    stage.key(Key::Tab);
    let at = stage.part("send.control").center();
    stage.point(at);
    let mut heard = Heard::default();
    heard.frames(&mut stage, vec![vec![button(at, true), button(at, false)]]);
    heard.rest(&mut stage);
    assert_eq!(field.error.get(), Some(WRONG));
    assert_eq!(stage.focused(), Some(Name::input()));
    assert!(heard.texts().is_empty());
}

#[test]
fn the_focus_that_comes_to_an_item_of_a_group_counts_as_well() {
    for (name, control) in [
        ("RadioGroup", CONTROLS[3].2),
        ("ToggleGroup", CONTROLS[4].2),
        ("InputGroup", CONTROLS[2].2),
    ] {
        for comes in [true, false] {
            let field = Name::default();
            let mut stage = Stage::open(|ui| field.show(ui, control));
            field.error.set(Some(WRONG));
            let mut heard = Heard::default();
            heard.frames(&mut stage, vec![if comes { vec![tab()] } else { vec![] }]);
            heard.rest(&mut stage);
            assert_eq!(stage.focused().is_some(), comes);
            let wanted: &[&str] = if comes { &[] } else { &[WRONG] };
            assert_eq!(heard.texts(), wanted, "{name}");
        }
    }
}

#[test]
fn the_focus_on_a_button_beside_the_input_is_not_that_of_the_control() {
    let field = Name::default();
    let mut stage = Stage::open(|ui| {
        field.show(ui, |ui| {
            let group = InputGroup::new().start_buttons(|ui| {
                Button::new("Paste").show(ui);
            });
            group.show(ui, |ui| Input::new(&mut String::new()).show(ui));
        });
    });
    field.error.set(Some(WRONG));
    let mut heard = Heard::default();
    heard.frames(&mut stage, vec![vec![tab()]]);
    heard.rest(&mut stage);
    assert!(stage.focused().is_some());
    assert_eq!(heard.texts(), [WRONG]);
}

#[test]
fn an_error_is_said_and_moves_once_when_the_frame_is_drawn_twice() {
    let field = Name::default();
    let again = Cell::new(false);
    let mut stage = Stage::open(|ui| {
        field.around_an_input(ui);
        if again.get() {
            ui.ctx().request_discard("the test draws each frame twice");
        }
    });
    again.set(true);
    let place = text(&stage, HELP).rect;
    let mut heard = Heard::default();
    field.error.set(Some(WRONG));
    stage.frame(0.0, Vec::new());
    heard.listen(&stage);
    assert!(has_just_begun(&stage, WRONG));
    stage.frame(100.0, Vec::new());
    heard.listen(&stage);
    let half = curve_at(Motion::BASE.curve_out, 0.5) as f32;
    assert_near(entrance(&stage, place).0, half, 0.01);
    heard.rest(&mut stage);
    assert_eq!(heard.texts(), [WRONG]);
    stage.frame(100.0, Vec::new());
    assert_eq!(entrance(&stage, place), (1.0, 0.0));
}

#[test]
fn an_error_that_only_one_pass_of_a_frame_has_is_none() {
    // What the application takes back before anybody has seen it, or what it brings back.
    for starts_with in [None, Some(WRONG)] {
        let field = Name::default();
        field.error.set(starts_with);
        let pass = Cell::new(0);
        let is_tested = Cell::new(false);
        let mut stage = Stage::open(|ui| {
            if is_tested.get() {
                pass.set(pass.get() + 1);
                let is_other = pass.get() == 1;
                let other = if starts_with.is_none() { Some(WRONG) } else { None };
                field.error.set(if is_other { other } else { starts_with });
                if is_other {
                    ui.ctx().request_discard("the test draws it twice");
                }
            }
            field.around_an_input(ui);
        });
        let mut heard = Heard::default();
        is_tested.set(true);
        stage.frame(0.0, Vec::new());
        heard.listen(&stage);
        assert_eq!(pass.get(), 2);
        if starts_with.is_some() {
            assert_eq!(text(&stage, WRONG).color, color32(LIGHT.destructive_text));
        } else {
            assert!(shows(&stage, HELP));
        }
        heard.rest(&mut stage);
        assert!(heard.texts().is_empty(), "{starts_with:?}");
    }
}

#[test]
fn an_error_that_is_gone_in_the_next_frame_is_not_said_any_more() {
    let field = Name::default();
    let mut stage = Stage::open(|ui| field.around_an_input(ui));
    let mut heard = Heard::default();
    field.error.set(Some(WRONG));
    heard.frames(&mut stage, vec![vec![]]);
    field.error.set(Some(WRONG_TOO));
    heard.rest(&mut stage);
    assert_eq!(heard.texts(), [WRONG_TOO], "the newest one is said");
}

#[test]
fn a_control_without_a_look_for_an_error_is_as_it_was() {
    for (name, role, control) in [CONTROLS[4], CONTROLS[6], CONTROLS[7]] {
        let field = Name::default();
        let mut stage = Stage::open(|ui| field.show(ui, control));
        let shapes = |stage: &Stage<'_>| {
            let texts = stage.some_texts().into_iter();
            let texts = texts.filter(|text| text.text != HELP && text.text != WRONG);
            let texts: Vec<_> = texts.map(|text| (text.text, text.rect, text.color)).collect();
            (stage.rects(), texts)
        };
        let before = shapes(&stage);
        field.error.set(Some(WRONG));
        for ms in [0.0, 50.0, 300.0] {
            stage.frame(ms, Vec::new());
            assert_eq!(shapes(&stage), before, "{name}");
        }
        assert_eq!(stage.node(role).invalid(), Some(Invalid::True), "{name}");
    }
}

/// From the label to the control, and from there to the text below it.
fn gaps(stage: &Stage<'_>, control: &str) -> [f32; 2] {
    let control = stage.part(control);
    [
        control.top() - stage.part("label").bottom(),
        stage.part("description").top() - control.bottom(),
    ]
}

#[test]
fn the_gap_is_12_around_a_radio_group_and_6_around_the_others() {
    for (name, _, control) in CONTROLS {
        let wraps = Cell::new(false);
        let field = Name::default();
        let mut stage = Stage::open(|ui| {
            field.show(ui, |ui| {
                // Also one that the application has put into something of its own.
                if wraps.get() {
                    ui.vertical(|ui| ui.scope(control));
                } else {
                    control(ui);
                }
            });
        });
        let control = match name {
            "RadioGroup" | "ToggleGroup" => "list",
            "InputGroup" => "frame",
            "Checkbox" => "row",
            "Switch" => "track",
            _ => "control",
        };
        let wanted = if name == "RadioGroup" { 12.0 } else { 6.0 };
        for wrapped in [false, true] {
            wraps.set(wrapped);
            stage.rest();
            for gap in gaps(&stage, control) {
                assert_near(gap, wanted, 0.5);
            }
        }
    }
}

#[test]
fn the_gap_follows_in_the_frame_in_which_the_control_is_another_one() {
    let is_radio_group = Cell::new(true);
    let field = Name::default();
    let is_there = Cell::new(false);
    let mut stage = Stage::open(|ui| {
        if !is_there.get() {
            return;
        }
        field.show(ui, |ui| {
            if is_radio_group.get() {
                CONTROLS[3].2(ui);
            } else {
                CONTROLS[0].2(ui);
            }
        });
    });
    is_there.set(true);
    // The first frame too.
    stage.frame(0.0, Vec::new());
    assert_eq!(gaps(&stage, "list"), [12.0, 12.0]);
    is_radio_group.set(false);
    stage.frame(0.0, Vec::new());
    assert_eq!(gaps(&stage, "control"), [6.0, 6.0]);
    is_radio_group.set(true);
    stage.frame(0.0, Vec::new());
    assert_eq!(gaps(&stage, "list"), [12.0, 12.0]);
}

#[test]
fn what_is_not_there_leaves_no_gap_and_an_empty_text_is_none() {
    let heights = [("", ""), (HELP, ""), (HELP, WRONG), ("", WRONG)].map(|(description, error)| {
        let stage = Stage::open(|ui| {
            let field = Field::new("Name").description(description).error(error);
            field.show(ui, |ui| {
                use_as(ui, "input", |ui| Input::new(&mut String::new()).show(ui));
            });
        });
        let wanted = [error, description].into_iter().find(|text| !text.is_empty());
        let input = stage.node(Role::TextInput);
        assert_eq!(input.description(), wanted);
        assert_eq!(input.invalid().is_some(), !error.is_empty());
        assert_eq!(
            [stage.maybe("description"), stage.maybe("error")].map(|part| part.is_some()),
            [wanted == Some(HELP), wanted == Some(WRONG)]
        );
        let root = stage.part("root");
        (root.height(), stage.part("input.control").bottom() - root.top())
    });
    assert_eq!(heights[0].0, heights[0].1, "it ends with the control");
    let line = heights[1].0 - heights[0].0 - 6.0;
    assert!(line > 0.0);
    assert_eq!([heights[2].0, heights[3].0], [heights[1].0; 2]);
}

#[test]
fn it_adds_no_distance_of_its_own_and_is_as_wide_as_its_parent() {
    let stage = Stage::open(|ui| {
        ui.spacing_mut().item_spacing.y = 20.0;
        for name in ["one", "two"] {
            use_as(ui, name, |ui| Name::default().show(ui, CONTROLS[6].2));
        }
    });
    let [one, two] = ["one.root", "two.root"].map(|name| stage.part(name));
    assert_near(two.top() - one.bottom(), 20.0, 0.01);
    assert_eq!(one.x_range(), egui::Rangef::new(100.0, 700.0));
}

#[test]
fn its_texts_wrap_in_its_width() {
    let long = "Shown to the agent, in shared sessions and in every report that somebody exports.";
    let stage = Stage::open(|ui| {
        let place = Rect::from_min_size(ui.max_rect().min, vec2(150.0, 300.0));
        ui.scope_builder(UiBuilder::new().max_rect(place), |ui| {
            Field::new("The name that stands beside your messages")
                .description(long)
                .show(ui, CONTROLS[0].2);
        });
    });
    for part in ["label", "description"] {
        let place = stage.part(part);
        assert!(place.width() <= 150.0 && place.height() > 30.0, "{part}: {place}");
    }
    assert!(!text(&stage, long).is_cut);
    assert_near(
        stage.part("description").top() - stage.part("control").bottom(),
        6.0,
        0.5,
    );
}

#[test]
fn where_the_parent_sets_no_limit_it_is_as_wide_as_its_widest_part() {
    let widths = ["A", "Shown to the agent and in every one of the shared sessions."].map(|description| {
        let stage = Stage::open(|ui| {
            egui::ScrollArea::horizontal().show(ui, |ui| {
                ui.set_max_width(f32::INFINITY);
                Field::new("Name")
                    .description(description)
                    .show(ui, CONTROLS[0].2);
            });
        });
        assert_eq!(stage.part("control").width(), 208.0);
        assert!(stage.part("description").height() < 20.0, "it is one line");
        (stage.part("root").width(), stage.part("description").width())
    });
    assert_eq!(widths[0].0, 208.0);
    assert!(widths[1].1 > 208.0);
    assert_eq!(widths[1].0, widths[1].1);
}

#[test]
fn a_press_on_the_label_does_what_a_label_does() {
    let checked = Cell::new(false);
    let wanted = [
        ("Input", "control"),
        ("Textarea", "control"),
        ("InputGroup", "control"),
        ("RadioGroup", "ring/project"),
        ("ToggleGroup", "item/light"),
        ("Checkbox", "square"),
        ("Switch", "track"),
        ("Toggle", "control"),
    ];
    for (name, _, control) in CONTROLS {
        for disabled in [false, true] {
            let field = Name::default();
            field.disabled.set(disabled);
            let mut stage = Stage::open(|ui| {
                field.show(ui, |ui| match name {
                    "Checkbox" | "Switch" => {
                        let mut value = checked.get();
                        if name == "Checkbox" {
                            Checkbox::new("Own", &mut value).show(ui);
                        } else {
                            Switch::new("Own", &mut value).show(ui);
                        }
                        checked.set(value);
                    }
                    _ => control(ui),
                });
            });
            checked.set(false);
            stage.click(stage.part("label").center());
            let part = wanted
                .iter()
                .find(|(other, _)| *other == name)
                .map(|(_, part)| *part);
            let part = part.filter(|_| !disabled);
            assert_eq!(stage.focus().as_deref(), part, "{name}, disabled: {disabled}");
            let changes = !disabled && matches!(name, "Checkbox" | "Switch");
            assert_eq!(checked.get(), changes, "{name}, disabled: {disabled}");
        }
    }
}

#[test]
fn the_control_does_not_lose_the_focus_for_a_moment_when_its_label_is_pressed() {
    let losses = Cell::new(0);
    let mut stage = Stage::open(|ui| {
        Name::default().show(ui, |ui| {
            let answer = Input::new(&mut "Alfina".to_owned()).show(ui);
            losses.set(losses.get() + u32::from(answer.response.lost_focus()));
        });
    });
    stage.key(Key::Tab);
    assert_eq!(stage.focus().as_deref(), Some("control"));
    let at = stage.part("label").center();
    for events in [
        vec![Event::PointerMoved(at)],
        vec![button(at, true)],
        vec![],
        vec![button(at, false)],
        vec![],
        vec![button(at, true), button(at, false)],
        vec![],
        vec![],
    ] {
        stage.frame(20.0, events);
        assert_eq!(stage.focus().as_deref(), Some("control"));
    }
    assert_eq!(losses.get(), 0);
}

#[test]
fn the_label_presses_the_control_that_is_there_now() {
    let is_switch = Cell::new(false);
    let checked = Cell::new(false);
    let mut stage = Stage::open(|ui| {
        Name::default().show(ui, |ui| {
            let mut value = checked.get();
            if is_switch.get() {
                Switch::new("Own", &mut value).id(Id::unique("switch")).show(ui);
            } else {
                Input::new(&mut String::new()).id(Id::unique("input")).show(ui);
            }
            checked.set(value);
        });
    });
    let at = stage.part("label").center();
    stage.press_down(at);
    is_switch.set(true);
    stage.let_go(at);
    stage.rest();
    assert_eq!(stage.focused(), Some(Id::unique("switch")));
    assert!(checked.get());
}

/// Every colour that is seen, in the order in which it is painted.
fn colors(stage: &Stage<'_>, without: &[&str]) -> Vec<Color32> {
    let rects = stage.rects().into_iter().flat_map(|seen| {
        let line = (seen.line.width > 0.0).then_some(seen.line.color);
        [Some(seen.fill), line].into_iter().flatten()
    });
    let texts = stage.texts().into_iter();
    let texts = texts.filter(|text| !without.contains(&text.text.as_str()));
    let pictures = stage.pictures().into_iter().map(|(_, color)| color);
    let lines = stage.lines().into_iter().map(|line| line.color);
    let all = rects
        .chain(texts.map(|text| text.color))
        .chain(pictures)
        .chain(lines);
    all.filter(|color| *color != Color32::TRANSPARENT).collect()
}

#[test]
fn disabled_it_dims_once_and_a_control_in_it_looks_as_one_that_is_disabled_alone() {
    type Draw = fn(&mut Ui, bool);
    let controls: [(&str, Draw); 8] = [
        ("Input", |ui, disabled| {
            let mut value = "Alfina".to_owned();
            Input::new(&mut value).label("Name").disabled(disabled).show(ui);
        }),
        ("Textarea", |ui, disabled| {
            let mut value = "Alfina".to_owned();
            Textarea::new(&mut value)
                .label("Name")
                .disabled(disabled)
                .show(ui);
        }),
        ("RadioGroup", |ui, disabled| {
            let mut value = Some("project".to_owned());
            let group = RadioGroup::new(places(), &mut value).label("Name");
            group.disabled(disabled).show(ui);
        }),
        ("ToggleGroup", |ui, disabled| {
            let mut value = Some("light".to_owned());
            let group = ToggleGroup::new(modes(), &mut value).label("Name");
            group.disabled(disabled).show(ui);
        }),
        ("a ToggleGroup for several", |ui, disabled| {
            let mut value = vec!["light".to_owned()];
            let group = ToggleGroup::multiple(modes(), &mut value).label("Name");
            group.disabled(disabled).show(ui);
        }),
        ("Checkbox", |ui, disabled| {
            Checkbox::new("Own", &mut true).disabled(disabled).show(ui);
        }),
        ("Switch", |ui, disabled| {
            Switch::new("Own", &mut true).disabled(disabled).show(ui);
        }),
        ("Toggle", |ui, disabled| {
            Toggle::new("Own", &mut true).disabled(disabled).show(ui);
        }),
    ];
    for theme in [
        light(),
        Theme {
            mode: pickman_egui::Mode::Dark,
            ..Theme::default()
        },
    ] {
        for (name, control) in controls {
            let alone = Stage::with(&theme, |ui| control(ui, true));
            let whole = Stage::with(&theme, |ui| control(ui, false));
            assert_ne!(colors(&whole, &[]), colors(&alone, &[]), "{name}");
            for says_so_itself in [false, true] {
                let field = Name::default();
                field.disabled.set(true);
                let in_a_field = Stage::with(&theme, |ui| {
                    field.show(ui, |ui| control(ui, says_so_itself));
                });
                let of_control = colors(&in_a_field, &["Name", HELP]);
                assert_eq!(
                    of_control,
                    colors(&alone, &[]),
                    "{name}, itself: {says_so_itself}"
                );
            }
        }
    }
    let field = Name::default();
    field.disabled.set(true);
    let stage = Stage::open(|ui| field.around_an_input(ui));
    let half = |color| color32(color).gamma_multiply(Opacity::BASE.disabled);
    assert_eq!(text(&stage, "Name").color, half(LIGHT.foreground));
    assert_eq!(text(&stage, HELP).color, half(LIGHT.muted_foreground));
}

#[test]
fn a_field_that_becomes_disabled_takes_no_press_and_no_key_of_that_frame() {
    let field = Name::default();
    let checked = Cell::new(false);
    let mut stage = Stage::open(|ui| {
        field.show(ui, |ui| {
            let mut value = checked.get();
            Switch::new("Own", &mut value).show(ui);
            checked.set(value);
        });
    });
    for on_the_label in [true, false] {
        let at = stage.part(if on_the_label { "label" } else { "track" }).center();
        field.disabled.set(false);
        stage.rest();
        stage.press_down(at);
        field.disabled.set(true);
        stage.let_go(at);
        stage.rest();
        assert!(!checked.get());
        assert_eq!(stage.focus(), None);
    }
    // One in a disabled Field is disabled as well, and is not dimmed twice.
    let stage = Stage::open(|ui| {
        Field::new("Outside").disabled(true).show(ui, |ui| {
            Field::new("Name").show(ui, CONTROLS[0].2);
        });
    });
    assert!(stage.node(Role::TextInput).is_disabled());
    let half = color32(LIGHT.foreground).gamma_multiply(Opacity::BASE.disabled);
    assert_eq!(text(&stage, "Name").color, half);
}

#[test]
fn what_comes_and_goes_in_it_leaves_the_focus_alone_here_and_in_the_next_field() {
    let field = Name::default();
    let mut stage = Stage::open(|ui| {
        field.show(ui, |ui| {
            use_as(ui, "input", |ui| Input::new(&mut String::new()).show(ui));
        });
        use_as(ui, "next", |ui| {
            Field::new("Next").show(ui, |ui| {
                use_as(ui, "other", |ui| Input::new(&mut String::new()).show(ui));
            });
        });
    });
    for part in ["input.control", "other.control"] {
        stage.click(stage.part(part).center());
        for (description, error) in [("", None), ("", Some(WRONG)), (HELP, Some(WRONG)), (HELP, None)] {
            description.clone_into(&mut field.description.borrow_mut());
            field.error.set(error);
            stage.frame(0.0, Vec::new());
            assert_eq!(stage.focus().as_deref(), Some(part));
        }
    }
}

#[test]
fn an_error_goes_with_its_control_when_a_list_gets_another_order() {
    // Both have the same label.
    let order = RefCell::new(vec!["one", "two"]);
    let error = Cell::new(Some(WRONG));
    let mut stage = Stage::open(|ui| {
        for name in order.borrow().iter() {
            let mut field = Field::new("Command").description(HELP);
            if let Some(error) = error.get().filter(|_| *name == "one") {
                field = field.error(error);
            }
            field.show(ui, |ui| {
                let mut value = (*name).to_owned();
                Input::new(&mut value).id(Id::unique(name)).show(ui);
            });
        }
    });
    let mut heard = Heard::default();
    order.borrow_mut().reverse();
    stage.frame(0.0, Vec::new());
    heard.listen(&stage);
    assert_eq!(text(&stage, WRONG).color, color32(LIGHT.destructive_text));
    heard.rest(&mut stage);
    assert!(heard.texts().is_empty(), "nothing is new");

    // In the frame of the change, the other one gets no error either.
    error.set(None);
    stage.rest();
    error.set(Some(WRONG));
    order.borrow_mut().reverse();
    stage.frame(0.0, Vec::new());
    assert!(has_just_begun(&stage, WRONG), "this one is new");
    heard.rest(&mut stage);
    assert_eq!(heard.texts(), [WRONG]);
}

#[test]
fn an_error_that_comes_with_another_control_is_new_and_one_that_stays_is_not() {
    let field = Name::default();
    let is_second = Cell::new(false);
    let mut stage = Stage::open(|ui| {
        field.show(ui, |ui| {
            let id = if is_second.get() { "second" } else { "first" };
            Input::new(&mut String::new()).id(Id::unique(id)).show(ui);
        });
    });
    let mut heard = Heard::default();
    is_second.set(true);
    field.error.set(Some(WRONG));
    stage.frame(0.0, Vec::new());
    assert!(has_just_begun(&stage, WRONG));
    heard.rest(&mut stage);
    assert_eq!(heard.texts(), [WRONG]);
    stage.wait(300.0);
    is_second.set(false);
    stage.frame(0.0, Vec::new());
    assert_eq!(text(&stage, WRONG).color, color32(LIGHT.destructive_text));
    heard.rest(&mut stage);
    assert_eq!(heard.texts(), [WRONG]);
}

#[test]
fn a_description_that_counts_is_never_said_by_itself_and_stands_still() {
    let written = RefCell::new("a".repeat(99));
    let mut stage = Stage::open(|ui| {
        let mut value = written.borrow_mut();
        let count = format!("{} of 2,000 characters", 1000 + value.chars().count());
        Field::new("Instructions").description(count).show(ui, |ui| {
            Textarea::new(&mut value).show(ui);
        });
    });
    stage.key(Key::Tab);
    stage.key(Key::End);
    let mut heard = Heard::default();
    let width = stage.part("description").width();
    for letter in 0..23 {
        heard.frames(&mut stage, vec![vec![Event::Text("1".to_owned())]]);
        heard.rest(&mut stage);
        let count = format!("{} of 2,000 characters", 1100 + letter);
        assert!(shows(&stage, &count), "{count}");
        assert_eq!(stage.part("description").width(), width, "{count}");
        let field = stage.node(Role::MultilineTextInput);
        assert_eq!(field.description(), Some(count.as_str()));
    }
    assert!(heard.texts().is_empty());
}

#[test]
fn it_looks_the_same_in_a_card() {
    let place = |stage: &Stage<'_>| {
        let root = stage.part("root");
        ["label", "control", "error"].map(|part| stage.part(part).translate(-root.min.to_vec2()))
    };
    let field = Name::default();
    field.error.set(Some(WRONG));
    let on_the_page = Stage::open(|ui| {
        let width = ui.available_width() - 40.0;
        ui.set_max_width(width);
        field.show(ui, CONTROLS[0].2);
    });
    let in_a_card = Stage::open(|ui| Card::new().show(ui, |ui| field.show(ui, CONTROLS[0].2)));
    let colors = |stage: &Stage<'_>| {
        let texts = stage.some_texts().into_iter();
        let texts: Vec<_> = texts.map(|text| (text.text, text.color)).collect();
        texts
    };
    let ([a, _, c], [d, _, f]) = (place(&on_the_page), place(&in_a_card));
    assert_eq!((a, c), (d, f));
    assert_eq!(colors(&on_the_page), colors(&in_a_card));
}

#[test]
fn a_control_of_the_application_can_answer_as_well() {
    // It reads what the Field says and announces it, as those of the kit do.
    let id = Id::unique("own");
    let mut stage = Stage::open(|ui| {
        Name::default().show(ui, |ui| {
            let (rect, _) = ui.allocate_exact_size(vec2(40.0, 20.0), egui::Sense::empty());
            ui.interact(rect, id, egui::Sense::click());
            FieldScope::of(ui).announce(ui, id);
        });
    });
    stage.click(stage.part("label").center());
    assert_eq!(stage.focused(), Some(id));
}

#[test]
fn the_errors_of_two_fields_with_one_label_are_both_said() {
    let has_errors = Cell::new(false);
    let mut stage = Stage::open(|ui| {
        for _ in 0..2 {
            let error = if has_errors.get() { WRONG } else { "" };
            Field::new("Command").error(error).show(ui, CONTROLS[0].2);
        }
    });
    has_errors.set(true);
    let mut heard = Heard::default();
    heard.rest(&mut stage);
    assert_eq!(heard.texts(), [WRONG, WRONG]);
}

#[test]
fn an_error_and_the_letter_that_brings_it_are_told_in_their_order() {
    // The error depends on the text, and the application sets both in one slow frame.
    let (value, error) = (RefCell::new("ab".to_owned()), Cell::new(None));
    let mut stage = Stage::open(|ui| {
        let mut field = Field::new("Name").description(HELP);
        if let Some(error) = error.get() {
            field = field.error(error);
        }
        let answer = field.show(ui, |ui| Input::new(&mut value.borrow_mut()).show(ui));
        if answer.changed() {
            error.set((value.borrow().len() > 3).then_some(WRONG));
        }
    });
    stage.key(Key::Tab);
    stage.key(Key::End);
    let mut heard = Heard::default();
    let typed = |text: &str| Event::Text(text.to_owned());
    let back = || key_event(Key::Backspace, true, false);
    // It comes and goes within the frame, so nobody ever has it.
    heard.frames(&mut stage, vec![vec![typed("c"), typed("d"), back()], vec![]]);
    heard.rest(&mut stage);
    assert_eq!((value.borrow().as_str(), error.get()), ("abc", None));
    assert!(heard.texts().is_empty());
    heard.frames(&mut stage, vec![vec![typed("d"), typed("e")], vec![]]);
    heard.rest(&mut stage);
    assert_eq!(value.borrow().as_str(), "abcde");
    assert_eq!(heard.texts(), [WRONG], "the focus was there before");
    assert_eq!(stage.node(Role::TextInput).description(), Some(WRONG));
}

#[test]
fn where_egui_draws_once_the_gap_is_right_in_the_next_frame() {
    let is_there = Cell::new(false);
    let mut stage = Stage::open(|ui| {
        if is_there.get() {
            Name::default().show(ui, CONTROLS[3].2);
        }
    });
    stage.draws_at_most(1);
    is_there.set(true);
    stage.frame(0.0, Vec::new());
    assert!(!stage.is_at_rest(), "it asks for the next frame");
    stage.frame(0.0, Vec::new());
    assert_eq!(gaps(&stage, "list"), [12.0, 12.0]);
}

#[test]
fn a_screen_reader_gets_the_label_once() {
    // A control that keeps its own name has the label beside it, as a text of its own.
    for (name, role, control) in CONTROLS {
        let stage = Stage::open(|ui| Name::default().show(ui, control));
        let read = stage.read();
        let of_label: Vec<_> = read.iter().filter(|(_, name)| name == "Name").collect();
        let own = matches!(name, "Checkbox" | "Switch" | "Toggle");
        let wanted = if own { Role::Label } else { role };
        assert_eq!(of_label, [&(wanted, "Name".to_owned())], "{name}");
        if own {
            assert_eq!(read[0].1, "Name", "{name}: it stands before the control");
            assert_eq!(read[1], (role, "Own".to_owned()));
        }
    }
    // The same around a Button, and where the Field holds no control at all.
    let button: Draw = |ui| {
        Button::new("Choose a folder").show(ui);
    };
    for (control, names) in [
        (button, vec!["Name", "Choose a folder", HELP]),
        (|_: &mut Ui| (), vec!["Name", HELP]),
    ] {
        let stage = Stage::open(|ui| Name::default().show(ui, control));
        let read: Vec<_> = stage.read().into_iter().map(|(_, name)| name).collect();
        assert_eq!(read, names);
    }
}

#[test]
fn a_press_on_the_label_counts_only_when_it_ends_there() {
    let checked = Cell::new(false);
    let mut stage = Stage::open(|ui| {
        Name::default().show(ui, |ui| {
            let mut value = checked.get();
            Switch::new("Own", &mut value).show(ui);
            checked.set(value);
        });
    });
    let label = stage.part("label");
    let from = label.left_center() + vec2(1.0, 0.0);
    for (to, counts) in [
        (from - vec2(4.0, 0.0), false),
        (stage.part("track").center(), false),
        (label.right_center() + vec2(2.0, 0.0), false),
        (label.right_center() - vec2(1.0, 0.0), true),
    ] {
        for is_slow in [false, true] {
            checked.set(false);
            stage.ctx.memory_mut(|memory| memory.stop_text_input());
            stage.point(from);
            let ends = vec![Event::PointerMoved(to), button(to, false)];
            if is_slow {
                let mut events = vec![button(from, true)];
                events.extend(ends);
                stage.frame(20.0, events);
            } else {
                stage.frame(20.0, vec![button(from, true)]);
                stage.frame(20.0, ends);
            }
            stage.rest();
            assert_eq!(checked.get(), counts, "to {to}, slow: {is_slow}");
            assert_eq!(stage.focus().is_some(), counts);
        }
    }
}

#[test]
fn an_error_that_comes_with_another_control_and_its_focus_is_said_once() {
    // The Input has the focus, and the application puts a Switch in its place, with an error and the focus.
    for (takes_focus, wanted) in [(true, vec![]), (false, vec![WRONG])] {
        let field = Name::default();
        let is_switch = Cell::new(false);
        let mut stage = Stage::open(|ui| {
            field.show(ui, |ui| {
                if is_switch.get() {
                    Switch::new("Own", &mut false).id(Id::unique("switch")).show(ui);
                } else {
                    Input::new(&mut String::new()).id(Name::input()).show(ui);
                }
            });
            if is_switch.get() && takes_focus && field.error.get().is_some() {
                let is_new = ui.memory(|memory| !memory.has_focus(Id::unique("switch")));
                if is_new {
                    ui.memory_mut(|memory| memory.request_focus(Id::unique("switch")));
                }
            }
        });
        stage.key(Key::Tab);
        assert_eq!(stage.focused(), Some(Name::input()));
        is_switch.set(true);
        field.error.set(Some(WRONG));
        let mut heard = Heard::default();
        heard.frames(&mut stage, vec![vec![]]);
        heard.rest(&mut stage);
        let focused = takes_focus.then(|| Id::unique("switch"));
        assert_eq!(stage.focused(), focused);
        assert_eq!(heard.texts(), wanted, "with the focus: {takes_focus}");
    }
}

#[test]
fn an_error_that_a_focus_has_said_in_passing_is_not_said_once_more() {
    // Tab brings the focus together with the error, and the next Tab takes it away in the next frame.
    for (name, _, control) in [CONTROLS[0], CONTROLS[3], CONTROLS[5]] {
        let field = Name::default();
        let mut stage = Stage::open(|ui| {
            field.show(ui, control);
            Button::new("Send").id(Id::unique("send")).show(ui);
        });
        let mut heard = Heard::default();
        field.error.set(Some(WRONG));
        heard.frames(&mut stage, vec![vec![tab()]]);
        assert!(
            stage.focused().is_some_and(|id| id != Id::unique("send")),
            "{name}"
        );
        heard.frames(&mut stage, vec![vec![tab()]]);
        assert_eq!(stage.focused(), Some(Id::unique("send")), "{name}");
        heard.rest(&mut stage);
        assert!(heard.texts().is_empty(), "{name}");
    }
}

#[test]
fn a_focus_that_the_application_brings_behind_the_field_counts_also_when_it_goes_on_at_once() {
    let field = Name::default();
    let brings = Cell::new(false);
    let mut stage = Stage::open(|ui| {
        field.around_an_input(ui);
        if brings.take() {
            ui.memory_mut(|memory| memory.request_focus(Name::input()));
        }
        Button::new("Send").id(Id::unique("send")).show(ui);
    });
    let mut heard = Heard::default();
    field.error.set(Some(WRONG));
    brings.set(true);
    heard.frames(&mut stage, vec![vec![], vec![tab()]]);
    assert_eq!(stage.focused(), Some(Id::unique("send")));
    heard.rest(&mut stage);
    assert!(heard.texts().is_empty());
}

#[test]
fn an_error_of_the_frame_in_which_reduced_motion_ends_enters_from_above() {
    let field = Name::default();
    let reduced = Theme {
        motion: MotionPreference::Reduced,
        ..light()
    };
    let full = Theme {
        motion: MotionPreference::System,
        ..light()
    };
    let mut stage = Stage::with(&reduced, |ui| field.around_an_input(ui));
    let place = text(&stage, HELP).rect;
    stage.apply(&full);
    field.error.set(Some(WRONG));
    stage.frame(0.0, Vec::new());
    stage.frame(100.0, Vec::new());
    let half = 1.0 - curve_at(Motion::BASE.curve_out, 0.5) as f32;
    assert_near(entrance(&stage, place).1, 4.0 * half, 0.05);

    // And one on its way stands in its place at once when reduced motion begins.
    stage.apply(&reduced);
    stage.frame(0.0, Vec::new());
    let (share, above) = entrance(&stage, place);
    assert_near(share, 1.0 - half, 0.01);
    assert_eq!(above, 0.0);
}

#[test]
fn an_error_that_is_gone_when_the_frame_is_done_is_not_said() {
    // It has stood there for a frame, and would be said now. The application takes it back in the middle of the
    // frame, and has egui draw it once more.
    for (what, wanted) in [
        ("clear", vec![]),
        ("replace", vec![WRONG_TOO]),
        ("remove", vec![]),
    ] {
        for passes in [2, 1] {
            let field = Name::default();
            let (is_there, changes) = (Cell::new(true), Cell::new(false));
            let mut stage = Stage::open(|ui| {
                if is_there.get() {
                    field.around_an_input(ui);
                }
                if changes.take() {
                    match what {
                        "clear" => field.error.set(None),
                        "replace" => field.error.set(Some(WRONG_TOO)),
                        _ => is_there.set(false),
                    }
                    ui.ctx().request_discard("the application has changed its mind");
                }
            });
            stage.draws_at_most(passes);
            let mut heard = Heard::default();
            field.error.set(Some(WRONG));
            heard.frames(&mut stage, vec![vec![]]);
            changes.set(true);
            heard.rest(&mut stage);
            if passes == 1 {
                // Nobody draws it once more, so the user sees it in that frame.
                assert_eq!(heard.texts()[0], WRONG, "{what}");
                assert_eq!(heard.texts()[1..], wanted, "{what}");
            } else {
                assert_eq!(heard.texts(), wanted, "{what}");
            }
        }
    }
}

#[test]
fn a_field_that_comes_before_another_one_with_its_label_has_a_history_of_its_own() {
    for passes in [2, 1] {
        for comes_first in [true, false] {
            for old_gets_one_too in [true, false] {
                let (is_there, old_error) = (Cell::new(false), Cell::new(""));
                let mut stage = Stage::open(|ui| {
                    let show = |ui: &mut Ui, id: &str, error: &str| {
                        Field::new("Name").error(error).show(ui, |ui| {
                            Input::new(&mut String::new()).id(Id::unique(id)).show(ui);
                        });
                    };
                    if is_there.get() && comes_first {
                        show(ui, "new", WRONG);
                    }
                    show(ui, "old", old_error.get());
                    if is_there.get() && !comes_first {
                        show(ui, "new", WRONG);
                    }
                });
                stage.draws_at_most(passes);
                is_there.set(true);
                if old_gets_one_too {
                    old_error.set(WRONG_TOO);
                }
                let mut heard = Heard::default();
                heard.frames(&mut stage, vec![vec![]]);
                if passes == 1 {
                    heard.frames(&mut stage, vec![vec![]]);
                }
                let case = format!("{passes} passes, first: {comes_first}, both: {old_gets_one_too}");
                assert!(shows(&stage, WRONG), "{case}");
                assert_eq!(
                    text(&stage, WRONG).color,
                    color32(LIGHT.destructive_text),
                    "{case}: it stands still"
                );
                assert!(!shows(&stage, WRONG_TOO), "{case}: this one enters");
                heard.rest(&mut stage);
                let wanted: &[&str] = if old_gets_one_too { &[WRONG_TOO] } else { &[] };
                assert_eq!(heard.texts(), wanted, "{case}");
                // From now on, each has its own.
                old_error.set("");
                heard.rest(&mut stage);
                old_error.set(HELP);
                stage.frame(0.0, Vec::new());
                assert!(!shows(&stage, HELP), "{case}: it enters");
                heard.rest(&mut stage);
                assert_eq!(heard.texts().last(), Some(&HELP), "{case}");
            }
        }
    }
}

#[test]
fn a_new_field_does_not_say_the_error_that_the_previous_one_was_about_to_say() {
    for passes in [1, 2] {
        for (stays, keeps_error) in [(true, true), (true, false), (false, false)] {
            let (insert, error) = (Cell::new(false), Cell::new(""));
            let mut stage = Stage::open(|ui| {
                let show = |ui: &mut Ui, id: &str, error: &str| {
                    Field::new("Name").error(error).show(ui, |ui| {
                        Input::new(&mut String::new()).id(Id::unique(id)).show(ui);
                    });
                };
                if insert.get() {
                    show(ui, "new", WRONG);
                }
                if !insert.get() || stays {
                    show(ui, "old", error.get());
                }
            });
            stage.draws_at_most(passes);
            let mut heard = Heard::default();
            error.set(WRONG);
            heard.frames(&mut stage, vec![vec![]]);
            insert.set(true);
            if !keeps_error {
                error.set("");
            }
            heard.rest(&mut stage);
            // When the old control goes, the new one is its replacement and the Field says its error once.
            let wanted: &[&str] = if keeps_error || !stays { &[WRONG] } else { &[] };
            assert_eq!(heard.texts(), wanted, "{passes} {stays} {keeps_error}");
        }
    }
}

#[test]
fn an_error_goes_on_entering_when_the_control_becomes_another_one() {
    for passes in [2, 1] {
        let way = |swaps: bool| {
            let field = Name::default();
            let is_second = Cell::new(false);
            let mut stage = Stage::open(|ui| {
                field.show(ui, |ui| {
                    let id = if is_second.get() { "second" } else { "first" };
                    use_as(ui, "input", |ui| {
                        Input::new(&mut String::new()).id(Id::unique(id)).show(ui)
                    });
                });
            });
            stage.draws_at_most(passes);
            let place = text(&stage, HELP).rect;
            field.error.set(Some(WRONG));
            stage.frame(0.0, Vec::new());
            let mut way = Vec::new();
            for (ms, is_other) in [
                (15.0, false),
                (0.0, true),
                (10.0, true),
                (40.0, false),
                (50.0, true),
            ] {
                is_second.set(is_other && swaps);
                stage.frame(ms, Vec::new());
                way.push(entrance(&stage, place));
            }
            stage.frame(85.0, Vec::new());
            way.push(entrance(&stage, place));
            way
        };
        let wanted = way(false);
        assert!(wanted[0].0 < 0.5 && wanted[4].0 < 1.0, "it is on its way");
        assert_eq!(way(true), wanted, "{passes}");
    }
}

#[test]
fn an_error_that_only_a_discarded_pass_has_had_moves_nothing() {
    let field = Name::default();
    let takes_it_back = Cell::new(false);
    let mut stage = Stage::open(|ui| {
        field.show(ui, |ui| {
            InputGroup::new().end("per day").show(ui, |ui| {
                Input::new(&mut String::new()).show(ui);
            });
        });
        if takes_it_back.take() {
            field.error.set(None);
            ui.ctx().request_discard("the application has changed its mind");
        }
    });
    let left = |stage: &Stage<'_>| text(stage, "per day").rect.left();
    let at_rest = left(&stage);
    field.error.set(Some(WRONG));
    takes_it_back.set(true);
    stage.frame(0.0, Vec::new());
    for ms in [75.0, 75.0, 75.0] {
        stage.frame(ms, Vec::new());
        assert_eq!(left(&stage), at_rest);
    }
    // One that stays moves it, also when that frame is drawn twice.
    field.error.set(Some(WRONG));
    stage.frame(0.0, Vec::new());
    stage.frame(75.0, Vec::new());
    assert_near(left(&stage), at_rest - 6.0, 0.05);
}
