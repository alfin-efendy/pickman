//! The look that the generator writes from `tools/contracts/test/every-form.json`, read value by
//! value. The numbers here are those of that file.

use core::time::Duration;

use pickman_behavior::spring::{Spring, Transition};
use pickman_tokens::icons::Icon;
use pickman_tokens::{Colors, Control, Cubic, Motion, Opacity, Radius, Shadow, Space, Text};

use super::look::*;
use crate::shared::look::{Choices, IconOption, MovementUnit, Reduced, States, Timing};

const LIGHT: &Colors = &Colors::LIGHT;
const TEXTS: &Text = &Text::BASE;

const REST: States = States {
    hover: false,
    active: false,
    pressed: false,
    focus: false,
    error: false,
    loading: false,
    disabled: false,
};
const HOVER: States = States { hover: true, ..REST };
const PRESSED: States = States {
    pressed: true,
    ..REST
};
const DISABLED: States = States {
    disabled: true,
    ..REST
};

#[test]
fn a_length_is_a_number_or_a_token() {
    assert_eq!(control_width(), 208.0);
    assert_eq!(control_max_width(), 320.0);
    assert_eq!(control_max_height(), 480.0);
    assert_eq!(control_padding_y(), Space::BASE.s4);
    assert_eq!(control_gap(), Space::BASE.s8);
    assert_eq!(control_offset(), 8.0);
    assert_eq!(control_radius(), Radius::BASE.full);
    assert_eq!(control_line_width(), 1.0);
    assert_eq!(control_ring_width(), 2.0);
    assert_eq!(control_ring_gap(), 2.0);
    assert_eq!(control_shadow(), Shadow::BASE.panel);
    assert_eq!(face_padding_end(), Space::BASE.s16);
    assert_eq!(mark_size(), 16.0);
}

#[test]
fn a_value_along_the_device_takes_the_pointer() {
    assert_eq!(control_height(), Control::BASE.pointer_md);
    assert_eq!(press_area(), 24.0);
}

#[test]
fn a_value_along_the_window_changes_at_640_points() {
    assert_eq!(control_min_width(639.0), 160.0);
    assert_eq!(control_min_width(639.9), 160.0);
    assert_eq!(control_min_width(640.0), 200.0);
}

#[test]
fn a_value_runs_along_an_option() {
    assert_eq!(control_padding_x(ToggleGroupVariant::Primary), Space::BASE.s16);
    assert_eq!(control_padding_x(ToggleGroupVariant::Ghost), 0.0);
    assert_eq!(face_padding_start(true), Space::BASE.s8);
    assert_eq!(face_padding_start(false), Space::BASE.s16);
    assert_eq!(label_color(LIGHT, true), LIGHT.primary_on);
    assert_eq!(label_color(LIGHT, false), LIGHT.foreground);
}

#[test]
fn a_text_style_comes_from_the_texts_that_are_given() {
    let label = label_text(TEXTS, ToggleGroupVariant::Primary);
    assert_eq!(label.map(|text| (text.size, text.line)), Some((14.0, 20.0)));
    assert_eq!(label.map(|text| (text.weight, text.tracking)), Some((500, 0.0)));
    let own = Text {
        label_family: &["Mine"],
        ..Text::BASE
    };
    let mine = label_text(&own, ToggleGroupVariant::Primary);
    assert_eq!(mine.map(|text| text.family), Some(["Mine"].as_slice()));
    assert_eq!(label_text(TEXTS, ToggleGroupVariant::Ghost), None);
}

#[test]
fn an_option_and_a_state_of_one_name_never_meet() {
    assert_eq!(face_fill(LIGHT, true, REST), LIGHT.primary_fill);
    assert_eq!(face_fill(LIGHT, true, PRESSED), LIGHT.primary_pressed);
    assert_eq!(face_fill(LIGHT, false, REST), LIGHT.background);
    assert_eq!(face_fill(LIGHT, false, PRESSED), LIGHT.card);
}

