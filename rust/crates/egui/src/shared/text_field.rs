//! What Input and Textarea have in common: a `TextEdit` of egui in the frame of the kit.

mod memory;
mod pointer;
mod share;
mod typing;

use core::ops::Range;
use core::time::Duration;
use std::cell::RefCell;
use std::sync::Arc;

use egui::accesskit::{self, Action, ActionData, Invalid};
use egui::containers::scroll_area::ScrollBarVisibility;
use egui::epaint::text::PASSWORD_REPLACEMENT_CHAR;
use egui::layers::ShapeIdx;
use egui::response::Flags;
use egui::style::{ScrollAnimation, ScrollFadeStyle, ScrollStyle, TextCursorStyle};
use egui::text::LayoutJob;
use egui::text_selection::text_cursor_state::cursor_rect;
use egui::text_selection::visuals::paint_cursor_end;
use egui::{
    Align2, Context, Event, EventFilter, Frame, Galley, Id, Key, KeyboardShortcut, Margin, Modifiers, Pos2,
    Rect, Response, ScrollArea, Stroke, Style, TextBuffer, TextEdit, Ui, UiBuilder, Vec2, vec2,
};
use pickman_tokens::{Color, Colors};

use super::field_scope::FieldScope;
use super::focus::focused_by_key;
use super::input_group_scope::{InputGroupScope, InputInGroup};
use super::look::States;
use super::names::needs_a_name;
use super::part::{mark, part};
use super::press::{bring_into_view, next_shape, take_room};
use super::text_frame::{TextFrameLook, TextFrameState, text_frame};
use super::texts::text_job;
use crate::theme::{TextStyle, Theme, color32};
use memory::{Follows, Memory, Scrolled, Whose};
use pointer::Pointer;
use share::{Share, Turn};
pub(crate) use typing::Step;
use typing::{Buffer, Composition, Mark, Steps, changes_the_text, is_enter, is_said_by, marker, on_one_line};

/// A panel has seen the input method begin a word. The field itself may have interrupted it since, as when
/// the application replaces the text. None for a text field of egui, whose composition is private.
pub(super) fn is_composing(ctx: &Context, id: Id) -> Option<bool> {
    super::kept::kept::<Memory>(ctx, id).map(|memory| memory.composition.letters.is_some())
}

/// How wide the caret is. No contract says so, and a line is 1 wide then.
const CARET: f32 = 1.0;

/// egui puts what it scrolls on whole pixels.
const NEARLY: f32 = 1.0;

/// How many lines a field takes, and how high it is.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) enum Lines {
    One {
        height: f32,
        /// Every letter is a dot, also for a screen reader, and nothing can be copied.
        password: bool,
    },
    /// It grows with its text from the first to the last number of rows, and then scrolls.
    Several { min: f32, max: f32 },
}

/// The look of the text, from that of the component.
#[derive(Clone, Copy, Debug)]
pub(crate) struct TextFieldLook {
    /// How wide it is where the parent sets no limit.
    pub own_width: f32,
    pub padding: Vec2,
    pub text: TextStyle,
    pub text_color: Color,
    pub placeholder: TextStyle,
    pub placeholder_color: Color,
    pub caret: Color,
    pub selection: Color,
}

pub(crate) struct TextField<'a> {
    /// Its name in a report.
    pub component: &'static str,
    pub id: Option<Id>,
    pub label: Option<&'a str>,
    pub value: &'a mut String,
    pub placeholder: Option<&'a str>,
    pub lines: Lines,
    pub read_only: bool,
    pub invalid: bool,
    pub disabled: bool,
    pub look: TextFieldLook,
    pub frame: fn(&Colors, States) -> TextFrameLook,
}

/// What the user did in this frame.
pub(crate) struct Typed {
    pub response: Response,
    /// In their order.
    pub steps: Vec<Step>,
}

