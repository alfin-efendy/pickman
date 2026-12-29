//! What a case expects, compared with what the runner found. Each difference is one line that says both.

use eframe::egui::Rect;
use pickman_egui::shared::{Part, drawn};
use serde_json::{Value as Json, json};

use super::Fault;
use super::access::{self, Access};
use super::contract::{Contract, entries, json_of, only_known, unknown};
use super::stage::Stage;

/// How far a size and a place may be from what the case says, in pixels.
const TOLERANCE: f32 = 0.5;

/// Every key that a case can expect, in the order in which the faults are named.
const KEYS: [(&str, Compare); 11] = [
    ("options", options),
    ("events", events),
    ("focus", focus),
    ("visible", visible),
    ("access", access_of_component),
    ("accessOf", access_of_parts),
    ("announced", |expected, seen| {
        one(expected, &json!(seen.stage.announced))
    }),
    ("selection", selection),
    ("size", size),
    ("place", place),
    ("moving", |expected, seen| one(expected, &json!(seen.stage.asks))),
];

type Compare = fn(&Json, Seen<'_>) -> Vec<Fault>;

/// What came out of a case.
#[derive(Clone, Copy)]
struct Seen<'a> {
    contract: &'a Contract,
    stage: &'a Stage,
}

/// What differs from what the case expects.
pub fn compare(expected: &Json, contract: &Contract, stage: &Stage) -> Vec<Fault> {
    let seen = Seen { contract, stage };
    let mut faults = Vec::new();
    if let Err(fault) = only_known(expected, &KEYS.map(|(key, _)| key)) {
        faults.push(fault);
    }
    for (key, compare) in KEYS {
        if let Some(expected) = expected.get(key) {
            let differs = compare(expected, seen).into_iter();
            faults.extend(differs.map(|fault| format!("{key}: {fault}")));
        }
    }
    faults
}

fn one(expected: &Json, found: &Json) -> Vec<Fault> {
    if expected == found {
        Vec::new()
    } else {
        vec![differs(expected, found)]
    }
}

fn differs(expected: &Json, found: &Json) -> Fault {
    format!("expected {}, found {}", shown(expected), shown(found))
}

fn shown(value: &Json) -> String {
    if value.is_null() {
        "nothing".to_owned()
    } else {
        value.to_string()
    }
}

/// The same for each name of a map.
fn each(expected: &Json, compare: impl Fn(&str, &Json) -> Vec<Fault>) -> Vec<Fault> {
    let faults = entries(expected).flat_map(|(name, expected)| {
        let faults = compare(name, expected).into_iter();
        faults.map(move |fault| format!("{name}: {fault}"))
    });
    faults.collect()
}

fn options(expected: &Json, seen: Seen<'_>) -> Vec<Fault> {
    let options = &seen.stage.scene().options;
    each(expected, |name, expected| {
        one(expected, &options.get(name).map_or(Json::Null, json_of))
    })
}

fn events(expected: &Json, seen: Seen<'_>) -> Vec<Fault> {
    let events = &seen.stage.scene().events;
    let found = json!(events);
    if *expected == found {
        return Vec::new();
    }
    let mut too_many = events.clone();
    let mut why = Vec::new();
    for event in expected.as_array().into_iter().flatten() {
        match too_many.iter().position(|other| other == event) {
            Some(at) => drop(too_many.remove(at)),
            None => why.push(format!("{event} is missing")),
        }
    }
    why.extend(too_many.iter().map(|event| format!("{event} is too many")));
    if why.is_empty() {
        why.push("they are out of order".to_owned());
    }
    vec![format!("{}: {}", differs(expected, &found), why.join(", "))]
}

fn focus(expected: &Json, seen: Seen<'_>) -> Vec<Fault> {
    let focused = seen.stage.focused();
    let parts = drawn(&seen.stage.window.ctx).parts;
    // A part inside another one may stand for the same control.
    let names: Vec<_> = parts
        .iter()
        .filter(|part| Some(part.id) == focused)
        .map(|part| part.name.as_str())
        .collect();
    let holds = match expected.as_str() {
        Some(name) => names.contains(&name),
        None => focused.is_none(),
    };
    if holds {
        return Vec::new();
    }
    let found = match (names.first(), focused) {
        (Some(name), _) => name,
        (None, Some(_)) => "something that is no part",
        (None, None) => "nothing",
    };
    let expected = expected.as_str().unwrap_or("nothing");
    vec![format!("expected {expected}, found {found}")]
}

