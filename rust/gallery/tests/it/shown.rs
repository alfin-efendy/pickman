//! One example of a page as its picture and the sweeps show it: alone in its window, as large and with
//! the same gaps as on its page, and after its steps. The steps are those of the runner of the cases.

use core::fmt;
use core::num::NonZero;
use core::sync::atomic::{AtomicUsize, Ordering};
use std::collections::BTreeMap;
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::sync::{Mutex, PoisonError};
use std::{fs, thread};

use eframe::egui::{Ui, vec2};
use egui_kittest::HarnessBuilder;
use pickman_gallery::frame;
use pickman_gallery::mounts::{COMPONENTS, Mount};
use pickman_gallery::options::Options;
use pickman_gallery::pages::{Page, window_of};
use serde_json::{Value as Json, json};

use crate::runner::contract::{Contract, entries, only_known, value_of};
use crate::runner::stage::{Scene, Setting, Stage};
use crate::runner::{Fault, message, mount_of, setting_of};

/// Who draws an example.
#[derive(Clone, Copy)]
pub enum Draw {
    /// A person has written it: the first example of a component, and those of a page without a contract.
    ByHand(fn(&mut Ui)),
    /// The component or a fixture, from the options of the example.
    Mounted(Mount),
}

pub struct Shown {
    pub page: String,
    pub name: String,
    /// Whether it moves for ever.
    pub moves: bool,
    /// The other components in its fixture, each by the name that the fixture gives it.
    pub uses: BTreeMap<String, String>,
    /// What the contract says of its fixture.
    about: String,
    draw: Draw,
    /// As `design/gallery/` has it.
    example: Json,
}

impl Shown {
    /// An example of a page, as its file has it.
    pub fn new(page: &str, draw: Draw, example: &Json) -> Result<Self, Fault> {
        let keys = [
            "name",
            "with",
            "fixture",
            "do",
            "window",
            "textScale",
            "moves",
            "only",
        ];
        only_known(example, &keys)?;
        Ok(Self {
            page: page.to_owned(),
            name: example["name"].as_str().unwrap_or_default().to_owned(),
            moves: example["moves"] == true,
            uses: BTreeMap::new(),
            about: String::new(),
            draw,
            example: example.clone(),
        })
    }

    /// Every example of a page of the gallery that is for egui, in its order.
    pub fn of_page(page: &Page) -> Vec<Self> {
        let shown = |draw, example: &Json| {
            Self::new(page.name, draw, example).unwrap_or_else(|fault| panic!("{}: {fault}", page.name))
        };
        let Some(component) = COMPONENTS.iter().find(|one| one.name == page.name) else {
            let by_hand = page.examples.iter().map(|one| {
                let mut example = json!({ "name": one.name, "moves": one.moves });
                if let Some([width, height]) = window_of(page.name, one.name) {
                    example["window"] = json!({ "width": width, "height": height });
                }
                shown(Draw::ByHand(one.draw), &example)
            });
            return by_hand.collect();
        };
        let mut all = Vec::new();
        for example in examples(page.name) {
            let draw = if all.is_empty() {
                Draw::ByHand(component.example.1)
            } else {
                let mount = mount_of(component, example["fixture"].as_str());
                Draw::Mounted(mount.unwrap_or_else(|| panic!("nothing draws {example} of {}", page.name)))
            };
            let mut shown = shown(draw, &example);
            if let Some(fixture) = example["fixture"].as_str() {
                shown.stands_in(&Contract::read(page.name), fixture);
            }
            all.push(shown);
        }
        all
    }

    /// Notes what the contract says of the fixture that the example stands in.
    pub fn stands_in(&mut self, contract: &Contract, fixture: &str) {
        self.uses = contract.uses(fixture);
        contract.about(fixture).clone_into(&mut self.about);
    }

    /// The window that the example asks for.
    pub fn setting(&self) -> Result<Setting, Fault> {
        setting_of(&self.example)
    }

    /// Opens a window with nothing but the example, at its start.
    pub fn start(
        &self,
        setting: &Setting,
        prepare: impl FnOnce(HarnessBuilder<Scene>) -> HarnessBuilder<Scene>,
    ) -> Stage {
        let mut options = Options::default();
        for (name, value) in entries(&self.example["with"]) {
            options.set(name, value_of(value));
        }
        let draw = self.draw;
        let mut scene = Scene::new(
            move |ui, options, emit| {
                frame::example(ui, |ui| match draw {
                    Draw::ByHand(draw) => draw(ui),
                    Draw::Mounted(mount) => mount(ui, options, emit),
                });
            },
            options,
        );
        // Beside it only: above and below, it stands in the middle anyway.
        scene.margin = vec2(frame::margin(setting.size.x / setting.text_scale).x, 0.0);
        Stage::open_with(scene, setting, prepare)
    }

