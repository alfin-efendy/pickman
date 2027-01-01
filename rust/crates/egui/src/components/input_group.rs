#[rustfmt::skip]
pub(crate) mod look;

use core::fmt;

use egui::{
    Align, CursorIcon, Event, Id, Layout, PointerButton, Pos2, Rect, Response, Ui, UiBuilder, Vec2, pos2,
    vec2,
};
use pickman_tokens::Colors;

use crate::shared::look::{Content, IconOption, States};
use crate::shared::{
    ButtonRoom, ButtonWidth, DrawnLate, FieldScope, InputGroupScope, MeantFor, Press, PressOptions,
    RowInFrame, RowSight, TakesFocus, TextFrameLook, TextFrameState, asked_to_show, buttons_since, cut_text,
    draw_content, expect_size, hand_on, hands_on, keep, kept, known_size, mark, part, pressable,
    show_only_the_frame, stood_for, take_room, text_frame_of, widest_that_fits, widgets_until_now,
    without_pointer,
};
use crate::theme::{Theme, color32, paint_icon, report};

/// An Input with something in front of or behind its text, in one frame, as in
/// `InputGroup::new().end("per day").show(ui, |ui| Input::new(&mut limit).label("Daily limit").show(ui))`.
///
/// It is as wide as its parent allows. Buttons that find no room get narrower, the widest first. Where even that is not
/// enough, the row ends at the frame, and moves as far as it takes to show the one with the focus. A press on a text, an
/// icon or the free room puts the caret into the Input. When the Input is disabled, all of it is.
///
/// A press belongs to the control on which it began. In a list whose order may change, give each Input an id, so that
/// a press that is held goes with its record. A Button without an id is told by its label, so one whose label changes
/// while it is held does nothing. With an id it does.
///
/// Only while it is drawn, the group finds out how wide its Buttons are and whether its Input is disabled. When that is
/// news, egui draws the frame once more. With `max_passes` 1 in the options of egui it cannot. Then the places of the
/// Buttons, the texts and the Input and how much they are dimmed are those of the last frame, for the one frame in which
/// they change. Buttons of another size are not drawn in that frame. No press and no key goes to another control because
/// of that, and a screen reader gets what holds in this frame.
///
/// A press on a text, an icon or the free room gives the Input the focus in the next frame. Unless the Input already
/// has the focus, text typed after the press in the same frame can be lost. See `Input` for the limits when typing
/// and a change of focus arrive together.
pub struct InputGroup<'a> {
    start: Option<String>,
    end: Option<String>,
    start_icon: Option<IconOption<'a>>,
    end_icon: Option<IconOption<'a>>,
    start_buttons: Option<Content<'a>>,
    end_buttons: Option<Content<'a>>,
}

impl fmt::Debug for InputGroup<'_> {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        let mut group = formatter.debug_struct("InputGroup");
        group.field("start", &self.start).field("end", &self.end);
        group
            .field("start_icon", &self.start_icon)
            .field("end_icon", &self.end_icon);
        group.finish_non_exhaustive()
    }
}

impl Default for InputGroup<'_> {
    fn default() -> Self {
        Self::new()
    }
}

impl<'a> InputGroup<'a> {
    #[must_use]
    pub fn new() -> Self {
        Self {
            start: None,
            end: None,
            start_icon: None,
            end_icon: None,
            start_buttons: None,
            end_buttons: None,
        }
    }

    /// A text before that of the Input, such as a currency. It is announced with the Input.
    #[must_use]
    pub fn start(mut self, start: impl Into<String>) -> Self {
        self.start = Some(start.into());
        self
    }

    /// A text behind that of the Input. It is announced with the Input.
    #[must_use]
    pub fn end(mut self, end: impl Into<String>) -> Self {
        self.end = Some(end.into());
        self
    }

    /// Before the text of `start`.
    #[must_use]
    pub fn start_icon(mut self, icon: impl Into<IconOption<'a>>) -> Self {
        self.start_icon = Some(icon.into());
        self
    }

    /// Behind the text of `end`.
    #[must_use]
    pub fn end_icon(mut self, icon: impl Into<IconOption<'a>>) -> Self {
        self.end_icon = Some(icon.into());
        self
    }

    /// Buttons of the size `Sm` or `IconSm`, before everything else. They are disabled when the Input is.
    #[must_use]
    pub fn start_buttons(mut self, buttons: impl FnOnce(&mut Ui) + 'a) -> Self {
        self.start_buttons = Some(Box::new(buttons));
        self
    }

