//! Tabs: what a case of its contract cannot say.

use std::cell::RefCell;

use egui::accesskit::Role;
use egui::{Key, Rect, Sense, Ui, pos2, vec2};
use pickman_behavior::spring::{MotionStart, Spring, Transition, transition_at};
use pickman_egui::theme::color32;
use pickman_egui::{
    Button, Icon, MotionPreference, Tabs, TabsEvent, TabsItem, TabsVariant, Theme, Typography,
};
use pickman_tokens::{Colors, Motion, Opacity};

use crate::stage::{Stage, assert_near, assert_same_place, light};

const LIGHT: Colors = Colors::LIGHT;
const MOTION: Motion = Motion::BASE;

const NAMES: [(&str, &str); 3] = [
    ("general", "General"),
    ("model", "Model"),
    ("permissions", "Permissions"),
];

/// Three tabs. The panel of "Model" holds a Button, and the others a text.
fn items() -> Vec<TabsItem<'static>> {
    let item = |(value, label): (&'static str, &'static str)| {
        TabsItem::new(value, label).content(move |ui| {
            if value == "model" {
                Button::new("Replace").show(ui);
            } else {
                Typography::new(format!("The panel of {label}")).show(ui);
            }
        })
    };
    NAMES.map(item).into()
}

/// What an application holds.
#[derive(Default)]
struct Held {
    value: RefCell<Option<String>>,
    events: RefCell<Vec<TabsEvent>>,
}

impl Held {
    fn new(value: &str) -> Self {
        let held = Self::default();
        held.set(value);
        held
    }

    fn set(&self, value: &str) {
        *self.value.borrow_mut() = Some(value.to_owned());
    }

    fn show(&self, ui: &mut Ui, change: impl FnOnce(Tabs<'_>) -> Tabs<'_>) {
        self.show_items(ui, items(), change);
    }

    fn show_items(&self, ui: &mut Ui, items: Vec<TabsItem<'_>>, change: impl FnOnce(Tabs<'_>) -> Tabs<'_>) {
        let mut value = self.value.borrow().clone();
        let answer = change(Tabs::new("Settings", items, &mut value)).show(ui);
        *self.value.borrow_mut() = value;
        self.events.borrow_mut().extend(answer.events);
    }
}

