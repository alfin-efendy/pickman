//! Toggle Group: what a case of its contract cannot say.

use std::cell::{Cell, RefCell};

use egui::accesskit::{Invalid, Role, Toggled};
use egui::{Color32, Key, Rect, Ui, vec2};
use pickman_behavior::spring::{MotionStart, Spring, Transition, transition_at};
use pickman_egui::shared::FieldScope;
use pickman_egui::theme::color32;
use pickman_egui::{Button, Icon, MotionPreference, Theme, ToggleGroup, ToggleGroupEvent, ToggleGroupItem};
use pickman_tokens::{Colors, Motion, Opacity};

use crate::stage::{SeenText, Stage, assert_near, assert_same_place, light};

const LIGHT: Colors = Colors::LIGHT;
const MOTION: Motion = Motion::BASE;

fn items() -> Vec<ToggleGroupItem<'static>> {
    vec![
        ToggleGroupItem::new("system", "System"),
        ToggleGroupItem::new("light", "Light"),
        ToggleGroupItem::new("dark", "Dark"),
    ]
}

/// What an application holds for a group with one choice, or with several.
struct Held<T> {
    value: RefCell<T>,
    events: RefCell<Vec<ToggleGroupEvent>>,
}

impl<T: Clone> Held<T> {
    fn new(value: T) -> Self {
        Self {
            value: RefCell::new(value),
            events: RefCell::default(),
        }
    }

    fn show(&self, ui: &mut Ui, draw: impl FnOnce(&mut Ui, &mut T) -> Vec<ToggleGroupEvent>) {
        let mut value = self.value.borrow().clone();
        let events = draw(ui, &mut value);
        *self.value.borrow_mut() = value;
        self.events.borrow_mut().extend(events);
    }

    fn set(&self, value: T) {
        *self.value.borrow_mut() = value;
    }
}

fn one(value: Option<&str>) -> Held<Option<String>> {
    Held::new(value.map(str::to_owned))
}

fn several(values: &[&str]) -> Held<Vec<String>> {
    Held::new(values.iter().map(|value| (*value).to_owned()).collect())
}

fn theme_of(held: &Held<Option<String>>, ui: &mut Ui) {
    held.show(ui, |ui, value| {
        ToggleGroup::new(items(), value).label("Theme").show(ui).events
    });
}

/// A part of a movement between two values, so many milliseconds after it began.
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

/// The pieces of a text that are seen in a colour.
fn pieces(stage: &Stage<'_>, text: &str, color: Color32) -> Vec<Rect> {
    let texts = stage.texts().into_iter();
    let texts = texts.filter(|seen| seen.text == text && seen.color == color);
    texts
        .map(|seen| seen.shown)
        .filter(|shown| shown.is_positive())
        .collect()
}

fn text<'a>(texts: &'a [SeenText], wanted: &str) -> &'a SeenText {
    let mut texts = texts.iter();
    texts
        .find(|seen| seen.text == wanted)
        .unwrap_or_else(|| panic!("no text {wanted}"))
}

#[test]
fn the_pill_travels_on_its_spring_and_the_text_changes_its_colour_at_its_edge() {
    let held = one(Some("system"));
    let mut stage = Stage::open(|ui| theme_of(&held, ui));
    let (from, to) = (stage.part("item/system"), stage.part("item/dark"));
    assert_same_place(stage.part("pill"), from);
    held.set(Some("dark".into()));
    stage.rest();
    assert_same_place(stage.part("pill"), from);

    let (on, off) = (color32(LIGHT.primary_on), color32(LIGHT.muted_foreground));
    stage.wait(100.0);
    let pill = stage.part("pill");
    assert_near(pill.left(), on_its_way(PILL, from.left(), to.left(), 100.0), 0.05);
    assert_near(
        pill.width(),
        on_its_way(PILL, from.width(), to.width(), 100.0),
        0.05,
    );
    let mut cuts = 0;
    for name in ["System", "Light", "Dark"] {
        let texts = stage.texts();
        let whole = text(&texts, name).rect;
        // Below the pill lies the text in the colour of an item that is not chosen, and the pill hides it.
        assert_eq!(pieces(&stage, name, off), [whole], "{name}");
        let inside = pieces(&stage, name, on);
        let wanted = whole.intersect(pill);
        if wanted.is_positive() {
            assert_same_place(inside[0], wanted);
            cuts += u32::from(wanted.width() < whole.width());
        } else {
            assert!(inside.is_empty(), "{name}: {inside:?}");
        }
    }
    assert!(cuts > 0, "the edge of the pill goes through a text: {pill}");

    stage.wait(500.0);
    // The last piece of the way of a spring is long and very short to see.
    let left = stage.part("pill").left();
    assert_near(left, on_its_way(PILL, from.left(), to.left(), 600.0), 0.05);
    assert_near(left, to.left(), 1.0);
    assert_eq!(pieces(&stage, "Dark", on).len(), 1);
    assert!(pieces(&stage, "System", on).is_empty());
}

