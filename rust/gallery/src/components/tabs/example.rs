use eframe::egui::Ui;
use pickman_egui::{Tabs, TabsItem};

// What stands in the panels is the application's own.
use super::settings::panel;

pub fn example(ui: &mut Ui) {
    // The application holds the value.
    let id = ui.unique_id().with("settings");
    let value = ui.data(|data| data.get_temp::<Option<String>>(id));
    let mut value = value.unwrap_or_else(|| Some("general".to_owned()));
    // example
    let items = vec![
        TabsItem::new("general", "General").content(|ui| panel(ui, "general")),
        TabsItem::new("model", "Model").content(|ui| panel(ui, "model")),
        TabsItem::new("permissions", "Permissions").content(|ui| panel(ui, "permissions")),
    ];
    Tabs::new("Settings", items, &mut value).show(ui);
    // end of example
    ui.data_mut(|data| data.insert_temp(id, value));
}
