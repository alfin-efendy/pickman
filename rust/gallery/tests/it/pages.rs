//! The pages, the list of them, and the three switches.

use std::collections::BTreeMap;
use std::slice;
use std::sync::Arc;

use eframe::egui::{self, Context, FontData, FontFamily, Key, Rect, Shape, Stroke, vec2};
use egui_kittest::Harness;
use egui_kittest::kittest::Queryable as _;
use pickman_egui::theme::{TextStyle, color32, rest_loops};
use pickman_egui::{Color, Fonts, ModeInForce, Theme};
use pickman_gallery::choices::{ACCENTS, MODES, MOTIONS};
use pickman_gallery::frame;
use pickman_gallery::pages::{PAGES, Page};
use pickman_tokens::Colors;
use pickman_tokens::fonts::JETBRAINS_MONO;
use serde_json::Value;

use crate::window::{WHOLE, Window, asks, choose, is_chosen, open, open_in, texts};

const VIOLET: Color = Color::new(0x7c, 0x4d, 0xff, 0xff);

/// The names of the tokens below a group of a token file, as Rust writes them.
fn names(file: &str, group: &str) -> Vec<String> {
    fn collect(value: &Value, name: &str, names: &mut Vec<String>) {
        let Value::Object(entries) = value else { return };
        if entries.contains_key("$value") {
            names.push(name.to_owned());
            return;
        }
        for (key, value) in entries.iter().filter(|(key, _)| !key.starts_with('$')) {
            let mut step = String::new();
            for letter in key.chars() {
                if letter.is_ascii_uppercase() {
                    step.push('_');
                }
                step.push(letter.to_ascii_lowercase());
            }
            let name = if name.is_empty() {
                step
            } else {
                format!("{name}_{step}")
            };
            collect(value, &name, names);
        }
    }
    let path = format!("{}/../../design/tokens/{file}", env!("CARGO_MANIFEST_DIR"));
    let text = std::fs::read_to_string(&path).unwrap_or_else(|error| panic!("{path}: {error}"));
    let tokens: Value = serde_json::from_str(&text).unwrap_or_else(|error| panic!("{path}: {error}"));
    let mut found = Vec::new();
    collect(&tokens[group], "", &mut found);
    assert!(!found.is_empty(), "{file} has no group {group}");
    found
}

#[track_caller]
fn assert_shows(window: &Window, label: &str) {
    assert!(
        window.query_all_by_label(label).next().is_some(),
        "the page does not show {label}"
    );
}

#[test]
fn the_page_tokens_shows_every_token_and_the_14_icons_in_the_settings_it_is_opened_with() {
    let window = open("tokens --mode dark --accent violet");
    for example in ["colors", "text", "signs", "sizes", "shadows", "icons"] {
        assert_shows(&window, example);
    }
    for color in names("dark.tokens.json", "color") {
        assert_shows(&window, &color);
    }
    for group in ["space", "radius", "control", "breakpoint", "opacity", "shadow"] {
        let tokens: Vec<_> = names("base.tokens.json", group);
        for token in tokens {
            assert_shows(&window, &token);
        }
    }
    for duration in names("base.tokens.json", "motion")
        .iter()
        .filter(|name| name.starts_with("duration"))
    {
        assert_shows(&window, duration);
    }
    let styles: Vec<_> = names("base.tokens.json", "text");
    for family in styles.iter().filter(|name| name.starts_with("family_")) {
        assert_shows(&window, family);
    }
    for style in styles.iter().filter_map(|name| name.strip_suffix("_size")) {
        assert_shows(&window, style);
    }
    let icons = std::fs::read_dir(concat!(env!("CARGO_MANIFEST_DIR"), "/../../design/icons"))
        .unwrap_or_else(|error| panic!("the icons: {error}"));
    let mut count = 0;
    for icon in icons.flatten() {
        let file = icon.file_name().to_string_lossy().into_owned();
        let name = file.trim_end_matches(".svg");
        assert_shows(&window, &format!("{}{}", name[..1].to_uppercase(), &name[1..]));
        count += 1;
    }
    assert_eq!(count, 14);

    let theme = Theme::of(&window.ctx);
    assert_eq!(theme.mode, ModeInForce::Dark);
    assert_eq!(theme.colors.primary_fill, VIOLET);
    // The page shows the values that are in force.
    assert_shows(&window, "#7c4dff");
    assert_shows(&window, "#151515");
}

