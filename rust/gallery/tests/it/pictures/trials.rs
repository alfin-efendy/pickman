//! What a picture shows, with trial examples. They run on Windows only, where the pictures belong and a
//! software renderer is always there.

use core::time::Duration;
use std::thread;

use eframe::egui::{Color32, CornerRadius, Sense, Ui, vec2};
use eframe::wgpu::DeviceType;
use pickman_egui::theme::{Kind, Transition, color32, looping, moving, paint_icon};
use pickman_egui::{Icon, Mode, Spinner};
use pickman_gallery::mounts::Mount;
use pickman_gallery::options::{Emit, Options};
use pickman_tokens::{Colors, Motion};
use serde_json::{Value as Json, json};

use super::painter::{Painter, Picture};
use super::picture;
use crate::runner::Fault;
use crate::shown::{Draw, Shown};
use crate::trials::{SIZE, piece};

const AT_REST: Color32 = Color32::from_rgb(200, 0, 0);
const UNDER_THE_POINTER: Color32 = Color32::from_rgb(0, 200, 0);
const HELD_DOWN: Color32 = Color32::from_rgb(0, 0, 200);

fn try_in(mode: Mode, scale: f32, mount: Mount, example: &Json) -> Result<Picture, Fault> {
    let shown = Shown::new("trial", Draw::Mounted(mount), example)?;
    let picture = shown.attempt(|| picture(&shown, mode, scale));
    picture.map_err(|failure| failure.to_string())
}

#[track_caller]
fn light(mount: Mount, example: &Json) -> Picture {
    try_in(Mode::Light, 1.0, mount, example).unwrap_or_else(|fault| panic!("{fault}"))
}

fn at(picture: &Picture, x: u32, y: u32) -> Color32 {
    let start = ((y * picture.width + x) * 4) as usize;
    let [red, green, blue, alpha] = [0, 1, 2, 3].map(|part| picture.rgba[start + part]);
    Color32::from_rgba_premultiplied(red, green, blue, alpha)
}

fn middle(picture: &Picture) -> Color32 {
    at(picture, picture.width / 2, picture.height / 2)
}

/// The square around everything that is not `behind`: from the left, from the top, how wide, how high.
fn drawn(picture: &Picture, behind: Color32) -> Option<[u32; 4]> {
    let mut found: Option<[u32; 4]> = None;
    for y in 0..picture.height {
        for x in 0..picture.width {
            if at(picture, x, y) != behind {
                let [left, top, right, bottom] = found.unwrap_or([x, y, x, y]);
                found = Some([left.min(x), top.min(y), right.max(x), bottom.max(y)]);
            }
        }
    }
    found.map(|[left, top, right, bottom]| [left, top, right - left + 1, bottom - top + 1])
}

/// The part `control`: a box of 80 by 32 that tells by its colour what is done to it.
fn a_box(ui: &mut Ui, _: &mut Options, _: &mut Emit<'_>) {
    let response = piece(ui, "control", SIZE, Sense::click());
    let color = if response.is_pointer_button_down_on() {
        HELD_DOWN
    } else if response.hovered() {
        UNDER_THE_POINTER
    } else {
        AT_REST
    };
    ui.painter().rect_filled(response.rect, CornerRadius::ZERO, color);
}

#[test]
fn a_picture_shows_its_example_and_nothing_beside_it() {
    let behind = [
        (Mode::Light, color32(Colors::LIGHT.background)),
        (Mode::Dark, color32(Colors::DARK.background)),
    ];
    for (mode, behind) in behind {
        let picture = try_in(mode, 1.0, a_box, &json!({ "name": "plain" }));
        let picture = picture.unwrap_or_else(|fault| panic!("{fault}"));
        assert_eq!((picture.width, picture.height), (1200, 800));
        assert_eq!(middle(&picture), AT_REST);
        // No list of the pages, no name of the example and no switch.
        assert_eq!(drawn(&picture, behind), Some([560, 384, 80, 32]), "{mode:?}");
    }
}

#[test]
fn an_example_with_a_window_of_its_own_is_pictured_in_it() {
    let window = json!({ "width": 320, "height": 200 });
    let picture = light(a_box, &json!({ "name": "narrow", "window": window }));
    assert_eq!((picture.width, picture.height), (320, 200));
    let behind = color32(Colors::LIGHT.background);
    assert_eq!(drawn(&picture, behind), Some([120, 84, 80, 32]));
}

