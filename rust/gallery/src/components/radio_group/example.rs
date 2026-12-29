use eframe::egui::Ui;
use pickman_egui::{RadioGroup, RadioGroupItem};

pub fn example(ui: &mut Ui) {
    // The application holds the value.
    let id = ui.unique_id().with("where");
    let value = ui.data(|data| data.get_temp::<Option<String>>(id));
    let mut value = value.unwrap_or_else(|| Some("project".to_owned()));
    // example
    let items = vec![
        RadioGroupItem::new("project", "This project").description("Only in D:\\work\\harbour-api."),
        RadioGroupItem::new("everywhere", "Everywhere").description("In every project on this device."),
    ];
    RadioGroup::new(items, &mut value).label("Where").show(ui);
    // end of example
    ui.data_mut(|data| data.insert_temp(id, value));
}