#[test]
fn the_page_motion_shows_the_seven_springs_and_the_three_curves_in_motion() {
    let mut window = open("motion");
    for example in ["springs", "curves"] {
        assert_shows(&window, example);
    }
    let motion = names("base.tokens.json", "motion");
    let springs = motion.iter().filter_map(|name| name.strip_suffix("_stiffness"));
    let curves = motion.iter().filter(|name| name.starts_with("curve"));
    let moving: Vec<_> = springs
        .chain(curves.map(String::as_str))
        .map(|name| name.split_once('_').map_or(name, |(_, last)| last).to_owned())
        .collect();
    assert_eq!(moving.len(), 10, "{moving:?}");
    for name in &moving {
        assert_shows(&window, name);
    }

    // Ten dots, and each of them is on its way at some time.
    let mut seen = vec![Vec::new(); moving.len()];
    for _ in 0..24 {
        window.step();
        let dots = dots(&window);
        assert_eq!(dots.len(), moving.len());
        for (places, place) in seen.iter_mut().zip(dots) {
            places.push(place);
        }
        assert!(asks(&window), "it moves for ever");
    }
    for (name, places) in moving.iter().zip(seen) {
        let (least, most) = places.iter().fold((f32::MAX, f32::MIN), |(least, most), at| {
            (least.min(*at), most.max(*at))
        });
        assert!(most - least > 100.0, "{name} goes from {least} to {most}");
    }
}

/// How far to the right the dots of the page motion are, from the top to the bottom.
fn dots(window: &Window) -> Vec<f32> {
    let shapes = window.output().shapes.iter();
    let dots = shapes.filter_map(|clipped| match &clipped.shape {
        // Those with a radius of 6 show the accents.
        Shape::Circle(circle) if circle.radius != 6.0 => Some(circle.center),
        _ => None,
    });
    let mut dots: Vec<_> = dots.collect();
    dots.sort_by(|a, b| a.y.total_cmp(&b.y));
    dots.into_iter().map(|center| center.x).collect()
}

#[test]
fn every_dot_of_the_page_motion_starts_at_the_left() {
    let mut window = open_in("motion", WHOLE, rest_loops);
    window.run();
    let dots = dots(&window);
    assert_eq!(dots.len(), 10);
    assert!(dots[0] < WHOLE.x / 2.0, "{dots:?}");
    assert!(dots.iter().all(|dot| *dot == dots[0]), "{dots:?}");
}

#[test]
fn the_dots_of_the_curves_wait_at_each_end() {
    let mut window = open("motion");
    let places: Vec<_> = (0..24)
        .map(|_| {
            window.step();
            dots(&window).split_off(7)
        })
        .collect();
    for curve in 0..3 {
        let places: Vec<_> = places.iter().map(|dots| dots[curve]).collect();
        let ends = [f32::min, f32::max].map(|further| places.iter().copied().reduce(further));
        for end in ends {
            let waits = places.windows(2).any(|two| two.iter().all(|at| Some(*at) == end));
            assert!(waits, "the curve {curve} at {end:?}: {places:?}");
        }
    }
}

#[test]
fn under_reduced_motion_the_page_motion_rests() {
    let mut window = open("motion --motion reduced");
    window.run();
    let before = dots(&window);
    assert_eq!(before.len(), 10);
    window.run_steps(5);
    assert_eq!(dots(&window), before);
    assert!(!asks(&window));
}

#[test]
fn the_page_tokens_rests() {
    let mut window = open("tokens");
    window.run();
    assert!(!asks(&window));
}