#[test]
fn the_window_stays_as_large_when_the_text_grows() {
    let picture = light(a_box, &json!({ "name": "large-text", "textScale": 2 }));
    assert_eq!((picture.width, picture.height), (1200, 800));
    let behind = color32(Colors::LIGHT.background);
    assert_eq!(drawn(&picture, behind), Some([520, 368, 160, 64]));
}

/// The icon that has its ends in the corners of a square of 8, with half a line around it.
fn an_icon(ui: &mut Ui, _: &mut Options, _: &mut Emit<'_>) {
    let (rect, _) = ui.allocate_exact_size(vec2(16.0, 16.0), Sense::empty());
    paint_icon(ui, Icon::Close, rect, Colors::LIGHT.foreground);
}

fn a_spinner(ui: &mut Ui, _: &mut Options, _: &mut Emit<'_>) {
    Spinner::new().show(ui);
}

#[test]
fn an_icon_and_a_spinner_are_twice_as_large_when_the_text_is() {
    let behind = color32(Colors::LIGHT.background);
    // The icon itself is 9.5 wide and the ring 16. A soft edge adds up to one pixel on each side.
    for (mount, name, wide) in [(an_icon as Mount, "an icon", 9.5), (a_spinner, "a Spinner", 16.0)] {
        for scale in [1.0, 2.0] {
            let picture = light(mount, &json!({ "name": name, "textScale": scale }));
            let [_, _, width, height] = drawn(&picture, behind).expect("something is drawn");
            for side in [width, height] {
                let more = side as f32 - wide * scale;
                assert!((0.0..=2.0).contains(&more), "{name} at {scale}: {side}");
            }
        }
    }
}

#[test]
fn in_scale_2_everything_is_twice_as_large() {
    let picture = try_in(Mode::Light, 2.0, a_box, &json!({ "name": "plain" }));
    let picture = picture.unwrap_or_else(|fault| panic!("{fault}"));
    assert_eq!((picture.width, picture.height), (2400, 1600));
    let behind = color32(Colors::LIGHT.background);
    assert_eq!(drawn(&picture, behind), Some([1120, 768, 160, 64]));
}

#[test]
fn a_picture_shows_the_state_after_the_steps() {
    for (steps, wanted) in [
        (json!([]), AT_REST),
        (json!([{ "hover": "control" }]), UNDER_THE_POINTER),
        // The pointer stays where it has pressed.
        (json!([{ "press": "control" }]), UNDER_THE_POINTER),
    ] {
        let picture = light(a_box, &json!({ "name": "steps", "do": steps }));
        assert_eq!(middle(&picture), wanted, "{steps}");
    }
}

#[test]
fn a_part_that_the_last_step_holds_is_pictured_held_down() {
    let hold = json!({ "hold": { "part": "control", "ms": 500 } });
    let held = light(a_box, &json!({ "name": "held", "do": [hold] }));
    assert_eq!(middle(&held), HELD_DOWN);
    let after_another = json!([{ "hover": "control" }, hold]);
    let held = light(a_box, &json!({ "name": "held", "do": after_another }));
    assert_eq!(middle(&held), HELD_DOWN);
    // Another step after it lets go.
    let let_go = json!([hold, { "wait": 100 }]);
    let let_go = light(a_box, &json!({ "name": "let-go", "do": let_go }));
    assert_eq!(middle(&let_go), UNDER_THE_POINTER);
}

/// A box that turns to another colour in 300 ms when the pointer comes.
fn a_box_that_fades(ui: &mut Ui, _: &mut Options, _: &mut Emit<'_>) {
    let response = piece(ui, "control", SIZE, Sense::click());
    let colors = Colors::LIGHT;
    let target = if response.hovered() {
        colors.success_fill
    } else {
        colors.destructive_fill
    };
    let transition = Transition::Timed {
        duration: Motion::BASE.duration_d300,
        curve: Motion::BASE.curve_standard,
    };
    let fill = moving(ui.ctx(), response.id, target, transition, Kind::Look);
    ui.painter()
        .rect_filled(response.rect, CornerRadius::ZERO, color32(fill));
}

