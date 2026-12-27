//! `FieldScope`: what a Field sets for the control in it.

use egui::Id;
use pickman_egui::shared::FieldScope;

use crate::frames::{frame, rested};

fn named(label: &str) -> FieldScope {
    FieldScope {
        label: Some(label.into()),
        ..FieldScope::default()
    }
}

#[test]
fn without_a_field_it_is_empty() {
    let ctx = rested();
    let scope = frame(&ctx, 16.0, |ui| FieldScope::of(ui)).value;
    assert_eq!(scope, FieldScope::default());
}

#[test]
fn it_reaches_everything_in_the_field_and_nothing_behind_it() {
    let ctx = rested();
    let [inside, deep, behind] = frame(&ctx, 16.0, |ui| {
        let (inside, deep) = named("Theme").show(ui, |ui| {
            let deep = ui.horizontal(|ui| ui.scope(|ui| FieldScope::of(ui)).inner).inner;
            (FieldScope::of(ui), deep)
        });
        [inside, deep, FieldScope::of(ui)]
    })
    .value;
    assert_eq!(inside, named("Theme"));
    assert_eq!(deep, named("Theme"));
    assert_eq!(behind, FieldScope::default());
}

#[test]
fn a_scope_in_a_scope_takes_its_place() {
    // An Input Group gives the Buttons beside its Input a scope of their own.
    let ctx = rested();
    let inner = frame(&ctx, 16.0, |ui| {
        named("Amount").show(ui, |ui| FieldScope::default().show(ui, |ui| FieldScope::of(ui)))
    });
    assert_eq!(inner.value, FieldScope::default());
}

#[test]
fn it_does_not_reach_a_panel_of_its_own() {
    let ctx = rested();
    let in_panel = frame(&ctx, 16.0, |ui| {
        named("Theme").show(ui, |ui| {
            let panel = egui::Area::new(Id::unique("panel"));
            panel.show(ui.ctx(), |ui| FieldScope::of(ui)).inner
        })
    });
    assert_eq!(in_panel.value, FieldScope::default());
}
