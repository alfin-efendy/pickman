use eframe::egui::Ui;
use pickman_egui::shared::use_as;
use pickman_egui::{Label, RadioGroup, RadioGroupItem};

use crate::options::{Emit, Options};
use crate::parts::stack;

/// The Label above the Radio Group that it names.
pub fn with_radio_group(ui: &mut Ui, options: &mut Options, _: &mut Emit<'_>) {
    let text = options.needed("text", options.text("text"));
    let is_disabled = options.flag("disabled").unwrap_or(false);
    let id = ui.unique_id().with("group");
    let value = id.with("value");
    let chosen = ui.data(|data| data.get_temp::<Option<String>>(value));
    let mut chosen = chosen.unwrap_or_else(|| Some("balanced".to_owned()));
    stack(ui, 12.0, |ui| {
        Label::new(text).control(id).disabled(is_disabled).show(ui);
        let items = vec![
            RadioGroupItem::new("quick", "Quick"),
            RadioGroupItem::new("balanced", "Balanced"),
            RadioGroupItem::new("deep", "Deep"),
        ];
        use_as(ui, "group", |ui| {
            RadioGroup::new(items, &mut chosen)
                .label(text)
                .disabled(is_disabled)
                .id(id)
                .show(ui)
        });
    });
    ui.data_mut(|data| data.insert_temp(value, chosen));
}
