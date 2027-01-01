//! The base of every panel that floats over the page: its place, its layer, how it comes and leaves, the focus, and
//! what closes it. What is special about one kind comes from the component.

mod stack;
mod until;
mod view;
mod walk;

use core::time::Duration;

use egui::accesskit::Role;
use egui::emath::{GuiRounding as _, TSTransform};
use egui::epaint::ClippedShape;
use egui::scroll_area::{self, ScrollArea};
use egui::style::{FadeOut, ScrollFadeStyle, ScrollStyle};
use egui::{
    Align as Along, Context, Event, FocusDirection, HighlightState, Id, Key, LayerId, Layout, Pos2, Rect,
    Sense, Shape, Ui, UiBuilder, Vec2, pos2, vec2,
};
use pickman_behavior::placement::{Align, PanelSize, Place, Placed, Side, grows_from, place_panel_on_screen};
use pickman_behavior::presence::{Passage, Presence, PresenceStage};
use pickman_behavior::spring::Transition;
use pickman_tokens::{BoxShadow, Color, Colors, Cubic};

use super::drawn_late::in_tab_order;
use super::exchange::fade;
use super::focus::focused_by_press;
use super::kept::{keep, kept};
use super::look::{Movement, Reduced};
use super::part::{hide_parts, marked, part};
use super::press::end_presses_beside;
use super::surface::Surface;
use super::trigger_scope::Trigger;
use crate::theme::{Theme, frame_time, soft_shadow};

use stack::{Left, Open, each_shape, in_window, set_area};
use until::draw_until;
use view::Followed;

pub use stack::{PanelClose, PanelKind, PanelStack, StackedPanel, panel_stack};
pub(super) use stack::{is_leaving, remembered_panels, triggers_to};

/// Sizes and places that differ less are the same.
const NEAR: f32 = 0.01;

/// What a component says of its panel, in every frame.
#[derive(Clone, Copy, Debug)]
pub struct PanelOptions<'a> {
    pub is_open: bool,
    pub kind: PanelKind,
    /// Whether the rest of the page takes no input. The panel only says so in the stack.
    pub is_modal: bool,
    pub role: Role,
    /// For screen readers.
    pub name: &'a str,
    /// The node for screen readers that the panel stands in, such as the `unique_id` of the `Ui` around it.
    pub around: Id,
    /// What `TriggerScope::show` gave in this frame. When it is gone, the panel stays where it stood.
    pub trigger: Option<Trigger>,
    pub side: Side,
    pub align: Align,
    pub focus: PanelFocus,
    /// Whether a press on the trigger opens it and closes it. A Tooltip does not take one so.
    pub toggles: bool,
    /// Whether it stays open whatever the user does, as an Alert Dialog behind a press beside it. The component hears
    /// of that all the same, and no other panel does. A component that does not know it beforehand leaves this out
    /// and calls `panel` with `is_open` again: then the stack holds it again from there on.
    pub stays_open: bool,
    /// Whether Tab closes it when that leads out of it.
    pub closes_with_tab: bool,
    pub look: PanelLook,
    pub motion: PanelMotion,
}

/// Where the focus goes when a panel opens. When it closes, the trigger gets it back.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum PanelFocus {
    /// It stays where it is, as with a Tooltip.
    Stays,
    /// To the first control in the panel, or to the panel itself when there is none.
    FirstControl,
    /// To this control in the panel. When it is not there, as with `FirstControl`.
    On(Id),
}

/// From the look of the component.
#[derive(Clone, Copy, Debug)]
pub struct PanelLook {
    pub fill: Color,
    pub line: Color,
    pub line_width: f32,
    pub shadow: BoxShadow,
    pub radius: f32,
    pub padding: Vec2,
    pub max_width: f32,
    /// Between the panel and its trigger.
    pub offset: f32,
    /// Between the panel and every edge of the window.
    pub edge_distance: f32,
}

/// How a panel comes and how it leaves.
#[derive(Clone, Copy, Debug)]
pub struct PanelMotion {
    pub opens: PanelMovements,
    pub closes: PanelMovements,
}

/// What does not move stays as it is.
#[derive(Clone, Copy, Debug, Default)]
pub struct PanelMovements {
    pub opacity: Option<&'static Movement>,
    /// It grows from the point that faces its trigger.
    pub scale: Option<&'static Movement>,
    /// Away from its trigger.
    pub travel: Option<&'static Movement>,
}

