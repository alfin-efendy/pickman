//! Popover: what a case of its contract cannot say.

use std::cell::{Cell, RefCell};

use egui::accesskit::Role;
use egui::{
    Color32, Event, Id, Key, Pos2, Rect, ScrollArea, Sense, TouchDeviceId, TouchId, TouchPhase, Ui,
    UiBuilder, Vec2, pos2, vec2,
};
use pickman_behavior::spring::{MotionStart, Transition, transition_at};
use pickman_egui::shared::{FieldScope, PressOptions, panel_stack, part, pressable, take_room, use_as};
use pickman_egui::theme::color32;
use pickman_egui::{
    Button, ButtonSize, Mode, MotionPreference, Popover, PopoverAlign, PopoverEvent, PopoverSide, Theme,
};
use pickman_tokens::{Colors, Motion};

use crate::stage::{Seen, Stage, assert_near, assert_same_place, button, key_event, light, tab_back};

const MOTION: Motion = Motion::BASE;
const WINDOW: Rect = Rect::from_min_max(Pos2::ZERO, pos2(800.0, 600.0));

/// What an application holds, and how it draws: a Button, a Popover, and a Button behind it.
struct Held {
    open: Cell<bool>,
    events: RefCell<Vec<PopoverEvent>>,
    /// Every Button that was pressed, by its name.
    pressed: RefCell<Vec<String>>,
    side: Cell<PopoverSide>,
    align: Cell<PopoverAlign>,
    /// Where the trigger stands.
    at: Cell<Pos2>,
    has_trigger: Cell<bool>,
    /// How many Buttons stand in the panel, one below the other, and how much room there is below them.
    controls: Cell<usize>,
    more: Cell<f32>,
}

impl Default for Held {
    fn default() -> Self {
        Self {
            open: Cell::new(false),
            events: RefCell::default(),
            pressed: RefCell::default(),
            side: Cell::default(),
            align: Cell::default(),
            at: Cell::new(pos2(300.0, 200.0)),
            has_trigger: Cell::new(true),
            controls: Cell::new(2),
            more: Cell::new(0.0),
        }
    }
}

impl Held {
    fn button(&self, ui: &mut Ui, name: &str) {
        let button = Button::new(name).size(ButtonSize::Sm);
        if use_as(ui, name, |ui| button.show(ui)).pressed() {
            self.pressed.borrow_mut().push(name.to_owned());
        }
    }

    fn button_at(&self, ui: &mut Ui, name: &str, at: Pos2) {
        let place = UiBuilder::new().max_rect(Rect::from_min_size(at, vec2(200.0, 40.0)));
        ui.scope_builder(place, |ui| self.button(ui, name));
    }

    fn popover(&self, ui: &mut Ui) {
        let mut open = self.open.get();
        let place = UiBuilder::new().max_rect(Rect::from_min_size(self.at.get(), vec2(200.0, 40.0)));
        let popover = Popover::new("Settings of the page")
            .id(Id::unique("popover"))
            .open(&mut open)
            .side(self.side.get())
            .align(self.align.get())
            .trigger(|ui| {
                if self.has_trigger.get() {
                    self.button(ui, "trigger");
                }
            });
        let answer = ui.scope_builder(place, |ui| popover.show(ui, |ui| self.content(ui)));
        self.open.set(open);
        self.events.borrow_mut().extend(answer.inner.events);
    }

    fn content(&self, ui: &mut Ui) {
        for index in 0..self.controls.get() {
            self.button(ui, &format!("control {index}"));
        }
        ui.allocate_space(vec2(100.0, self.more.get()));
    }

    fn page(&self, ui: &mut Ui) {
        self.button_at(ui, "before", pos2(100.0, 100.0));
        self.popover(ui);
        self.button_at(ui, "after", pos2(600.0, 100.0));
    }

    fn stage(&self) -> Stage<'_> {
        Stage::open(|ui| self.page(ui))
    }

    /// With the panel open and at rest.
    fn opened(&self) -> Stage<'_> {
        let mut stage = self.stage();
        stage.click(stage.part("trigger.control").center());
        stage.wait(400.0);
        assert!(self.open.get(), "it is open");
        self.events.borrow_mut().clear();
        self.pressed.borrow_mut().clear();
        stage
    }

    #[track_caller]
    fn assert_closed_once(&self) {
        assert_eq!(*self.events.borrow(), [PopoverEvent::OpenChange(false)]);
        assert!(!self.open.get());
    }
}

/// The surface of the panel as it is seen. Nothing else that is filled is as high.
fn surface(stage: &Stage<'_>) -> Option<Seen> {
    let mut rects = stage.rects().into_iter();
    rects.find(|seen| seen.fill.a() > 0 && seen.line.width == 0.0 && seen.rect.height() > 40.0)
}

/// How much of it is there, from 0 to 1.
fn opacity(stage: &Stage<'_>) -> f32 {
    surface(stage).map_or(0.0, |seen| f32::from(seen.fill.a()) / 255.0)
}

fn on_its_way(transition: Transition, from: f32, to: f32, ms: f64) -> f32 {
    let start = MotionStart {
        position: f64::from(from),
        target: f64::from(to),
        speed: 0.0,
    };
    transition_at(transition, start, ms).position as f32
}

const D120: Transition = Transition::Timed {
    duration: MOTION.duration_d120,
    curve: MOTION.curve_out,
};
const D200: Transition = Transition::Timed {
    duration: MOTION.duration_d200,
    curve: MOTION.curve_out,
};

/// Where a panel is seen that stands at `rest`, with a scale around a point of it and moved by `way`.
fn moved(rest: Rect, from: Pos2, scale: f32, way: Vec2) -> Rect {
    let at = |corner: Pos2| from + (corner - from) * scale + way;
    Rect::from_min_max(at(rest.min), at(rest.max))
}

fn touch(at: Pos2, phase: TouchPhase) -> Vec<Event> {
    let touch = Event::Touch {
        device_id: TouchDeviceId(0),
        id: TouchId(1),
        phase,
        pos: at,
        force: None,
    };
    match phase {
        TouchPhase::Start => vec![touch, Event::PointerMoved(at), button(at, true)],
        TouchPhase::Move => vec![touch, Event::PointerMoved(at)],
        TouchPhase::End | TouchPhase::Cancel => vec![touch, button(at, false), Event::PointerGone],
    }
}

// The way it comes and leaves.

#[test]
fn it_grows_out_of_the_corner_at_its_trigger_and_leaves_the_same_way() {
    let held = Held::default();
    let mut stage = held.stage();
    let trigger = stage.part("trigger.control");
    let at = trigger.center();
    stage.click(at);
    assert_eq!(*held.events.borrow(), [PopoverEvent::OpenChange(true)]);
    assert_eq!(opacity(&stage), 0.0, "it begins with nothing");

    let rest = stage.part("panel");
    assert_near(rest.left(), trigger.left(), 0.01);
    assert_near(rest.top(), trigger.bottom() + 8.0, 0.01);
    let corner = rest.left_top();
    let mut time = 0.0;
    for ms in [16.0, 48.0, 100.0, 150.0] {
        stage.wait(ms - time);
        time = ms;
        let seen = surface(&stage).expect("it is there");
        assert_near(opacity(&stage), on_its_way(D120, 0.0, 1.0, ms), 0.006);
        let scale = on_its_way(D200, 0.94, 1.0, ms);
        let travel = on_its_way(D200, -6.0, 0.0, ms);
        assert_same_place(seen.rect, moved(rest, corner, scale, vec2(0.0, travel)));
        assert_near(seen.radius, 16.0 * scale, 0.001);
    }
    stage.wait(60.0);
    assert_same_place(surface(&stage).expect("it stands").rect, rest);
    assert_eq!(opacity(&stage), 1.0);
    stage.wait(16.0);
    assert!(stage.is_at_rest());

    stage.click(at);
    for (step, ms) in [(16.0, 16.0), (16.0, 32.0), (32.0, 64.0)] {
        stage.wait(step);
        let seen = surface(&stage).expect("it still leaves");
        assert_near(opacity(&stage), on_its_way(D120, 1.0, 0.0, ms), 0.006);
        let scale = on_its_way(D120, 1.0, 0.97, ms);
        let travel = on_its_way(D120, 0.0, 3.0, ms);
        assert_same_place(seen.rect, moved(rest, corner, scale, vec2(0.0, travel)));
    }
    stage.wait(56.0);
    assert!(surface(&stage).is_none(), "it is gone");
    // The Button still swings back.
    stage.wait(400.0);
    assert!(!stage.ctx.memory(|memory| {
        let shown = memory.areas().visible_layer_ids();
        shown.iter().any(|layer| layer.id == Id::unique("popover"))
    }));
    assert!(stage.is_at_rest());
}

