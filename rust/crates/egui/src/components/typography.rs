#[rustfmt::skip]
pub(crate) mod look;

use egui::Ui;

use crate::shared::{part, plain_text, take_room, text_job};
use crate::theme::Theme;
use look::{TypographyTone, TypographyVariant};

/// Text in one of the kit's styles, as in `Typography::new("Hello").show(ui)`.
///
/// It is as wide as its text and at most as wide as its parent, and it wraps. The user can select and copy it.
#[derive(Clone, Debug)]
pub struct Typography {
    text: String,
    variant: TypographyVariant,
    tone: TypographyTone,
    level: Option<u8>,
    max_lines: Option<u32>,
}

impl Typography {
    #[must_use]
    pub fn new(text: impl Into<String>) -> Self {
        Self {
            text: text.into(),
            variant: TypographyVariant::default(),
            tone: TypographyTone::default(),
            level: None,
            max_lines: None,
        }
    }

    #[must_use]
    pub fn variant(mut self, variant: TypographyVariant) -> Self {
        self.variant = variant;
        self
    }

    #[must_use]
    pub fn tone(mut self, tone: TypographyTone) -> Self {
        self.tone = tone;
        self
    }

    /// 1 to 6. Makes it a heading for screen readers.
    #[must_use]
    pub fn level(mut self, level: f32) -> Self {
        self.level = Some(level as u8);
        self
    }

    /// The text ends with an ellipsis after this many lines. A screen reader still gets all of it.
    #[must_use]
    pub fn max_lines(mut self, max_lines: f32) -> Self {
        self.max_lines = Some(max_lines as u32);
        self
    }

    pub fn show(self, ui: &mut Ui) {
        let theme = Theme::of(ui.ctx());
        let id = ui.next_auto_id();
        let mut job = text_job(ui, &self.text, look::text_text(self.variant));
        job.wrap.max_width = ui.available_width();
        if let Some(max_lines) = self.max_lines.filter(|lines| *lines > 0) {
            job.wrap.max_rows = max_lines as usize;
        }
        let galley = ui.painter().layout_job(job);
        let place = take_room(ui, galley.size());
        let color = look::text_color(&theme.colors, self.tone);
        let response = plain_text(ui, id, place.min, galley, color, self.level);
        part(ui, "text", &response);
    }
}
