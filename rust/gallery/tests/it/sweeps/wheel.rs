//! What the wheel brings into view: a text that a list hides is not cut when the list scrolls to it.

use eframe::egui::accesskit::NodeId;
use eframe::egui::{Event, Modifiers, MouseWheelSource, MouseWheelUnit, Pos2, Rect, TouchPhase, Vec2, pos2};

use super::size::{NEAR, Open};
use super::view::{View, widgets};
use crate::runner::Fault;
use crate::runner::stage::{FRAME, Stage};

/// How far the wheel is turned, in points: to the end of every list.
const FAR: f32 = 100_000.0;

/// How often it is turned at most. A list in another one takes the first turns for itself.
const MOST_TURNS: usize = 5;

/// Something to read that is hidden, as a whole or on some sides.
#[derive(Clone, Debug)]
pub struct Hidden {
    pub text: String,
    /// Where it stands, and the piece of the window that it is drawn in.
    pub place: Rect,
    pub clip: Rect,
    /// Where it has to go, so that more of it comes into view.
    pub ways: Vec<Vec2>,
    /// What moves with it when its list scrolls, and where that stands. None when egui knows no such place.
    pub anchor: Option<(NodeId, Pos2)>,
    /// Whether egui has painted it, though out of sight.
    pub is_painted: bool,
}

/// The ways that a place has to go, so that its clip hides none of it.
pub fn ways(place: Rect, clip: Rect) -> Vec<Vec2> {
    let along = |low: f32, high: f32, axis: Vec2| {
        if high > NEAR {
            Some(-axis)
        } else {
            (low > NEAR).then_some(axis)
        }
    };
    let x = along(clip.left() - place.left(), place.right() - clip.right(), Vec2::X);
    let y = along(clip.top() - place.top(), place.bottom() - clip.bottom(), Vec2::Y);
    x.into_iter().chain(y).collect()
}

/// The edge of a place that hides what has to go this way: the right one of what has to go to the left.
pub fn edge(place: Rect, way: Vec2) -> f32 {
    match (way.x, way.y) {
        (x, _) if x < 0.0 => place.right(),
        (x, _) if x > 0.0 => place.left(),
        (_, y) if y < 0.0 => place.bottom(),
        _ => place.top(),
    }
}

/// Whether a place has gone so far this way that the edge of its clip hides none of it. What has gone out
/// of sight at the other side has a clip that ends where it ends itself.
pub fn is_past(place: Rect, clip: Rect, way: Vec2) -> bool {
    (edge(place, way) - edge(clip, way)) * (way.x + way.y) >= -NEAR
}

/// The place in a clip that is nearest to a point. A clip without a size lies between the edge of an item
/// that is out of sight and the edge of its list, and then it is the one of the list.
pub fn nearest(clip: Rect, to: Pos2) -> Pos2 {
    let near = |low: f32, high: f32, to: f32| if to > high { high } else { to.max(low) };
    pos2(
        near(clip.left(), clip.right(), to.x),
        near(clip.top(), clip.bottom(), to.y),
    )
}

/// What no turn of the wheel brings into view.
pub fn out_of_reach(mut hidden: Vec<Hidden>, open: Open<'_>) -> Result<Vec<Hidden>, Fault> {
    let mut lost = Vec::new();
    while !hidden.is_empty() {
        // A window of its own for each list, because nothing scrolls back by itself.
        let first = hidden.remove(0);
        if first.anchor.is_none() {
            // Nothing that moves holds it.
            lost.push(first);
            continue;
        }
        let mut stage = open(2.0)?;
        let clip = first.clip.intersect(stage.window.ctx.content_rect());
        let over = nearest(clip, first.place.center());
        for way in &first.ways {
            turn(&mut stage, over, *way);
        }
        let view = View::new(&stage);
        // The others in the same list have come with it.
        hidden.retain(|other| !view.has_brought(other));
        if !view.has_brought(&first) {
            lost.push(first);
        }
    }
    Ok(lost)
}

/// Turns the wheel over a place until nothing moves any more.
fn turn(stage: &mut Stage, over: Pos2, way: Vec2) {
    stage.frame(0.0, vec![Event::PointerMoved(over)]);
    for _ in 0..MOST_TURNS {
        let before = widgets(stage);
        let wheel = Event::MouseWheel {
            unit: MouseWheelUnit::Point,
            delta: way * FAR,
            phase: TouchPhase::Move,
            source: MouseWheelSource::Unknown,
            modifiers: Modifiers::NONE,
        };
        stage.frame(FRAME, vec![wheel]);
        // egui spreads a turn over several frames.
        for _ in 0..30 {
            stage.frame(FRAME, Vec::new());
        }
        if widgets(stage) == before {
            return;
        }
    }
}
