//! What the wheel brings into view: a text that a list hides is not cut when the list scrolls to it.

use eframe::egui::{Event, Modifiers, MouseWheelSource, MouseWheelUnit, Pos2, Rect, TouchPhase, Vec2, pos2};

use super::size::{NEAR, Open};
use super::view::{Unpainted, View};
use crate::runner::Fault;
use crate::runner::stage::{FRAME, Stage};
use crate::window::{Text, texts};

/// The texts that something cuts on one side.
struct Side<'a> {
    clip: Rect,
    /// Where the content has to go, so that more of them comes into view.
    way: Vec2,
    /// Each with how far it has to go, in points.
    texts: Vec<(&'a Text, f32)>,
}

/// The texts of which the wheel does not bring the hidden end into view. Each comes with the sides on which
/// it is hidden.
pub fn out_of_reach<'a>(
    clipped: Vec<(&'a Text, Vec<(Vec2, f32)>)>,
    open: Open<'_>,
) -> Result<Vec<&'a Text>, Fault> {
    let mut sides: Vec<Side<'a>> = Vec::new();
    for (text, hidden) in clipped {
        for (way, far) in hidden {
            match sides
                .iter_mut()
                .find(|side| side.clip == text.clip && side.way == way)
            {
                Some(side) => side.texts.push((text, far)),
                None => sides.push(Side {
                    clip: text.clip,
                    way,
                    texts: vec![(text, far)],
                }),
            }
        }
    }
    let mut lost = Vec::new();
    for side in sides {
        // A window of its own for each, because nothing scrolls back by itself.
        let reach = reach(&mut open(2.0)?, &side);
        let texts = side.texts.into_iter();
        lost.extend(texts.filter(|(_, far)| *far > reach + NEAR).map(|(text, _)| text));
    }
    Ok(lost)
}

/// The sides on which a clip hides a place: where it has to go, and how far.
pub fn hidden(place: Rect, clip: Rect) -> Vec<(Vec2, f32)> {
    let along = |low: f32, high: f32, axis: Vec2| {
        if high > NEAR {
            Some((-axis, high))
        } else {
            (low > NEAR).then_some((axis, low))
        }
    };
    let x = along(clip.left() - place.left(), place.right() - clip.right(), Vec2::X);
    let y = along(clip.top() - place.top(), place.bottom() - clip.bottom(), Vec2::Y);
    x.into_iter().chain(y).collect()
}

/// The place in a clip that is nearest to a point. A clip without a size lies between the edge of an item
/// that is out of sight and the edge of its list, and then it is the one of the list.
fn nearest(clip: Rect, to: Pos2) -> Pos2 {
    let near = |low: f32, high: f32, to: f32| if to > high { high } else { to.max(low) };
    pos2(
        near(clip.left(), clip.right(), to.x),
        near(clip.top(), clip.bottom(), to.y),
    )
}

/// How far the wheel moves the texts of a side, at most as far as the farthest has to go.
fn reach(stage: &mut Stage, side: &Side<'_>) -> f32 {
    let farthest = side.texts.iter().max_by(|one, other| one.1.total_cmp(&other.1));
    let Some((text, far)) = farthest else { return 0.0 };
    // Level with the text: across its way, a list that scrolls cuts nothing, and its clip goes on.
    let clip = side.clip.intersect(stage.window.ctx.content_rect());
    let level = nearest(clip, text.letters.center());
    // The clip of an item that is out of sight has no size, and only the edge of its list is known.
    let middle = if clip.is_positive() { clip.center() } else { level };
    let over = if side.way.x == 0.0 {
        pos2(level.x, middle.y)
    } else {
        pos2(middle.x, level.y)
    };
    turn(stage, over, side.way * *far);
    let now = texts(&stage.window);
    let is_at = |text: &Text, gone: Vec2| {
        let same = now.iter().filter(|now| now.text == text.text);
        same.into_iter()
            .any(|now| now.place.min.distance(text.place.min + gone) <= NEAR)
    };
    // Another text may say the same, so the way counts that most of them have gone.
    let ways = now.iter().filter(|now| now.text == text.text);
    let ways = ways.map(|now| (now.place.min - text.place.min).dot(side.way));
    let most = ways.max_by_key(|way| {
        let gone = side.way * *way;
        side.texts.iter().filter(|(text, _)| is_at(text, gone)).count()
    });
    most.unwrap_or_default()
}

/// Turns the wheel over a place, so that what stands there moves by so much.
fn turn(stage: &mut Stage, over: Pos2, by: Vec2) {
    let wheel = Event::MouseWheel {
        unit: MouseWheelUnit::Point,
        delta: by,
        phase: TouchPhase::Move,
        source: MouseWheelSource::Unknown,
        modifiers: Modifiers::NONE,
    };
    stage.frame(0.0, vec![Event::PointerMoved(over)]);
    stage.frame(FRAME, vec![wheel]);
    // egui spreads a turn over several frames.
    for _ in 0..30 {
        stage.frame(FRAME, Vec::new());
    }
}

/// The names of the nodes that no turn of the wheel brings into view.
pub fn nodes_out_of_reach(mut hidden: Vec<Unpainted>, open: Open<'_>) -> Result<Vec<String>, Fault> {
    let mut lost = Vec::new();
    while let Some(first) = hidden.first().cloned() {
        let mut stage = open(2.0)?;
        for (way, _) in &first.hidden {
            // As far as any of them has to go, because the others may stand in the same list.
            let ways = hidden.iter().flat_map(|node| &node.hidden);
            let far = ways.filter(|(other, _)| other == way).map(|(_, far)| *far);
            let clip = first.clip.intersect(stage.window.ctx.content_rect());
            let over = nearest(clip, first.place.center());
            turn(&mut stage, over, *way * far.fold(0.0, f32::max));
        }
        let view = View::new(&stage);
        if !view.has_brought(&first) {
            lost.push(first.name.clone());
        }
        hidden.retain(|node| node.id != first.id && !view.has_brought(node));
    }
    Ok(lost)
}
