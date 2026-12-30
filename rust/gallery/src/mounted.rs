//! Draws a component from the options of an example, as an application would hold them.

use eframe::egui::{Id, Ui, UiBuilder, UiStackInfo};

use crate::mounts::{COMPONENTS, Mount};
use crate::options::Options;

/// The mark of the live page among the tags that a `Ui` of egui carries.
const LIVE: &str = "live page";

/// Draws an example among all the others of its page.
pub fn on_the_page(ui: &mut Ui, draw: fn(&mut Ui)) {
    let info = UiStackInfo::default().with_tag_value(LIVE, ());
    ui.scope_builder(UiBuilder::new().ui_stack_info(info), draw);
}

/// Whether what an example shows open is open at its start. On the live page it is not, because the open ones would
/// cover each other and take each other's presses. Alone, it stands as `design/gallery/` says.
#[must_use]
pub fn starts_open(ui: &Ui) -> bool {
    !ui.stack().iter().any(|stack| stack.tags().contains(LIVE))
}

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
