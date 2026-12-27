//! A pointer that goes down on a control and goes on before it lets go. What comes of it hangs on its way
//! and on what stands behind the control, and never on how its events fall into frames.

use std::cell::Cell;

use egui::{Event, Id, Rect, ScrollArea, Sense, TouchPhase, Ui, UiBuilder, Vec2, pos2, vec2};
use pickman_egui::{Button, Switch};

use crate::stage::{Stage, button};

#[derive(Clone, Copy, Debug)]
enum Control {
    Button,
    Switch,
}

/// What stands behind the control.
#[derive(Clone, Copy, Debug)]
enum Ground {
    /// Nothing that can be dragged. A slider stands above, where a pointer comes by that
    /// leaves the control, and a row behind the control is disabled.
    Page,
    /// It has more controls than there is room for, so it scrolls.
    List,
    /// It is pressed and dragged itself.
    Row,
    /// The same, and it holds the control. egui knows its size only when all that it holds is drawn.
    Card,
}

#[derive(Clone, Copy, Debug)]
enum Pointer {
    Finger,
    Mouse,
}

#[derive(Clone, Copy, Debug)]
struct Setting {
    control: Control,
    ground: Ground,
    pointer: Pointer,
    /// egui learns from the first touch that there is a touch screen. From then on a list is scrolled by a
    /// finger, and by the mouse too.
    knows_touch: bool,
}

/// How long one frame takes, in milliseconds.
const FRAME: f64 = 16.0;
const SIDEWAYS: Vec2 = vec2(1.0, 0.0);
const UP: Vec2 = vec2(0.0, -1.0);

impl Control {
    /// Shows it, and gives its place and whether it was pressed.
    fn show(self, ui: &mut Ui, id: Id) -> (Rect, bool) {
        match self {
            Self::Button => {
                let answer = Button::new("Delete").id(id).show(ui);
                (answer.response.rect, answer.pressed())
            }
            Self::Switch => {
                let mut checked = false;
                let answer = Switch::new("Sound", &mut checked).id(id).show(ui);
                (answer.response.rect, answer.changed())
            }
        }
    }
}

impl Setting {
    fn draw(self, ui: &mut Ui, place: &Cell<Rect>, presses: &Cell<u32>) {
        let one = |ui: &mut Ui, index: u32| {
            let (rect, is_pressed) = self.control.show(ui, Id::unique(index));
            presses.set(presses.get() + u32::from(is_pressed));
            if index == 0 {
                place.set(rect);
            }
        };
        let row = Rect::from_min_size(ui.min_rect().min, vec2(300.0, 60.0));
        match self.ground {
            Ground::Page => {
                let slider = Rect::from_min_size(ui.min_rect().min - vec2(0.0, 100.0), vec2(300.0, 50.0));
                ui.interact(slider, Id::unique("slider"), Sense::drag());
                ui.add_enabled_ui(false, |ui| ui.interact(row, Id::unique("row"), Sense::drag()));
                one(ui, 0);
            }
            Ground::List => {
                ScrollArea::both()
                    .max_height(200.0)
                    .max_width(300.0)
                    .show(ui, |ui| {
                        ui.set_min_width(900.0);
                        // The pointer goes down on the fourth one, which has some others on each side.
                        [1, 2, 3, 0]
                            .into_iter()
                            .chain(4..8)
                            .for_each(|index| one(ui, index));
                    });
            }
            Ground::Row => {
                ui.interact(row, Id::unique("row"), Sense::click_and_drag());
                one(ui, 0);
            }
            Ground::Card => {
                let card = UiBuilder::new().sense(Sense::click_and_drag());
                ui.scope_builder(card, |ui| one(ui, 0));
            }
        }
    }

    /// How often a control was pressed by a pointer that goes down 2 inside its edge, goes `way` from there
    /// towards the other edge, and lets go. What it does falls into frames of `ms` that end at the `cuts`.
    #[track_caller]
    fn presses(self, towards: Vec2, way: &[f32], cuts: u32, ms: f64) -> u32 {
        let (place, presses) = (Cell::new(Rect::NOTHING), Cell::new(0));
        let mut stage = Stage::open(|ui| self.draw(ui, &place, &presses));
        if self.knows_touch {
            let beside = pos2(690.0, 490.0);
            Pointer::Finger
                .goes(&[beside])
                .into_iter()
                .for_each(|events| stage.frame(FRAME, events));
            stage.rest();
        }
        let place = place.get().shrink(2.0);
        let start = place.center() - towards * place.size() / 2.0;
        let places: Vec<_> = [0.0]
            .iter()
            .chain(way)
            .map(|far| start + towards * *far)
            .collect();
        let mut events = Vec::new();
        for (index, step) in self.pointer.goes(&places).into_iter().enumerate() {
            events.extend(step);
            if cuts >> index & 1 == 1 {
                stage.frame(ms, core::mem::take(&mut events));
            }
        }
        stage.frame(ms, events);
        stage.rest();
        // It has gone down on the control, whatever came of it.
        assert!(stage.focused().is_some(), "{self:?}, {way:?}, cut at {cuts:b}");
        presses.get()
    }

    /// The same for every way in which its events fall into frames.
    #[track_caller]
    fn assert_presses(self, towards: Vec2, way: &[f32], wanted: u32) {
        // Down, each step of the way, and up.
        for cuts in 0..1 << (way.len() + 1) {
            let got = self.presses(towards, way, cuts, FRAME);
            assert_eq!(
                got, wanted,
                "{self:?}, towards {towards}, {way:?}, cut at {cuts:b}"
            );
        }
    }
}

