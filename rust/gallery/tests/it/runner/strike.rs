//! Where a step strikes a part with the pointer, as `AGENTS.md` says under "The point that a step strikes".

use core::iter;

use eframe::egui::{Context, Id, LayerId, Pos2, Rect, Vec2, vec2};
use pickman_egui::shared::{Part, drawn};

use super::Fault;
use super::stage::Stage;

/// Outwards from the middle, as shares of the way to an edge: the sides first, then the corners.
const WAYS: [Vec2; 8] = [
    vec2(0.0, -1.0),
    vec2(0.0, 1.0),
    vec2(-1.0, 0.0),
    vec2(1.0, 0.0),
    vec2(-1.0, -1.0),
    vec2(1.0, -1.0),
    vec2(-1.0, 1.0),
    vec2(1.0, 1.0),
];

/// Two edges as near as this are one.
const NEAR: f32 = 0.5;

/// The middle of a place, then points further and further out, up to one point from its edge.
fn points_in(place: Rect) -> Vec<Pos2> {
    let most = (place.size() / 2.0 - Vec2::splat(1.0)).max(Vec2::ZERO);
    let further = [0.25, 0.5, 0.75, 1.0].into_iter();
    let further = further.flat_map(|share| WAYS.map(|way| place.center() + way * share * most));
    iter::once(place.center()).chain(further).collect()
}

/// Where egui has drawn a part.
struct Place {
    /// The panel that it stands in, or the page.
    panel: Option<LayerId>,
    /// How far in front that panel stands, and how late the part comes within it.
    depth: usize,
    order: (usize, usize),
    takes_press: bool,
}

/// What stands at a point besides the part that a step strikes.
#[derive(Clone, Copy, PartialEq)]
enum Other<'a> {
    Nothing,
    /// A part that belongs to this one, or one that lets the press through.
    Inside,
    /// Another part, which gets the press.
    Over(&'a str),
}

impl Place {
    /// None for what has no place in egui.
    fn of(ctx: &Context, id: Id) -> Option<Self> {
        let (layer, late, takes_press) = ctx.viewport(|viewport| {
            let widgets = &viewport.prev_pass.widgets;
            let (layer, late) = widgets.order(id)?;
            let sense = widgets.get(id)?.sense;
            Some((layer, late, sense.senses_click() || sense.senses_drag()))
        })?;
        let panel = panel_of(ctx, layer);
        let position = |layer| ctx.memory(|memory| memory.layer_ids().position(|one| one == layer));
        Some(Self {
            panel,
            // The page lies behind all of them.
            depth: panel.and_then(position).map_or(0, |at| at + 1),
            order: (position(layer).unwrap_or_default(), late),
            takes_press,
        })
    }
}

/// The panel that a layer belongs to. A layer that a part is only moved in has none of its own, and the page
/// is no panel.
fn panel_of(ctx: &Context, layer: LayerId) -> Option<LayerId> {
    ctx.memory(|memory| {
        let around = |layer: &LayerId| memory.areas().parent_layer(*layer);
        iter::successors(Some(layer), around).find(|layer| memory.area_rect(layer.id).is_some())
    })
}

impl Stage {
    /// The point at which a step strikes a part. It is one of the part itself, else one of what stands inside
    /// it, else one that no other part lies over, and of each the one nearest to the middle. A part that no
    /// press reaches, such as a scrim that only looks, is struck beside the parts that stand in it.
    pub fn strike(&mut self, name: &str) -> Result<Pos2, Fault> {
        let seen = self.reach(name)?;
        let part = self
            .part(name)
            .ok_or_else(|| format!("there is no part {name}"))?;
        let ctx = &self.window.ctx;
        let own = Place::of(ctx, part.id);
        let others: Vec<_> = drawn(ctx)
            .parts
            .into_iter()
            .filter(|other| other.name != part.name)
            .map(|other| (Place::of(ctx, other.id), other))
            .collect();
        let points: Vec<_> = points_in(seen)
            .into_iter()
            .map(|at| {
                let top = ctx.layer_id_at(at).and_then(|layer| panel_of(ctx, layer));
                let is_reached = own.as_ref().is_some_and(|own| own.panel == top);
                let there = others
                    .iter()
                    .filter(|(_, other)| other.seen.is_some_and(|seen| seen.contains(at)));
                let mut found = Other::Nothing;
                for (place, other) in there {
                    match lying(&part, own.as_ref(), other, place.as_ref(), top) {
                        Other::Nothing => {}
                        over @ Other::Over(_) => {
                            found = over;
                            break;
                        }
                        Other::Inside => found = Other::Inside,
                    }
                }
                (at, is_reached, found)
            })
            .collect();
        let is_shut_off = !points.iter().any(|(_, is_reached, _)| *is_reached);
        let first = |reached: bool, wanted: Other<'_>| {
            let mut points = points.iter();
            points.find(|(_, is_reached, found)| (*is_reached || !reached) && *found == wanted)
        };
        let best = first(!is_shut_off, Other::Nothing)
            .or_else(|| first(!is_shut_off, Other::Inside))
            .or_else(|| first(false, Other::Nothing))
            .or_else(|| first(false, Other::Inside));
        match (best, points.first()) {
            (Some((at, ..)), _) => Ok(*at),
            (None, Some((_, _, Other::Over(other)))) => Err(format!("{name} lies under {other}")),
            _ => Ok(seen.center()),
        }
    }
}

/// How another part lies to the one that is struck, at a point that both hold.
fn lying<'a>(
    part: &Part,
    own: Option<&Place>,
    other: &'a Part,
    place: Option<&Place>,
    top: Option<LayerId>,
) -> Other<'a> {
    let is_within = part.rect.expand(NEAR).contains_rect(other.rect);
    let (Some(own), Some(place)) = (own, place) else {
        return if is_within { Other::Inside } else { Other::Nothing };
    };
    if place.panel != own.panel {
        return match place.depth > own.depth {
            false => Other::Nothing,
            // A panel such as a tooltip lets the press through.
            true if place.panel == top => Other::Over(&other.name),
            true => Other::Inside,
        };
    }
    if is_within {
        return Other::Inside;
    }
    // What holds this part, or ends beside it, is often marked after it. It is in the way only when it takes
    // the press from it. A part that takes none, such as a label, leaves that to its row.
    let is_later = place.order > own.order;
    if is_later && place.takes_press && own.takes_press {
        return Other::Over(&other.name);
    }
    let is_around = other.rect.expand(NEAR).contains_rect(part.rect);
    if is_later && !is_around {
        Other::Inside
    } else {
        Other::Nothing
    }
}
