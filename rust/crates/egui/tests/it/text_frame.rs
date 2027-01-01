//! `text_frame` and `InputGroupScope`, as an Input Group uses them: a frame around an Input with a Button on each
//! side.

use std::cell::Cell;
use std::time::Duration;

use egui::epaint::CornerRadiusF32;
use egui::{Color32, Id, Key, Rect, Stroke, Ui, UiBuilder, vec2};
use pickman_behavior::spring::Transition;
use pickman_egui::shared::look::{Movement, MovementUnit, Reduced, States, Timing};
use pickman_egui::shared::{
    FieldScope, InputGroupScope, TextFrameLook, TextFrameState, take_room, text_frame, use_as,
};
use pickman_egui::theme::color32;
use pickman_egui::{Button, ButtonSize, ButtonVariant, Checkbox, Icon, Input, Label, Switch, Toggle};
use pickman_tokens::{Colors, Cubic, Motion, Opacity};

use crate::stage::{Seen, Stage, assert_near, button};

const LIGHT: Colors = Colors::LIGHT;

const FADE: Movement = Movement {
    unit: MovementUnit::None,
    from: None,
    to: None,
    values: &[],
    at: &[],
    timing: Timing::Own(Transition::Timed {
        duration: Motion::BASE.duration_d160,
        curve: Motion::BASE.curve_standard,
    }),
    delay: Duration::ZERO,
    repeats: false,
    reduced: Reduced::Keep,
};

const SHAKE: Movement = Movement {
    unit: MovementUnit::Px,
    values: &[0.0, -6.0, 0.0],
    at: &[0.0, 0.5, 1.0],
    timing: Timing::Own(Transition::Timed {
        duration: Duration::from_millis(100),
        curve: Cubic::new(0.0, 0.0, 1.0, 1.0),
    }),
    reduced: Reduced::Jump,
    ..FADE
};

fn look(states: States) -> TextFrameLook {
    TextFrameLook {
        radius: 20.0.into(),
        line: if states.error {
            LIGHT.destructive_outline
        } else if states.focus {
            LIGHT.ring
        } else {
            LIGHT.border
        },
        line_width: if states.focus { 2.0 } else { 1.0 },
        line_motion: &FADE,
        ring: states.error.then_some(LIGHT.destructive_tint_hover),
        ring_width: 2.0,
        ring_gap: 0.0,
        ring_motion: &FADE,
        opacity: if states.disabled {
            Opacity::BASE.disabled
        } else {
            1.0
        },
        error_motion: &SHAKE,
    }
}

#[derive(Default)]
struct Limit {
    invalid: Cell<bool>,
    disabled: Cell<bool>,
    presses: Cell<u32>,
}

impl Limit {
    fn input() -> Id {
        Id::unique("limit")
    }

    /// The Input Group in short. The Input is 300 wide, and a Button stands on each side.
    fn show(&self, ui: &mut Ui) {
        let id = ui.next_auto_id();
        let rect = take_room(ui, vec2(500.0, 40.0));
        let group = InputGroupScope::new(None);
        let state = TextFrameState {
            id,
            rect,
            states: States::default(),
            look: &look,
        };
        text_frame(ui, state, |ui, states| {
            let place = |from: f32, to: f32| {
                let corner = rect.min + vec2(from, 0.0);
                UiBuilder::new().max_rect(Rect::from_min_max(corner, rect.min + vec2(to, 40.0)))
            };
            ui.scope_builder(place(100.0, 400.0), |ui| {
                group.show(ui, |ui| {
                    use_as(ui, "input", |ui| {
                        let mut value = "25.00".to_owned();
                        let input = Input::new(&mut value).label("Daily limit").id(Self::input());
                        input
                            .invalid(self.invalid.get())
                            .disabled(self.disabled.get())
                            .show(ui);
                    });
                });
            });
            if let Some(input) = group.said() {
                states.focus = input.focus;
                states.error = input.error;
                states.disabled = input.disabled;
            }
            // The Button has nothing of the Field but that everything is disabled.
            let beside = FieldScope {
                disabled: states.disabled,
                ..FieldScope::default()
            };
            ui.scope_builder(place(410.0, 500.0), |ui| {
                beside.show(ui, |ui| {
                    use_as(ui, "reset", |ui| {
                        let answer = Button::new("Reset").size(ButtonSize::Sm).show(ui);
                        self.presses.set(self.presses.get() + u32::from(answer.pressed()));
                    });
                });
            });
        });
    }
}