    /// The same behind everything else.
    #[must_use]
    pub fn end_buttons(mut self, buttons: impl FnOnce(&mut Ui) + 'a) -> Self {
        self.end_buttons = Some(Box::new(buttons));
        self
    }

    /// Draws it around the Input that `input` draws, and gives back what that gives.
    ///
    /// Tab and a screen reader go through it as one sees it, but the Input is drawn first: only then the Buttons before
    /// it know whether they are disabled. So `input` runs before `start_buttons`, and `end_buttons` last.
    pub fn show<R>(self, ui: &mut Ui, input: impl FnOnce(&mut Ui) -> R) -> R {
        let theme = Theme::of(ui.ctx());
        let ctx = ui.ctx().clone();
        let id = ui.next_auto_id();
        let field = FieldScope::of(ui);
        let texts = [self.start, self.end].map(|text| text.filter(|text| !text.is_empty()));
        let icons = [&self.start_icon, &self.end_icon];
        let buttons = [self.start_buttons, self.end_buttons];
        let ids = ["start", "end"].map(|side| id.with(side));
        let has_buttons = [0, 1].map(|side| buttons[side].is_some());
        let known = [0, 1].map(|side| {
            let size = || known_size(&ctx, ids[side].with("buttons"));
            has_buttons[side].then(size)
        });
        let available = ui.available_width();
        let width = if available.is_finite() {
            available
        } else {
            look::OWN_WIDTH
        };
        let highest = known.iter().flatten().map(|size| size.y).fold(0.0, f32::max);
        let rect = take_room(ui, vec2(width, look::frame_height().max(highest)));

        let mut sides = [
            Side {
                padding: look::frame_padding_start(has_buttons[0]),
                gap: look::start_entries_gap(has_buttons[0]),
                buttons: known[0],
                icon: icons[0].as_ref().map(|_| look::start_icon_size()),
                text: None,
            },
            Side {
                padding: look::frame_padding_end(has_buttons[1]),
                gap: look::end_entries_gap(has_buttons[1]),
                buttons: known[1],
                icon: icons[1].as_ref().map(|_| look::end_icon_size()),
                text: None,
            },
        ];
        for side in [0, 1] {
            sides[side].text = texts[side].as_ref().map(|_| Vec2::ZERO);
        }
        // The Buttons take at most two thirds of what the paddings, the icons and the gaps leave. Where that is not
        // enough, the widest gets narrower.
        let row = kept::<ButtonsOfGroup>(&ctx, id).unwrap_or_default();
        let without: f32 = [0, 1]
            .map(|side| {
                let inner = sides[side].gap * row.widths[side].len().saturating_sub(1) as f32;
                let buttons = known[side].map(|_| Vec2::ZERO);
                inner
                    + Side {
                        buttons,
                        ..sides[side]
                    }
                    .width()
            })
            .iter()
            .sum();
        let room = (width - without).max(0.0) * MOST_FOR_BUTTONS;
        let most = widest_that_fits(&row.widths.concat(), room);
        // Nobody can work out exactly how wide a cut text gets. So this counts for the pass in which it changes, and
        // what that pass has found counts from then on.
        let changes = row.most != Some(most);
        for side in [0, 1].into_iter().filter(|_| changes) {
            let wider: f32 = row.widths[side].iter().map(|one| one.at(most) - one.now).sum();
            if let Some(size) = sides[side].buttons.as_mut().filter(|_| wider != 0.0) {
                size.x += wider;
                expect_size(&ctx, ids[side].with("buttons"), *size);
            }
        }

        // The texts share half of what the others leave, and the one at the start takes its part first.
        let others = sides[0].width() + sides[1].width();
        let mut room = (width - others).max(0.0) * MOST_FOR_TEXTS;
        let styles = [look::start_text_text(), look::end_text_text()];
        let cut = [0, 1].map(|side| {
            let text = cut_text(ui, texts[side].as_deref()?, styles[side], room);
            // Of a text without any room, egui still gives the ellipsis.
            let own = text.width().min(room);
            sides[side].text = Some(vec2(own, text.height()));
            room -= own;
            Some(text)
        });

        // What has no room ends at the frame, and the row shows the Button with the focus.
        let over = (sides[0].width() + sides[1].width() - width).max(0.0);
        let at = RowSight::at(&ctx, id, over);
        let frames = [-at, over - at].map(|way| rect.translate(vec2(way, 0.0)));

        let beside: Vec<_> = texts.iter().flatten().map(String::as_str).collect();
        let beside = (!beside.is_empty()).then(|| beside.join(" "));
        let state = TextFrameState {
            id,
            rect,
            states: States::default(),
            look: &|states| frame(&theme.colors, states),
        };
        let asked = asked_to_show(ui);
        text_frame_of(ui, state, |ui, states| {
            // All of it that no control stands on.
            let ground = PressOptions {
                keys: &[],
                focus: TakesFocus::Never,
                ..PressOptions::new(0.0)
            };
            let ground = pressable(ui, id.with("ground"), rect, ground);
            part(ui, "frame", &ground.response);
            let pressed = stood_for(&ctx, &ground);
            let way = Way::of(ui, &ground, pressed);
            let is_pressed = !way.lifts.is_empty();

            let colors = [
                [
                    look::start_icon_color(&theme.colors),
                    look::start_text_color(&theme.colors),
                ],
                [
                    look::end_icon_color(&theme.colors),
                    look::end_text_color(&theme.colors),
                ],
            ];
            let names = [
                ["startEntries", "startIcon", "startText"],
                ["endEntries", "endIcon", "endText"],
            ];
            let mut cut = cut;
            let mut draw_side = |ui: &mut Ui, side: usize| {
                let Entries {
                    icon, text, whole, ..
                } = sides[side].entries(frames[side], side == 1);
                let [entries, icon_name, text_name] = names[side];
                let [icon_color, text_color] = colors[side];
                if whole.is_positive() {
                    mark(ui, entries, ids[side].with("entries"), whole);
                }
                if let (Some(place), Some(icon)) = (icon, icons[side]) {
                    mark(ui, icon_name, ids[side].with("icon"), place);
                    match icon {
                        IconOption::Kit(icon) => paint_icon(ui, *icon, place, icon_color),
                        IconOption::Own(draw) => {
                            let mut slot = ui.new_child(UiBuilder::new().max_rect(place));
                            draw(&mut slot, place, color32(icon_color));
                        }
                    }
                }
                if let (Some(place), Some(text)) = (text, cut[side].take()) {
                    let mut slot = ui.new_child(UiBuilder::new().max_rect(place));
                    slot.shrink_clip_rect(place);
                    mark(&slot, text_name, ids[side].with("text"), place);
                    text.paint_in(&slot, place, place.left(), text_color);
                }
            };
            // Each has an id of its own, so what comes and goes beside the Input changes nothing in it. Where even an
            // ellipsis finds no room, it ends at the frame.
            let child = |ui: &mut Ui, id: Id| {
                let mut child = ui.new_child(UiBuilder::new().scope_id(id).max_rect(rect));
                child.shrink_clip_rect(rect);
                child
            };
            draw_side(&mut child(ui, ids[0]), 0);
            // The ids of the Buttons do not hang on what else stands there.
            let rows = ids.map(|id| id.with("row"));
            let mut start = child(ui, rows[0]);
            let [start_buttons, end_buttons] = buttons;
            // Even when the whole row has gone, Tab may be leaving one of its Buttons in this frame.
            let late = (has_buttons[0] || !row.widths[0].is_empty())
                .then(|| DrawnLate::stand_here(&start, ids[0].with("in the order")));

            let left = frames[0].left() + sides[0].width();
            let right = (frames[1].right() - sides[1].width()).max(left);
            let place = Rect::from_x_y_ranges(left..=right, rect.y_range());
            let place = Rect::from_center_size(place.center(), vec2(place.width(), look::frame_height()));
            let inner = UiBuilder::new().scope_id(id.with("input")).max_rect(place);
            let mut inner = ui.new_child(inner.layout(Layout::top_down(Align::Min)));
            inner.shrink_clip_rect(rect);
            let group = InputGroupScope::new(beside).pressed(pressed, way.lifts);
            let hides = hands_on(&ctx, &ground);
            let drawn = without_pointer(&ctx, hides, || group.show(&mut inner, input));
            let said = group.said();
            if said.is_none() {
                report(&ctx, "InputGroup", "there is no Input in it.");
            }
            states.focus = said.is_some_and(|input| input.focus);
            states.error = said.is_some_and(|input| input.error);
            states.disabled = said.is_some_and(|input| input.disabled) || field.disabled;
            states.hover = !states.disabled && is_hovered(ui, &ground.response);
            let takes_focus = said.filter(|_| !states.disabled && ui.is_enabled());
            if takes_focus.is_some() && ground.states.hover && way.is_on_the_ground {
                ctx.set_cursor_icon(CursorIcon::Text);
            }
            if let Some(input) = said {
                let of = MeantFor {
                    control: input.id,
                    name: Id::unique(&field.label),
                };
                let ground = Press {
                    fires: is_pressed,
                    ..ground
                };
                hand_on(&ctx, &ground, of, takes_focus.is_some(), |_| !input.focus);
            }

            let until_now = widgets_until_now(ui);
            // The Buttons get nothing of the Field but that they are disabled.
            let beside = || FieldScope {
                disabled: states.disabled,
                ..FieldScope::default()
            };
            let show_buttons = |ui: &mut Ui, side: usize, draw: Content<'_>| -> Vec<ButtonWidth> {
                let id = ids[side].with("buttons");
                let gap = sides[side].gap;
                let at = sides[side].entries(frames[side], side == 1).buttons;
                let draw: Content<'_> = Box::new(move |ui: &mut Ui| {
                    ui.spacing_mut().item_spacing.x = gap;
                    draw(ui);
                });
                let Some(at) = at else {
                    return Vec::new();
                };
                let row = |ui: &mut Ui| draw_content(ui, id, at.min, width, draw);
                let whose = Id::unique((said.map(|input| input.id), &field.label));
                beside().show(ui, |ui| ButtonRoom::show(ui, most, whose, row)).1
            };
            let mut widths = [Vec::new(), Vec::new()];
            if let Some(late) = late {
                let input = takes_focus.map(|input| input.id);
                widths[0] = late.show(&mut start, input, |ui| {
                    start_buttons.map_or_else(Vec::new, |draw| show_buttons(ui, 0, draw))
                });
            }
            draw_side(&mut child(ui, ids[1]), 1);
            let mut end = child(ui, rows[1]);
            if let Some(draw) = end_buttons {
                widths[1] = show_buttons(&mut end, 1, draw);
            }
            let row_in_frame = RowInFrame {
                frame: rect,
                over,
                at,
                buttons: &buttons_since(ui, until_now),
                input: said.map(|input| (input.id, place.x_range().expand(look::frame_gap()))),
            };
            let way = RowSight::follow(ui, id, &row_in_frame);
            show_only_the_frame(ui, asked, rect, way);
            let mut pairs = widths.iter().zip(&row.widths);
            let is_same = pairs.all(|(now, last)| {
                now.len() == last.len() && now.iter().zip(last).all(|(now, last)| now.is_as(last))
            });
            if !is_same {
                ctx.request_discard("the Buttons of an Input Group want to be otherwise wide");
                // Where egui draws no second pass, it is right in the next frame.
                ctx.request_repaint();
            }
            let most = Some(most);
            keep(&ctx, id, ButtonsOfGroup { widths, most });
            (drawn, said.map(|input| input.id))
        })
    }
}

