//! Every token and every icon, with the values that are in force.

use eframe::egui::{CornerRadius, Sense, Stroke, StrokeKind, Ui, UiBuilder, vec2};
use pickman_egui::theme::{TextStyle, color32, paint_icon, soft_shadow};
use pickman_egui::{Color, Icon, Theme};
use pickman_tokens::{Breakpoint, Colors, Control, Motion, Opacity, Radius, Shadow, Space, Text};

use super::{Example, Page};
use crate::parts::{grid, stack, swatch, write};

pub const PAGE: Page = Page {
    name: "tokens",
    examples: &[
        Example {
            name: "colors",
            moves: false,
            draw: colors,
        },
        Example {
            name: "text",
            moves: false,
            draw: text,
        },
        Example {
            name: "signs",
            moves: false,
            draw: signs,
        },
        Example {
            name: "sizes",
            moves: false,
            draw: sizes,
        },
        Example {
            name: "shadows",
            moves: false,
            draw: shadows,
        },
        Example {
            name: "icons",
            moves: false,
            draw: icons,
        },
    ],
};

/// The tokens of a group with their names. A token that is missing here does not compile.
macro_rules! tokens {
    ($group:expr, $Group:ident { $($name:ident),* $(,)? } $(, without $($left_out:ident),*)?) => {{
        let $Group { $($name,)* $($($left_out: _,)*)? } = $group;
        [$((stringify!($name), $name)),*]
    }};
}

/// The width of a cell that holds the longest name beside its swatch, and of one that holds a shadow.
const CELL: f32 = 224.0;
const SHADOW: f32 = 260.0;

fn colors(ui: &mut Ui) {
    let theme = Theme::of(ui.ctx());
    #[rustfmt::skip]
    let all = tokens!(theme.colors, Colors {
        background, card, foreground, muted_foreground, border, border_strong, outline, ring,
        hover, pressed, selection, scrim,
        primary_fill, primary_on, primary_hover, primary_pressed,
        primary_tint, primary_tint_hover, primary_text, primary_outline,
        destructive_fill, destructive_on, destructive_hover, destructive_pressed,
        destructive_tint, destructive_tint_hover, destructive_text, destructive_outline,
        success_fill, success_on, success_hover, success_pressed,
        success_tint, success_tint_hover, success_text, success_outline,
        warning_fill, warning_on, warning_hover, warning_pressed,
        warning_tint, warning_tint_hover, warning_text, warning_outline,
    });
    stack(ui, theme.space.s32, |ui| {
        let is_of = |name: &str, family: &str| name.split('_').next() == Some(family);
        let families = ["primary", "destructive", "success", "warning"];
        let page = all
            .iter()
            .filter(|(name, _)| !families.iter().any(|family| is_of(name, family)));
        colors_together(ui, page.copied().collect());
        for family in families {
            let members = all.iter().filter(|(name, _)| is_of(name, family));
            colors_together(ui, members.copied().collect());
        }
    });
}

fn colors_together(ui: &mut Ui, colors: Vec<(&str, Color)>) {
    let theme = Theme::of(ui.ctx());
    grid(ui, CELL, colors.len(), |ui, index| {
        let (name, color) = colors[index];
        ui.horizontal_top(|ui| {
            let side = Control::BASE.pointer_md;
            swatch(ui, side, side, theme.radius.row, color);
            ui.add_space(theme.space.s12);
            named(ui, name, &hexadecimal(color));
        });
    });
}

/// A colour as the design writes it, with its opacity where it has one.
fn hexadecimal(Color { r, g, b, a }: Color) -> String {
    if a == u8::MAX {
        format!("#{r:02x}{g:02x}{b:02x}")
    } else {
        format!("#{r:02x}{g:02x}{b:02x}{a:02x}")
    }
}

