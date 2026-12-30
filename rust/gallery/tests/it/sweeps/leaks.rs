//! A panel that has opened and closed many times leaves no more behind than after the first time: no value in the
//! memory of egui or of the kit, no layer, and nobody who asks for a frame.
//!
//! egui itself keeps the place of an area under its id for ever, and offers no way to take it back. So a layer counts for
//! itself, apart from the values: a panel with another id at each opening is found by it. An example of the gallery
//! has one id.

use eframe::egui::{Id, Order};
use pickman_egui::shared::{drawn, panel_stack, remembered};
use pickman_gallery::mounts::COMPONENTS;

use super::rest::rests;
use crate::runner::contract::Contract;
use crate::runner::stage::{FRAME, Stage};
use crate::runner::{Fault, mount_of};
use crate::shown::{Draw, Shown, examples};

/// How often it opens and closes.
const TIMES: usize = 200;

/// Longer than every movement of a panel, in milliseconds.
const LONG: f64 = 2000.0;

/// One example of every page whose contract has the option `open`, with the options of its file. The one that a
/// person has written holds its value itself, so the component or its fixture is mounted in its place.
pub fn pages_that_open() -> Vec<Shown> {
    let mut pages = Vec::new();
    for component in COMPONENTS {
        let contract = Contract::read(component.name);
        if contract.defaults().get("open").is_none() {
            continue;
        }
        let examples = examples(component.name);
        let mut mounted = examples.iter().filter_map(|example| {
            let mount = mount_of(component, example["fixture"].as_str())?;
            Some((mount, example))
        });
        let (mount, example) = mounted
            .next()
            .unwrap_or_else(|| panic!("no example of {} can be mounted", component.name));
        let shown = Shown::new(component.name, Draw::Mounted(mount), example);
        pages.push(shown.unwrap_or_else(|fault| panic!("{}: {fault}", component.name)));
    }
    pages
}

/// What is there of everything that could pile up.
#[derive(Clone, Copy, PartialEq)]
struct Count {
    values: usize,
    of_kit: usize,
    layers: usize,
    visible: usize,
}

impl Count {
    fn of(stage: &Stage) -> Self {
        let ctx = &stage.window.ctx;
        let (layers, visible) =
            ctx.memory(|memory| (memory.layer_ids().len(), memory.areas().visible_layer_ids().len()));
        Self {
            values: ctx.data(|data| data.len()),
            of_kit: remembered(ctx),
            layers,
            visible,
        }
    }
}

/// Opens and closes an example, as the application does it.
pub fn leaves_nothing_behind(shown: &Shown) -> Result<(), Fault> {
    let mut stage = shown.start(&shown.setting()?, |harness| harness);
    // An example may be open from its start.
    set(&mut stage, false, LONG);
    if !over_the_page(&stage).is_empty() || !panel_stack(&stage.window.ctx).panels.is_empty() {
        return Err("a layer stands over the page before anything opens".into());
    }
    turn(&mut stage)?;
    let first = Count::of(&stage);
    for _ in 1..TIMES {
        turn(&mut stage)?;
    }
    let last = Count::of(&stage);
    let grown = [
        ("egui remembers", "values", first.values, last.values),
        ("the kit remembers", "values", first.of_kit, last.of_kit),
        ("egui knows", "layers", first.layers, last.layers),
        ("egui shows", "layers", first.visible, last.visible),
    ];
    let grown: Vec<_> = grown
        .into_iter()
        .filter(|(.., first, last)| first != last)
        .map(|(who, what, first, last)| {
            format!("after {TIMES} openings {who} {last} {what}, and {first} after the first closing")
        })
        .collect();
    if !grown.is_empty() {
        return Err(grown.join("; "));
    }
    rests(&mut stage).map_err(|fault| format!("after {TIMES} openings {fault}"))
}

/// It opens, turns round twice while it leaves, and closes. When the panel of the component does not come and go with
/// that, the whole sweep would say nothing.
fn turn(stage: &mut Stage) -> Result<(), Fault> {
    set(stage, true, LONG);
    if open_panel(stage).is_none() {
        return Err("nothing opens when `open` is set".into());
    }
    set(stage, false, 3.0 * FRAME);
    set(stage, true, 2.0 * FRAME);
    let Some(panel) = open_panel(stage) else {
        return Err("it does not open again while it leaves".into());
    };
    set(stage, false, LONG);
    let ctx = &stage.window.ctx;
    if !panel_stack(ctx).panels.is_empty() || drawn(ctx).parts.iter().any(|part| part.id == panel) {
        return Err("the panel is still open after it was closed".into());
    }
    if !over_the_page(stage).is_empty() {
        return Err("a layer still stands over the page after it was closed".into());
    }
    Ok(())
}

/// Sets `open` as the application does it, and lets time go on.
fn set(stage: &mut Stage, is_open: bool, ms: f64) {
    stage.scene_mut().options.set("open", is_open);
    // What a frame begins, the next one ends.
    stage.frame(FRAME, Vec::new());
    stage.frame(ms, Vec::new());
    stage.frame(FRAME, Vec::new());
}

/// The topmost panel in the stack, when it is a part that can be seen, in a layer of its own. The kit gives that part and
/// the layer the id of the panel.
fn open_panel(stage: &Stage) -> Option<Id> {
    let ctx = &stage.window.ctx;
    let panel = panel_stack(ctx).top()?.id;
    let mut parts = drawn(ctx).parts.into_iter();
    let is_seen = parts.any(|part| part.id == panel && part.seen.is_some());
    (is_seen && over_the_page(stage).contains(&panel)).then_some(panel)
}

/// The layers over the page of which something is there.
fn over_the_page(stage: &Stage) -> Vec<Id> {
    let layers = stage
        .window
        .ctx
        .memory(|memory| memory.areas().visible_layer_ids());
    let over = layers.into_iter().filter(|layer| layer.order > Order::Background);
    over.map(|layer| layer.id).collect()
}