/// How much the Buttons and the texts may take of what is left for them, so that the Input always has room.
const MOST_FOR_BUTTONS: f32 = 2.0 / 3.0;
const MOST_FOR_TEXTS: f32 = 1.0 / 2.0;

/// How wide the Buttons on each side may be, as the last pass has found it.
#[derive(Clone, Default)]
struct ButtonsOfGroup {
    widths: [Vec<ButtonWidth>; 2],
    /// How wide the widest was allowed to be.
    most: Option<f32>,
}

/// What stands on one side of the Input, and how wide each is.
#[derive(Clone, Copy)]
struct Side {
    padding: f32,
    /// Between two of them.
    gap: f32,
    buttons: Option<Vec2>,
    icon: Option<f32>,
    text: Option<Vec2>,
}

/// Where they stand. The place of all of them has no size when there is none.
struct Entries {
    buttons: Option<Rect>,
    icon: Option<Rect>,
    text: Option<Rect>,
    whole: Rect,
}

impl Side {
    /// All of it up to the Input: without anything the padding alone.
    fn width(&self) -> f32 {
        let widths = [
            self.buttons.map(|size| size.x),
            self.icon,
            self.text.map(|size| size.x),
        ];
        let widths: Vec<_> = widths.into_iter().flatten().collect();
        let to_the_input = if widths.is_empty() { 0.0 } else { look::frame_gap() };
        let gaps = self.gap * widths.len().saturating_sub(1) as f32;
        self.padding + widths.iter().sum::<f32>() + gaps + to_the_input
    }