/// The name of a token above its value.
fn named(ui: &mut Ui, name: &str, value: &str) {
    let colors = Theme::of(ui.ctx()).colors;
    ui.vertical(|ui| {
        stack(ui, 0.0, |ui| {
            write(ui, TextStyle::Code, colors.foreground, name);
            write(ui, TextStyle::Caption, colors.muted_foreground, value);
        });
    });
}

fn text(ui: &mut Ui) {
    let theme = Theme::of(ui.ctx());
    #[rustfmt::skip]
    macro_rules! styles {
        ($($Style:ident: $name:ident $family:ident $size:ident $line:ident $weight:ident $tracking:ident,)*) => {{
            let Text { family_sans, family_mono, $($family, $size, $line, $weight, $tracking,)* } = theme.text;
            let styles = [$((
                TextStyle::$Style, stringify!($name), $family, $size, $line, $weight, $tracking,
            )),*];
            ([("family_sans", family_sans), ("family_mono", family_mono)], styles)
        }};
    }
    #[rustfmt::skip]
    let (families, styles) = styles! {
        Display: display display_family display_size display_line display_weight display_tracking,
        Title: title title_family title_size title_line title_weight title_tracking,
        Heading: heading heading_family heading_size heading_line heading_weight heading_tracking,
        Subheading: subheading subheading_family subheading_size subheading_line subheading_weight subheading_tracking,
        Body: body body_family body_size body_line body_weight body_tracking,
        Label: label label_family label_size label_line label_weight label_tracking,
        Caption: caption caption_family caption_size caption_line caption_weight caption_tracking,
        CaptionStrong: caption_strong caption_strong_family caption_strong_size caption_strong_line caption_strong_weight caption_strong_tracking,
        Micro: micro micro_family micro_size micro_line micro_weight micro_tracking,
        Code: code code_family code_size code_line code_weight code_tracking,
    };
    stack(ui, theme.space.s20, |ui| {
        for (style, name, family, size, line, weight, tracking) in styles {
            // The line of `display` is lower than its letters are, so its tails need room below it.
            stack(ui, theme.space.s8, |ui| {
                write(ui, style, theme.colors.foreground, name);
                let family = family.first().copied().unwrap_or_default();
                let values =
                    format!("{family}, {size} on {line}, weight {weight}, tracking {tracking} of the size");
                write(ui, TextStyle::Caption, theme.colors.muted_foreground, values);
            });
        }
        for (name, fonts) in families {
            named(ui, name, &fonts.join(", "));
        }
    });
}

/// The signs that neither font would have by its letters and its punctuation.
fn signs(ui: &mut Ui) {
    let theme = Theme::of(ui.ctx());
    stack(ui, theme.space.s16, |ui| {
        for (name, style) in [("Inter", TextStyle::Body), ("JetBrains Mono", TextStyle::Code)] {
            stack(ui, theme.space.s2, |ui| {
                let signs = "− ™ № ← ↑ → ↓ ↔ ↕ ↖ ↗ ↘ ↙";
                write(ui, style, theme.colors.foreground, signs);
                write(ui, TextStyle::Caption, theme.colors.muted_foreground, name);
            });
        }
    });
}

