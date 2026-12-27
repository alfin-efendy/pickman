//! Every spring and every curve, in motion. Both go there and back for ever, and rest at their end
//! under reduced motion.

use eframe::egui::{CornerRadius, Sense, Stroke, Ui, pos2, vec2};
use pickman_egui::Theme;
use pickman_egui::theme::{Kind, Spring, TextStyle, Transition, color32, looping, moving};
use pickman_tokens::Motion;

use super::{Example, Page};
use crate::parts::{grid, stack, write};

pub const PAGE: Page = Page {
    name: "motion",
    examples: &[
        Example {
            name: "springs",
            moves: true,
            draw: springs,
        },
        Example {
            name: "curves",
            moves: true,
            draw: curves,
        },
    ],
};

/// The seven springs with their names, from the three tokens of each.
macro_rules! springs {
    ($motion:expr, $($name:ident: $stiffness:ident $damping:ident $mass:ident,)*) => {
        [$((stringify!($name), Spring {
            stiffness: $motion.$stiffness,
            damping: $motion.$damping,
            mass: $motion.$mass,
        })),*]
    };
}

fn springs(ui: &mut Ui) {
    let motion = Theme::of(ui.ctx()).motion;
    #[rustfmt::skip]
    let springs = springs! {
        motion,
        press: spring_press_stiffness spring_press_damping spring_press_mass,
        swap: spring_swap_stiffness spring_swap_damping spring_swap_mass,
        glide: spring_glide_stiffness spring_glide_damping spring_glide_mass,
        pill: spring_pill_stiffness spring_pill_damping spring_pill_mass,
        unroll: spring_unroll_stiffness spring_unroll_damping spring_unroll_mass,
        panel: spring_panel_stiffness spring_panel_damping spring_panel_mass,
        sheet: spring_sheet_stiffness spring_sheet_damping spring_sheet_mass,
    };
    // Half of the time at each end, long enough for the slowest spring to settle.
    let turn = looping(
        ui.ctx(),
        ui.unique_id().with("turn"),
        &[0.0, 1.0],
        motion.duration_d300 * 8,
        motion.curve_in_out,
    );
    let end = if turn < 0.5 { 0.0 } else { 1.0 };
    let id = ui.unique_id();
    tracks(ui, springs.len(), |ui, index| {
        let (name, spring) = springs[index];
        let Spring {
            stiffness,
            damping,
            mass,
        } = spring;
        let at = moving(
            ui.ctx(),
            id.with(name),
            end,
            Transition::Spring(spring),
            Kind::Place,
        );
        let values = format!("stiffness {stiffness}, damping {damping}, mass {mass}");
        (name, values, at)
    });
}

fn curves(ui: &mut Ui) {
    let Motion {
        curve_out,
        curve_standard,
        curve_in_out,
        duration_d300,
        ..
    } = Theme::of(ui.ctx()).motion;
    let curves = [
        ("out", curve_out),
        ("standard", curve_standard),
        ("in_out", curve_in_out),
    ];
    let id = ui.unique_id();
    tracks(ui, curves.len(), |ui, index| {
        let (name, curve) = curves[index];
        // It waits as long at each end as it is on its way.
        let there_and_back = [1.0, 1.0, 0.0, 0.0, 1.0];
        let duration = duration_d300 * (there_and_back.len() as u32 - 1);
        let at = looping(ui.ctx(), id.with(name), &there_and_back, duration, curve);
        let values = format!("{}, {}, {}, {}", curve.x1, curve.y1, curve.x2, curve.y2);
        (name, values, at)
    });
}

/// One track for each, with a dot that stands where `at` says: 0 at the start, 1 at the end.
fn tracks(ui: &mut Ui, count: usize, mut at: impl FnMut(&Ui, usize) -> (&'static str, String, f32)) {
    let theme = Theme::of(ui.ctx());
    let (colors, space) = (&theme.colors, &theme.space);
    grid(ui, f32::INFINITY, count, |ui, index| {
        let (name, values, at) = at(ui, index);
        stack(ui, space.s6, |ui| {
            write(ui, TextStyle::Code, colors.foreground, name);
            write(ui, TextStyle::Caption, colors.muted_foreground, values);
            let size = vec2(ui.available_width(), space.s24);
            let (track, _) = ui.allocate_exact_size(size, Sense::empty());
            let radius = CornerRadius::from(theme.radius.full);
            ui.painter().rect_filled(track, radius, color32(colors.hover));
            let half = track.height() / 2.0;
            let way = track.width() - track.height();
            let center = pos2(track.left() + half + way * at, track.center().y);
            let line = Stroke::new(1.0, color32(colors.primary_outline));
            // The line lies inside the edge, and egui draws it on both sides of its circle.
            let radius = half - line.width / 2.0;
            ui.painter()
                .circle(center, radius, color32(colors.primary_fill), line);
        });
    });
}
