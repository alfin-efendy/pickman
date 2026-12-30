//! Badge: what a case of its contract cannot say.

use std::cell::{Cell, RefCell};

use egui::accesskit::{Live, NodeId, Role};
use egui::{Color32, Ui, vec2};
use pickman_behavior::curve::curve_at;
use pickman_behavior::spring::{MotionStart, Spring, Transition, transition_at};
use pickman_egui::shared::{Announcement, announce};
use pickman_egui::theme::{Moves as _, color32};
use pickman_egui::{Badge, BadgeVariant, Color, Icon, Mode, MotionPreference, Primary, Theme};
use pickman_tokens::{Colors, Motion};

use crate::stage::{SeenText, Stage, assert_near, light};

const LIGHT: Colors = Colors::LIGHT;
const MOTION: Motion = Motion::BASE;

const D120: Transition = Transition::Timed {
    duration: MOTION.duration_d120,
    curve: MOTION.curve_out,
};
const SWAP: Transition = Transition::Spring(Spring {
    stiffness: MOTION.spring_swap_stiffness,
    damping: MOTION.spring_swap_damping,
    mass: MOTION.spring_swap_mass,
});

/// What an application shows: a label, and the variant with it.
struct Held {
    label: RefCell<&'static str>,
    variant: Cell<BadgeVariant>,
}

impl Held {
    fn new(label: &'static str, variant: BadgeVariant) -> Self {
        Self {
            label: RefCell::new(label),
            variant: Cell::new(variant),
        }
    }

    fn set(&self, label: &'static str, variant: BadgeVariant) {
        *self.label.borrow_mut() = label;
        self.variant.set(variant);
    }

    fn show(&self, ui: &mut Ui) {
        Badge::new(*self.label.borrow())
            .variant(self.variant.get())
            .show(ui);
    }
}

fn on_its_way(transition: Transition, from: f32, to: f32, ms: f64) -> f32 {
    let start = MotionStart {
        position: f64::from(from),
        target: f64::from(to),
        speed: 0.0,
    };
    transition_at(transition, start, ms).position as f32
}

/// The colour on its way from one to the other, after `ms` of `d300` on `standard`.
fn fading(from: Color, to: Color, ms: f64) -> Color32 {
    let share = curve_at(MOTION.curve_standard, ms / 300.0);
    let (from, to) = (from.parts(), to.parts());
    let parts = [0, 1, 2, 3].map(|part| from[part] + (to[part] - from[part]) * share);
    color32(Color::from_parts(parts))
}

/// How much of a label is seen that has this colour.
fn opacity(text: &SeenText, whole: Color) -> f32 {
    f32::from(text.color.a()) / f32::from(color32(whole).a())
}

fn find(texts: &[SeenText], label: &str) -> Option<SeenText> {
    texts.iter().find(|seen| seen.text == label).cloned()
}

