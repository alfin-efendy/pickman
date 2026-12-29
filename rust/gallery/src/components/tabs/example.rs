use eframe::egui::Ui;
use pickman_egui::{Tabs, TabsItem};

pub fn example(ui: &mut Ui) {
    // example
    let items = vec![
        TabsItem::new("general", "General"),
        TabsItem::new("model", "Model"),
        TabsItem::new("keys", "Keys"),
    ];
    let mut value = Some("general".to_owned());
    Tabs::new("Settings", items, &mut value).show(ui);
    // end of example
}
