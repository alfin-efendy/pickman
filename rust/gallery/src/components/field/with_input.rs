use eframe::egui::Ui;
use pickman_egui::Input;
use pickman_egui::shared::use_as;

use crate::mounts::mount_field;
use crate::options::{Emit, Options};

/// The Field around the Input for a name.
pub fn with_input(ui: &mut Ui, options: &mut Options, emit: &mut Emit<'_>) {
    let id = ui.unique_id().with("name");
    let name = ui.data(|data| data.get_temp(id));
    let mut name = name.unwrap_or_else(|| "Alfina".to_owned());
    let control = |ui: &mut Ui| {
        use_as(ui, "input", |ui| Input::new(&mut name).show(ui));
    };
    mount_field(ui, options, emit, Box::new(control));
    ui.data_mut(|data| data.insert_temp(id, name));
}