#[test]
fn what_a_flag_does_not_name_is_no() {
    assert!(!label_underline(ToggleGroupVariant::Primary, HOVER));
    assert!(!label_underline(ToggleGroupVariant::Ghost, REST));
    assert!(label_underline(ToggleGroupVariant::Ghost, HOVER));
    assert!(!row_underline());
}

#[test]
fn a_value_runs_along_the_kinds_of_entries_and_their_fields() {
    use ToggleGroupEntryKind::{Action, Radio, Separator, Submenu};

    let style = |kind| row_text(TEXTS, kind).map(|text| (text.size, text.weight));
    assert_eq!(style(Action), Some((14.0, 400)));
    assert_eq!(style(Radio), Some((14.0, 400)));
    assert_eq!(style(Submenu), Some((14.0, 500)));
    assert_eq!(style(Separator), None);

    let color = |kind, destructive| row_color(LIGHT, kind, destructive);
    assert_eq!(color(Action, true), Some(LIGHT.destructive_text));
    assert_eq!(color(Action, false), Some(LIGHT.foreground));
    assert_eq!(color(Radio, false), Some(LIGHT.foreground));
    assert_eq!(color(Submenu, false), Some(LIGHT.muted_foreground));
    assert_eq!(color(Separator, false), None);
}

#[test]
fn a_part_takes_its_colours_from_those_that_are_given() {
    assert_eq!(control_line(LIGHT), LIGHT.outline);
    assert_eq!(control_line(&Colors::DARK), Colors::DARK.outline);
}

#[test]
fn of_two_states_that_a_value_names_the_last_one_counts() {
    assert_eq!(control_fill(LIGHT, REST), LIGHT.card);
    assert_eq!(control_fill(LIGHT, HOVER), LIGHT.hover);
    assert_eq!(control_fill(LIGHT, PRESSED), LIGHT.pressed);
    assert_eq!(control_fill(LIGHT, DISABLED), LIGHT.background);

    let with_hover = |state| States { hover: true, ..state };
    assert_eq!(control_fill(LIGHT, with_hover(PRESSED)), LIGHT.pressed);
    assert_eq!(control_fill(LIGHT, with_hover(DISABLED)), LIGHT.background);
    let pressed_and_disabled = States {
        pressed: true,
        ..DISABLED
    };
    assert_eq!(control_fill(LIGHT, pressed_and_disabled), LIGHT.background);
    assert_eq!(
        control_fill(LIGHT, with_hover(pressed_and_disabled)),
        LIGHT.background
    );
}

#[test]
fn a_state_that_a_value_does_not_name_changes_nothing() {
    for state in [REST, HOVER, PRESSED, DISABLED] {
        let unnamed = States {
            active: true,
            focus: true,
            error: true,
            loading: true,
            ..state
        };
        assert_eq!(control_fill(LIGHT, unnamed), control_fill(LIGHT, state));
    }
    assert_eq!(control_scale(DISABLED), 1.0);
    assert_eq!(control_scale(PRESSED), 0.97);
    assert_eq!(control_opacity(PRESSED), 1.0);
    assert_eq!(control_opacity(DISABLED), Opacity::BASE.disabled);
}

#[test]
fn all_eight_states_stand_in_the_order_of_components_md() {
    let mut state = REST;
    assert_eq!(control_ring(LIGHT, state), None);
    state.hover = true;
    assert_eq!(control_ring(LIGHT, state), Some(LIGHT.border));
    state.active = true;
    assert_eq!(control_ring(LIGHT, state), Some(LIGHT.border_strong));
    state.pressed = true;
    assert_eq!(control_ring(LIGHT, state), Some(LIGHT.outline));
    state.focus = true;
    assert_eq!(control_ring(LIGHT, state), Some(LIGHT.ring));
    state.error = true;
    assert_eq!(control_ring(LIGHT, state), Some(LIGHT.destructive_tint_hover));
    state.loading = true;
    assert_eq!(control_ring(LIGHT, state), Some(LIGHT.primary_tint));
    state.disabled = true;
    assert_eq!(control_ring(LIGHT, state), None);
}

