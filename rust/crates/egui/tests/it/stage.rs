//! A window for the tests of a control. It has a mouse and a keyboard, and its clock goes on only when a
//! test lets it.

use core::time::Duration;

use egui::accesskit::{Node, Role};
use egui::emath::TSTransform;
use egui::epaint::{ClippedShape, RectShape, TextShape};
use egui::{
    Color32, Context, Event, Id, Key, Modifiers, PointerButton, Pos2, RawInput, Rect, Shape, Stroke, Ui,
    UiBuilder, ViewportId, pos2, vec2,
};
use pickman_egui::shared::{drawn, record_parts};
use pickman_egui::{Mode, Theme};

/// Between two frames while time goes on, in milliseconds.
const FRAME: f64 = 16.0;

/// The light theme, whose colours are those of `Colors::LIGHT`.
pub fn light() -> Theme {
    Theme {
        mode: Mode::Light,
        ..Theme::default()
    }
}

/// Where a test draws, with room on every side.
const ROOM: Rect = Rect::from_min_max(pos2(100.0, 100.0), pos2(700.0, 500.0));

pub struct Stage<'a> {
    pub ctx: Context,
    draw: Box<dyn FnMut(&mut Ui) + 'a>,
    now: f64,
    is_active: bool,
    shapes: Vec<ClippedShape>,
    nodes: Vec<Node>,
    asks: bool,
}

/// A rectangle as it is seen: with the scale of what it stands in.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Seen {
    pub rect: Rect,
    /// As a screen draws it: never more than half of the shorter side.
    pub radius: f32,
    pub fill: Color32,
    pub line: Stroke,
}

/// A text as it is seen.
#[derive(Clone, Debug)]
pub struct SeenText {
    pub is_cut: bool,
    pub rect: Rect,
    pub color: Color32,
}

impl<'a> Stage<'a> {
    /// A window of 800 by 600 in the light theme.
    pub fn open(draw: impl FnMut(&mut Ui) + 'a) -> Self {
        Self::with(&light(), draw)
    }

    pub fn with(theme: &Theme, draw: impl FnMut(&mut Ui) + 'a) -> Self {
        let ctx = Context::default();
        ctx.enable_accesskit();
        record_parts(&ctx);
        theme.apply(&ctx);
        let mut stage = Self {
            ctx,
            draw: Box::new(|_| ()),
            now: 0.0,
            is_active: true,
            shapes: Vec::new(),
            nodes: Vec::new(),
            asks: false,
        };
        // They bring the fonts.
        stage.rest();
        stage.draw = Box::new(draw);
        stage.rest();
        stage
    }

    /// Draws one frame, `ms` after the last one.
    pub fn frame(&mut self, ms: f64, events: Vec<Event>) {
        self.now += ms;
        let input = RawInput {
            time: Some(self.now / 1000.0),
            screen_rect: Some(Rect::from_min_size(Pos2::ZERO, vec2(800.0, 600.0))),
            events,
            focused: self.is_active,
            ..RawInput::default()
        };
        let draw = &mut self.draw;
        let mut output = self.ctx.run_ui(input, |ui| {
            ui.scope_builder(UiBuilder::new().max_rect(ROOM), |ui| draw(ui));
        });
        self.shapes = core::mem::take(&mut output.shapes);
        self.asks = output.viewport_output[&ViewportId::ROOT].repaint_delay == Duration::ZERO;
        let update = output.platform_output.accesskit_update.take();
        output.drop_without_applying_deltas();
        let nodes = update
            .unwrap_or_else(|| panic!("no tree for screen readers"))
            .nodes;
        self.nodes = nodes.into_iter().map(|(_, node)| node).collect();
    }

    /// Draws what has changed, without any time.
    pub fn rest(&mut self) {
        for _ in 0..3 {
            self.frame(0.0, Vec::new());
        }
    }

    pub fn wait(&mut self, ms: f64) {
        let mut left = ms;
        while left > 0.0 {
            let step = left.min(FRAME);
            self.frame(step, Vec::new());
            left -= step;
        }
    }

    /// The user goes to another window, or comes back to this one.
    pub fn activate(&mut self, is_active: bool) {
        self.is_active = is_active;
        self.frame(0.0, vec![Event::WindowFocused(is_active)]);
        self.rest();
    }

    pub fn point(&mut self, at: Pos2) {
        self.frame(0.0, vec![Event::PointerMoved(at)]);
        self.frame(0.0, Vec::new());
    }

    pub fn press_down(&mut self, at: Pos2) {
        self.point(at);
        self.frame(0.0, vec![button(at, true)]);
    }

    pub fn let_go(&mut self, at: Pos2) {
        self.frame(0.0, vec![button(at, false)]);
    }

    pub fn click(&mut self, at: Pos2) {
        self.press_down(at);
        self.let_go(at);
        self.rest();
    }

    /// A key goes down, and up again in the next frame.
    pub fn key(&mut self, key: Key) {
        self.frame(0.0, vec![key_event(key, true, false)]);
        self.frame(0.0, vec![key_event(key, false, false)]);
        self.rest();
    }

    /// The part of this name, as a contract calls it.
    #[track_caller]
    pub fn part(&self, name: &str) -> Rect {
        self.maybe(name)
            .unwrap_or_else(|| panic!("there is no part {name}"))
    }

