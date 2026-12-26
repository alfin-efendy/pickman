//! pickman-egui: the 26 components of the kit for egui.
//!
//! `shared` and `theme` are public because the gallery needs them, and hidden from the
//! documentation because an application must not use them.

pub mod components;

#[doc(hidden)]
pub mod shared;

#[doc(hidden)]
pub mod theme;

pub use theme::{
    Color, CurrentTheme, Fonts, Icon, Mode, ModeInForce, MotionPreference, Primary, Theme, Words,
};
