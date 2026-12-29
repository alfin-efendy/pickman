//! What a Field gives to the control in it.

use egui::accesskit::Invalid;
use egui::{Id, Ui, UiBuilder, UiStackInfo};

/// The name of the scope among the tags that a `Ui` of egui carries.
const TAG: &str = "pickman field";

/// What a Field sets for the control in it. Without a Field it is empty.
///
/// Checkbox, Switch and Toggle keep their own label as their name, and the other controls take `label`. A
/// Button keeps its own too, because its name has to hold the text that it shows.
///
/// Whoever holds a second control beside the one of the Field, such as the Buttons of an Input Group,
/// draws it in a scope of its own, so that it does not take what is meant for the first.
#[derive(Clone, Debug, Default, Eq, PartialEq)]
pub struct FieldScope {
    pub label: Option<String>,
    pub description: Option<String>,
    /// It takes the place of the description and makes the control invalid.
    pub error: Option<String>,
    pub required: bool,
    /// The control is disabled then, but does not dim itself: the Field dims all that stands in it.
    pub disabled: bool,
}

impl FieldScope {
    /// The scope that `ui` stands in. It does not reach into a panel, which has a layer of its own.
    #[must_use]
    pub fn of(ui: &Ui) -> Self {
        let scopes = ui.stack().iter();
        let mut scopes = scopes.filter_map(|stack| stack.tags().get_downcast::<Self>(TAG));
        scopes.next().cloned().unwrap_or_default()
    }

    /// Draws a control in this scope.
    pub fn show<R>(self, ui: &mut Ui, draw: impl FnOnce(&mut Ui) -> R) -> R {
        let info = UiStackInfo::default().with_tag_value(TAG, self);
        ui.scope_builder(UiBuilder::new().ui_stack_info(info), draw).inner
    }

    /// Announces with a control what is set beside its name. That it is disabled, the control says itself.
    pub fn announce(&self, ui: &Ui, id: Id) {
        self.announce_with(ui, id, None);
    }

    /// The same for a control that has a description of its own, which comes first.
    pub fn announce_with(&self, ui: &Ui, id: Id, own: Option<&str>) {
        let field = self.error.as_deref().or(self.description.as_deref());
        ui.ctx().accesskit_node_builder(id, |node| {
            let texts: Vec<_> = [own, field].into_iter().flatten().collect();
            if !texts.is_empty() {
                node.set_description(texts.join(" "));
            }
            if self.error.is_some() {
                node.set_invalid(Invalid::True);
            }
            if self.required {
                node.set_required();
            }
        });
    }
}