#[test]
fn both_pages_carry_the_three_switches_as_they_are_set() {
    for page in ["tokens", "motion"] {
        let window = open(&format!("{page} --mode dark --accent violet --motion reduced"));
        for (switch, labels, chosen) in [
            ("Mode", MODES.map(|choice| choice.label).to_vec(), "Dark"),
            ("Accent", ACCENTS.map(|choice| choice.label).to_vec(), "Violet"),
            (
                "Reduced motion",
                MOTIONS.map(|choice| choice.label).to_vec(),
                "On",
            ),
        ] {
            for label in labels {
                assert_eq!(
                    is_chosen(&window, switch, label),
                    label == chosen,
                    "{page}: {switch}, {label}"
                );
            }
        }
    }
}

#[test]
fn a_page_is_one_column_of_720_in_the_middle_with_less_beside_it_in_a_narrow_window() {
    for (width, left, wide) in [
        (1200.0, 240.0, 720.0),
        (784.0, 32.0, 720.0),
        (700.0, 32.0, 636.0),
        (600.0, 16.0, 568.0),
    ] {
        assert_eq!(frame::margin(width).x, left, "in {width}");
        // The window of a test has 8 around what it shows.
        let left = left + 8.0;
        let window = open_in("tokens", vec2(width + 16.0, 8000.0), |_| ());
        let texts = texts(&window);
        let title = texts.iter().find(|text| text.text == "Tokens");
        let title = title.unwrap_or_else(|| panic!("no title in {width}"));
        assert_eq!(title.place.left(), left, "in {width}");
        let most = texts.iter().map(|text| text.place.right()).fold(0.0, f32::max);
        assert!(most <= left + wide, "in {width}: {most}");
    }
}

/// The lines around the pills and rows that nobody has chosen, by the text that stands in each.
fn lined(window: &Window, color: Color) -> Vec<String> {
    let shapes = window.output().shapes.iter();
    let lines = shapes.filter_map(|clipped| match &clipped.shape {
        Shape::Rect(rect) if rect.stroke == Stroke::new(1.0, color32(color)) => Some(rect.rect),
        _ => None,
    });
    let texts = texts(window);
    let inside = |line: Rect| {
        let text = texts.iter().find(|text| line.contains(text.place.center()));
        text.map(|text| text.text.clone())
    };
    lines.filter_map(inside).collect()
}

#[test]
fn what_is_pressed_in_the_frame_has_a_line_around_it_as_in_the_other_galleries() {
    let border = Colors::LIGHT.border_strong;
    let list = lined(&open("--mode light"), border);
    let rows: Vec<_> = PAGES.iter().map(Page::title).collect();
    let switches = ["System", "Dark", "On", "Sky", "Violet", "Green", "Amber", "Red"];
    assert_eq!(list, [&switches.map(str::to_owned)[..], &rows].concat());
    // On a page a link leads back instead, and what is chosen has a line in the accent.
    let page = lined(&open("spinner --mode light --motion reduced"), border);
    assert_eq!(
        page,
        [
            "All pages",
            "System",
            "Dark",
            "System",
            "Sky",
            "Violet",
            "Green",
            "Amber",
            "Red"
        ]
    );
}

#[test]
fn an_accent_stands_beside_its_colour_and_the_chosen_one_beside_a_check() {
    let window = open("spinner --mode light --accent green");
    let dots = |window: &Window| -> Vec<_> {
        let shapes = window.output().shapes.iter();
        let dots = shapes.filter_map(|clipped| match &clipped.shape {
            Shape::Circle(circle) if circle.radius == 6.0 => Some(circle.fill),
            _ => None,
        });
        dots.collect()
    };
    let wanted = ACCENTS.map(|accent| color32(accent.value.unwrap_or(Colors::LIGHT.primary_fill)));
    let others: Vec<_> = wanted.into_iter().filter(|color| *color != wanted[3]).collect();
    assert_eq!(dots(&window), others);
}

