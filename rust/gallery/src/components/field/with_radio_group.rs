use eframe::egui::Ui;
use pickman_egui::shared::use_as;
use pickman_egui::{RadioGroup, RadioGroupItem};

use crate::mounts::mount_field;
use crate::options::{Emit, Options};

/// The Field around the Radio Group that says where something holds.
pub fn with_radio_group(ui: &mut Ui, options: &mut Options, emit: &mut Emit<'_>) {
    let id = ui.unique_id().with("where");
    let place = ui.data(|data| data.get_temp::<Option<String>>(id));
    let mut place = place.unwrap_or_else(|| Some("project".to_owned()));
    let control = |ui: &mut Ui| {
        let items = vec![
            RadioGroupItem::new("project", "This project").description("Only in D:\\work\\harbour-api."),
            RadioGroupItem::new("everywhere", "Everywhere").description("In every project on this device."),
        ];
        use_as(ui, "group", |ui| RadioGroup::new(items, &mut place).show(ui));
    };
    mount_field(ui, options, emit, Box::new(control));
    ui.data_mut(|data| data.insert_temp(id, place));
}
