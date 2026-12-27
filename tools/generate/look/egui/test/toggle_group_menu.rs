//! The fixture `menu` of the test contract, and what its mount does with the options of a case.

use eframe::egui;

use crate::mounts::mount_toggle_group;
use crate::options::{Emit, Options};

pub fn menu(ui: &mut egui::Ui, options: &mut Options, emit: &mut Emit<'_>) {
    let trigger = |ui: &mut egui::Ui| {
        ui.label("File");
    };
    mount_toggle_group(ui, options, emit, Box::new(trigger));
}

#[cfg(test)]
mod tests {
    use eframe::egui;

    use crate::mounts::COMPONENTS;
    use crate::options::{Options, Value};

    /// The fixture, found by its names, drawn for one frame. It gives each event as a case writes it.
    fn draw(options: &mut Options) -> Vec<(String, Option<Value>)> {
        let group = &COMPONENTS[0];
        assert_eq!(group.name, "toggle-group");
        assert!(
            group.mount.is_none(),
            "its trigger is required, and only a fixture has one"
        );
        let (name, menu) = group.fixtures[0];
        assert_eq!(name, "menu");
        let mut events = Vec::new();
        let mut drawn = egui::Context::default().run_ui(egui::RawInput::default(), |ui| {
            events.clear();
            menu(ui, options, &mut |name, value| {
                events.push((name.to_owned(), value))
            });
        });
        // egui minds a picture that nobody paints.
        drawn.textures_delta.clear();
        events
    }

    fn entry(kind: &str) -> Options {
        Options::default().with("kind", kind)
    }

    fn items() -> Vec<Options> {
        let wide = Options::default().with("value", "wide").with("label", "Wide");
        vec![
            entry("action").with("label", "Copy path").with("icon", "copy"),
            entry("radio")
                .with("value", "compact")
                .with("options", vec![wide]),
            entry("submenu")
                .with("label", "Share")
                .with("items", vec![entry("separator")]),
            entry("separator"),
        ]
    }

    #[test]
    fn a_case_reaches_the_component_and_its_events_come_back_in_the_words_of_the_contract() {
        let mut options = Options::default()
            .with("label", "File")
            .with("items", items())
            .with("undo", Options::default().with("label", "Undo"))
            .with("pressed", false);
        let some = |name: &str, value: Value| (name.to_owned(), Some(value));
        let none = |name: &str| (name.to_owned(), None);
        assert_eq!(
            draw(&mut options),
            [
                none("row/Copy path.onPress"),
                some("row/1.onValueChange", "compact".into()),
                none("undo.onPress"),
                some("onPressedChange", true.into()),
                some("onValueChange", "wide".into()),
                none("onSubmit"),
            ]
        );
        assert_eq!(options.text("value"), Some("wide"));
        assert_eq!(options.flag("pressed"), Some(true));
    }

    #[test]
    fn a_value_is_a_list_while_multiple_is_on() {
        let mut options = Options::default()
            .with("items", Vec::<Options>::new())
            .with("multiple", true)
            .with("value", vec!["compact"]);
        let chosen: Value = vec!["compact", "wide"].into();
        let events = draw(&mut options);
        assert_eq!(events[0], ("onValueChange".to_owned(), Some(chosen.clone())));
        assert_eq!(options.get("value"), Some(&chosen));
    }

    #[test]
    fn a_further_value_stays_with_the_component_until_the_options_hold_it() {
        let mut options = Options::default().with("items", Vec::<Options>::new());
        let events = draw(&mut options);
        assert!(events.iter().all(|(name, _)| name != "onPressedChange"));
        assert_eq!(options.get("pressed"), None);
    }

    #[test]
    #[should_panic(expected = "the option items is required")]
    fn a_required_option_that_nobody_set_is_named() {
        draw(&mut Options::default());
    }
}