#[test]
fn all_five_choices_stand_in_the_order_of_components_md() {
    let mut choice = Choices::default();
    assert_eq!(mark_line(LIGHT, choice), None);
    choice.checked = true;
    assert_eq!(mark_line(LIGHT, choice), Some(LIGHT.primary_outline));
    choice.mixed = true;
    assert_eq!(mark_line(LIGHT, choice), Some(LIGHT.outline));
    choice.selected = true;
    assert_eq!(mark_line(LIGHT, choice), Some(LIGHT.foreground));
    choice.open = true;
    assert_eq!(mark_line(LIGHT, choice), Some(LIGHT.muted_foreground));
}

#[test]
fn the_numbers_have_their_units() {
    assert_eq!(PAGE_ROWS, 10.0);
    assert_eq!(EDGE, 8.0);
    assert_eq!(OPENS_AFTER, Duration::from_millis(120));
    assert_eq!(SMALLER, 0.05);
}

#[test]
fn a_movement_on_a_spring_takes_a_token_or_numbers_of_its_own() {
    let press = Spring {
        stiffness: Motion::BASE.spring_press_stiffness,
        damping: Motion::BASE.spring_press_damping,
        mass: Motion::BASE.spring_press_mass,
    };
    let scale = CONTROL_SCALE_MOTION;
    assert_eq!(scale.timing, Timing::Own(Transition::Spring(press)));
    assert_eq!((scale.from, scale.to), (None, None));
    assert_eq!(scale.unit, MovementUnit::None);
    assert_eq!(scale.reduced, Reduced::Jump);

    let own = Spring {
        stiffness: 800.0,
        damping: 80.0,
        mass: 4.0,
    };
    let x = MARK_X_MOTION;
    assert_eq!(x.timing, Timing::Own(Transition::Spring(own)));
    assert_eq!((x.from, x.to), (Some(0.0), Some(20.0)));
    assert_eq!(x.unit, MovementUnit::Px);
}

#[test]
fn a_movement_with_a_duration_keeps_its_curve_its_delay_and_its_values() {
    let fill = CONTROL_FILL_MOTION;
    let standard = Transition::Timed {
        duration: Duration::from_millis(160),
        curve: Motion::BASE.curve_standard,
    };
    assert_eq!(fill.timing, Timing::Own(standard));
    assert_eq!(fill.reduced, Reduced::Keep, "a colour keeps its motion");

    let shake = CONTROL_X_MOTION;
    let linear = Transition::Timed {
        duration: Duration::from_millis(450),
        curve: Cubic::new(0.0, 0.0, 1.0, 1.0),
    };
    assert_eq!(shake.timing, Timing::Own(linear));
    assert_eq!(shake.values, [0.0, -6.0, 6.0, -4.0, 4.0, -2.0, 0.0]);
    assert_eq!(shake.at.len(), 7);
    assert_eq!((shake.at[0], shake.at[3], shake.at[6]), (0.0, 0.5, 1.0));
    assert_eq!(shake.delay, Duration::from_millis(40));
    assert_eq!(shake.reduced, Reduced::Jump);
}

#[test]
fn a_movement_can_follow_another_one() {
    assert_eq!(FACE_HEIGHT_MOTION.unit, MovementUnit::Share);
    let opacity = FACE_OPACITY_MOTION;
    assert_eq!(opacity.timing, Timing::Follows(&FACE_HEIGHT_MOTION));
    assert_eq!(opacity.values, [0.0, 1.0, 1.0]);
    assert_eq!(opacity.at, [0.0, 0.12, 1.0]);
    assert_eq!(opacity.reduced, Reduced::Keep, "an opacity keeps its motion");
}