fn frame(stage: &Stage<'_>) -> Seen {
    let mut rects = stage.rects().into_iter();
    let frame = rects.find(|seen| seen.rect.width() == 500.0 && seen.line.width > 0.0);
    frame.unwrap_or_else(|| panic!("there is no frame"))
}

#[test]
fn the_focus_line_follows_the_input_alone_and_in_the_frame_of_the_press() {
    let limit = Limit::default();
    let mut stage = Stage::open(|ui| limit.show(ui));
    let at = stage.part("input.control").center();
    stage.point(at);
    assert_eq!(frame(&stage).line.width, 1.0);
    stage.frame(0.0, vec![button(at, true)]);
    assert_eq!(frame(&stage).line.width, 2.0);
    stage.frame(0.0, vec![button(at, false)]);
    stage.wait(200.0);
    assert_eq!(frame(&stage).line, Stroke::new(2.0, color32(LIGHT.ring)));
    stage.key(Key::Tab);
    assert_eq!(stage.focus().as_deref(), Some("reset.control"));
    assert_eq!(frame(&stage).line.width, 1.0);
}

#[test]
fn a_press_on_the_label_of_the_input_gives_it_the_caret() {
    let limit = Limit::default();
    let mut stage = Stage::open(|ui| {
        limit.show(ui);
        use_as(ui, "label", |ui| {
            Label::new("Daily limit").control(Limit::input()).show(ui);
        });
    });
    stage.click(stage.part("label.text").center());
    stage.frame(0.0, Vec::new());
    assert_eq!(stage.focused(), Some(Limit::input()));
    assert_eq!(frame(&stage).line.width, 2.0);
}

#[test]
fn an_error_moves_all_of_it_as_a_whole() {
    let limit = Limit::default();
    let mut stage = Stage::open(|ui| limit.show(ui));
    let lefts = |stage: &Stage<'_>| {
        let texts = stage.some_texts().into_iter();
        let mut lefts: Vec<_> = texts.map(|text| text.rect.left()).collect();
        lefts.push(frame(stage).rect.left());
        lefts
    };
    let before = lefts(&stage);
    assert_eq!(before.len(), 3);
    limit.invalid.set(true);
    stage.frame(0.0, Vec::new());
    assert_eq!(lefts(&stage), before);
    stage.frame(50.0, Vec::new());
    for (now, before) in lefts(&stage).into_iter().zip(&before) {
        assert_near(now, before - 6.0, 0.05);
    }
    stage.wait(200.0);
    assert_eq!(lefts(&stage), before);
}

#[test]
fn disabled_all_of_it_is_dimmed_once_in_the_same_frame() {
    let limit = Limit::default();
    let mut stage = Stage::open(|ui| limit.show(ui));
    let input = |stage: &Stage<'_>| {
        let mut texts = stage.some_texts().into_iter();
        texts.find(|text| text.text == "25.00").map(|text| text.color)
    };
    let whole = color32(LIGHT.foreground);
    assert_eq!(input(&stage), Some(whole));
    limit.disabled.set(true);
    stage.frame(0.0, Vec::new());
    let dimmed = whole.gamma_multiply(Opacity::BASE.disabled);
    assert_eq!(input(&stage), Some(dimmed));
    let line = color32(LIGHT.border).gamma_multiply(Opacity::BASE.disabled);
    assert_eq!(frame(&stage).line.color, line);
    stage.click(stage.part("reset.control").center());
    assert_eq!(limit.presses.get(), 0);
    limit.disabled.set(false);
    stage.frame(0.0, Vec::new());
    assert_eq!(input(&stage), Some(whole));
    assert_eq!(frame(&stage).line.color, color32(LIGHT.border));
}

/// What is seen of a control: the colours of its fills and lines, of its texts, and of its icon or mark.
type Look = (Vec<(Color32, Stroke)>, Vec<Color32>, Vec<Color32>);

