//! What a Field gives to the control in it.

use std::sync::Arc;

use egui::accesskit::Invalid;
use egui::mutex::Mutex;
use egui::{Id, Ui, UiBuilder, UiStackInfo};

/// The name of the scope among the tags that a `Ui` of egui carries.
const TAG: &str = "pickman field";

/// The name of what the control in the scope answers.
const ANSWER: &str = "pickman control of a field";

/// The control that has announced what a Field gives to it.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub(crate) struct ControlInField {
    /// The Field gives it to `hand_on` with a press on its label, which presses it as a Label would.
    pub id: Id,
    pub is_radio_group: bool,
}

/// Where the control of a scope says who it is.
#[derive(Clone, Default)]
struct Answer(Arc<Mutex<Option<ControlInField>>>);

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
        self.show_and_find(ui, draw).0
    }

    /// The same, and gives the control that took what this scope says. Of several it is the first.
    pub(crate) fn show_and_find<R>(
        self,
        ui: &mut Ui,
        draw: impl FnOnce(&mut Ui) -> R,
    ) -> (R, Option<ControlInField>) {
        let answer = Answer::default();
        let info = UiStackInfo::default()
            .with_tag_value(TAG, self)
            .with_tag_value(ANSWER, answer.clone());
        let drawn = ui.scope_builder(UiBuilder::new().ui_stack_info(info), draw);
        let found = *answer.0.lock();
        (drawn.inner, found)
    }

    /// The control tells the Field around it who it is.
    fn answer(ui: &Ui, control: ControlInField) {
        let answers = ui.stack().iter();
        let mut answers = answers.filter_map(|stack| stack.tags().get_downcast::<Answer>(ANSWER));
        if let Some(Answer(answer)) = answers.next() {
            answer.lock().get_or_insert(control);
        }
    }

    /// Announces with a control what is set beside its name. That it is disabled, the control says itself.
    pub fn announce(&self, ui: &Ui, id: Id) {
        self.announce_with(ui, id, None);
    }

    /// The same for a Radio Group, around which a Field has another gap.
    pub(crate) fn announce_radio_group(&self, ui: &Ui, id: Id) {
        let is_radio_group = true;
        Self::answer(ui, ControlInField { id, is_radio_group });
        self.announce(ui, id);
    }

    /// The same for a control that has a description of its own, which comes first.
    pub fn announce_with(&self, ui: &Ui, id: Id, own: Option<&str>) {
        let is_radio_group = false;
        Self::answer(ui, ControlInField { id, is_radio_group });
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
