//! Values that move. Each stands where its transition is at the time of the frame, so a frame that
//! takes long, or is drawn twice, changes nothing about the way.

use core::time::Duration;
use std::collections::HashMap;

use egui::{Context, Id, ViewportId};
use pickman_behavior::curve::curve_at;
use pickman_behavior::spring::{MotionStart, Transition, transition_at};
use pickman_tokens::{Color, Colors, Cubic};

use super::Theme;
use super::kit::with_kit;

/// What a value changes, which decides what reduced motion does to it.
#[derive(Clone, Copy, Debug, Eq, PartialEq, Hash)]
pub enum Kind {
    /// A position, a size or a scale. Under reduced motion it jumps to its end.
    Place,
    /// An opacity or a colour. It always takes its time.
    Look,
}

/// A value that can be on its way to another one: a number or a colour.
pub trait Moves: Copy + PartialEq {
    /// A colour jumps when the application changes the mode or the accent.
    #[doc(hidden)]
    const IS_COLOR: bool;
    #[doc(hidden)]
    fn parts(self) -> [f64; 4];
    #[doc(hidden)]
    fn from_parts(parts: [f64; 4]) -> Self;
}

impl Moves for f32 {
    const IS_COLOR: bool = false;

    fn parts(self) -> [f64; 4] {
        [f64::from(self), 0.0, 0.0, 0.0]
    }

    fn from_parts([value, ..]: [f64; 4]) -> Self {
        value as f32
    }
}

/// A colour goes on its way with its channels multiplied by its opacity, as in a browser. So it does
/// not go through the black that a colour without any opacity is written with.
impl Moves for Color {
    const IS_COLOR: bool = true;

    fn parts(self) -> [f64; 4] {
        let opacity = f64::from(self.a) / 255.0;
        let channel = |value: u8| f64::from(value) * opacity;
        [channel(self.r), channel(self.g), channel(self.b), opacity]
    }

    fn from_parts([r, g, b, opacity]: [f64; 4]) -> Self {
        let opacity = opacity.clamp(0.0, 1.0);
        if opacity == 0.0 {
            return Color::new(0, 0, 0, 0);
        }
        // A cast to u8 keeps what a spring has carried too far between 0 and 255.
        let channel = |value: f64| (value / opacity).round() as u8;
        Color::new(
            channel(r),
            channel(g),
            channel(b),
            (opacity * 255.0).round() as u8,
        )
    }
}

/// The value on its way to `target`, in this frame. While it moves, it asks for the next one.
///
/// A value begins at the target it is first asked for. A new target takes over from where the value
/// is, and a spring from its speed too. A value that a frame does not ask for is forgotten.
pub fn moving<T: Moves>(ctx: &Context, id: Id, target: T, transition: Transition, kind: Kind) -> T {
    // Also what never jumps for reduced motion has to know the colours in force.
    let jumps = Theme::of(ctx).reduced && kind == Kind::Place;
    let now = Now::of(ctx);
    let on_its_way = with_kit(ctx, |kit| {
        kit.movements
            .step(now, (id, T::IS_COLOR), target.parts(), transition, jumps)
    });
    match on_its_way {
        Some(parts) => {
            ctx.request_repaint();
            T::from_parts(parts)
        }
        None => target,
    }
}

/// The time of this frame, in seconds. It stands still while a frame is drawn a second time.
#[must_use]
pub fn frame_time(ctx: &Context) -> f64 {
    let now = Now::of(ctx);
    with_kit(ctx, |kit| kit.movements.time(now))
}

/// How many values and loops are remembered, in all windows.
#[must_use]
pub fn remembered_movements(ctx: &Context) -> usize {
    with_kit(ctx, |kit| {
        kit.movements.movements.len() + kit.movements.loops.len()
    })
}

/// The values that a loop goes through: `&[1.0, 0.4, 1.0]`, or this with `keep`.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Loop<'a> {
    pub values: &'a [f32],
    /// Whether it goes on under reduced motion.
    pub keep: bool,
}

impl<'a, const N: usize> From<&'a [f32; N]> for Loop<'a> {
    fn from(values: &'a [f32; N]) -> Self {
        Self { values, keep: false }
    }
}

/// Where a loop is in this frame. It goes through all its values in `duration`, with the curve once
/// between two of them, and begins again. It asks for the next frame.
///
/// Under reduced motion it rests at its last value, unless `keep` is set.
pub fn looping<'a>(
    ctx: &Context,
    id: Id,
    values: impl Into<Loop<'a>>,
    duration: Duration,
    curve: Cubic,
) -> f32 {
    let Loop { values, keep } = values.into();
    let legs = values.len().saturating_sub(1);
    if legs == 0 || duration.is_zero() || (Theme::of(ctx).reduced && !keep) {
        return values.last().copied().unwrap_or_default();
    }
    let now = Now::of(ctx);
    let Some(since) = with_kit(ctx, |kit| kit.movements.since(now, id)) else {
        return values.first().copied().unwrap_or_default();
    };
    ctx.request_repaint();
    let at = (since / duration.as_secs_f64()).fract() * legs as f64;
    let leg = (at as usize).min(legs - 1);
    let (from, to) = (f64::from(values[leg]), f64::from(values[leg + 1]));
    (from + (to - from) * curve_at(curve, at - leg as f64)) as f32
}

