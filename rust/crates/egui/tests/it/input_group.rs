//! Input Group: what a case of its contract cannot say.

use std::cell::{Cell, RefCell};

use egui::accesskit::{Action, ActionRequest, Invalid, Role, TreeId};
use egui::{Color32, Event, Id, ImeEvent, Key, Rect, Stroke, TouchPhase, Ui, UiBuilder, pos2, vec2};
use pickman_egui::shared::use_as;
use pickman_egui::theme::color32;
use pickman_egui::{
    Button, ButtonSize, ButtonVariant, Field, Icon, Input, InputEvent, InputGroup, Mode, Theme,
};
use pickman_tokens::{Colors, Opacity};

use crate::stage::{Seen, Stage, assert_near, button, key_event, tab_back};

const LIGHT: Colors = Colors::LIGHT;

/// An application with an Input in a group, and what it is told.
struct Limit {
    value: RefCell<String>,
    events: RefCell<Vec<InputEvent>>,
    /// How often the Input said that it has lost the focus.
    losses: Cell<u32>,
    invalid: Cell<bool>,
    read_only: Cell<bool>,
    disabled: Cell<bool>,
    presses: RefCell<Vec<&'static str>>,
}

impl Default for Limit {
    fn default() -> Self {
        Self {
            value: RefCell::new("25.00".to_owned()),
            events: RefCell::default(),
            losses: Cell::default(),
            invalid: Cell::default(),
            read_only: Cell::default(),
            disabled: Cell::default(),
            presses: RefCell::default(),
        }
    }
}

impl Limit {
    fn id() -> Id {
        Id::unique("the limit")
    }

    fn show<'a>(&'a self, ui: &mut Ui, options: impl FnOnce(InputGroup<'a>) -> InputGroup<'a>) {
        options(InputGroup::new()).show(ui, |ui| {
            let mut value = self.value.borrow_mut();
            let input = Input::new(&mut value).label("Daily limit").id(Self::id());
            let input = input
                .invalid(self.invalid.get())
                .read_only(self.read_only.get())
                .disabled(self.disabled.get());
            let answer = use_as(ui, "input", |ui| input.show(ui));
            self.losses
                .set(self.losses.get() + u32::from(answer.response.lost_focus()));
            self.events.borrow_mut().extend(answer.events);
        });
    }

    /// A Button of the application, whose id is that of its name.
    fn button(&self, ui: &mut Ui, name: &'static str) {
        let button = Button::new(name)
            .variant(ButtonVariant::Secondary)
            .size(ButtonSize::Sm)
            .id(Id::unique(name));
        if use_as(ui, name, |ui| button.show(ui)).pressed() {
            self.presses.borrow_mut().push(name);
        }
    }

    /// With a text, an icon and a Button on each side.
    fn full(&self, ui: &mut Ui) {
        self.show(ui, |group| {
            let group = group.start("$").end("per day");
            let group = group.start_icon(Icon::Search).end_icon(Icon::Info);
            group
                .start_buttons(|ui| self.button(ui, "Paste"))
                .end_buttons(|ui| self.button(ui, "Reset"))
        });
    }

    fn take_presses(&self) -> Vec<&'static str> {
        self.presses.take()
    }
}

/// The line around the group, which begins at the left edge of the room of the test.
#[track_caller]
fn frame(stage: &Stage<'_>) -> Seen {
    let mut rects = stage.rects().into_iter();
    let frame = rects.find(|seen| seen.rect.width() > 500.0 && seen.line.width > 0.0);
    frame.unwrap_or_else(|| panic!("there is no frame"))
}

/// All colours that are seen, in the order in which they are painted.
fn colors(stage: &Stage<'_>) -> Vec<Color32> {
    let rects = stage.rects().into_iter().flat_map(|seen| {
        let line = (seen.line.width > 0.0).then_some(seen.line.color);
        [Some(seen.fill), line].into_iter().flatten()
    });
    let texts = stage.some_texts().into_iter().map(|text| text.color);
    let pictures = stage.pictures().into_iter().map(|(_, color)| color);
    let lines = stage.lines().into_iter().map(|line| line.color);
    let all = rects.chain(texts).chain(pictures).chain(lines);
    all.filter(|color| *color != Color32::TRANSPARENT).collect()
}

/// A screen reader presses a control.
fn click_of_a_screen_reader(id: Id) -> Event {
    Event::AccessKitActionRequest(ActionRequest {
        action: Action::Click,
        target_tree: TreeId::ROOT,
        target_node: id.accesskit_id(),
        data: None,
    })
}

#[test]
fn the_focus_line_is_that_of_the_input_and_not_of_a_button() {
    let limit = Limit::default();
    let mut stage = Stage::open(|ui| limit.full(ui));
    assert_eq!(frame(&stage).line, Stroke::new(1.0, color32(LIGHT.border)));
    stage.key(Key::Tab);
    assert_eq!(stage.focus().as_deref(), Some("Paste.control"));
    stage.wait(200.0);
    assert_eq!(frame(&stage).line, Stroke::new(1.0, color32(LIGHT.border)));
    let own = stage.part("Paste.control").expand(4.0);
    let ring = stage.line(color32(LIGHT.ring)).map(|seen| seen.rect);
    assert_eq!(ring, Some(own), "the Button has its own line");

    stage.key(Key::Tab);
    assert_eq!(stage.focus().as_deref(), Some("input.control"));
    stage.wait(200.0);
    assert_eq!(frame(&stage).line, Stroke::new(2.0, color32(LIGHT.ring)));
    let rings = stage.rects().into_iter();
    let rings = rings.filter(|seen| seen.line.width > 0.0 && seen.line.color == color32(LIGHT.ring));
    assert_eq!(rings.count(), 1, "that of the frame alone");

    stage.key(Key::Tab);
    assert_eq!(stage.focus().as_deref(), Some("Reset.control"));
    stage.wait(200.0);
    assert_eq!(frame(&stage).line, Stroke::new(1.0, color32(LIGHT.border)));
}

#[test]
fn an_end_with_buttons_has_a_padding_and_a_gap_of_4() {
    let limit = Limit::default();
    let stage = Stage::open(|ui| {
        limit.show(ui, |group| {
            let group = group.start("$").end("per day");
            let group = group.start_icon(Icon::Search).end_icon(Icon::Info);
            let group = group.start_buttons(|ui| limit.button(ui, "Paste"));
            group.end_buttons(|ui| {
                limit.button(ui, "Undo");
                limit.button(ui, "Reset");
            })
        });
    });
    let frame = stage.part("frame");
    assert_eq!(frame, Rect::from_min_max(pos2(100.0, 100.0), pos2(700.0, 140.0)));
    let names = [
        "Paste.control",
        "startIcon",
        "startText",
        "input.control",
        "endText",
        "endIcon",
        "Undo.control",
        "Reset.control",
    ];
    let places = names.map(|name| stage.part(name));
    let mut gaps = vec![places[0].left() - frame.left()];
    gaps.extend(places.windows(2).map(|pair| pair[1].left() - pair[0].right()));
    gaps.push(frame.right() - places[7].right());
    for (gap, wanted) in gaps.iter().zip([4.0, 4.0, 4.0, 8.0, 8.0, 4.0, 4.0, 4.0, 4.0]) {
        assert_near(*gap, wanted, 0.5);
    }
    for (name, place) in names.iter().zip(places) {
        assert_near(place.center().y, frame.center().y, 0.5);
        assert!(place.height() <= 40.0, "{name}");
    }
}