impl TextField<'_> {
    pub fn show(mut self, ui: &mut Ui) -> Typed {
        let theme = Theme::of(ui.ctx());
        let field = FieldScope::of(ui);
        let group = InputGroupScope::of(ui);
        let id = self.id.unwrap_or_else(|| ui.next_auto_id());
        self.disabled |= field.disabled;
        self.invalid |= field.error.is_some();
        if group.is_some() {
            self.look.padding = Vec2::ZERO;
        }

        let available = ui.available_width();
        let width = if available.is_finite() {
            available
        } else {
            self.look.own_width
        };
        let height = self.height(ui, width);
        let rect = take_room(ui, vec2(width, height));
        let memory = Memory::of(ui.ctx(), id, self.whose(&field), self.value);

        let known = States {
            error: self.invalid,
            disabled: self.disabled,
            ..States::default()
        };
        let mut typed = if let Some(group) = &group {
            let mut states = known;
            let mut inside = ui.new_child(UiBuilder::new().max_rect(rect));
            let typed = self.edit(&mut inside, id, rect, memory, &mut states);
            group.say(InputInGroup {
                id,
                focus: states.focus,
                error: states.error,
                disabled: states.disabled,
            });
            typed
        } else {
            let frame = self.frame;
            let state = TextFrameState {
                id,
                rect,
                states: known,
                look: &|states| frame(&theme.colors, states),
            };
            text_frame(ui, state, |ui, states| self.edit(ui, id, rect, memory, states))
        };
        typed.response.rect = rect;
        part(ui, "control", &typed.response);
        self.announce(ui, id, rect, &field, group.and_then(|group| group.texts));

        if typed.response.gained_focus() && focused_by_key(ui.ctx(), id) {
            bring_into_view(ui, rect);
        }
        if self.height(ui, width) != height {
            // The text has more rows now, or fewer. Where egui draws no second pass, it is right in the next frame.
            ui.ctx().request_discard("a text field has another height");
            ui.ctx().request_repaint();
        }
        typed
    }

    /// How high it is with the text that it has now.
    fn height(&self, ui: &Ui, width: f32) -> f32 {
        let TextFieldLook { padding, text, .. } = self.look;
        let (min, max) = match self.lines {
            Lines::One { height, .. } => return height,
            Lines::Several { min, max } => (min, max),
        };
        let room = width - 2.0 * padding.x;
        // While there is no text, all of the placeholder can be read.
        let (shown, style) = match self.placeholder {
            Some(placeholder) if self.value.is_empty() => (placeholder, self.look.placeholder),
            _ => (self.value.as_str(), text),
        };
        let rows = lay_out(ui, shown, style, self.lines, room).rows.len() as f32;
        let min = min.round().max(1.0);
        let line = lay_out(ui, "", text, self.lines, room).size().y;
        rows.clamp(min, max.round().max(min)) * line + 2.0 * padding.y
    }

    fn whose(&self, field: &FieldScope) -> Whose {
        let name = field.label.as_deref().or(self.label);
        Whose {
            is_one: matches!(self.lines, Lines::One { .. }),
            is_password: matches!(self.lines, Lines::One { password: true, .. }),
            name: name.filter(|_| self.id.is_none()).map(str::to_owned),
            place: Whose::place_of(self.value),
        }
    }

    /// Draws the text, and takes what the user types.
    fn edit(&mut self, ui: &mut Ui, id: Id, rect: Rect, mut memory: Memory, states: &mut States) -> Typed {
        let ctx = ui.ctx().clone();
        let mut steps = Steps::new(self.value);
        let pointer = Pointer::of(ui, id, rect, &mut memory.press);
        let is_editable = !self.disabled && !self.read_only && ui.is_enabled();
        pointer.register_paste(&ctx, id, is_editable);
        let takes_keys = !self.disabled && ui.is_enabled() && ctx.memory(|memory| memory.has_focus(id));
        if !is_editable {
            memory.interrupt(&ctx);
        }

        let caret = Caret::now(ui, memory.caret_since.filter(|_| takes_keys));
        let mut inside = UiBuilder::new().max_rect(rect).style(self.style(&caret));
        inside.disabled = self.disabled;
        let mut inside = ui.new_child(inside);

        let restore = inside
            .is_enabled()
            .then(|| Pointer::before_paste(&ctx, id))
            .flatten();
        let group = InputGroupScope::of(ui);
        let lifts = group.as_ref().map_or(&[][..], |group| group.lifts(id));
        let share = inside
            .is_enabled()
            .then(|| Share::of(&ctx, id, pointer))
            .flatten();
        let events = self.change_events(&inside, id, &mut memory, &mut steps, lifts, share.as_ref());
        let mut pointer = pointer;
        if let Some(share) = &share {
            share.begin(&ctx, id);
            pointer.is_hidden |= share.hides_pointer;
        }
        let steps = RefCell::new(steps);
        let mut response = match self.lines {
            Lines::One { .. } => {
                self.text_edit(&mut inside, id, rect, &mut memory, &steps, pointer)
                    .0
            }
            Lines::Several { .. } => self.scrolled(&mut inside, id, rect, &mut memory, &steps, pointer),
        };
        if let Some(events) = events {
            ctx.input_mut(|input| input.events = events);
        }
        if let Some(share) = share {
            share.end(&ctx, id);
        }
        if let Some(target) = restore {
            ctx.memory_mut(|memory| memory.request_focus(target));
            ctx.request_discard("the focus moved with a middle paste");
            ctx.request_repaint();
        }

        let mut steps = steps.into_inner();
        steps.see(self.value);
        // For egui, an Enter that submits has changed something too.
        let has_changed = steps.done.iter().any(|step| matches!(step, Step::Change(_)));
        response.flags.set(Flags::CHANGED, has_changed);
        pointer.correct(&mut response);
        states.focus = ctx.memory(|memory| memory.has_focus(id));
        // Like every hover of the kit, it is for a mouse and a pen.
        states.hover = response.hovered() && !ctx.input(egui::InputState::any_touches);
        if states.focus {
            memory.end_lost_composition(&ctx, self.value);
        } else {
            memory.composition = Composition::default();
        }
        memory.caret_since = states.focus.then_some(caret.since);
        if states.focus {
            caret.go_on(&ctx);
        }
        if self.id.is_none() {
            memory.forget_removed_password(&steps.done);
        }
        memory.stay(&ctx, id, self.value);
        Typed {
            response,
            steps: steps.done,
        }
    }

    /// The `TextEdit` in all of `ui`, with its text in `place`, and where the caret is in the window.
    fn text_edit(
        &mut self,
        ui: &mut Ui,
        id: Id,
        place: Rect,
        memory: &mut Memory,
        steps: &RefCell<Steps>,
        pointer: Pointer,
    ) -> (Response, Edited) {
        let TextFieldLook {
            padding,
            text,
            text_color,
            ..
        } = self.look;
        let lines = self.lines;
        let theme = Theme::of(ui.ctx());
        let before = memory.edit.cursor.char_range();

        let mut lay_out = |ui: &Ui, buffer: &dyn TextBuffer, width: f32| {
            // egui does so behind each event that has changed the text.
            steps.borrow_mut().see(buffer.as_str());
            // The letters get their colour when they are painted, so that another theme lays out nothing anew.
            let galley = lay_out(ui, buffer.as_str(), text, lines, width);
            steps.borrow_mut().galley = Some(Arc::clone(&galley));
            galley
        };
        // Even a read-only buffer needs the mark that ends a selection between two keys.
        let mut unchanged;
        let value: &mut dyn TextBuffer = if self.read_only {
            unchanged = self.value.as_str();
            &mut unchanged
        } else {
            self.value
        };
        let buffer = &mut Buffer { text: value, steps };
        let edit = match lines {
            Lines::One { password, .. } => TextEdit::singleline(buffer)
                .password(password)
                .align(Align2::LEFT_CENTER)
                // It would take the focus away with it.
                .return_key(None),
            Lines::Several { .. } => TextEdit::multiline(buffer)
                .align(Align2::LEFT_TOP)
                .desired_rows(1)
                .return_key(KeyboardShortcut::new(Modifiers::NONE, Key::Enter)),
        };
        memory.lend(ui.ctx(), id);
        let edit = edit
            .id(id)
            .font(theme.format(text, text_color).font_id)
            .text_color(color32(text_color))
            .layouter(&mut lay_out)
            .frame(Frame::NONE.inner_margin(Margin::from(padding)))
            .desired_width(place.width())
            .min_size(place.size())
            .interactive(!self.disabled && ui.is_enabled())
            .event_filter(EventFilter {
                tab: false,
                horizontal_arrows: true,
                vertical_arrows: true,
                // Escape closes the panel around it, and leaves the focus alone.
                escape: true,
            });
        let ctx = ui.ctx().clone();
        let from = next_shape(&ctx, ui.layer_id());
        let output = pointer.draw(&ctx, || edit.show(ui));

        memory.origin = Some(output.galley_pos);
        let response = output.response.response;
        // Of a text that scrolls, the paddings above and below stay free.
        let inner = place.shrink2(padding);
        let mut shown = Rect::from_min_size(output.galley_pos, output.galley.size());
        let mut name = "text";
        if self.value.is_empty() {
            let (style, color) = (self.look.placeholder, self.look.placeholder_color);
            let placeholder = self.placeholder.filter(|text| !text.is_empty());
            if let Some(placeholder) = placeholder {
                // Not that of egui, which shows the placeholder instead of the first letter in its frame.
                let galley = plain_lay_out(ui, placeholder, style, lines, inner.width());
                shown = Rect::from_min_size(output.galley_pos, galley.size());
                name = "placeholder";
                ui.painter_at(inner).galley(shown.min, galley, color32(color));
            }
        }
        match lines {
            Lines::One { .. } => mark(ui, name, id.with("text"), shown.intersect(inner)),
            Lines::Several { .. } => {
                // All of it, so that whoever asks finds how far it scrolls and where it is cut.
                let mut rows = ui.new_child(UiBuilder::new().max_rect(place));
                rows.shrink_clip_rect(Rect::from_x_y_ranges(rows.clip_rect().x_range(), inner.y_range()));
                mark(&rows, name, id.with("text"), shown);
            }
        }

        let after = output.state.cursor.char_range();
        memory.take_back(ui.ctx(), id, output.state);
        let caret = after.map(|range| {
            let row = output.galley.pos_from_cursor(range.primary);
            row.translate(output.galley_pos.to_vec2())
        });
        if let Some(row) = caret
            && self.read_only
            && ctx.memory(|memory| memory.has_focus(id))
            && ctx.input(|input| input.focused)
        {
            // egui paints one only in a text that can be changed. This one stands where that would.
            let cursor = after.unwrap_or_default().primary;
            let caret = cursor_rect(&output.galley, &cursor, row.height());
            let painter = ui.painter_at(output.text_clip_rect.expand(1.0));
            paint_cursor_end(
                &painter,
                ui.visuals(),
                caret.translate(output.galley_pos.to_vec2()),
            );
        }
        if matches!(lines, Lines::Several { .. }) {
            let is_whole = caret.is_some_and(|row| row.intersect(inner).height() > row.height() - NEARLY);
            cut(ui, from, inner, is_whole);
        }
        let is_elsewhere = after != before;
        let edited = Edited {
            caret,
            is_elsewhere,
            has_moved: is_elsewhere && !ui.input(|input| input.pointer.any_down()),
        };
        (response, edited)
    }

    /// The same in a field that scrolls when it is higher than `place`. The row with the caret is in view as soon as
    /// it moves, with the padding above and below it. It stays in view when the text gets other rows, unless the
    /// wheel has taken it away.
    fn scrolled(
        &mut self,
        ui: &mut Ui,
        id: Id,
        place: Rect,
        memory: &mut Memory,
        steps: &RefCell<Steps>,
        pointer: Pointer,
    ) -> Response {
        let ctx = ui.ctx().clone();
        let content = Lines::Several {
            min: 1.0,
            max: f32::INFINITY,
        };
        let lines = core::mem::replace(&mut self.lines, content);
        let hidden = (self.height(ui, place.width()) - place.height()).max(0.0);
        self.lines = lines;
        let last = memory.scrolled;
        let offset = last.offset.min(hidden);

        let padding = self.look.padding.y;
        // How much of a row is seen, whose place is that behind `offset`.
        let inner = place.shrink2(vec2(0.0, padding));
        let seen = |row: Rect| row.intersect(inner).height().max(0.0);
        let area = ScrollArea::vertical()
            // egui itself keeps one state for all windows.
            .id_salt((id, ctx.viewport_id()))
            .auto_shrink(false)
            .min_scrolled_height(0.0)
            .content_margin(0.0)
            .animated(false)
            .scroll_bar_visibility(ScrollBarVisibility::AlwaysHidden)
            .vertical_scroll_offset(offset);
        let shown = area.show(ui, |ui| {
            let (response, edited) = self.text_edit(ui, id, place, memory, steps, pointer);
            let has_come = response.gained_focus() && focused_by_key(ui.ctx(), id);
            let has_focus = ctx.memory(|memory| memory.has_focus(id));
            let caret = edited.caret.filter(|_| has_focus);
            let is_lost = caret.is_some_and(|caret| !edited.is_elsewhere && seen(caret) < last.seen - NEARLY);
            let mut follows = last.follows;
            if edited.has_moved || has_come {
                follows = Follows::Page;
            } else if is_lost && follows == Follows::Nothing {
                follows = Follows::Field;
            }
            let caret = caret.map(|caret| (caret, follows));
            if let Some((caret, follows)) = caret
                && follows != Follows::Nothing
            {
                // Behind the one of egui, which leaves no room beside the caret.
                let row = caret.expand2(vec2(0.0, padding));
                ui.scroll_to_rect_animation(row, None, ScrollAnimation::none());
            }
            (response, caret)
        });
        super::kept::keep_in_egui::<egui::scroll_area::State>(&ctx, shown.id);
        let (response, caret) = shown.inner;
        let now = shown.state.clamped_offset().y;
        memory.scrolled = Scrolled {
            offset: now,
            ..Scrolled::default()
        };
        if let Some((caret, follows)) = caret {
            let way = offset - now;
            let row = caret.translate(vec2(0.0, way));
            memory.scrolled.seen = seen(row);
            if self.height(ui, place.width()) != place.height() {
                // When the field gets higher, the caret is in its new place only in the next pass.
                memory.scrolled.follows = follows;
            }
            let row = row.intersect(place);
            if follows == Follows::Page && row.height() > 0.0 {
                ui.scroll_to_rect_animation(row, None, ScrollAnimation::none());
            }
            if follows != Follows::Nothing && way != 0.0 {
                ctx.request_discard("a text field follows its caret");
                ctx.request_repaint();
            }
        }
        response
    }

    /// Takes out of the events of this frame what this field must not see, or not so, and marks each Enter that
    /// submits. Gives back what they were, because they belong to everybody.
    ///
    /// Without the focus, there is no composition. A text can still come from a screen reader, and from a press with
    /// the wheel of a mouse.
    fn change_events(
        &mut self,
        ui: &Ui,
        id: Id,
        memory: &mut Memory,
        steps: &mut Steps,
        lifts: &[usize],
        share: Option<&Share>,
    ) -> Option<Vec<Event>> {
        if !ui.is_enabled() {
            return None;
        }
        let ctx = ui.ctx();
        let events = ctx.input(|input| input.events.clone());
        let is_one = matches!(self.lines, Lines::One { .. });
        let has_focus = ctx.memory(|memory| memory.has_focus(id));
        let mut focused = share.map_or(has_focus, |share| share.had);
        // An Enter that has just brought the focus here was meant for something else.
        let mut submits = is_one && !self.read_only && ctx.memory(|memory| memory.had_focus_last_frame(id));
        let mut changed = Vec::with_capacity(events.len());
        let from_window = ctx.layer_transform_from_global(ui.layer_id());
        let origin = memory.origin.unwrap_or(ui.max_rect().min + self.look.padding);
        let in_text = |at: Pos2| from_window.map_or(at, |transform| transform * at) - origin;
        for (index, event) in events.iter().enumerate() {
            match share.and_then(|share| share.turn(index)) {
                Some(turn) if !turn.comes() => focused = false,
                Some(turn) => {
                    focused = true;
                    submits = is_one && !self.read_only;
                    if let Turn::Press(at) = turn {
                        changed.push(steps.mark(Mark::Point(in_text(at))));
                    }
                }
                None => {}
            }
            let is_said = is_said_by(event, events.get(index + 1)) || *event == marker();
            let is_lost = memory.composition.is_lost && matches!(event, Event::Ime(_));
            if is_said || is_lost || self.read_only && changes_the_text(event) {
                continue;
            }
            let event = if is_one {
                on_one_line(event)
            } else {
                Some(event.clone())
            };
            let Some(mut event) = event else {
                continue;
            };
            // egui takes only the first middle paste, after all the keys. Instead move the caret in its
            // turn, then let egui paste normally. The press is where the text was seen, also when scrolled.
            if let Event::MiddleClickPaste { pos, text } = event {
                let Some(target) = Pointer::paste_target(ctx, pos) else {
                    continue;
                };
                if target != id {
                    // The following keys belong to that field, even if it has yet to be drawn.
                    focused = false;
                    continue;
                }
                ctx.memory_mut(|memory| {
                    memory.request_focus(id);
                    memory.interrupt_ime();
                });
                focused = true;
                submits = is_one;
                changed.push(steps.mark(Mark::Point(in_text(pos))));
                event = Event::Paste(text);
            }
            // egui takes only the last SetValue, before all the keys. With the focus it is a replacement
            // of everything. Without it the editor takes no keys, so note each value before the layout.
            if let Event::AccessKitActionRequest(request) = &mut event
                && request.action == Action::SetValue
                && request.target_node == id.accesskit_id()
                && request.target_tree == accesskit::TreeId::ROOT
                && let Some(ActionData::Value(value)) = &request.data
                && !self.read_only
            {
                if focused {
                    changed.push(steps.mark(Mark::All));
                    request.action = Action::ReplaceSelectedText;
                } else {
                    self.value.clone_from(&value.to_string());
                    steps.see(self.value);
                    let end = egui::text::CCursorRange::select_all_str(self.value).primary;
                    memory
                        .edit
                        .cursor
                        .set_char_range(Some(egui::text::CCursorRange::one(end)));
                }
            }
            let is_lift = lifts.contains(&index);
            if is_lift && !focused {
                memory.select_nothing();
            }
            if !focused || memory.composition.takes(&event) {
                continue;
            }
            let is_enter = is_enter(&event);
            changed.push(event);
            if is_lift {
                // Its letters stay, and what still comes of the word does not.
                memory.composition.is_lost |= memory.composition.letters.is_some();
                changed.push(steps.mark(Mark::Nothing));
            }
            if submits && is_enter {
                changed.push(steps.mark(Mark::Submit));
            }
        }
        if changed == events {
            return None;
        }
        ctx.input_mut(|input| input.events = changed);
        Some(events)
    }

    /// Nothing of the style of the application, which stays as it is.
    fn style(&self, caret: &Caret) -> Style {
        let TextFieldLook {
            text_color,
            placeholder_color,
            caret: color,
            selection,
            ..
        } = self.look;
        let mut style = Style::default();
        let visuals = &mut style.visuals;
        visuals.text_cursor = TextCursorStyle {
            stroke: if caret.is_on {
                Stroke::new(CARET, color32(color))
            } else {
                Stroke::NONE
            },
            // `Caret` does that, which begins with the focus.
            blink: false,
            ..TextCursorStyle::default()
        };
        visuals.selection.bg_fill = color32(selection);
        visuals.selection.stroke.color = color32(text_color);
        let composed = &mut visuals.ime_composition;
        composed.active_underline_stroke.color = color32(text_color);
        composed.inactive_underline_stroke.color = color32(placeholder_color);
        // The frame dims.
        visuals.disabled_alpha = 1.0;
        style.spacing.item_spacing = Vec2::ZERO;
        style.spacing.scroll = ScrollStyle {
            fade: ScrollFadeStyle {
                strength: 0.0,
                ..ScrollFadeStyle::default()
            },
            ..ScrollStyle::floating()
        };
        style
    }

    fn announce(&self, ui: &Ui, id: Id, rect: Rect, field: &FieldScope, beside: Option<String>) {
        let name = field.label.as_deref().or(self.label);
        if name.is_none() {
            needs_a_name(ui.ctx(), id, self.component);
        }
        ui.ctx().accesskit_node_builder(id, |node| {
            if let Some(name) = name {
                node.set_label(name);
            }
            match self.placeholder {
                Some(placeholder) => node.set_placeholder(placeholder),
                None => node.clear_placeholder(),
            }
            if self.invalid {
                node.set_invalid(Invalid::True);
            }
            // Of a text that scrolls, egui gives the place of all of it.
            let [min, max] = [rect.min, rect.max].map(|at| [f64::from(at.x), f64::from(at.y)]);
            node.set_bounds(accesskit::Rect::new(min[0], min[1], max[0], max[1]));
        });
        field.announce_with(ui, id, beside.as_deref());
    }
}