#[test]
fn the_first_pill_fades_in_at_its_item() {
    let held = one(None);
    let mut stage = Stage::open(|ui| theme_of(&held, ui));
    assert_eq!(stage.maybe("pill"), None);
    held.set(Some("dark".into()));
    stage.rest();
    let fade = Transition::Timed {
        duration: MOTION.duration_d160,
        curve: MOTION.curve_out,
    };
    for ms in [40.0, 80.0, 160.0] {
        stage.wait(40.0_f64.max(ms / 2.0));
        assert_same_place(stage.part("pill"), stage.part("item/dark"));
        let alpha = f32::from(stage.fill_of(stage.part("pill")).fill.a()) / 255.0;
        assert_near(alpha, on_its_way(fade, 0.0, 1.0, ms), 0.01);
    }
    stage.wait(16.0);
    assert!(stage.is_at_rest());
}

#[test]
fn with_several_choices_each_pill_fades_in_and_out_at_its_own_item() {
    let held = several(&["dark"]);
    let mut stage = Stage::open(|ui| {
        held.show(ui, |ui, value| {
            ToggleGroup::multiple(items(), value)
                .label("Format")
                .show(ui)
                .events
        });
    });
    let pills = |stage: &Stage<'_>| -> Vec<(Rect, u8)> {
        let rects = stage.rects().into_iter();
        let is_pill = |fill: Color32| fill.a() > 0 && fill.r() < 40;
        let pills = rects.filter(|seen| is_pill(seen.fill));
        pills.map(|seen| (seen.rect, seen.fill.a())).collect()
    };
    let (system, dark) = (stage.part("item/system"), stage.part("item/dark"));
    assert_eq!(pills(&stage), [(dark, 255)]);

    stage.click(system.center());
    stage.wait(16.0);
    let now = pills(&stage);
    assert_eq!(
        now.iter().map(|(rect, _)| *rect).collect::<Vec<_>>(),
        [system, dark]
    );
    assert!(now[0].1 < 255, "the new one fades in: {now:?}");
    stage.wait(160.0);
    assert_eq!(pills(&stage), [(system, 255), (dark, 255)]);
    // In the order of the items, and not of the presses.
    assert_eq!(*held.value.borrow(), ["system", "dark"]);
    assert_eq!(
        *held.events.borrow(),
        [ToggleGroupEvent::ValuesChange(vec![
            "system".into(),
            "dark".into()
        ])]
    );

    stage.click(dark.center());
    stage.wait(16.0);
    let now = pills(&stage);
    assert_eq!(now.len(), 2, "the old one fades out: {now:?}");
    assert!(now[1].1 < 255, "{now:?}");
    stage.wait(160.0);
    assert_eq!(pills(&stage), [(system, 255)]);
    assert_eq!(*held.value.borrow(), ["system"]);
}

#[test]
fn under_reduced_motion_the_pill_stands_at_the_new_item_at_once() {
    let theme = Theme {
        motion: MotionPreference::Reduced,
        ..light()
    };
    let held = one(Some("system"));
    let mut stage = Stage::with(&theme, |ui| theme_of(&held, ui));
    held.set(Some("dark".into()));
    stage.frame(0.0, Vec::new());
    assert_same_place(stage.part("pill"), stage.part("item/dark"));
}

