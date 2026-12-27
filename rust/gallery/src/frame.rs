//! The frame of the gallery: the list of all pages, and one page with its examples. The three
//! switches stand on both.

use eframe::egui::style::ScrollAnimation;
use eframe::egui::{
    Align, CentralPanel, Context, Frame, Key, Role, ScrollArea, ThemePreference, Ui, Vec2, Visuals, vec2,
};
use pickman_egui::theme::{TextStyle, color32};
use pickman_egui::{Mode, Theme};
use pickman_tokens::{Breakpoint, Space};

use crate::choices::{ACCENTS, Choice, Choices, MODES, MOTIONS, primary};
use crate::pages::{PAGES, Page};
use crate::parts::{heading, pill, stack, switch, write};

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
                    Frame::NONE
                        .inner_margin(margin)
                        .show(ui, |ui| stack(ui, theme.space.s32, |ui| self.content(ui)));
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
            heading(ui, TextStyle::Title, 1, "pickman");
            self.switches(ui);
            self.list(ui);
            return;
        };
        if pill(ui, "All pages", Role::Link, None).clicked() {
            self.choices.page = None;
        }
        heading(ui, TextStyle::Title, 1, page.name);
        self.switches(ui);
        for one in page.examples {
            example(ui, |ui| {
                heading(ui, TextStyle::Heading, 2, one.name);
                (one.draw)(ui);
            });
        }
    }

    fn switches(&mut self, ui: &mut Ui) {
        let Choices {
            mode, accent, motion, ..
        } = &mut self.choices;
        stack(ui, Theme::of(ui.ctx()).space.s16, |ui| {
            choose(ui, "Mode", &MODES, mode);
            choose(ui, "Accent", &ACCENTS, accent);
            choose(ui, "Motion", &MOTIONS, motion);
        });
    }

    fn list(&mut self, ui: &mut Ui) {
        let theme = Theme::of(ui.ctx());
        stack(ui, theme.space.s16, |ui| {
            for page in PAGES.iter() {
                stack(ui, theme.space.s4, |ui| {
                    if pill(ui, page.name, Role::Link, None).clicked() {
                        self.choices.page = Some(page);
                    }
                    ui.horizontal_wrapped(|ui| {
                        // Below the name, which stands inside its pill.
                        ui.add_space(theme.space.s12);
                        let muted = theme.colors.muted_foreground;
                        write(ui, TextStyle::Caption, muted, names(page));
                    });
                });
            }
        });
    }
}

/// The room beside a page and above it, in a window that is `width` wide.
#[must_use]
pub fn margin(width: f32) -> Vec2 {
    let space = Space::BASE;
    let is_compact = width < Breakpoint::BASE.compact;
    vec2(if is_compact { space.s16 } else { space.s32 }, space.s32)
}

/// Draws an example with the gaps that it has on its page.
pub fn example(ui: &mut Ui, draw: impl FnOnce(&mut Ui)) {
    stack(ui, Theme::of(ui.ctx()).space.s16, draw);
}

fn names(page: &Page) -> String {
    let names: Vec<_> = page.examples.iter().map(|example| example.name).collect();
    names.join(", ")
}

/// A switch that sets `value` to the choice that is pressed.
fn choose<T: Copy + PartialEq>(ui: &mut Ui, name: &str, choices: &[Choice<T>], value: &mut T) {
    let labels = choices
        .iter()
        .map(|choice| (choice.label, choice.value == *value));
    if let Some(pressed) = switch(ui, name, labels) {
        *value = choices[pressed].value;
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