#[test]
fn a_loop_says_so_and_what_it_does_under_reduced_motion() {
    let repeats = [MARK_TURN_MOTION, MARK_OPACITY_MOTION, CONTROL_X_MOTION].map(|one| one.repeats);
    assert_eq!(repeats, [true, true, false]);
    assert_eq!(MARK_TURN_MOTION.reduced, Reduced::Pulse);
    assert_eq!(MARK_TURN_MOTION.to, Some(360.0));
    assert_eq!(MARK_OPACITY_MOTION.values, [1.0, 0.4, 1.0]);
    assert_eq!(MARK_OPACITY_MOTION.reduced, Reduced::Keep);
    let curve = Transition::Timed {
        duration: Duration::from_millis(1400),
        curve: Motion::BASE.curve_in_out,
    };
    assert_eq!(MARK_OPACITY_MOTION.timing, Timing::Own(curve));
}

#[test]
fn an_entry_takes_what_it_needs_first_and_the_rest_as_methods() {
    let action = ToggleGroupAction::new("Copy path");
    assert_eq!(action.label, "Copy path");
    assert!(!action.destructive);
    assert!(action.icon.is_none());
    let action = action.icon(Icon::Copy).destructive(true);
    assert!(matches!(action.icon, Some(IconOption::Kit(Icon::Copy))));
    assert!(action.destructive);

    let wide = ToggleGroupRadioItem::new("wide", "Wide").disabled(true);
    let radio = ToggleGroupRadio::new().value("wide").options(vec![wide]);
    assert_eq!(radio.value.as_deref(), Some("wide"));
    assert!(radio.options[0].disabled);

    let submenu = ToggleGroupSubmenu::new("Share").items(vec![radio.into(), ToggleGroupEntry::Separator]);
    let entry = ToggleGroupEntry::from(submenu);
    assert_eq!(entry.kind(), ToggleGroupEntryKind::Submenu);
    let ToggleGroupEntry::Submenu(submenu) = entry else {
        panic!("a submenu became something else");
    };
    let kinds: Vec<_> = submenu.items.iter().map(ToggleGroupEntry::kind).collect();
    assert_eq!(
        kinds,
        [ToggleGroupEntryKind::Radio, ToggleGroupEntryKind::Separator]
    );
}

#[test]
fn a_choice_knows_its_words_and_its_default() {
    assert_eq!(ToggleGroupVariant::default(), ToggleGroupVariant::Primary);
    let words = ToggleGroupVariant::ALL.map(ToggleGroupVariant::name);
    assert_eq!(words, ["primary", "ghost"]);
    assert_eq!(
        ToggleGroupVariant::named("ghost"),
        Some(ToggleGroupVariant::Ghost)
    );
    assert_eq!(ToggleGroupVariant::named("loud"), None);
}

#[test]
fn the_answer_says_what_happened() {
    let mut answers = Vec::new();
    let mut drawn = egui::Context::default().run_ui(egui::RawInput::default(), |ui| {
        answers.push(ToggleGroupAnswer::new(ui.response()));
    });
    // egui minds a picture that nobody paints.
    drawn.textures_delta.clear();
    let mut answer = answers.remove(0);
    assert!(!answer.changed() && !answer.submitted() && !answer.pressed_changed());
    assert!(!answer.undo_pressed());
    assert_eq!(answer.entry_pressed(), None);

    answer.events = vec![
        ToggleGroupEvent::EntryPress {
            part: "row/copy-path".to_owned(),
        },
        ToggleGroupEvent::UndoPress,
        ToggleGroupEvent::Submit,
        ToggleGroupEvent::PressedChange(true),
    ];
    assert_eq!(answer.entry_pressed(), Some("row/copy-path"));
    assert!(answer.undo_pressed() && answer.submitted() && answer.pressed_changed());
    assert!(!answer.changed());
    answer.events.push(ToggleGroupEvent::ValuesChange(vec![]));
    assert!(answer.changed());
}
