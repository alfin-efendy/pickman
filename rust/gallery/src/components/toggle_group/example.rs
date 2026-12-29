use eframe::egui::Ui;
use pickman_egui::{ToggleGroup, ToggleGroupItem};

pub fn example(ui: &mut Ui) {
    // example
    let items = vec![
        ToggleGroupItem::new("system", "System"),
        ToggleGroupItem::new("light", "Light"),
        ToggleGroupItem::new("dark", "Dark"),
    ];
    let mut value = Some("system".to_owned());
    ToggleGroup::new(items, &mut value)
        .label("Theme")
        .show(ui);
    // end of example
}