/// Cuts what was painted since `from` above and below `inner`. The place in which the pointer presses the text is
/// that of the clip of egui, so that one cannot be smaller. A caret stands out of its row a little, and is whole
/// where the row is.
fn cut(ui: &Ui, from: ShapeIdx, inner: Rect, has_whole_caret: bool) {
    let to = next_shape(ui.ctx(), ui.layer_id());
    ui.ctx().graphics_mut(|graphics| {
        let shapes = graphics.entry(ui.layer_id());
        for index in from.0..to.0 {
            shapes.mutate_shape(ShapeIdx(index), |clipped| {
                let is_line = matches!(clipped.shape, egui::Shape::LineSegment { .. });
                if !(is_line && has_whole_caret) {
                    let clip = &mut clipped.clip_rect;
                    clip.min.y = clip.min.y.max(inner.top());
                    clip.max.y = clip.max.y.min(inner.bottom());
                }
            });
        }
    });
}

/// What came of the `TextEdit`.
struct Edited {
    /// The row of the caret at the place of the caret, in the window.
    caret: Option<Rect>,
    /// Whether it stands behind another letter than before.
    is_elsewhere: bool,
    /// The same, and not because the pointer drags it.
    has_moved: bool,
}

/// The caret blinks from the moment on in which the field gets the focus, and from each key and press anew. That
/// of egui does so only after a change of the text, so behind Tab it may be away at first.
struct Caret {
    /// When it began, in seconds.
    since: f64,
    now: f64,
    is_on: bool,
    /// Whether it blinks at all. The application may have switched that off for its own.
    blinks: bool,
}

