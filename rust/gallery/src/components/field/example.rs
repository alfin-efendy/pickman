use eframe::egui::Ui;
use pickman_egui::{Field, Input};

pub fn example(ui: &mut Ui) {
    // The application holds the value.
    let id = ui.unique_id().with("name");
    let name = ui.data(|data| data.get_temp(id));
    let mut name = name.unwrap_or_else(|| "Alfina".to_owned());
    // example
    Field::new("Name")
        .description("Shown to the agent and in shared sessions.")
        .show(ui, |ui| Input::new(&mut name).show(ui));
    // end of example
    ui.data_mut(|data| data.insert_temp(id, name));
}