impl Pointer {
    /// What egui gets from a pointer that goes down at the first place and lets go at the last one. The events
    /// of one step always come together.
    fn goes(self, places: &[egui::Pos2]) -> Vec<Vec<Event>> {
        let touch = |phase, pos| Event::Touch {
            device_id: egui::TouchDeviceId(0),
            id: egui::TouchId(0),
            phase,
            pos,
            force: None,
        };
        let (first, last) = (places[0], places[places.len() - 1]);
        let moves = places[1..]
            .iter()
            .map(|at| (TouchPhase::Move, *at, vec![Event::PointerMoved(*at)]));
        let down = vec![Event::PointerMoved(first), button(first, true)];
        let steps = [(TouchPhase::Start, first, down)].into_iter().chain(moves);
        let up = vec![button(last, false)];
        let steps = steps.chain([(TouchPhase::End, last, up)]);
        let steps = steps.map(|(phase, at, mut events)| {
            if matches!(self, Self::Finger) {
                events.insert(0, touch(phase, at));
                if phase == TouchPhase::End {
                    events.push(Event::PointerGone);
                }
            }
            events
        });
        steps.collect()
    }
}

/// Every setting on this ground. Only a list asks whether there is a touch screen.
fn settings(ground: Ground) -> Vec<Setting> {
    let mut all = Vec::new();
    for control in [Control::Button, Control::Switch] {
        for pointer in [Pointer::Finger, Pointer::Mouse] {
            for knows_touch in [true, false] {
                if knows_touch || matches!(ground, Ground::List) {
                    all.push(Setting {
                        control,
                        ground,
                        pointer,
                        knows_touch,
                    });
                }
            }
        }
    }
    all
}

impl Setting {
    /// Whether the pointer moves what stands behind the control, or would if egui had known in time.
    fn drags(self) -> bool {
        match (self.ground, self.pointer) {
            (Ground::Page, _) => false,
            (Ground::Row | Ground::Card, _) | (Ground::List, Pointer::Finger) => true,
            (Ground::List, Pointer::Mouse) => self.knows_touch,
        }
    }
}

#[test]
fn a_swipe_that_moves_what_is_behind_the_control_presses_nothing() {
    let grounds = [Ground::List, Ground::Row, Ground::Card];
    for setting in grounds.into_iter().flat_map(settings) {
        let wanted = u32::from(!setting.drags());
        for towards in [SIDEWAYS, UP] {
            setting.assert_presses(towards, &[6.0, 20.0], wanted);
        }
    }
}

#[test]
fn a_swipe_over_a_plain_page_presses_where_it_lets_go_inside() {
    for setting in settings(Ground::Page) {
        for towards in [SIDEWAYS, UP] {
            setting.assert_presses(towards, &[6.0, 20.0], 1);
        }
    }
}

#[test]
fn a_pointer_that_moves_by_6_and_no_more_presses() {
    for setting in [Ground::Page, Ground::List].into_iter().flat_map(settings) {
        setting.assert_presses(UP, &[3.0, 6.0], 1);
        setting.assert_presses(UP, &[7.0], u32::from(!setting.drags()));
    }
}

#[test]
fn a_pointer_that_rests_for_two_seconds_presses() {
    for setting in [Ground::Page, Ground::List].into_iter().flat_map(settings) {
        let got = setting.presses(UP, &[3.0, 6.0], u32::MAX, 500.0);
        assert_eq!(got, 1, "{setting:?}");
    }
}

#[test]
fn a_control_that_the_application_drags_along_is_not_pressed() {
    let (place, presses, is_dragged) = (Cell::new(Rect::NOTHING), Cell::new(0), Cell::new(false));
    let mut stage = Stage::open(|ui| {
        let (rect, is_pressed) = Control::Button.show(ui, Id::unique("delete"));
        place.set(rect);
        presses.set(presses.get() + u32::from(is_pressed));
        if is_dragged.take() {
            ui.ctx().set_dragged_id(Id::unique("card"));
        }
    });
    let from = place.get().center();
    let to = from + vec2(20.0, 0.0);
    stage.press_down(from);
    is_dragged.set(true);
    stage.rest();
    stage.point(to);
    stage.let_go(to);
    assert_eq!(presses.get(), 0);
}

#[test]
fn a_slow_swipe_is_a_swipe_too() {
    let way: Vec<_> = (1..=20).map(|step| step as f32).collect();
    for setting in [Ground::Page, Ground::List].into_iter().flat_map(settings) {
        let wanted = u32::from(!setting.drags());
        // In the second one, egui takes the finger for one that rests, and gives up scrolling half-way.
        for ms in [FRAME, 200.0] {
            for towards in [SIDEWAYS, UP] {
                let got = setting.presses(towards, &way, u32::MAX, ms);
                assert_eq!(
                    got, wanted,
                    "{setting:?}, towards {towards}, {ms} ms for each step"
                );
            }
        }
    }
}

#[test]
fn a_pointer_that_comes_back_presses_only_where_it_has_moved_nothing() {
    for setting in [Ground::Page, Ground::List].into_iter().flat_map(settings) {
        let wanted = u32::from(!setting.drags());
        setting.assert_presses(UP, &[6.0, 100.0, 3.0], wanted);
    }
}