#[test]
fn an_end_without_buttons_has_a_padding_of_16_and_a_gap_of_8() {
    let limit = Limit::default();
    let stage = Stage::open(|ui| {
        limit.show(ui, |group| {
            let group = group.start("$").end("per day");
            group.start_icon(Icon::Search).end_icon(Icon::Info)
        });
    });
    let names = ["startIcon", "startText", "input.control", "endText", "endIcon"];
    let places = names.map(|name| stage.part(name));
    assert_near(places[0].left(), 100.0 + 16.0, 0.5);
    for pair in places.windows(2) {
        assert_near(pair[1].left() - pair[0].right(), 8.0, 0.5);
    }
    assert_near(places[4].right(), 700.0 - 16.0, 0.5);
    assert_eq!(places[0].size(), vec2(16.0, 16.0));
}

#[test]
fn a_part_that_is_not_there_leaves_no_gap_and_an_empty_text_is_none() {
    let limit = Limit::default();
    for is_empty in [false, true] {
        let stage = Stage::open(|ui| {
            limit.show(ui, |group| if is_empty { group.start("").end("") } else { group });
        });
        let input = stage.part("input.control");
        assert_eq!((input.left(), input.right()), (116.0, 684.0));
        assert_eq!((stage.maybe("startText"), stage.maybe("endText")), (None, None));
        assert_eq!(stage.node(Role::TextInput).description(), None);
    }
}

#[test]
fn disabled_all_of_it_is_dimmed_once_and_looks_the_same_in_a_disabled_field() {
    let limit = Limit::default();
    limit.disabled.set(true);
    let own = Stage::open(|ui| limit.full(ui));
    let half = |color| color32(color).gamma_multiply(Opacity::BASE.disabled);
    let color_of = |stage: &Stage<'_>, text: &str| {
        let mut texts = stage.some_texts().into_iter();
        texts.find(|seen| seen.text == text).map(|seen| seen.color)
    };
    assert_eq!(color_of(&own, "25.00"), Some(half(LIGHT.foreground)));
    assert_eq!(color_of(&own, "per day"), Some(half(LIGHT.muted_foreground)));
    assert_eq!(frame(&own).line.color, half(LIGHT.border));

    // A Button in it looks as one that is disabled alone.
    let button = Button::new("Reset").variant(ButtonVariant::Secondary);
    let button = button.size(ButtonSize::Sm).disabled(true);
    let alone = Stage::open(|ui| {
        button.clone().show(ui);
    });
    assert_eq!(color_of(&own, "Reset"), Some(alone.text().color));
    assert_eq!(own.fill_of(own.part("Reset.control")).fill, alone.fill().fill);

    limit.disabled.set(false);
    let in_a_field = Stage::open(|ui| {
        Field::new("Daily limit")
            .disabled(true)
            .show(ui, |ui| limit.full(ui));
    });
    let mut all = colors(&in_a_field);
    let label = half(LIGHT.foreground);
    let at = all.iter().position(|color| *color == label);
    all.remove(at.unwrap_or_else(|| panic!("the label is dimmed too")));
    assert_eq!(all, colors(&own));
}

#[test]
fn a_button_that_is_disabled_alone_dims_itself_and_read_only_disables_none() {
    let limit = Limit::default();
    let mut stage = Stage::open(|ui| {
        limit.read_only.set(true);
        limit.show(ui, |group| {
            let group = group.start_buttons(|ui| limit.button(ui, "Paste"));
            group.end_buttons(|ui| {
                Button::new("Reset")
                    .variant(ButtonVariant::Secondary)
                    .size(ButtonSize::Sm)
                    .disabled(true)
                    .show(ui);
            })
        });
    });
    stage.click(stage.part("Paste.control").center());
    assert_eq!(limit.take_presses(), ["Paste"]);
    let texts = stage.some_texts();
    let color = |text: &str| texts.iter().find(|seen| seen.text == text).map(|seen| seen.color);
    assert_ne!(color("Paste"), color("Reset"));
    assert_eq!(color("25.00"), Some(color32(LIGHT.foreground)));
}

fn touch(phase: TouchPhase, pos: egui::Pos2) -> Event {
    Event::Touch {
        device_id: egui::TouchDeviceId(1),
        id: egui::TouchId(1),
        phase,
        pos,
        force: None,
    }
}

/// The two Buttons of a group, pressed by a screen reader in one frame. It can do so in any frame, also in the first.
fn both() -> Vec<Event> {
    ["Paste", "Reset"]
        .map(|name| click_of_a_screen_reader(Id::unique(name)))
        .to_vec()
}

#[test]
fn no_button_of_a_disabled_group_fires_in_the_very_first_frame() {
    for (disabled, by_the_field) in [(false, false), (true, false), (false, true)] {
        let limit = Limit::default();
        limit.disabled.set(disabled);
        let is_there = Cell::new(false);
        let mut stage = Stage::open(|ui| {
            if is_there.get() {
                let field = Field::new("Daily limit").disabled(by_the_field);
                field.show(ui, |ui| limit.full(ui));
            }
        });
        is_there.set(true);
        stage.frame(0.0, both());
        stage.rest();
        let is_disabled = disabled || by_the_field;
        let wanted: &[&str] = if is_disabled { &[] } else { &["Paste", "Reset"] };
        assert_eq!(limit.take_presses(), wanted, "{disabled} {by_the_field}");
    }
}

#[test]
fn no_button_fires_in_the_frame_in_which_the_group_becomes_disabled() {
    for name in ["Paste", "Reset"] {
        for becomes_disabled in [false, true] {
            // The pointer lets go, or a key goes down, or a screen reader presses, or a finger lets go.
            for way in 0..4 {
                let limit = Limit::default();
                let mut stage = Stage::open(|ui| limit.full(ui));
                let at = stage.part(&format!("{name}.control")).center();
                let events = match way {
                    0 => {
                        stage.press_down(at);
                        vec![button(at, false)]
                    }
                    1 => {
                        stage
                            .ctx
                            .memory_mut(|memory| memory.request_focus(Id::unique(name)));
                        stage.rest();
                        vec![key_event(Key::Enter, true, false)]
                    }
                    2 => vec![click_of_a_screen_reader(Id::unique(name))],
                    _ => {
                        stage.frame(0.0, vec![touch(TouchPhase::Start, at), button(at, true)]);
                        stage.frame(20.0, Vec::new());
                        vec![touch(TouchPhase::End, at), button(at, false), Event::PointerGone]
                    }
                };
                limit.disabled.set(becomes_disabled);
                stage.frame(0.0, events);
                stage.rest();
                let presses = limit.take_presses();
                let wanted = if becomes_disabled { vec![] } else { vec![name] };
                assert_eq!(presses, wanted, "{name}, way {way}");
                let focused = (!becomes_disabled).then(|| format!("{name}.control"));
                assert_eq!(stage.focus(), focused, "{name}, way {way}");
            }
        }
    }
}