#[test]
fn everything_in_it_moves_and_fades_with_it() {
    let held = Held::default();
    let mut stage = held.stage();
    stage.click(stage.part("trigger.control").center());
    stage.wait(32.0);
    let share = opacity(&stage);
    assert!(share > 0.1 && share < 0.95, "{share}");
    let texts = stage.texts();
    let text = texts
        .iter()
        .find(|text| text.text == "control 0")
        .expect("a text");
    let full = f32::from(color32(Colors::LIGHT.primary_on).a());
    assert_near(f32::from(text.color.a()), full * share, 2.0);
    // Its letters take their colour from there as long as they have none of their own.
    let rows = text.galley.rows.iter();
    let mut letters = rows.flat_map(|row| &row.visuals.mesh.vertices);
    assert!(letters.all(|letter| letter.color == Color32::PLACEHOLDER));

    let own = stage.part("control 0.control");
    let scale = on_its_way(D200, 0.94, 1.0, 32.0);
    let height = stage.rects().into_iter().find(|seen| {
        (seen.rect.width() - own.width() * scale).abs() < 0.05
            && (seen.rect.height() - own.height() * scale).abs() < 0.05
    });
    assert!(height.is_some(), "the Button is as much smaller");
}

#[test]
fn it_moves_away_from_its_trigger_on_every_side_also_after_it_has_changed_the_side() {
    let middle = pos2(300.0, 250.0);
    let cases = [
        (
            PopoverSide::Bottom,
            PopoverAlign::Center,
            middle,
            vec2(0.5, 0.0),
            Vec2::DOWN,
        ),
        (
            PopoverSide::Top,
            PopoverAlign::Start,
            middle,
            vec2(0.0, 1.0),
            Vec2::UP,
        ),
        (
            PopoverSide::Right,
            PopoverAlign::End,
            middle,
            vec2(0.0, 1.0),
            Vec2::RIGHT,
        ),
        (
            PopoverSide::Left,
            PopoverAlign::Start,
            middle,
            vec2(1.0, 0.0),
            Vec2::LEFT,
        ),
        // There is no room below this one.
        (
            PopoverSide::Bottom,
            PopoverAlign::End,
            pos2(300.0, 560.0),
            vec2(1.0, 1.0),
            Vec2::UP,
        ),
    ];
    for (side, align, at, grows_from, away) in cases {
        let held = Held::default();
        held.side.set(side);
        held.align.set(align);
        held.at.set(at);
        let mut stage = held.stage();
        stage.click(stage.part("trigger.control").center());
        let rest = stage.part("panel");
        let from = rest.min + grows_from * rest.size();
        stage.wait(48.0);
        let scale = on_its_way(D200, 0.94, 1.0, 48.0);
        let travel = on_its_way(D200, -6.0, 0.0, 48.0);
        let seen = surface(&stage).expect("it is there");
        assert_same_place(seen.rect, moved(rest, from, scale, travel * away));
        stage.wait(300.0);
        held.open.set(false);
        stage.frame(0.0, Vec::new());
        stage.wait(48.0);
        let scale = on_its_way(D120, 1.0, 0.97, 48.0);
        let travel = on_its_way(D120, 0.0, 3.0, 48.0);
        let seen = surface(&stage).expect("it leaves");
        assert_same_place(seen.rect, moved(rest, from, scale, travel * away));
    }
}

#[test]
fn it_turns_round_from_where_it_is() {
    let held = Held::default();
    let mut stage = held.opened();
    let rest = stage.part("panel");
    held.open.set(false);
    stage.rest();
    stage.wait(32.0);
    let (left, seen) = (opacity(&stage), surface(&stage).expect("it leaves").rect);
    assert!(left < 0.9);
    held.open.set(true);
    stage.rest();
    assert_near(opacity(&stage), left, 0.006);
    assert_same_place(surface(&stage).expect("it turns round").rect, seen);
    stage.wait(32.0);
    assert_near(opacity(&stage), on_its_way(D120, left, 1.0, 32.0), 0.01);
    let scale = on_its_way(D120, 1.0, 0.97, 32.0);
    let scale = on_its_way(D200, scale, 1.0, 32.0);
    let width = surface(&stage).expect("it comes back").rect.width();
    assert_near(width, rest.width() * scale, 0.01);
    assert!(held.events.borrow().is_empty(), "the application did it");
}

#[test]
fn reduced_motion_lets_it_jump_to_its_place_and_its_opacity_go_on() {
    let held = Held::default();
    let mut stage = held.stage();
    stage.click(stage.part("trigger.control").center());
    stage.wait(32.0);
    let rest = stage.part("panel");
    assert!(surface(&stage).expect("it enters").rect.width() < rest.width());
    stage.apply(&Theme {
        motion: MotionPreference::Reduced,
        ..light()
    });
    stage.wait(16.0);
    assert_same_place(surface(&stage).expect("it enters").rect, rest);
    assert_near(opacity(&stage), on_its_way(D120, 0.0, 1.0, 48.0), 0.006);
}

#[test]
fn it_takes_new_colours_and_stays_open() {
    let held = Held::default();
    let mut stage = held.opened();
    stage.apply(&Theme {
        mode: Mode::Dark,
        ..Theme::default()
    });
    stage.frame(0.0, Vec::new());
    let seen = surface(&stage).expect("it is open");
    assert_eq!(seen.fill, color32(Colors::DARK.background));
    assert!(held.open.get() && held.events.borrow().is_empty());
}

// Its place.

#[test]
fn it_stays_at_its_trigger_when_the_page_scrolls_and_the_window_changes() {
    let held = Held::default();
    let mut stage = held.opened();
    // As a page that scrolls does it, in the very frame.
    held.at.set(pos2(320.0, 150.0));
    stage.frame(0.0, Vec::new());
    let trigger = stage.part("trigger.control");
    let place = stage.part("panel");
    assert_eq!(place.min, trigger.left_bottom() + vec2(0.0, 8.0));
    assert_same_place(surface(&stage).expect("it is open").rect, place);

    held.at.set(pos2(300.0, 200.0));
    stage.resize(vec2(360.0, 600.0));
    let place = stage.part("panel");
    assert_near(place.right(), 352.0, 1.0);
    stage.resize(vec2(800.0, 280.0));
    let trigger = stage.part("trigger.control");
    assert_near(stage.part("panel").bottom(), trigger.top() - 8.0, 0.01);
    assert!(held.open.get(), "nothing of it closes the panel");
}