#[test]
fn the_old_label_leaves_upwards_and_the_new_one_enters_from_below() {
    let held = Held::new("Not connected", BadgeVariant::Destructive);
    let mut stage = Stage::open(|ui| held.show(ui));
    let old = stage.text().rect;
    let before = stage.part("badge").width();
    held.set("Connected", BadgeVariant::Success);
    stage.rest();
    let (leaves, swap) = (D120, SWAP);
    let glide = Transition::Spring(Spring {
        stiffness: MOTION.spring_glide_stiffness,
        damping: MOTION.spring_glide_damping,
        mass: MOTION.spring_glide_mass,
    });
    // 8 on both sides of the text.
    let after = find(&stage.texts(), "Connected").map_or(0.0, |text| text.rect.width() + 16.0);
    let mut now = 0.0;
    let mut furthest = 0.0_f32;
    for ms in [0.0, 30.0, 60.0, 90.0, 120.0, 240.0, 300.0] {
        stage.wait(ms - now);
        now = ms;
        let (texts, badge) = (stage.texts(), stage.part("badge"));
        assert_near(badge.width(), on_its_way(glide, before, after, ms), 0.05);
        match find(&texts, "Not connected") {
            Some(text) => {
                assert_near(
                    text.rect.top() - old.top(),
                    on_its_way(leaves, 0.0, -8.0, ms),
                    0.01,
                );
                assert_near(text.rect.left(), old.left(), 0.01);
                let fades = on_its_way(leaves, 1.0, 0.0, ms);
                assert_eq!(text.color, color32(LIGHT.destructive_text).gamma_multiply(fades));
                assert!(ms < 120.0);
            }
            None => assert!(ms >= 120.0, "the old label is gone after {ms} ms"),
        }
        let new = find(&texts, "Connected").unwrap_or_else(|| panic!("no new label after {ms}"));
        assert_near(new.rect.top() - old.top(), on_its_way(swap, 8.0, 0.0, ms), 0.01);
        assert!(
            texts
                .iter()
                .all(|text| badge.expand(0.01).contains_rect(text.shown))
        );

        // Its spring goes further than its end, and its opacity does not.
        let fades = on_its_way(swap, 0.0, 1.0, ms);
        furthest = furthest.max(fades);
        let ink = fading(LIGHT.destructive_text, LIGHT.success_text, ms);
        assert_eq!(new.color, ink.gamma_multiply(fades.min(1.0)), "after {ms} ms");
        let fill = fading(LIGHT.destructive_tint, LIGHT.success_tint, ms);
        assert_eq!(stage.fill().fill, fill, "after {ms} ms");
        let line = fading(LIGHT.destructive_tint_hover, LIGHT.success_tint_hover, ms);
        assert!(stage.line(line).is_some(), "the line after {ms} ms");
    }
    assert!(furthest > 1.0, "{furthest}");
}

#[test]
fn a_label_that_changes_again_piles_nothing_up() {
    let held = Held::new("One", BadgeVariant::Secondary);
    let mut stage = Stage::open(|ui| held.show(ui));
    let mut before = 1.0;
    for (old, label) in [("One", "Two"), ("Two", "Three"), ("Three", "Four")] {
        held.set(label, BadgeVariant::Secondary);
        stage.rest();
        let texts = stage.texts();
        let old = find(&texts, old).expect("the old label");
        assert_near(opacity(&old, LIGHT.muted_foreground), before, 0.01);
        if let Some(new) = find(&texts, label) {
            assert_eq!(new.color.a(), 0);
        }
        stage.wait(30.0);
        let new = find(&stage.texts(), label).expect("the new label");
        before = opacity(&new, LIGHT.muted_foreground);
        assert!((0.05..0.6).contains(&before), "{before}");
    }
    let texts = stage.texts();
    let labels: Vec<_> = texts.iter().map(|text| text.text.as_str()).collect();
    assert_eq!(labels, ["Three", "Four"]);
    stage.wait(120.0);
    assert_eq!(stage.text().text, "Four");
}

#[test]
fn the_same_label_moves_nothing_and_a_new_variant_only_the_colours() {
    let held = Held::new("Connected", BadgeVariant::Secondary);
    let mut stage = Stage::open(|ui| held.show(ui));
    let before = stage.text().rect;
    held.set("Connected", BadgeVariant::Secondary);
    stage.rest();
    assert!(stage.is_at_rest());
    held.set("Connected", BadgeVariant::Success);
    stage.rest();
    stage.wait(60.0);
    assert_eq!(stage.text().rect, before);
    let color = fading(LIGHT.muted_foreground, LIGHT.success_text, 60.0);
    assert_eq!(stage.text().color, color);
    stage.wait(300.0);
    assert_eq!(stage.text().color, color32(LIGHT.success_text));
    assert!(stage.is_at_rest());
}