#[test]
fn a_button_fires_once_when_the_frame_is_drawn_twice() {
    // The press makes the Button wider, so its frame is thrown away and drawn once more.
    let limit = Limit::default();
    let passes = Cell::new(0);
    let mut stage = Stage::open(|ui| {
        passes.set(passes.get() + 1);
        limit.show(ui, |group| {
            group.start_buttons(|ui| {
                limit.button(ui, "Paste");
                if limit.presses.borrow().len() == 1 {
                    limit.button(ui, "Paste as a number");
                }
            })
        });
    });
    let at = stage.part("Paste.control").center();
    stage.press_down(at);
    let before = passes.get();
    stage.frame(0.0, vec![button(at, false)]);
    assert_eq!(passes.get(), before + 2);
    assert_eq!(limit.presses.borrow().as_slice(), ["Paste"]);
    let (paste, input) = (
        stage.part("Paste as a number.control"),
        stage.part("input.control"),
    );
    assert!(
        input.left() >= paste.right() + 8.0 - 0.5,
        "{input} behind {paste}"
    );
}

#[test]
fn tab_goes_through_it_as_one_sees_it() {
    let limit = Limit::default();
    let mut stage = Stage::open(|ui| {
        limit.button(ui, "Before");
        limit.show(ui, |group| {
            let group = group.start_buttons(|ui| {
                limit.button(ui, "Paste");
                limit.button(ui, "Clear");
            });
            group.end_buttons(|ui| {
                limit.button(ui, "Undo");
                limit.button(ui, "Reset");
            })
        });
        limit.button(ui, "Behind");
    });
    let order = ["Before", "Paste", "Clear", "input", "Undo", "Reset", "Behind"];
    let order = order.map(|name| Some(format!("{name}.control")));
    let mut seen = Vec::new();
    for _ in 0..order.len() {
        // One frame for each key, and none behind it.
        stage.frame(0.0, vec![key_event(Key::Tab, true, false)]);
        seen.push(stage.focus());
    }
    assert_eq!(seen, order);
    let mut back = vec![stage.focus()];
    for _ in 1..order.len() {
        stage.frame(0.0, vec![tab_back()]);
        // egui brings the focus back in the next frame.
        stage.frame(0.0, Vec::new());
        back.push(stage.focus());
    }
    back.reverse();
    assert_eq!(back, order);

    let read = stage.read().into_iter().map(|(_, name)| name);
    let read: Vec<_> = read.collect();
    let wanted = [
        "Before",
        "Paste",
        "Clear",
        "Daily limit",
        "Undo",
        "Reset",
        "Behind",
    ];
    assert_eq!(read, wanted, "a screen reader goes the same way");

    limit.disabled.set(true);
    stage.rest();
    stage.ctx.memory_mut(|memory| memory.stop_text_input());
    let mut seen = Vec::new();
    for _ in 0..2 {
        stage.frame(0.0, vec![key_event(Key::Tab, true, false)]);
        seen.push(stage.focus());
    }
    assert_eq!(seen, [order[0].clone(), order[6].clone()]);
}

#[test]
fn tab_into_a_group_that_becomes_disabled_goes_on_behind_it() {
    let limit = Limit::default();
    let mut stage = Stage::open(|ui| {
        limit.button(ui, "Before");
        limit.full(ui);
        limit.button(ui, "Behind");
    });
    stage.key(Key::Tab);
    assert_eq!(stage.focus().as_deref(), Some("Before.control"));
    limit.disabled.set(true);
    stage.frame(0.0, vec![key_event(Key::Tab, true, false)]);
    assert_eq!(stage.focus().as_deref(), Some("Behind.control"));
}

/// The points of a group that belong to no control: a text, an icon, the padding and a gap.
fn free_points(stage: &Stage<'_>) -> [egui::Pos2; 5] {
    let frame = stage.part("frame");
    [
        stage.part("startText").center(),
        stage.part("endText").center(),
        stage.part("endIcon").center(),
        frame.left_center() + vec2(2.0, 0.0),
        stage.part("endText").left_center() - vec2(4.0, 0.0),
    ]
}

#[test]
fn a_press_on_its_free_room_gives_the_input_the_focus() {
    for read_only in [false, true] {
        let limit = Limit::default();
        limit.read_only.set(read_only);
        let mut stage = Stage::open(|ui| limit.full(ui));
        for at in free_points(&stage) {
            stage.ctx.memory_mut(|memory| memory.stop_text_input());
            stage.rest();
            stage.point(at);
            stage.frame(0.0, vec![button(at, true)]);
            stage.frame(0.0, vec![button(at, false)]);
            stage.frame(0.0, Vec::new());
            assert_eq!(stage.focus().as_deref(), Some("input.control"), "at {at}");
            assert_eq!(frame(&stage).line.width, 2.0);
        }
        // Down and up in one slow frame.
        stage.ctx.memory_mut(|memory| memory.stop_text_input());
        stage.rest();
        let at = stage.part("endText").center();
        stage.frame(
            0.0,
            vec![Event::PointerMoved(at), button(at, true), button(at, false)],
        );
        stage.frame(0.0, Vec::new());
        assert_eq!(stage.focus().as_deref(), Some("input.control"));
        assert!(limit.take_presses().is_empty());
    }
}

#[test]
fn a_press_on_its_free_room_leaves_the_caret_where_it_was_and_selects_nothing() {
    let limit = Limit::default();
    let mut stage = Stage::open(|ui| limit.full(ui));
    stage.key(Key::Tab);
    stage.key(Key::Tab);
    stage.key(Key::Home);
    stage.key(Key::ArrowRight);
    let at = stage.part("endText").center();
    stage.click(at);
    stage.frame(0.0, vec![Event::Text("1".to_owned())]);
    assert_eq!(limit.value.borrow().as_str(), "215.00");

    // Without the focus in between it is the same.
    stage.key(Key::Tab);
    assert_eq!(stage.focus().as_deref(), Some("Reset.control"));
    stage.click(at);
    stage.frame(0.0, vec![Event::Text("7".to_owned())]);
    assert_eq!(limit.value.borrow().as_str(), "2175.00");

    let to_the_start = Event::Key {
        key: Key::Home,
        physical_key: None,
        pressed: true,
        repeat: false,
        modifiers: egui::Modifiers::SHIFT,
    };
    stage.frame(0.0, vec![to_the_start]);
    stage.click(at);
    stage.frame(0.0, vec![Event::Text("9".to_owned())]);
    assert_eq!(
        limit.value.borrow().as_str(),
        "92175.00",
        "nothing was selected any more"
    );
}

