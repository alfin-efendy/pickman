//! What several components draw alike, such as the focus line, and what their looks are made of.

pub mod look;
mod part;
mod spinner_ring;

pub use part::{Drawn, Part, drawn, part, record_parts, use_as};
pub use spinner_ring::spinner_ring;
