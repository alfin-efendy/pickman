use eframe::egui::Ui;
use pickman_egui::{Input, InputGroup, InputKind};

pub fn example(ui: &mut Ui) {
    // The application holds the value.
    let id = ui.unique_id().with("limit");
    let limit = ui.data(|data| data.get_temp(id));
    let mut limit = limit.unwrap_or_else(|| "25.00".to_owned());
    // example
    InputGroup::new().start("$").end("per day").show(ui, |ui| {
        Input::new(&mut limit)
            .label("Daily limit")
            .kind(InputKind::Decimal)
            .show(ui)
    });
    // end of example
    ui.data_mut(|data| data.insert_temp(id, limit));
}