#[test]
fn under_reduced_motion_only_the_colours_and_the_opacity_take_their_time() {
    let theme = Theme {
        motion: MotionPreference::Reduced,
        ..light()
    };
    let held = Held::new("Not connected", BadgeVariant::Destructive);
    let mut stage = Stage::with(&theme, |ui| held.show(ui));
    let before = stage.text().rect;
    held.set("Connected", BadgeVariant::Success);
    stage.frame(0.0, Vec::new());
    stage.wait(60.0);
    let texts = stage.texts();
    let new = find(&texts, "Connected").expect("the new label");
    assert_eq!(new.rect.min, before.min);
    assert_near(stage.part("badge").width(), new.rect.width() + 16.0, 0.01);
    let ink = fading(LIGHT.destructive_text, LIGHT.success_text, 60.0);
    let fades = on_its_way(SWAP, 0.0, 1.0, 60.0);
    assert_eq!(new.color, ink.gamma_multiply(fades));
    // It has jumped to the end of its way.
    let old = find(&texts, "Not connected").expect("the old label");
    assert_eq!(old.rect.min, before.min - vec2(0.0, 8.0));
    let fades = on_its_way(D120, 1.0, 0.0, 60.0);
    assert_eq!(old.color, color32(LIGHT.destructive_text).gamma_multiply(fades));
    stage.wait(60.0);
    assert_eq!(stage.texts().len(), 1);
    stage.wait(600.0);
    assert_eq!(stage.text().color, color32(LIGHT.success_text));
    assert!(stage.is_at_rest());
}

#[test]
fn while_loading_it_has_a_spinner_and_pulses() {
    let badge = |ui: &mut Ui| Badge::new("Syncing").icon(Icon::Info).loading(true).show(ui);
    let mut stage = Stage::open(badge);
    assert_eq!(stage.part("spinner").size(), vec2(12.0, 12.0));
    assert_eq!(stage.maybe("icon"), None);
    let opacity = |stage: &Stage<'_>| {
        let card = f32::from(color32(LIGHT.card).a());
        f32::from(stage.fill().fill.a()) / card
    };
    let mut now = 0.0;
    for (ms, wanted) in [(0.0, 1.0), (400.0, 0.76), (800.0, 0.6), (1600.0, 1.0)] {
        stage.wait(ms - now);
        now = ms;
        assert_near(opacity(&stage), wanted, 0.01);
    }

    let theme = Theme {
        motion: MotionPreference::Reduced,
        ..light()
    };
    let mut stage = Stage::with(&theme, badge);
    for _ in 0..4 {
        assert_eq!(opacity(&stage), 1.0);
        stage.wait(300.0);
    }
}

#[test]
fn its_digits_have_equal_width() {
    let width = |label: &'static str| {
        let stage = Stage::open(|ui| Badge::new(label).show(ui));
        stage.part("badge").width()
    };
    assert_eq!(width("111 left"), width("888 left"));
    assert_eq!(width("v1.1"), width("v4.7"));
    assert_ne!(width("iii left"), width("mmm left"));
}

#[test]
fn it_is_plain_text_and_a_status_when_it_is_live() {
    let stage = Stage::open(|ui| Badge::new("New").show(ui));
    let node = stage.node_of("badge");
    assert_eq!((node.role(), node.value()), (Role::Label, Some("New")));
    assert_eq!(node.live(), None);

    let held = Held::new("Connected", BadgeVariant::Success);
    let mut stage = Stage::open(|ui| Badge::new(*held.label.borrow()).live(true).show(ui));
    let node = |stage: &Stage<'_>| {
        let node = stage.node(Role::Status);
        (node.label().map(str::to_owned), node.live())
    };
    assert_eq!(node(&stage), (Some("Connected".into()), Some(Live::Polite)));
    held.set("Not connected", BadgeVariant::Success);
    stage.rest();
    // The label that leaves is only drawn, so it is announced once.
    assert_eq!(node(&stage), (Some("Not connected".into()), Some(Live::Polite)));
    assert_eq!(stage.nodes(Role::Status).len(), 1);
    assert!(stage.nodes(Role::Label).is_empty());
}

#[test]
fn a_text_can_be_announced_without_being_drawn() {
    let says = RefCell::new(Vec::new());
    let mut stage = Stage::open(|ui| {
        for (text, role) in says.borrow_mut().drain(..) {
            announce(ui.ctx(), text, role);
        }
    });
    assert!(stage.nodes(Role::Status).is_empty());
    says.borrow_mut().push(("2 results", Announcement::Status));
    says.borrow_mut().push(("It failed.", Announcement::Alert));
    stage.rest();
    let node = stage.node(Role::Status);
    assert_eq!(
        (node.label(), node.live()),
        (Some("2 results"), Some(Live::Polite))
    );
    let node = stage.node(Role::Alert);
    assert_eq!(
        (node.label(), node.live()),
        (Some("It failed."), Some(Live::Assertive))
    );
    says.borrow_mut().push(("1 result", Announcement::Status));
    stage.rest();
    assert_eq!(stage.node(Role::Status).label(), Some("1 result"));
    assert_eq!(stage.nodes(Role::Status).len(), 1);
    assert!(stage.texts().is_empty());
}