#[test]
fn a_control_in_a_disabled_frame_looks_as_one_that_is_disabled_alone() {
    type Draw = fn(&mut Ui, bool);
    let controls: [(&str, Draw); 7] = [
        ("a primary Button", |ui, disabled| {
            Button::new("Reset")
                .size(ButtonSize::Sm)
                .disabled(disabled)
                .show(ui);
        }),
        ("a secondary one", |ui, disabled| {
            let button = Button::new("Reset").variant(ButtonVariant::Secondary);
            button.disabled(disabled).show(ui);
        }),
        ("a ghost one", |ui, disabled| {
            let button = Button::new("Reset").variant(ButtonVariant::Ghost);
            button.disabled(disabled).show(ui);
        }),
        ("one with an icon", |ui, disabled| {
            let button = Button::new("Reset").icon(Icon::Check);
            button.disabled(disabled).show(ui);
        }),
        ("a Toggle", |ui, disabled| {
            Toggle::new("Bold", &mut true).disabled(disabled).show(ui);
        }),
        ("a Switch", |ui, disabled| {
            Switch::new("Bold", &mut true).disabled(disabled).show(ui);
        }),
        ("a Checkbox", |ui, disabled| {
            Checkbox::new("Bold", &mut true).disabled(disabled).show(ui);
        }),
    ];
    let look_of = |stage: &Stage<'_>| -> Look {
        let rects = stage
            .rects()
            .into_iter()
            .filter(|seen| seen.rect.width() != 500.0);
        let rects = rects.map(|seen| (seen.fill, seen.line));
        let is_seen = |(fill, line): &(Color32, Stroke)| *fill != Color32::TRANSPARENT || line.width > 0.0;
        (
            rects.filter(is_seen).collect(),
            stage.texts().iter().map(|text| text.color).collect(),
            {
                let lines = stage.lines().into_iter().map(|line| line.color);
                let pictures = stage.pictures().into_iter().map(|(_, color)| color);
                lines.chain(pictures).collect()
            },
        )
    };
    for (name, control) in controls {
        let alone = Stage::open(|ui| control(ui, true));
        let is_disabled = Cell::new(false);
        let mut in_a_frame = Stage::open(|ui| {
            let id = ui.next_auto_id();
            let rect = take_room(ui, vec2(500.0, 40.0));
            let state = TextFrameState {
                id,
                rect,
                states: States::default(),
                look: &look,
            };
            text_frame(ui, state, |ui, states| {
                let beside = FieldScope {
                    disabled: is_disabled.get(),
                    ..FieldScope::default()
                };
                beside.show(ui, |ui| control(ui, false));
                // Known only now, as with an Input behind a Button.
                states.disabled = is_disabled.get();
            });
        });
        let before = look_of(&in_a_frame);
        is_disabled.set(true);
        in_a_frame.frame(0.0, Vec::new());
        in_a_frame.wait(300.0);
        let alone = look_of(&alone);
        assert_ne!(before, alone, "{name}");
        assert_eq!(look_of(&in_a_frame), alone, "{name}");
    }
}

/// The trigger of a Select while its list opens: the two corners that face the list are square, below it or above.
#[test]
fn each_corner_of_the_frame_and_of_its_ring_has_the_radius_of_the_caller() {
    for (radius, line, ring) in [
        ([20.0, 20.0, 0.0, 0.0], [20, 20, 0, 0], [22, 22, 2, 2]),
        ([0.0, 0.0, 20.0, 20.0], [0, 0, 20, 20], [2, 2, 22, 22]),
        ([20.0, 20.0, 12.0, 12.0], [20, 20, 12, 12], [22, 22, 14, 14]),
    ] {
        let [nw, ne, sw, se] = radius;
        let mut stage = Stage::open(|ui| {
            let id = ui.next_auto_id();
            let rect = take_room(ui, vec2(500.0, 40.0));
            let states = States {
                error: true,
                ..States::default()
            };
            let look = |states: States| TextFrameLook {
                radius: CornerRadiusF32 { nw, ne, sw, se },
                ..look(states)
            };
            let state = TextFrameState {
                id,
                rect,
                states,
                look: &look,
            };
            text_frame(ui, state, |_, _| ());
        });
        stage.wait(200.0);
        let of = |color| {
            let line = stage.line(color32(color)).map(|seen| seen.corners);
            line.map(|corners| [corners.nw, corners.ne, corners.sw, corners.se])
        };
        assert_eq!(of(LIGHT.destructive_outline), Some(line));
        assert_eq!(of(LIGHT.destructive_tint_hover), Some(ring));
    }
}