/// What came of a panel in this frame.
#[derive(Clone, Debug)]
pub struct PanelAnswer<R> {
    /// What the user has done with it, in that order. It is up to the component to take over whether it is open now.
    pub changes: Vec<PanelChange>,
    /// How the user has closed it, when it was open before and is not behind the last change.
    pub closes: Option<PanelClose>,
    /// What `draw` gave. None while the panel is not open.
    pub inner: Option<R>,
}

/// The user has opened a panel or closed it.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum PanelChange {
    /// By a press on its trigger, where that `toggles` it.
    Opens,
    Closes(PanelClose),
}

/// What is known of a panel from frame to frame.
#[derive(Clone)]
pub(super) struct PanelState {
    layer: LayerId,
    presence: Presence<3>,
    is_open: bool,
    /// Whether its content was drawn once more after the application had closed it.
    was_last: bool,
    /// The last pass that has drawn it open.
    pass: u64,
    turn: u64,
    stand: Stand,
    /// As wide as it is seen, and as high as all of its content. None before that was drawn.
    size: Option<Vec2>,
    /// How it was drawn last. One that leaves is no more than that, so nobody can press or hear it.
    picture: Picture,
    /// Whether this pass paints it.
    is_painted: bool,
    /// While it is open and no frame has shown it yet.
    unseen: Option<Unseen>,
    has_controls: bool,
    /// While the focus still has to move into it.
    claim: Option<Claim>,
    /// Whether the focus was in it, or in a panel that was opened from inside it.
    had_focus: bool,
    followed: Option<Followed>,
    /// Under which id egui keeps how far it is scrolled, and how fast it goes on.
    scrolls: Option<Id>,
}

/// How a panel was leaving when it was opened again, including its size and anchor. None when it was gone.
/// Only a panel without an `Unseen` is saved here.
#[derive(Clone)]
struct Unseen(Option<Box<PanelState>>);

/// A panel that opens takes the focus. In this same frame the application may give it to a control of its own, or a
/// panel inside this one may have taken it, and then it stays there.
#[derive(Clone, Copy)]
struct Claim {
    /// What had the focus before the frame.
    before: Option<Id>,
    /// What this panel has given it to, when egui draws the frame once more.
    given: Option<Id>,
}

#[derive(Clone)]
struct Picture {
    place: Rect,
    shapes: Vec<ClippedShape>,
    colors: Option<Colors>,
}

/// Where a panel belongs.
#[derive(Clone, Copy)]
struct Stand {
    trigger: Place,
    side: Side,
    align: Align,
    offset: f32,
    edge_distance: f32,
    passages: [Passage; 3],
    /// Those that are at their ends at once under reduced motion.
    jumps: [bool; 3],
}

