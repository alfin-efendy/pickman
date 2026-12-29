//! An application outside pickman. With `--close` it goes as soon as its window has drawn a few frames,
//! so that a command can start it.

use eframe::egui::{Ui, ViewportCommand};
use pickman_egui::{Button, Switch, Theme};

fn main() -> eframe::Result {
    let mut frames_left = std::env::args().any(|word| word == "--close").then_some(3_u8);
    let mut application = Application::default();
    eframe::run_ui_native("outside", eframe::NativeOptions::default(), move |ui, _| {
        application.show(ui);
        if let Some(left) = &mut frames_left {
            *left = left.saturating_sub(1);
            if *left == 0 {
                ui.ctx().send_viewport_cmd(ViewportCommand::Close);
            }
            ui.ctx().request_repaint();
        }
    })
}

#[derive(Default)]
struct Application {
    notify: bool,
}

impl Application {
    fn show(&mut self, ui: &mut Ui) {
        Theme::default().apply(ui.ctx());
        if Button::new("Turn on").show(ui).pressed() {
            self.notify = true;
        }
        Switch::new("Notifications", &mut self.notify).show(ui);
    }
}

#[cfg(test)]
mod tests {
    use egui_kittest::Harness;
    use egui_kittest::kittest::Queryable as _;

    use super::Application;

    #[test]
    fn a_press_on_the_button_turns_the_switch_on() {
        let mut window =
            Harness::new_ui_state(|ui, application| application.show(ui), Application::default());
        let before = window.state().notify;
        window.get_by_label("Turn on").click();
        // The Switch moves for longer than run waits.
        window.run_steps(10);
        assert_eq!((before, window.state().notify), (false, true));
    }
}
