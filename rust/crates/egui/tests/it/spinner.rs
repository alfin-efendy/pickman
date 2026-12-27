//! Spinner: how it turns, how it pulses under reduced motion, and what a screen reader gets.

use egui::accesskit::{Live, Node, Role};
use egui::epaint::{ColorMode, PathShape};
use egui::{Color32, Context, Pos2, RawInput, Rect, Shape, Ui, pos2, vec2};
use pickman_egui::shared::spinner_ring;
use pickman_egui::theme::color32;
use pickman_egui::{Color, Mode, MotionPreference, Spinner, SpinnerSize, Theme, Words};
use pickman_tokens::Colors;

use crate::frames::{Frame, frame, rested};

const SKY: Color = Color::new(0x02, 0x85, 0xf7, 0xff);

fn with_motion(motion: MotionPreference) -> Context {
    let ctx = rested();
    let theme = Theme {
        mode: Mode::Light,
        motion,
        ..Theme::default()
    };
    theme.apply(&ctx);
    // The new theme asks for a frame of its own.
    frame(&ctx, 1.0, |_| ());
    frame(&ctx, 2.0, |_| ());
    ctx
}

/// An arc as it is painted.
#[derive(Clone, Debug)]
struct Arc {
    /// Where its middle stands on the ring, in degrees from the top, clockwise.
    at: f32,
    /// How much of the ring it takes, in degrees.
    length: f32,
    /// From the middle of the ring to the middle of its line.
    radius: f32,
    width: f32,
    color: Color32,
}

fn arc(path: &PathShape, center: Pos2) -> Arc {
    let angles = path.points.iter().map(|point| {
        let from = *point - center;
        from.x.atan2(-from.y).to_degrees()
    });
    let angles: Vec<_> = angles.collect();
    let turn = |from: f32, to: f32| (to - from).rem_euclid(360.0);
    let length: f32 = angles.windows(2).map(|pair| turn(pair[0], pair[1])).sum();
    let ColorMode::Solid(color) = path.stroke.color else {
        panic!("an arc has one colour")
    };
    Arc {
        at: (angles[0] + length / 2.0).rem_euclid(360.0),
        length,
        radius: path.points[0].distance(center),
        width: path.stroke.width,
        color,
    }
}

/// The track and the quarter beside it, in the order they are painted.
fn ring<R>(frame: &Frame<R>, rect: Rect) -> [Arc; 2] {
    let arcs = frame.shapes.iter().filter_map(|shape| match shape {
        Shape::Path(path) => Some(arc(path, rect.center())),
        _ => None,
    });
    let arcs: Vec<_> = arcs.collect();
    <[Arc; 2]>::try_from(arcs).unwrap_or_else(|arcs| panic!("a track and an arc, not {arcs:?}"))
}

/// The ring of a Spinner that was drawn first at 250 ms, `ms` later.
fn after(ctx: &Context, ms: f64) -> [Arc; 2] {
    let now = frame(ctx, 250.0 + ms, |ui| Spinner::new().show(ui).rect);
    let ring = ring(&now, now.value);
    assert!(now.asks, "it asks for the next frame");
    ring
}

fn opacity(arc: &Arc) -> f32 {
    f32::from(arc.color.a()) / 255.0
}

#[track_caller]
fn assert_near(got: f32, wanted: f32, tolerance: f32) {
    assert!((got - wanted).abs() <= tolerance, "{got} against {wanted}");
}

#[test]
fn it_is_a_quarter_of_a_ring_and_the_faint_rest_of_it_in_each_size() {
    for (size, side) in [
        (None, 16.0),
        (Some(SpinnerSize::Sm), 14.0),
        (Some(SpinnerSize::Md), 16.0),
        (Some(SpinnerSize::Lg), 24.0),
    ] {
        let ctx = with_motion(MotionPreference::System);
        let now = frame(&ctx, 250.0, |ui| {
            let spinner = Spinner::new();
            let spinner = match size {
                Some(size) => spinner.size(size),
                None => spinner,
            };
            spinner.show(ui).rect
        });
        assert_eq!(now.value.size(), vec2(side, side));
        let [track, quarter] = ring(&now, now.value);
        assert_near(track.length, 270.0, 0.01);
        assert_near(quarter.length, 90.0, 0.01);
        for arc in [&track, &quarter] {
            assert_eq!(arc.width, 2.0);
            // Its line stands inside the edge.
            assert_near(arc.radius, side / 2.0 - 1.0, 0.001);
        }
        assert_eq!(quarter.color, color32(Colors::LIGHT.foreground));
        assert_near(opacity(&track), 0.2, 0.003);
    }
}

