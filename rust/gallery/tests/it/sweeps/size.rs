//! At a zoom factor of 2, no text is cut except the one-line texts of the contracts, every text is twice
//! as large, nothing is wider than the window, and no panel leaves it.

use core::ptr;
use std::collections::{BTreeMap, BTreeSet};

use eframe::egui::epaint::ClippedShape;
use eframe::egui::{LayerId, Pos2, Rangef, Rect, Shape, vec2};
use pickman_egui::shared::drawn;

use super::view::{View, note_layers};
use super::wheel::{out_of_reach, ways};
use crate::runner::Fault;
use crate::runner::access;
use crate::runner::stage::{Setting, Stage};
use crate::shown::Shown;
use crate::window::{Text, texts, walk};

/// The components whose texts are all on one line, by the names of their pages. They stand in section 1 of
/// `docs/specs/2026-12-26-ui-kit-foundation/contracts/components.md`. The texts beside the Input of an Input Group
/// leave it half of the room.
pub const ONE_LINE: [&str; 5] = ["button", "toggle", "toggle-group", "badge", "input-group"];

/// The component whose option `maxLines` lets a text of several lines end with an ellipsis.
pub const SEVERAL_LINES: &str = "typography";

/// The other texts on one line in the same place, by their roles: a tab, a row of a menu and the closed
/// Select. What stands in the panel of a tab or in an open list wraps.
const ONE_LINE_ROLES: [&str; 5] = ["tab", "menuitem", "menuitemcheckbox", "menuitemradio", "combobox"];

/// High enough for every example, in pixels: a page that is higher than its window scrolls.
const HIGH: f32 = 16_000.0;

/// How far two places may lie apart and count as the same, in points: letters stand on whole pixels.
pub const NEAR: f32 = 0.5;

/// How high a window is.
#[derive(Clone, Copy, PartialEq)]
enum Height {
    /// As high as every page, which scrolls.
    OfPage,
    /// As high as the example asks. What stands over its page does not scroll with it.
    OfWindow,
}

/// Opens an example at a zoom factor, always in the same state.
pub type Open<'a> = &'a dyn Fn(f32) -> Result<Stage, Fault>;

/// An example at twice the size, in its own window, before its steps and after them.
pub fn holds_at_twice_the_size(shown: &Shown) -> Result<(), Fault> {
    let own = shown.setting()?;
    let open = |height: Height, factor: f32, takes_steps: bool| {
        let of_page = height == Height::OfPage;
        let high = if of_page { HIGH } else { own.size.y };
        let setting = Setting {
            // As many points as at a factor of 2, so that everything stands in the same places.
            size: vec2(own.size.x, high) * factor / 2.0,
            text_scale: factor,
            loops_rest: true,
            page_scrolls: !of_page,
            ..Setting::default()
        };
        let mut stage = shown.start(&setting, |harness| harness);
        note_layers(&stage.window.ctx);
        if takes_steps {
            let taken = shown.go(&mut stage);
            // A menu that scrolls in so low a window may hide the row that a step needs. What it looks like
            // until then counts, and the higher window tells whether every step can be taken.
            if of_page {
                taken?;
            }
        }
        stage.settle()?;
        Ok(stage)
    };
    let look = |takes_steps: bool| {
        let mut faults = look(shown, &|factor| open(Height::OfPage, factor, takes_steps))?;
        faults.extend(look_at_panels(shown, &|factor| {
            open(Height::OfWindow, factor, takes_steps)
        })?);
        if faults.is_empty() {
            Ok(())
        } else {
            Err(Vec::from_iter(faults).join("; "))
        }
    };
    look(false)?;
    if !shown.has_steps() {
        return Ok(());
    }
    look(true).map_err(|fault| format!("after its steps: {fault}"))
}

/// Everything that is wrong at the larger size.
fn look(shown: &Shown, open: Open<'_>) -> Result<BTreeSet<Fault>, Fault> {
    let (one, two) = (open(1.0)?, open(2.0)?);
    let view = View::new(&two);
    let mut faults = too_wide(&two);
    faults.extend(too_small(&texts(&one.window), &view.texts, &one, &two));
    faults.extend(cut(shown, &view, open)?);
    Ok(faults)
}

/// What is wrong with the panels in the window as it is. The page is not looked at, because it scrolls.
fn look_at_panels(shown: &Shown, open: Open<'_>) -> Result<BTreeSet<Fault>, Fault> {
    let stage = open(2.0)?;
    let view = View::of_panels(&stage);
    let outside = outside(&stage, &view);
    if outside.is_empty() {
        cut(shown, &view, open)
    } else {
        // Whatever is cut there is cut because of it.
        Ok(outside)
    }
}

