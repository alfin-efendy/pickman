//! The cases of `design/vectors/`, which the web and Flutter answer with the same numbers.

use pickman_behavior::accent::{Mode, Surfaces, accent_family};
use pickman_behavior::curve::curve_at;
use pickman_behavior::spring::{MotionStart, Spring, spring_at};
use pickman_tokens::{Color, Colors, Cubic};

use crate::json::Json;

const SPRINGS: &str = include_str!("../../../../../design/vectors/springs.json");
const CURVES: &str = include_str!("../../../../../design/vectors/curves.json");
const ACCENT: &str = include_str!("../../../../../design/vectors/accent.json");

/// A number as the tokens hold it, in 32 bits.
fn token(value: &Json) -> f32 {
    value.number() as f32
}

/// Each case of `springs.json`: its name with its speed, the spring, the start and the case itself.
fn springs(file: &Json) -> Vec<(String, Spring, MotionStart, &Json)> {
    let cases = file.get("cases").list().iter().map(|case| {
        let speed = case.get("velocity").number();
        let spring = Spring {
            stiffness: token(case.get("stiffness")),
            damping: token(case.get("damping")),
            mass: token(case.get("mass")),
        };
        let start = MotionStart {
            position: 0.0,
            target: 1.0,
            speed,
        };
        (
            format!("{} from speed {speed}", case.get("name").text()),
            spring,
            start,
            case,
        )
    });
    cases.collect()
}

#[test]
fn each_position_of_springs_json_is_met() {
    let file = Json::read(SPRINGS);
    let tolerance = file.get("tolerance").number();
    let cases = springs(&file);
    let mut too_far_apart = Vec::new();
    for (name, spring, start, case) in &cases {
        let times = file.get("timesMs").list();
        let positions = case.get("positions").list();
        assert_eq!(times.len(), positions.len(), "{name}");
        for (ms, wanted) in times.iter().zip(positions) {
            let (ms, wanted) = (ms.number(), wanted.number());
            let got = spring_at(*spring, *start, ms).position;
            if (got - wanted).abs() > tolerance {
                too_far_apart.push(format!("{name}, after {ms} ms: {got} against {wanted}"));
            }
        }
    }
    assert_eq!(cases.len(), 18);
    assert!(too_far_apart.is_empty(), "{too_far_apart:#?}");
}

#[test]
fn each_settled_ms_of_springs_json_is_met() {
    let file = Json::read(SPRINGS);
    let mut too_far_apart = Vec::new();
    for (name, spring, start, case) in springs(&file) {
        // As the file defines it: from this millisecond on, the distance to 1 stays at or below 0.01.
        let away = |ms: &i32| (spring_at(spring, start, f64::from(*ms)).position - 1.0).abs() > 0.01;
        let got = (0..3000).rfind(away).map_or(0, |ms| ms + 1);
        let wanted = case.get("settledMs").number();
        if (f64::from(got) - wanted).abs() > 1.0 {
            too_far_apart.push(format!("{name}: {got} against {wanted}"));
        }
    }
    assert!(too_far_apart.is_empty(), "{too_far_apart:#?}");
}

#[test]
fn each_value_of_curves_json_is_met() {
    let file = Json::read(CURVES);
    let tolerance = file.get("tolerance").number();
    let cases = file.get("cases").list();
    let mut too_far_apart = Vec::new();
    for case in cases {
        let name = case.get("name").text();
        let [x1, y1, x2, y2] = case.get("points").list() else {
            panic!("{name} has not four points")
        };
        let points = Cubic::new(token(x1), token(y1), token(x2), token(y2));
        let shares = file.get("at").list();
        let values = case.get("values").list();
        assert_eq!(shares.len(), values.len(), "{name}");
        for (share, wanted) in shares.iter().zip(values) {
            let (share, wanted) = (share.number(), wanted.number());
            let got = curve_at(points, share);
            if (got - wanted).abs() > tolerance {
                too_far_apart.push(format!("{name} at {share}: {got} against {wanted}"));
            }
        }
    }
    assert_eq!(cases.len(), 3);
    assert!(too_far_apart.is_empty(), "{too_far_apart:#?}");
}

/// The colour of `#rrggbb`.
fn color(value: &Json) -> Color {
    let digits = value.text().trim_start_matches('#');
    assert_eq!(digits.len(), 6, "{digits}");
    let channel =
        |at: usize| u8::from_str_radix(&digits[at..at + 2], 16).unwrap_or_else(|e| panic!("{digits}: {e}"));
    Color::new(channel(0), channel(2), channel(4), 0xff)
}

fn channels_apart(a: Color, b: Color) -> u8 {
    let pairs = [(a.r, b.r), (a.g, b.g), (a.b, b.b), (a.a, b.a)];
    pairs.into_iter().map(|(x, y)| x.abs_diff(y)).max().unwrap_or(0)
}

#[test]
fn each_role_of_accent_json_is_met() {
    let file = Json::read(ACCENT);
    let tolerance = file.get("tolerance").number();
    let cases = file.get("cases").list();
    let mut too_far_apart = Vec::new();
    for case in cases {
        let (mode, colors) = match case.get("mode").text() {
            "light" => (Mode::Light, Colors::LIGHT),
            "dark" => (Mode::Dark, Colors::DARK),
            other => panic!("no mode: {other}"),
        };
        let surfaces = Surfaces {
            page: colors.background,
            card: colors.card,
        };
        let family = accent_family(color(case.get("fill")), surfaces, mode);
        for (role, got) in [
            ("fill", family.fill),
            ("on", family.on),
            ("hover", family.hover),
            ("pressed", family.pressed),
            ("text", family.text),
            ("outline", family.outline),
        ] {
            let wanted = color(case.get(role));
            if f64::from(channels_apart(got, wanted)) > tolerance {
                let fill = case.get("fill").text();
                too_far_apart.push(format!("{fill} in {mode:?}, {role}: {got:?} against {wanted:?}"));
            }
        }
    }
    assert_eq!(cases.len(), 34);
    assert!(too_far_apart.is_empty(), "{too_far_apart:#?}");
}
