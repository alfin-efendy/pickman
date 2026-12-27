//! What the pages and the frame draw with. The components of the kit are built later, so these small
//! parts stand in for them, in the same values.

use eframe::egui::text::LayoutJob;
use eframe::egui::{
    CornerRadius, Label, Layout, Rect, Response, Role, Sense, Stroke, StrokeKind, Ui, UiBuilder, WidgetInfo,
    vec2,
};
use pickman_egui::theme::{Kind, TextStyle, Transition, color32, moving};
use pickman_egui::{Color, Theme};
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

/// A pill that is pressed. `chosen` is given where it is one of several to choose from.
pub fn pill(ui: &mut Ui, text: &str, role: Role, chosen: Option<bool>) -> Response {
    let theme = Theme::of(ui.ctx());
    let (colors, space) = (&theme.colors, &theme.space);
    let is_chosen = chosen == Some(true);
    let ink = if is_chosen {
        colors.primary_on
    } else {
        colors.foreground
    };
    let format = theme.format(TextStyle::Label, ink);
    let galley = ui
        .painter()
        .layout_job(LayoutJob::single_section(text.to_owned(), format));
    let height = Control::BASE.pointer_sm.max(galley.size().y);
    let (rect, response) =
        ui.allocate_exact_size(vec2(galley.size().x + 2.0 * space.s12, height), Sense::click());
    response.widget_info(|| match chosen {
        Some(chosen) => WidgetInfo::selected(role, true, chosen, text),
        None => WidgetInfo::labeled(role, true, text),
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
    let radius = CornerRadius::from(theme.radius.full);
    let painter = ui.painter();
    painter.rect_filled(rect, radius, color32(fill));
    if is_chosen {
        let line = Stroke::new(1.0, color32(colors.primary_outline));
        painter.rect_stroke(rect, radius, line, StrokeKind::Inside);
    }
    if response.has_focus() {
        // 2 wide, with a gap of 2.
        let line = Stroke::new(space.s2, color32(colors.ring));
        painter.rect_stroke(rect.expand(space.s2), radius, line, StrokeKind::Outside);
    }
    painter.galley(
        rect.center() - galley.size() / 2.0,
        galley,
        color32(colors.foreground),
    );
    response
}

/// One of several values to choose from. Gives the one that was pressed.
pub fn switch<'a>(
    ui: &mut Ui,
    name: &str,
    labels: impl IntoIterator<Item = (&'a str, bool)>,
) -> Option<usize> {
    let theme = Theme::of(ui.ctx());
    let mut pressed = None;
    stack(ui, theme.space.s4, |ui| {
        let title = write(ui, TextStyle::Caption, theme.colors.muted_foreground, name);
        let group = UiBuilder::new().accessibility_role(Role::RadioGroup);
        ui.scope_builder(group, |ui| {
            ui.ctx().accesskit_node_builder(ui.unique_id(), |node| {
                node.push_labelled_by(title.id.accesskit_id());
            });
            ui.horizontal_wrapped(|ui| {
                // Two focus lines beside each other do not touch.
                ui.spacing_mut().item_spacing = vec2(theme.space.s8, theme.space.s8);
                for (index, (label, chosen)) in labels.into_iter().enumerate() {
                    if pill(ui, label, Role::RadioButton, Some(chosen)).clicked() {
                        pressed = Some(index);
                    }
                }
            });
        });
    });
    pressed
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
