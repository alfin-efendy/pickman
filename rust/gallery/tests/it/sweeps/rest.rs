//! A page at rest asks for no frame. What it has asked for once at a later time comes first.

use crate::runner::Fault;
use crate::runner::stage::{FRAME, Stage};
use crate::shown::Shown;

/// How many frames are drawn that nobody has asked for. In a little more than a second, a page that asks
/// for a frame only now and then has done so.
const WATCHED: usize = 75;

/// How many later frames may come, one after the other. Each toast of a page asks for one.
const LATER: usize = 20;

/// An example, before its steps and after them. One that moves for ever is left out.
pub fn comes_to_rest(shown: &Shown) -> Result<(), Fault> {
    if shown.moves {
        return Ok(());
    }
    let setting = shown.setting()?;
    rests(&mut shown.start(&setting, |harness| harness))?;
    if !shown.has_steps() {
        return Ok(());
    }
    let mut stage = shown.start(&setting, |harness| harness);
    shown.go(&mut stage)?;
    rests(&mut stage).map_err(|fault| format!("after its steps: {fault}"))
}

/// Whether nobody asks for a frame any more, behind those that were asked for at a later time.
pub fn rests(stage: &mut Stage) -> Result<(), Fault> {
    for _ in 0..=LATER {
        stage.settle()?;
        watch(stage)?;
        let Some(ms) = stage.next() else {
            return Ok(());
        };
        stage.frame(ms, Vec::new());
    }
    Err(format!(
        "it asks for a later frame again and again{}",
        by_whom(stage)
    ))
}

/// Draws frames that nobody has asked for, until the next one is due that somebody has.
fn watch(stage: &mut Stage) -> Result<(), Fault> {
    for _ in 0..WATCHED {
        if stage.next().is_some_and(|ms| ms <= FRAME) {
            return Ok(());
        }
        stage.frame(FRAME, Vec::new());
        if stage.asks || (stage.next().is_none() && !stage.is_at_rest()) {
            return Err(format!(
                "it asks for a frame although nothing comes to an end{}. An example that moves for ever says so with `moves`",
                by_whom(stage)
            ));
        }
    }
    Ok(())
}

/// The places in the code that have asked for the last frame.
fn by_whom(stage: &Stage) -> String {
    let causes = stage.window.ctx.repaint_causes().into_iter();
    let mut places: Vec<_> = causes
        .map(|cause| format!(", in {}:{}", cause.file, cause.line))
        .collect();
    places.sort();
    places.dedup();
    places.concat()
}
