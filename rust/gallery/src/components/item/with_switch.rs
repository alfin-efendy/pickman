use eframe::egui::Ui;
use pickman_egui::Switch;
use pickman_egui::shared::use_as;

use crate::mounts::mount_item;
use crate::options::{Emit, Options};

/// The Item with a Switch at its end.
pub fn with_switch(ui: &mut Ui, options: &mut Options, emit: &mut Emit<'_>) {
    let title = options.text("title").unwrap_or_default().to_owned();
    let id = ui.unique_id().with("setting");
    let mut value = ui.data(|data| data.get_temp(id)).unwrap_or(false);
    let actions = |ui: &mut Ui| {
        use_as(ui, "setting", |ui| Switch::new(title, &mut value).show(ui));
    };
    mount_item(ui, options, emit, None, Some(Box::new(actions)));
    ui.data_mut(|data| data.insert_temp(id, value));
}
