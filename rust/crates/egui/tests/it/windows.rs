//! An application with two windows that gives a control the same id in both.

use core::time::Duration;
use std::cell::Cell;

use egui::{
    Context, Event, Id, Key, Modifiers, MouseWheelSource, MouseWheelUnit, Pos2, RawInput, Rect, Sense, Shape,
    TouchPhase, Ui, UiBuilder, Vec2, ViewportId, ViewportInfo, pos2, vec2,
};
use pickman_egui::shared::{Part, PressOptions, drawn, part, pressable, record_parts};
use pickman_egui::{
    Button, Checkbox, Item, Label, Popover, Separator, SeparatorOrientation, Tabs, TabsItem, ToggleGroup,
    ToggleGroupItem, Typography,
};

use crate::stage::{button, key_event, light};

/// Two windows that are drawn one after the other, as egui does it for one that the code of another shows.
/// The mouse is in the first one.
struct Windows<F> {
    ctx: Context,
    now: f64,
    /// Gets whether it draws the first one.
    draw: F,
    /// When the first one asks for the next frame. egui forgets each time what it knew of the second one, because
    /// the first does not show it, so that one always asks.
    delay: Duration,
    /// Of each window: what is written in it, its parts and its focus.
    texts: [Vec<String>; 2],
    parts: [Vec<Part>; 2],
    focused: [Option<Id>; 2],
    /// Whether the second one is still there.
    has_second: bool,
}

impl<F: FnMut(&mut Ui, bool)> Windows<F> {
    fn open(draw: F) -> Self {
        let ctx = Context::default();
        light().apply(&ctx);
        record_parts(&ctx);
        let mut windows = Self {
            ctx,
            now: 0.0,
            draw,
            delay: Duration::ZERO,
            texts: Default::default(),
            parts: Default::default(),
            focused: [None; 2],
            has_second: true,
        };
        windows.wait(5);
        windows
    }

    /// The events are those of the first one.
    fn frame(&mut self, events: Vec<Event>) {
        self.frames([events, Vec::new()]);
    }

    fn frames(&mut self, events: [Vec<Event>; 2]) {
        self.now += 0.016;
        let second = ViewportId::from_hash_of("second");
        let mut there = vec![ViewportId::ROOT, second];
        there.truncate(1 + usize::from(self.has_second));
        for (index, (window, events)) in there.iter().copied().zip(events).enumerate() {
            let mut input = RawInput {
                viewport_id: window,
                time: Some(self.now),
                screen_rect: Some(Rect::from_min_size(Pos2::ZERO, vec2(800.0, 600.0))),
                events,
                ..RawInput::default()
            };
            for window in there.iter().copied() {
                input.viewports.insert(window, ViewportInfo::default());
            }
            let mut output = self.ctx.run_ui(input, |ui| {
                (self.draw)(ui, window == ViewportId::ROOT);
                self.parts[index] = drawn(ui.ctx()).parts;
                self.focused[index] = ui.memory(|memory| memory.focused());
            });
            if window == ViewportId::ROOT {
                self.delay = output.viewport_output[&window].repaint_delay;
            }
            let shapes = core::mem::take(&mut output.shapes).into_iter();
            let texts = shapes.filter_map(|clipped| match clipped.shape {
                Shape::Text(text) => Some(text.galley.job.text.clone()),
                _ => None,
            });
            self.texts[index] = texts.collect();
            output.drop_without_applying_deltas();
        }
    }

    #[track_caller]
    fn part(&self, window: usize, name: &str) -> Rect {
        let mut parts = self.parts[window].iter();
        let part = parts.find(|part| part.name == name);
        part.unwrap_or_else(|| panic!("there is no part {name} in window {window}"))
            .rect
    }

