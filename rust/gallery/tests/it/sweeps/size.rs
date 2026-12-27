//! At a zoom factor of 2, no text is cut except the one-line texts of the contracts, every text is twice
//! as large, and nothing is wider than the window.

use std::collections::BTreeSet;

use eframe::egui::{
    Event, Modifiers, MouseWheelSource, MouseWheelUnit, Pos2, Rect, Shape, TouchPhase, Vec2, vec2,
};
use pickman_egui::shared::drawn;

use crate::runner::Fault;
use crate::runner::access;
use crate::runner::stage::{FRAME, Setting, Stage, Window};
use crate::shown::Shown;
use crate::window::{Text, texts, walk};

/// The components whose texts are all on one line, by the names of their pages. They stand in section 1 of
/// `docs/specs/2026-12-26-ui-kit-foundation/contracts/components.md`.
const ONE_LINE: [&str; 4] = ["button", "toggle", "toggle-group", "badge"];

/// The other texts on one line in the same place, by their roles: a tab, a row of a menu and the closed
/// Select. What stands in the panel of a tab or in an open list wraps.
const ONE_LINE_ROLES: [&str; 5] = ["tab", "menuitem", "menuitemcheckbox", "menuitemradio", "combobox"];

/// High enough for every example, in pixels: a page that is higher than its window scrolls.
const HIGH: f32 = 16_000.0;

/// How far two places may lie apart and count as the same, in points: letters stand on whole pixels.
const NEAR: f32 = 0.5;

/// An example at twice the size, in its own window, before its steps and after them.
pub fn holds_at_twice_the_size(shown: &Shown) -> Result<(), Fault> {
    let own = shown.setting()?;
    let at = |factor: f32| Setting {
        // As many points as at a factor of 2, so that everything stands in the same places.
        size: vec2(own.size.x * factor / 2.0, HIGH * factor / 2.0),
        text_scale: factor,
        loops_rest: true,
        ..Setting::default()
    };
    let (mut before, mut stage) = (
        shown.start(&at(1.0), |harness| harness),
        shown.start(&at(2.0), |harness| harness),
    );
    look(shown, &mut before, &mut stage)?;
    if !shown.has_steps() {
        return Ok(());
    }
    // Looking has moved the pointer, so the steps begin with windows of their own.
    before = shown.start(&at(1.0), |harness| harness);
    stage = shown.start(&at(2.0), |harness| harness);
    for stage in [&mut before, &mut stage] {
        shown.go(stage)?;
    }
    look(shown, &mut before, &mut stage).map_err(|fault| format!("after its steps: {fault}"))
}

/// Everything that is wrong at the larger size, in one line.
fn look(shown: &Shown, before: &mut Stage, stage: &mut Stage) -> Result<(), Fault> {
    before.settle()?;
    stage.settle()?;
    let mut faults = too_wide(stage);
    let seen = texts(&stage.window).into_iter();
    let seen: Vec<_> = seen
        .filter(|text| text.opacity > 0.0 && !text.text.trim().is_empty())
        .collect();
    faults.extend(too_small(&texts(&before.window), &seen, before, stage));
    // This moves the pointer and scrolls, so it comes last.
    faults.extend(cut(shown, stage, &seen));
    if faults.is_empty() {
        Ok(())
    } else {
        Err(faults.join("; "))
    }
}