#[test]
fn a_movement_that_ends_is_pictured_at_its_end() {
    let picture = light(
        a_box_that_fades,
        &json!({ "name": "hover", "do": [{ "hover": "control" }] }),
    );
    assert_eq!(middle(&picture), color32(Colors::LIGHT.success_fill));
}

/// The box that fades, and below it a mark that goes from the left to the right for ever.
fn a_mark_that_runs(ui: &mut Ui, options: &mut Options, emit: &mut Emit<'_>) {
    a_box_that_fades(ui, options, emit);
    let second = Duration::from_secs(1);
    let curve = Motion::BASE.curve_in_out;
    let at = looping(ui.ctx(), ui.unique_id().with("mark"), &[0.0, 60.0], second, curve);
    let track = piece(ui, "track", SIZE, Sense::empty()).rect;
    let mark = track.intersect(track.with_max_x(track.left() + 20.0));
    ui.painter()
        .rect_filled(mark.translate(vec2(at, 0.0)), CornerRadius::ZERO, HELD_DOWN);
}

#[test]
fn an_example_that_moves_for_ever_is_pictured_at_its_start() {
    let hover = json!([{ "hover": "control" }]);
    let waits = json!([{ "hover": "control" }, { "wait": 700 }]);
    for steps in [json!([]), hover, waits] {
        let example = json!({ "name": "runs", "moves": true, "do": steps });
        let picture = light(a_mark_that_runs, &example);
        let marked = (0..picture.width).filter(|x| at(&picture, *x, 420) == HELD_DOWN);
        let marked: Vec<_> = marked.collect();
        assert_eq!((marked.first(), marked.len()), (Some(&560), 20), "{steps}");
        // What comes to an end beside it has ended.
        let wanted = if steps == json!([]) {
            Colors::LIGHT.destructive_fill
        } else {
            Colors::LIGHT.success_fill
        };
        assert_eq!(at(&picture, 600, 372), color32(wanted), "{steps}");
    }
}

#[test]
fn a_step_that_cannot_be_taken_is_named_with_the_page_and_the_example() {
    let example = json!({ "name": "open", "do": [{ "press": "trigger" }] });
    let fault = try_in(Mode::Light, 1.0, a_box, &example).err();
    assert_eq!(
        fault.as_deref(),
        Some(r#"trial, open: step {"press":"trigger"}: there is no part trigger to be seen"#)
    );
    let breaks: Mount = |_, _, _| panic!("no such row");
    let fault = try_in(Mode::Light, 1.0, breaks, &json!({ "name": "rows" })).err();
    assert_eq!(fault.as_deref(), Some("trial, rows: it breaks down: no such row"));
}

#[test]
fn a_picture_comes_from_the_software_renderer_also_beside_a_graphics_card() {
    let adapter = &Painter::get().unwrap_or_else(|fault| panic!("{fault}")).adapter;
    assert_eq!(adapter.device_type, DeviceType::Cpu, "{adapter:?}");
}

#[test]
fn two_pictures_of_one_example_are_the_same() {
    let example = json!({ "name": "runs", "moves": true, "do": [{ "hover": "control" }] });
    let [one, other] = [(), ()].map(|()| light(a_mark_that_runs, &example));
    assert!(one.rgba == other.rgba);
    assert!(drawn(&one, at(&one, 0, 0)).is_some());
}

#[test]
fn a_file_holds_the_picture() {
    let picture = light(a_box, &json!({ "name": "plain" }));
    let png = picture.png().unwrap_or_else(|fault| panic!("{fault}"));
    let read = eframe::icon_data::from_png_bytes(&png).unwrap_or_else(|error| panic!("{error}"));
    let read = Picture {
        width: read.width,
        height: read.height,
        rgba: read.rgba,
    };
    assert_eq!((read.width, read.height), (1200, 800));
    assert_eq!(middle(&read), AT_REST);
}

#[test]
fn pictures_can_be_made_side_by_side() {
    // Windows breaks down when two threads open the software renderer at the same moment.
    let one = |_| {
        thread::spawn(|| {
            let hover = json!([{ "hover": "control" }]);
            light(a_box, &json!({ "name": "hover", "do": hover })).rgba
        })
    };
    let made: Vec<_> = (0..8).map(one).collect();
    let made: Vec<_> = made.into_iter().map(|one| one.join().unwrap()).collect();
    assert!(made.iter().all(|one| *one == made[0]));
}
