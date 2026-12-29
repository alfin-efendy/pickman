//! Toggle: what a case of its contract cannot say.

use std::cell::Cell;

use egui::accesskit::{Invalid, Role, Toggled};
use egui::{Color32, Key, Ui, vec2};
use pickman_behavior::curve::curve_at;
use pickman_egui::shared::FieldScope;
use pickman_egui::theme::{Moves as _, color32};
use pickman_egui::{Color, Icon, Toggle, ToggleSize, ToggleVariant};
use pickman_tokens::{Colors, Motion, Opacity};

use crate::stage::{Stage, assert_near, assert_same_place};

const LIGHT: Colors = Colors::LIGHT;

fn show(ui: &mut Ui, pressed: &Cell<bool>) {
    let mut value = pressed.get();
    Toggle::new("Bold", &mut value).icon(Icon::Pencil).show(ui);
    pressed.set(value);
}

/// The colour on its way from one to the other, after `ms` of `d160` on `standard`.
fn fading(from: Color, to: Color, ms: f64) -> Color32 {
    let share = curve_at(Motion::BASE.curve_standard, ms / 160.0);
    let (from, to) = (from.parts(), to.parts());
    let parts = [0, 1, 2, 3].map(|part| from[part] + (to[part] - from[part]) * share);
    color32(Color::from_parts(parts))
}

#[test]
fn it_has_the_sizes_of_a_button_and_an_icon_of_its_own_size() {
    for (size, height, padding, gap, icon) in [
        (ToggleSize::Sm, 32.0, 12.0, 6.0, 14.0),
        (ToggleSize::Md, 40.0, 20.0, 8.0, 16.0),
        (ToggleSize::Lg, 48.0, 24.0, 8.0, 16.0),
    ] {
        let stage = Stage::open(|ui| {
            let mut value = false;
            let toggle = Toggle::new("Bold", &mut value).icon(Icon::Pencil);
            toggle.size(size).show(ui);
        });
        let (control, label) = (stage.part("control"), stage.part("label"));
        let picture = stage.part("icon");
        assert_eq!(control.height(), height, "{size:?}");
        assert_eq!(picture.size(), vec2(icon, icon), "{size:?}");
        assert_near(picture.left() - control.left(), padding, 0.01);
        assert_near(label.left() - picture.right(), gap, 0.01);
        assert_near(control.right() - label.right(), padding, 0.01);

        // Without its label it shows an icon of 16 in every size, and is as wide as it is high.
        let stage = Stage::open(|ui| {
            let mut value = false;
            let toggle = Toggle::new("Bold", &mut value).icon(Icon::Pencil);
            toggle.size(size).label_hidden(true).show(ui);
        });
        assert_eq!(stage.part("control").size(), vec2(height, height), "{size:?}");
        assert_eq!(stage.part("icon").size(), vec2(16.0, 16.0), "{size:?}");
        assert!(stage.texts().is_empty());
        assert_eq!(stage.node(Role::Button).label(), Some("Bold"));
    }
}

#[test]
fn its_fill_its_line_and_its_label_change_together() {
    let pressed = Cell::new(false);
    let mut stage = Stage::open(|ui| {
        let mut value = pressed.get();
        let toggle = Toggle::new("Bold", &mut value).variant(ToggleVariant::Outline);
        toggle.show(ui);
        pressed.set(value);
    });
    let nothing = Color::new(0, 0, 0, 0);
    assert_eq!(stage.text().color, color32(LIGHT.foreground));
    assert!(stage.line(color32(LIGHT.border_strong)).is_some());
    pressed.set(true);
    stage.rest();
    stage.wait(60.0);
    assert_eq!(stage.fill().fill, fading(nothing, LIGHT.primary_fill, 60.0));
    let line = fading(LIGHT.border_strong, LIGHT.primary_outline, 60.0);
    assert!(stage.line(line).is_some(), "the line is on its way");
    let label = fading(LIGHT.foreground, LIGHT.primary_on, 60.0);
    assert_eq!(stage.text().color, label);
    stage.wait(116.0);
    assert_eq!(stage.fill().fill, color32(LIGHT.primary_fill));
    assert!(stage.line(color32(LIGHT.primary_outline)).is_some());
    assert_eq!(stage.text().color, color32(LIGHT.primary_on));
    assert!(stage.is_at_rest());
}

