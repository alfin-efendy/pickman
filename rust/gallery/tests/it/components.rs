//! The pages of the components, which come from `design/gallery/`.

use eframe::egui::accesskit::Role;
use eframe::egui::{Id, Sense, Ui, WidgetInfo, vec2};
use egui_kittest::Harness;
use egui_kittest::kittest::{NodeT as _, Queryable as _};
use pickman_gallery::mounted::kept;
use pickman_gallery::mounts::COMPONENTS;
use pickman_gallery::options::Options;
use pickman_gallery::pages::find;
use serde_json::Value as Json;

use crate::shown::examples;
use crate::window::{Window, asks, open, texts};

#[test]
fn every_built_component_has_a_page_with_the_examples_of_its_file() {
    assert!(!COMPONENTS.is_empty());
    for component in COMPONENTS {
        let page = find(component.name).unwrap_or_else(|| panic!("no page {}", component.name));
        let shown: Vec<_> = page
            .examples
            .iter()
            .map(|example| (example.name.to_owned(), example.moves))
            .collect();
        let wanted: Vec<_> = examples(component.name)
            .iter()
            .map(|example| {
                let name = example["name"].as_str().unwrap_or_default().to_owned();
                (name, example["moves"] == Json::Bool(true))
            })
            .collect();
        assert_eq!(shown, wanted, "{}", component.name);
        // The first is the one that a person has written.
        assert_eq!(component.example.0, page.examples[0].name);
    }
}

#[test]
fn the_page_spinner_shows_every_example_of_its_file_under_its_name() {
    let window = open("spinner");
    let mut names: Vec<_> = texts(&window)
        .into_iter()
        .filter(|text| ["medium", "small", "large", "own-label", "large-text"].contains(&text.text.as_str()))
        .collect();
    names.sort_by(|one, other| one.place.top().total_cmp(&other.place.top()));
    let mut spinners: Vec<_> = window
        .get_all_by_role(Role::Status)
        .map(|node| {
            let label = node.accesskit_node().label().unwrap_or_default();
            (node.rect(), label)
        })
        .collect();
    spinners.sort_by(|(one, _), (other, _)| one.top().total_cmp(&other.top()));

    let shown: Vec<_> = names
        .iter()
        .zip(&spinners)
        .map(|(name, (place, label))| (name.text.as_str(), place.size().x, label.as_str()))
        .collect();
    let wanted = [
        ("medium", 16.0, "Loading"),
        ("small", 14.0, "Loading"),
        ("large", 24.0, "Loading"),
        ("own-label", 16.0, "Loading models"),
        // On its page it has the size of the page, and at 200% it is only pictured.
        ("large-text", 16.0, "Loading"),
    ];
    assert_eq!(shown, wanted);
    assert_eq!(spinners.len(), wanted.len());
    for (index, (name, (place, _))) in names.iter().zip(&spinners).enumerate() {
        assert!(name.place.bottom() <= place.top(), "{} stands above", name.text);
        if let Some(next) = names.get(index + 1) {
            assert!(place.bottom() <= next.place.top(), "{} stands below", next.text);
        }
    }
    assert!(asks(&window), "they turn");
}

#[test]
fn on_its_page_nothing_is_open_from_the_start_and_everything_can_be_opened() {
    let mut window = open("popover");
    let dialogs = |window: &Window| window.query_all_by_role(Role::Dialog).count();
    assert_eq!(dialogs(&window), 0);
    let triggers: Vec<_> = window
        .get_all_by_label("Settings")
        .map(|node| node.rect().center())
        .collect();
    assert_eq!(triggers.len(), examples("popover").len());
    // The first one is the example that a person has written.
    for at in triggers {
        for is_open in [1, 0] {
            window.hover_at(at);
            window.run();
            window.drag_at(at);
            window.run();
            window.drop_at(at);
            window.run();
            assert_eq!(dialogs(&window), is_open, "at {at}");
        }
    }
}

#[test]
fn an_example_keeps_what_the_user_changes() {
    let mut window = Harness::builder().build_ui(|ui: &mut Ui| {
        for (name, checked) in [("off", false), ("on", true)] {
            let options = Options::default().with("label", name).with("checked", checked);
            kept(ui, Id::unique(name), options, |ui, options, _| {
                let is_on = options.flag("checked") == Some(true);
                let label = options.text("label").unwrap_or_default().to_owned();
                let (_, response) = ui.allocate_exact_size(vec2(80.0, 32.0), Sense::click());
                response.widget_info(|| WidgetInfo::selected(Role::Switch, true, is_on, &label));
                if response.clicked() {
                    options.set("checked", !is_on);
                }
            });
        }
    });
    let is_on = |window: &Harness<'_>, name| {
        let toggled = window.get_by_label(name).accesskit_node().toggled();
        toggled == Some(eframe::egui::accesskit::Toggled::True)
    };
    assert_eq!([is_on(&window, "off"), is_on(&window, "on")], [false, true]);
    window.get_by_label("off").click();
    window.run();
    window.run_steps(3);
    assert_eq!([is_on(&window, "off"), is_on(&window, "on")], [true, true]);
    window.get_by_label("off").click();
    window.run();
    assert_eq!([is_on(&window, "off"), is_on(&window, "on")], [false, true]);
}