/// Draws a panel over the page while it is open, and lets it leave when it is not. A component calls it in every
/// frame, right behind its trigger, because the order of Tab is the order of the calls.
///
/// One that is open from the first call on stands there at once, takes no focus and tells nothing. So does one whose
/// component was not called in the last frame, such as that of a page that comes back. Where egui draws only one pass and
/// its place hangs on its size, it is seen one frame later.
///
/// When the component is no longer called at all, the panel leaves too, and gives the focus to nobody.
pub fn panel<R>(
    ctx: &Context,
    id: Id,
    options: &PanelOptions<'_>,
    draw: impl FnOnce(&mut Ui) -> R,
) -> PanelAnswer<R> {
    let layer = LayerId::new(options.kind.order(), id);
    let is_new = is_new(ctx, id);
    let (mut known, told, has_inner) = in_window(ctx, |window| {
        let pass = ctx.cumulative_pass_nr();
        if window.pass.is_some_and(|last| last != pass) {
            window.begin(ctx);
        }
        window.pass = Some(pass);
        if options.is_open {
            window.stays(ctx, id);
        }
        let told = window.told(id, options);
        (window.panels.remove(&id), told, window.has_inner(layer))
    });
    let is_shown = options.is_open || options.ends_open(&told.changes);
    // The application has closed it. Its content is drawn once more, because a panel in it would not learn of that.
    let is_last = match &mut known {
        Some(state) if state.is_open && !is_shown && has_inner && !state.was_last => {
            state.was_last = true;
            // Nobody sees this pass. Where egui draws only one, it leaves a frame later.
            ctx.request_discard("a panel leaves with another one in it");
            ctx.request_repaint();
            true
        }
        _ => false,
    };
    let stand = Stand::of(options, known.as_ref());
    let mut open = Open {
        layer,
        kind: options.kind,
        is_modal: options.is_modal,
        trigger: options.trigger,
        toggles: options.toggles,
        takes_focus: options.takes_focus(),
        turn: 0,
        rises: false,
        stays_open: options.stays_open,
        left: None,
    };
    let known = known.map(|mut state| {
        if state.is_open && !options.is_open && !is_last {
            give_focus_back(ctx, options, &state);
            state.is_open = false;
        }
        if !is_shown && !is_last {
            state.go_on_if_unseen();
            state.stand = stand.unwrap_or(state.stand);
        }
        state
    });
    let (Some(stand), true) = (stand, is_shown || is_last) else {
        if !told.changes.is_empty()
            && options.takes_focus()
            && ctx.memory(|memory| memory.focused().is_none())
        {
            // It was open for a moment, and nobody has seen it.
            focus_trigger(ctx, options);
        }
        in_window(ctx, |window| {
            window.now_closed.push(open);
            window.panels.extend(known.map(|state| (id, state)));
        });
        return PanelAnswer {
            changes: told.changes,
            closes: None,
            inner: None,
        };
    };

    let mut state = known.unwrap_or_else(|| PanelState::new(layer, stand));
    // Also when the user has closed it and opened it again.
    let is_opened = told.changes.contains(&PanelChange::Opens);
    open.rises = !state.is_open || is_opened;
    let is_there_already = open.rises && is_new && !is_opened;
    if open.rises {
        if !state.is_open && state.unseen.is_none() {
            let is_leaving = state.presence.stage() != PresenceStage::Gone;
            let before = is_leaving.then(|| Box::new(state.clone()));
            state.unseen = Some(Unseen(before));
        }
        state.is_open = true;
        state.was_last = false;
        state.claim = (options.takes_focus() && !is_there_already).then(|| Claim::new(ctx));
        state.turn = in_window(ctx, |window| {
            window.gives_back = None;
            told.turn.unwrap_or_else(|| {
                window.turns += 1;
                window.turns
            })
        });
    }
    state.stand = stand;
    open.turn = state.turn;
    if state.step(ctx, true, is_there_already) == PresenceStage::Entering {
        ctx.request_repaint();
    }
    state.pass = ctx.cumulative_pass_nr();
    let end = if is_last {
        Some(0)
    } else {
        told.end.filter(|_| options.is_open)
    };
    let until = in_window(ctx, |window| {
        window.now.push(open);
        window.enters(layer, end)
    });
    if open.rises {
        // egui paints new layers in the order in which it hears of them, and one that stands in this one comes sooner.
        set_area(ctx, layer, state.picture.place, false);
    }

    let before = marked(ctx);
    let inner = draw_until(ctx, until, || state.draw(ctx, id, options, draw));
    state.finish(ctx, before);
    if is_last && state.unseen.is_some() {
        state.hide(ctx, false);
    }
    // A panel in it may have turned out to be open still. Then a dismissal was meant for that one.
    let mut changes = in_window(ctx, |window| {
        window.left(layer);
        window.told(id, options).changes
    });
    let ends_open = options.ends_open(&changes);
    let by_tab = ends_open.then(|| state.move_focus(ctx, id, options)).flatten();
    changes.extend(by_tab.map(PanelChange::Closes));
    if !options.ends_open(&changes) {
        // Only the next call can tell us whether the application accepted the close. Make it in this frame:
        // egui works out what the next press hits before it calls the application again.
        if !is_last {
            ctx.request_discard("the application may keep the panel open");
        }
        // From now on the pointer goes through it.
        set_area(ctx, layer, state.picture.place, false);
        let left = Left {
            had_focus: options.takes_focus() && state.has_focus(ctx),
        };
        in_window(ctx, |window| window.leaves(id, left));
    }
    let closes = changes.last().and_then(|last| match last {
        PanelChange::Closes(how) if options.is_open => Some(*how),
        _ => None,
    });
    in_window(ctx, |window| window.panels.insert(id, state));
    PanelAnswer {
        changes,
        closes,
        inner: (!is_last).then_some(inner),
    }
}