/// Four items in a parent that is 200 wide, which are wider together.
fn narrow(held: &Held<Option<String>>, ui: &mut Ui) {
    ui.set_max_width(200.0);
    let items = [
        "Follow this device",
        "Always light",
        "Always dark",
        "High contrast",
    ];
    let items = items.map(|label| ToggleGroupItem::new(label.to_lowercase(), label));
    held.show(ui, |ui, value| {
        let group = ToggleGroup::new(items.to_vec(), value).label("Theme");
        group.show(ui).events
    });
}

#[test]
fn a_row_that_does_not_fit_scrolls_to_the_item_with_the_focus() {
    let held = one(Some("follow this device"));
    let mut stage = Stage::open(|ui| narrow(&held, ui));
    let list = stage.part("list");
    assert_eq!(list.width(), 200.0);
    assert!(
        stage.part("item/high contrast").left() > list.right(),
        "the last item is out of sight at first"
    );
    stage.key(Key::Tab);
    for (key, name) in [
        (Key::End, "high contrast"),
        (Key::ArrowLeft, "always dark"),
        (Key::Home, "follow this device"),
        (Key::ArrowLeft, "high contrast"),
    ] {
        stage.key(key);
        stage.wait(600.0);
        assert_eq!(held.value.borrow().as_deref(), Some(name));
        let item = stage.part(&format!("item/{name}"));
        assert!(list.contains_rect(item), "{name} is in view: {item} in {list}");
        // Its focus line lies outside of it, and at the ends outside of the list, and nothing cuts it.
        let line = stage.line(color32(LIGHT.ring));
        let line = line.unwrap_or_else(|| panic!("{name} shows no focus line"));
        assert_same_place(line.rect, item.expand(4.0));
        assert!(
            line.clip.contains_rect(line.rect),
            "{} cuts {}",
            line.clip,
            line.rect
        );
    }
}

#[test]
fn a_longer_row_ends_at_its_list_and_shows_its_text_in_full() {
    let held = one(Some("follow this device"));
    let stage = Stage::open(|ui| narrow(&held, ui));
    let list = stage.part("list");
    let mut count = 0;
    for seen in stage.some_texts() {
        assert!(!seen.is_cut, "{} has an ellipsis", seen.text);
        let shown = seen.shown;
        count += u32::from(shown.is_positive());
        assert!(
            !shown.is_positive() || list.contains_rect(shown),
            "{}: {shown}",
            seen.text
        );
    }
    assert!(count > 0, "a text is seen");
}

#[test]
fn in_a_field_it_takes_the_label_and_what_else_is_said() {
    let scope = FieldScope {
        label: Some("Appearance".into()),
        error: Some("Choose one.".into()),
        disabled: true,
        ..FieldScope::default()
    };
    let held = one(Some("system"));
    let mut stage = Stage::open(|ui| scope.clone().show(ui, |ui| theme_of(&held, ui)));
    let node = stage.node(Role::RadioGroup);
    assert_eq!(node.label(), Some("Appearance"));
    assert_eq!(node.description(), Some("Choose one."));
    assert_eq!(node.invalid(), Some(Invalid::True));
    assert!(node.is_disabled());
    // It does not look different: the Field dims it, and an error shows elsewhere.
    assert_eq!(stage.fill().fill, color32(LIGHT.card));
    assert_eq!(stage.line(color32(LIGHT.destructive_outline)), None);
    let light = stage.part("item/light").center();
    stage.click(light);
    assert_eq!(held.value.borrow().as_deref(), Some("system"));
    stage.key(Key::Tab);
    assert_eq!(stage.focus(), None);
}

