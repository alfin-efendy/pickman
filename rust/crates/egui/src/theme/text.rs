//! The text styles as egui lays them out.

use egui::{FontId, TextFormat};
use pickman_tokens::{Color, Text};

use super::{CurrentTheme, color32};

/// What the tokens say about one style.
#[derive(Clone, Copy, Debug)]
pub(super) struct StyleTokens {
    pub is_mono: bool,
    pub size: f32,
    pub line: f32,
    pub weight: u16,
    /// In parts of the size.
    pub tracking: f32,
}

macro_rules! styles {
    ($($Style:ident: $family:ident $size:ident $line:ident $weight:ident $tracking:ident,)*) => {
        /// The text styles of the design.
        #[derive(Clone, Copy, Debug, Eq, PartialEq, Hash)]
        pub enum TextStyle {
            $($Style,)*
        }

        impl TextStyle {
            /// Every style, the largest first.
            pub const ALL: [TextStyle; [$(stringify!($Style)),*].len()] = [$(TextStyle::$Style,)*];

            pub(super) fn tokens(self) -> StyleTokens {
                let text = Text::BASE;
                match self {
                    $(TextStyle::$Style => StyleTokens {
                        is_mono: text.$family == text.family_mono,
                        size: text.$size,
                        line: text.$line,
                        weight: text.$weight,
                        tracking: text.$tracking,
                    },)*
                }
            }
        }
    };
}

#[rustfmt::skip]
styles! {
    Display: display_family display_size display_line display_weight display_tracking,
    Title: title_family title_size title_line title_weight title_tracking,
    Heading: heading_family heading_size heading_line heading_weight heading_tracking,
    Subheading: subheading_family subheading_size subheading_line subheading_weight subheading_tracking,
    Body: body_family body_size body_line body_weight body_tracking,
    Label: label_family label_size label_line label_weight label_tracking,
    Caption: caption_family caption_size caption_line caption_weight caption_tracking,
    CaptionStrong: caption_strong_family caption_strong_size caption_strong_line caption_strong_weight caption_strong_tracking,
    Micro: micro_family micro_size micro_line micro_weight micro_tracking,
    Code: code_family code_size code_line code_weight code_tracking,
}

impl CurrentTheme {
    /// How egui lays out a text of this style: its font, its weight, its line and its tracking.
    #[must_use]
    pub fn format(&self, style: TextStyle, color: Color) -> TextFormat {
        let tokens = style.tokens();
        let font = &self.fonts[style as usize];
        TextFormat {
            font_id: FontId::new(tokens.size, font.family.clone()),
            coords: font.coords.clone(),
            line_height: Some(tokens.line),
            extra_letter_spacing: tokens.size * tokens.tracking,
            color: color32(color),
            ..TextFormat::default()
        }
    }
}