    /// Whether the example sets an option, at its start or in a step.
    pub fn sets(&self, option: &str) -> bool {
        let is_set = |options: &Json| !options[option].is_null();
        is_set(&self.example["with"]) || self.steps().iter().any(|step| is_set(&step["set"]))
    }

    /// Whether a component in its fixture sets an option. The fixture itself is code, so its contract tells:
    /// `about` names the option behind the component, before the next comma or full stop.
    pub fn sets_in_fixture(&self, name: &str, option: &str) -> bool {
        let mut phrases = self.about.split([',', '.', ';', ':']);
        phrases.any(|phrase| {
            let mut words = phrase.split(|letter: char| !letter.is_alphanumeric());
            words.any(|word| word == name) && words.any(|word| word == option)
        })
    }

    fn steps(&self) -> &[Json] {
        self.example["do"].as_array().map_or(&[], Vec::as_slice)
    }

    pub fn has_steps(&self) -> bool {
        !self.steps().is_empty()
    }

    /// Takes the steps of the example. What the last one holds down stays so.
    pub fn go(&self, stage: &mut Stage) -> Result<(), Fault> {
        let Some((last, before)) = self.steps().split_last() else {
            return Ok(());
        };
        if matches!(self.draw, Draw::ByHand(_)) && self.steps().iter().any(|step| !step["set"].is_null()) {
            return Err("a person has written the first example, so the step set does not reach it".into());
        }
        for step in before {
            stage.take(step)?;
        }
        stage.take_and_stay(last)
    }

    /// Does something with the example. What goes wrong is named with the page and the example, also
    /// when the example breaks down.
    pub fn attempt<T>(&self, work: impl FnOnce() -> Result<T, Fault>) -> Result<T, Failure> {
        let outcome = catch_unwind(AssertUnwindSafe(work));
        let outcome = outcome.unwrap_or_else(|panic| Err(format!("it breaks down: {}", message(&*panic))));
        outcome.map_err(|fault| Failure {
            page: self.page.clone(),
            example: self.name.clone(),
            fault,
        })
    }
}

/// What is wrong with an example.
#[derive(Debug)]
pub struct Failure {
    pub page: String,
    pub example: String,
    pub fault: Fault,
}

impl fmt::Display for Failure {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}, {}: {}", self.page, self.example, self.fault)
    }
}

/// Stops the test when something is wrong, with one line for each example.
#[track_caller]
pub fn assert_none(failures: &[Failure]) {
    let lines: Vec<_> = failures.iter().map(ToString::to_string).collect();
    assert!(lines.is_empty(), "\n{}", lines.join("\n"));
}

/// Does something with every example, several at a time, and gives back what went wrong, in the order of
/// the examples.
pub fn each(examples: &[Shown], work: impl Fn(&Shown) -> Result<(), Fault> + Sync) -> Vec<Failure> {
    let (next, failures) = (AtomicUsize::new(0), Mutex::new(BTreeMap::new()));
    let threads = thread::available_parallelism()
        .map_or(1, NonZero::get)
        .div_ceil(2);
    thread::scope(|scope| {
        for _ in 0..threads.min(examples.len()) {
            scope.spawn(|| {
                loop {
                    let index = next.fetch_add(1, Ordering::Relaxed);
                    let Some(shown) = examples.get(index) else { break };
                    if let Err(failure) = shown.attempt(|| work(shown)) {
                        let mut failures = failures.lock().unwrap_or_else(PoisonError::into_inner);
                        failures.insert(index, failure);
                    }
                }
            });
        }
    });
    let failures = failures.into_inner().unwrap_or_else(PoisonError::into_inner);
    failures.into_values().collect()
}

/// The examples of a component that are for egui, as its file in `design/gallery/` has them.
pub fn examples(component: &str) -> Vec<Json> {
    let path = format!(
        "{}/../../design/gallery/{component}.json",
        env!("CARGO_MANIFEST_DIR")
    );
    let text = fs::read_to_string(&path).unwrap_or_else(|error| panic!("{path}: {error}"));
    let file: Json = serde_json::from_str(&text).unwrap_or_else(|error| panic!("{path}: {error}"));
    let examples = file["examples"].as_array().cloned().unwrap_or_default();
    let is_here = |example: &Json| match example["only"].as_array() {
        Some(only) => only.contains(&Json::from("egui")),
        None => true,
    };
    examples.into_iter().filter(is_here).collect()
}
