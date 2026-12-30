//! Draws a component from the options of an example, as an application would hold them.

use eframe::egui::{Id, Ui};

use crate::mounts::{COMPONENTS, Mount};
use crate::options::Options;
use crate::pages::starts_open;

/// Draws an example of `design/gallery/`: the component alone, or in the fixture that the example names.
///
/// # Panics
///
/// When there is no such component or fixture. The generated pages name none that is missing.
pub fn mounted(ui: &mut Ui, component: &str, example: &str, fixture: Option<&str>, options: Options) {
    let found = COMPONENTS.iter().find(|one| one.name == component);
    let mount = found.and_then(|found| match fixture {
        Some(wanted) => {
            let mut fixtures = found.fixtures.iter();
            fixtures
                .find(|(name, _)| *name == wanted)
                .map(|(_, mount)| *mount)
        }
        None => found.mount,
    });
    let Some(mount) = mount else {
        panic!("{component} cannot be drawn alone, so its example {example} needs a fixture");
    };
    let mut options = options;
    if options.flag("open") == Some(true) {
        options.set("open", starts_open(ui));
    }
    kept(ui, Id::unique((component, example)), options, mount);
}

/// Draws with these options at first, and then with what the user has made of them.
pub fn kept(ui: &mut Ui, id: Id, options: Options, mount: Mount) {
    let held = ui.data(|data| data.get_temp::<Options>(id));
    let mut options = held.unwrap_or(options);
    mount(ui, &mut options, &mut |_, _| ());
    ui.data_mut(|data| data.insert_temp(id, options));
}
