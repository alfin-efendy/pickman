use eframe::egui::Ui;
use pickman_egui::Badge;
use pickman_egui::shared::use_as;

use super::limit::Limit;
use crate::options::{Emit, Options};
use crate::parts::stack;

/// The daily limit with its Button, above a Badge that counts the events of the Input.
pub fn counted(ui: &mut Ui, options: &mut Options, emit: &mut Emit<'_>) {
    count(ui, options, emit, false);
}

pub fn count(ui: &mut Ui, options: &mut Options, emit: &mut Emit<'_>, disabled: bool) {
    let id = ui.unique_id().with("events");
    let mut events: usize = ui.data(|data| data.get_temp(id)).unwrap_or_default();
    let limit = Limit {
        has_reset: true,
        disabled,
        ..Limit::new("40.00")
    };
    stack(ui, 12.0, |ui| {
        let answer = limit.show(ui, options, emit);
        events += answer.map_or(0, |answer| answer.events.len());
        use_as(ui, "count", |ui| Badge::new(format!("{events} events")).show(ui));
    });
    ui.data_mut(|data| data.insert_temp(id, events));
}