#[test]
fn tab_goes_to_one_item_and_then_out_of_the_group() {
    let held = one(Some("light"));
    let mut stage = Stage::open(|ui| {
        theme_of(&held, ui);
        Button::new("Next").show(ui);
    });
    stage.key(Key::Tab);
    assert_eq!(stage.focus().as_deref(), Some("item/light"));
    stage.key(Key::Tab);
    assert_eq!(stage.focus().as_deref(), Some("control"));
    stage.tab_back();
    assert_eq!(stage.focus().as_deref(), Some("item/light"));
}

#[test]
fn with_several_choices_tab_goes_to_the_last_focus_then_to_the_first_choice_then_to_the_first() {
    let held = several(&["light", "dark"]);
    let draw = |ui: &mut Ui| {
        held.show(ui, |ui, value| {
            ToggleGroup::multiple(items(), value)
                .label("Format")
                .show(ui)
                .events
        });
        Button::new("Next").show(ui);
    };
    let mut stage = Stage::open(draw);
    stage.key(Key::Tab);
    assert_eq!(
        stage.focus().as_deref(),
        Some("item/light"),
        "the first chosen one"
    );
    stage.key(Key::ArrowLeft);
    assert_eq!(stage.focus().as_deref(), Some("item/system"));
    assert!(held.events.borrow().is_empty(), "moving chooses nothing");
    // Out, and round to the group again.
    stage.key(Key::Tab);
    assert_eq!(stage.focus().as_deref(), Some("control"));
    stage.key(Key::Tab);
    assert_eq!(stage.focus().as_deref(), Some("item/system"), "the last focus");

    held.set(Vec::new());
    let mut stage = Stage::open(draw);
    stage.key(Key::Tab);
    assert_eq!(stage.focus().as_deref(), Some("item/system"), "the first");
}

#[test]
fn tab_skips_a_group_whose_items_are_all_disabled() {
    let held = one(None);
    let mut stage = Stage::open(|ui| {
        held.show(ui, |ui, value| {
            let items = items().into_iter().map(|item| item.disabled(true));
            let group = ToggleGroup::new(items.collect(), value).label("Theme");
            group.show(ui).events
        });
        Button::new("Next").show(ui);
    });
    stage.key(Key::Tab);
    assert_eq!(stage.focus().as_deref(), Some("control"));
}

#[test]
fn the_pill_stays_with_its_item_when_the_room_changes() {
    let held = one(Some("dark"));
    let room = RefCell::new(600.0);
    let mut stage = Stage::open(|ui| {
        ui.set_max_width(*room.borrow());
        held.show(ui, |ui, value| {
            let group = ToggleGroup::new(items(), value).label("Theme").stretch(true);
            group.show(ui).events
        });
    });
    let before = stage.part("pill");
    *room.borrow_mut() = 300.0;
    stage.frame(0.0, Vec::new());
    assert_same_place(stage.part("pill"), stage.part("item/dark"));
    assert_ne!(stage.part("pill"), before);
    assert!(stage.is_at_rest(), "nothing glides");
}

#[test]
fn stretched_items_are_equally_wide_with_their_label_in_the_middle() {
    let held = one(Some("a"));
    let stage = Stage::open(|ui| {
        held.show(ui, |ui, value| {
            let items = vec![
                ToggleGroupItem::new("a", "A").icon(Icon::Eye),
                ToggleGroupItem::new("b", "Much longer than the first"),
            ];
            let group = ToggleGroup::new(items, value).label("Theme").stretch(true);
            group.show(ui).events
        });
    });
    assert_eq!(stage.part("list").width(), 600.0);
    let (a, b) = (stage.part("item/a"), stage.part("item/b"));
    assert_near(a.width(), 298.0, 0.01);
    assert_near(b.width(), 298.0, 0.01);
    let texts = stage.texts();
    let label = text(&texts, "Much longer than the first").rect;
    assert_near(label.center().x, b.center().x, 0.51);
    // An icon with its label is centred as one: 16 and a gap of 6 before it.
    let label = text(&texts, "A").rect;
    let (icon, _) = stage.pictures()[0];
    assert_near(label.left() - icon.right(), 6.0, 0.51);
    assert_near((icon.left() + label.right()) / 2.0, a.center().x, 0.51);
}

