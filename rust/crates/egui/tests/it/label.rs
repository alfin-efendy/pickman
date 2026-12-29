//! Label: what a case of its contract cannot say.

use std::cell::Cell;

use egui::Id;
use pickman_egui::shared::use_as;
use pickman_egui::{Checkbox, Label, Switch};

use crate::stage::Stage;

#[test]
fn pressing_a_label_checks_its_checkbox() {
    let checked = Cell::new(false);
    let checkbox_id = Id::unique("accept terms label");
    let mut stage = Stage::open(|ui| {
        Label::new("Accept terms").control(checkbox_id).show(ui);
        ui.add_space(12.0);
        use_as(ui, "checkbox", |ui| {
            let mut c = checked.get();
            Checkbox::new("Accept terms", &mut c)
                .label_hidden(true)
                .id(checkbox_id)
                .show(ui);
            checked.set(c);
        });
    });
    let text = stage.part("text");
    stage.click(text.center());
    assert!(checked.get(), "pressing the label should check the checkbox");
}

#[test]
fn pressing_a_label_gives_its_control_the_focus() {
    let checked = Cell::new(false);
    let checkbox_id = Id::unique("accept terms focus");
    let mut stage = Stage::open(|ui| {
        Label::new("Accept terms").control(checkbox_id).show(ui);
        ui.add_space(12.0);
        use_as(ui, "checkbox", |ui| {
            let mut c = checked.get();
            Checkbox::new("Accept terms", &mut c)
                .label_hidden(true)
                .id(checkbox_id)
                .show(ui);
            checked.set(c);
        });
    });
    let text = stage.part("text");
    stage.click(text.center());
    assert_eq!(stage.focused(), Some(checkbox_id));
}

#[test]
fn pressing_a_label_toggles_a_switch() {
    let checked = Cell::new(false);
    let switch_id = Id::unique("reduce motion label");
    let mut stage = Stage::open(|ui| {
        Label::new("Reduce motion").control(switch_id).show(ui);
        ui.add_space(12.0);
        use_as(ui, "switch", |ui| {
            let mut c = checked.get();
            Switch::new("Reduce motion", &mut c).id(switch_id).show(ui);
            checked.set(c);
        });
    });
    let text = stage.part("text");
    stage.click(text.center());
    assert!(checked.get(), "pressing the label should toggle the switch");
}

#[test]
fn pressing_a_label_for_a_radio_group_gives_focus_but_does_not_change() {
    // This matches AC6: for a Radio Group, the chosen item gets the focus and nothing changes.
    // We test that focus moves but value doesn't change.
    use std::cell::RefCell;
    use pickman_egui::{RadioGroup, RadioGroupItem};

    let value = RefCell::new(Some("quick".to_owned()));
    let group_id = Id::unique("speed group");
    let ring_id = group_id.with(("ring", 0));
    let mut stage = Stage::open(|ui| {
        // The Label targets the first ring of the radio group.
        Label::new("Speed").control(ring_id).show(ui);
        ui.add_space(12.0);
        use_as(ui, "radio", |ui| {
            let items = vec![
                RadioGroupItem::new("quick", "Quick"),
                RadioGroupItem::new("balanced", "Balanced"),
            ];
            let mut v = value.borrow().clone();
            RadioGroup::new(items, &mut v).id(group_id).show(ui);
            *value.borrow_mut() = v;
        });
    });
    let text = stage.part("text");
    stage.click(text.center());
    // Focus should move to the ring.
    assert_eq!(stage.focused(), Some(ring_id));
    // Value should not change.
    assert_eq!(*value.borrow(), Some("quick".to_owned()));
}

#[test]
fn a_disabled_label_does_nothing() {
    let checked = Cell::new(false);
    let checkbox_id = Id::unique("accept disabled");
    let mut stage = Stage::open(|ui| {
        Label::new("Accept terms")
            .control(checkbox_id)
            .disabled(true)
            .show(ui);
        ui.add_space(12.0);
        use_as(ui, "checkbox", |ui| {
            let mut c = checked.get();
            Checkbox::new("Accept terms", &mut c)
                .label_hidden(true)
                .id(checkbox_id)
                .show(ui);
            checked.set(c);
        });
    });
    let text = stage.part("text");
    stage.click(text.center());
    assert!(!checked.get(), "disabled label should not check the checkbox");
}

#[test]
fn without_a_control_it_is_only_text() {
    let stage = Stage::open(|ui| {
        Label::new("Just a label").show(ui);
    });
    // It should show the text.
    let texts = stage.texts();
    assert!(!texts.is_empty(), "label should show text");
}