/// Whether the last frame has not called this panel, neither open nor closed. Each pass of a frame asks anew.
fn is_new(ctx: &Context, id: Id) -> bool {
    #[derive(Clone, Copy)]
    struct Called {
        frame: u64,
        was_there: bool,
    }

    let frame = ctx.cumulative_frame_nr();
    let last = kept::<Called>(ctx, id);
    let was_there = last.is_some_and(|last| last.frame < frame || last.was_there);
    keep(ctx, id, Called { frame, was_there });
    !was_there
}

impl PanelOptions<'_> {
    fn takes_focus(&self) -> bool {
        self.focus != PanelFocus::Stays
    }

    /// Whether it is open behind these changes.
    fn ends_open(&self, changes: &[PanelChange]) -> bool {
        match changes.last() {
            Some(PanelChange::Closes(_)) => self.stays_open,
            Some(PanelChange::Opens) => true,
            None => self.is_open,
        }
    }
}

impl Claim {
    fn new(ctx: &Context) -> Self {
        let before = ctx.memory(|memory| {
            let focused = memory.focused();
            focused.filter(|focused| memory.had_focus_last_frame(*focused))
        });
        Self { before, given: None }
    }

    fn holds(&self, ctx: &Context, options: &PanelOptions<'_>) -> bool {
        let Some(focused) = ctx.memory(|memory| memory.focused()) else {
            return true;
        };
        let trigger = options.trigger.and_then(|trigger| trigger.control);
        let by_key = ctx.memory(|memory| memory.focused_via()) != Some(FocusDirection::None);
        let given_back = in_window(ctx, |window| window.given_back);
        [self.before, self.given, trigger, given_back].contains(&Some(focused))
            || by_key
            || focused_by_press(ctx, focused)
    }
}

impl Stand {
    /// None as long as nobody knows where the trigger stands.
    fn of(options: &PanelOptions<'_>, known: Option<&PanelState>) -> Option<Self> {
        let trigger = options.trigger.map(|trigger| place_of(trigger.place));
        let trigger = trigger.or(known.map(|state| state.stand.trigger))?;
        let PanelMotion { opens, closes } = options.motion;
        let ways = [
            (1.0, opens.opacity, closes.opacity),
            (1.0, opens.scale, closes.scale),
            (0.0, opens.travel, closes.travel),
        ];
        Some(Self {
            trigger,
            side: options.side,
            align: options.align,
            offset: options.look.offset,
            edge_distance: options.look.edge_distance,
            passages: ways.map(|(at_rest, opens, closes)| passage(at_rest, opens, closes)),
            jumps: ways.map(|(_, opens, closes)| {
                let mut both = [opens, closes].into_iter().flatten();
                both.any(|movement| movement.reduced == Reduced::Jump)
            }),
        })
    }

    fn place(&self, ctx: &Context, size: Vec2) -> Placed {
        let size = PanelSize {
            width: size.x,
            height: size.y,
            offset: self.offset,
            edge_distance: self.edge_distance,
        };
        // The first one leaves out what a notch or a status bar covers.
        let (window, screen) = (place_of(ctx.content_rect()), place_of(ctx.viewport_rect()));
        place_panel_on_screen(self.trigger, size, window, screen, self.side, self.align)
    }
}

/// How one property goes. `at_rest` is what it is when nothing moves.
fn passage(at_rest: f64, opens: Option<&'static Movement>, closes: Option<&'static Movement>) -> Passage {
    let at_once = Transition::Timed {
        duration: Duration::ZERO,
        curve: Cubic::new(0.0, 0.0, 1.0, 1.0),
    };
    let end = |movement: Option<&Movement>, end: fn(&Movement) -> Option<f32>| {
        movement.and_then(end).map_or(at_rest, f64::from)
    };
    Passage {
        from: end(opens, |movement| movement.from),
        at_rest,
        to: end(closes, |movement| movement.to),
        enters: opens.map_or(at_once, Movement::transition),
        leaves: closes.map_or(at_once, Movement::transition),
    }
}

impl PanelState {
    fn new(layer: LayerId, stand: Stand) -> Self {
        Self {
            layer,
            presence: Presence::default(),
            is_open: false,
            was_last: false,
            pass: 0,
            turn: 0,
            stand,
            size: None,
            picture: Picture {
                place: Rect::ZERO,
                shapes: Vec::new(),
                colors: None,
            },
            is_painted: true,
            unseen: None,
            has_controls: true,
            claim: None,
            had_focus: false,
            followed: None,
            scrolls: None,
        }
    }