#[test]
fn it_has_the_measures_of_its_contract() {
    let held = one(Some("system"));
    let stage = Stage::open(|ui| theme_of(&held, ui));
    let (list, item) = (stage.part("list"), stage.part("item/system"));
    assert_eq!(item.height(), 32.0);
    assert_eq!(item.min, list.min + vec2(2.0, 2.0));
    assert_eq!(list.height(), 36.0);
    assert_near(stage.part("item/light").left(), item.right(), 0.01);
    let texts = stage.texts();
    assert_near(text(&texts, "System").rect.left() - item.left(), 14.0, 0.01);
    let ground = stage.fill();
    assert_eq!((ground.rect, ground.fill), (list, color32(LIGHT.card)));
}

#[test]
fn hover_is_the_colour_of_the_foreground() {
    let held = one(Some("system"));
    let mut stage = Stage::open(|ui| theme_of(&held, ui));
    let light = stage.part("item/light").center();
    stage.point(light);
    stage.wait(160.0);
    assert_eq!(pieces(&stage, "Light", color32(LIGHT.foreground)).len(), 1);
    assert_eq!(pieces(&stage, "Dark", color32(LIGHT.muted_foreground)).len(), 1);
}

#[test]
fn disabled_dims_the_group_once_or_one_item() {
    let alpha = |color: Color32| f32::from(color.a()) / 255.0;
    let held = one(Some("system"));
    let stage = Stage::open(|ui| {
        held.show(ui, |ui, value| {
            let mut items = items();
            items[1].disabled = true;
            let group = ToggleGroup::new(items, value).label("Theme").disabled(true);
            group.show(ui).events
        });
    });
    let dimmed = Opacity::BASE.disabled;
    assert_near(alpha(stage.fill().fill), dimmed, 0.01);
    let pill = stage.fill_of(stage.part("pill")).fill;
    assert_ne!(pill, color32(LIGHT.primary_fill), "the pill is dimmed too");
    let texts = stage.texts();
    // A disabled item in a disabled group is not dimmed a second time.
    assert_eq!(text(&texts, "Light").color, text(&texts, "Dark").color);

    let held = one(Some("system"));
    let stage = Stage::open(|ui| {
        held.show(ui, |ui, value| {
            let mut items = items();
            items[1].disabled = true;
            ToggleGroup::new(items, value).label("Theme").show(ui).events
        });
    });
    let texts = stage.texts();
    assert_near(alpha(text(&texts, "Light").color), dimmed, 0.01);
    assert_eq!(text(&texts, "Dark").color, color32(LIGHT.muted_foreground));
    assert_eq!(
        stage.fill_of(stage.part("pill")).fill,
        color32(LIGHT.primary_fill)
    );
}

#[test]
fn the_pill_of_a_disabled_item_is_dimmed_with_it_once() {
    let disabled = || {
        let mut items = items();
        items[0].disabled = true;
        items
    };
    let (one, many) = (one(Some("system")), several(&["system", "light"]));
    let single = Stage::open(|ui| {
        one.show(ui, |ui, value| {
            ToggleGroup::new(disabled(), value).label("Theme").show(ui).events
        });
    });
    let multiple = Stage::open(|ui| {
        many.show(ui, |ui, value| {
            let group = ToggleGroup::multiple(disabled(), value).label("Format");
            group.show(ui).events
        });
    });
    for stage in [&single, &multiple] {
        let pill = stage.fill_of(stage.part("item/system")).fill;
        let alpha = f32::from(pill.a()) / 255.0;
        assert_near(alpha, Opacity::BASE.disabled, 0.01);
    }
    let other = multiple.fill_of(multiple.part("item/light")).fill;
    assert_eq!(other, color32(LIGHT.primary_fill));
}

