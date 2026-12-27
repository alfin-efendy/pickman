//! pickman-egui: the 26 components of the kit for egui.
//!
//! `shared` and `theme` are public because the gallery needs them, and hidden from the
//! documentation because an application must not use them.

pub mod components;

#[doc(hidden)]
pub mod shared;

#[doc(hidden)]
pub mod theme;

#[allow(
    unused_imports,
    reason = "the list is empty until the first component is built"
)]
pub use components::*;
pub use shared::look::{Content, IconOption};
pub use theme::{
    Color, CurrentTheme, Fonts, Icon, Mode, ModeInForce, MotionPreference, Primary, Theme, Words,
};
