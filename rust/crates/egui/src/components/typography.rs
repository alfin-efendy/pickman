#[rustfmt::skip]
pub(crate) mod look;

use egui::text::LayoutJob;
use egui::{Color32, Role, Sense, Ui, WidgetInfo, vec2};

use crate::shared::{part, take_room};
use crate::theme::{Theme, color32};
use look::{TypographyTone, TypographyVariant};

/// Text in one of the kit's styles, as in `Typography::new("Hello").show(ui)`.
///
/// It is as wide as its text. With `level` it is a heading for screen readers, without it a plain
/// text. With `max_lines` the text ends with an ellipsis after that many lines.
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

    /// The text ends with an ellipsis after this many lines.
    #[must_use]
    pub fn max_lines(mut self, max_lines: f32) -> Self {
        self.max_lines = Some(max_lines as u32);
        self
    }

    pub fn show(self, ui: &mut Ui) {
        let theme = Theme::of(ui.ctx());
        let id = ui.next_auto_id();
        let style = look::text_text(self.variant);
        let color = look::text_color(&theme.colors, self.tone);

        let mut format = theme.format(style, color);
        // Will paint in the right colour below.
        format.color = Color32::PLACEHOLDER;

        let available = ui.available_width();
        let mut job = LayoutJob::single_section(self.text.clone(), format);
        job.wrap.max_width = available;

        // Clamp to max_lines if set.
        let is_clamped = self.max_lines.is_some_and(|n| n > 0);
        if let Some(max_lines) = self.max_lines
            && max_lines > 0
        {
            job.wrap.max_rows = max_lines as usize;
            job.wrap.break_anywhere = false;
        }

        let galley = ui.painter().layout_job(job);
        let text_size = galley.size();

        // Typography is as wide as its text, not the full width.
        let size = vec2(text_size.x.min(available), text_size.y);
        let rect = take_room(ui, size);

        let response = ui.interact(rect, id, Sense::empty());

        // AccessKit: heading or plain text.
        if let Some(level) = self.level {
            response.widget_info(|| WidgetInfo::labeled(Role::Heading, true, &self.text));
            ui.ctx().accesskit_node_builder(id, |node| {
                node.set_level(level.into());
            });
        } else {
            response.widget_info(|| WidgetInfo::labeled(Role::Label, true, &self.text));
        }

        // If clamped, give the full text to the screen reader.
        if is_clamped && galley.elided {
            ui.ctx().accesskit_node_builder(id, |node| {
                node.set_label(self.text.clone());
            });
        }

        part(ui, "text", &response);
        ui.painter().galley(rect.min, galley, color32(color));
    }
}