#[test]
fn the_input_does_not_lose_the_focus_for_a_moment_when_its_group_is_pressed() {
    let limit = Limit::default();
    let mut stage = Stage::open(|ui| limit.full(ui));
    stage.click(stage.part("input.control").center());
    assert_eq!(stage.focus().as_deref(), Some("input.control"));
    let before = limit.losses.get();
    for at in free_points(&stage) {
        stage.frame(0.0, vec![Event::PointerMoved(at)]);
        for events in [
            vec![button(at, true)],
            vec![],
            vec![button(at, false)],
            vec![],
            vec![button(at, true), button(at, false)],
            vec![],
        ] {
            stage.frame(20.0, events);
            assert_eq!(stage.focus().as_deref(), Some("input.control"), "at {at}");
        }
    }
    assert_eq!(limit.losses.get(), before);
    // Beside the group it does.
    stage.click(pos2(400.0, 400.0));
    assert_eq!(stage.focus(), None);
    assert!(limit.losses.get() > before);
}

#[test]
fn a_press_that_leaves_the_group_gives_no_focus() {
    let limit = Limit::default();
    let mut stage = Stage::open(|ui| limit.full(ui));
    stage.press_down(stage.part("endText").center());
    stage.point(pos2(400.0, 400.0));
    stage.let_go(pos2(400.0, 400.0));
    stage.rest();
    assert_eq!(stage.focus(), None);
}

#[test]
fn a_press_on_a_disabled_group_does_nothing() {
    let limit = Limit::default();
    limit.disabled.set(true);
    let mut stage = Stage::open(|ui| limit.full(ui));
    for at in free_points(&stage) {
        stage.click(at);
        assert_eq!(stage.focus(), None, "at {at}");
    }
    stage.frame(0.0, vec![Event::Text("1".to_owned())]);
    assert_eq!(limit.value.borrow().as_str(), "25.00");
    assert_eq!(limit.losses.get(), 0);
}

#[test]
fn the_hover_line_shows_wherever_the_pointer_is_in_the_frame() {
    let limit = Limit::default();
    let mut stage = Stage::open(|ui| limit.full(ui));
    let reset = stage.part("Reset.control");
    let at_rest = stage.fill_of(reset).fill;
    let mut points = free_points(&stage).to_vec();
    points.extend([stage.part("input.control").center(), reset.center()]);
    for at in points {
        stage.point(at);
        stage.wait(200.0);
        assert_eq!(frame(&stage).line.color, color32(LIGHT.border_strong), "at {at}");
    }
    assert_ne!(
        stage.fill_of(reset).fill,
        at_rest,
        "the Button shows its own look too"
    );
    stage.point(pos2(400.0, 300.0));
    stage.wait(200.0);
    assert_eq!(frame(&stage).line.color, color32(LIGHT.border));
    limit.disabled.set(true);
    stage.point(stage.part("endText").center());
    stage.wait(200.0);
    let half = color32(LIGHT.border).gamma_multiply(Opacity::BASE.disabled);
    assert_eq!(frame(&stage).line.color, half);
}

#[test]
fn what_a_field_says_reaches_the_input_alone_and_the_frame_moves_as_a_whole() {
    let limit = Limit::default();
    let error = Cell::new(false);
    let mut stage = Stage::open(|ui| {
        let mut field = Field::new("Amount").description("Sessions stop at this amount.");
        field = field.required(true);
        if error.get() {
            field = field.error("Enter an amount of 0 or more.");
        }
        field.show(ui, |ui| limit.full(ui));
    });
    error.set(true);
    stage.frame(0.0, Vec::new());
    let input = stage.node(Role::TextInput);
    assert_eq!(input.label(), Some("Amount"));
    assert_eq!(
        input.description(),
        Some("$ per day Enter an amount of 0 or more.")
    );
    assert_eq!(input.invalid(), Some(Invalid::True));
    assert!(input.is_required());
    for button in stage.nodes(Role::Button) {
        assert_eq!((button.description(), button.invalid()), (None, None));
        assert!(!button.is_required());
    }
    let lefts = |stage: &Stage<'_>| {
        let texts = stage.some_texts().into_iter();
        let in_the_group = ["$", "25.00", "per day", "Paste", "Reset"];
        let mut lefts: Vec<_> = texts
            .filter(|text| in_the_group.contains(&text.text.as_str()))
            .map(|text| text.rect.left())
            .collect();
        lefts.push(frame(stage).rect.left());
        lefts
    };
    let before = lefts(&stage);
    assert_eq!(before.len(), 6);
    stage.frame(75.0, Vec::new());
    for (now, before) in lefts(&stage).into_iter().zip(&before) {
        assert_near(now, before - 6.0, 0.05);
    }
    stage.wait(500.0);
    assert_eq!(lefts(&stage), before);
    assert_eq!(frame(&stage).line.color, color32(LIGHT.destructive_outline));
}

/// The places of the parts in a group that is `width` wide.
fn places(
    width: f32,
    options: impl Fn(InputGroup<'static>) -> InputGroup<'static> + 'static,
) -> Stage<'static> {
    Stage::open(move |ui| {
        let place = Rect::from_min_size(ui.max_rect().min, vec2(width, 100.0));
        ui.scope_builder(UiBuilder::new().max_rect(place), |ui| {
            options(InputGroup::new()).show(ui, |ui| {
                let mut value = "25.00".to_owned();
                use_as(ui, "input", |ui| {
                    Input::new(&mut value).label("Daily limit").show(ui)
                });
            });
        });
    })
}

#[test]
fn its_texts_take_at_most_half_of_the_room_and_the_one_at_the_start_first() {
    let long = "per day, for this project only";
    // 300 less the paddings and the two gaps.
    let room = 300.0 - 32.0 - 16.0;
    let stage = places(300.0, move |group| group.start("$").end(long));
    let [start, end, input] = ["startText", "endText", "input.control"].map(|name| stage.part(name));
    assert_near(input.width(), room / 2.0, 0.5);
    assert_near(start.width() + end.width(), room / 2.0, 0.5);
    let texts = stage.some_texts();
    let text = |text: &str| texts.iter().find(|seen| seen.text == text);
    assert_eq!(text("$").map(|seen| seen.is_cut), Some(false));
    assert_eq!(text(long).map(|seen| seen.is_cut), Some(true));
    let description = stage.node(Role::TextInput).description().map(str::to_owned);
    assert_eq!(
        description,
        Some(format!("$ {long}")),
        "a screen reader gets all of it"
    );

    // Where both are too long, the one at the end gets nothing.
    let stage = places(300.0, move |group| group.start(long).end(long));
    assert_near(stage.part("startText").width(), room / 2.0, 0.5);
    assert_near(stage.part("endText").width(), 0.0, 0.5);
    assert_near(stage.part("input.control").width(), room / 2.0, 0.5);

    // A short one takes no more than it needs.
    let stage = places(600.0, |group| group.end("per day"));
    let natural = stage.part("endText").width();
    let wide = places(1000.0, |group| group.end("per day"));
    assert_eq!(wide.part("endText").width(), natural);
}