#[test]
fn it_goes_along_when_its_trigger_leaves_the_window() {
    let held = Held::default();
    let mut stage = held.opened();
    held.at.set(pos2(300.0, -200.0));
    stage.rest();
    let trigger = stage.part("trigger.control");
    let place = stage.part("panel");
    assert_near(place.top(), trigger.bottom() + 8.0, 0.01);
    assert!(place.bottom() < 0.0);
    assert!(held.open.get());
}

#[test]
fn a_panel_in_a_page_that_scrolls_follows_the_wheel() {
    let held = Held::default();
    let mut stage = Stage::open(|ui| {
        ScrollArea::vertical().auto_shrink(false).show(ui, |ui| {
            ui.add_space(200.0);
            let mut open = held.open.get();
            Popover::new("Settings")
                .open(&mut open)
                .trigger(|ui| held.button(ui, "trigger"))
                .show(ui, |ui| held.content(ui));
            held.open.set(open);
            ui.add_space(900.0);
        });
    });
    held.open.set(true);
    stage.wait(400.0);
    let before = stage.part("trigger.control");
    stage.point(pos2(600.0, 450.0));
    let wheel = Event::MouseWheel {
        unit: egui::MouseWheelUnit::Point,
        source: egui::MouseWheelSource::Unknown,
        delta: vec2(0.0, -60.0),
        phase: TouchPhase::Move,
        modifiers: egui::Modifiers::NONE,
    };
    stage.frame(16.0, vec![wheel]);
    for _ in 0..20 {
        let trigger = stage.part("trigger.control");
        assert_near(stage.part("panel").top(), trigger.bottom() + 8.0, 0.01);
        stage.frame(16.0, Vec::new());
    }
    let trigger = stage.part("trigger.control");
    assert!(trigger.top() < before.top() - 50.0, "the page has scrolled");
}

#[test]
fn what_is_too_high_scrolls_inside() {
    let held = Held::default();
    held.controls.set(20);
    held.at.set(pos2(300.0, 250.0));
    let mut stage = held.opened();
    let place = stage.part("panel");
    assert_near(place.bottom(), 592.0, 1.0);
    let seen = |stage: &Stage<'_>, name: &str| stage.seen(name).filter(|seen| seen.height() > 20.0);
    assert!(seen(&stage, "control 0.control").is_some());
    assert!(seen(&stage, "control 19.control").is_none());

    // Tab brings the next one into view, and the panel stays where it is.
    for _ in 0..19 {
        stage.key(Key::Tab);
    }
    assert_eq!(stage.focus().as_deref(), Some("control 19.control"));
    assert!(seen(&stage, "control 19.control").is_some());
    assert_same_place(stage.part("panel"), place);
    assert!(held.open.get());

    // The next time it begins at its top again.
    stage.key(Key::Escape);
    stage.wait(400.0);
    stage.key(Key::Enter);
    stage.wait(400.0);
    assert!(seen(&stage, "control 0.control").is_some());
}

#[test]
fn a_panel_with_the_focus_scrolls_with_the_keys() {
    let held = Held::default();
    held.controls.set(0);
    held.more.set(1000.0);
    held.at.set(pos2(300.0, 250.0));
    let mut stage = Stage::open(|ui| {
        held.page(ui);
        // Beside the panel, where an arrow key of egui would lead to.
        held.button_at(ui, "below", pos2(300.0, 540.0));
    });
    held.open.set(true);
    stage.wait(400.0);
    let offset = |stage: &Stage<'_>| {
        let id = stage.id_of("panel");
        let widgets = stage.ctx.viewport(|viewport| {
            let widgets = viewport
                .prev_pass
                .widgets
                .get_layer(egui::LayerId::new(egui::Order::Foreground, id));
            widgets
                .map(|widget| widget.rect.top())
                .fold(f32::INFINITY, f32::min)
        });
        stage.part("panel").top() - widgets
    };
    let place = stage.part("panel");
    assert_near(offset(&stage), 0.0, 0.01);
    stage.key(Key::ArrowDown);
    let line = offset(&stage);
    assert!(line > 10.0 && line < 40.0, "one line: {line}");
    stage.key(Key::PageDown);
    assert_near(offset(&stage), line + place.height(), 1.0);
    stage.key(Key::ArrowUp);
    assert_near(offset(&stage), place.height(), 1.0);
    stage.key(Key::PageUp);
    assert_near(offset(&stage), 0.0, 1.0);
    stage.key(Key::End);
    assert_near(offset(&stage), 1032.0 - place.height(), 5.0);
    stage.key(Key::Home);
    assert_near(offset(&stage), 0.0, 0.01);
    assert_eq!(stage.focus().as_deref(), Some("panel"));
}

#[test]
fn it_shows_all_of_a_content_that_got_higher_since_its_last_opening() {
    let held = Held::default();
    let mut stage = held.opened();
    let before = stage.part("panel");
    held.open.set(false);
    stage.wait(400.0);
    held.more.set(150.0);
    held.open.set(true);
    stage.wait(400.0);
    assert_near(stage.part("panel").height(), before.height() + 150.0, 4.0);
}

#[test]
fn it_is_placed_again_without_motion_when_its_content_changes() {
    let held = Held::default();
    held.side.set(PopoverSide::Top);
    held.at.set(pos2(300.0, 400.0));
    let mut stage = held.opened();
    let before = stage.part("panel");
    for more in [80.0, 0.0] {
        held.more.set(more);
        stage.frame(16.0, Vec::new());
        let place = stage.part("panel");
        assert_near(place.bottom(), before.bottom(), 0.01);
        assert_near(place.height(), before.height() + more, 4.0);
        assert_same_place(surface(&stage).expect("it is open").rect, place);
    }
}

/// egui draws some frames only once. Nobody may see the panel in a wrong place even then.
#[test]
fn where_egui_draws_a_frame_once_it_is_still_seen_in_its_place_only() {
    let held = Held::default();
    held.side.set(PopoverSide::Top);
    held.at.set(pos2(300.0, 400.0));
    let mut stage = held.stage();
    stage.draws_at_most(1);
    let bottom = stage.part("trigger.control").top() - 8.0;
    held.open.set(true);
    for _ in 0..30 {
        stage.frame(16.0, Vec::new());
        if let Some(seen) = surface(&stage) {
            // It comes 6 from below.
            assert!(seen.rect.bottom() >= bottom - 0.01, "{}", seen.rect);
            assert!(seen.rect.bottom() <= bottom + 6.01, "{}", seen.rect);
        }
    }
    held.more.set(80.0);
    for _ in 0..3 {
        stage.frame(16.0, Vec::new());
        let seen = surface(&stage).expect("it is open").rect;
        assert_near(seen.bottom(), bottom, 0.01);
    }
    assert_same_place(stage.part("panel"), surface(&stage).expect("it is open").rect);
}

// What closes it.

#[test]
fn a_press_on_another_button_closes_it_and_presses_that_button() {
    for name in ["before", "after"] {
        let held = Held::default();
        let mut stage = held.opened();
        let at = stage.part(&format!("{name}.control")).center();
        stage.press_down(at);
        held.assert_closed_once();
        stage.let_go(at);
        stage.wait(400.0);
        held.assert_closed_once();
        assert_eq!(*held.pressed.borrow(), [name]);
        assert_eq!(stage.focus(), Some(format!("{name}.control")), "it has the focus");
        assert!(stage.maybe("panel").is_none());
    }
}

#[test]
fn a_press_on_the_trigger_closes_it_and_does_not_open_it_again() {
    let held = Held::default();
    let mut stage = held.opened();
    let at = stage.part("trigger.control").center();
    stage.press_down(at);
    assert!(held.open.get(), "not before the pointer lets go");
    stage.wait(300.0);
    stage.let_go(at);
    stage.wait(400.0);
    held.assert_closed_once();
    assert_eq!(stage.focus().as_deref(), Some("trigger.control"));
}