fn line(tabs: Tabs<'_>) -> Tabs<'_> {
    tabs.variant(TabsVariant::Line)
}

fn on_its_way(transition: Transition, from: f32, to: f32, ms: f64) -> f32 {
    let start = MotionStart {
        position: f64::from(from),
        target: f64::from(to),
        speed: 0.0,
    };
    transition_at(transition, start, ms).position as f32
}

const PILL: Transition = Transition::Spring(Spring {
    stiffness: MOTION.spring_pill_stiffness,
    damping: MOTION.spring_pill_damping,
    mass: MOTION.spring_pill_mass,
});

#[test]
fn the_old_panel_is_gone_at_once_and_the_new_one_enters_from_4_below() {
    let held = Held::new("general");
    let mut stage = Stage::open(|ui| held.show(ui, |tabs| tabs));
    held.set("permissions");
    stage.frame(0.0, Vec::new());
    assert_eq!(stage.maybe("panel/general"), None);
    let enters = Transition::Timed {
        duration: MOTION.duration_d200,
        curve: MOTION.curve_out,
    };
    let rest = stage.part("panel/permissions").min;
    let labels: Vec<_> = NAMES.iter().map(|(_, label)| *label).collect();
    let texts = stage.texts();
    let others = texts.iter().filter(|seen| !labels.contains(&seen.text.as_str()));
    assert_eq!(others.count(), 0, "after 0 ms nothing is seen of either");
    for (wait, ms) in [(16.0, 16.0), (84.0, 100.0), (100.0, 200.0)] {
        stage.wait(wait);
        let texts = stage.texts();
        let text = texts.iter().find(|seen| seen.text == "The panel of Permissions");
        let text = text.unwrap_or_else(|| panic!("the new panel is not there after {ms}"));
        let opacity = on_its_way(enters, 0.0, 1.0, ms);
        assert_near(f32::from(text.color.a()) / 255.0, opacity, 0.01);
        let y = on_its_way(enters, 4.0, 0.0, ms);
        assert_near(text.rect.top() - rest.y, y, 0.01);
        assert!(!texts.iter().any(|seen| seen.text == "The panel of General"));
    }
    assert!(held.events.borrow().is_empty(), "the application chose it");
}

#[test]
fn the_first_panel_is_there_at_once() {
    let held = Held::new("general");
    let stage = Stage::open(|ui| held.show(ui, |tabs| tabs));
    let texts = stage.texts();
    let text = texts.iter().find(|seen| seen.text == "The panel of General");
    assert_eq!(text.map(|text| text.color), Some(color32(LIGHT.foreground)));
    assert!(stage.is_at_rest());
}

#[test]
fn as_a_line_the_list_has_a_line_below_and_the_mark_glides_on_it() {
    let held = Held::new("general");
    let mut stage = Stage::open(|ui| held.show(ui, line));
    let list = stage.part("list");
    let below = Rect::from_min_max(pos2(list.left(), list.bottom() - 1.0), list.max);
    assert_eq!(stage.fill_of(below).fill, color32(LIGHT.border));
    assert_eq!(stage.part("listLine"), below);
    // Around it is no other line.
    let borders = stage.rects().into_iter();
    let borders = borders.filter(|seen| seen.fill == color32(LIGHT.border) || seen.line.width > 0.0);
    assert_eq!(borders.count(), 1);

    let (from, to) = (stage.part("tab/general"), stage.part("tab/permissions"));
    let under = |tab: Rect| Rect::from_min_max(pos2(tab.left(), list.bottom() - 1.0), tab.max);
    assert_same_place(stage.part("mark"), under(from));
    assert_eq!(stage.fill_of(under(from)).fill, color32(LIGHT.primary_outline));
    held.set("permissions");
    stage.rest();
    stage.wait(100.0);
    let mark = stage.part("mark");
    assert_near(mark.left(), on_its_way(PILL, from.left(), to.left(), 100.0), 0.05);
    assert_near(
        mark.width(),
        on_its_way(PILL, from.width(), to.width(), 100.0),
        0.05,
    );
    assert_eq!((mark.top(), mark.height()), (list.bottom() - 1.0, 1.0));
}

#[test]
fn the_pill_glides_as_the_mark_does_and_shows_the_labels_in_its_own_colour() {
    let held = Held::new("general");
    let mut stage = Stage::open(|ui| held.show(ui, |tabs| tabs));
    let (from, to) = (stage.part("tab/general"), stage.part("tab/permissions"));
    held.set("permissions");
    stage.rest();
    stage.wait(100.0);
    let pill = stage.part("pill");
    assert_near(pill.left(), on_its_way(PILL, from.left(), to.left(), 100.0), 0.05);
    assert_near(
        pill.width(),
        on_its_way(PILL, from.width(), to.width(), 100.0),
        0.05,
    );
    for (_, label) in NAMES {
        let texts = stage.texts().into_iter().filter(|seen| seen.text == label);
        for seen in texts.filter(|seen| seen.color == color32(LIGHT.primary_on)) {
            let shown = seen.shown;
            assert!(
                !shown.is_positive() || pill.expand(0.01).contains_rect(shown),
                "{label}"
            );
        }
    }
    assert_eq!(stage.fill_of(pill).fill, color32(LIGHT.primary_fill));
}

#[test]
fn under_reduced_motion_the_pill_and_the_panel_are_in_their_places_at_once() {
    let theme = Theme {
        motion: MotionPreference::Reduced,
        ..light()
    };
    let held = Held::new("general");
    let mut stage = Stage::with(&theme, |ui| held.show(ui, |tabs| tabs));
    held.set("permissions");
    stage.frame(0.0, Vec::new());
    assert_same_place(stage.part("pill"), stage.part("tab/permissions"));
    let panel = stage.part("panel/permissions");
    stage.wait(16.0);
    let texts = stage.texts();
    let text = texts.iter().find(|seen| seen.text == "The panel of Permissions");
    let text = text.unwrap_or_else(|| panic!("the new panel is not there"));
    assert_eq!(text.rect.top(), panel.top());
    let alpha = text.color.a();
    assert!(
        (1..255).contains(&alpha),
        "its opacity still takes its time: {alpha}"
    );
}

#[test]
fn a_screen_reader_gets_the_chosen_panel_only() {
    let held = Held::new("general");
    let mut stage = Stage::open(|ui| held.show(ui, |tabs| tabs));
    // Each panel is named by its tab.
    let panels = |stage: &Stage<'_>, tab: &str| {
        let panels = stage.nodes(Role::TabPanel);
        assert_eq!(panels.len(), 1);
        assert_eq!(panels[0].labelled_by(), [stage.id_of(tab).accesskit_id()]);
    };
    let texts = |stage: &Stage<'_>| -> Vec<Option<String>> {
        let texts = stage.nodes(Role::Label).into_iter();
        texts.map(|node| node.value().map(str::to_owned)).collect()
    };
    panels(&stage, "tab/general");
    assert_eq!(texts(&stage), [Some("The panel of General".to_owned())]);
    held.set("permissions");
    stage.rest();
    panels(&stage, "tab/permissions");
    assert_eq!(texts(&stage), [Some("The panel of Permissions".to_owned())]);
}