#[test]
fn a_text_with_a_line_end_stays_on_one_line_and_a_very_narrow_group_stays_in_its_place() {
    let stage = places(300.0, |group| group.end("per\nday"));
    assert_eq!(stage.part("frame").height(), 40.0);
    assert!(stage.part("endText").height() <= 20.0);
    for width in [0.0, 20.0, 60.0] {
        let stage = places(width, |group| {
            let group = group.start("$").end("per day").start_icon(Icon::Search);
            group.end_buttons(|ui| {
                Button::new("Reset").size(ButtonSize::Sm).show(ui);
            })
        });
        assert_eq!(stage.part("frame").width(), width);
        assert!(stage.part("input.control").width() >= 0.0);
    }
}

#[test]
fn where_the_parent_sets_no_limit_it_is_208_wide() {
    let limit = Limit::default();
    let stage = Stage::open(|ui| {
        egui::ScrollArea::horizontal().show(ui, |ui| {
            ui.set_max_width(f32::INFINITY);
            limit.show(ui, |group| group.end("per day"));
        });
    });
    assert_eq!(stage.part("frame").width(), 208.0);
}

#[test]
fn what_comes_and_goes_beside_the_input_leaves_its_focus_and_its_text_alone() {
    let has_more = Cell::new(false);
    let value = RefCell::new("25.00".to_owned());
    let mut stage = Stage::open(|ui| {
        let mut group = InputGroup::new().end("per day");
        if has_more.get() {
            group = group.start("$").start_icon(Icon::Search).start_buttons(|ui| {
                Button::new("Paste").size(ButtonSize::Sm).show(ui);
            });
        }
        // Without an id of the application.
        group.show(ui, |ui| {
            use_as(ui, "input", |ui| {
                Input::new(&mut value.borrow_mut()).label("Daily limit").show(ui)
            });
        });
        // What stands behind the group keeps its id too.
        use_as(ui, "other", |ui| {
            Input::new(&mut String::new()).label("Other").show(ui)
        });
    });
    for name in ["input.control", "other.control"] {
        stage.click(stage.part(name).center());
        let focused = stage.focused();
        for has in [true, false] {
            has_more.set(has);
            stage.frame(0.0, Vec::new());
            assert_eq!(stage.focused(), focused);
            assert_eq!(stage.focus().as_deref(), Some(name));
        }
    }
}

#[test]
fn an_error_stays_with_its_input_when_a_list_gets_another_order() {
    let order = RefCell::new(vec!["one", "two"]);
    let mut stage = Stage::open(|ui| {
        for name in order.borrow().iter() {
            InputGroup::new().end(*name).show(ui, |ui| {
                let mut value = (*name).to_owned();
                Input::new(&mut value)
                    .label(*name)
                    .invalid(*name == "one")
                    .id(Id::unique(name))
                    .show(ui);
            });
        }
    });
    order.borrow_mut().reverse();
    let frames = |stage: &Stage<'_>| -> Vec<_> {
        let rects = stage.rects().into_iter();
        let frames = rects.filter(|seen| seen.rect.width() > 500.0 && seen.line.width == 1.0);
        frames.map(|seen| (seen.rect.left(), seen.line.color)).collect()
    };
    let (border, wrong) = (color32(LIGHT.border), color32(LIGHT.destructive_outline));
    stage.frame(0.0, Vec::new());
    for ms in [0.0, 75.0, 75.0] {
        stage.frame(ms, Vec::new());
        assert_eq!(
            frames(&stage),
            [(100.0, border), (100.0, wrong)],
            "nothing moves or fades"
        );
    }
}

#[test]
fn a_value_that_its_button_sets_is_shown_without_an_event() {
    let limit = Limit::default();
    let mut stage = Stage::open(|ui| {
        limit.show(ui, |group| {
            let group = group.start_buttons(|ui| limit.button(ui, "Paste"));
            group.end_buttons(|ui| limit.button(ui, "Reset"))
        });
        if !limit.take_presses().is_empty() {
            "10.00".clone_into(&mut limit.value.borrow_mut());
        }
    });
    for name in ["Paste", "Reset"] {
        "25.00".clone_into(&mut limit.value.borrow_mut());
        stage.rest();
        stage.wait(300.0);
        assert!(stage.is_at_rest());
        stage.frame(0.0, vec![click_of_a_screen_reader(Id::unique(name))]);
        assert!(!stage.is_at_rest(), "the new value has to be drawn");
        stage.frame(0.0, Vec::new());
        assert_eq!(stage.node(Role::TextInput).value(), Some("10.00"));
    }
    assert!(limit.events.borrow().is_empty());
}

#[test]
fn an_icon_of_the_application_gets_its_place_and_its_colour() {
    let seen = Cell::new(None);
    let stage = Stage::with(
        &Theme {
            mode: Mode::Dark,
            ..Theme::default()
        },
        |ui| {
            let limit = Limit::default();
            let group = InputGroup::new().start_icon(|_: &mut Ui, place: Rect, color: Color32| {
                seen.set(Some((place, color)));
            });
            group.show(ui, |ui| {
                Input::new(&mut limit.value.borrow_mut())
                    .label("Daily limit")
                    .show(ui);
            });
        },
    );
    let color = color32(Colors::DARK.muted_foreground);
    assert_eq!(seen.get(), Some((stage.part("startIcon"), color)));
}

#[test]
fn a_press_on_a_button_that_is_disabled_alone_does_nothing() {
    let limit = Limit::default();
    let mut stage = Stage::open(|ui| {
        limit.show(ui, |group| {
            group.end_buttons(|ui| {
                let reset = Button::new("Reset").size(ButtonSize::Sm).disabled(true);
                use_as(ui, "Reset", |ui| reset.show(ui));
            })
        });
    });
    stage.click(stage.part("Reset.control").center());
    assert_eq!(stage.focus(), None);
}

#[test]
fn where_egui_draws_once_it_is_right_in_the_next_frame_and_no_disabled_button_fires() {
    let limit = Limit::default();
    limit.disabled.set(true);
    let is_there = Cell::new(false);
    let mut stage = Stage::open(|ui| {
        if is_there.get() {
            limit.full(ui);
        }
    });
    stage.draws_at_most(1);
    is_there.set(true);
    stage.frame(0.0, both());
    assert!(!stage.is_at_rest(), "it asks for the next frame");
    stage.frame(0.0, Vec::new());
    assert!(limit.take_presses().is_empty());
    let (paste, input) = (stage.part("Paste.control"), stage.part("input.control"));
    assert!(paste.right() < input.left());
    let half = color32(LIGHT.border).gamma_multiply(Opacity::BASE.disabled);
    assert_eq!(frame(&stage).line.color, half);
}