    /// The user has got this pass.
    fn is_seen_in(&mut self, pass: u64) {
        if self.pass == pass && self.is_open && self.is_painted {
            self.unseen = None;
        }
    }

    /// It is open no more. When only a pass has shown it that nobody got to see, it is as if that had not been.
    fn go_on_if_unseen(&mut self) {
        match self.unseen.take() {
            Some(Unseen(Some(before))) => *self = *before,
            Some(Unseen(None)) => self.presence = Presence::default(),
            None => {}
        }
    }

    /// `at_once`: without any motion.
    fn step(&mut self, ctx: &Context, is_open: bool, at_once: bool) -> PresenceStage {
        let is_reduced = Theme::of(ctx).reduced;
        let jumps = self.stand.jumps.map(|jumps| at_once || jumps && is_reduced);
        self.presence
            .step(is_open, frame_time(ctx) * 1000.0, &self.stand.passages, jumps)
    }

    /// Lays the panel out where it stands at rest and paints it as it is there. What moves it comes later, because
    /// it takes a press where it will stand.
    fn draw<R>(
        &mut self,
        ctx: &Context,
        id: Id,
        options: &PanelOptions<'_>,
        draw: impl FnOnce(&mut Ui) -> R,
    ) -> R {
        let look = options.look;
        let window = ctx.content_rect();
        let most = (window.size() - Vec2::splat(2.0 * look.edge_distance)).max(Vec2::ZERO);
        let width = look.max_width.min(most.x);
        let placed = self
            .size
            .map(|size| self.stand.place(ctx, size))
            .unwrap_or_else(|| self.stand.place(ctx, vec2(width, 0.0)));
        // As long as nobody knows how high the content is, it may be as high as the window.
        let max_height = self.size.map_or(most.y, |_| placed.max_height);
        let corner = corner_of(ctx, placed);

        // It takes the focus itself when nothing in it does. It keeps the focus when a control comes along.
        let takes_focus = options.takes_focus() && !self.has_controls;
        let has_focus = ctx.memory(|memory| memory.has_focus(id));
        let sense = if takes_focus || has_focus {
            Sense::click()
        } else {
            Sense::CLICK
        };
        let builder = UiBuilder::new()
            .layer_id(self.layer)
            .max_rect(Rect::from_min_size(corner, vec2(width, max_height)))
            .layout(Layout::top_down(Along::Min))
            .sense(sense)
            .accessibility_parent(options.around)
            .accessibility_role(options.role)
            .accessibility_label(options.name);
        let mut ui = Ui::new(ctx.clone(), id, builder);
        // Its shadow may reach below what covers the edges of the window.
        ui.set_clip_rect(ctx.viewport_rect());

        let [shadow, below] = [(); 2].map(|()| ui.painter().add(Shape::Noop));
        // egui itself keeps one state for all windows.
        let salt = ("panel", ctx.viewport_id());
        let mut area = ScrollArea::both()
            .id_salt(salt)
            .max_height(max_height)
            .min_scrolled_width(0.0)
            .min_scrolled_height(0.0)
            // A key and the focus take it there at once, already in the next pass.
            .animated(false)
            .content_margin(0.0);
        if let Some(size) = self.size {
            // It would stand out of the round corners.
            let place = Rect::from_min_size(corner, vec2(size.x, size.y.min(max_height)));
            area = area.scroll_bar_rect(place.shrink2(vec2(look.line_width, look.radius)));
        }
        let spacing = ui.spacing().clone();
        ui.spacing_mut().scroll = ScrollStyle {
            // It would lay the colour of the application over the content.
            fade: ScrollFadeStyle {
                strength: 0.0,
                ..ScrollFadeStyle::default()
            },
            ..ScrollStyle::floating()
        };
        let drawn = area.show(&mut ui, |ui| {
            *ui.spacing_mut() = spacing;
            let place = ui.max_rect();
            let room = (place.size() - 2.0 * look.padding).max(Vec2::ZERO);
            let inside = UiBuilder::new()
                .id_salt("content")
                .max_rect(Rect::from_min_size(place.min + look.padding, room));
            let mut inside = ui.new_child(inside);
            let drawn = draw(&mut inside);
            ui.expand_to_include_rect(inside.min_rect().expand2(look.padding));
            let seen = ui.min_rect().size().min(vec2(width, max_height));
            self.show_focus(ui, id, options, Rect::from_min_size(corner, seen));
            drawn
        });
        let size = vec2(drawn.content_size.x.min(width), drawn.content_size.y);
        let place = Rect::from_min_size(corner, vec2(size.x, size.y.min(max_height)));

        let above = ui.painter().add(Shape::Noop);
        ui.painter()
            .set(shadow, soft_shadow(look.shadow, place, look.radius));
        let surface = Surface {
            radius: look.radius,
            fill: Some(look.fill),
            line: Some(look.line),
            line_width: look.line_width,
            ..Surface::default()
        };
        surface.paint_at(&ui, place, [below, above]);
        let mut response = ui.response();
        response.rect = place;
        part(&ui, "panel", &response);
        drop(ui);

        self.scrolls = Some(drawn.id);
        self.size = Some(size);
        self.picture.place = place;
        drawn.inner
    }

