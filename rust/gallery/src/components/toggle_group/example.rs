use eframe::egui::Ui;
use pickman_egui::{ToggleGroup, ToggleGroupItem};

pub fn example(ui: &mut Ui) {
    // The application holds the value.
    let id = ui.unique_id().with("theme");
    let value = ui.data(|data| data.get_temp::<Option<String>>(id));
    let mut value = value.unwrap_or_else(|| Some("system".to_owned()));
    // example
    let items = vec![
        ToggleGroupItem::new("system", "System"),
        ToggleGroupItem::new("light", "Light"),
        ToggleGroupItem::new("dark", "Dark"),
    ];
    ToggleGroup::new(items, &mut value).label("Theme").show(ui);
    // end of example
    ui.data_mut(|data| data.insert_temp(id, value));
}
