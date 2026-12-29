use eframe::egui::{Id, Ui};
use pickman_egui::{RadioGroup, RadioGroupItem};

pub fn example(ui: &mut Ui) {
    let id = Id::unique("speed");
    let mut value: Option<String> = ui
        .data(|data| data.get_temp(id))
        .unwrap_or(Some("balanced".to_owned()));
    // example
    let items = vec![
        RadioGroupItem::new("quick", "Quick"),
        RadioGroupItem::new("balanced", "Balanced"),
        RadioGroupItem::new("thorough", "Thorough"),
    ];
    RadioGroup::new(items, &mut value).label("Speed").show(ui);
    // end of example
    ui.data_mut(|data| data.insert_temp(id, value));
}