/// The panels that reach out of the window on any side.
fn outside(stage: &Stage, view: &View<'_>) -> BTreeSet<Fault> {
    let window = stage.window.ctx.content_rect();
    let mut panels = areas(stage);
    for (panel, clipped) in view.shapes_of_panels() {
        let clip = clipped.clip_rect;
        if clip.top() > window.top() || clip.bottom() < window.bottom() {
            // It is cut by something lower than the window, such as a list that scrolls.
            continue;
        }
        // A list that scrolls sideways cuts only there. What is wider than the window is named elsewhere.
        let sides = Rect::from_x_y_ranges(clip.x_range(), Rangef::EVERYTHING);
        outlines(clipped, &mut |place| {
            let place = place.intersect(sides);
            match panels.iter_mut().find(|(known, _)| *known == panel) {
                _ if !place.is_positive() => (),
                Some((_, whole)) => *whole = whole.union(place),
                None => panels.push((panel, place)),
            }
        });
    }
    let outside = panels
        .into_iter()
        .filter(|(_, place)| !window.expand(NEAR).contains_rect(*place));
    outside
        .map(|(_, place)| {
            format!(
                "a panel does not stand in its window of {} by {} points: it goes from {} to {} across and from {} to {} down",
                window.width().round(),
                window.height().round(),
                place.left().round(),
                place.right().round(),
                place.top().round(),
                place.bottom().round(),
            )
        })
        .collect()
}

/// The places in the window of all layers that were drawn and hold something.
fn areas(stage: &Stage) -> Vec<(LayerId, Rect)> {
    let ctx = &stage.window.ctx;
    let layers = ctx.memory(|memory| memory.areas().visible_layer_ids());
    let places = layers.into_iter().filter_map(|layer| {
        let to_window = ctx.layer_transform_to_global(layer).unwrap_or_default();
        let place = to_window * ctx.memory(|memory| memory.area_rect(layer.id))?;
        place.is_positive().then_some((layer, place))
    });
    places.collect()
}

/// The places of what a shape draws, without shadows, which may end outside. A text is looked at by itself.
fn outlines(clipped: &ClippedShape, see: &mut impl FnMut(Rect)) {
    walk(&clipped.shape, &mut |shape| {
        let place = match shape {
            Shape::Text(_) | Shape::Mesh(_) | Shape::Noop => return,
            Shape::Rect(rect) if rect.blur_width > 0.0 => return,
            shape => shape.visual_bounding_rect(),
        };
        if place.is_positive() {
            see(place);
        }
    });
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
    for (_, area) in areas(stage).iter().filter(|(_, area)| reaches_out(area)) {
        found("a layer", area.union(window).width());
    }
    for clipped in &stage.window.output().shapes {
        let clip = clipped.clip_rect;
        if clip.left() > window.left() || clip.right() < window.right() {
            // It is cut by something narrower than the window, such as a list that scrolls.
            continue;
        }
        outlines(clipped, &mut |place| {
            if reaches_out(&place) {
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
    let mut unread = BTreeSet::new();
    // What the wheel brings into view is not cut.
    let mut hidden = view.hidden_nodes();
    for text in &view.texts {
        let mut ways = ways(text.letters, text.clip);
        if ways.is_empty() && !text.is_elided {
            continue;
        }
        let is_in_a_field = around(view, text).any(|node| node.is_field());
        if is_in_a_field {
            // It may be longer than its field, which follows the caret, but not higher.
            ways.retain(|way| way.x == 0.0);
        }
        if is_second_copy(view, text) {
            continue;
        }
        if text.is_elided && !is_in_a_field && !may_be_elided(shown, view, text) {
            // The wheel brings no letters back in place of an ellipsis.
            unread.insert(text.text.clone());
        } else if !ways.is_empty() {
            hidden.push(view.hidden_text(text, ways));
        }
    }
    let lost = out_of_reach(hidden, open)?;
    unread.extend(lost.into_iter().map(|hidden| hidden.text));
    let faults = unread.into_iter();
    Ok(faults.map(|text| format!("the text \"{text}\" is cut")).collect())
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
pub fn begins(text: &Text) -> Pos2 {
    let piece = drawn_piece(text);
    let piece = if piece.is_positive() { piece } else { text.letters };
    piece.left_center()
}

/// Whether a text is one of those that end with an ellipsis when their room is too small.
fn may_be_elided(shown: &Shown, view: &View<'_>, text: &Text) -> bool {
    let has_role = |roles: &[&str]| around(view, text).any(|node| roles.contains(&node.role().as_str()));
    if has_role(&["tooltip"]) {
        // It is there to show the whole of a text that was cut, and may belong to that component.
        return false;
    }
    if has_role(&ONE_LINE_ROLES) {
        return true;
    }
    match component_of(shown, view, text) {
        // Its option `maxLines` asks for the ellipsis.
        Some((component, None)) if component == SEVERAL_LINES => shown.sets("maxLines"),
        Some((component, Some(name))) if component == SEVERAL_LINES => {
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
    Some((page_of(shown.uses.get(name)?), Some(name.to_owned())))
}

/// The name of the page of a component that a contract names: `toggle-group` for `ToggleGroup`.
pub fn page_of(component: &str) -> String {
    let mut page = String::new();
    for letter in component.chars() {
        if letter.is_uppercase() && !page.is_empty() {
            page.push('-');
        }
        page.extend(letter.to_lowercase());
    }
    page
}