    /// Shows what was drawn as far as the panel has come. When it stands in a wrong place, because its content has
    /// another size now, egui draws the frame once more, so nobody sees that. Where it draws only one pass, one that has
    /// just come is not seen in this frame, because egui would look for its controls in the wrong place. One that the
    /// user sees already is seen in its right place, and takes a press for none of its controls.
    fn finish(&mut self, ctx: &Context, parts: usize) {
        let place = self.picture.place;
        let wanted = self.stand.place(ctx, self.size.unwrap_or_default());
        let way = corner_of(ctx, wanted) - place.min;
        let height = self.size.map_or(0.0, |size| size.y.min(wanted.max_height));
        let is_as_high = (height - place.height()).abs() <= NEAR;
        let is_right = is_as_high && way.abs().max_elem() <= NEAR;
        if !is_right {
            ctx.request_discard("a panel has another size");
            // Where egui draws no second pass, it is right in the next frame.
            ctx.request_repaint();
        }
        let stays_wrong = !is_right && !ctx.will_discard();

        self.picture.colors = Some(Theme::of(ctx).colors);
        self.picture.shapes = ctx.graphics(|graphics| {
            let shapes = graphics.get(self.layer).into_iter();
            shapes.flat_map(|shapes| shapes.all_entries().cloned()).collect()
        });
        let [opacity, ..] = self.presence.progress();
        if opacity <= 0.0 || stays_wrong {
            hide_parts(ctx, parts);
        }
        self.is_painted = true;
        let way = if stays_wrong { way } else { Vec2::ZERO };
        self.show(ctx, way, wanted.side);
        set_area(ctx, self.layer, place.translate(way), true);
        if stays_wrong {
            self.hide(ctx, self.unseen.is_none() && is_as_high);
            end_presses_beside(ctx, self.layer, way);
            if self.is_painted {
                // The topmost one in the layer. So a press ends there, but only where the panel is seen.
                let id = self.layer.id.with("cover");
                let builder = UiBuilder::new().layer_id(self.layer).max_rect(place);
                let cover = Ui::new(ctx.clone(), id, builder.accessibility_parent(self.layer.id));
                cover.interact(place, id.with("press"), Sense::CLICK | Sense::DRAG);
                in_window(ctx, |window| {
                    window.covers.insert(self.layer, TSTransform::new(way, 1.0))
                });
            }
        }
    }

    /// In this pass nobody sees the panels that were opened from inside it, and nobody can press there. The same goes for
    /// itself, unless it stays.
    fn hide(&mut self, ctx: &Context, stays: bool) {
        self.is_painted = stays;
        for layer in in_window(ctx, |window| window.hide(self.layer)) {
            if layer != self.layer || !stays {
                each_shape(ctx, layer, |shape| shape.shape = Shape::Noop);
                set_area(ctx, layer, self.picture.place, false);
                // A hidden layer must not take the press from what stands behind it either.
                let outside = TSTransform::new(-2.0 * ctx.viewport_rect().size(), 1.0);
                in_window(ctx, |window| window.covers.insert(layer, outside));
            }
        }
    }

