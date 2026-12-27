//! What a development build says to whoever writes the application.

use std::collections::BTreeSet;

use egui::Context;

use super::kit::with_kit;

/// Writes one line about a mistake in the application, once for each place, in debug builds only.
pub fn report(ctx: &Context, place: &str, message: &str) {
    if cfg!(debug_assertions) {
        with_kit(ctx, |kit| write(&mut kit.reported, place, message));
    }
}

/// The same for whoever has the plugin locked already.
pub(super) fn write(reported: &mut BTreeSet<String>, place: &str, message: &str) {
    if cfg!(debug_assertions) && reported.insert(place.to_owned()) {
        eprintln!("pickman: {place}: {message}");
    }
}