#[test]
fn the_switches_stand_beside_each_other_where_there_is_room() {
    let tops = |width: f32| {
        let window = open_in("tokens", vec2(width, 8000.0), |_| ());
        ["Mode", "Reduced motion", "Accent"].map(|name| {
            let texts = texts(&window);
            let title = texts.into_iter().find(|text| text.text == name);
            title.unwrap_or_else(|| panic!("no {name}")).place.top()
        })
    };
    let [mode, motion, accent] = tops(1200.0);
    assert!(mode == motion && motion < accent, "{mode}, {motion}, {accent}");
    let [mode, motion, accent] = tops(320.0);
    assert!(mode < motion && motion < accent, "{mode}, {motion}, {accent}");
}

#[test]
fn each_switch_changes_the_whole_page_at_once() {
    let mut window = open("tokens --mode light");
    choose(&mut window, "Mode", "Dark");
    assert_shows(&window, "#151515");
    choose(&mut window, "Accent", "Violet");
    let theme = Theme::of(&window.ctx);
    assert_eq!(
        (theme.mode, theme.colors.primary_fill),
        (ModeInForce::Dark, VIOLET)
    );
    assert!(!theme.reduced);
    choose(&mut window, "Reduced motion", "On");
    assert!(Theme::of(&window.ctx).reduced);
    choose(&mut window, "Accent", "Black and white");
    assert_eq!(Theme::of(&window.ctx).colors, Colors::DARK);
}

#[test]
fn without_a_name_the_gallery_opens_on_the_list_and_every_page_is_one_press_away() {
    for page in PAGES.iter() {
        let mut window = open("");
        assert_shows(&window, "pickman");
        window.get_by_label(&page.title()).click();
        window.run_ok();
        for example in page.examples {
            assert_shows(&window, example.name);
        }
        window.get_by_label("All pages").click();
        window.run_ok();
        for page in PAGES.iter() {
            assert_shows(&window, &page.title());
        }
        assert_eq!(window.query_all_by_label(page.examples[0].name).count(), 0);
    }
}

#[test]
fn a_switch_is_reached_and_set_by_the_keyboard_and_shows_the_focus() {
    let mut window = open("tokens --mode light");
    let ring = color32(Colors::LIGHT.ring);
    let rings = |window: &Window| {
        let shapes = window.output().shapes.iter();
        shapes
            .filter(|clipped| matches!(&clipped.shape, Shape::Rect(rect) if rect.stroke.color == ring))
            .count()
    };
    assert_eq!(rings(&window), 0);
    // "All pages", "System", "Light", "Dark".
    for _ in 0..4 {
        window.key_press(Key::Tab);
        window.run();
        assert_eq!(rings(&window), 1);
    }
    window.key_press(Key::Space);
    window.run();
    assert!(is_chosen(&window, "Mode", "Dark"));
}

#[test]
fn the_keyboard_scrolls_a_page_that_is_higher_than_the_window() {
    let mut window = open_in("tokens", vec2(1200.0, 800.0), |_| ());
    let top = |window: &Window| texts(window).iter().any(|text| text.text == "Tokens");
    assert!(top(&window));
    window.key_press(Key::PageDown);
    window.run();
    assert!(!top(&window));
    window.key_press(Key::Home);
    window.run();
    assert!(top(&window));
}

#[test]
fn the_next_frame_after_the_system_has_changed_has_the_other_colours() {
    let mut window = open("tokens --mode system");
    window.input_mut().system_theme = Some(egui::Theme::Light);
    window.step();
    let (light, dark) = (Colors::LIGHT.background, Colors::DARK.background);
    let is_filled_with = |window: &Window, color| {
        let mut shapes = window.output().shapes.iter();
        shapes.any(|clipped| matches!(&clipped.shape, Shape::Rect(rect) if rect.fill == color32(color)))
    };
    assert!(is_filled_with(&window, light) && !is_filled_with(&window, dark));
    window.input_mut().system_theme = Some(egui::Theme::Dark);
    window.step();
    assert!(is_filled_with(&window, dark) && !is_filled_with(&window, light));
}