#[test]
fn each_variant_has_its_colours() {
    for (variant, fill, line, ink) in [
        (
            BadgeVariant::Primary,
            Some(LIGHT.primary_fill),
            LIGHT.primary_outline,
            LIGHT.primary_on,
        ),
        (
            BadgeVariant::Secondary,
            Some(LIGHT.card),
            LIGHT.border,
            LIGHT.muted_foreground,
        ),
        (BadgeVariant::Outline, None, LIGHT.border_strong, LIGHT.foreground),
        (
            BadgeVariant::Success,
            Some(LIGHT.success_tint),
            LIGHT.success_tint_hover,
            LIGHT.success_text,
        ),
        (
            BadgeVariant::Warning,
            Some(LIGHT.warning_tint),
            LIGHT.warning_tint_hover,
            LIGHT.warning_text,
        ),
        (
            BadgeVariant::Destructive,
            Some(LIGHT.destructive_tint),
            LIGHT.destructive_tint_hover,
            LIGHT.destructive_text,
        ),
    ] {
        let stage = Stage::open(|ui| Badge::new("New").icon(Icon::Check).variant(variant).show(ui));
        let mut rects = stage.rects().into_iter();
        let found = rects.find(|seen| seen.fill != Color32::TRANSPARENT);
        assert_eq!(found.map(|seen| seen.fill), fill.map(color32), "{variant:?}");
        assert!(stage.line(color32(line)).is_some(), "{variant:?}");
        assert_eq!(stage.text().color, color32(ink), "{variant:?}");
        assert_eq!(stage.pictures()[0].1, color32(ink), "{variant:?}");
    }
}

#[test]
fn it_has_the_measures_of_its_contract() {
    let stage = Stage::open(|ui| Badge::new("Connected").icon(Icon::Check).show(ui));
    let [badge, icon, label] = ["badge", "icon", "label"].map(|name| stage.part(name));
    assert_eq!(badge.height(), 24.0);
    assert_eq!(stage.fill().radius, 12.0);
    assert_eq!(icon.size(), vec2(12.0, 12.0));
    assert_eq!(icon.left() - badge.left(), 8.0);
    assert_eq!(label.left() - icon.right(), 6.0);
    assert_near(badge.right() - label.right(), 8.0, 0.01);
    assert_eq!(label.center().y, badge.center().y);
}

#[test]
fn a_label_that_does_not_fit_ends_with_an_ellipsis() {
    let label = "Only in the project harbour-api, and only until the end of this session";
    let stage = Stage::open(|ui| {
        ui.set_max_width(200.0);
        Badge::new(label).show(ui);
    });
    assert_eq!(stage.part("badge").width(), 200.0);
    assert!(stage.text().is_cut);
    assert_eq!(stage.node_of("badge").value(), Some(label));
}

#[test]
fn no_ink_of_the_old_theme_is_left_while_the_labels_change() {
    let dark = Theme {
        mode: Mode::Dark,
        ..Theme::default()
    };
    let yellow = Theme {
        primary: Primary::from(Color::new(250, 204, 21, 255)),
        ..light()
    };
    // The theme changes while the old label leaves, or in the very frame of the new label.
    for wait in [16.0, 0.0] {
        for (theme, variant) in [(&dark, BadgeVariant::Secondary), (&yellow, BadgeVariant::Primary)] {
            let held = Held::new("One", variant);
            let mut stage = Stage::open(|ui| held.show(ui));
            let old = stage.text().color;
            held.set("Two", variant);
            if wait > 0.0 {
                stage.rest();
                stage.wait(wait);
                assert!(find(&stage.texts(), "One").is_some(), "it is still leaving");
            }
            stage.apply(theme);
            for _ in 0..3 {
                stage.frame(16.0, Vec::new());
                let colors = Theme::of(&stage.ctx).colors;
                let ink = if variant == BadgeVariant::Primary {
                    colors.primary_on
                } else {
                    colors.muted_foreground
                };
                assert_ne!(color32(ink), old, "the themes differ in it");
                for text in stage.some_texts() {
                    let faded = color32(ink).gamma_multiply(opacity(&text, ink));
                    let channels = text.color.to_array().into_iter().zip(faded.to_array());
                    for (got, wanted) in channels {
                        // Each of the two was rounded.
                        let differs = got.abs_diff(wanted);
                        assert!(differs <= 1, "{} after {wait} ms: {:?}", text.text, text.color);
                    }
                }
            }
        }
    }
}