#[test]
fn a_press_beside_everything_gives_the_focus_back_to_the_trigger() {
    let held = Held::default();
    let mut stage = held.opened();
    let nowhere = pos2(500.0, 450.0);
    stage.press_down(nowhere);
    held.assert_closed_once();
    // However long it is held down.
    stage.wait(400.0);
    stage.let_go(nowhere);
    stage.rest();
    held.assert_closed_once();
    assert_eq!(stage.focus().as_deref(), Some("trigger.control"));
    assert!(
        stage.line(color32(Colors::LIGHT.ring)).is_none(),
        "without its line"
    );
}

#[test]
fn a_press_in_the_panel_does_not_close_it() {
    let held = Held::default();
    let mut stage = held.opened();
    stage.click(stage.part("control 1.control").center());
    assert_eq!(*held.pressed.borrow(), ["control 1"]);
    // And neither does one between its controls. The focus stays inside.
    stage.click(stage.part("panel").min + vec2(4.0, 4.0));
    assert!(held.open.get() && held.events.borrow().is_empty());
    assert_eq!(stage.focus().as_deref(), Some("panel"));
    stage.key(Key::Tab);
    assert_eq!(stage.focus().as_deref(), Some("control 0.control"));
}

#[test]
fn a_finger_closes_it_when_it_is_lifted_and_not_when_it_scrolls() {
    let held = Held::default();
    let mut stage = held.opened();
    let at = stage.part("after.control").center();
    stage.frame(0.0, touch(at, TouchPhase::Start));
    stage.wait(48.0);
    for way in [10.0, 40.0] {
        stage.frame(16.0, touch(at + vec2(0.0, way), TouchPhase::Move));
    }
    stage.frame(16.0, touch(at + vec2(0.0, 40.0), TouchPhase::End));
    stage.rest();
    assert!(
        held.open.get() && held.events.borrow().is_empty(),
        "it has scrolled"
    );

    stage.frame(16.0, touch(at, TouchPhase::Start));
    stage.wait(48.0);
    assert!(held.open.get(), "nobody knows yet what it will do");
    stage.frame(16.0, touch(at, TouchPhase::End));
    stage.rest();
    held.assert_closed_once();
    assert_eq!(*held.pressed.borrow(), ["after"]);

    // One frame can hold all of a short touch.
    let held = Held::default();
    let mut stage = held.opened();
    let all = [touch(at, TouchPhase::Start), touch(at, TouchPhase::End)].concat();
    stage.frame(100.0, all);
    stage.rest();
    held.assert_closed_once();
}

#[test]
fn escape_closes_it_and_gives_the_focus_back() {
    let held = Held::default();
    let mut stage = held.opened();
    assert_eq!(stage.focus().as_deref(), Some("control 0.control"));
    stage.key(Key::Escape);
    held.assert_closed_once();
    assert_eq!(stage.focus().as_deref(), Some("trigger.control"));
    // A key did it, so the line shows.
    assert!(stage.line(color32(Colors::LIGHT.ring)).is_some());
}

#[test]
fn nothing_fires_when_the_application_closes_it() {
    let held = Held::default();
    let mut stage = held.opened();
    held.open.set(false);
    stage.wait(400.0);
    assert!(held.events.borrow().is_empty());
    assert_eq!(stage.focus().as_deref(), Some("trigger.control"));
}

#[test]
fn a_focus_that_stands_outside_stays_there() {
    let held = Held::default();
    let mut stage = held.opened();
    let after = stage.id_of("after.control");
    stage.ctx.memory_mut(|memory| memory.request_focus(after));
    stage.rest();
    assert!(held.open.get(), "the application may move it");
    held.open.set(false);
    stage.wait(400.0);
    assert_eq!(stage.focus().as_deref(), Some("after.control"));
}

#[test]
fn tab_past_its_last_control_goes_on_behind_the_trigger() {
    for frame in [0.0, 100.0] {
        let held = Held::default();
        let mut stage = held.opened();
        stage.key(Key::Tab);
        assert_eq!(stage.focus().as_deref(), Some("control 1.control"));
        assert!(held.open.get());
        stage.frame(frame, vec![key_event(Key::Tab, true, false)]);
        held.assert_closed_once();
        stage.frame(frame, Vec::new());
        assert_eq!(stage.focus().as_deref(), Some("after.control"));
        stage.wait(400.0);
        assert_eq!(stage.focus().as_deref(), Some("after.control"));
        held.assert_closed_once();
    }
}

#[test]
fn shift_and_tab_before_its_first_control_go_to_the_trigger() {
    let held = Held::default();
    let mut stage = held.opened();
    stage.key(Key::Tab);
    stage.tab_back();
    assert_eq!(stage.focus().as_deref(), Some("control 0.control"));
    assert!(held.open.get());
    stage.tab_back();
    held.assert_closed_once();
    assert_eq!(stage.focus().as_deref(), Some("trigger.control"));
    stage.wait(400.0);
    assert_eq!(stage.focus().as_deref(), Some("trigger.control"));
}

#[test]
fn a_panel_without_a_control_takes_the_focus_itself_and_shows_no_line() {
    let held = Held::default();
    held.controls.set(0);
    held.more.set(40.0);
    let mut stage = held.stage();
    stage.key(Key::Tab);
    stage.key(Key::Tab);
    stage.key(Key::Enter);
    stage.wait(400.0);
    assert_eq!(stage.focus().as_deref(), Some("panel"));
    assert!(stage.line(color32(Colors::LIGHT.ring)).is_none());
    stage.key(Key::Tab);
    assert_eq!(stage.focus().as_deref(), Some("after.control"));
    assert!(!held.open.get());

    held.open.set(true);
    stage.wait(400.0);
    assert_eq!(stage.focus().as_deref(), Some("panel"));
    // Tab finds it like a control.
    let trigger = stage.id_of("trigger.control");
    stage.ctx.memory_mut(|memory| memory.request_focus(trigger));
    stage.rest();
    stage.key(Key::Tab);
    assert_eq!(stage.focus().as_deref(), Some("panel"));
    stage.frame(0.0, vec![tab_back()]);
    stage.rest();
    assert_eq!(stage.focus().as_deref(), Some("trigger.control"));
    assert!(!held.open.get());
}

#[test]
fn the_focus_does_not_get_lost_when_its_control_goes_or_the_first_one_comes() {
    let held = Held::default();
    let mut stage = held.opened();
    held.controls.set(0);
    stage.rest();
    assert_eq!(stage.focus().as_deref(), Some("panel"));
    held.controls.set(2);
    stage.rest();
    assert_eq!(stage.focus().as_deref(), Some("panel"));
    stage.key(Key::Tab);
    assert_eq!(stage.focus().as_deref(), Some("control 0.control"));
    assert!(held.open.get());
}

#[test]
fn its_first_control_shows_its_line_only_when_a_key_has_opened_it() {
    let ring = color32(Colors::LIGHT.ring);
    let held = Held::default();
    let stage = held.opened();
    assert_eq!(
        stage.focus().as_deref(),
        Some("control 0.control"),
        "also after a click"
    );
    assert!(stage.line(ring).is_none());

    let held = Held::default();
    let mut stage = held.stage();
    stage.key(Key::Tab);
    stage.key(Key::Tab);
    stage.key(Key::Space);
    stage.wait(400.0);
    assert_eq!(stage.focus().as_deref(), Some("control 0.control"));
    let line = stage.line(ring).expect("the line");
    let control = stage.part("control 0.control");
    assert_same_place(line.rect, control.expand(4.0));
}

