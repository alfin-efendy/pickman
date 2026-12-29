//! Radio Group: what a case of its contract cannot say.

use std::cell::RefCell;

use egui::accesskit::{Invalid, Role, Toggled};
use egui::{Color32, Event, Key, Rect, Ui, vec2};
use pickman_behavior::spring::{MotionStart, Spring, Transition, transition_at};
use pickman_egui::shared::FieldScope;
use pickman_egui::theme::color32;
use pickman_egui::{Button, MotionPreference, RadioGroup, RadioGroupEvent, RadioGroupItem, Theme};
use pickman_tokens::{Colors, Motion, Opacity};

use crate::stage::{Stage, assert_near, assert_same_place, key_event, light};

const LIGHT: Colors = Colors::LIGHT;
const MOTION: Motion = Motion::BASE;

fn items() -> Vec<RadioGroupItem> {
    vec![
        RadioGroupItem::new("quick", "Quick").description("Answers at once."),
        RadioGroupItem::new("balanced", "Balanced"),
        RadioGroupItem::new("thorough", "Thorough"),
    ]
}

/// What an application holds.
#[derive(Default)]
struct Held {
    value: RefCell<Option<String>>,
    events: RefCell<Vec<RadioGroupEvent>>,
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

    fn show(&self, ui: &mut Ui, change: impl FnOnce(RadioGroup<'_>) -> RadioGroup<'_>) {
        self.show_items(ui, items(), change);
    }

    fn show_items(
        &self,
        ui: &mut Ui,
        items: Vec<RadioGroupItem>,
        change: impl FnOnce(RadioGroup<'_>) -> RadioGroup<'_>,
    ) {
        let mut value = self.value.borrow().clone();
        let group = RadioGroup::new(items, &mut value).label("Speed");
        let answer = change(group).show(ui);
        *self.value.borrow_mut() = value;
        self.events.borrow_mut().extend(answer.events);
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

const GLIDE: Transition = Transition::Spring(Spring {
    stiffness: MOTION.spring_glide_stiffness,
    damping: MOTION.spring_glide_damping,
    mass: MOTION.spring_glide_mass,
});

fn alpha(color: Color32) -> f32 {
    f32::from(color.a()) / 255.0
}

/// The rings in the order of the items, as they are drawn.
fn rings(stage: &Stage<'_>) -> Vec<(Rect, Color32)> {
    let rects = stage.rects().into_iter();
    let rings = rects.filter(|seen| seen.line.width > 0.0 && seen.line.color != color32(LIGHT.ring));
    rings.map(|seen| (seen.rect, seen.line.color)).collect()
}

#[test]
fn the_dot_glides_from_ring_to_ring() {
    let held = Held::new("quick");
    let mut stage = Stage::open(|ui| held.show(ui, |group| group));
    let (from, to) = (
        stage.part("ring/quick").center(),
        stage.part("ring/thorough").center(),
    );
    assert_eq!(stage.part("dot"), Rect::from_center_size(from, vec2(8.0, 8.0)));
    held.set("thorough");
    stage.rest();
    for (wait, ms) in [(0.0, 0.0), (100.0, 100.0), (200.0, 300.0)] {
        stage.wait(wait);
        let dot = stage.part("dot");
        assert_near(dot.center().y, on_its_way(GLIDE, from.y, to.y, ms), 0.05);
        assert_eq!(dot.center().x, to.x);
        assert_near(dot.width(), 8.0, 0.001);
        assert_eq!(stage.fill_of(dot).fill, color32(LIGHT.primary_outline));
    }
}

#[test]
fn the_first_dot_appears_at_its_ring_and_does_not_glide() {
    let held = Held::default();
    let mut stage = Stage::open(|ui| held.show(ui, |group| group));
    assert_eq!(stage.maybe("dot"), None);
    held.set("thorough");
    stage.rest();
    let grows = Transition::Timed {
        duration: MOTION.duration_d160,
        curve: MOTION.curve_out,
    };
    for (wait, ms) in [(0.0, 0.0), (80.0, 80.0), (80.0, 160.0)] {
        stage.wait(wait);
        let dot = stage.part("dot");
        assert_near(dot.width(), 8.0 * on_its_way(grows, 0.5, 1.0, ms), 0.01);
        let ring = stage.part("ring/thorough");
        assert_near((dot.center() - ring.center()).length(), 0.0, 0.01);
    }
}

#[test]
fn under_reduced_motion_the_dot_is_in_the_new_ring_at_once() {
    let theme = Theme {
        motion: MotionPreference::Reduced,
        ..light()
    };
    let held = Held::new("quick");
    let mut stage = Stage::with(&theme, |ui| held.show(ui, |group| group));
    held.set("thorough");
    stage.frame(0.0, Vec::new());
    assert_eq!(stage.part("dot").center(), stage.part("ring/thorough").center());
}

#[test]
fn only_the_ring_shrinks_and_has_the_focus_line() {
    let held = Held::new("balanced");
    let mut stage = Stage::open(|ui| held.show(ui, |group| group));
    let before = rings(&stage);
    let label = stage.part("label/quick");
    let texts: Vec<_> = stage.texts().iter().map(|text| text.rect).collect();
    // Also when the label is pressed.
    stage.press_down(label.center());
    stage.wait(500.0);
    let now = rings(&stage);
    let small = Rect::from_center_size(before[0].0.center(), vec2(18.4, 18.4));
    assert_same_place(now[0].0, small);
    assert_eq!(now[1..], before[1..]);
    let after: Vec<_> = stage.texts().iter().map(|text| text.rect).collect();
    assert_eq!(after, texts);
    stage.let_go(label.center());
    stage.rest();
    assert_eq!(held.value.borrow().as_deref(), Some("quick"));
    assert_eq!(
        stage.line(color32(LIGHT.ring)),
        None,
        "a press shows no focus line"
    );

    let mut stage = Stage::open(|ui| held.show(ui, |group| group));
    stage.key(Key::Tab);
    let ring = stage.line(color32(LIGHT.ring)).map(|ring| ring.rect);
    assert_eq!(ring, Some(stage.part("ring/quick").expand(4.0)));
}

#[test]
fn an_error_shows_on_every_ring() {
    let scope = FieldScope {
        error: Some("Choose one.".into()),
        ..FieldScope::default()
    };
    let (own, of_field) = (Held::new("balanced"), Held::new("balanced"));
    let own = Stage::open(|ui| own.show(ui, |group| group.invalid(true)));
    let of_field = Stage::open(|ui| scope.clone().show(ui, |ui| of_field.show(ui, |group| group)));
    for stage in [own, of_field] {
        let colors: Vec<_> = rings(&stage).into_iter().map(|(_, color)| color).collect();
        assert_eq!(colors, [color32(LIGHT.destructive_outline); 3]);
        assert_eq!(stage.node(Role::RadioGroup).invalid(), Some(Invalid::True));
    }
}

#[test]
fn it_has_the_measures_of_its_contract() {
    let held = Held::new("quick");
    let stage = Stage::open(|ui| {
        // The spacing of the application stands between its own widgets only.
        ui.spacing_mut().item_spacing = vec2(30.0, 30.0);
        held.show(ui, |group| group);
    });
    let [list, item, ring, label, description] = [
        "list",
        "item/quick",
        "ring/quick",
        "label/quick",
        "description/quick",
    ]
    .map(|name| stage.part(name));
    assert_eq!((list.min, item.min), (ring.min, ring.min));
    assert_eq!(ring.size(), vec2(20.0, 20.0));
    assert_eq!(label.left() - ring.right(), 12.0);
    assert_eq!(label.center().y, ring.center().y);
    assert_eq!(description.top() - label.bottom(), 2.0);
    assert_eq!(item.height(), 38.0);
    assert_eq!(stage.part("item/balanced").top() - item.bottom(), 12.0);
    assert_eq!(stage.part("item/thorough").height(), 20.0);
    // It is as wide as the longest text and not as its parent.
    assert_eq!(list.right(), description.right());
}

#[test]
fn a_disabled_item_is_dimmed_and_a_disabled_group_once() {
    let one_disabled = || {
        let mut items = items();
        items[0].disabled = true;
        items
    };
    let dimmed = Opacity::BASE.disabled;
    for group_too in [false, true] {
        let held = Held::new("quick");
        let stage = Stage::open(|ui| held.show_items(ui, one_disabled(), |group| group.disabled(group_too)));
        let others = if group_too { dimmed } else { 1.0 };
        for text in stage.some_texts() {
            let is_own = ["Quick", "Answers at once."].contains(&text.text.as_str());
            let wanted = if is_own { dimmed } else { others };
            assert_near(alpha(text.color), wanted, 0.01);
        }
        let colors: Vec<_> = rings(&stage).into_iter().map(|(_, color)| alpha(color)).collect();
        assert_near(colors[0], dimmed, 0.01);
        assert_near(colors[1], others, 0.01);
        assert_near(alpha(stage.fill_of(stage.part("dot")).fill), dimmed, 0.01);
        assert_eq!(stage.node(Role::RadioGroup).is_disabled(), group_too);
    }
}

#[test]
fn a_radio_is_announced_with_its_description_and_whether_it_is_chosen() {
    let held = Held::new("quick");
    let stage = Stage::open(|ui| held.show(ui, |group| group));
    let radios = stage.nodes(Role::RadioButton).into_iter();
    let radios = radios.map(|node| (node.label(), node.description(), node.toggled()));
    assert_eq!(
        radios.collect::<Vec<_>>(),
        [
            (Some("Quick"), Some("Answers at once."), Some(Toggled::True)),
            (Some("Balanced"), None, Some(Toggled::False)),
            (Some("Thorough"), None, Some(Toggled::False)),
        ]
    );
}

#[test]
fn in_a_field_it_takes_the_label_and_is_announced_with_the_rest() {
    let scope = FieldScope {
        label: Some("Thinking".into()),
        description: Some("More takes longer.".into()),
        required: true,
        disabled: true,
        ..FieldScope::default()
    };
    let held = Held::new("balanced");
    let mut stage = Stage::open(|ui| scope.clone().show(ui, |ui| held.show(ui, |group| group)));
    let node = stage.node(Role::RadioGroup);
    assert_eq!(node.label(), Some("Thinking"));
    assert_eq!(node.description(), Some("More takes longer."));
    assert!(node.is_required());
    assert!(node.is_disabled());
    // The Field dims all that stands in it.
    assert!(stage.some_texts().iter().all(|text| text.color.a() == 255));
    let ring = stage.part("ring/quick").center();
    stage.click(ring);
    stage.key(Key::Tab);
    assert_eq!(
        (held.value.borrow().as_deref(), stage.focus()),
        (Some("balanced"), None)
    );
}

#[test]
fn all_four_arrow_keys_home_and_end_move_and_choose() {
    let held = Held::new("quick");
    let mut stage = Stage::open(|ui| {
        held.show(ui, |group| group);
        Button::new("Next").show(ui);
    });
    stage.key(Key::Tab);
    for (key, wanted) in [
        (Key::ArrowDown, "balanced"),
        (Key::ArrowRight, "thorough"),
        (Key::ArrowRight, "quick"),
        (Key::ArrowUp, "thorough"),
        (Key::ArrowLeft, "balanced"),
        (Key::Home, "quick"),
        (Key::End, "thorough"),
    ] {
        stage.key(key);
        assert_eq!(held.value.borrow().as_deref(), Some(wanted), "{key:?}");
        assert_eq!(stage.focus(), Some(format!("ring/{wanted}")));
    }
    assert_eq!(held.events.borrow().len(), 7);
    stage.key(Key::Tab);
    assert_eq!(stage.focus().as_deref(), Some("control"));
}

#[test]
fn space_does_not_scroll_the_page_and_neither_do_the_keys_of_the_group() {
    let held = Held::default();
    let scrolls = RefCell::new(0);
    let mut stage = Stage::open(|ui| {
        egui::ScrollArea::vertical().max_height(100.0).show(ui, |ui| {
            held.show(ui, |group| group);
            ui.add_space(1000.0);
        });
        // What an application does with a key that nobody has taken.
        let is_left = ui.input(|input| input.key_pressed(Key::End) || input.key_pressed(Key::ArrowDown));
        *scrolls.borrow_mut() += i32::from(is_left);
    });
    let before = stage.part("ring/quick");
    stage.key(Key::Tab);
    let space = vec![key_event(Key::Space, true, false), Event::Text(" ".into())];
    stage.frame(0.0, space);
    stage.wait(500.0);
    assert_eq!(held.value.borrow().as_deref(), Some("quick"));
    assert_eq!(stage.part("ring/quick"), before);
    stage.key(Key::ArrowDown);
    stage.key(Key::End);
    assert_eq!(held.value.borrow().as_deref(), Some("thorough"));
    assert_eq!(*scrolls.borrow(), 0);
}

#[test]
fn of_two_items_with_one_value_the_first_is_chosen() {
    let held = Held::new("quick");
    let stage = Stage::open(|ui| {
        let items = vec![
            RadioGroupItem::new("quick", "First"),
            RadioGroupItem::new("quick", "Second"),
        ];
        held.show_items(ui, items, |group| group);
    });
    let radios = stage.nodes(Role::RadioButton).into_iter();
    let chosen: Vec<_> = radios.map(|node| node.toggled()).collect();
    assert_eq!(chosen, [Some(Toggled::True), Some(Toggled::False)]);
}

#[test]
fn the_focus_and_the_dot_go_with_the_value_when_the_items_change_places() {
    let (held, order) = (Held::new("1"), RefCell::new(vec!["0", "1", "2", "3"]));
    let mut stage = Stage::open(|ui| {
        let items = order
            .borrow()
            .iter()
            .map(|value| RadioGroupItem::new(*value, *value))
            .collect();
        held.show_items(ui, items, |group| group);
    });
    stage.key(Key::Tab);
    assert_eq!(stage.focus().as_deref(), Some("ring/1"));
    for changed in [vec!["1", "0", "2", "3"], vec!["7", "8", "0", "1", "2", "3"]] {
        *order.borrow_mut() = changed;
        stage.frame(0.0, Vec::new());
        assert_eq!(stage.focus().as_deref(), Some("ring/1"), "{order:?}");
        assert_eq!(stage.part("dot").center(), stage.part("ring/1").center());
        stage.rest();
        assert!(stage.is_at_rest(), "nothing glides or fades: {order:?}");
    }
    assert!(held.events.borrow().is_empty());
    stage.key(Key::ArrowDown);
    assert_eq!(stage.focus().as_deref(), Some("ring/2"));
}

#[test]
fn of_several_items_with_one_value_each_takes_the_focus() {
    let held = Held::new("a");
    let mut stage = Stage::open(|ui| {
        let items = ["First", "Second", "Third"].map(|label| RadioGroupItem::new("a", label));
        held.show_items(ui, items.into(), |group| group);
    });
    stage.key(Key::Tab);
    let mut had = vec![stage.focused()];
    for _ in 0..2 {
        stage.key(Key::ArrowDown);
        assert!(stage.focused().is_some() && !had.contains(&stage.focused()));
        had.push(stage.focused());
    }
}

#[test]
fn in_a_piece_that_egui_disables_a_key_chooses_nothing() {
    let (held, is_off) = (Held::new("quick"), RefCell::new(false));
    let mut stage = Stage::open(|ui| {
        if *is_off.borrow() {
            ui.disable();
        }
        held.show(ui, |group| group);
    });
    stage.key(Key::Tab);
    assert_eq!(stage.focus().as_deref(), Some("ring/quick"));
    *is_off.borrow_mut() = true;
    stage.key(Key::ArrowDown);
    assert_eq!(held.value.borrow().as_deref(), Some("quick"));
    assert!(held.events.borrow().is_empty());
}

#[test]
fn items_that_are_gone_leave_nothing_behind() {
    let count = RefCell::new(0_u32);
    let mut stage = Stage::open(|ui| {
        *count.borrow_mut() += 1;
        let value = count.borrow().to_string();
        let items = vec![RadioGroupItem::new(value.clone(), "Only one")];
        RadioGroup::new(items, &mut Some(value)).label("Speed").show(ui);
    });
    let kept = [100, 200, 300].map(|wanted| {
        while *count.borrow() < wanted {
            stage.frame(16.0, Vec::new());
        }
        stage.ctx.data(|data| data.len())
    });
    assert_eq!(kept, [kept[0]; 3]);
}

#[test]
fn in_a_field_that_is_required_disabled_and_wrong_it_says_and_shows_all_of_it() {
    let scope = FieldScope {
        label: Some("Thinking".into()),
        description: Some("More takes longer.".into()),
        error: Some("Choose one.".into()),
        required: true,
        disabled: true,
    };
    let held = Held::new("balanced");
    let mut stage = Stage::open(|ui| scope.clone().show(ui, |ui| held.show(ui, |group| group)));
    let node = stage.node(Role::RadioGroup);
    assert_eq!(node.label(), Some("Thinking"));
    assert_eq!(node.description(), Some("Choose one."));
    assert_eq!(node.invalid(), Some(Invalid::True));
    assert!(node.is_required() && node.is_disabled());
    let colors: Vec<_> = rings(&stage).into_iter().map(|(_, color)| color).collect();
    assert_eq!(colors, [color32(LIGHT.destructive_outline); 3], "and not dimmed");
    let ring = stage.part("ring/quick").center();
    stage.click(ring);
    stage.key(Key::Tab);
    let now = (held.value.borrow().clone(), stage.focus());
    assert_eq!(now, (Some("balanced".to_owned()), None));
}

#[test]
fn when_the_item_with_the_focus_is_gone_tab_goes_to_the_chosen_one() {
    let (held, order) = (Held::new("1"), RefCell::new(vec!["0", "1", "2", "3"]));
    let mut stage = Stage::open(|ui| {
        let items = order
            .borrow()
            .iter()
            .map(|value| RadioGroupItem::new(*value, *value))
            .collect();
        held.show_items(ui, items, |group| group);
    });
    stage.key(Key::Tab);
    held.set("3");
    *order.borrow_mut() = vec!["0", "2", "3"];
    stage.rest();
    assert_eq!(stage.focus(), None);
    stage.key(Key::Tab);
    assert_eq!(stage.focus().as_deref(), Some("ring/3"));
}