fn sizes(ui: &mut Ui) {
    let theme = Theme::of(ui.ctx());
    let space = tokens!(
        theme.space,
        Space {
            s2,
            s4,
            s6,
            s8,
            s12,
            s16,
            s20,
            s24,
            s32
        }
    );
    let radius = tokens!(
        theme.radius,
        Radius {
            mark,
            row,
            panel,
            container,
            full
        }
    );
    #[rustfmt::skip]
    let control = tokens!(Control::BASE, Control {
        pointer_sm, pointer_md, pointer_lg, pointer_row, pointer_tab,
        touch_sm, touch_md, touch_lg, touch_row, touch_tab,
    });
    let breakpoint = tokens!(Breakpoint::BASE, Breakpoint { compact });
    let opacity = tokens!(Opacity::BASE, Opacity { disabled });
    let Motion {
        duration_d120,
        duration_d160,
        duration_d200,
        duration_d300,
        ..
    } = theme.motion;
    let durations = [
        ("duration_d120", duration_d120),
        ("duration_d160", duration_d160),
        ("duration_d200", duration_d200),
        ("duration_d300", duration_d300),
    ];

    let side = theme.space.s32 * 2.0;
    let fill = theme.colors.primary_fill;
    stack(ui, theme.space.s32, |ui| {
        grid(ui, side * 2.0, space.len(), |ui, index| {
            let (name, value) = space[index];
            let (rect, _) = ui.allocate_exact_size(vec2(value, theme.space.s16), Sense::empty());
            ui.painter().rect_filled(rect, CornerRadius::ZERO, color32(fill));
            named(ui, name, &value.to_string());
        });
        grid(ui, side * 2.0, radius.len(), |ui, index| {
            let (name, value) = radius[index];
            swatch(ui, side, side, value, theme.colors.card);
            named(ui, name, &value.to_string());
        });
        grid(ui, side * 2.0, control.len(), |ui, index| {
            let (name, value) = control[index];
            swatch(ui, side * 2.0, value, theme.radius.full, theme.colors.card);
            named(ui, name, &value.to_string());
        });
        grid(ui, side * 2.0, opacity.len(), |ui, index| {
            let (name, value) = opacity[index];
            ui.scope(|ui| {
                ui.set_opacity(value);
                swatch(ui, side, side, theme.radius.row, fill);
            });
            named(ui, name, &value.to_string());
        });
        grid(ui, side * 2.0, breakpoint.len(), |ui, index| {
            let (name, value) = breakpoint[index];
            named(ui, name, &value.to_string());
        });
        grid(ui, side * 2.0, durations.len(), |ui, index| {
            let (name, value) = durations[index];
            named(ui, name, &format!("{} ms", value.as_millis()));
        });
    });
}

fn shadows(ui: &mut Ui) {
    let theme = Theme::of(ui.ctx());
    let shadows = tokens!(theme.shadow, Shadow { panel, dialog });
    grid(ui, SHADOW, shadows.len(), |ui, index| {
        let (name, shadow) = shadows[index];
        let around = theme.space.s32;
        let size = vec2(ui.available_width(), around * 6.0);
        let (place, _) = ui.allocate_exact_size(size, Sense::empty());
        let rect = place.shrink(around);
        let radius = CornerRadius::from(theme.radius.panel);
        let line = Stroke::new(1.0, color32(theme.colors.border));
        let painter = ui.painter();
        painter.add(soft_shadow(shadow, rect, theme.radius.panel));
        painter.rect_filled(rect, radius, color32(theme.colors.background));
        painter.rect_stroke(rect, radius, line, StrokeKind::Inside);
        let inside = UiBuilder::new().max_rect(rect.shrink(theme.space.s16));
        ui.scope_builder(inside, |ui| {
            let (x, y) = (shadow.offset_x, shadow.offset_y);
            let values = format!("{x} {y}, blur {}, spread {}", shadow.blur, shadow.spread);
            named(ui, name, &format!("{values}, {}", hexadecimal(shadow.color)));
        });
    });
}

fn icons(ui: &mut Ui) {
    let theme = Theme::of(ui.ctx());
    let least = theme.space.s32 * 4.0;
    grid(ui, least, Icon::ALL.len(), |ui, index| {
        let icon = Icon::ALL[index];
        ui.horizontal_top(|ui| {
            // As large as beside a text, and twice that.
            for side in [theme.space.s16, theme.space.s32] {
                let (rect, _) = ui.allocate_exact_size(vec2(side, side), Sense::empty());
                paint_icon(ui, icon, rect, theme.colors.foreground);
                ui.add_space(theme.space.s8);
            }
        });
        write(ui, TextStyle::Code, theme.colors.foreground, format!("{icon:?}"));
    });
}
