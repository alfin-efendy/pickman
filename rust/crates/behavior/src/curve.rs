//! The curve of a movement that takes a fixed time. Its cases stand in `design/vectors/curves.json`.

use pickman_tokens::Cubic;

/// The value of a curve at a share of its duration: exactly 0 up to the start, exactly 1 from the
/// end on. `x1` and `x2` of the curve lie between 0 and 1.
#[must_use]
pub fn curve_at(points: Cubic, share: f64) -> f64 {
    if share <= 0.0 {
        return 0.0;
    }
    if share >= 1.0 {
        return 1.0;
    }
    coordinate(points.y1, points.y2, parameter_at(points, share))
}

/// How fast the value of a curve grows with the share. Where the curve stands upright, 0, not infinite.
pub(crate) fn curve_slope_at(points: Cubic, share: f64) -> f64 {
    let u = parameter_at(points, share.clamp(0.0, 1.0));
    let across = growth(points.x1, points.x2, u);
    if across > 1e-6 {
        growth(points.y1, points.y2, u) / across
    } else {
        0.0
    }
}

/// One coordinate of the curve at `u`, its own parameter, for the control points `first` and `second`.
fn coordinate(first: f32, second: f32, u: f64) -> f64 {
    let rest = 1.0 - u;
    3.0 * rest * rest * u * f64::from(first) + 3.0 * rest * u * u * f64::from(second) + u * u * u
}

/// How fast `coordinate` grows with `u`.
fn growth(first: f32, second: f32, u: f64) -> f64 {
    let (first, second) = (f64::from(first), f64::from(second));
    let rest = 1.0 - u;
    3.0 * rest * rest * first + 6.0 * rest * u * (second - first) + 3.0 * u * u * (1.0 - second)
}

/// The parameter at which the curve has the x of `share`, found by halving the interval 50 times.
fn parameter_at(points: Cubic, share: f64) -> f64 {
    let (mut low, mut high) = (0.0, 1.0);
    for _ in 0..50 {
        let middle = (low + high) / 2.0;
        if coordinate(points.x1, points.x2, middle) < share {
            low = middle;
        } else {
            high = middle;
        }
    }
    (low + high) / 2.0
}

#[cfg(test)]
mod tests {
    use super::curve_at;
    use pickman_tokens::Motion;

    #[test]
    fn before_the_start_it_is_exactly_0() {
        assert_eq!(curve_at(Motion::BASE.curve_out, -0.5), 0.0);
    }

    #[test]
    fn at_the_end_and_after_it_it_is_exactly_1() {
        assert_eq!(curve_at(Motion::BASE.curve_out, 1.0), 1.0);
        assert_eq!(curve_at(Motion::BASE.curve_out, 1.5), 1.0);
    }
}