/// Each key gets two frames, however long they take.
#[test]
fn the_focus_moves_in_the_same_way_at_every_frame_rate() {
    for ms in [0.0, 4.0, 16.0, 60.0, 250.0] {
        let held = Held::default();
        let mut stage = held.stage();
        let mut press = |event: Event| {
            stage.frame(ms, vec![event]);
            stage.frame(ms, Vec::new());
            stage.focus().unwrap_or_default()
        };
        let down = |key| key_event(key, true, false);
        let went = [
            press(down(Key::Tab)),
            press(down(Key::Tab)),
            press(down(Key::Enter)),
            press(down(Key::Tab)),
            press(tab_back()),
            press(down(Key::Escape)),
            press(down(Key::Space)),
            press(tab_back()),
        ];
        let wanted = [
            "before",
            "trigger",
            "control 0",
            "control 1",
            "control 0",
            "trigger",
            "control 0",
            "trigger",
        ];
        assert_eq!(went, wanted.map(|name| format!("{name}.control")), "{ms} ms");
        let fired = [true, false, true, false].map(PopoverEvent::OpenChange);
        assert_eq!(*held.events.borrow(), fired, "{ms} ms");
    }
}

// While it leaves.

#[test]
fn while_it_leaves_it_takes_no_input_and_is_not_announced() {
    let held = Held::default();
    // The Button behind lies under the panel.
    held.at.set(pos2(580.0, 40.0));
    let mut stage = held.opened();
    let inside = stage.part("control 0.control").center();
    let below = stage.part("after.control");
    assert!(below.contains(inside), "{below} below {inside}");
    assert_eq!(stage.nodes(Role::Dialog).len(), 1);
    stage.key(Key::Escape);
    stage.wait(16.0);
    assert!(opacity(&stage) > 0.0, "it still leaves");
    assert!(stage.nodes(Role::Dialog).is_empty());
    let names = stage.nodes(Role::Button).into_iter();
    let names: Vec<_> = names.filter_map(|node| node.label()).collect();
    assert_eq!(names, ["trigger", "before", "after"]);
    let page = egui::LayerId::background();
    assert_eq!(
        stage.ctx.layer_id_at(inside),
        Some(page),
        "the wheel goes through it"
    );
    stage.frame(0.0, vec![Event::PointerMoved(inside), button(inside, true)]);
    stage.frame(0.0, vec![button(inside, false)]);
    assert!(opacity(&stage) > 0.0, "it still leaves");
    assert_eq!(*held.pressed.borrow(), ["after"]);
    // Tab goes past it.
    stage.tab_back();
    assert_eq!(stage.focus().as_deref(), Some("trigger.control"));
    stage.key(Key::Tab);
    assert_eq!(stage.focus().as_deref(), Some("after.control"));
}

#[test]
fn it_closes_when_its_trigger_disappears_and_leaves_the_focus_alone() {
    let held = Held::default();
    let mut stage = held.opened();
    let rest = stage.part("panel");
    held.has_trigger.set(false);
    stage.frame(0.0, Vec::new());
    held.assert_closed_once();
    stage.wait(32.0);
    let seen = surface(&stage).expect("it leaves where it stood");
    assert!(rest.expand(4.0).contains_rect(seen.rect));
    stage.wait(400.0);
    held.assert_closed_once();
    assert!(surface(&stage).is_none());
    assert_eq!(stage.focused(), None);
}

#[test]
fn it_leaves_when_the_application_no_longer_shows_it_at_all() {
    let held = Held::default();
    let is_there = Cell::new(true);
    let mut stage = Stage::open(|ui| {
        if is_there.get() {
            held.popover(ui);
        }
    });
    held.open.set(true);
    stage.wait(400.0);
    is_there.set(false);
    stage.rest();
    stage.wait(32.0);
    assert!(opacity(&stage) > 0.0 && opacity(&stage) < 1.0, "it leaves");
    stage.wait(400.0);
    assert!(surface(&stage).is_none());
    assert!(stage.is_at_rest());
    assert_eq!(panel_stack(&stage.ctx).top(), None);
    assert_eq!(stage.focused(), None);
}

// One in another.

/// A Popover in a Popover. Its panel stands beside that of the outer one.
fn nested<'a>(outer: &'a Held, inner: &'a Held) -> Stage<'a> {
    let mut stage = Stage::open(|ui| {
        let mut open = outer.open.get();
        outer.button_at(ui, "before", pos2(100.0, 100.0));
        let place = UiBuilder::new().max_rect(Rect::from_min_size(outer.at.get(), vec2(200.0, 40.0)));
        let answer = ui.scope_builder(place, |ui| {
            Popover::new("Outer")
                .open(&mut open)
                .trigger(|ui| outer.button(ui, "outer"))
                .show(ui, |ui| {
                    outer.button(ui, "first");
                    let mut open = inner.open.get();
                    let answer = Popover::new("Inner")
                        .open(&mut open)
                        .side(PopoverSide::Right)
                        .trigger(|ui| inner.button(ui, "inner"))
                        .show(ui, |ui| inner.content(ui));
                    inner.open.set(open);
                    inner.events.borrow_mut().extend(answer.events);
                })
        });
        outer.open.set(open);
        outer.events.borrow_mut().extend(answer.inner.events);
        outer.button_at(ui, "after", pos2(600.0, 100.0));
    });
    stage.click(stage.part("outer.control").center());
    stage.wait(400.0);
    stage.click(stage.part("inner.control").center());
    stage.wait(400.0);
    assert!(outer.open.get() && inner.open.get());
    assert_eq!(stage.focus().as_deref(), Some("control 0.control"));
    outer.events.borrow_mut().clear();
    inner.events.borrow_mut().clear();
    stage
}