#[test]
fn two_announcements_of_one_kind_in_one_frame_are_both_said_in_their_order_and_once() {
    let says = RefCell::new(Vec::new());
    let mut stage = Stage::open(|ui| {
        for (text, role) in says.borrow_mut().drain(..) {
            announce(ui.ctx(), text, role);
        }
    });
    // What a screen reader says: each live region that comes, or that gets another text.
    let mut said = Vec::new();
    let mut known: Vec<(NodeId, String)> = Vec::new();
    for texts in [vec!["a", "b"], Vec::new(), vec!["c"], vec!["c"], vec!["d", "d"]] {
        *says.borrow_mut() = texts
            .into_iter()
            .map(|text| (text, Announcement::Status))
            .collect();
        for _ in 0..4 {
            stage.frame(16.0, Vec::new());
            let now = stage.live(Role::Status);
            said.extend(
                now.iter()
                    .filter(|one| !known.contains(one))
                    .map(|(_, text)| text.clone()),
            );
            known = now;
        }
    }
    assert_eq!(said, ["a", "b", "c", "c", "d", "d"]);
}

#[test]
fn both_labels_stay_within_the_place_of_the_label_while_a_spinner_or_an_icon_comes_or_goes() {
    /// A label, and what stands in front of it.
    type Shows = (&'static str, BadgeVariant, Option<&'static str>);
    const NOT: Shows = ("Not connected", BadgeVariant::Destructive, None);
    const LOADS: Shows = ("Connecting…", BadgeVariant::Secondary, Some("spinner"));
    const DONE: Shows = ("Connected", BadgeVariant::Success, None);
    const SHOWS: Shows = ("On", BadgeVariant::Success, Some("icon"));
    let mut wrong = Vec::new();
    for (from, to) in [
        (NOT, LOADS),
        (LOADS, NOT),
        (LOADS, DONE),
        (NOT, SHOWS),
        (SHOWS, NOT),
        (SHOWS, LOADS),
    ] {
        let now = Cell::new(from);
        let mut stage = Stage::open(|ui| {
            let (label, variant, front) = now.get();
            let badge = Badge::new(label)
                .variant(variant)
                .loading(front == Some("spinner"));
            let badge = if front == Some("icon") {
                badge.icon(Icon::Check)
            } else {
                badge
            };
            badge.show(ui);
        });
        now.set(to);
        stage.rest();
        let mut passed = 0;
        for step in 0..50 {
            if step > 0 {
                stage.wait(if step < 10 { 15.0 } else { 30.0 });
            }
            let badge = stage.part("badge");
            let start =
                to.2.map_or(badge.left() + 8.0, |front| stage.part(front).right() + 6.0);
            let texts = stage.texts();
            passed += texts.len() - 1;
            for text in texts {
                let is_inside =
                    text.shown.left() > start - 0.01 && text.shown.right() < badge.right() - 8.0 + 0.6;
                if text.shown.is_positive() && !is_inside {
                    wrong.push(format!(
                        "{} to {}, step {step}: {} at {:?}, and its place is {start}..{}",
                        from.0,
                        to.0,
                        text.text,
                        text.shown,
                        badge.right() - 8.0
                    ));
                }
            }
        }
        assert!(
            passed > 5,
            "{} to {}: both were seen {passed} times",
            from.0,
            to.0
        );
        // A Badge that loads goes on pulsing.
        assert!(stage.is_at_rest() || to.2 == Some("spinner"));
        // At rest nothing is cut.
        let text = stage.text();
        assert_eq!(text.shown, text.rect, "{}", to.0);
    }
    assert!(wrong.is_empty(), "{} wrong:\n{}", wrong.len(), wrong.join("\n"));
}
