use eframe::egui::Ui;
use pickman_egui::shared::use_as;
use pickman_egui::{Input, InputGroup, InputKind};

use crate::mounts::mount_field;
use crate::options::{Emit, Options};

/// The Field around the daily limit. It shows an error when the Input loses the focus without an amount, and takes
/// it away as soon as the amount is right.
pub fn limit(ui: &mut Ui, options: &mut Options, emit: &mut Emit<'_>) {
    let id = ui.unique_id().with("limit");
    let state = ui.data(|data| data.get_temp::<(String, bool)>(id));
    let (mut amount, mut is_wrong) = state.unwrap_or_else(|| ("25.00".to_owned(), false));
    let mut shown = options.clone();
    if is_wrong {
        shown.set("error", "Enter an amount of 0 or more.");
    }
    let control = |ui: &mut Ui| {
        use_as(ui, "group", |ui| {
            InputGroup::new().start("$").end("per day").show(ui, |ui| {
                let input = Input::new(&mut amount).kind(InputKind::Decimal);
                let answer = use_as(ui, "input", |ui| input.show(ui));
                if is_amount(&amount) {
                    is_wrong = false;
                } else if answer.response.lost_focus() {
                    is_wrong = true;
                }
            });
        });
    };
    mount_field(ui, &mut shown, emit, Box::new(control));
    ui.data_mut(|data| data.insert_temp(id, (amount, is_wrong)));
}

/// One or more digits, and after a point or a comma one or two more.
fn is_amount(text: &str) -> bool {
    let is_number = |text: &str| !text.is_empty() && text.chars().all(|letter| letter.is_ascii_digit());
    match text.split_once(['.', ',']) {
        Some((whole, rest)) => is_number(whole) && is_number(rest) && rest.len() <= 2,
        None => is_number(text),
    }
}
