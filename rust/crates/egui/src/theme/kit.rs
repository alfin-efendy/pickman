//! What the kit remembers in a context: the theme, what moves, what was reported and the pictures of
//! the icons. It is a plugin of egui, so it sees each pass begin and end.

use std::collections::{BTreeSet, HashMap};
use std::sync::Arc;

use egui::{Context, Plugin, TextureHandle, Ui};
use pickman_behavior::accent::{Mode as ModeInForce, Surfaces, accent_family};
use pickman_tokens::icons::Icon;
use pickman_tokens::{Color, Colors, Motion, Radius, Shadow, Space, Text};

use super::fonts::{self, Bound};
use super::movement::Movements;
use super::touched::Touched;
use super::{CurrentTheme, Fonts, Mode, MotionPreference, Primary, TextStyle, Theme, report};

/// More pictures of icons than an application shows at one time. Each size on the screen is one.
const MOST_ICONS: usize = 512;

#[derive(Default)]
pub(super) struct Kit {
    /// The theme that was applied last, as it was given.
    given: Option<Theme>,
    /// The same, with the last accent that was valid.
    theme: Theme,
    current: Option<(ModeInForce, Bound, Arc<CurrentTheme>)>,
    pub movements: Movements,
    pub touched: Touched,
    pub reported: BTreeSet<String>,
    pub icons: HashMap<(Icon, usize), TextureHandle>,
}

/// Reads or changes what the kit remembers. Nothing in `body` may ask the context for anything that
/// leads back to here, because the plugin is locked meanwhile.
pub(super) fn with_kit<R>(ctx: &Context, body: impl FnOnce(&mut Kit) -> R) -> R {
    body(&mut ctx.plugin_or_default::<Kit>().lock())
}

impl Kit {
    /// Takes a theme over, and says whether it is another one than before.
    pub fn take(&mut self, theme: &Theme) -> bool {
        if self.given.as_ref() == Some(theme) {
            return false;
        }
        let last = self.theme.primary;
        self.given = Some(theme.clone());
        self.theme = theme.clone();
        if !theme.primary.is_opaque() {
            self.theme.primary = last;
        }
        self.current = None;
        true
    }

    pub fn fonts(&self) -> &Fonts {
        &self.theme.fonts
    }

    /// The theme in force, while the system is light or dark as `system` says.
    pub fn current(&mut self, system: egui::Theme, bound: Bound) -> Arc<CurrentTheme> {
        let mode = match (self.theme.mode, system) {
            (Mode::Light, _) | (Mode::System, egui::Theme::Light) => ModeInForce::Light,
            (Mode::Dark, _) | (Mode::System, egui::Theme::Dark) => ModeInForce::Dark,
        };
        if let Some((known_mode, known_bound, current)) = &self.current
            && (*known_mode, *known_bound) == (mode, bound)
        {
            return Arc::clone(current);
        }
        let theme = &self.theme;
        let current = Arc::new(CurrentTheme {
            mode,
            reduced: theme.motion == MotionPreference::Reduced,
            words: theme.words.clone(),
            colors: colors(mode, theme.primary),
            space: Space::BASE,
            radius: Radius::BASE,
            text: Text::BASE,
            shadow: Shadow::BASE,
            motion: Motion::BASE,
            fonts: TextStyle::ALL.map(|style| bound.font(style, &theme.fonts)),
        });
        self.movements.see_colors(current.colors);
        self.current = Some((mode, bound, Arc::clone(&current)));
        current
    }
}

/// The colours of a mode with the family of an accent.
fn colors(mode: ModeInForce, primary: Primary) -> Colors {
    let (base, fill) = match mode {
        ModeInForce::Light => (Colors::LIGHT, primary.light),
        ModeInForce::Dark => (Colors::DARK, primary.dark),
    };
    let surfaces = Surfaces {
        page: base.background,
        card: base.card,
    };
    let family = accent_family(fill, surfaces, mode);
    Colors {
        primary_fill: family.fill,
        primary_on: family.on,
        primary_hover: family.hover,
        primary_pressed: family.pressed,
        primary_tint: family.tint,
        primary_tint_hover: family.tint_hover,
        primary_text: family.text,
        primary_outline: family.outline,
        selection: Color {
            a: base.selection.a,
            ..family.fill
        },
        ..base
    }
}

impl Plugin for Kit {
    fn debug_name(&self) -> &'static str {
        "pickman"
    }

    fn on_begin_pass(&mut self, ui: &mut Ui) {
        self.touched.see(ui);
        fonts::complete(ui.ctx());
        let own = self.fonts().clone();
        let bound = Bound::now(ui.ctx(), &own);
        for (place, family, is_bound) in [
            ("Theme.fonts.sans", own.sans, bound.sans),
            ("Theme.fonts.mono", own.mono, bound.mono),
        ] {
            if let Some(family) = family
                && !is_bound
            {
                let message = format!("egui has no font for \"{family}\", so the font of the kit stays.");
                report::write(&mut self.reported, place, &message);
            }
        }
        if self.icons.len() > MOST_ICONS {
            self.icons.clear();
        }
    }

    fn on_end_pass(&mut self, ui: &mut Ui) {
        self.movements.forget(ui.ctx());
    }
}
