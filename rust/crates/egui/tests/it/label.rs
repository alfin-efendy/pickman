//! Label: what a case of its contract cannot say.

use std::cell::{Cell, RefCell};

use egui::accesskit::Role;
use egui::{Id, Key, Ui, vec2};
use pickman_egui::theme::color32;
use pickman_egui::{Checkbox, Label, RadioGroup, RadioGroupItem, Switch, ToggleGroup, ToggleGroupItem};
use pickman_tokens::{Colors, Opacity};

use crate::stage::{Stage, assert_near};

const LIGHT: Colors = Colors::LIGHT;

/// Draws the Label before its control or after it, because an application may do either.
fn beside(ui: &mut Ui, is_first: bool, label: Label, control: impl FnOnce(&mut Ui)) {
    if is_first {
        label.show(ui);
        control(ui);
    } else {
        control(ui);
        label.show(ui);
    }
}

#[test]
fn a_press_changes_a_switch_and_gives_it_the_focus_without_its_line() {
    let id = Id::unique("reduce motion");
    for is_first in [true, false] {
        let (checked, changes) = (Cell::new(false), Cell::new(0));
        let mut stage = Stage::open(|ui| {
            beside(ui, is_first, Label::new("Reduce motion").control(id), |ui| {
                let mut value = checked.get();
                let answer = Switch::new("Switch", &mut value).id(id).show(ui);
                changes.set(changes.get() + u32::from(answer.changed()));
                checked.set(value);
            });
        });
        let text = stage.part("text").center();
        stage.press_down(text);
        stage.rest();
        assert!(!checked.get(), "it acts when the pointer lets go");
        assert_eq!(stage.focus(), None);
        stage.let_go(text);
        stage.rest();
        assert_eq!((checked.get(), changes.get()), (true, 1), "first: {is_first}");
        assert_eq!(stage.focus().as_deref(), Some("track"));
        assert_eq!(stage.line(color32(LIGHT.ring)), None);
    }
}

#[test]
fn a_press_that_leaves_the_label_does_nothing() {
    let id = Id::unique("reduce motion");
    let checked = Cell::new(false);
    let mut stage = Stage::open(|ui| {
        Label::new("Reduce motion").control(id).show(ui);
        let mut value = checked.get();
        Switch::new("Switch", &mut value).id(id).show(ui);
        checked.set(value);
    });
    let text = stage.part("text");
    stage.press_down(text.center());
    let outside = text.right_center() + vec2(100.0, 0.0);
    stage.point(outside);
    stage.let_go(outside);
    stage.rest();
    assert_eq!((checked.get(), stage.focus()), (false, None));
}

#[test]
fn a_press_that_takes_long_counts_as_well() {
    let id = Id::unique("reduce motion");
    let checked = Cell::new(false);
    let mut stage = Stage::open(|ui| {
        Label::new("Reduce motion").control(id).show(ui);
        let mut value = checked.get();
        Switch::new("Switch", &mut value).id(id).show(ui);
        checked.set(value);
    });
    let text = stage.part("text").center();
    stage.press_down(text);
    stage.wait(3000.0);
    stage.let_go(text);
    stage.rest();
    assert!(checked.get());
}

#[test]
fn a_press_gives_the_chosen_item_of_a_radio_group_the_focus_and_changes_nothing() {
    let id = Id::unique("speed");
    for is_first in [true, false] {
        for (chosen, wanted) in [(Some("balanced"), "ring/balanced"), (None, "ring/quick")] {
            let value = RefCell::new(chosen.map(str::to_owned));
            let events = Cell::new(0);
            let mut stage = Stage::open(|ui| {
                beside(ui, is_first, Label::new("Speed").control(id), |ui| {
                    let items = vec![
                        RadioGroupItem::new("quick", "Quick"),
                        RadioGroupItem::new("balanced", "Balanced"),
                    ];
                    let answer = RadioGroup::new(items, &mut value.borrow_mut()).id(id).show(ui);
                    events.set(events.get() + answer.events.len());
                });
            });
            let text = stage.part("text").center();
            stage.click(text);
            assert_eq!(stage.focus().as_deref(), Some(wanted), "first: {is_first}");
            assert_eq!((value.borrow().as_deref(), events.get()), (chosen, 0));
            assert_eq!(stage.line(color32(LIGHT.ring)), None);
            // From there on, the keys work.
            stage.key(Key::ArrowDown);
            assert_ne!(value.borrow().as_deref(), chosen);
        }
    }
}

#[test]
fn its_text_is_the_name_of_its_control() {
    let ids = ["checkbox", "switch", "radio", "toggle"].map(Id::unique);
    for is_first in [true, false] {
        let stage = Stage::open(|ui| {
            beside(ui, is_first, Label::new("Of the Label").control(ids[0]), |ui| {
                Checkbox::new("Own", &mut false).id(ids[0]).show(ui);
            });
            beside(ui, is_first, Label::new("Of the Label").control(ids[1]), |ui| {
                Switch::new("Own", &mut false).id(ids[1]).show(ui);
            });
            beside(ui, is_first, Label::new("Of the Label").control(ids[2]), |ui| {
                let items = vec![RadioGroupItem::new("a", "A")];
                RadioGroup::new(items, &mut Some("a".into()))
                    .label("Own")
                    .id(ids[2])
                    .show(ui);
            });
            beside(ui, is_first, Label::new("Of the Label").control(ids[3]), |ui| {
                let items = vec![ToggleGroupItem::new("a", "A")];
                ToggleGroup::multiple(items, &mut Vec::new()).id(ids[3]).show(ui);
            });
        });
        for role in [Role::CheckBox, Role::Switch, Role::RadioGroup, Role::Group] {
            assert_eq!(stage.node(role).label(), Some("Of the Label"), "{role:?}");
        }
    }
}

#[test]
fn a_disabled_label_is_dimmed_and_does_nothing() {
    let id = Id::unique("accept");
    let checked = Cell::new(false);
    let mut stage = Stage::open(|ui| {
        Label::new("Accept terms").control(id).disabled(true).show(ui);
        let mut value = checked.get();
        Checkbox::new("Own", &mut value)
            .label_hidden(true)
            .id(id)
            .show(ui);
        checked.set(value);
    });
    let alpha = f32::from(stage.text().color.a()) / 255.0;
    assert_near(alpha, Opacity::BASE.disabled, 0.01);
    let text = stage.part("text").center();
    stage.click(text);
    assert_eq!((checked.get(), stage.focus()), (false, None));
}

#[test]
fn it_wraps_and_tab_goes_past_it() {
    let id = Id::unique("accept");
    let mut stage = Stage::open(|ui| {
        ui.set_max_width(120.0);
        Label::new("Let the agent read every file of this project")
            .control(id)
            .show(ui);
        Checkbox::new("Own", &mut false)
            .label_hidden(true)
            .id(id)
            .show(ui);
    });
    let text = stage.text();
    assert!(!text.is_cut);
    assert_eq!(text.color, color32(LIGHT.foreground));
    assert!(
        text.rect.width() <= 120.0 && text.rect.height() >= 60.0,
        "{}",
        text.rect
    );
    stage.key(Key::Tab);
    assert_eq!(stage.focus().as_deref(), Some("square"));
}
