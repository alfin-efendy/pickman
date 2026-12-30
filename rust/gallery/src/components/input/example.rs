use eframe::egui::{Id, Ui};
use pickman_egui::Input;

pub fn example(ui: &mut Ui) {
    // The application holds the value.
    let id = Id::unique("name");
    let mut name = ui
        .data(|data| data.get_temp(id))
        .unwrap_or_else(|| "Alfina".to_owned());
    // example
    Input::new(&mut name).label("Name").show(ui);
    // end of example
    ui.data_mut(|data| data.insert_temp(id, name));
}
