//! pickman-tokens: every shared value of the kit.
//!
//! The values are generated from `design/tokens/` by `bun run generate`. Read one from its
//! group: `Colors::LIGHT.primary_text`, `Space::BASE.s16`, `Motion::BASE.duration_d160`.
//! This crate depends on nothing: Ryuzi's terminal program needs it without egui.

pub mod fonts;
pub mod icons;
pub mod value;

mod tokens;

pub use tokens::{Breakpoint, Colors, Control, Motion, Opacity, Radius, Shadow, Space, Text};
pub use value::{BoxShadow, Color, Cubic};