impl Caret {
    fn cycle() -> Range<f64> {
        let TextCursorStyle {
            on_duration,
            off_duration,
            ..
        } = TextCursorStyle::default();
        f64::from(on_duration)..f64::from(on_duration + off_duration)
    }

    /// `since` is that of the last frame, if it had the focus.
    fn now(ui: &Ui, since: Option<f64>) -> Self {
        let (now, is_touched) = ui.input(|input| {
            let touches = |event: &Event| {
                matches!(
                    event,
                    Event::Key { pressed: true, .. } | Event::Text(_) | Event::Paste(_) | Event::Ime(_)
                )
            };
            let is_touched = input.pointer.any_down() || input.events.iter().any(touches);
            (input.time, is_touched)
        });
        let since = since.filter(|_| !is_touched).unwrap_or(now);
        let Range { start: off, end } = Self::cycle();
        let blinks = ui.visuals().text_cursor.blink;
        Self {
            since,
            now,
            is_on: !blinks || (now - since) % end < off,
            blinks,
        }
    }

    /// Asks for the frame in which it comes or goes next. In a window that the user is not in, it is not there.
    fn go_on(&self, ctx: &Context) {
        if self.blinks && ctx.input(|input| input.focused) {
            let Range { start: off, end } = Self::cycle();
            let at = (self.now - self.since) % end;
            let next = if self.is_on { off } else { end };
            ctx.request_repaint_after(Duration::from_secs_f64(next - at));
        }
    }
}

/// Lays out a text as it is typed, with the space at its end. A field of one line has no other one, whatever the
/// application sets.
fn lay_out(ui: &Ui, text: &str, style: TextStyle, lines: Lines, width: f32) -> Arc<Galley> {
    match lines {
        Lines::One { password: true, .. } => {
            let dots: String = text.chars().map(|_| PASSWORD_REPLACEMENT_CHAR).collect();
            plain_lay_out(ui, &dots, style, lines, width)
        }
        _ => plain_lay_out(ui, text, style, lines, width),
    }
}

/// The same with the letters of a password, for its placeholder.
fn plain_lay_out(ui: &Ui, text: &str, style: TextStyle, lines: Lines, width: f32) -> Arc<Galley> {
    let mut job: LayoutJob;
    match lines {
        Lines::One { .. } => job = text_job(ui, &text.replace(['\r', '\n'], " "), style),
        Lines::Several { .. } => {
            job = text_job(ui, text, style);
            job.wrap.max_width = width.max(0.0);
        }
    }
    job.keep_trailing_whitespace = true;
    ui.painter().layout_job(job)
}