/// The size of every text and of every control on the screen, in pixels.
fn sizes(window: &Window) -> BTreeMap<String, f32> {
    let pixels = window.ctx.pixels_per_point();
    let mut sizes = BTreeMap::new();
    for text in texts(window) {
        sizes.insert(format!("text {}", text.text), text.size * pixels);
    }
    for control in ["System", "Violet", "On", "All pages"] {
        let node = window.get_all_by_label(control).next();
        let node = node.unwrap_or_else(|| panic!("no {control}"));
        sizes.insert(format!("control {control}"), node.rect().height() * pixels);
    }
    sizes
}

#[test]
fn at_a_zoom_factor_of_2_every_text_and_every_control_is_twice_as_large() {
    let mut window = open_in("tokens", vec2(2400.0, 12000.0), |_| ());
    let before = sizes(&window);
    assert!(before.len() > 100, "{}", before.len());
    window.ctx.set_zoom_factor(2.0);
    window.run();
    let after = sizes(&window);
    assert_eq!(
        after.keys().collect::<Vec<_>>(),
        before.keys().collect::<Vec<_>>()
    );
    for (what, size) in before {
        assert_eq!(after[&what], size * 2.0, "{what}");
    }
}

/// egui with a font of the application.
fn with_a_font_of_its_own(ctx: &Context) {
    let mut fonts = egui::FontDefinitions::default();
    let own = "application".to_owned();
    fonts
        .font_data
        .insert(own.clone(), Arc::new(FontData::from_static(JETBRAINS_MONO)));
    fonts
        .families
        .insert(FontFamily::Name("application".into()), vec![own]);
    ctx.set_fonts(fonts);
}

#[test]
fn a_family_of_the_application_draws_every_style_of_the_page_but_code() {
    let own = FontFamily::Name("application".into());
    let mut window = open_in("tokens", vec2(1200.0, 8000.0), with_a_font_of_its_own);
    window.state_mut().theme.fonts = Fonts {
        sans: Some(own.clone()),
        mono: None,
    };
    window.run();
    let theme = Theme::of(&window.ctx);
    let code = theme.format(TextStyle::Code, Colors::LIGHT.foreground);
    let texts = texts(&window);
    let (in_code, others): (Vec<_>, Vec<_>) =
        texts.iter().partition(|text| text.family == code.font_id.family);
    assert!(!in_code.is_empty() && !others.is_empty());
    for text in others {
        assert_eq!(text.family, own, "{}", text.text);
    }
    // Each style has a sample on the page, and only the one of `code` keeps its font.
    let sample = |style: &str| {
        let samples = texts.iter().filter(|text| text.text == style);
        samples.map(|text| text.family.clone()).collect::<Vec<_>>()
    };
    assert_eq!(sample("display"), slice::from_ref(&own));
    assert_eq!(sample("code"), slice::from_ref(&code.font_id.family));
}

#[test]
fn no_text_is_cut_lies_on_another_or_is_wider_than_the_window() {
    // From the narrowest phone up. A window of 640 at twice the size is one of 320.
    for width in [320.0, 640.0, 1200.0] {
        for line in ["", "tokens", "motion --motion reduced"] {
            let mut window = open_in(line, vec2(width, 16000.0), |_| ());
            window.run();
            let texts = texts(&window);
            assert!(!texts.is_empty());
            for (index, text) in texts.iter().enumerate() {
                assert!(!text.is_cut, "{line} at {width}: {text:?} is cut");
                assert!(
                    0.0 <= text.place.left() && text.place.right() <= width,
                    "{line} at {width}: {text:?} is outside"
                );
                for other in &texts[index + 1..] {
                    assert!(
                        !text.place.shrink(1.0).intersects(other.place.shrink(1.0)),
                        "{line} at {width}: {text:?} lies on {other:?}"
                    );
                }
            }
        }
    }
}

#[test]
fn an_example_can_be_drawn_alone() {
    for page in PAGES.iter() {
        for example in page.examples {
            let mut window = Harness::builder()
                .with_size(vec2(1200.0, 4000.0))
                .build_ui(|ui| (example.draw)(ui));
            window.run_steps(3);
            assert!(
                !window.output().shapes.is_empty(),
                "{}, {}",
                page.name,
                example.name
            );
            assert_eq!(asks(&window), example.moves, "{}", example.name);
        }
    }
}
