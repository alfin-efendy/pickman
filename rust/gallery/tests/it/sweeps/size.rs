//! At a zoom factor of 2, no text is cut except the one-line texts of the contracts, every text is twice
//! as large, and nothing is wider than the window.

use std::collections::BTreeSet;

use eframe::egui::{
    Event, Modifiers, MouseWheelSource, MouseWheelUnit, Rect, Shape, TouchPhase, Vec2, pos2, vec2,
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
    let seen = texts(&two.window).into_iter();
    let seen: Vec<_> = seen
        .filter(|text| text.opacity > 0.0 && !text.text.trim().is_empty())
        .collect();
    let mut faults = too_wide(&two);
    faults.extend(too_small(&texts(&one.window), &seen, &one, &two));
    faults.extend(cut(shown, &two.window, &seen, open)?);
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
fn cut(shown: &Shown, window: &Window, seen: &[Text], open: Open<'_>) -> Result<BTreeSet<Fault>, Fault> {
    let is_clipped = |text: &Text| !text.clip.expand(NEAR).contains_rect(text.letters);
    let mut unread: Vec<_> = seen
        .iter()
        .filter(|text| text.is_elided || is_clipped(text))
        .filter(|text| !is_second_copy(window, seen, text) && !is_in_a_field(window, text))
        .filter(|text| is_clipped(text) || !may_be_elided(shown, window, text))
        .collect();
    // What scrolls is not cut, but the wheel brings no letters back in place of an ellipsis.
    let clipped: Vec<_> = unread.extract_if(.., |text| !text.is_elided).collect();
    unread.extend(out_of_reach(&clipped, open)?);
    let faults = unread.into_iter();
    Ok(faults
        .map(|text| format!("the text \"{}\" is cut", text.text))
        .collect())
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
    let has_role = |roles: &[&str]| around(window, text).any(|node| roles.contains(&node.role().as_str()));
    if has_role(&ONE_LINE_ROLES) {
        return true;
    }
    match component_of(shown, window, text) {
        // Its option `maxLines` asks for the ellipsis.
        Some(component) if component == "typography" => shown.page != component || shown.sets("maxLines"),
        Some(component) => ONE_LINE.contains(&component.as_str()),
        // Of all components, only Button and Toggle are a button.
        None => has_role(&["button"]),
    }
}

/// The component that a text belongs to, by the name of its page. None for a text of the application, and
/// for one of a component that only the one that brings it along knows.
fn component_of(shown: &Shown, window: &Window, text: &Text) -> Option<String> {
    let begins = visible(text).left_center();
    let parts = drawn(&window.ctx).parts.into_iter();
    let innermost = parts
        .filter(|part| part.rect.expand(NEAR).contains(begins))
        .min_by(|one, other| one.rect.area().total_cmp(&other.rect.area()))?;
    let Some((name, _)) = innermost.name.split_once('.') else {
        return Some(shown.page.clone());
    };
    let component = shown.uses.get(name)?;
    Some(component.to_lowercase().replace(' ', "-"))
}

/// The texts that something cuts on one side.
struct Side<'a> {
    clip: Rect,
    /// Where the content has to go, so that more of them comes into view.
    way: Vec2,
    /// Each with how far it has to go, in points.
    texts: Vec<(&'a Text, f32)>,
}

/// The texts of which the wheel does not bring the hidden end into view.
fn out_of_reach<'a>(clipped: &[&'a Text], open: Open<'_>) -> Result<Vec<&'a Text>, Fault> {
    let mut sides: Vec<Side<'a>> = Vec::new();
    for text in clipped {
        for (way, far) in hidden(text) {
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

/// How far the wheel moves the texts of a side, at most as far as the farthest has to go.
fn reach(stage: &mut Stage, side: &Side<'_>) -> f32 {
    let farthest = side.texts.iter().max_by(|one, other| one.1.total_cmp(&other.1));
    let Some((text, far)) = farthest else { return 0.0 };
    // Level with the text: across its way, a list that scrolls cuts nothing, and its clip goes on.
    let clip = side.clip.intersect(stage.window.ctx.content_rect());
    let (middle, level) = (clip.center(), clip.clamp(text.letters.center()));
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
