//! What the pages and the frame draw with. The components of the kit are built later, so these small
//! parts stand in for them, in the same values.

use std::sync::Arc;

use eframe::egui::text::LayoutJob;
use eframe::egui::{
    CornerRadius, Galley, Label, Layout, Rect, Response, Role, Sense, Stroke, StrokeKind, Ui, UiBuilder,
    WidgetInfo, vec2,
};
use pickman_egui::theme::{Kind, TextStyle, Transition, color32, moving, paint_icon};
use pickman_egui::{Color, Icon, Theme};
use pickman_tokens::Control;

/// Draws one below the other with a gap between them.
pub fn stack<R>(ui: &mut Ui, gap: f32, draw: impl FnOnce(&mut Ui) -> R) -> R {
    let stacked = ui.scope(|ui| {
        ui.spacing_mut().item_spacing = vec2(0.0, gap);
        ui.spacing_mut().interact_size = vec2(0.0, 0.0);
        draw(ui)
    });
    stacked.inner
}

/// Draws `count` cells in as many columns as fit, each at least `least` wide.
pub fn grid(ui: &mut Ui, least: f32, count: usize, mut draw: impl FnMut(&mut Ui, usize)) {
    let gap = Theme::of(ui.ctx()).space.s16;
    let room = ui.available_width();
    let columns = (((room + gap) / (least + gap)) as usize).max(1);
    let width = (room - gap * (columns - 1) as f32) / columns as f32;
    stack(ui, gap, |ui| {
        for row in 0..count.div_ceil(columns) {
            ui.horizontal_top(|ui| {
                ui.spacing_mut().item_spacing.x = gap;
                for index in (row * columns..count).take(columns) {
                    ui.allocate_ui_with_layout(vec2(width, 0.0), Layout::default(), |ui| {
                        ui.set_width(width);
                        stack(ui, 0.0, |ui| draw(ui, index));
                    });
                }
            });
        }
    });
}

/// A text that wraps, in a style of the kit.
pub fn write(ui: &mut Ui, style: TextStyle, color: Color, text: impl Into<String>) -> Response {
    let format = Theme::of(ui.ctx()).format(style, color);
    ui.add(Label::new(LayoutJob::single_section(text.into(), format)))
}

/// A text that a screen reader announces as a heading.
pub fn heading(ui: &mut Ui, style: TextStyle, level: usize, text: &str) {
    let color = Theme::of(ui.ctx()).colors.foreground;
    let response = write(ui, style, color, text);
    ui.ctx().accesskit_node_builder(response.id, |node| {
        node.set_role(Role::Heading);
        node.set_level(level);
        node.set_label(text);
    });
}

/// What stands before the words of something that is pressed.
#[derive(Clone, Copy)]
pub enum Mark {
    /// The chevron, turned back to where one came from.
    Back,
    /// An accent, as a dot in its colour.
    Accent(Color),
}

/// What somebody can press in the frame.
pub struct Press<'a> {
    pub text: &'a str,
    pub role: Role,
    /// Given where it is one of several to choose from.
    pub chosen: Option<bool>,
    pub mark: Option<Mark>,
    /// Whether it is a row as wide as the page. Else it is a pill as wide as its words.
    pub is_row: bool,
}

impl<'a> Press<'a> {
    #[must_use]
    pub const fn new(text: &'a str, role: Role) -> Self {
        Self {
            text,
            role,
            chosen: None,
            mark: None,
            is_row: false,
        }
    }

    /// The words, and the room for what stands before them.
    fn content(&self, ui: &Ui, ink: Color) -> (Arc<Galley>, f32) {
        let theme = Theme::of(ui.ctx());
        let format = theme.format(TextStyle::Label, ink);
        let job = LayoutJob::single_section(self.text.to_owned(), format);
        let before = self.mark.map_or(0.0, |mark| {
            MARK + match mark {
                Mark::Back => theme.space.s8,
                Mark::Accent(_) => theme.space.s6,
            }
        });
        (ui.painter().layout_job(job), before)
    }

    /// How wide a pill is.
    fn width(&self, ui: &Ui) -> f32 {
        let theme = Theme::of(ui.ctx());
        let (words, before) = self.content(ui, theme.colors.foreground);
        before + words.size().x + 2.0 * theme.space.s12
    }

    pub fn show(self, ui: &mut Ui) -> Response {
        let theme = Theme::of(ui.ctx());
        let (colors, space) = (&theme.colors, &theme.space);
        let is_chosen = self.chosen == Some(true);
        let ink = if is_chosen {
            colors.primary_on
        } else {
            colors.foreground
        };
        let (words, before) = self.content(ui, ink);
        let (least, padding, radius, width) = if self.is_row {
            let least = Control::BASE.pointer_md;
            (least, space.s16, theme.radius.row, ui.available_width())
        } else {
            let least = Control::BASE.pointer_sm;
            (least, space.s12, theme.radius.full, self.width(ui))
        };
        let height = least.max(words.size().y);
        let (rect, response) = ui.allocate_exact_size(vec2(width, height), Sense::click());
        response.widget_info(|| match self.chosen {
            Some(chosen) => WidgetInfo::selected(self.role, true, chosen, self.text),
            None => WidgetInfo::labeled(self.role, true, self.text),
        });
        if response.gained_focus() {
            response.scroll_to_me(None);
        }

        let target = if is_chosen {
            colors.primary_fill
        } else if response.is_pointer_button_down_on() {
            colors.pressed
        } else if response.hovered() {
            colors.hover
        } else {
            Color { a: 0, ..colors.hover }
        };
        let fade = Transition::Timed {
            duration: theme.motion.duration_d160,
            curve: theme.motion.curve_standard,
        };
        let fill = moving(ui.ctx(), response.id.with("fill"), target, fade, Kind::Look);
        let radius = CornerRadius::from(radius);
        let painter = ui.painter();
        painter.rect_filled(rect, radius, color32(fill));
        let line = if is_chosen {
            colors.primary_outline
        } else {
            colors.border_strong
        };
        let line = Stroke::new(1.0, color32(line));
        painter.rect_stroke(rect, radius, line, StrokeKind::Inside);
        if response.has_focus() {
            // 2 wide, with a gap of 2.
            let line = Stroke::new(space.s2, color32(colors.ring));
            painter.rect_stroke(rect.expand(space.s2), radius, line, StrokeKind::Outside);
        }
        let start = rect.left_center() + vec2(padding, 0.0);
        if let Some(mark) = self.mark {
            let place = Rect::from_center_size(start + vec2(MARK / 2.0, 0.0), vec2(MARK, MARK));
            mark.paint(ui, place, is_chosen, ink);
        }
        let words_at = start + vec2(before, -words.size().y / 2.0);
        painter.galley(words_at, words, color32(ink));
        response
    }
}