    /// Moves, scales and fades everything that stands in its layer.
    fn show(&self, ctx: &Context, way: Vec2, side: Side) {
        let [opacity, scale, travel] = self.presence.progress().map(|value| value as f32);
        let place = self.picture.place;
        let (across, down) = grows_from(side, self.stand.align);
        let origin = place.min + vec2(across, down) * place.size();
        let way = way + Vec2::from(side.away()) * travel;
        let transform = TSTransform::new(origin.to_vec2() * (1.0 - scale) + way, scale);
        let opacity = opacity.clamp(0.0, 1.0);
        if transform == TSTransform::IDENTITY && opacity >= 1.0 {
            return;
        }
        each_shape(ctx, self.layer, |clipped| {
            fade(&mut clipped.shape, opacity);
            // egui puts each shape on whole pixels first. After it was moved, it would jump from one to the next.
            clipped.clip_rect = transform.mul_rect(clipped.clip_rect);
            clipped.transform_after_tessellation = transform * clipped.transform_after_tessellation;
        });
    }

    /// The control in it that takes the focus when it opens, and its place.
    fn first_focus(&self, ctx: &Context, id: Id, options: &PanelOptions<'_>) -> Option<(Id, Rect)> {
        let controls: Vec<_> = ctx.viewport(|viewport| {
            let widgets = viewport.this_pass.widgets.get_layer(self.layer);
            let controls = widgets.filter(|one| one.id != id && one.enabled && one.sense.is_focusable());
            controls.copied().collect()
        });
        let controls = in_tab_order(ctx, controls);
        let wanted = controls
            .iter()
            .find(|one| options.focus == PanelFocus::On(one.id));
        let control = wanted.or(controls.first())?;
        Some((control.id, control.rect))
    }

    /// Moves the focus into a panel that opens, and says when Tab has led out of it.
    fn move_focus(&mut self, ctx: &Context, id: Id, options: &PanelOptions<'_>) -> Option<PanelClose> {
        let first = self.first_focus(ctx, id, options).map(|(control, _)| control);
        self.has_controls = first.is_some();
        let focused = ctx.memory(|memory| memory.focused());
        if let Some(claim) = self.claim.take() {
            let holds = claim.holds(ctx, options);
            let given = first.unwrap_or(id);
            let wanted = in_window(ctx, |window| {
                window.claim(ctx, (self.layer, given), focused, holds)
            });
            if let Some(wanted) = wanted {
                ctx.memory_mut(|memory| memory.request_focus(wanted));
                ctx.request_repaint();
                // The press that has closed another panel may still be held.
                let is_down = ctx.input(|input| input.pointer.any_down());
                in_window(ctx, |window| window.gives_back = is_down.then_some(wanted));
                self.claim = (wanted == given && ctx.will_discard()).then_some(Claim {
                    given: Some(given),
                    ..claim
                });
            }
            self.had_focus = self.holds_focus(ctx, wanted.or(focused));
            return None;
        }
        let had_focus = self.had_focus;
        self.had_focus = self.holds_focus(ctx, focused);
        if !had_focus || self.had_focus || !options.takes_focus() {
            return None;
        }
        let via = ctx.memory(|memory| memory.focused_via());
        let by_tab = match via {
            Some(via) => matches!(via, FocusDirection::Next | FocusDirection::Previous),
            // What comes next was not drawn yet.
            None => ctx.input(|input| input.events.iter().any(is_tab)),
        };
        if by_tab && options.closes_with_tab {
            if via == Some(FocusDirection::Previous)
                && let Some(control) = options.trigger.and_then(|trigger| trigger.control)
            {
                give_back(ctx, control);
            }
            return Some(PanelClose::Tab);
        }
        if focused.is_none() && !by_tab {
            // When a press outside closed an inner panel on the way down, egui can take the focus from its
            // trigger again on the way up. Give it back before taking it for the outer panel itself.
            let back = in_window(ctx, |window| window.gives_back);
            let trigger = back.filter(|id| self.widget(ctx, *id).is_some_and(|widget| widget.enabled));
            give_back(ctx, trigger.unwrap_or(id));
            self.had_focus = true;
        }
        None
    }

    /// Whether the trigger gets the focus when it closes.
    fn has_focus(&self, ctx: &Context) -> bool {
        match ctx.memory(|memory| memory.focused()) {
            None => self.had_focus,
            focused => self.holds_focus(ctx, focused),
        }
    }

