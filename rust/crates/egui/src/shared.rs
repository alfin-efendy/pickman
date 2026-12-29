//! What several components draw alike, such as the focus line, and what their looks are made of.

mod cut_text;
mod field_scope;
mod focus;
pub mod look;
mod part;
mod press;
mod spinner_ring;
mod surface;

pub use cut_text::{CutText, cut_text};
pub use field_scope::FieldScope;
pub use focus::{focus_by_pointer, focused_by_key};
pub use part::{Drawn, Part, drawn, part, record_parts, use_as};
pub use press::{Press, PressOptions, PressScale, moved, pressable, take_room};
pub use spinner_ring::spinner_ring;
pub use surface::{Surface, fading};