#[test]
fn it_turns_once_in_a_second_evenly() {
    let ctx = with_motion(MotionPreference::System);
    let [_, start] = after(&ctx, 0.0);
    for (ms, wanted) in [(350.0, 126.0), (700.0, 252.0), (1000.0, 0.0), (1350.0, 126.0)] {
        let [track, quarter] = after(&ctx, ms);
        let turned = (quarter.at - start.at + 0.5).rem_euclid(360.0) - 0.5;
        assert_near(turned, wanted, 0.05);
        assert_near((track.at - quarter.at).rem_euclid(360.0), 180.0, 0.05);
        assert_eq!(opacity(&quarter), 1.0);
    }
}

#[test]
fn under_reduced_motion_it_stands_still_and_pulses() {
    let ctx = with_motion(MotionPreference::Reduced);
    let [_, start] = after(&ctx, 0.0);
    // design/vectors/curves.json has `inOut` at 0.595971 after half of its duration.
    let halfway = 1.0 - 0.6 * 0.595_971;
    for (ms, wanted) in [
        (0.0, 1.0),
        (350.0, halfway),
        (700.0, 0.4),
        (1400.0, 1.0),
        (2100.0, 0.4),
    ] {
        let [track, quarter] = after(&ctx, ms);
        assert_eq!(quarter.at, start.at, "it stands still at {ms} ms");
        assert_near(opacity(&quarter), wanted, 0.003);
        assert_near(opacity(&track), 0.2 * wanted, 0.003);
    }
}

#[test]
fn it_has_the_colour_that_the_application_gives_to_text() {
    let ctx = with_motion(MotionPreference::System);
    let now = frame(&ctx, 250.0, |ui| {
        ui.visuals_mut().override_text_color = Some(color32(SKY));
        Spinner::new().show(ui).rect
    });
    assert_eq!(ring(&now, now.value)[1].color, color32(SKY));
}

/// What a screen reader gets of all that `draw` draws.
fn tree(ctx: &Context, mut draw: impl FnMut(&mut Ui)) -> Vec<Node> {
    ctx.enable_accesskit();
    let mut output = ctx.run_ui(RawInput::default(), |ui| draw(ui));
    let update = output.platform_output.accesskit_update.take();
    output.drop_without_applying_deltas();
    let nodes = update.unwrap_or_else(|| panic!("no tree")).nodes.into_iter();
    let containers = [Role::GenericContainer, Role::Window];
    nodes
        .map(|(_, node)| node)
        .filter(|node| !containers.contains(&node.role()))
        .collect()
}

fn announced(ctx: &Context, spinner: fn() -> Spinner) -> Vec<(Role, Option<String>, Option<Live>)> {
    let nodes = tree(ctx, |ui| {
        spinner().show(ui);
    });
    let nodes = nodes.iter();
    nodes
        .map(|node| (node.role(), node.label().map(str::to_owned), node.live()))
        .collect()
}

#[test]
fn a_screen_reader_gets_a_status_with_the_word_of_the_theme() {
    let ctx = rested();
    let status = |label: &str| vec![(Role::Status, Some(label.to_owned()), Some(Live::Polite))];
    assert_eq!(announced(&ctx, Spinner::new), status("Loading"));
    let words = Words {
        loading: "Lädt".into(),
        ..Words::english()
    };
    Theme {
        words,
        ..Theme::default()
    }
    .apply(&ctx);
    assert_eq!(announced(&ctx, Spinner::new), status("Lädt"));
    let own = || Spinner::new().label("Loading models");
    assert_eq!(announced(&ctx, own), status("Loading models"));
}

#[test]
fn the_ring_alone_fits_its_place_and_is_not_announced() {
    let ctx = with_motion(MotionPreference::System);
    let place = Rect::from_min_size(pos2(40.0, 20.0), vec2(30.0, 12.0));
    let now = frame(&ctx, 250.0, |ui| spinner_ring(ui, place, SKY));
    let [track, quarter] = ring(&now, place);
    assert_eq!(quarter.color, color32(SKY));
    for arc in [track, quarter] {
        assert_near(arc.radius, 5.0, 0.001);
    }
    let nodes = tree(&ctx, |ui| spinner_ring(ui, place, SKY));
    assert!(nodes.is_empty(), "{nodes:?}");
}
