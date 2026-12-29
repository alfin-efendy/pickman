use eframe::egui::{Id, Sense, Ui, UiBuilder, vec2};
use pickman_egui::shared::{draw_content, known_size, use_as};
use pickman_egui::theme::TextStyle;
use pickman_egui::{Switch, Theme};

use crate::mounts::mount_card;
use crate::options::{Emit, Options};
use crate::parts::{stack, write};

/// The Card with two settings as the entries of its content.
pub fn with_content(ui: &mut Ui, options: &mut Options, emit: &mut Emit<'_>) {
    mount_card(ui, options, emit, None, Box::new(settings), None);
}

/// Two settings, each with a Switch at its end.
pub fn settings(ui: &mut Ui) {
    setting(
        ui,
        "answer",
        "When the agent needs an answer",
        "With a sound, also while the app is hidden.",
        true,
    );
    setting(
        ui,
        "ends",
        "When a session ends",
        "Only if it ran longer than 5 minutes.",
        false,
    );
}

fn setting(ui: &mut Ui, name: &str, title: &str, description: &str, is_on: bool) {
    let id: Id = ui.unique_id().with(name);
    let colors = Theme::of(ui.ctx()).colors;
    let gap = 16.0;
    // The texts take the room that the Switch leaves them, and both are centred.
    let switch = known_size(ui.ctx(), id);
    let width = ui.available_width();
    let last = id.with("height of the texts");
    let texts = ui.data(|data| data.get_temp(last)).unwrap_or(0.0);
    let (row, _) = ui.allocate_exact_size(vec2(width, f32::max(texts, switch.y)), Sense::empty());

    let mut room = row.with_max_x(row.right() - gap - switch.x);
    room.min.y += (row.height() - texts) / 2.0;
    let mut place = ui.new_child(UiBuilder::new().max_rect(room));
    stack(&mut place, 2.0, |ui| {
        write(ui, TextStyle::Label, colors.foreground, title);
        write(ui, TextStyle::Caption, colors.muted_foreground, description);
    });
    let height = place.min_rect().height();
    if height != texts {
        ui.data_mut(|data| data.insert_temp(last, height));
        ui.ctx().request_discard("the texts have another height");
        ui.ctx().request_repaint();
    }

    let at = row.right_center() - vec2(switch.x, switch.y / 2.0);
    let checked = id.with("checked");
    let mut value = ui.data(|data| data.get_temp(checked)).unwrap_or(is_on);
    draw_content(
        ui,
        id,
        at,
        width,
        Box::new(|ui| {
            use_as(ui, name, |ui| Switch::new(title, &mut value).show(ui));
        }),
    );
    ui.data_mut(|data| data.insert_temp(checked, value));
}
