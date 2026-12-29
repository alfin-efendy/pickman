//! The window of a case, with a clock that only the runner sets on. It draws one frame at a time and
//! listens for what is announced meanwhile.

use core::mem;
use core::time::Duration;
use std::collections::BTreeMap;
use std::sync::mpsc::{Receiver, channel};

use eframe::egui::accesskit::NodeId;
use eframe::egui::{self, Color32, Event, Id, Rect, Ui, UiBuilder, Vec2, ViewportId, vec2};
use egui_kittest::{Harness, HarnessBuilder};
use pickman_egui::shared::{Part, drawn, record_parts};
use pickman_egui::theme::{requests_of_loops, rest_loops};
use pickman_egui::{Mode, MotionPreference, Theme};
use pickman_gallery::options::{Emit, Options};
use serde_json::{Value as Json, json};

use super::Fault;
use super::access;
use super::contract::json_of;

/// The time between two frames while time goes on, in milliseconds. The harness itself would let 250
/// go by, and nobody could see the state after 50.
pub const FRAME: f64 = 16.0;

/// How long something may move before it counts as a loop that does not say so.
const LONGEST: f64 = 10_000.0;

/// A request for a frame after up to so many milliseconds counts as moving, a later one is a timer.
const SOON: u128 = 100;

/// How a case or an example wants its window.
pub struct Setting {
    /// In pixels.
    pub size: Vec2,
    /// The zoom factor of egui.
    pub text_scale: f32,
    pub motion: MotionPreference,
    pub mode: Mode,
    /// Whether every loop stands at its start.
    pub loops_rest: bool,
    /// Whether the page scrolls to a part that a step needs. A case has a window that shows all of it.
    pub page_scrolls: bool,
}

impl Default for Setting {
    fn default() -> Self {
        Self {
            // That of a desktop.
            size: vec2(1200.0, 800.0),
            text_scale: 1.0,
            motion: MotionPreference::System,
            mode: Mode::Light,
            loops_rest: false,
            page_scrolls: false,
        }
    }
}