#[test]
fn what_is_typed_and_pressed_in_one_slow_frame_is_all_told_once() {
    // On the free room, and with each Button by a screen reader.
    for name in ["", "Paste", "Reset"] {
        let limit = Limit::default();
        let mut stage = Stage::open(|ui| limit.full(ui));
        stage.click(stage.part("input.control").center());
        stage.key(Key::End);
        let at = stage.part("endText").center();
        stage.point(at);
        let typed = |text: &str| Event::Text(text.to_owned());
        let mut events = vec![typed("1"), typed("2")];
        if name.is_empty() {
            events.extend([button(at, true), button(at, false)]);
        } else {
            events.push(click_of_a_screen_reader(Id::unique(name)));
        }
        stage.frame(0.0, events);
        stage.rest();
        let changes = ["25.001", "25.0012"].map(|value| InputEvent::ValueChange(value.to_owned()));
        assert_eq!(limit.events.take(), changes, "{name}");
        let (pressed, focused) = if name.is_empty() {
            (vec![], "input")
        } else {
            (vec![name], name)
        };
        assert_eq!(limit.take_presses(), pressed);
        assert_eq!(stage.focus(), Some(format!("{focused}.control")));
        assert_eq!(limit.losses.get() > 0, !name.is_empty(), "{name}");
    }
}

#[test]
fn a_pointer_that_holds_something_else_shows_no_hover() {
    let limit = Limit::default();
    let mut stage = Stage::open(|ui| {
        limit.full(ui);
        limit.button(ui, "Behind");
    });
    stage.press_down(stage.part("Behind.control").center());
    stage.point(stage.part("endText").center());
    stage.wait(200.0);
    assert_eq!(frame(&stage).line.color, color32(LIGHT.border));
    stage.let_go(stage.part("endText").center());
    stage.wait(200.0);
    assert_eq!(frame(&stage).line.color, color32(LIGHT.border_strong));
    // One that has pressed a Button of the group is still in it.
    stage.press_down(stage.part("Reset.control").center());
    stage.wait(200.0);
    assert_eq!(frame(&stage).line.color, color32(LIGHT.border_strong));
}

/// Buttons of a group that is `width` wide, by their names, those before the Input first.
fn with_buttons(width: f32, start: &'static [&'static str], end: &'static [&'static str]) -> Stage<'static> {
    places(width, move |group| {
        let draw = |names: &'static [&'static str]| {
            move |ui: &mut Ui| {
                for name in names {
                    let mut button = Button::new(*name).size(ButtonSize::Sm);
                    if *name == "Eye" {
                        button = button.size(ButtonSize::IconSm).icon(Icon::Eye);
                    }
                    use_as(ui, name, |ui| button.show(ui));
                }
            }
        };
        let group = if start.is_empty() {
            group
        } else {
            group.start_buttons(draw(start))
        };
        group.end_buttons(draw(end))
    })
}

fn width_of(stage: &Stage<'_>, name: &str) -> f32 {
    stage.part(&format!("{name}.control")).width()
}

/// The names whose text ends with an ellipsis.
fn cut_names(stage: &Stage<'_>) -> Vec<String> {
    let texts = stage.some_texts().into_iter();
    texts.filter(|text| text.is_cut).map(|text| text.text).collect()
}

#[test]
fn buttons_without_room_get_narrower_the_widest_first() {
    let (long, short) = ("Copy the whole key", "Reset");
    let wide = with_buttons(600.0, &[], &["Eye", "Copy the whole key", "Reset"]);
    let natural = ["Eye", long, short].map(|name| width_of(&wide, name));
    assert!(cut_names(&wide).is_empty());

    // The Buttons have two thirds of what the paddings and the gaps leave, and the widest gives the rest.
    let stage = with_buttons(280.0, &[], &["Eye", "Copy the whole key", "Reset"]);
    let room = 280.0 - 16.0 - 8.0 - 2.0 * 4.0 - 4.0;
    assert_eq!(cut_names(&stage), [long]);
    assert_eq!(
        [width_of(&stage, "Eye"), width_of(&stage, short)],
        [natural[0], natural[2]]
    );
    assert_near(stage.part("input.control").width(), room / 3.0, 0.1);
    assert_near(
        width_of(&stage, long),
        room * 2.0 / 3.0 - natural[0] - natural[2],
        0.1,
    );
    let last = stage.part(&format!("{short}.control"));
    assert_near(stage.part("frame").right() - last.right(), 4.0, 0.1);
    let mut names: Vec<_> = stage.nodes(Role::Button);
    names.retain(|node| node.label() == Some(long));
    assert_eq!(names.len(), 1, "a screen reader gets all of it");

    // On both sides of the Input, and where one alone is not enough, both are equally wide.
    let stage = with_buttons(210.0, &["Paste from elsewhere"], &["Copy the whole key"]);
    let [one, two] = ["Paste from elsewhere", long].map(|name| width_of(&stage, name));
    assert_near(one, two, 0.1);
    assert_eq!(cut_names(&stage).len(), 2);
    let room = 210.0 - 2.0 * (4.0 + 8.0);
    assert_near(one + two, room * 2.0 / 3.0, 0.1);
    assert_near(stage.part("input.control").width(), room / 3.0, 0.1);
}

#[test]
fn a_button_that_gets_narrower_is_right_from_the_first_frame_on_and_goes_back() {
    let (width, is_there) = (Cell::new(240.0), Cell::new(false));
    let mut stage = Stage::open(|ui| {
        if !is_there.get() {
            return;
        }
        let place = Rect::from_min_size(ui.max_rect().min, vec2(width.get(), 100.0));
        ui.scope_builder(UiBuilder::new().max_rect(place), |ui| {
            let group = InputGroup::new().start_buttons(|ui| {
                let button = Button::new("Copy the whole key and more").size(ButtonSize::Sm);
                use_as(ui, "copy", |ui| button.show(ui));
            });
            group.show(ui, |ui| {
                use_as(ui, "input", |ui| {
                    Input::new(&mut "25.00".to_owned()).label("Key").show(ui)
                });
            });
        });
    });
    is_there.set(true);
    let mut widths = Vec::new();
    for next in [150.0, 151.3, 120.0, 600.0, 150.0] {
        width.set(next);
        stage.frame(0.0, Vec::new());
        let copy = stage.part("copy.control");
        assert!(stage.seen("copy.control").is_some(), "{next}: it is seen at once");
        let input = stage.part("input.control");
        assert_near(input.left() - copy.right(), 8.0, 0.1);
        let least = (next - 4.0 - 8.0 - 16.0) / 3.0;
        assert!(input.width() >= least - 0.1, "{next}: {input}");
        assert_near(stage.part("frame").width(), next, 0.05);
        widths.push(copy.width());
    }
    assert!(widths[1] > widths[0] && widths[2] < widths[0] && widths[3] > widths[1]);
    assert_near(widths[4], widths[0], 0.1);
    stage.wait(300.0);
    assert!(stage.is_at_rest());
}