#[test]
fn of_two_items_with_one_value_the_first_is_chosen() {
    let held = one(Some("light"));
    let stage = Stage::open(|ui| {
        held.show(ui, |ui, value| {
            let items = vec![
                ToggleGroupItem::new("light", "First"),
                ToggleGroupItem::new("light", "Second"),
            ];
            ToggleGroup::new(items, value).label("Theme").show(ui).events
        });
    });
    let radios = stage.nodes(Role::RadioButton);
    let chosen = radios.iter().map(|node| (node.label(), node.toggled()));
    assert_eq!(
        chosen.collect::<Vec<_>>(),
        [
            (Some("First"), Some(Toggled::True)),
            (Some("Second"), Some(Toggled::False)),
        ]
    );
}

#[test]
fn several_choices_are_buttons_that_are_pressed_or_not() {
    let held = several(&["light"]);
    let stage = Stage::open(|ui| {
        held.show(ui, |ui, value| {
            ToggleGroup::multiple(items(), value)
                .label("Format")
                .show(ui)
                .events
        });
    });
    assert_eq!(stage.node(Role::Group).label(), Some("Format"));
    let states = stage.nodes(Role::Button).into_iter().map(|node| node.toggled());
    assert_eq!(
        states.collect::<Vec<_>>(),
        [Some(Toggled::False), Some(Toggled::True), Some(Toggled::False)]
    );
}

#[test]
fn at_rest_it_asks_for_no_frame() {
    let held = one(Some("system"));
    let mut stage = Stage::open(|ui| narrow(&held, ui));
    assert!(stage.is_at_rest());
    held.set(Some("always dark".into()));
    stage.rest();
    assert!(!stage.is_at_rest());
    stage.wait(2500.0);
    assert!(stage.is_at_rest());
}

/// A group with one choice or with several over the same items, in a parent that is this wide.
struct Group {
    is_multiple: bool,
    items: RefCell<Vec<&'static str>>,
    one: Held<Option<String>>,
    several: Held<Vec<String>>,
}

