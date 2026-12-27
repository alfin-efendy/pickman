//! What an application can name without reaching into the hidden modules.

use std::cell::Cell;

use egui::Context;
use pickman_egui::{Content, Icon, IconOption};

use crate::frames::frame;

/// What an application keeps for an entry such as `TabsItem`, in the types of its public fields.
struct Entry<'a> {
    icon: Option<IconOption<'a>>,
    content: Content<'a>,
}

#[test]
fn the_types_in_the_fields_of_an_entry_stand_at_the_root() {
    let drawn = Cell::new(false);
    let entry = Entry {
        icon: Some(Icon::Eye.into()),
        content: Box::new(|_| drawn.set(true)),
    };
    assert!(matches!(entry.icon, Some(IconOption::Kit(Icon::Eye))));
    let mut content = Some(entry.content);
    frame(&Context::default(), 0.0, |ui| {
        if let Some(draw) = content.take() {
            draw(ui);
        }
    });
    assert!(drawn.get());
}
