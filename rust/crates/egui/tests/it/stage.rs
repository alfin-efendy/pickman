//! A window for the tests of a control. It has a mouse and a keyboard, and its clock goes on only when a
//! test lets it.

use core::cmp::Ordering;
use core::num::NonZeroUsize;
use core::time::Duration;
use std::sync::Arc;

use egui::accesskit::{Live, Node, NodeId, Role};
use egui::emath::TSTransform;
use egui::epaint::{ClippedShape, ColorMode, MarginF32, RectShape, TextShape};
use egui::{
    Color32, Context, CornerRadius, CursorIcon, Event, Galley, Id, Key, Modifiers, OutputCommand,
    PointerButton, Pos2, RawInput, Rect, SafeAreaInsets, Shape, Stroke, Ui, UiBuilder, Vec2, ViewportId,
    pos2, vec2,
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
    size: Vec2,
    /// What a notch or a status bar takes of the window.
    insets: MarginF32,
    shapes: Vec<ClippedShape>,
    nodes: Vec<(NodeId, Node)>,
    copied: Option<String>,
    cursor: CursorIcon,
    asks: bool,
    next: Duration,
}

/// A rectangle as it is seen: with the scale of what it stands in.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Seen {
    pub rect: Rect,
    /// As a screen draws it: never more than half of the shorter side.
    pub radius: f32,
    /// That of each corner, as it was asked for.
    pub corners: CornerRadius,
    pub fill: Color32,
    pub line: Stroke,
    /// Outside of this, nothing of it is seen.
    pub clip: Rect,
}

/// A text as it is seen.
#[derive(Clone, Debug)]
pub struct SeenText {
    pub text: String,
    pub is_cut: bool,
    pub rect: Rect,
    /// The piece of it that nothing cuts off. It has no size when nothing of it is seen.
    pub shown: Rect,
    pub color: Color32,
    pub galley: Arc<Galley>,
}

/// A line that is drawn open, such as the mark of a Checkbox.
#[derive(Clone, Debug)]
pub struct SeenLine {
    pub points: Vec<Pos2>,
    pub width: f32,
    pub color: Color32,
    /// Outside of this, nothing of it is seen.
    pub clip: Rect,
}

impl SeenLine {
    pub fn length(&self) -> f32 {
        let pieces = self.points.windows(2);
        pieces.map(|ends| ends[0].distance(ends[1])).sum()
    }
}

impl<'a> Stage<'a> {
    /// A window of 800 by 600 in the light theme.
    pub fn open(draw: impl FnMut(&mut Ui) + 'a) -> Self {
        Self::with(&light(), draw)
    }

    pub fn with(theme: &Theme, draw: impl FnMut(&mut Ui) + 'a) -> Self {
        let mut stage = Self::unseen(theme, |_| ());
        // They bring the fonts.
        stage.rest();
        stage.draw = Box::new(draw);
        stage.rest();
        stage
    }

    /// The same before anything is drawn: its first `frame` is the very first one of the application.
    pub fn unseen(theme: &Theme, draw: impl FnMut(&mut Ui) + 'a) -> Self {
        let ctx = Context::default();
        ctx.enable_accesskit();
        record_parts(&ctx);
        theme.apply(&ctx);
        Self {
            ctx,
            draw: Box::new(draw),
            now: 0.0,
            is_active: true,
            size: vec2(800.0, 600.0),
            insets: MarginF32::ZERO,
            shapes: Vec::new(),
            nodes: Vec::new(),
            copied: None,
            cursor: CursorIcon::default(),
            asks: false,
            next: Duration::MAX,
        }
    }

    /// Draws one frame, `ms` after the last one.
    pub fn frame(&mut self, ms: f64, events: Vec<Event>) {
        self.now += ms;
        let input = RawInput {
            time: Some(self.now / 1000.0),
            screen_rect: Some(Rect::from_min_size(Pos2::ZERO, self.size)),
            events,
            focused: self.is_active,
            safe_area_insets: Some(SafeAreaInsets(self.insets)),
            ..RawInput::default()
        };
        let draw = &mut self.draw;
        let mut output = self.ctx.run_ui(input, |ui| {
            ui.scope_builder(UiBuilder::new().max_rect(ROOM), |ui| draw(ui));
        });
        self.shapes = core::mem::take(&mut output.shapes);
        self.next = output.viewport_output[&ViewportId::ROOT].repaint_delay;
        self.asks = self.next == Duration::ZERO;
        self.cursor = output.platform_output.cursor_icon;
        for command in &output.platform_output.commands {
            if let OutputCommand::CopyText(text) = command {
                self.copied = Some(text.clone());
            }
        }
        let update = output.platform_output.accesskit_update.take();
        output.drop_without_applying_deltas();
        let nodes = update
            .unwrap_or_else(|| panic!("no tree for screen readers"))
            .nodes;
        self.nodes = nodes;
    }