#[test]
fn it_turns_to_the_colours_of_its_states() {
    for (is_on, rest, hover, down) in [
        (false, None, LIGHT.hover, LIGHT.pressed),
        (
            true,
            Some(LIGHT.primary_fill),
            LIGHT.primary_hover,
            LIGHT.primary_pressed,
        ),
    ] {
        let pressed = Cell::new(is_on);
        let mut stage = Stage::open(|ui| show(ui, &pressed));
        let control = stage.part("control");
        let fill = |stage: &Stage<'_>| {
            let mut rects = stage.rects().into_iter();
            let fill = rects.find(|seen| seen.fill != Color32::TRANSPARENT);
            fill.map(|seen| seen.fill)
        };
        assert_eq!(fill(&stage), rest.map(color32));
        stage.point(control.center());
        stage.wait(176.0);
        assert_eq!(fill(&stage), Some(color32(hover)));
        stage.press_down(control.center());
        stage.wait(500.0);
        assert_eq!(fill(&stage), Some(color32(down)));
        let small = egui::Rect::from_center_size(control.center(), control.size() * 0.97);
        assert_same_place(stage.fill().rect, small);
        if !is_on {
            // The label and the icon have one colour.
            assert_eq!(stage.text().color, color32(LIGHT.foreground));
            assert_eq!(stage.pictures()[0].1, color32(LIGHT.foreground));
        }
    }
}

#[test]
fn a_label_that_does_not_fit_ends_with_an_ellipsis_and_is_announced_in_full() {
    let label = "Show the hidden files of every project on this device";
    let stage = Stage::open(|ui| {
        ui.set_max_width(160.0);
        Toggle::new(label, &mut false).icon(Icon::Eye).show(ui);
    });
    assert_eq!(stage.part("control").width(), 160.0);
    assert!(stage.text().is_cut);
    assert_eq!(stage.node(Role::Button).label(), Some(label));
}

#[test]
fn a_disabled_one_is_dimmed_and_does_nothing() {
    let changes = Cell::new(0);
    let mut stage = Stage::open(|ui| {
        let mut value = true;
        let toggle = Toggle::new("Bold", &mut value).icon(Icon::Pencil).disabled(true);
        changes.set(changes.get() + u32::from(toggle.show(ui).changed()));
    });
    let alpha = f32::from(stage.fill().fill.a()) / 255.0;
    assert_near(alpha, Opacity::BASE.disabled, 0.01);
    let control = stage.part("control").center();
    stage.click(control);
    stage.key(Key::Tab);
    stage.key(Key::Space);
    assert_eq!((changes.get(), stage.focus()), (0, None));
}

#[test]
fn in_a_field_it_keeps_its_label_and_takes_the_rest_without_looking_different() {
    let scope = FieldScope {
        label: Some("Format".into()),
        error: Some("Choose one.".into()),
        disabled: true,
        ..FieldScope::default()
    };
    let pressed = Cell::new(true);
    let mut stage = Stage::open(|ui| scope.clone().show(ui, |ui| show(ui, &pressed)));
    let node = stage.node(Role::Button);
    assert_eq!(node.label(), Some("Bold"));
    assert_eq!(node.toggled(), Some(Toggled::True));
    assert_eq!(node.description(), Some("Choose one."));
    assert_eq!(node.invalid(), Some(Invalid::True));
    assert!(node.is_disabled());
    assert_eq!(stage.fill().fill, color32(LIGHT.primary_fill));
    assert!(stage.line(color32(LIGHT.primary_outline)).is_some());
    let control = stage.part("control").center();
    stage.click(control);
    assert!(pressed.get());
}

#[test]
fn at_rest_it_asks_for_no_frame() {
    let pressed = Cell::new(true);
    let stage = Stage::open(|ui| show(ui, &pressed));
    assert!(stage.is_at_rest());
}
