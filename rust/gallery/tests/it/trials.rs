//! The tests of the runner itself, with test contracts and components that do one thing right or wrong.

mod faults;
mod pinned;
mod record;
mod roles;
mod steps;
mod strikes;
mod time;

use eframe::egui::accesskit::Node;
use eframe::egui::{FocusDirection, Rect, Response, Role, Sense, Ui, Vec2, WidgetInfo, vec2};
use pickman_egui::shared::part;
use pickman_gallery::mounts::{Mount, Mounted};
use pickman_gallery::options::{Emit, Options};
use serde_json::{Value as Json, json};

use crate::runner::contract::Contract;
use crate::runner::run_case;

/// The contract of every trial.
fn contract() -> Contract {
    Contract::new(json!({
        "name": "Trial",
        "options": {
            "label": { "type": "string", "default": "Save" },
            "checked": { "type": "boolean", "default": false, "event": "onCheckedChange" },
            "value": { "type": "string", "event": "onValueChange" },
            "href": { "type": "string", "default": "#", "only": ["web"] }
        },
        "access": {
            "role": "button",
            "name": "label",
            "parts": { "title": { "role": "heading" } }
        },
        "cases": []
    }))
}

/// What the runner says of a case that a component goes through alone.
fn run(mount: Mount, case: &Json) -> Vec<String> {
    let component = Mounted {
        name: "trial",
        mount: Some(mount),
        example: ("trial", |_| ()),
        fixtures: &[],
    };
    run_case(&contract(), &component, case)
}

/// A case that mounts the component, takes the steps and expects.
fn case(steps: &Json, expect: &Json) -> Json {
    json!({ "it": "is a trial", "do": steps, "expect": expect })
}

/// A piece of a trial, `size` large.
pub fn piece(ui: &mut Ui, name: &str, size: Vec2, sense: Sense) -> Response {
    let (_, place) = ui.allocate_space(size);
    piece_at(ui, name, place, sense)
}

pub fn piece_at(ui: &Ui, name: &str, place: Rect, sense: Sense) -> Response {
    let response = ui.interact(place, ui.unique_id().with(name), sense);
    part(ui, name, &response);
    response
}

pub const SIZE: Vec2 = vec2(80.0, 32.0);

/// The part `control`: a button with the option `label` as its name. Its focus line is the part `ring`,
/// and shows only when the focus came from the keyboard.
fn control(ui: &mut Ui, options: &Options) -> Response {
    let response = piece(ui, "control", SIZE, Sense::click());
    let label = options.text("label").unwrap_or_default();
    response.widget_info(|| WidgetInfo::labeled(Role::Button, true, label));
    let by_keyboard = response
        .focused_via()
        .is_some_and(|via| via != FocusDirection::None);
    if by_keyboard {
        piece_at(ui, "ring", response.rect.expand(4.0), Sense::empty());
    }
    response
}

/// A button that does what it should.
fn button(ui: &mut Ui, options: &mut Options, emit: &mut Emit<'_>) {
    if control(ui, options).clicked() {
        emit("onPress", None);
    }
}

/// An element that a screen reader gets as `describe` says.
fn element(ui: &mut Ui, name: &str, describe: impl FnOnce(&mut Node)) -> Response {
    let response = piece(ui, name, SIZE, Sense::empty());
    ui.ctx().accesskit_node_builder(response.id, describe);
    response
}