/// What reaches out of the window at its sides.
fn too_wide(stage: &Stage) -> Vec<Fault> {
    let ctx = &stage.window.ctx;
    let window = ctx.content_rect();
    let reaches_out =
        |rect: &Rect| rect.left() < window.left() - NEAR || rect.right() > window.right() + NEAR;
    let mut wide = BTreeSet::new();
    let mut found = |what: &str, width: f32| {
        wide.insert(format!(
            "{what} is wider than the window: {} points, and there are {}",
            width.round(),
            window.width().round()
        ));
    };
    let scene = stage.scene();
    let room = window.shrink2(scene.margin).width();
    if scene.size.x > room + NEAR {
        found("the example", scene.size.x + 2.0 * scene.margin.x);
    }
    let areas = ctx.memory(|memory| {
        let ids = memory.areas().visible_layer_ids().into_iter();
        ids.filter_map(|layer| memory.area_rect(layer.id))
            .collect::<Vec<_>>()
    });
    for area in areas.iter().filter(|area| reaches_out(area)) {
        found("a layer", area.union(window).width());
    }
    for clipped in &stage.window.output().shapes {
        let clip = clipped.clip_rect;
        if clip.left() > window.left() || clip.right() < window.right() {
            // It is cut by something narrower than the window, such as a list that scrolls.
            continue;
        }
        walk(&clipped.shape, &mut |shape| {
            let place = match shape {
                // A shadow may end outside, and a text is looked at by itself.
                Shape::Text(_) | Shape::Mesh(_) | Shape::Noop => return,
                Shape::Rect(rect) if rect.blur_width > 0.0 => return,
                shape => shape.visual_bounding_rect(),
            };
            if place.is_positive() && reaches_out(&place) {
                found("something drawn", place.union(window).width());
            }
        });
    }
    wide.into_iter().collect()
}

/// The texts that are not twice as large as at a factor of 1.
fn too_small(before: &[Text], seen: &[Text], one: &Stage, two: &Stage) -> BTreeSet<Fault> {
    let pixels = |stage: &Stage, text: &Text| text.line * stage.window.ctx.pixels_per_point();
    let mut faults = BTreeSet::new();
    for text in seen {
        let known = before.iter().filter(|known| known.text == text.text);
        let grown: Vec<_> = known
            .map(|known| pixels(two, text) / pixels(one, known))
            .collect();
        // A line is a whole number of pixels high, so it is not twice as high to the last digit.
        let Some(most) = grown.iter().copied().max_by(f32::total_cmp) else {
            continue;
        };
        if !grown.iter().any(|factor| (1.9..=2.1).contains(factor)) {
            faults.insert(format!(
                "the text \"{}\" does not grow with the zoom factor: at 2, it is {most:.2} times as large",
                text.text
            ));
        }
    }
    faults
}

/// The texts that nobody can read to the end.
fn cut(shown: &Shown, stage: &mut Stage, seen: &[Text]) -> BTreeSet<Fault> {
    let mut faults = BTreeSet::new();
    for text in seen {
        let is_clipped = !text.clip.expand(NEAR).contains_rect(text.letters);
        let is_fine = (!text.is_elided && !is_clipped)
            || is_second_copy(&stage.window, seen, text)
            || is_in_a_field(&stage.window, text)
            || (!is_clipped && may_be_elided(shown, &stage.window, text))
            || (!text.is_elided && can_be_scrolled_to(stage, text));
        if !is_fine {
            faults.insert(format!("the text \"{}\" is cut", text.text));
        }
    }
    faults
}

/// Whether the same text stands whole in the same place, and screen readers do not get this one. So a
/// text changes its colour at the edge of the pill that glides below it.
fn is_second_copy(window: &Window, seen: &[Text], text: &Text) -> bool {
    let is_here = |other: &&Text| other.text == text.text && other.place.min.distance(text.place.min) <= NEAR;
    let copies: Vec<_> = seen.iter().filter(is_here).collect();
    let is_whole = |other: &Text| !other.is_elided && other.clip.expand(NEAR).contains_rect(other.letters);
    let announced = access::all(window).into_iter().filter(|node| {
        let is_around = node
            .place(window)
            .is_some_and(|place| place.expand(NEAR).contains(text.place.center()));
        is_around && node.name().as_deref() == Some(&text.text)
    });
    copies.iter().any(|other| is_whole(other)) && announced.count() < copies.len()
}

fn is_in_a_field(window: &Window, text: &Text) -> bool {
    let mut around = around(window, text);
    around.any(|node| node.is_field())
}

/// The nodes that hold a text, seen from where it begins.
fn around<'a>(window: &'a Window, text: &Text) -> impl Iterator<Item = access::Access<'a>> {
    let begins = visible(text).left_center();
    let nodes = access::all(window).into_iter();
    nodes.filter(move |node| {
        let place = node.place(window);
        place.is_some_and(|place| place.expand(NEAR).contains(begins))
    })
}