#[test]
fn one_press_beside_and_one_escape_close_only_the_topmost() {
    let nowhere = pos2(120.0, 450.0);
    let ways: [fn(&mut Stage<'_>, Pos2); 2] = [
        |stage, _| stage.key(Key::Escape),
        |stage, nowhere| stage.click(nowhere),
    ];
    for closes in ways {
        let (outer, inner) = (Held::default(), Held::default());
        let mut stage = nested(&outer, &inner);
        assert_eq!(panel_stack(&stage.ctx).panels.len(), 2);
        assert!(!panel_stack(&stage.ctx).has_modal());
        closes(&mut stage, nowhere);
        inner.assert_closed_once();
        assert!(outer.open.get() && outer.events.borrow().is_empty());
        assert_eq!(stage.focus().as_deref(), Some("inner.control"));
        closes(&mut stage, nowhere);
        outer.assert_closed_once();
        inner.assert_closed_once();
        assert_eq!(stage.focus().as_deref(), Some("outer.control"));
    }
}

#[test]
fn a_press_in_the_inner_one_is_not_beside_the_outer_one() {
    let (outer, inner) = (Held::default(), Held::default());
    let mut stage = nested(&outer, &inner);
    stage.click(stage.part("control 1.control").center());
    assert!(outer.open.get() && inner.open.get());
    // One in the outer one closes the inner one.
    stage.click(stage.part("first.control").center());
    inner.assert_closed_once();
    assert!(outer.open.get());
    assert_eq!(*outer.pressed.borrow(), ["outer", "first"]);
}

#[test]
fn both_leave_when_the_outer_one_closes() {
    let (outer, inner) = (Held::default(), Held::default());
    let mut stage = nested(&outer, &inner);
    outer.open.set(false);
    stage.rest();
    stage.wait(32.0);
    let panels = stage.rects().into_iter();
    let panels =
        panels.filter(|seen| seen.fill.a() > 0 && seen.line.width == 0.0 && seen.rect.height() > 40.0);
    assert_eq!(panels.count(), 2, "none of them is gone at once");
    assert_eq!(stage.focus().as_deref(), Some("outer.control"));
    stage.wait(400.0);
    assert!(surface(&stage).is_none());
    assert!(stage.is_at_rest());
}

#[test]
fn tab_past_the_end_of_both_closes_both() {
    let (outer, inner) = (Held::default(), Held::default());
    let mut stage = nested(&outer, &inner);
    stage.key(Key::Tab);
    assert!(inner.open.get());
    stage.key(Key::Tab);
    inner.assert_closed_once();
    outer.assert_closed_once();
    assert_eq!(stage.focus().as_deref(), Some("after.control"));
}

// The trigger.

#[test]
fn its_trigger_says_whether_it_is_expanded_and_another_button_does_not() {
    let held = Held::default();
    let mut stage = held.stage();
    assert_eq!(stage.node_of("trigger.control").is_expanded(), Some(false));
    assert_eq!(stage.node_of("after.control").is_expanded(), None);
    stage.click(stage.part("trigger.control").center());
    assert_eq!(stage.node_of("trigger.control").is_expanded(), Some(true));
    assert_eq!(stage.node_of("control 0.control").is_expanded(), None);
    let dialog = stage.node(Role::Dialog);
    assert_eq!(dialog.label(), Some("Settings of the page"));
}

#[test]
fn what_a_field_gives_does_not_reach_into_the_panel() {
    let held = Held::default();
    let mut stage = Stage::open(|ui| {
        let field = FieldScope {
            description: Some("Of the Field".into()),
            disabled: held.open.get(),
            ..FieldScope::default()
        };
        field.show(ui, |ui| held.popover(ui));
    });
    held.open.set(true);
    stage.wait(400.0);
    let trigger = stage.node_of("trigger.control");
    assert_eq!(trigger.description(), Some("Of the Field"));
    assert!(trigger.is_disabled());
    let control = stage.node_of("control 0.control");
    assert_eq!(control.description(), None);
    assert!(!control.is_disabled());
}

#[test]
fn without_a_value_of_the_application_it_knows_itself_whether_it_is_open() {
    let held = Held::default();
    let mut stage = Stage::open(|ui| {
        let popover = Popover::new("Settings").trigger(|ui| held.button(ui, "trigger"));
        let answer = popover.show(ui, |ui| held.content(ui));
        held.events.borrow_mut().extend(answer.events);
    });
    stage.click(stage.part("trigger.control").center());
    stage.wait(400.0);
    assert!(surface(&stage).is_some());
    stage.key(Key::Escape);
    stage.wait(400.0);
    assert!(surface(&stage).is_none());
    let both = [PopoverEvent::OpenChange(true), PopoverEvent::OpenChange(false)];
    assert_eq!(*held.events.borrow(), both);
}

#[test]
fn a_disabled_trigger_does_not_open_it() {
    let mut open = false;
    let mut stage = Stage::open(|ui| {
        let trigger = |ui: &mut Ui| {
            use_as(ui, "trigger", |ui| {
                Button::new("Settings").disabled(true).show(ui)
            });
        };
        Popover::new("Settings")
            .open(&mut open)
            .trigger(trigger)
            .show(ui, |_| ());
    });
    stage.click(stage.part("trigger.control").center());
    assert!(surface(&stage).is_none());
    drop(stage);
    assert!(!open);
}

#[test]
fn what_the_application_lays_over_the_panel_belongs_to_it() {
    let held = Held::default();
    let list = Rect::from_min_size(pos2(500.0, 400.0), vec2(80.0, 40.0));
    let mut stage = Stage::open(|ui| {
        held.popover(ui);
        if held.open.get() {
            let area = egui::Area::new(Id::unique("list")).order(egui::Order::Foreground);
            area.fixed_pos(list.min).show(ui.ctx(), |ui| {
                ui.allocate_exact_size(list.size(), Sense::click());
            });
        }
    });
    held.open.set(true);
    stage.wait(400.0);
    stage.click(list.center());
    assert!(held.open.get());
    stage.click(pos2(400.0, 450.0));
    assert!(!held.open.get());
}

#[test]
fn it_opens_above_what_the_application_has_laid_over_the_page_since() {
    let held = Held::default();
    let mut stage = Stage::open(|ui| {
        held.popover(ui);
        let area = egui::Area::new(Id::unique("list")).order(egui::Order::Foreground);
        area.fixed_pos(pos2(300.0, 230.0)).show(ui.ctx(), |ui| {
            ui.allocate_exact_size(vec2(80.0, 40.0), Sense::click());
        });
    });
    let list = Id::unique("list");
    for _ in 0..2 {
        // The list comes to the front when it is pressed.
        stage.click(pos2(360.0, 235.0));
        held.open.set(true);
        stage.wait(400.0);
        let top = stage.ctx.memory(|memory| {
            let layers = memory.layer_ids().map(|layer| layer.id);
            let both = layers.filter(|id| [list, Id::unique("popover")].contains(id));
            both.last()
        });
        assert_eq!(top, Some(Id::unique("popover")));
        held.open.set(false);
        stage.wait(400.0);
    }
}

#[test]
fn it_stands_in_the_window() {
    // So that the numbers of these tests mean what they say.
    let held = Held::default();
    let stage = held.opened();
    assert!(WINDOW.shrink(8.0).contains_rect(stage.part("panel")));
}

// What the reviews of the other platforms and of Input have found.

#[test]
fn it_keeps_its_distance_to_what_covers_the_edges_of_the_window() {
    let held = Held::default();
    held.controls.set(20);
    held.side.set(PopoverSide::Right);
    let mut stage = held.opened();
    stage.covers(egui::epaint::MarginF32 {
        left: 0.0,
        right: 0.0,
        top: 50.0,
        bottom: 30.0,
    });
    let place = stage.part("panel");
    assert_near(place.top(), 58.0, 0.01);
    assert_near(place.bottom(), 562.0, 0.01);
}

#[test]
fn it_stays_at_the_free_edge_while_its_trigger_is_only_covered() {
    let held = Held::default();
    let mut stage = held.opened();
    stage.covers(egui::epaint::MarginF32 {
        left: 0.0,
        right: 0.0,
        top: 50.0,
        bottom: 200.0,
    });
    // The Button is 32 high.
    for (top, wanted) in [
        (60.0, 100.0),
        (5.0, 58.0),
        (-31.0, 58.0),
        (-60.0, -20.0),
        (5.0, 58.0),
    ] {
        held.at.set(pos2(300.0, top));
        stage.frame(16.0, Vec::new());
        let seen = surface(&stage).expect("it is open").rect;
        assert_near(seen.top(), wanted, 0.01);
        assert_same_place(stage.part("panel"), seen);
    }
    let height = stage.part("panel").height();
    for (top, wanted) in [(450.0, 392.0), (590.0, 392.0), (620.0, 612.0)] {
        held.at.set(pos2(300.0, top));
        stage.frame(16.0, Vec::new());
        assert_near(stage.part("panel").bottom(), wanted, 0.01);
        assert_near(stage.part("panel").height(), height, 0.01);
    }
    assert!(held.open.get());
}

#[test]
fn a_press_that_began_in_it_presses_nothing_while_it_leaves() {
    for opens_again in [false, true] {
        let held = Held::default();
        // The Button behind lies under the panel.
        held.at.set(pos2(580.0, 40.0));
        let mut stage = held.opened();
        let inside = stage.part("control 0.control").center();
        assert!(stage.part("after.control").contains(inside));
        stage.press_down(inside);
        stage.frame(16.0, vec![key_event(Key::Escape, true, false)]);
        stage.wait(32.0);
        if opens_again {
            held.open.set(true);
            stage.wait(32.0);
        }
        stage.let_go(inside);
        stage.wait(400.0);
        assert!(held.pressed.borrow().is_empty(), "{:?}", held.pressed.borrow());
        assert_eq!(*held.events.borrow(), [PopoverEvent::OpenChange(false)]);
        assert_eq!(held.open.get(), opens_again);
    }
}

#[test]
fn an_inner_one_goes_with_the_outer_one_and_takes_nothing_any_more() {
    let (outer, inner) = (Held::default(), Held::default());
    let mut stage = nested(&outer, &inner);
    inner.pressed.borrow_mut().clear();
    let inside = stage.part("control 0.control").center();
    outer.open.set(false);
    stage.frame(0.0, Vec::new());
    assert!(panel_stack(&stage.ctx).panels.is_empty());
    assert!(stage.nodes(Role::Dialog).is_empty());
    stage.click(inside);
    stage.key(Key::Escape);
    // It hears once that it is closed, and of nothing else.
    inner.assert_closed_once();
    assert!(outer.events.borrow().is_empty());
    assert!(inner.pressed.borrow().is_empty());
    stage.wait(400.0);
    assert!(surface(&stage).is_none());
}

#[test]
fn its_first_control_comes_into_view_and_the_page_stays() {
    let held = Held::default();
    let mut stage = Stage::open(|ui| {
        ScrollArea::vertical().auto_shrink(false).show(ui, |ui| {
            let mut open = held.open.get();
            Popover::new("Settings")
                .open(&mut open)
                .trigger(|ui| held.button(ui, "trigger"))
                .show(ui, |ui| {
                    ui.allocate_space(vec2(100.0, 900.0));
                    held.button(ui, "first");
                });
            held.open.set(open);
            ui.add_space(3000.0);
        });
    });
    let trigger = stage.part("trigger.control");
    stage.key(Key::Tab);
    assert_eq!(stage.focus().as_deref(), Some("trigger.control"));
    stage.key(Key::Enter);
    stage.wait(400.0);
    assert_eq!(stage.focus().as_deref(), Some("first.control"));
    let seen = stage.seen("first.control").expect("it is in view");
    // With its focus line.
    assert_same_place(seen, stage.part("first.control"));
    assert!(seen.bottom() + 4.0 <= stage.part("panel").bottom());
    assert_same_place(stage.part("trigger.control"), trigger);
}

/// A trigger that can be disabled, between two Buttons.
fn with_disabled<'a>(held: &'a Held, disabled: &'a Cell<bool>) -> Stage<'a> {
    Stage::open(|ui| {
        held.button_at(ui, "before", pos2(100.0, 100.0));
        let mut open = held.open.get();
        let place = UiBuilder::new().max_rect(Rect::from_min_size(held.at.get(), vec2(200.0, 40.0)));
        let answer = ui.scope_builder(place, |ui| {
            let trigger = |ui: &mut Ui| {
                let button = Button::new("Settings").disabled(disabled.get());
                use_as(ui, "trigger", |ui| button.show(ui));
            };
            let popover = Popover::new("Settings").open(&mut open).trigger(trigger);
            popover.show(ui, |ui| held.content(ui))
        });
        held.open.set(open);
        held.events.borrow_mut().extend(answer.inner.events);
        held.button_at(ui, "after", pos2(600.0, 100.0));
    })
}

#[test]
fn tab_leads_out_of_it_also_when_its_trigger_was_disabled_meanwhile() {
    let ways: [(&[Event], Option<&str>); 3] = [
        (
            &[key_event(Key::Tab, true, false), key_event(Key::Tab, true, false)],
            Some("after.control"),
        ),
        // A disabled trigger is skipped, as Shift and Tab do it everywhere.
        (&[tab_back()], Some("before.control")),
        (&[key_event(Key::Escape, true, false)], None),
    ];
    for (keys, wanted) in ways {
        let (held, disabled) = (Held::default(), Cell::new(false));
        let mut stage = with_disabled(&held, &disabled);
        held.open.set(true);
        stage.wait(400.0);
        disabled.set(true);
        stage.rest();
        assert_eq!(stage.focus().as_deref(), Some("control 0.control"));
        for key in keys {
            stage.frame(16.0, vec![key.clone()]);
            stage.rest();
        }
        held.assert_closed_once();
        stage.wait(400.0);
        assert_eq!(stage.focus().as_deref(), wanted);
        assert_eq!(stage.node_of("trigger.control").is_expanded(), Some(false));
    }
}

#[test]
fn the_press_area_of_a_small_trigger_is_the_trigger() {
    let (held, id) = (Held::default(), Id::unique("small"));
    let mut stage = Stage::open(|ui| {
        let mut open = held.open.get();
        let trigger = |ui: &mut Ui| {
            let rect = take_room(ui, vec2(12.0, 12.0));
            let press = pressable(ui, id, rect, PressOptions::new(24.0));
            part(ui, "small", &press.response);
        };
        let popover = Popover::new("Settings").open(&mut open).trigger(trigger);
        let answer = popover.show(ui, |ui| held.content(ui));
        held.open.set(open);
        held.events.borrow_mut().extend(answer.events);
    });
    let small = stage.part("small");
    let beside = small.right_center() + vec2(4.0, 0.0);
    assert!(!small.contains(beside));
    stage.click(beside);
    stage.wait(400.0);
    assert!(held.open.get());
    held.events.borrow_mut().clear();
    stage.press_down(beside);
    assert!(held.open.get(), "not before the pointer lets go");
    stage.let_go(beside);
    stage.wait(400.0);
    held.assert_closed_once();
}

#[test]
fn two_fingers_close_one_panel_once() {
    let held = Held::default();
    let mut stage = held.opened();
    let at = pos2(500.0, 450.0);
    // Of two fingers, the first one is the pointer of egui.
    let second = |phase| Event::Touch {
        device_id: TouchDeviceId(0),
        id: TouchId(2),
        phase,
        pos: at + vec2(60.0, 0.0),
        force: None,
    };
    stage.frame(0.0, touch(at, TouchPhase::Start));
    stage.frame(16.0, vec![second(TouchPhase::Start)]);
    assert!(held.open.get());
    stage.frame(16.0, touch(at, TouchPhase::End));
    stage.frame(16.0, vec![second(TouchPhase::End)]);
    stage.rest();
    held.assert_closed_once();
}

#[test]
fn a_finger_that_went_down_before_something_else_happened_closes_nothing() {
    let nowhere = pos2(120.0, 450.0);
    // The inner one has opened since.
    let (outer, inner) = (Held::default(), Held::default());
    let mut stage = nested(&outer, &inner);
    inner.open.set(false);
    stage.wait(400.0);
    stage.frame(0.0, touch(nowhere, TouchPhase::Start));
    inner.open.set(true);
    stage.wait(48.0);
    stage.frame(0.0, touch(nowhere, TouchPhase::End));
    stage.rest();
    assert!(outer.open.get() && inner.open.get());

    // Escape has closed the inner one since, and it may even have opened again.
    for opens_again in [false, true] {
        let (outer, inner) = (Held::default(), Held::default());
        let mut stage = nested(&outer, &inner);
        stage.frame(0.0, touch(nowhere, TouchPhase::Start));
        stage.key(Key::Escape);
        inner.assert_closed_once();
        inner.open.set(opens_again);
        stage.wait(32.0);
        stage.frame(0.0, touch(nowhere, TouchPhase::End));
        stage.rest();
        assert_eq!((outer.open.get(), inner.open.get()), (true, opens_again));
        assert!(outer.events.borrow().is_empty());
        assert_eq!(inner.events.borrow().len(), 1);
    }
}

#[test]
fn several_presses_and_keys_in_one_frame_count_one_after_the_other() {
    let (outer, inner) = (Held::default(), Held::default());
    let mut stage = nested(&outer, &inner);
    let nowhere = pos2(120.0, 450.0);
    // The first press closes the inner one, the key the outer one, and the last press nothing.
    let events = vec![
        Event::PointerMoved(nowhere),
        button(nowhere, true),
        button(nowhere, false),
        key_event(Key::Escape, true, false),
        button(nowhere, true),
        button(nowhere, false),
    ];
    stage.frame(200.0, events);
    stage.rest();
    inner.assert_closed_once();
    outer.assert_closed_once();
}

#[test]
fn a_pointer_a_little_beside_a_control_or_the_panel_is_not_on_it() {
    let held = Held::default();
    let mut stage = held.opened();
    // egui itself looks some points around the pointer for something to press.
    let control = stage.part("control 0.control");
    stage.point(control.right_center() + vec2(3.0, 0.0));
    stage.wait(200.0);
    let fill = stage.fill_of(control).fill;
    assert_eq!(fill, color32(Colors::LIGHT.primary_fill), "no hover");
    stage.click(stage.part("panel").right_center() + vec2(2.0, 0.0));
    held.assert_closed_once();
    assert!(held.pressed.borrow().is_empty());
}

#[test]
fn a_disabled_button_in_it_has_the_colours_that_it_has_on_the_page() {
    let mut open = true;
    let mut stage = Stage::open(|ui| {
        let button = || Button::new("Off").disabled(true);
        button().show(ui);
        Popover::new("Settings")
            .open(&mut open)
            .trigger(|ui| {
                Button::new("Settings").show(ui);
            })
            .show(ui, |ui| {
                button().show(ui);
            });
    });
    stage.wait(400.0);
    let texts = stage.texts().into_iter();
    let texts = texts.filter(|text| text.text == "Off");
    let colors: Vec<_> = texts.map(|text| text.color).collect();
    assert_eq!(colors.len(), 2);
    assert_eq!(colors[0], colors[1]);
}

/// A panel that is gone leaves nothing to the next one with the same id, such as how fast it scrolled.
#[test]
fn the_next_panel_with_the_same_id_begins_anew() {
    let held = Held::default();
    held.controls.set(0);
    held.more.set(2000.0);
    let mut stage = held.opened();
    let at = stage.part("panel").center();
    // The second finger throws it upwards. egui learns from the first one that there is a touch screen.
    for _ in 0..2 {
        stage.frame(0.0, touch(at, TouchPhase::Start));
        for step in 1..6_u8 {
            let way = vec2(0.0, -20.0 * f32::from(step));
            stage.frame(16.0, touch(at + way, TouchPhase::Move));
        }
        stage.frame(16.0, touch(at + vec2(0.0, -100.0), TouchPhase::End));
    }
    let hidden = |stage: &Stage<'_>| {
        let layer = egui::LayerId::new(egui::Order::Foreground, stage.id_of("panel"));
        let top = stage.ctx.viewport(|viewport| {
            let widgets = viewport.prev_pass.widgets.get_layer(layer);
            widgets
                .filter(|widget| widget.rect.is_positive())
                .map(|widget| widget.rect.top())
                .fold(f32::INFINITY, f32::min)
        });
        stage.part("panel").top() - top
    };
    stage.frame(16.0, Vec::new());
    assert!(hidden(&stage) > 20.0, "it has scrolled: {}", hidden(&stage));
    held.open.set(false);
    stage.wait(400.0);
    held.open.set(true);
    stage.rest();
    for _ in 0..10 {
        stage.frame(16.0, Vec::new());
        assert_near(hidden(&stage), 0.0, 0.01);
    }
}

