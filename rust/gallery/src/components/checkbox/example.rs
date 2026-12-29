use eframe::egui::Ui;
use pickman_egui::Checkbox;

pub fn example(ui: &mut Ui) {
    // The application holds the value.
    let id = ui.unique_id().with("read files");
    let mut checked = ui.data(|data| data.get_temp(id)).unwrap_or(true);
    // example
    Checkbox::new("Read files", &mut checked)
        .description("Only inside the project folder.")
        .show(ui);
    // end of example
    ui.data_mut(|data| data.insert_temp(id, checked));
}
