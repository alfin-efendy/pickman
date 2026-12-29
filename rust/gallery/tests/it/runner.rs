//! Runs the cases of a contract in egui, straight from the file: it mounts the component with the options
//! of a case, takes the steps, lets all motion end and compares. Its own tests stand in `trials`.

pub mod access;
pub mod contract;
mod expect;
pub mod record;
pub mod stage;
mod steps;
mod strike;

use core::any::Any;
use std::panic::{AssertUnwindSafe, catch_unwind};

use eframe::egui::vec2;
use pickman_egui::MotionPreference;
use pickman_gallery::mounts::{Mount, Mounted};
use serde_json::Value as Json;

use contract::{Contract, entries, only_known, unknown, value_of};
use stage::{Scene, Setting, Stage};

/// Why a case has failed, in one line.
pub type Fault = String;

/// Runs one case of a contract on its component, and gives back what differs from what the case expects,
/// one line for each difference. An empty list says that it has passed.
pub fn run_case(contract: &Contract, component: &Mounted, case: &Json) -> Vec<Fault> {
    // A component that panics fails its case, and the next one still runs.
    let outcome = catch_unwind(AssertUnwindSafe(|| attempt(contract, component, case)));
    match outcome {
        Ok(Ok(faults)) => faults,
        Ok(Err(fault)) => vec![fault],
        Err(panic) => vec![format!("it breaks down: {}", message(&*panic))],
    }
}

fn attempt(contract: &Contract, component: &Mounted, case: &Json) -> Result<Vec<Fault>, Fault> {
    let keys = [
        "it",
        "with",
        "fixture",
        "window",
        "motion",
        "textScale",
        "do",
        "expect",
        "only",
    ];
    only_known(case, &keys)?;
    let name = contract.name();
    let fixture = case["fixture"].as_str();
    let mount = mount_of(component, fixture).ok_or_else(|| match fixture {
        Some(wanted) => format!("{name} has no fixture {wanted}"),
        None => format!("{name} cannot stand alone, so this case needs a fixture"),
    })?;
    let mut options = contract.defaults();
    for (name, value) in entries(&case["with"]) {
        options.set(name, value_of(value));
    }
    let setting = setting_of(case)?;
    let mut stage = Stage::open(Scene::new(mount, options), &setting);
    stage.check_names()?;
    for step in case["do"].as_array().into_iter().flatten() {
        stage.take(step)?;
        stage.check_names()?;
    }
    stage.settle()?;
    stage.check_names()?;
    let mut faults = expect::compare(&case["expect"], contract, &stage);
    // A case has passed only when nothing breaks down or moves on without the component.
    if let Err(fault) = stage.take_away() {
        faults.push(format!("taken away: {fault}"));
    }
    Ok(faults)
}

/// What draws a case or an example: the fixture that it names, or the component alone.
pub fn mount_of(component: &Mounted, fixture: Option<&str>) -> Option<Mount> {
    let Some(wanted) = fixture else {
        return component.mount;
    };
    let mut fixtures = component.fixtures.iter();
    let fixture = fixtures.find(|(fixture, _)| *fixture == wanted);
    fixture.map(|(_, mount)| *mount)
}

/// How a case or an example wants its window. What it does not say is that of a desktop.
pub fn setting_of(scene: &Json) -> Result<Setting, Fault> {
    let number = |json: &Json| json.as_f64().map(|number| number as f32);
    let window = &scene["window"];
    only_known(window, &["width", "height"])?;
    let desktop = Setting::default();
    Ok(Setting {
        size: vec2(
            number(&window["width"]).unwrap_or(desktop.size.x),
            number(&window["height"]).unwrap_or(desktop.size.y),
        ),
        text_scale: number(&scene["textScale"]).unwrap_or(desktop.text_scale),
        motion: match &scene["motion"] {
            Json::Null => desktop.motion,
            motion if motion == "reduced" => MotionPreference::Reduced,
            other => return Err(unknown(&format!("the motion {other}"))),
        },
        ..desktop
    })
}

/// What a panic says, in one line.
pub fn message(panic: &(dyn Any + Send)) -> String {
    let said = panic
        .downcast_ref::<String>()
        .map(String::as_str)
        .or_else(|| panic.downcast_ref::<&str>().copied());
    let words = said.unwrap_or("it does not say why").split_whitespace();
    words.collect::<Vec<_>>().join(" ")
}
