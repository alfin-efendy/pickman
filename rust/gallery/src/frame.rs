//! The frame of the gallery: the list of all pages, and one page with its examples. The three
//! switches stand on both.

use eframe::egui::style::ScrollAnimation;
use eframe::egui::{
    Align, CentralPanel, Context, Frame, Key, Role, ScrollArea, ThemePreference, Ui, UiBuilder, Vec2,
    Visuals, vec2,
};
use pickman_egui::theme::{TextStyle, color32};
use pickman_egui::{Mode, ModeInForce, Theme};
use pickman_tokens::{Breakpoint, Colors, Space};

use crate::choices::{ACCENTS, Choice, Choices, MODES, MOTIONS, primary};
use crate::mounted::on_the_page;
use crate::pages::PAGES;
use crate::parts::{Mark, Press, Switch, heading, stack, switches};

/// The gallery while it runs.
pub struct Gallery {
    pub choices: Choices,
    /// The theme below the switches, for its words and its fonts.
    pub theme: Theme,
}

impl eframe::App for Gallery {
    fn ui(&mut self, ui: &mut Ui, _frame: &mut eframe::Frame) {
        self.show(ui);
    }

    fn clear_color(&self, visuals: &Visuals) -> [f32; 4] {
        visuals.panel_fill.to_normalized_gamma_f32()
    }
}

impl Gallery {
    #[must_use]
    pub fn new(choices: Choices) -> Self {
        Self {
            choices,
            theme: Theme::default(),
        }
    }

    /// Draws the page that is open, or the list of all pages.
    pub fn show(&mut self, ui: &mut Ui) {
        self.apply(ui.ctx());
        let before = self.choices;
        let theme = Theme::of(ui.ctx());
        let page = Frame::NONE.fill(color32(theme.colors.background));
        CentralPanel::default().frame(page).show(ui, |ui| {
            ScrollArea::vertical()
                // Each page keeps its own place.
                .id_salt(self.choices.page.map(|page| page.name))
                .auto_shrink(false)
                .show(ui, |ui| {
                    let margin = margin(ui.available_width());
                    // The margin of a frame of egui is never more than 127.
                    let column = ui.available_rect_before_wrap().shrink2(vec2(margin.x, 0.0));
                    ui.scope_builder(UiBuilder::new().max_rect(column), |ui| {
                        ui.add_space(margin.y);
                        stack(ui, theme.space.s32, |ui| self.content(ui));
                        ui.add_space(margin.y);
                    });
                    scroll_by_keyboard(ui);
                });
        });
        // What was pressed holds for the whole of the next frame, not for the rest of this one.
        if self.choices != before {
            ui.ctx().request_repaint();
        }
    }

    fn apply(&mut self, ctx: &Context) {
        self.theme.mode = self.choices.mode;
        self.theme.primary = primary(self.choices.accent);
        self.theme.motion = self.choices.motion;
        self.theme.apply(ctx);
        // The gallery is an application of its own: the scroll bar and the frame of its window
        // follow its mode. The kit leaves both alone.
        ctx.set_theme(match self.choices.mode {
            Mode::System => ThemePreference::System,
            Mode::Light => ThemePreference::Light,
            Mode::Dark => ThemePreference::Dark,
        });
    }

    fn content(&mut self, ui: &mut Ui) {
        let Some(page) = self.choices.page else {
            self.head(ui, "pickman");
            self.list(ui);
            return;
        };
        self.head(ui, &page.title());
        for one in page.examples {
            example(ui, |ui| {
                heading(ui, TextStyle::Heading, 2, one.name);
                on_the_page(ui, one.draw);
            });
        }
    }

    /// The way back to the list, the title and the three switches.
    fn head(&mut self, ui: &mut Ui, title: &str) {
        stack(ui, Theme::of(ui.ctx()).space.s16, |ui| {
            if self.choices.page.is_some() {
                let back = Press {
                    mark: Some(Mark::Back),
                    ..Press::new("All pages", Role::Link)
                };
                if back.show(ui).clicked() {
                    self.choices.page = None;
                }
            }
            heading(ui, TextStyle::Title, 1, title);
            self.switches(ui);
        });
    }

    fn switches(&mut self, ui: &mut Ui) {
        let Choices {
            mode, accent, motion, ..
        } = self.choices;
        let own = match Theme::of(ui.ctx()).mode {
            ModeInForce::Light => Colors::LIGHT.primary_fill,
            ModeInForce::Dark => Colors::DARK.primary_fill,
        };
        let mut accents = entries("Accent", &ACCENTS, accent);
        for (entry, choice) in accents.entries.iter_mut().zip(&ACCENTS) {
            entry.mark = Some(Mark::Accent(choice.value.unwrap_or(own)));
        }
        let all = vec![
            entries("Mode", &MODES, mode),
            entries("Reduced motion", &MOTIONS, motion),
            accents,
        ];
        match switches(ui, all) {
            Some((0, at)) => self.choices.mode = MODES[at].value,
            Some((1, at)) => self.choices.motion = MOTIONS[at].value,
            Some((_, at)) => self.choices.accent = ACCENTS[at].value,
            None => {}
        }
    }

    fn list(&mut self, ui: &mut Ui) {
        let theme = Theme::of(ui.ctx());
        stack(ui, theme.space.s8, |ui| {
            for page in PAGES.iter() {
                let title = page.title();
                let row = Press {
                    is_row: true,
                    ..Press::new(&title, Role::Link)
                };
                if row.show(ui).clicked() {
                    self.choices.page = Some(page);
                }
            }
        });
    }
}

/// One column of 720, as `DESIGN.md` has it for a page of settings.
const COLUMN: f32 = 720.0;

/// The room beside a page and above it, in a window that is `width` wide.
#[must_use]
pub fn margin(width: f32) -> Vec2 {
    let space = Space::BASE;
    let is_compact = width < Breakpoint::BASE.compact;
    let side = if is_compact { space.s16 } else { space.s32 };
    vec2(side.max(((width - COLUMN) / 2.0).floor()), side)
}

/// Draws an example with the gaps that it has on its page.
pub fn example(ui: &mut Ui, draw: impl FnOnce(&mut Ui)) {
    stack(ui, Theme::of(ui.ctx()).space.s16, draw);
}

/// A switch that shows `value` as chosen.
fn entries<T: PartialEq>(name: &'static str, choices: &[Choice<T>], value: T) -> Switch<'static> {
    let entries = choices.iter().map(|choice| Press {
        chosen: Some(choice.value == value),
        ..Press::new(choice.label, Role::RadioButton)
    });
    Switch {
        name,
        entries: entries.collect(),
    }
}

/// Moves the page without a mouse. egui itself scrolls only to what takes the focus, and most of a
/// page takes none.
fn scroll_by_keyboard(ui: &Ui) {
    let at_once = ScrollAnimation::none();
    let height = ui.clip_rect().height();
    let is_pressed = |key| ui.input(|input| input.key_pressed(key));
    if is_pressed(Key::PageDown) {
        ui.scroll_with_delta_animation(vec2(0.0, -height), at_once);
    }
    if is_pressed(Key::PageUp) {
        ui.scroll_with_delta_animation(vec2(0.0, height), at_once);
    }
    if is_pressed(Key::Home) {
        ui.scroll_to_rect_animation(ui.min_rect(), Some(Align::TOP), at_once);
    }
    if is_pressed(Key::End) {
        ui.scroll_to_rect_animation(ui.min_rect(), Some(Align::BOTTOM), at_once);
    }
}