#[test]
fn nothing_of_a_group_is_seen_or_pressed_outside_of_its_frame_also_when_doubled() {
    for zoom in [1.0, 2.0] {
        for width in [30.0, 90.0, 140.0, 200.0] {
            let mut stage = with_buttons(width, &["Paste"], &["Eye", "Reset everything"]);
            stage.ctx.set_zoom_factor(zoom);
            stage.rest();
            stage.wait(200.0);
            let frame = stage.part("frame").expand(0.1);
            assert_near(frame.width(), width + 0.2, 0.01);
            for seen in stage.rects() {
                let seen = seen.rect.intersect(seen.clip);
                assert!(
                    !seen.is_positive() || frame.contains_rect(seen),
                    "{zoom} {width}: {seen}"
                );
            }
            for text in stage.some_texts() {
                let shown = text.shown;
                assert!(
                    !shown.is_positive() || frame.contains_rect(shown),
                    "{zoom} {width}: {shown}"
                );
            }
            for name in ["Paste.control", "Eye.control", "Reset everything.control"] {
                let seen = stage.seen(name);
                assert!(
                    seen.is_none_or(|seen| frame.contains_rect(seen)),
                    "{zoom} {width}: {name}"
                );
            }
        }
    }
}

#[test]
fn the_input_keeps_a_sixth_of_the_room_beside_buttons_icons_and_texts_that_want_all() {
    let long = "per day, for this project only and in no other one";
    for width in [260.0, 320.0, 480.0] {
        let stage = places(width, move |group| {
            let group = group.start(long).end(long);
            let group = group.start_icon(Icon::Search).end_icon(Icon::Info);
            group.end_buttons(|ui| {
                for name in ["Replace the whole key", "Bring back the last one of this project"] {
                    Button::new(name).size(ButtonSize::Sm).show(ui);
                }
            })
        });
        // The paddings, the icons, and the gaps: at the start one, at the end three, and one on each side of the Input.
        let room = width - (16.0 + 4.0) - 2.0 * 16.0 - (8.0 + 3.0 * 4.0) - 2.0 * 8.0;
        let input = stage.part("input.control");
        assert_near(input.width(), room / 6.0, 0.2);
        let texts = ["startText", "endText"].map(|name| stage.part(name).width());
        assert_near(texts[0] + texts[1], room / 6.0, 0.2);
        // It stays where it stands for whoever reads or goes with Tab.
        let read: Vec<_> = stage.read().into_iter().map(|(_, name)| name).collect();
        assert_eq!(read[0], "Daily limit");
        assert_eq!(read.len(), 3);
    }
}

#[test]
fn a_press_on_the_free_room_counts_when_it_ends_there_or_on_the_input() {
    let limit = Limit::default();
    let mut stage = Stage::open(|ui| limit.full(ui));
    let frame = stage.part("frame");
    let [text, icon, reset, input] =
        ["endText", "endIcon", "Reset.control", "input.control"].map(|name| stage.part(name));
    let gap = text.left_center() - vec2(4.0, 0.0);
    let edge = frame.left_center() + vec2(2.0, 0.0);
    let ways = [
        // The texts, the icons, the paddings and the gaps are one piece.
        (gap, frame.left_center() + vec2(3.0, 0.0), true),
        (text.center(), text.left_center() + vec2(1.0, 0.0), true),
        (edge, edge - vec2(4.0, 0.0), false),
        (text.left_center() + vec2(1.0, 0.0), gap, true),
        (icon.center(), text.center(), true),
        (stage.part("startText").center(), icon.center(), true),
        (text.center(), reset.center(), false),
        (text.center(), frame.right_center() + vec2(3.0, 0.0), false),
        (gap, reset.center(), false),
        (gap, input.center(), true),
        (text.center(), input.left_center() + vec2(1.0, 0.0), true),
        (icon.center(), input.center(), true),
        (reset.center(), gap, false),
    ];
    for (from, to, counts) in ways {
        for is_slow in [false, true] {
            stage.ctx.memory_mut(|memory| memory.stop_text_input());
            stage.rest();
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
            let is_focused = stage.focus().as_deref() == Some("input.control");
            assert_eq!(is_focused, counts, "from {from} to {to}, slow: {is_slow}");
        }
    }
    assert!(limit.take_presses().is_empty());
}

#[test]
fn a_button_that_another_one_replaces_while_it_is_held_does_nothing() {
    // The Buttons have no id of the application, so the second one gets the id of the first.
    for at_the_start in [true, false] {
        let names = RefCell::new(vec!["Save", "Wipe"]);
        let presses = RefCell::new(Vec::new());
        let mut stage = Stage::open(|ui| {
            let buttons = |ui: &mut Ui| {
                for name in names.borrow().iter() {
                    let button = Button::new(*name).size(ButtonSize::Sm);
                    if use_as(ui, name, |ui| button.show(ui)).pressed() {
                        presses.borrow_mut().push(*name);
                    }
                }
            };
            let group = InputGroup::new();
            let group = if at_the_start {
                group.start_buttons(buttons)
            } else {
                group.end_buttons(buttons)
            };
            group.show(ui, |ui| {
                Input::new(&mut String::new()).label("Key").show(ui);
            });
        });
        let at = stage.part("Save.control").left_center() + vec2(6.0, 0.0);
        let held = |stage: &mut Stage<'_>| {
            stage.point(at);
            stage.frame(20.0, vec![button(at, true)]);
            stage.frame(20.0, Vec::new());
        };
        held(&mut stage);
        stage.frame(20.0, vec![button(at, false)]);
        assert_eq!(presses.take(), ["Save"], "it is the one that was held");

        for is_at_once in [false, true] {
            *names.borrow_mut() = vec!["Save", "Wipe"];
            stage.rest();
            held(&mut stage);
            *names.borrow_mut() = vec!["Wipe"];
            if !is_at_once {
                stage.rest();
            }
            let at = if at_the_start {
                at
            } else {
                stage.part("Wipe.control").center()
            };
            stage.frame(20.0, vec![Event::PointerMoved(at), button(at, false)]);
            stage.rest();
            assert!(presses.take().is_empty(), "at once: {is_at_once}");
        }
        // The next press is one of its own.
        let at = stage.part("Wipe.control").center();
        stage.click(at);
        assert_eq!(presses.take(), ["Wipe"]);
    }
}