    /// Places them in the frame from its edge on: the Buttons, the icon, the text. At the end that goes to the left.
    fn entries(&self, frame: Rect, is_end: bool) -> Entries {
        let mut from = self.padding;
        let mut whole = Rect::NOTHING;
        let mut next = |size: Option<Vec2>| {
            let size = size?;
            let left = if is_end {
                frame.right() - from - size.x
            } else {
                frame.left() + from
            };
            from += size.x + self.gap;
            let place = Rect::from_min_size(pos2(left, frame.center().y - size.y / 2.0), size);
            whole = whole.union(place);
            Some(place)
        };
        let buttons = next(self.buttons);
        let icon = next(self.icon.map(Vec2::splat));
        let text = next(self.text);
        Entries {
            buttons,
            icon,
            text,
            whole,
        }
    }
}

/// What the pointer does on the ground of a group. The texts, the icons, the paddings and the gaps are one piece.
struct Way {
    /// Nothing else lies over the ground where it is, not even a Button that is disabled.
    is_on_the_ground: bool,
    /// The events with which it has let go on the ground or on the Input, having gone down on the ground.
    lifts: Vec<usize>,
}

impl Way {
    fn of(ui: &Ui, ground: &Press, input: Option<Id>) -> Self {
        /// Whether the pointer went down on the ground, and not on a control.
        #[derive(Clone, Copy)]
        struct Began(bool);

        let ctx = ui.ctx();
        let id = ground.response.id;
        let from_window = ctx.layer_transform_from_global(ui.layer_id());
        let last = kept::<Began>(ctx, id);
        let (is_on_the_ground, began, mut lifts) = ctx.viewport(|viewport| {
            let top = |at: Pos2| {
                let at = from_window.map_or(at, |transform| transform * at);
                let widgets = viewport.prev_pass.widgets.get_layer(ui.layer_id());
                let widgets =
                    widgets.filter(|widget| widget.sense.interactive() && widget.interact_rect.contains(at));
                widgets.last().map(|widget| widget.id)
            };
            let is_ground = |at: Pos2| top(at) == Some(id);
            let mut began = last;
            let mut lifts = Vec::new();
            for (index, event) in viewport.input.events.iter().enumerate() {
                if let &Event::PointerButton {
                    pos,
                    button: PointerButton::Primary,
                    pressed,
                    ..
                } = event
                {
                    let from_ground = began.is_some_and(|Began(is_on_the_ground)| is_on_the_ground);
                    if pressed {
                        began = Some(Began(is_ground(pos)));
                        continue;
                    }
                    began = None;
                    if from_ground && (is_ground(pos) || input.is_some() && top(pos) == input) {
                        lifts.push(index);
                    }
                }
            }
            let at = viewport.input.pointer.interact_pos();
            (at.is_some_and(is_ground), began, lifts)
        });
        if let Some(began) = began {
            keep(ctx, id, began);
        }
        if !ground.fires {
            lifts.clear();
        }
        Self {
            is_on_the_ground,
            lifts,
        }
    }
}

/// Whether the pointer is in the frame, over whatever stands in it. One that holds something else is not.
fn is_hovered(ui: &Ui, ground: &Response) -> bool {
    let from_window = ui.ctx().layer_transform_from_global(ui.layer_id());
    let is_own = ui.input(|input| {
        let origin = input.pointer.press_origin().filter(|_| input.pointer.any_down());
        let origin = origin.map(|at| from_window.map_or(at, |transform| transform * at));
        !input.any_touches() && origin.is_none_or(|at| ground.rect.contains(at))
    });
    is_own && ground.contains_pointer()
}

fn frame(colors: &Colors, states: States) -> TextFrameLook {
    TextFrameLook {
        radius: look::frame_radius().into(),
        line: look::frame_line(colors, states),
        line_width: look::frame_line_width(states),
        line_motion: &look::FRAME_LINE_MOTION,
        ring: look::frame_ring(colors, states),
        ring_width: look::frame_ring_width(),
        ring_gap: look::frame_ring_gap(),
        ring_motion: &look::FRAME_RING_MOTION,
        opacity: look::frame_opacity(states),
        error_motion: &look::FRAME_X_MOTION,
    }
}
