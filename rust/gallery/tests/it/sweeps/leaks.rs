//! A panel that has opened and closed many times leaves no more behind than after the first time: no value in the
//! memory of egui or of the kit, no layer, and nobody who asks for a frame.

use pickman_egui::shared::remembered;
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

/// It opens, turns round twice while it leaves, and closes. When nothing stands over the page while it is open,
/// the whole sweep would say nothing.
fn turn(stage: &mut Stage) -> Result<(), Fault> {
    let mut shown = Vec::new();
    for (is_open, ms) in [
        (true, LONG),
        (false, 3.0 * FRAME),
        (true, 2.0 * FRAME),
        (false, LONG),
    ] {
        stage.scene_mut().options.set("open", is_open);
        // What a frame begins, the next one ends.
        stage.frame(FRAME, Vec::new());
        stage.frame(ms, Vec::new());
        stage.frame(FRAME, Vec::new());
        shown.push(Count::of(stage).visible);
    }
    let closed = shown.last().copied().unwrap_or_default();
    if shown.first().is_none_or(|open| *open <= closed) {
        return Err("nothing opens when `open` is set".into());
    }
    Ok(())
}
