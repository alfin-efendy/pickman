//! At a zoom factor of 2, no text is cut except the one-line texts of the contracts, every text is twice
//! as large, and nothing is wider than the window.

use core::ptr;
use std::collections::{BTreeMap, BTreeSet};

use eframe::egui::{
    Event, Modifiers, MouseWheelSource, MouseWheelUnit, Pos2, Rect, Shape, TouchPhase, Vec2, pos2, vec2,
};
use pickman_egui::shared::drawn;

use super::view::{View, note_layers};
use crate::runner::Fault;
use crate::runner::access;
use crate::runner::stage::{FRAME, Setting, Stage};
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

/// Opens an example at a zoom factor, always in the same state.
type Open<'a> = &'a dyn Fn(f32) -> Result<Stage, Fault>;

/// An example at twice the size, in its own window, before its steps and after them.
pub fn holds_at_twice_the_size(shown: &Shown) -> Result<(), Fault> {
    let own = shown.setting()?;
    let open = |factor: f32, takes_steps: bool| {
        let setting = Setting {
            // As many points as at a factor of 2, so that everything stands in the same places.
            size: vec2(own.size.x * factor / 2.0, HIGH * factor / 2.0),
            text_scale: factor,
            loops_rest: true,
            ..Setting::default()
        };
        let mut stage = shown.start(&setting, |harness| harness);
        note_layers(&stage.window.ctx);
        if takes_steps {
            shown.go(&mut stage)?;
        }
        stage.settle()?;
        Ok(stage)
    };
    look(shown, &|factor| open(factor, false))?;
    if !shown.has_steps() {
        return Ok(());
    }
    let after = look(shown, &|factor| open(factor, true));
    after.map_err(|fault| format!("after its steps: {fault}"))
}

/// Everything that is wrong at the larger size, in one line.
fn look(shown: &Shown, open: Open<'_>) -> Result<(), Fault> {
    let (one, two) = (open(1.0)?, open(2.0)?);
    let view = View::new(&two);
    let mut faults = too_wide(&two);
    faults.extend(too_small(&texts(&one.window), &view.texts, &one, &two));
    faults.extend(cut(shown, &view, open)?);
    if faults.is_empty() {
        Ok(())
    } else {
        Err(Vec::from_iter(faults).join("; "))
    }
}

/// What reaches out of the window at its sides.
fn too_wide(stage: &Stage) -> BTreeSet<Fault> {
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
    wide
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
fn cut(shown: &Shown, view: &View<'_>, open: Open<'_>) -> Result<BTreeSet<Fault>, Fault> {
    let mut unread = Vec::new();
    let mut clipped = Vec::new();
    for text in &view.texts {
        let mut hidden = hidden(text);
        if hidden.is_empty() && !text.is_elided {
            continue;
        }
        let is_in_a_field = around(view, text).any(|node| node.is_field());
        if is_in_a_field {
            // It may be longer than its field, which follows the caret, but not higher.
            hidden.retain(|(way, _)| way.x == 0.0);
        }
        if is_second_copy(view, text) {
            continue;
        }
        if text.is_elided && !is_in_a_field && !may_be_elided(shown, view, text) {
            // The wheel brings no letters back in place of an ellipsis.
            unread.push(text);
        } else if !hidden.is_empty() {
            clipped.push((text, hidden));
        }
    }
    // What scrolls is not cut.
    unread.extend(out_of_reach(clipped, open)?);
    let faults = unread.into_iter();
    Ok(faults
        .map(|text| format!("the text \"{}\" is cut", text.text))
        .collect())
}

/// Whether the same text with the same end stands in the same place and shows at least as much of itself,
/// and screen readers do not get this one. So a text changes its colour at the edge of the pill that
/// glides below it. The one that shows more is judged for both.
fn is_second_copy(view: &View<'_>, text: &Text) -> bool {
    let is_here = |other: &&Text| {
        other.text == text.text
            && other.place.min.distance(text.place.min) <= NEAR
            && other.letters.max.distance(text.letters.max) <= NEAR
    };
    let shows = |one: &Text, other: &Text| {
        let piece = drawn_piece(other);
        !piece.is_positive() || drawn_piece(one).expand(NEAR).contains_rect(piece)
    };
    let copies: Vec<_> = view.texts.iter().filter(is_here).collect();
    let (before, after) = copies.split_at(copies.iter().take_while(|copy| !ptr::eq(**copy, text)).count());
    // Of two that show the same, the first is judged.
    let is_shown = before.iter().any(|other| shows(other, text))
        || after
            .iter()
            .any(|other| shows(other, text) && !shows(text, other));
    // A tab and the label in it say the same once, and two tabs say it twice.
    let mut announced = BTreeMap::<_, usize>::new();
    for node in access::all(view.window) {
        let place = node.place(view.window);
        if place.is_some_and(|place| place.expand(NEAR).contains(text.place.center()))
            && node.name().as_deref() == Some(&text.text)
        {
            *announced.entry(node.role()).or_default() += 1;
        }
    }
    is_shown && announced.into_values().all(|times| times < copies.len())
}

/// The nodes that hold a text, seen from where it begins. What lies below its panel holds none of it.
fn around<'a>(view: &'a View<'_>, text: &'a Text) -> impl Iterator<Item = access::Access<'a>> {
    let begins = begins(text);
    let nodes = access::all(view.window).into_iter();
    nodes.filter(move |node| {
        let place = node.place(view.window);
        place.is_some_and(|place| place.expand(NEAR).contains(begins)) && view.is_beside_node(text, node)
    })
}

