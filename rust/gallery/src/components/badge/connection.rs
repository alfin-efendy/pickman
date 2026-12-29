use core::time::Duration;

use eframe::egui::Ui;
use pickman_egui::Button;
use pickman_egui::shared::use_as;

use crate::mounts::mount_badge;
use crate::options::{Emit, Options};

/// How long it takes to connect.
const CONNECTS: Duration = Duration::from_millis(1500);

/// A Button that connects, and behind it the Badge that says how far it is.
pub fn connection(ui: &mut Ui, options: &mut Options, emit: &mut Emit<'_>) {
    let began = ui.unique_id().with("began to connect");
    let now = ui.input(|input| input.time);
    ui.horizontal(|ui| {
        ui.spacing_mut().item_spacing.x = 12.0;
        let answer = use_as(ui, "connect", |ui| Button::new("Connect").show(ui));
        if answer.pressed() {
            options.set("label", "Connecting…");
            options.set("variant", "secondary");
            options.set("loading", true);
            ui.data_mut(|data| data.insert_temp(began, now));
        }
        if let Some(start) = ui.data(|data| data.get_temp::<f64>(began)) {
            let left = CONNECTS.as_secs_f64() - (now - start);
            // The clock is a sum, and may lack a little of the last millisecond.
            if left < 0.001 {
                options.set("label", "Connected");
                options.set("variant", "success");
                options.set("loading", false);
                ui.data_mut(|data| data.remove::<f64>(began));
            } else {
                ui.ctx().request_repaint_after(Duration::from_secs_f64(left));
            }
        }
        mount_badge(ui, options, emit);
    });
}
