//! pickman-egui: the 26 components of the kit for egui.
//!
//! `shared` and `theme` are public because the gallery needs them, and hidden from the
//! documentation because an application must not use them.

// Both are part of the kit from the first line; the components of a later ticket use them.
use egui as _;
use pickman_behavior as _;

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
