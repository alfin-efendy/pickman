//! The theme: what an application sets, and what every component reads.
//!
//! ```
//! use pickman_egui::{Color, Mode, Theme};
//!
//! # let ctx = egui::Context::default();
//! let theme = Theme {
//!     mode: Mode::Dark,
//!     primary: Color::new(0x02, 0x85, 0xf7, 0xff).into(),
//!     ..Theme::default()
//! };
//! theme.apply(&ctx);
//! assert_eq!(Theme::of(&ctx).colors.primary_fill, Color::new(0x02, 0x85, 0xf7, 0xff));
//! ```

mod fonts;
mod icon;
mod kit;
mod movement;
mod report;
mod shadow;
mod text;
mod touched;

use std::sync::Arc;

use egui::{Color32, Context, FontFamily};
use pickman_tokens::{Colors, Motion, Radius, Shadow, Space, Text};

use fonts::{Bound, Font};
use kit::with_kit;

pub use icon::paint_icon;
pub(crate) use movement::remembered_movements;
pub use movement::{Kind, Loop, Moves, frame_time, looping, moving, requests_of_loops, rest_loops};
pub use pickman_behavior::accent::Mode as ModeInForce;
pub use pickman_behavior::spring::{Spring, Transition};
pub use pickman_behavior::words::Words;
pub use pickman_tokens::Color;
pub use pickman_tokens::icons::Icon;
pub use report::report;
pub use shadow::soft_shadow;
pub use text::TextStyle;
pub use touched::pointer_was_last;

/// The five things that an application sets, at the start and while it runs.
#[derive(Clone, Debug, PartialEq)]
pub struct Theme {
    pub mode: Mode,
    pub primary: Primary,
    pub motion: MotionPreference,
    pub words: Words,
    pub fonts: Fonts,
}

/// Light or dark, or as the system has it.
#[derive(Clone, Copy, Debug, Default, Eq, PartialEq, Hash)]
pub enum Mode {
    #[default]
    System,
    Light,
    Dark,
}

/// The accent: one colour for both modes, or one for each. A colour with transparency is refused.
///
/// The accent of the kit itself is near-black in light and near-white in dark.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct Primary {
    pub light: Color,
    pub dark: Color,
}

/// `System` leaves motion on, because egui does not know the setting of the system. An application
/// that knows it gives `Reduced` itself.
#[derive(Clone, Copy, Debug, Default, Eq, PartialEq, Hash)]
pub enum MotionPreference {
    #[default]
    System,
    Reduced,
}

/// The families of the application in place of Inter and JetBrains Mono. The application gives
/// them to egui itself; until it has, the fonts of the kit stay.
#[derive(Clone, Debug, Default, Eq, PartialEq)]
pub struct Fonts {
    /// For every text style but `code`.
    pub sans: Option<FontFamily>,
    /// For `code`.
    pub mono: Option<FontFamily>,
}

impl Default for Theme {
    fn default() -> Self {
        Self {
            mode: Mode::default(),
            primary: Primary::default(),
            motion: MotionPreference::default(),
            words: Words::english(),
            fonts: Fonts::default(),
        }
    }
}

impl Default for Primary {
    fn default() -> Self {
        Self {
            light: Colors::LIGHT.primary_fill,
            dark: Colors::DARK.primary_fill,
        }
    }
}

impl Primary {
    fn is_opaque(self) -> bool {
        self.light.is_opaque() && self.dark.is_opaque()
    }
}

impl From<Color> for Primary {
    fn from(color: Color) -> Self {
        Self {
            light: color,
            dark: color,
        }
    }
}

/// The theme as it is in force: `system` is resolved, and the family of the accent is worked out.
#[derive(Clone, Debug)]
pub struct CurrentTheme {
    pub mode: ModeInForce,
    /// Whether what changes a place, a size or a scale jumps.
    pub reduced: bool,
    pub words: Words,
    pub colors: Colors,
    pub space: Space,
    pub radius: Radius,
    pub text: Text,
    pub shadow: Shadow,
    pub motion: Motion,
    fonts: [Font; TextStyle::ALL.len()],
}

impl Theme {
    /// Makes this the theme of everything that is drawn in the context. It can be called in every
    /// frame. The style and the fonts that the application has given to egui stay as they are.
    pub fn apply(&self, ctx: &Context) {
        if !with_kit(ctx, |kit| kit.take(self)) {
            return;
        }
        if !self.primary.is_opaque() {
            let Primary { light, dark } = self.primary;
            let given = if light.is_opaque() { dark } else { light };
            let Color { r, g, b, a } = given;
            let message = format!(
                "#{r:02x}{g:02x}{b:02x}{a:02x} has transparency, so the last accent stays. An accent is opaque."
            );
            report(ctx, "Theme.primary", &message);
        }
        // Every window draws itself again. This also brings the fonts of the kit.
        let windows: Vec<_> = ctx.input(|input| input.raw.viewports.keys().copied().collect());
        for window in windows {
            ctx.request_repaint_of(window);
        }
        let _ = Theme::of(ctx);
    }

    /// The theme in force, the kit's own when none was applied.
    #[must_use]
    pub fn of(ctx: &Context) -> Arc<CurrentTheme> {
        let fonts = with_kit(ctx, |kit| kit.fonts().clone());
        let mut bound = Bound::now(ctx, &fonts);
        if !bound.kit {
            fonts::bring(ctx);
            bound = Bound::now(ctx, &fonts);
            if bound.kit {
                fonts::complete(ctx);
            } else {
                // They come with the next pass.
                ctx.request_repaint();
            }
        }
        // Not `ctx.theme()`: there the application may have a choice of its own for egui.
        let system = ctx
            .system_theme()
            .unwrap_or_else(|| ctx.options(|options| options.fallback_theme));
        with_kit(ctx, |kit| kit.current(system, bound))
    }
}

/// A colour of the tokens, as egui paints it.
#[must_use]
pub fn color32(color: Color) -> Color32 {
    Color32::from_rgba_unmultiplied(color.r, color.g, color.b, color.a)
}