#[test]
fn a_panel_without_anything_to_focus_takes_the_focus_and_shows_it() {
    let held = Held::new("general");
    let mut stage = Stage::open(|ui| {
        held.show(ui, |tabs| tabs);
        Button::new("Next").show(ui);
    });
    stage.key(Key::Tab);
    assert_eq!(stage.focus().as_deref(), Some("tab/general"));
    stage.key(Key::Tab);
    assert_eq!(stage.focus().as_deref(), Some("panel/general"));
    let ring = stage.line(color32(LIGHT.ring));
    let ring = ring.unwrap_or_else(|| panic!("the panel shows no focus line"));
    let panel = stage.part("panel/general");
    assert_same_place(ring.rect, panel.expand(4.0));
    assert!(ring.clip.contains_rect(ring.rect));
    // The arrow keys do not go to the nearest control.
    stage.key(Key::ArrowDown);
    assert_eq!(stage.focus().as_deref(), Some("panel/general"));
    stage.key(Key::Tab);
    assert_eq!(stage.focus().as_deref(), Some("control"));
}

#[test]
fn a_panel_with_a_button_gives_the_focus_to_that() {
    let held = Held::new("model");
    let mut stage = Stage::open(|ui| held.show(ui, |tabs| tabs));
    stage.key(Key::Tab);
    assert_eq!(stage.focus().as_deref(), Some("tab/model"));
    stage.key(Key::Tab);
    assert_eq!(stage.focus().as_deref(), Some("control"));
    let ring = stage.line(color32(LIGHT.ring)).map(|ring| ring.rect);
    assert_eq!(ring, Some(stage.part("control").expand(4.0)));
}

#[test]
fn a_list_that_does_not_fit_scrolls_and_shows_the_focus_line_in_full() {
    for variant in TabsVariant::ALL {
        let held = Held::new("tab 0");
        let mut stage = Stage::open(|ui| {
            ui.set_max_width(240.0);
            let items = (0..8).map(|index| TabsItem::new(format!("tab {index}"), format!("Number {index}")));
            held.show_items(ui, items.collect(), |tabs| tabs.variant(variant));
        });
        let list = stage.part("list");
        assert_eq!(list.width(), 240.0);
        assert!(stage.part("tab/tab 7").left() > list.right());
        stage.key(Key::Tab);
        for (key, name) in [
            (Key::End, "tab/tab 7"),
            (Key::ArrowLeft, "tab/tab 6"),
            (Key::Home, "tab/tab 0"),
        ] {
            stage.key(key);
            stage.wait(600.0);
            assert_eq!(stage.focus().as_deref(), Some(name));
            let tab = stage.part(name);
            assert!(list.contains_rect(tab), "{variant:?}: {name} at {tab} in {list}");
            let ring = stage.line(color32(LIGHT.ring));
            let ring = ring.unwrap_or_else(|| panic!("{name} shows no focus line"));
            assert_same_place(ring.rect, tab.expand(4.0));
            assert!(ring.clip.contains_rect(ring.rect), "{variant:?}: {name} is cut");
        }
    }
}

#[test]
fn what_the_application_chooses_comes_into_view() {
    let held = Held::new("tab 0");
    let mut stage = Stage::open(|ui| {
        ui.set_max_width(240.0);
        let items = (0..8).map(|index| TabsItem::new(format!("tab {index}"), format!("Number {index}")));
        held.show_items(ui, items.collect(), |tabs| tabs);
    });
    held.set("tab 5");
    stage.frame(0.0, Vec::new());
    let (list, tab) = (stage.part("list"), stage.part("tab/tab 5"));
    assert!(list.contains_rect(tab), "{tab} in {list}");
}

#[test]
fn without_a_value_the_first_tab_is_chosen_and_nothing_fires() {
    let held = Held::default();
    let stage = Stage::open(|ui| held.show(ui, |tabs| tabs));
    assert!(stage.maybe("panel/general").is_some());
    assert_eq!(stage.node_of("tab/general").is_selected(), Some(true));
    assert!(held.events.borrow().is_empty());
}

#[test]
fn a_disabled_tab_stays_chosen_and_tab_goes_to_the_first_other_one() {
    let held = Held::new("model");
    let mut stage = Stage::open(|ui| {
        let mut items = items();
        items[1].disabled = true;
        held.show_items(ui, items, |tabs| tabs);
    });
    assert!(stage.maybe("panel/model").is_some());
    stage.key(Key::Tab);
    assert_eq!(stage.focus().as_deref(), Some("tab/general"));
    assert_eq!(held.value.borrow().as_deref(), Some("model"));
    // It is dimmed as one piece, with its pill, and once.
    let pill = stage.fill_of(stage.part("tab/model")).fill;
    assert_near(f32::from(pill.a()) / 255.0, Opacity::BASE.disabled, 0.01);
}