impl Group {
    fn new(is_multiple: bool, items: &[&'static str], chosen: &[&str]) -> Self {
        Self {
            is_multiple,
            items: RefCell::new(items.to_vec()),
            one: one(chosen.first().copied()),
            several: several(chosen),
        }
    }

    fn show(&self, ui: &mut Ui, change: impl Fn(&str, ToggleGroupItem<'static>) -> ToggleGroupItem<'static>) {
        let items: Vec<_> = self.items.borrow().clone();
        let items = items
            .into_iter()
            .map(|value| change(value, ToggleGroupItem::new(value, format!("Number {value}"))));
        let items: Vec<_> = items.collect();
        if self.is_multiple {
            self.several.show(ui, |ui, value| {
                ToggleGroup::multiple(items, value)
                    .label("Format")
                    .show(ui)
                    .events
            });
        } else {
            self.one.show(ui, |ui, value| {
                ToggleGroup::new(items, value).label("Format").show(ui).events
            });
        }
    }

    fn events(&self) -> usize {
        self.one.events.borrow().len() + self.several.events.borrow().len()
    }
}

#[test]
fn the_focus_and_the_pills_go_with_the_value_when_the_items_change_places() {
    for is_multiple in [false, true] {
        let group = Group::new(is_multiple, &["0", "1", "2", "3"], &["1"]);
        let mut stage = Stage::open(|ui| {
            group.show(ui, |_, item| item);
            Button::new("Next").show(ui);
        });
        stage.key(Key::Tab);
        assert_eq!(stage.focus().as_deref(), Some("item/1"));
        for changed in [vec!["1", "0", "2", "3"], vec!["7", "8", "0", "1", "2", "3"]] {
            *group.items.borrow_mut() = changed;
            stage.frame(0.0, Vec::new());
            assert_eq!(stage.focus().as_deref(), Some("item/1"), "{is_multiple}");
            assert_same_place(stage.part("pill"), stage.part("item/1"));
            stage.rest();
            assert!(stage.is_at_rest(), "nothing glides or fades: {is_multiple}");
        }
        assert_eq!(group.events(), 0);
        stage.key(Key::ArrowRight);
        assert_eq!(stage.focus().as_deref(), Some("item/2"));

        // What Tab remembers goes with the value too.
        stage.key(Key::Tab);
        *group.items.borrow_mut() = vec!["3", "2", "1", "0"];
        stage.rest();
        stage.key(Key::Tab);
        assert_eq!(stage.focus().as_deref(), Some("item/2"));
        // When that one is gone, nothing is remembered: the chosen one is next, else the first.
        stage.key(Key::Tab);
        *group.items.borrow_mut() = vec!["3", "1", "0"];
        stage.rest();
        stage.key(Key::Tab);
        let wanted = if is_multiple { "item/1" } else { "item/3" };
        assert_eq!(stage.focus().as_deref(), Some(wanted), "{is_multiple}");
    }
}

#[test]
fn of_several_items_with_one_value_each_takes_the_focus() {
    for is_multiple in [false, true] {
        let group = Group::new(is_multiple, &["a", "a", "a"], &["a"]);
        let mut stage = Stage::open(|ui| group.show(ui, |_, item| item));
        stage.key(Key::Tab);
        let mut had = vec![stage.focused()];
        for _ in 0..2 {
            stage.key(Key::ArrowRight);
            assert!(stage.focused().is_some() && !had.contains(&stage.focused()));
            had.push(stage.focused());
        }
    }
}

#[test]
fn what_the_application_chooses_comes_into_view_also_while_an_item_has_the_focus() {
    let group = Group::new(false, &["0", "1", "2", "3", "4", "5", "6", "7"], &["0"]);
    let mut stage = Stage::open(|ui| {
        ui.set_max_width(180.0);
        group.show(ui, |_, item| item);
    });
    stage.key(Key::Tab);
    group.one.set(Some("7".into()));
    stage.rest();
    stage.wait(800.0);
    let (list, last) = (stage.part("list"), stage.part("item/7"));
    assert!(list.contains_rect(last), "{last} in {list}");
    assert_eq!(group.events(), 0);
    assert_eq!(stage.focus().as_deref(), Some("item/0"), "the focus stays");
    stage.key(Key::ArrowRight);
    assert_eq!(stage.focus().as_deref(), Some("item/1"));
    let next = stage.part("item/1");
    assert!(list.contains_rect(next), "{next} in {list}");
}

#[test]
fn with_several_choices_the_item_with_the_focus_stays_in_view() {
    let group = Group::new(true, &["0", "1", "2", "3", "4", "5", "6", "7"], &["0", "7"]);
    let mut stage = Stage::open(|ui| {
        ui.set_max_width(180.0);
        group.show(ui, |_, item| item);
    });
    stage.key(Key::Tab);
    let before = stage.part("item/0");
    // Now the first chosen one is the last item.
    stage.key(Key::Space);
    assert_eq!(*group.several.value.borrow(), ["7"]);
    assert_eq!(stage.part("item/0"), before);
}

#[test]
fn an_item_as_wide_as_the_list_stands_whole_in_it_with_its_focus_line() {
    let held = one(Some("0"));
    let mut stage = Stage::open(|ui| {
        ui.set_max_width(180.0);
        held.show(ui, |ui, value| {
            let label = "Very very very very very long label";
            let items = (0..5).map(|index| ToggleGroupItem::new(index.to_string(), label));
            ToggleGroup::new(items.collect(), value)
                .label("Theme")
                .show(ui)
                .events
        });
    });
    stage.key(Key::Tab);
    for (key, name) in [(Key::ArrowRight, "item/1"), (Key::End, "item/4")] {
        stage.key(key);
        stage.wait(600.0);
        let (list, item) = (stage.part("list"), stage.part(name));
        assert!(list.expand(0.01).contains_rect(item), "{item} in {list}");
        let ring = stage.line(color32(LIGHT.ring));
        let ring = ring.unwrap_or_else(|| panic!("{name} shows no focus line"));
        assert_same_place(ring.rect, item.expand(4.0));
        assert!(ring.clip.expand(0.01).contains_rect(ring.rect), "{name} is cut");
    }
}

#[test]
fn in_a_piece_that_egui_disables_a_key_changes_nothing() {
    for is_multiple in [false, true] {
        let (group, is_off) = (Group::new(is_multiple, &["0", "1"], &["0"]), Cell::new(false));
        let mut stage = Stage::open(|ui| {
            if is_off.get() {
                ui.disable();
            }
            group.show(ui, |_, item| item);
        });
        stage.key(Key::Tab);
        assert_eq!(stage.focus().as_deref(), Some("item/0"));
        is_off.set(true);
        stage.key(Key::ArrowRight);
        stage.key(Key::Space);
        assert_eq!(group.events(), 0);
        assert_eq!(group.one.value.borrow().as_deref(), Some("0"));
    }
}

#[test]
fn with_several_choices_tab_goes_past_a_chosen_item_that_is_disabled() {
    let group = Group::new(true, &["a", "b", "c"], &["b", "c"]);
    let mut stage = Stage::open(|ui| group.show(ui, |value, item| item.disabled(value == "b")));
    stage.key(Key::Tab);
    assert_eq!(stage.focus().as_deref(), Some("item/c"));
}

#[test]
fn items_that_are_gone_leave_nothing_behind() {
    let count = Cell::new(0_u32);
    let mut stage = Stage::open(|ui| {
        count.set(count.get() + 1);
        let value = count.get().to_string();
        let items = vec![ToggleGroupItem::new(value.clone(), "Only one")];
        ToggleGroup::multiple(items, &mut vec![value])
            .label("Format")
            .show(ui);
    });
    stage.key(Key::Tab);
    let kept = [100, 200, 300].map(|wanted| {
        while count.get() < wanted {
            stage.frame(16.0, Vec::new());
        }
        stage.ctx.data(|data| data.len())
    });
    assert_eq!(kept, [kept[0]; 3]);
}

#[test]
fn the_text_in_each_pill_and_the_icons_are_parts_and_announced_once() {
    for is_multiple in [false, true] {
        let group = Group::new(is_multiple, &["0", "1", "2"], &["0", "2"]);
        let stage = Stage::open(|ui| {
            group.show(
                ui,
                |value, item| {
                    if value == "0" { item.icon(Icon::Eye) } else { item }
                },
            );
        });
        let (icon, _) = stage.pictures()[0];
        assert_same_place(stage.part("icon/0"), icon);
        assert_eq!(stage.maybe("icon/1"), None);
        let texts = stage.texts();
        let chosen = stage.part("chosenText/0");
        assert_same_place(chosen, icon.union(text(&texts, "Number 0").rect));
        assert_eq!(stage.seen("chosenText/0"), Some(chosen));
        assert_eq!(stage.seen("chosenText/1"), None);
        let last = is_multiple.then(|| text(&texts, "Number 2").rect);
        assert_eq!(stage.seen("chosenText/2"), last);
        let role = if is_multiple {
            Role::Button
        } else {
            Role::RadioButton
        };
        let names: Vec<_> = stage.nodes(role).iter().map(|node| node.label()).collect();
        assert_eq!(names, [Some("Number 0"), Some("Number 1"), Some("Number 2")]);
        for name in ["icon/0", "chosenText/0"] {
            assert!(!stage.has_node(stage.id_of(name).accesskit_id()), "{name}");
        }
    }
}

#[test]
fn when_the_item_with_the_focus_is_gone_nothing_is_remembered() {
    for is_multiple in [false, true] {
        let group = Group::new(is_multiple, &["0", "1", "2", "3"], &["2"]);
        let mut stage = Stage::open(|ui| group.show(ui, |_, item| item));
        stage.key(Key::Tab);
        stage.key(Key::ArrowRight);
        assert_eq!(stage.focus().as_deref(), Some("item/3"));
        group.one.set(Some("2".into()));
        *group.items.borrow_mut() = vec!["0", "1", "2"];
        stage.rest();
        assert_eq!(stage.focus(), None);
        // Also when it comes back.
        *group.items.borrow_mut() = vec!["0", "1", "2", "3"];
        stage.rest();
        stage.key(Key::Tab);
        assert_eq!(stage.focus().as_deref(), Some("item/2"), "{is_multiple}");
    }
}