/// The piece of a text that its clip lets through. It has no size when nothing does.
fn drawn_piece(text: &Text) -> Rect {
    text.letters.intersect(text.clip)
}

/// Where a text begins: of the piece that is drawn, or when it is out of sight, of the whole of it.
fn begins(text: &Text) -> Pos2 {
    let piece = drawn_piece(text);
    let piece = if piece.is_positive() { piece } else { text.letters };
    piece.left_center()
}

/// Whether a text is one of those that end with an ellipsis when their room is too small.
fn may_be_elided(shown: &Shown, view: &View<'_>, text: &Text) -> bool {
    let has_role = |roles: &[&str]| around(view, text).any(|node| roles.contains(&node.role().as_str()));
    if has_role(&ONE_LINE_ROLES) {
        return true;
    }
    match component_of(shown, view, text) {
        // Its option `maxLines` asks for the ellipsis.
        Some((component, None)) if component == "typography" => shown.sets("maxLines"),
        Some((component, Some(name))) if component == "typography" => {
            shown.sets_in_fixture(&name, "maxLines")
        }
        Some((component, _)) => ONE_LINE.contains(&component.as_str()),
        // Of all components, only Button and Toggle are a button.
        None => has_role(&["button"]),
    }
}

/// The component that a text belongs to, by the name of its page, and in a fixture the name that it has
/// there. None for a text of the application, and for one of a component that only the one that brings it
/// along knows.
fn component_of(shown: &Shown, view: &View<'_>, text: &Text) -> Option<(String, Option<String>)> {
    let begins = begins(text);
    let parts = drawn(&view.window.ctx).parts.into_iter();
    let innermost = parts
        .filter(|part| part.rect.expand(NEAR).contains(begins) && view.is_beside_part(text, part))
        .min_by(|one, other| one.rect.area().total_cmp(&other.rect.area()))?;
    let Some((name, _)) = innermost.name.split_once('.') else {
        return Some((shown.page.clone(), None));
    };
    let component = shown.uses.get(name)?.to_lowercase().replace(' ', "-");
    Some((component, Some(name.to_owned())))
}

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
fn out_of_reach<'a>(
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

/// The sides on which a text is hidden: where it has to go, and how far.
fn hidden(text: &Text) -> Vec<(Vec2, f32)> {
    let (letters, clip) = (text.letters, text.clip);
    let along = |low: f32, high: f32, axis: Vec2| {
        if high > NEAR {
            Some((-axis, high))
        } else {
            (low > NEAR).then_some((axis, low))
        }
    };
    let x = along(
        clip.left() - letters.left(),
        letters.right() - clip.right(),
        Vec2::X,
    );
    let y = along(
        clip.top() - letters.top(),
        letters.bottom() - clip.bottom(),
        Vec2::Y,
    );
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
    let turn = Event::MouseWheel {
        unit: MouseWheelUnit::Point,
        delta: side.way * *far,
        phase: TouchPhase::Move,
        source: MouseWheelSource::Unknown,
        modifiers: Modifiers::NONE,
    };
    stage.frame(0.0, vec![Event::PointerMoved(over)]);
    stage.frame(FRAME, vec![turn]);
    // egui spreads a turn over several frames.
    for _ in 0..30 {
        stage.frame(FRAME, Vec::new());
    }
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
