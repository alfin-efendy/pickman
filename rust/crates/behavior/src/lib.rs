//! pickman-behavior: what decides, without drawing.
//!
//! Every unit here is a function of plain values: springs, curves, the accent rule, moving in
//! groups, type-ahead, filtering, placement, being there, hovering and the queue of toasts.
//! It depends on pickman-tokens and on no egui crate.

pub mod accent;
pub mod curve;
pub mod filter;
pub mod group;
pub mod hover;
pub mod letters;
pub mod placement;
pub mod presence;
pub mod spring;
pub mod toast_queue;
pub mod type_ahead;
pub mod words;