    /// Whether the focus is in it, or in a panel that was opened from inside it.
    fn holds_focus(&self, ctx: &Context, focused: Option<Id>) -> bool {
        let layer = focused.and_then(|focused| {
            ctx.viewport(|viewport| {
                let passes = [&viewport.this_pass, &viewport.prev_pass].into_iter();
                let mut widgets = passes.filter_map(|pass| pass.widgets.get(focused));
                widgets.next().map(|widget| widget.layer_id)
            })
        });
        layer.is_some_and(|layer| in_window(ctx, |window| window.is_within(layer, self.layer)))
    }
}

/// Gives the focus back to the trigger, unless it has gone somewhere else.
fn give_focus_back(ctx: &Context, options: &PanelOptions<'_>, state: &PanelState) {
    if state.has_focus(ctx) && options.takes_focus() {
        focus_trigger(ctx, options);
    }
}

fn focus_trigger(ctx: &Context, options: &PanelOptions<'_>) {
    if let Some(control) = options.trigger.and_then(|trigger| trigger.control) {
        give_back(ctx, control);
        if ctx.input(|input| input.pointer.any_down()) {
            in_window(ctx, |window| window.gives_back = Some(control));
        }
    }
}

/// Gives the focus back to a control that has nothing to do with a panel that opens in this pass.
fn give_back(ctx: &Context, control: Id) {
    ctx.memory_mut(|memory| memory.request_focus(control));
    ctx.request_repaint();
    in_window(ctx, |window| window.given_back = Some(control));
}

fn is_tab(event: &Event) -> bool {
    matches!(
        event,
        Event::Key {
            key: Key::Tab,
            pressed: true,
            ..
        }
    )
}

/// At the end of a pass: paints a panel that was not drawn in it as it leaves, and says whether anything of it is
/// left. That is one that was closed, and one whose component is no longer there.
pub(super) fn leave(ctx: &Context, state: &mut PanelState) -> bool {
    let pass = ctx.cumulative_pass_nr();
    if state.pass == pass && state.is_open {
        state.is_seen_in(pass);
        return true;
    }
    state.is_open = false;
    state.had_focus = false;
    state.go_on_if_unseen();
    // It leaves from a panel that is not seen in this pass.
    let is_painted = core::mem::replace(&mut state.is_painted, true);
    let is_gone = state.step(ctx, false, false) == PresenceStage::Gone;
    // It is no more than a picture, so nobody can give it other colours.
    if is_gone || state.picture.colors != Some(Theme::of(ctx).colors) {
        return false;
    }
    let size = state.size.unwrap_or_default();
    let wanted = state.stand.place(ctx, size);
    let way = corner_of(ctx, wanted) - state.picture.place.min;
    ctx.graphics_mut(|graphics| {
        let shapes = graphics.entry(state.layer);
        for shape in state.picture.shapes.iter().filter(|_| is_painted) {
            let index = shapes.add(shape.clip_rect, Shape::Noop);
            shapes.mutate_shape(index, |painted| *painted = shape.clone());
        }
    });
    state.show(ctx, way, wanted.side);
    set_area(ctx, state.layer, state.picture.place.translate(way), false);
    ctx.request_repaint();
    true
}

/// Behind the last frame of a panel: egui itself would keep for ever how far it was scrolled, and the next panel with
/// this id would go on from there.
pub(super) fn forget(ui: &Ui, state: &PanelState) {
    let Some(scrolls) = state.scrolls else {
        return;
    };
    ui.data_mut(|data| data.remove::<scroll_area::State>(scrolls));
    // The same for its bars, when the pointer was over them. Only in this way does egui let go of that.
    for bar in [
        scrolls.with("outer_hover"),
        scrolls.with(0_usize),
        scrolls.with(1_usize),
    ] {
        ui.delayed_highlight(bar, HighlightState::Idle, FadeOut::Instant);
    }
}

/// The corner of a panel, on whole pixels.
fn corner_of(ctx: &Context, placed: Placed) -> Pos2 {
    let corner = pos2(placed.left, placed.top);
    corner.round_to_pixels(ctx.pixels_per_point()).round_ui()
}

fn place_of(rect: Rect) -> Place {
    Place {
        left: rect.left(),
        top: rect.top(),
        width: rect.width(),
        height: rect.height(),
    }
}