#[test]
fn a_disabled_tab_is_dimmed() {
    let held = Held::new("general");
    let stage = Stage::open(|ui| {
        let mut items = items();
        items[2].disabled = true;
        held.show_items(ui, items, |tabs| tabs);
    });
    let alpha = |label: &str| {
        let texts = stage.texts();
        let text = texts.iter().find(|seen| seen.text == label);
        text.map_or(0.0, |text| f32::from(text.color.a()) / 255.0)
    };
    assert_near(alpha("Permissions"), Opacity::BASE.disabled, 0.01);
    assert_eq!(alpha("Model"), 1.0);
}

#[test]
fn stretched_tabs_are_equally_wide_with_their_label_in_the_middle() {
    for variant in TabsVariant::ALL {
        let held = Held::new("general");
        let stage = Stage::open(|ui| held.show(ui, |tabs| tabs.variant(variant).stretch(true)));
        assert_eq!(stage.part("list").width(), 600.0);
        let texts = stage.texts();
        let first = stage.part("tab/general").width();
        for (value, label) in NAMES {
            let tab = stage.part(&format!("tab/{value}"));
            assert_near(tab.width(), first, 0.01);
            let text = texts.iter().find(|seen| seen.text == label);
            let text = text.unwrap_or_else(|| panic!("no label {label}"));
            assert_near(text.rect.center().x, tab.center().x, 0.51);
        }
        assert!(first > 190.0, "{variant:?}: {first}");
    }
}

#[test]
fn it_has_the_measures_of_its_contract() {
    for (variant, padding, height, inside) in [
        (TabsVariant::Pill, 4.0, 32.0, 14.0),
        (TabsVariant::Line, 0.0, 44.0, 12.0),
    ] {
        let held = Held::new("general");
        let stage = Stage::open(|ui| {
            let items = vec![
                TabsItem::new("general", "General").icon(Icon::Eye),
                TabsItem::new("model", "Model"),
            ];
            held.show_items(ui, items, |tabs| tabs.variant(variant));
        });
        let (list, first) = (stage.part("list"), stage.part("tab/general"));
        assert_eq!(first.min, list.min + vec2(padding, padding), "{variant:?}");
        assert_eq!(first.height(), height);
        assert_eq!(list.height(), height + 2.0 * padding);
        let second = stage.part("tab/model");
        assert_near(second.left() - first.right(), 4.0, 0.01);
        assert_near(list.right() - second.right(), padding, 0.01);
        let (icon, _) = stage.pictures()[0];
        assert_near(icon.left() - first.left(), inside, 0.51);
        assert_eq!(icon.size(), vec2(16.0, 16.0));
        let texts = stage.texts();
        let text = texts.iter().find(|seen| seen.text == "General");
        assert_near(
            text.map_or(0.0, |text| text.rect.left()) - icon.right(),
            6.0,
            0.51,
        );
    }
}

#[test]
fn the_panel_stands_below_the_list_whatever_the_spacing_of_the_application() {
    let held = Held::new("general");
    let mut stage = Stage::open(|ui| {
        ui.spacing_mut().item_spacing = vec2(30.0, 30.0);
        let two = TabsItem::new("general", "General").content(|ui| {
            for _ in 0..2 {
                ui.allocate_exact_size(vec2(40.0, 10.0), Sense::empty());
            }
        });
        held.show_items(ui, vec![two], |tabs| tabs);
    });
    for (window, gap) in [(640.0, 24.0), (639.0, 16.0), (640.0, 24.0)] {
        stage.resize(vec2(window, 600.0));
        let (list, panel) = (stage.part("list"), stage.part("panel/general"));
        assert_eq!(panel.top() - list.bottom(), gap, "in a window of {window}");
    }
    let panel = stage.part("panel/general");
    assert_eq!(panel.width(), 600.0, "it is as wide as its parent allows");
    // In the panel, the spacing is that of the application.
    assert_eq!(panel.height(), 50.0);
}

#[test]
fn at_rest_it_asks_for_no_frame() {
    for value in ["general", "model"] {
        let held = Held::new(value);
        let mut stage = Stage::open(|ui| held.show(ui, |tabs| tabs));
        assert!(stage.is_at_rest(), "{value}");
        held.set("permissions");
        stage.rest();
        assert!(!stage.is_at_rest());
        stage.wait(2500.0);
        assert!(stage.is_at_rest());
    }
}