/// How often loops have asked for the next frame. A test that counts every request tells by it whether
/// something still moves that comes to an end.
#[must_use]
pub fn requests_of_loops(ctx: &Context) -> u64 {
    with_kit(ctx, |kit| kit.movements.requests_of_loops)
}

/// From now on, every loop stands where it starts and asks for no frame. A picture shows a loop so: it
/// is the same each time, and what comes to an end can end beside it.
pub fn rest_loops(ctx: &Context) {
    with_kit(ctx, |kit| kit.movements.loops_rest = true);
}

/// Which frame of which window is being drawn, and its time in seconds.
#[derive(Clone, Copy, Debug)]
struct Now {
    window: ViewportId,
    frame: u64,
    is_first_pass: bool,
    time: f64,
}

impl Now {
    fn of(ctx: &Context) -> Self {
        Self {
            window: ctx.viewport_id(),
            frame: ctx.cumulative_frame_nr(),
            is_first_pass: ctx.current_pass_index() == 0,
            time: ctx.input(|input| input.time),
        }
    }
}

/// Everything that was asked for in the last frame of each window.
#[derive(Default)]
pub(super) struct Movements {
    movements: HashMap<(ViewportId, Id, bool), Movement>,
    /// When a loop began, and the last frame that asked for it.
    loops: HashMap<(ViewportId, Id), (f64, u64)>,
    requests_of_loops: u64,
    /// Whether every loop stands at its start.
    loops_rest: bool,
    /// The number and the time of the last frame.
    frames: HashMap<ViewportId, (u64, f64)>,
    /// The colours in force, and how often they have changed.
    colors: Option<Colors>,
    palette: u64,
}

struct Movement {
    ways: [MotionStart; 4],
    transition: Transition,
    began: f64,
    rests: bool,
    palette: u64,
    asked: u64,
}

impl Movement {
    fn at_rest(goal: [f64; 4], transition: Transition, palette: u64, asked: u64) -> Self {
        Self {
            ways: goal.map(|target| MotionStart {
                position: target,
                target,
                speed: 0.0,
            }),
            transition,
            began: 0.0,
            rests: true,
            palette,
            asked,
        }
    }
}

impl Movements {
    /// The colours of the theme, whenever it was worked out anew.
    pub fn see_colors(&mut self, colors: Colors) {
        if self.colors.replace(colors) != Some(colors) {
            self.palette += 1;
        }
    }

    /// The time of the frame. The clock of a window stands still while a frame is drawn a second
    /// time; the one of a test harness goes on, so the time of the first pass counts.
    fn time(&mut self, now: Now) -> f64 {
        match self.frames.get(&now.window) {
            Some((frame, time)) if !now.is_first_pass && *frame == now.frame => *time,
            _ => {
                self.frames.insert(now.window, (now.frame, now.time));
                now.time
            }
        }
    }

    /// Where a value is on its way to `goal`, or nothing when it is there.
    fn step(
        &mut self,
        now: Now,
        (id, is_color): (Id, bool),
        goal: [f64; 4],
        transition: Transition,
        jumps: bool,
    ) -> Option<[f64; 4]> {
        let time = self.time(now);
        let rest = || Movement::at_rest(goal, transition, self.palette, now.frame);
        let entry = self
            .movements
            .entry((now.window, id, is_color))
            .or_insert_with(rest);
        entry.asked = now.frame;
        if jumps || (is_color && entry.palette != self.palette) {
            *entry = rest();
        } else if entry.ways.map(|way| way.target) != goal {
            let ms = (time - entry.began) * 1000.0;
            let mut goals = goal.into_iter();
            entry.ways = entry.ways.map(|way| {
                let state = transition_at(entry.transition, way, ms);
                MotionStart {
                    position: state.position,
                    target: goals.next().unwrap_or_default(),
                    speed: state.speed,
                }
            });
            entry.transition = transition;
            entry.began = time;
            entry.rests = false;
        }
        if entry.rests {
            return None;
        }
        let ms = (time - entry.began) * 1000.0;
        let states = entry.ways.map(|way| transition_at(entry.transition, way, ms));
        if states.iter().all(|state| state.settled) {
            *entry = rest();
            return None;
        }
        Some(states.map(|state| state.position))
    }

    /// How long a loop goes on, in seconds, and nothing when it rests. It asks for the next frame
    /// afterwards.
    fn since(&mut self, now: Now, id: Id) -> Option<f64> {
        if self.loops_rest {
            return None;
        }
        let time = self.time(now);
        let (began, asked) = self.loops.entry((now.window, id)).or_insert((time, now.frame));
        *asked = now.frame;
        self.requests_of_loops += 1;
        Some((time - *began).max(0.0))
    }

    /// Drops what this frame did not ask for, and what belongs to a window that is closed.
    pub fn forget(&mut self, ctx: &Context) {
        if ctx.will_discard() {
            // The frame is drawn once more, and that pass may ask for more.
            return;
        }
        let now = Now::of(ctx);
        let windows: Vec<ViewportId> = ctx.input(|input| input.raw.viewports.keys().copied().collect());
        let stays = |window: ViewportId, asked: u64| {
            if window == now.window {
                asked == now.frame
            } else {
                windows.contains(&window)
            }
        };
        self.movements
            .retain(|(window, ..), movement| stays(*window, movement.asked));
        self.loops
            .retain(|(window, _), (_, asked)| stays(*window, *asked));
        self.frames.retain(|window, (frame, _)| stays(*window, *frame));
    }
}