    /// The part that has the focus.
    fn focus(&self, window: usize) -> String {
        let mut parts = self.parts[window].iter();
        let part = parts.find(|part| Some(part.id) == self.focused[window]);
        part.map(|part| part.name.clone()).unwrap_or_default()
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

#[test]
fn a_window_that_opens_in_the_middle_of_another_takes_nothing_from_it() {
    let second = ViewportId::from_hash_of("second");
    let input = |window: ViewportId, now: f64| {
        let mut input = RawInput {
            viewport_id: window,
            time: Some(now),
            screen_rect: Some(Rect::from_min_size(Pos2::ZERO, vec2(800.0, 600.0))),
            ..RawInput::default()
        };
        for window in [ViewportId::ROOT, second] {
            input.viewports.insert(window, ViewportInfo::default());
        }
        input
    };
    let ctx = Context::default();
    ctx.enable_accesskit();
    light().apply(&ctx);
    let id = Id::unique("accept");
    let vertical = || Separator::new().orientation(SeparatorOrientation::Vertical);
    // The name of the Checkbox, and how high the line in the row is.
    let frame = |now: f64, height: f32| {
        let mut output = ctx.run_ui(input(ViewportId::ROOT, now), |ui| {
            Label::new("Accept terms").control(id).show(ui);
            ui.horizontal_top(|ui| {
                vertical().show(ui);
                ui.allocate_exact_size(vec2(20.0, height), Sense::empty());
            });
            // As egui draws a window that the code of another one shows.
            let ctx = ui.ctx().clone();
            let inner = ctx.run_ui(input(second, now), |ui| {
                Label::new("Other").control(Id::unique("other")).show(ui);
                ui.horizontal(|ui| vertical().show(ui));
            });
            inner.drop_without_applying_deltas();
            Checkbox::new("Own", &mut false).id(id).show(ui);
        });
        let shapes = core::mem::take(&mut output.shapes).into_iter();
        let line = shapes.filter_map(|clipped| match clipped.shape {
            Shape::Rect(shape) if shape.rect.width() == 1.0 => Some(shape.rect.height()),
            _ => None,
        });
        let line = line.collect::<Vec<_>>().pop();
        let update = output.platform_output.accesskit_update.take();
        output.drop_without_applying_deltas();
        let mut nodes = update.map(|update| update.nodes).unwrap_or_default().into_iter();
        let node = nodes.find(|(node, _)| *node == id.accesskit_id());
        (node.and_then(|(_, node)| node.label().map(str::to_owned)), line)
    };
    for now in [0.0, 1.0, 2.0] {
        frame(now, 30.0);
    }
    for (now, height) in [(3.0, 30.0), (4.0, 50.0), (5.0, 40.0)] {
        let wanted = (Some("Accept terms".to_owned()), Some(height));
        assert_eq!(frame(now, height), wanted);
    }
}

/// Tabs with numbers as their values, in a parent that is 180 wide.
fn tabs(ui: &mut Ui, id: Id, count: usize, value: &mut Option<String>) {
    ui.set_max_width(180.0);
    let item = |index: usize| {
        TabsItem::new(index.to_string(), format!("Number {index}")).content(move |ui| {
            Typography::new(format!("Panel {index}")).show(ui);
        })
    };
    Tabs::new("Settings", (0..count).map(item).collect(), value)
        .id(id)
        .show(ui);
}

#[test]
fn two_windows_with_other_tabs_chosen_come_to_rest() {
    let id = Id::unique("same");
    let mut windows = Windows::open(|ui, is_first| {
        let chosen = usize::from(!is_first).to_string();
        tabs(ui, id, 2, &mut Some(chosen));
    });
    windows.wait(100);
    assert_eq!(windows.delay, Duration::MAX, "it asks for a frame");
    for (window, wanted) in ["Panel 0", "Panel 1"].into_iter().enumerate() {
        assert!(
            windows.texts[window].iter().any(|text| text == wanted),
            "{wanted} is there"
        );
    }
}

#[test]
fn a_row_that_the_user_scrolls_in_one_window_stays_there() {
    let id = Id::unique("same");
    let mut windows = Windows::open(|ui, is_first| {
        let chosen = if is_first { 0 } else { 7 };
        tabs(ui, id, 8, &mut Some(chosen.to_string()));
    });
    let [first, second] = [0, 1].map(|window| windows.part(window, "tab/0").left());
    assert!(second < first, "the second one has scrolled to its choice");
    let wheel = Event::MouseWheel {
        unit: MouseWheelUnit::Point,
        delta: vec2(-60.0, 0.0),
        phase: TouchPhase::Move,
        source: MouseWheelSource::Unknown,
        modifiers: Modifiers::NONE,
    };
    let over = windows.part(0, "list").center();
    windows.frame(vec![Event::PointerMoved(over)]);
    windows.frame(vec![wheel]);
    windows.wait(60);
    let now = [0, 1].map(|window| windows.part(window, "tab/0").left());
    assert_eq!(now, [first - 60.0, second]);
}

#[test]
fn each_window_remembers_its_own_last_focus() {
    let id = Id::unique("same");
    let mut windows = Windows::open(|ui, _| {
        let items = ["a", "b", "c"].map(|value| ToggleGroupItem::new(value, value));
        ToggleGroup::multiple(items.into(), &mut Vec::new())
            .label("Format")
            .id(id)
            .show(ui);
        Button::new("Next").show(ui);
    });
    let mut keys = |first: Option<Key>, second: Option<Key>| {
        let events = |key: Option<Key>| key.map(|key| key_event(key, true, false)).into_iter().collect();
        windows.frames([events(first), events(second)]);
        windows.wait(2);
        [0, 1].map(|window| windows.focus(window))
    };
    keys(Some(Key::Tab), Some(Key::Tab));
    let now = keys(Some(Key::ArrowRight), Some(Key::End));
    assert_eq!(now, ["item/b", "item/c"]);
    // Out, and round to the group again.
    assert_eq!(keys(Some(Key::Tab), None), ["control", "item/c"]);
    assert_eq!(keys(Some(Key::Tab), None), ["item/b", "item/c"]);
}

#[test]
fn an_action_of_another_size_in_the_other_window_is_not_drawn_twice() {
    let draws = [Cell::new(0), Cell::new(0)];
    let mut windows = Windows::open(|ui, is_first| {
        let width = if is_first { 48.0 } else { 96.0 };
        // The id of the Item comes from that of the piece around it.
        let piece = UiBuilder::new().scope_id(Id::unique("same"));
        ui.scope_builder(piece, |ui| {
            Item::new("test")
                .actions(|ui| {
                    draws[usize::from(!is_first)].update(|draws| draws + 1);
                    ui.allocate_exact_size(vec2(width, 32.0), Sense::empty());
                })
                .show(ui);
        });
    });
    draws.iter().for_each(|draws| draws.set(0));
    windows.wait(4);
    assert_eq!(draws.each_ref().map(Cell::get), [4, 4]);
    assert_eq!(windows.delay, Duration::MAX);
}

#[test]
fn a_part_of_one_window_is_not_one_of_the_other() {
    let mut windows = Windows::open(|ui, is_first| {
        let size = if is_first { 40.0 } else { 80.0 };
        let (_, response) = ui.allocate_exact_size(vec2(size, 20.0), Sense::empty());
        part(ui, "same", &response);
    });
    windows.wait(1);
    // Outside of every window, it is the first one that is asked.
    let first = drawn(&windows.ctx).parts;
    assert_eq!(
        first.iter().map(|part| part.rect.width()).collect::<Vec<_>>(),
        [40.0]
    );
}

#[test]
fn a_panel_opens_in_one_window_only_and_closes_there() {
    let id = Id::unique("same");
    let mut windows = Windows::open(|ui, _| {
        ui.add_space(100.0);
        let popover = Popover::new("Settings").id(id).trigger(|ui| {
            Button::new("Settings").show(ui);
        });
        popover.show(ui, |ui| {
            Button::new("Inside").show(ui);
        });
    });
    let is_open = |parts: &[Vec<Part>; 2]| {
        [0, 1].map(|window: usize| parts[window].iter().any(|part| part.name == "panel"))
    };
    let at = windows.part(0, "trigger").center();
    windows.press(at, Vec2::ZERO, 1);
    windows.wait(30);
    assert_eq!(is_open(&windows.parts), [true, false]);
    // A key and a press in the other window are not meant for it.
    let escape = || vec![key_event(Key::Escape, true, false)];
    windows.frames([Vec::new(), escape()]);
    windows.frames([Vec::new(), vec![button(pos2(500.0, 500.0), true)]]);
    windows.wait(3);
    assert_eq!(is_open(&windows.parts), [true, false]);
    windows.frames([escape(), Vec::new()]);
    windows.wait(30);
    assert_eq!(is_open(&windows.parts), [false, false]);
}

/// The very first panel of the application, and the first one of a second window.
#[test]
fn the_first_panel_of_each_window_closes_in_its_second_frame() {
    for first in [0, 1] {
        let open = [Cell::new(false), Cell::new(false)];
        let mut windows = Windows::open(|ui, is_first| {
            let is_open = &open[usize::from(!is_first)];
            if is_open.get() {
                let mut value = true;
                let popover = Popover::new("Settings").open(&mut value).trigger(|ui| {
                    Button::new("Settings").show(ui);
                });
                popover.show(ui, |ui| {
                    Button::new("Inside").show(ui);
                });
                is_open.set(value);
            }
        });
        for window in [first, 1 - first] {
            open[window].set(true);
            windows.frame(Vec::new());
            let mut events = [Vec::new(), Vec::new()];
            events[window] = vec![key_event(Key::Escape, true, false)];
            windows.frames(events);
            assert!(!open[window].get(), "window {window}, the first one {first}");
        }
    }
}

#[test]
fn a_window_that_closes_with_a_panel_in_it_leaves_nothing_behind() {
    let is_open = Cell::new(false);
    let mut windows = Windows::open(|ui, is_first| {
        let mut open = is_open.get() && !is_first;
        let popover = Popover::new("Settings").open(&mut open).trigger(|ui| {
            Button::new("Settings").show(ui);
        });
        popover.show(ui, |ui| {
            ui.allocate_space(vec2(100.0, 900.0));
        });
    });
    let values = |ctx: &Context| ctx.data(|data| data.len());
    let before = values(&windows.ctx);
    is_open.set(true);
    windows.wait(30);
    assert!(values(&windows.ctx) > before, "egui knows how far it is scrolled");
    windows.has_second = false;
    windows.wait(2);
    assert_eq!(values(&windows.ctx), before);
}