/// Draws a component or an example in every frame.
type Draw = dyn FnMut(&mut Ui, &mut Options, &mut Emit<'_>);

/// An application with nothing but the component, in the middle of its window.
pub struct Scene {
    mount: Box<Draw>,
    pub options: Options,
    /// The room that stays free on every side of the window.
    pub margin: Vec2,
    /// How far the page is scrolled, if it scrolls.
    scrolled: Option<f32>,
    /// Every event since the start, as a contract writes it: the name, and the value if it has one.
    pub events: Vec<Json>,
    is_open: bool,
    /// What stands around the component. Nothing outside it belongs to the component.
    pub around: Option<Id>,
    /// How large the component was in the last frame.
    pub size: Vec2,
}

impl Scene {
    pub fn new(mount: impl FnMut(&mut Ui, &mut Options, &mut Emit<'_>) + 'static, options: Options) -> Self {
        Self {
            mount: Box::new(mount),
            options,
            margin: Vec2::ZERO,
            scrolled: None,
            events: Vec::new(),
            is_open: false,
            around: None,
            size: Vec2::INFINITY,
        }
    }

    fn draw(&mut self, ui: &mut Ui) {
        self.around = Some(ui.unique_id());
        if !self.is_open {
            return;
        }
        // In the middle, a panel has room on every side.
        let window = ui.ctx().content_rect().shrink2(self.margin);
        let mut start = (window.center() - self.size / 2.0).max(window.min);
        start.y -= self.scrolled.unwrap_or_default();
        let place = UiBuilder::new().max_rect(Rect::from_min_max(start, window.max));
        let mut emit = |name: &str, value: Option<_>| {
            self.events.push(match value {
                Some(value) => json!([name, json_of(&value)]),
                None => json!([name]),
            });
        };
        let scope = ui.scope_builder(place, |ui| (self.mount)(ui, &mut self.options, &mut emit));
        self.size = scope.response.rect.size();
    }
}

/// The window with the scene in it.
pub type Window = Harness<'static, Scene>;

pub struct Stage {
    pub window: Window,
    /// The time of the last frame, in milliseconds.
    now: f64,
    text_scale: f32,
    /// After what time the last frame has asked for another one, each time that it did.
    requests: Receiver<Duration>,
    /// When the timers of the last frame end, in milliseconds.
    timers: Vec<f64>,
    /// When a frame was asked for that has not come yet. Unlike a timer, one that was asked for once stays.
    later: Vec<f64>,
    /// The delays of what moved in the last frame.
    moved: Vec<Duration>,
    /// Whether anything moved in the last frame.
    pub asks: bool,
    /// The same without the loops.
    moves: bool,
    /// The text of everything that is announced by itself.
    live: BTreeMap<NodeId, String>,
    /// What was announced by itself, in order.
    pub announced: Vec<String>,
}

impl Stage {
    /// Opens a window and draws the component in it for the first time.
    pub fn open(scene: Scene, setting: &Setting) -> Self {
        Self::open_with(scene, setting, |harness| harness)
    }

    /// The same in a harness that `prepare` has changed.
    pub fn open_with(
        scene: Scene,
        setting: &Setting,
        prepare: impl FnOnce(HarnessBuilder<Scene>) -> HarnessBuilder<Scene>,
    ) -> Self {
        let text_scale = setting.text_scale;
        let loops_rest = setting.loops_rest;
        let mut scene = scene;
        scene.scrolled = setting.page_scrolls.then_some(0.0);
        let theme = Theme {
            mode: setting.mode,
            motion: setting.motion,
            ..Theme::default()
        };
        let (tell, requests) = channel();
        // The first frames bring the fonts. They pass before the component is there, so that its time
        // begins with the case.
        let harness = Harness::builder()
            .with_size(setting.size / text_scale)
            // What the kit does not draw itself, such as a bar to scroll with, follows the mode too.
            .with_theme(match setting.mode {
                Mode::Dark => egui::Theme::Dark,
                Mode::Light | Mode::System => egui::Theme::Light,
            })
            .with_step_dt((FRAME / 1000.0) as f32)
            .with_context_setup(move |ctx| {
                ctx.set_zoom_factor(text_scale);
                theme.apply(ctx);
                // The harness lays a frame of egui behind the component, which no application has there.
                ctx.all_styles_mut(|style| style.visuals.panel_fill = Color32::TRANSPARENT);
                record_parts(ctx);
                if loops_rest {
                    rest_loops(ctx);
                }
                ctx.set_repaint_observer(move |request| {
                    // It fails only when the stage has gone, and then nobody asks.
                    let _ = tell.send(request.delay);
                });
            });
        let window = prepare(harness).build_ui_state(|ui, scene: &mut Scene| scene.draw(ui), scene);
        let mut stage = Self {
            now: window.ctx.input(|input| input.time) * 1000.0,
            window,
            text_scale,
            requests,
            timers: Vec::new(),
            later: Vec::new(),
            moved: Vec::new(),
            asks: false,
            moves: false,
            live: BTreeMap::new(),
            announced: Vec::new(),
        };
        stage.scene_mut().is_open = true;
        stage.draw();
        // What stands there at the start was there before the user came.
        stage.announced.clear();
        stage
    }

    pub fn scene(&self) -> &Scene {
        self.window.state()
    }

    pub fn scene_mut(&mut self) -> &mut Scene {
        self.window.state_mut()
    }

    /// Draws one frame, `ms` after the last one.
    pub fn frame(&mut self, ms: f64, events: Vec<Event>) {
        self.now += ms;
        let input = self.window.input_mut();
        input.time = Some(self.now / 1000.0);
        input.events = events;
        let of_loops = requests_of_loops(&self.window.ctx);
        self.requests.try_iter().for_each(drop);
        self.window.step();
        let movements = self.movements();
        self.asks = movements > 0;
        self.moves = movements > requests_of_loops(&self.window.ctx) - of_loops;
        self.listen();
    }

    /// How many requests of the last frame are movement. A timer is known by its end, so it stays one
    /// also when less than `SOON` is left of it. What moved and asks for the same delay again still
    /// moves, whatever ends then: a timer has less left with every frame.
    fn movements(&mut self) -> u64 {
        let mut known = mem::take(&mut self.timers);
        let moved = mem::take(&mut self.moved);
        let now = self.now;
        self.later.retain(|end| *end > now);
        for delay in self.requests.try_iter() {
            let end = self.now + delay.as_secs_f64() * 1000.0;
            let is_it = |timer: &f64| !delay.is_zero() && (timer - end).abs() < 1.0;
            if delay.as_millis() > SOON {
                self.timers.push(end);
                if self.later.iter().all(|known| (known - end).abs() >= 1.0) {
                    self.later.push(end);
                }
                continue;
            }
            let timer = known.iter().position(is_it);
            self.timers.extend(timer.map(|at| known.swap_remove(at)));
            if timer.is_none() || moved.contains(&delay) {
                self.moved.push(delay);
            }
        }
        self.moved.len() as u64
    }

    /// Draws what has changed, without any time. A panel is there only after the frame that asked for
    /// it, so this takes a few.
    pub fn draw(&mut self) {
        for _ in 0..3 {
            self.frame(0.0, Vec::new());
        }
    }

    /// Lets time go on, also while nothing moves.
    pub fn wait(&mut self, ms: f64) {
        let mut left = ms;
        while left > 0.0 {
            let step = left.min(FRAME);
            self.frame(step, Vec::new());
            left -= step;
        }
        self.draw();
    }

    /// Lets all motion end. A loop of the kit goes on for ever, and does not count.
    pub fn settle(&mut self) -> Result<(), Fault> {
        self.while_moving(|_| false)
    }

    /// How long it is until the next frame that was asked for at a later time, in milliseconds.
    pub fn next(&self) -> Option<f64> {
        let next = self.later.iter().copied().min_by(f64::total_cmp);
        next.map(|end| end - self.now)
    }

    /// Whether egui itself draws no frame any more.
    pub fn is_at_rest(&self) -> bool {
        self.window.output().viewport_output[&ViewportId::ROOT].repaint_delay == Duration::MAX
    }

    /// The piece of a part that can be seen, in points. Time goes on until then, but only while
    /// something moves: a panel that has just opened may still be without any opacity.
    pub fn reach(&mut self, name: &str) -> Result<Rect, Fault> {
        let seen = |stage: &Self| stage.part(name).and_then(|part| part.seen);
        self.while_moving(|stage| seen(stage).is_some())?;
        if seen(self).is_none() {
            self.scroll_to(name);
        }
        seen(self).ok_or_else(|| format!("there is no part {name} to be seen"))
    }

    /// Brings a part of a page that scrolls into the middle of the window, or as near as the page lets it.
    fn scroll_to(&mut self, name: &str) {
        let window = self.window.ctx.content_rect();
        let part = self.part(name);
        let scene = self.scene_mut();
        if let (Some(part), Some(scrolled)) = (part, &mut scene.scrolled) {
            let hidden = (scene.size.y - window.height()).max(0.0);
            *scrolled = (*scrolled + part.rect.center().y - window.center().y).clamp(0.0, hidden);
            self.draw();
        }
    }

    fn while_moving(&mut self, is_enough: impl Fn(&Self) -> bool) -> Result<(), Fault> {
        let end = self.now + LONGEST;
        while !is_enough(self) {
            if !self.moves {
                // A movement that ends may begin the next one.
                self.draw();
                if !self.moves {
                    return Ok(());
                }
            }
            if self.now >= end {
                return Err("something still moves after 10 s. A loop goes through `looping`".into());
            }
            self.frame(FRAME, Vec::new());
        }
        Ok(())
    }

    /// The part of this name in the last frame. When there are several, one that can be seen counts.
    pub fn part(&self, name: &str) -> Option<Part> {
        let parts = drawn(&self.window.ctx).parts.into_iter();
        parts
            .filter(|part| part.name == name)
            .min_by_key(|part| part.seen.is_none())
    }

    /// Draws the window without the component, until nothing moves any more.
    pub fn take_away(&mut self) -> Result<(), Fault> {
        self.scene_mut().is_open = false;
        self.draw();
        self.settle()
    }

    /// What has the keyboard focus.
    pub fn focused(&self) -> Option<Id> {
        self.window.ctx.memory(|memory| memory.focused())
    }

    /// Where a part is in the window, in pixels.
    pub fn place(&self, part: &Part) -> Rect {
        part.rect * self.text_scale
    }

    /// A control without a name reaches nobody who cannot see it. The harness looks for one only while
    /// it runs by itself.
    pub fn check_names(&self) -> Result<(), Fault> {
        match self.window.unnamed_widgets().first() {
            Some(control) => Err(format!("a control has no name: {control}")),
            None => Ok(()),
        }
    }

    fn listen(&mut self) {
        let live = access::live(&self.window);
        for (id, text) in &live {
            if self.live.get(id) != Some(text) {
                self.announced.push(text.clone());
            }
        }
        self.live = live.into_iter().collect();
    }
}