    /// Makes the window as large as this.
    pub fn resize(&mut self, size: Vec2) {
        self.size(size);
        self.rest();
    }

    /// The same for the next frame, which is still to come.
    pub fn size(&mut self, size: Vec2) {
        self.size = size;
    }

    /// Something of the device covers the edges of the window.
    pub fn covers(&mut self, insets: MarginF32) {
        self.insets = insets;
        self.rest();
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

    /// Shift and Tab.
    pub fn tab_back(&mut self) {
        self.frame(0.0, vec![tab_back()]);
        self.rest();
    }

    /// How often egui may draw one frame.
    pub fn draws_at_most(&self, passes: usize) {
        let passes = NonZeroUsize::new(passes).unwrap_or_else(|| panic!("no pass at all"));
        self.ctx.options_mut(|options| options.max_passes = passes);
    }

    /// The theme changes, as when the user chooses another one.
    pub fn apply(&self, theme: &Theme) {
        theme.apply(&self.ctx);
    }

    /// The piece of a part that can be seen.
    pub fn seen(&self, name: &str) -> Option<Rect> {
        let mut parts = drawn(&self.ctx).parts.into_iter();
        parts.find(|part| part.name == name)?.seen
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
        let nodes = self.nodes(role);
        nodes
            .first()
            .unwrap_or_else(|| panic!("nothing is announced as {role:?}"))
    }

    /// Every node with this role, from the top left on.
    pub fn nodes(&self, role: Role) -> Vec<&Node> {
        let nodes = self.nodes.iter().map(|(_, node)| node);
        let mut nodes: Vec<_> = nodes.filter(|node| node.role() == role).collect();
        let place = |node: &Node| node.bounds().map_or([0.0; 2], |place| [place.y0, place.x0]);
        nodes.sort_by(|one, two| place(one).partial_cmp(&place(two)).unwrap_or(Ordering::Equal));
        nodes
    }

    /// What a screen reader gets for a part.
    #[track_caller]
    pub fn node_of(&self, name: &str) -> &Node {
        let id = self.id_of(name).accesskit_id();
        let mut nodes = self.nodes.iter();
        let node = nodes.find(|(node, _)| *node == id);
        &node.unwrap_or_else(|| panic!("{name} is not announced")).1
    }

    /// Every text with this role that a screen reader says by itself, in the order of the tree.
    pub fn live(&self, role: Role) -> Vec<(NodeId, String)> {
        let orders = self.nodes.iter().map(|(_, node)| node.children());
        let order: Vec<_> = orders.flatten().copied().collect();
        let nodes = self.nodes.iter().filter(|(_, node)| node.role() == role);
        let mut nodes: Vec<_> = nodes
            .map(|(id, node)| (*id, node.label().unwrap_or_default().to_owned()))
            .collect();
        nodes.sort_by_key(|(id, _)| {
            let place = order.iter().position(|child| child == id);
            place.unwrap_or_else(|| panic!("a text that stands nowhere in the tree"))
        });
        nodes
    }

    /// What a screen reader comes by from the first node to the last: the role and the name of each one that says
    /// something.
    pub fn read(&self) -> Vec<(Role, String)> {
        fn visit(nodes: &[(NodeId, Node)], id: NodeId, read: &mut Vec<(Role, String)>) {
            let Some((_, node)) = nodes.iter().find(|(other, _)| *other == id) else {
                return;
            };
            let name = node.label().or_else(|| node.value());
            if let Some(name) = name.filter(|_| node.role() != Role::TextRun) {
                read.push((node.role(), name.to_owned()));
            }
            for child in node.children() {
                visit(nodes, *child, read);
            }
        }
        let is_child = |id: &NodeId| self.nodes.iter().any(|(_, node)| node.children().contains(id));
        let mut read = Vec::new();
        for (root, _) in self.nodes.iter().filter(|(id, _)| !is_child(id)) {
            visit(&self.nodes, *root, &mut read);
        }
        read
    }

    /// What a screen reader has said by itself: the text of each live node, in the order of the tree.
    pub fn said(&self) -> Vec<(NodeId, String)> {
        let said = [Role::Status, Role::Alert].map(|role| self.live(role)).concat();
        let is_live = |id: &NodeId| {
            let mut nodes = self.nodes.iter();
            nodes.any(|(other, node)| other == id && node.live().is_some_and(|live| live != Live::Off))
        };
        said.into_iter().filter(|(id, _)| is_live(id)).collect()
    }

    pub fn has_node(&self, id: NodeId) -> bool {
        self.nodes.iter().any(|(node, _)| *node == id)
    }

    /// The id of a part in egui.
    #[track_caller]
    pub fn id_of(&self, name: &str) -> Id {
        let mut parts = drawn(&self.ctx).parts.into_iter();
        let part = parts.find(|part| part.name == name);
        part.unwrap_or_else(|| panic!("there is no part {name}")).id
    }

    /// The part that has the focus.
    pub fn focus(&self) -> Option<String> {
        let focused = self.focused()?;
        let mut parts = drawn(&self.ctx).parts.into_iter();
        let part = parts.find(|part| part.id == focused);
        Some(part.map_or_else(|| "something that is no part".to_owned(), |part| part.name))
    }

    /// What was copied last.
    pub fn copied(&self) -> Option<&str> {
        self.copied.as_deref()
    }

    /// How the pointer looks.
    pub fn cursor(&self) -> CursorIcon {
        self.cursor
    }

    /// Whether the last frame asks for no other one.
    pub fn is_at_rest(&self) -> bool {
        !self.asks
    }

    /// After how many milliseconds the last frame asks for another one, if it does.
    pub fn next_frame(&self) -> Option<f64> {
        (self.next < Duration::MAX).then_some(self.next.as_secs_f64() * 1000.0)
    }

    /// Every rectangle, in the order in which they are painted.
    pub fn rects(&self) -> Vec<Seen> {
        let rects = self.shapes.iter().filter_map(|clipped| match &clipped.shape {
            Shape::Rect(shape) => Some(seen(shape, clipped)),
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

    /// The first rectangle that is filled and stands here, such as that of a part.
    #[track_caller]
    pub fn fill_of(&self, place: Rect) -> Seen {
        let near = |rect: Rect| {
            let ends = [rect.min - place.min, rect.max - place.max];
            ends.iter().all(|way| way.length() <= 0.1)
        };
        let mut rects = self.rects().into_iter();
        rects
            .find(|seen| seen.fill != Color32::TRANSPARENT && near(seen.rect))
            .unwrap_or_else(|| panic!("nothing is filled at {place}"))
    }

    /// The first rectangle that is a line of this colour.
    pub fn line(&self, color: Color32) -> Option<Seen> {
        let mut rects = self.rects().into_iter();
        rects.find(|seen| seen.line.width > 0.0 && seen.line.color == color)
    }

    /// Every text, in the order in which they are painted.
    pub fn texts(&self) -> Vec<SeenText> {
        let texts = self.shapes.iter().filter_map(|clipped| match &clipped.shape {
            Shape::Text(shape) => {
                let transform = clipped.transform_after_tessellation;
                Some(seen_text(shape, transform, clipped.clip_rect))
            }
            _ => None,
        });
        texts.collect()
    }

    /// The same where a test goes over all of them, and has to have some.
    #[track_caller]
    pub fn some_texts(&self) -> Vec<SeenText> {
        let texts = self.texts();
        assert!(!texts.is_empty(), "no text is drawn");
        texts
    }

    #[track_caller]
    pub fn text(&self) -> SeenText {
        let texts = self.texts();
        assert_eq!(texts.len(), 1, "one text: {texts:?}");
        texts[0].clone()
    }

    /// Every open line, in the order in which they are painted.
    pub fn lines(&self) -> Vec<SeenLine> {
        let line = |clipped: &ClippedShape| {
            let transform = clipped.transform_after_tessellation;
            let (points, width, color) = match &clipped.shape {
                Shape::LineSegment { points, stroke } => (points.to_vec(), stroke.width, stroke.color),
                Shape::Path(path) if !path.closed => {
                    let ColorMode::Solid(color) = path.stroke.color else {
                        panic!("a line of one colour")
                    };
                    (path.points.clone(), path.stroke.width, color)
                }
                _ => return None,
            };
            Some(SeenLine {
                points: points.into_iter().map(|point| transform * point).collect(),
                width: width * transform.scaling,
                color,
                clip: clipped.clip_rect,
            })
        };
        self.shapes.iter().filter_map(line).collect()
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

/// Shift and Tab go down.
pub fn tab_back() -> Event {
    Event::Key {
        key: Key::Tab,
        physical_key: None,
        pressed: true,
        repeat: false,
        modifiers: Modifiers::SHIFT,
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

fn seen(shape: &RectShape, clipped: &ClippedShape) -> Seen {
    let transform = clipped.transform_after_tessellation;
    let half = shape.rect.width().min(shape.rect.height()) / 2.0;
    Seen {
        rect: transform * shape.rect,
        radius: f32::from(shape.corner_radius.nw).min(half) * transform.scaling,
        corners: shape.corner_radius,
        fill: shape.fill,
        line: shape.stroke,
        clip: clipped.clip_rect,
    }
}

fn seen_text(shape: &TextShape, transform: TSTransform, clip: Rect) -> SeenText {
    let rect = transform * Rect::from_min_size(shape.pos, shape.galley.size());
    SeenText {
        text: shape.galley.job.text.clone(),
        is_cut: shape.galley.elided,
        rect,
        shown: rect.intersect(clip),
        color: shape.fallback_color,
        galley: Arc::clone(&shape.galley),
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