/// The piece of a text that is drawn, or the edge of its clip that is nearest to it.
fn visible(text: &Text) -> Rect {
    let seen = text.letters.intersect(text.clip);
    if seen.is_positive() {
        return seen;
    }
    Rect::from_min_max(
        text.clip.clamp(text.letters.min),
        text.clip.clamp(text.letters.max),
    )
}

/// Whether a text is one of those that end with an ellipsis when their room is too small.
fn may_be_elided(shown: &Shown, window: &Window, text: &Text) -> bool {
    let is_one_of = |role: &access::Access| ONE_LINE_ROLES.contains(&role.role().as_str());
    if around(window, text).any(|node| is_one_of(&node)) {
        return true;
    }
    match component_of(shown, window, text) {
        // Its option `maxLines` asks for the ellipsis.
        Some(component) if component == "typography" => shown.page != component || shown.sets("maxLines"),
        Some(component) => ONE_LINE.contains(&component.as_str()),
        // A component brings it along, and only a Button or a Toggle is a button.
        None => around(window, text).any(|node| node.role() == "button"),
    }
}

/// The component that a text belongs to, by the name of its page. None when only the component that
/// brings it along knows.
fn component_of(shown: &Shown, window: &Window, text: &Text) -> Option<String> {
    let begins = visible(text).left_center();
    let parts = drawn(&window.ctx).parts.into_iter();
    let innermost = parts
        .filter(|part| part.rect.expand(NEAR).contains(begins))
        .min_by(|one, other| one.rect.area().total_cmp(&other.rect.area()));
    let Some((component, _)) = innermost.as_ref().and_then(|part| part.name.split_once('.')) else {
        return Some(shown.page.clone());
    };
    let component = shown.uses.get(component)?;
    Some(component.to_lowercase().replace(' ', "-"))
}

/// Turns the wheel over a text, and looks whether more of it comes into view. What scrolls is not cut.
fn can_be_scrolled_to(stage: &mut Stage, text: &Text) -> bool {
    let (letters, clip) = (text.letters, text.clip);
    // The way that the content has to go, along each axis on which something is hidden.
    let way = |low: f32, high: f32, clip_low: f32, clip_high: f32| match () {
        () if high > clip_high + NEAR => clip_high - high,
        () if low < clip_low - NEAR => clip_low - low,
        () => 0.0,
    };
    let along = [
        vec2(
            way(letters.left(), letters.right(), clip.left(), clip.right()),
            0.0,
        ),
        vec2(
            0.0,
            way(letters.top(), letters.bottom(), clip.top(), clip.bottom()),
        ),
    ];
    let at = visible(text).center();
    let ways: Vec<_> = along.into_iter().filter(|way| *way != Vec2::ZERO).collect();
    ways.into_iter().all(|way| scrolls(stage, text, at, way))
}

/// Whether a text goes this way when the wheel is turned there.
fn scrolls(stage: &mut Stage, text: &Text, at: Pos2, way: Vec2) -> bool {
    let is_there = |now: &Text| {
        let gone = now.place.min - text.place.min;
        now.text == text.text && (gone * way.normalized()).length() <= NEAR
    };
    let count = |stage: &Stage| texts(&stage.window).iter().filter(|now| is_there(now)).count();
    // What the pointer changes by itself has not been scrolled.
    stage.frame(0.0, vec![Event::PointerMoved(at)]);
    stage.draw();
    let before = count(stage);
    let turn = Event::MouseWheel {
        unit: MouseWheelUnit::Point,
        delta: way,
        phase: TouchPhase::Move,
        source: MouseWheelSource::Unknown,
        modifiers: Modifiers::NONE,
    };
    stage.frame(FRAME, vec![turn]);
    // egui spreads a turn over several frames.
    for _ in 0..30 {
        stage.frame(FRAME, Vec::new());
    }
    count(stage) < before
}
