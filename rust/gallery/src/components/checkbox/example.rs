use eframe::egui::{Id, Ui};
use pickman_egui::Checkbox;

pub fn example(ui: &mut Ui) {
    let id = Id::unique("send updates");
    let mut checked = ui.data(|data| data.get_temp(id)).unwrap_or(true);
    // example
    Checkbox::new("Send me updates", &mut checked).show(ui);
    // end of example
    ui.data_mut(|data| data.insert_temp(id, checked));
}