    pub fn maybe(&self, name: &str) -> Option<Rect> {
        let parts = drawn(&self.ctx).parts.into_iter();
        parts
            .filter(|part| part.name == name)
            .map(|part| part.rect)
            .next()
    }

    pub fn focused(&self) -> Option<Id> {
        self.ctx.memory(|memory| memory.focused())
    }

    /// The first node with this role that a screen reader gets.
    #[track_caller]
    pub fn node(&self, role: Role) -> &Node {
        let mut nodes = self.nodes.iter();
        nodes
            .find(|node| node.role() == role)
            .unwrap_or_else(|| panic!("nothing is announced as {role:?}"))
    }

    /// Whether the last frame asks for no other one.
    pub fn is_at_rest(&self) -> bool {
        !self.asks
    }

    /// Every rectangle, in the order in which they are painted.
    pub fn rects(&self) -> Vec<Seen> {
        let rects = self.shapes.iter().filter_map(|clipped| match &clipped.shape {
            Shape::Rect(shape) => Some(seen(shape, clipped.transform_after_tessellation)),
            _ => None,
        });
        rects.collect()
    }

    /// The first rectangle that is filled.
    #[track_caller]
    pub fn fill(&self) -> Seen {
        let mut rects = self.rects().into_iter();
        rects
            .find(|seen| seen.fill != Color32::TRANSPARENT)
            .unwrap_or_else(|| panic!("nothing is filled"))
    }

    /// The first rectangle that is a line of this colour.
    pub fn line(&self, color: Color32) -> Option<Seen> {
        let mut rects = self.rects().into_iter();
        rects.find(|seen| seen.line.width > 0.0 && seen.line.color == color)
    }

    /// Every text, in the order in which they are painted.
    pub fn texts(&self) -> Vec<SeenText> {
        let texts = self.shapes.iter().filter_map(|clipped| match &clipped.shape {
            Shape::Text(shape) => Some(seen_text(shape, clipped.transform_after_tessellation)),
            _ => None,
        });
        texts.collect()
    }

    #[track_caller]
    pub fn text(&self) -> SeenText {
        let texts = self.texts();
        assert_eq!(texts.len(), 1, "one text: {texts:?}");
        texts[0].clone()
    }

    /// The lines from left to right that are drawn, such as the one under a text.
    pub fn underlines(&self) -> Vec<Rect> {
        let line = |clipped: &ClippedShape| match &clipped.shape {
            Shape::LineSegment { points, stroke } if points[0].y == points[1].y => {
                Some(Rect::from_two_pos(points[0], points[1]).expand2(vec2(0.0, stroke.width / 2.0)))
            }
            _ => None,
        };
        self.shapes.iter().filter_map(line).collect()
    }

    /// How far the middle of the line of a Spinner is from the middle of the Spinner.
    #[track_caller]
    pub fn ring_radius(&self) -> f32 {
        let mut arcs = self.shapes.iter().filter_map(|clipped| match &clipped.shape {
            Shape::Path(path) => Some(Rect::from_points(&path.points)),
            _ => None,
        });
        // The first one is three quarters of the ring.
        let ring = arcs.next().unwrap_or_else(|| panic!("there is no ring"));
        ring.width().max(ring.height()) / 2.0
    }

    /// Every picture, such as that of an icon, with its colour.
    pub fn pictures(&self) -> Vec<(Rect, Color32)> {
        let meshes = self.shapes.iter().filter_map(|clipped| match &clipped.shape {
            Shape::Mesh(mesh) => Some((
                clipped.transform_after_tessellation * mesh.calc_bounds(),
                mesh.vertices[0].color,
            )),
            _ => None,
        });
        meshes.collect()
    }
}

pub fn button(at: Pos2, pressed: bool) -> Event {
    Event::PointerButton {
        pos: at,
        button: PointerButton::Primary,
        pressed,
        modifiers: Modifiers::NONE,
    }
}

pub fn key_event(key: Key, pressed: bool, repeat: bool) -> Event {
    Event::Key {
        key,
        physical_key: None,
        pressed,
        repeat,
        modifiers: Modifiers::NONE,
    }
}

fn seen(shape: &RectShape, transform: TSTransform) -> Seen {
    let half = shape.rect.width().min(shape.rect.height()) / 2.0;
    Seen {
        rect: transform * shape.rect,
        radius: f32::from(shape.corner_radius.nw).min(half) * transform.scaling,
        fill: shape.fill,
        line: shape.stroke,
    }
}

fn seen_text(shape: &TextShape, transform: TSTransform) -> SeenText {
    SeenText {
        is_cut: shape.galley.elided,
        rect: transform * Rect::from_min_size(shape.pos, shape.galley.size()),
        color: shape.fallback_color,
    }
}

#[track_caller]
pub fn assert_near(got: f32, wanted: f32, tolerance: f32) {
    assert!((got - wanted).abs() <= tolerance, "{got} against {wanted}");
}

#[track_caller]
pub fn assert_same_place(got: Rect, wanted: Rect) {
    let sides = |rect: Rect| [rect.left(), rect.top(), rect.right(), rect.bottom()];
    let pairs = sides(got).into_iter().zip(sides(wanted));
    let is_same = pairs
        .into_iter()
        .all(|(got, wanted)| (got - wanted).abs() <= 0.01);
    assert!(is_same, "{got} against {wanted}");
}