/// The side of an icon, and of the place that a dot stands in.
const MARK: f32 = 16.0;

impl Mark {
    /// The colour of a chosen accent would not show on itself, so a check stands in its place.
    fn paint(self, ui: &Ui, place: Rect, is_chosen: bool, ink: Color) {
        let painter = ui.painter();
        match self {
            Self::Accent(_) if is_chosen => paint_icon(ui, Icon::Check, place, ink),
            Self::Accent(color) => {
                let radius = Theme::of(ui.ctx()).space.s12 / 2.0;
                painter.circle_filled(place.center(), radius, color32(color));
            }
            Self::Back => {
                // The chevron of the kit points down.
                let points = [(10.0, 4.0), (6.0, 8.0), (10.0, 12.0)];
                let points = points.map(|(x, y)| place.min + vec2(x, y));
                painter.line(points.to_vec(), Stroke::new(1.5, color32(ink)));
            }
        }
    }
}

/// Something to choose: its name and its entries.
pub struct Switch<'a> {
    pub name: &'a str,
    pub entries: Vec<Press<'a>>,
}

/// Switches beside each other, each with its place in the list and its width, and what they take together.
type Row<'a> = (f32, Vec<(usize, f32, Switch<'a>)>);

/// Draws the switches beside each other, and below each other where there is no room. Gives the switch
/// and the entry that were pressed.
pub fn switches(ui: &mut Ui, all: Vec<Switch<'_>>) -> Option<(usize, usize)> {
    let space = Theme::of(ui.ctx()).space;
    let room = ui.available_width();
    let mut rows: Vec<Row<'_>> = Vec::new();
    for (index, one) in all.into_iter().enumerate() {
        let entries: f32 = one.entries.iter().map(|entry| entry.width(ui)).sum();
        // One more, so that rounding wraps nothing.
        let width = entries + space.s8 * one.entries.len().saturating_sub(1) as f32 + 1.0;
        let width = width.min(room);
        match rows.last_mut() {
            Some((taken, row)) if *taken + space.s32 + width <= room => {
                *taken += space.s32 + width;
                row.push((index, width, one));
            }
            _ => rows.push((width, vec![(index, width, one)])),
        }
    }
    let mut pressed = None;
    stack(ui, space.s12, |ui| {
        for (_, row) in rows {
            ui.horizontal_top(|ui| {
                ui.spacing_mut().item_spacing.x = space.s32;
                for (index, width, one) in row {
                    ui.allocate_ui_with_layout(vec2(width, 0.0), Layout::default(), |ui| {
                        ui.set_width(width);
                        if let Some(entry) = one.show(ui) {
                            pressed = Some((index, entry));
                        }
                    });
                }
            });
        }
    });
    pressed
}

impl Switch<'_> {
    /// Gives the entry that was pressed.
    fn show(self, ui: &mut Ui) -> Option<usize> {
        let theme = Theme::of(ui.ctx());
        let muted = theme.colors.muted_foreground;
        let mut pressed = None;
        stack(ui, theme.space.s6, |ui| {
            let title = write(ui, TextStyle::Caption, muted, self.name);
            let group = UiBuilder::new().accessibility_role(Role::RadioGroup);
            ui.scope_builder(group, |ui| {
                ui.ctx().accesskit_node_builder(ui.unique_id(), |node| {
                    node.push_labelled_by(title.id.accesskit_id());
                });
                ui.horizontal_wrapped(|ui| {
                    // Two focus lines beside each other do not touch.
                    ui.spacing_mut().item_spacing = vec2(theme.space.s8, theme.space.s8);
                    for (index, entry) in self.entries.into_iter().enumerate() {
                        if entry.show(ui).clicked() {
                            pressed = Some(index);
                        }
                    }
                });
            });
        });
        pressed
    }
}

/// A box of a size with a fill and the thin line around it.
pub fn swatch(ui: &mut Ui, width: f32, height: f32, radius: f32, fill: Color) -> Rect {
    let theme = Theme::of(ui.ctx());
    let (rect, _) = ui.allocate_exact_size(vec2(width, height), Sense::empty());
    let radius = CornerRadius::from(radius);
    let line = Stroke::new(1.0, color32(theme.colors.border_strong));
    ui.painter().rect_filled(rect, radius, color32(fill));
    ui.painter().rect_stroke(rect, radius, line, StrokeKind::Inside);
    rect
}