/// More Buttons in one row than the panel is wide.
fn wide<'a>(held: &'a Held) -> Stage<'a> {
    Stage::open(|ui| {
        let mut open = held.open.get();
        let place = UiBuilder::new().max_rect(Rect::from_min_size(held.at.get(), vec2(200.0, 40.0)));
        ui.scope_builder(place, |ui| {
            let popover = Popover::new("Settings")
                .open(&mut open)
                .side(held.side.get())
                .align(held.align.get())
                .trigger(|ui| held.button(ui, "trigger"));
            popover.show(ui, |ui| {
                ui.horizontal(|ui| (1..=9).for_each(|index| held.button(ui, &format!("Apply {index}"))));
            });
        });
        held.open.set(open);
    })
}

#[test]
fn a_content_that_is_too_wide_leaves_the_panel_at_its_trigger() {
    let sides = [
        PopoverSide::Top,
        PopoverSide::Right,
        PopoverSide::Bottom,
        PopoverSide::Left,
    ];
    let aligns = [PopoverAlign::Start, PopoverAlign::Center, PopoverAlign::End];
    for side in sides {
        for align in aligns {
            let held = Held::default();
            held.side.set(side);
            held.align.set(align);
            held.at.set(pos2(370.0, 280.0));
            let mut stage = wide(&held);
            held.open.set(true);
            stage.wait(400.0);
            let (panel, trigger) = (stage.part("panel"), stage.part("trigger.control"));
            let about = format!("{side:?}, {align:?}: {panel} at {trigger}");
            assert_near(panel.width(), 320.0, 0.01);
            assert_near(panel.height(), 64.0, 0.01);
            let gap = match side {
                PopoverSide::Top => trigger.top() - panel.bottom(),
                PopoverSide::Right => panel.left() - trigger.right(),
                PopoverSide::Bottom => panel.top() - trigger.bottom(),
                PopoverSide::Left => trigger.left() - panel.right(),
            };
            assert!((gap - 8.0).abs() < 0.51, "{about}");
            let is_across = matches!(side, PopoverSide::Top | PopoverSide::Bottom);
            let along = |rect: Rect| if is_across { rect.x_range() } else { rect.y_range() };
            let (panel_along, trigger_along) = (along(panel), along(trigger));
            let off = match align {
                PopoverAlign::Start => panel_along.min - trigger_along.min,
                PopoverAlign::Center => panel_along.center() - trigger_along.center(),
                PopoverAlign::End => panel_along.max - trigger_along.max,
            };
            assert!(off.abs() < 0.51, "{about}");

            // While it leaves too.
            held.open.set(false);
            stage.frame(0.0, Vec::new());
            assert_same_place(surface(&stage).expect("it leaves").rect, panel);
        }
    }
}

#[test]
fn a_content_that_is_too_wide_scrolls_in_a_window_that_becomes_narrow_and_wide_again() {
    let held = Held::default();
    held.at.set(pos2(20.0, 100.0));
    let mut stage = wide(&held);
    held.open.set(true);
    stage.wait(400.0);
    // In the first frame of each size.
    for (size, width) in [
        (vec2(200.0, 600.0), 184.0),
        (vec2(800.0, 600.0), 320.0),
        (vec2(250.0, 600.0), 234.0),
    ] {
        stage.resize(size);
        let (panel, trigger) = (stage.part("panel"), stage.part("trigger.control"));
        assert_near(panel.width(), width, 0.01);
        assert_near(panel.top(), trigger.bottom() + 8.0, 0.01);
        assert_near(panel.left(), if width < 320.0 { 8.0 } else { 20.0 }, 0.01);
    }
    assert!(stage.is_at_rest());
}