fn visible(expected: &Json, seen: Seen<'_>) -> Vec<Fault> {
    each(expected, |name, expected| {
        let is_seen = seen.stage.part(name).is_some_and(|part| part.seen.is_some());
        one(expected, &json!(is_seen))
    })
}

fn access_of_component(expected: &Json, seen: Seen<'_>) -> Vec<Fault> {
    let role = expected["role"].as_str();
    let found = access::of_component(&seen.stage.window, seen.contract, role);
    access_tree(expected, found)
}

fn access_of_parts(expected: &Json, seen: Seen<'_>) -> Vec<Fault> {
    of_parts(expected, seen, |part, expected| {
        access_tree(expected, access::of_part(&seen.stage.window, &part))
    })
}

fn access_tree(expected: &Json, found: Option<Access<'_>>) -> Vec<Fault> {
    each(expected, |key, expected| {
        // What a screen reader does not get at all has no role either.
        let is_silent = found.is_none() && key == "role" && *expected == json!("none");
        if is_silent {
            return Vec::new();
        }
        match found.map_or(Some(Json::Null), |access| access.read(key)) {
            Some(found) => one(expected, &found),
            None => vec![unknown(key)],
        }
    })
}

/// The same for something that a part has. One that is not there is a fault.
fn of_parts(expected: &Json, seen: Seen<'_>, compare: impl Fn(Part, &Json) -> Vec<Fault>) -> Vec<Fault> {
    each(expected, |name, expected| match seen.stage.part(name) {
        Some(part) => compare(part, expected),
        None => vec!["there is no such part on the screen".to_owned()],
    })
}

fn selection(expected: &Json, seen: Seen<'_>) -> Vec<Fault> {
    let focused = seen.stage.focused();
    let selected = focused.and_then(|id| access::selection(&seen.stage.window, id));
    one(expected, &json!(selected))
}

fn size(expected: &Json, seen: Seen<'_>) -> Vec<Fault> {
    of_parts(expected, seen, |part, expected| {
        let place = seen.stage.place(&part);
        each(expected, |way, expected| {
            let found = match way {
                "width" => place.width(),
                "height" => place.height(),
                _ => return vec![unknown(way)],
            };
            let wanted = expected.as_f64().unwrap_or(f64::NAN) as f32;
            if (found - wanted).abs() <= TOLERANCE {
                return Vec::new();
            }
            vec![format!("expected {expected}, found {}", number(found))]
        })
    })
}

fn place(expected: &Json, seen: Seen<'_>) -> Vec<Fault> {
    let relations = expected.as_array().into_iter().flatten();
    relations
        .filter_map(|relation| relate(relation, seen.stage))
        .collect()
}

fn relate(relation: &Json, stage: &Stage) -> Option<Fault> {
    let [name, how, other] = [0, 1, 2].map(|index| relation[index].as_str().unwrap_or_default());
    let said = format!("expected {name} {how} {other}");
    let find = |name: &str| {
        let part = stage.part(name);
        let place = part.map(|part| stage.place(&part));
        place.ok_or_else(|| format!("{said}: there is no part {name} on the screen"))
    };
    let (one, two) = match (find(name), find(other)) {
        (Ok(one), Ok(two)) => (one, two),
        (Err(fault), _) | (_, Err(fault)) => return Some(fault),
    };
    let holds = match how {
        "above" => one.bottom() <= two.top() + TOLERANCE,
        "below" => one.top() >= two.bottom() - TOLERANCE,
        // In egui everything goes from left to right.
        "before" => one.right() <= two.left() + TOLERANCE,
        "after" => one.left() >= two.right() - TOLERANCE,
        "inside" => two.expand(TOLERANCE).contains_rect(one),
        _ => return Some(unknown(how)),
    };
    (!holds).then(|| {
        format!(
            "{said}, found {name} at {} and {other} at {}",
            corners(one),
            corners(two)
        )
    })
}

fn corners(place: Rect) -> String {
    let [left, top, right, bottom] = [place.left(), place.top(), place.right(), place.bottom()].map(number);
    format!("{left}, {top} to {right}, {bottom}")
}

/// A number as a person writes it: two digits behind the point at most.
fn number(value: f32) -> String {
    ((value * 100.0).round() / 100.0).to_string()
}