#[test]
fn a_button_that_moves_away_while_it_is_held_does_nothing() {
    let has_more = Cell::new(false);
    let presses = Cell::new(0);
    let mut stage = Stage::open(|ui| {
        let group = InputGroup::new().end_buttons(|ui| {
            let save = Button::new("Save").size(ButtonSize::Sm).id(Id::unique("save"));
            let answer = use_as(ui, "save", |ui| save.show(ui));
            presses.set(presses.get() + u32::from(answer.pressed()));
            if has_more.get() {
                let more = Button::new("More of it")
                    .size(ButtonSize::Sm)
                    .id(Id::unique("more"));
                let answer = more.show(ui);
                presses.set(presses.get() + 100 * u32::from(answer.pressed()));
            }
        });
        group.show(ui, |ui| {
            Input::new(&mut String::new()).label("Key").show(ui);
        });
    });
    let at = stage.part("save.control").center();
    stage.press_down(at);
    has_more.set(true);
    stage.frame(20.0, Vec::new());
    assert!(!stage.part("save.control").contains(at));
    stage.frame(20.0, vec![button(at, false)]);
    stage.rest();
    assert_eq!(presses.get(), 0);
}

/// Shift and a key that moves the caret.
fn selecting(key: Key) -> Event {
    Event::Key {
        key,
        physical_key: None,
        pressed: true,
        repeat: false,
        modifiers: egui::Modifiers::SHIFT,
    }
}

#[test]
fn a_press_on_its_free_room_comes_in_its_turn_among_the_keys_of_a_slow_frame() {
    let typed = |text: &str| Event::Text(text.to_owned());
    let composed = |text: &str| {
        Event::Ime(ImeEvent::Preedit {
            text: text.to_owned(),
            active_range_chars: None,
        })
    };
    let commits = |text: &str| Event::Ime(ImeEvent::Commit(text.to_owned()));
    // The text at the start, what comes before the frame, what comes in it before and behind the press, and every
    // text that the application gets.
    let all = || vec![key_event(Key::End, true, false), selecting(Key::Home)];
    let cases = [
        // What was selected is replaced.
        ("ABC", all(), vec![typed("x")], vec![], vec!["x"]),
        // The press has ended the selection, and the caret stands at its end.
        ("ABC", all(), vec![], vec![typed("x")], vec!["xABC"]),
        ("ABC", all(), vec![typed("x")], vec![typed("y")], vec!["x", "xy"]),
        ("ABC", vec![], all(), vec![typed("x")], vec!["xABC"]),
        ("ABC", vec![], all(), vec![], vec![]),
        // The word of an input method.
        (
            "",
            vec![composed("ni")],
            vec![commits("に")],
            vec![],
            vec!["ni", "に"],
        ),
        (
            "",
            vec![],
            vec![composed("ni"), commits("に")],
            vec![],
            vec!["ni", "に"],
        ),
        // The press has ended it, so its letters stay as they are.
        ("", vec![composed("ni")], vec![], vec![commits("に")], vec!["ni"]),
        (
            "",
            vec![composed("ni")],
            vec![],
            vec![typed("x")],
            vec!["ni", "nix"],
        ),
    ];
    for passes in [2, 1] {
        for (index, (start, first, before, behind, wanted)) in cases.iter().enumerate() {
            let limit = Limit::default();
            (*start).clone_into(&mut limit.value.borrow_mut());
            let mut stage = Stage::open(|ui| limit.full(ui));
            stage.draws_at_most(passes);
            stage.ctx.memory_mut(|memory| memory.request_focus(Limit::id()));
            stage.rest();
            for event in first {
                stage.frame(10.0, vec![event.clone()]);
            }
            let at = stage.part("endText").center();
            stage.point(at);
            let mut events = before.clone();
            events.extend([button(at, true), button(at, false)]);
            events.extend(behind.iter().cloned());
            stage.frame(10.0, events);
            stage.rest();
            let changes: Vec<_> = wanted.iter().map(|text| (*text).to_owned()).collect();
            let changes: Vec<_> = changes.into_iter().map(InputEvent::ValueChange).collect();
            assert_eq!(limit.events.take(), changes, "case {index}, {passes} passes");
            assert_eq!(stage.focus().as_deref(), Some("input.control"));
            // Nothing is selected any more.
            let before = limit.value.borrow().chars().count();
            stage.frame(10.0, vec![typed("7")]);
            assert_eq!(limit.value.borrow().chars().count(), before + 1, "case {index}");
        }
    }
}

#[test]
fn a_press_on_its_free_room_selects_nothing_in_a_text_that_is_only_read() {
    let limit = Limit::default();
    limit.read_only.set(true);
    let mut stage = Stage::open(|ui| limit.full(ui));
    stage.key(Key::Tab);
    stage.key(Key::Tab);
    let copies = |stage: &mut Stage<'_>, wanted: Option<&str>| {
        stage.frame(10.0, vec![Event::Copy]);
        assert_eq!(stage.copied(), wanted);
    };
    let at = stage.part("endText").center();
    stage.point(at);
    let keys = [key_event(Key::End, true, false), selecting(Key::Home)];
    let mut events = keys.to_vec();
    events.extend([button(at, true), button(at, false)]);
    stage.frame(10.0, events);
    copies(&mut stage, None);
    stage.frame(10.0, keys.to_vec());
    copies(&mut stage, Some("25.00"));
}

#[test]
fn a_read_only_input_ends_the_selection_at_the_press_and_not_after_later_keys() {
    for passes in [1, 2] {
        let limit = Limit::default();
        limit.read_only.set(true);
        let mut stage = Stage::open(|ui| limit.full(ui));
        stage.draws_at_most(passes);
        stage.ctx.memory_mut(|memory| memory.request_focus(Limit::id()));
        stage.rest();
        let at = stage.part("endText").center();
        stage.point(at);
        stage.frame(
            10.0,
            vec![
                key_event(Key::End, true, false),
                selecting(Key::Home),
                button(at, true),
                button(at, false),
                Event::Copy,
                selecting(Key::ArrowRight),
            ],
        );
        // What comes behind the press has a frame of its own.
        stage.rest();
        assert_eq!(stage.copied(), None, "the press ended the first selection");
        stage.frame(10.0, vec![Event::Copy]);
        assert_eq!(stage.copied(), Some("2"), "the next selection stays");
        assert!(limit.events.take().is_empty());
    }
}

#[test]
fn a_text_of_which_no_letter_fits_shows_the_ellipsis_alone() {
    let mut alone = 0;
    for width in 40..=130 {
        let width = width as f32;
        let stage = places(width, |group| group.end("per day"));
        // The paddings and the gap, and of the rest one half.
        let room = (width - 32.0 - 8.0) / 2.0;
        let texts = stage.some_texts();
        let text = texts.iter().find(|seen| seen.text == "per day");
        let Some(text) = text else {
            assert!(room <= 0.0, "{width}: nothing is seen");
            continue;
        };
        let letters: String = text.galley.rows[0].glyphs.iter().map(|glyph| glyph.chr).collect();
        assert!(
            letters == "per day" || letters.ends_with('…'),
            "{width}: {letters}"
        );
        if letters == "…" {
            alone += 1;
            let whole = text.galley.size().x;
            assert_near(text.shown.width(), whole.min(room), 0.5);
        }
    }
    assert!(alone > 5, "{alone}");
}
