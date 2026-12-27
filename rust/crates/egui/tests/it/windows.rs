//! An application with two windows that gives a control the same id in both.

use std::cell::Cell;

use egui::{
    Context, Event, Id, Pos2, RawInput, Rect, Sense, Ui, UiBuilder, Vec2, ViewportId, ViewportInfo, pos2,
    vec2,
};
use pickman_egui::shared::{PressOptions, pressable};

use crate::stage::{button, light};

/// Two windows that are drawn one after the other, as egui does it for one that the code of another shows.
/// The mouse is in the first one.
struct Windows<F> {
    ctx: Context,
    now: f64,
    /// Gets whether it draws the first one.
    draw: F,
}

impl<F: FnMut(&mut Ui, bool)> Windows<F> {
    fn open(draw: F) -> Self {
        let ctx = Context::default();
        light().apply(&ctx);
        let mut windows = Self { ctx, now: 0.0, draw };
        windows.wait(5);
        windows
    }

    fn frame(&mut self, events: Vec<Event>) {
        self.now += 0.016;
        let second = ViewportId::from_hash_of("second");
        for (window, events) in [(ViewportId::ROOT, events), (second, Vec::new())] {
            let mut input = RawInput {
                viewport_id: window,
                time: Some(self.now),
                screen_rect: Some(Rect::from_min_size(Pos2::ZERO, vec2(800.0, 600.0))),
                events,
                ..RawInput::default()
            };
            for window in [ViewportId::ROOT, second] {
                input.viewports.insert(window, ViewportInfo::default());
            }
            let output = self
                .ctx
                .run_ui(input, |ui| (self.draw)(ui, window == ViewportId::ROOT));
            output.drop_without_applying_deltas();
        }
    }

    fn wait(&mut self, frames: u32) {
        for _ in 0..frames {
            self.frame(Vec::new());
        }
    }

    /// The mouse goes down, moves by `way`, waits, and lets go.
    fn press(&mut self, from: Pos2, way: Vec2, frames: u32) {
        self.frame(vec![Event::PointerMoved(from)]);
        self.frame(vec![button(from, true)]);
        self.frame(vec![Event::PointerMoved(from + way)]);
        self.wait(frames);
        self.frame(vec![button(from + way, false)]);
    }
}

/// A control in this place. It counts its presses.
fn control(ui: &mut Ui, id: Id, rect: Rect, presses: &Cell<u32>) {
    ui.scope_builder(UiBuilder::new().max_rect(rect), |ui| {
        ui.allocate_exact_size(rect.size(), Sense::empty());
        let press = pressable(ui, id, rect, PressOptions::new(24.0));
        presses.set(presses.get() + u32::from(press.fires));
    });
}

#[test]
fn a_press_in_one_window_is_not_forgotten_by_the_other() {
    let presses = Cell::new(0);
    let place = Rect::from_min_size(pos2(100.0, 100.0), vec2(100.0, 40.0));
    let mut windows = Windows::open(|ui, _| control(ui, Id::unique("save"), place, &presses));
    // Short, further than 6, and longer than egui takes for a click.
    for (way, frames) in [(0.0, 1), (20.0, 1), (0.0, 80)] {
        presses.set(0);
        windows.press(place.center(), vec2(way, 0.0), frames);
        assert_eq!(presses.get(), 1, "by {way}, for {frames} frames");
    }
}

#[test]
fn two_small_controls_meet_half_way_wherever_they_stand_in_the_other_window() {
    let presses = [Cell::new(0), Cell::new(0)];
    // In the second window they stand closer together.
    let small = |at: Pos2| Rect::from_center_size(at, vec2(10.0, 10.0));
    let (one, other) = (pos2(100.0, 100.0), pos2(116.0, 100.0));
    let mut windows = Windows::open(|ui, is_first| {
        let places = if is_first {
            [one, other]
        } else {
            [one, pos2(112.0, 100.0)]
        };
        for (index, at) in places.into_iter().enumerate() {
            control(ui, Id::unique(index), small(at), &presses[index]);
        }
    });
    for (away, wanted) in [(7.0, [1, 0]), (9.0, [0, 1])] {
        presses.iter().for_each(|presses| presses.set(0));
        windows.press(one + vec2(away, 0.0), Vec2::ZERO, 1);
        assert_eq!(
            presses.each_ref().map(Cell::get),
            wanted,
            "{away} from the left one"
        );
    }
}
