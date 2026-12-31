//! What an Input Group and the Input in it tell each other.

use core::fmt;
use std::sync::Arc;

use egui::mutex::Mutex;
use egui::{Id, Ui, UiBuilder, UiStackInfo};

/// The name of the scope among the tags that a `Ui` of egui carries.
const TAG: &str = "pickman input group";

/// What an Input says to the group around it, in the frame in which it holds.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct InputInGroup {
    /// The id of the Input. The group gives it to `hand_on` with a press on its texts, its icons and its free room, which
    /// puts the caret into it, unless it is disabled.
    pub id: Id,
    pub focus: bool,
    /// Its own error, or that of the Field around the group.
    pub error: bool,
    /// Whether it is disabled itself, or by that Field.
    pub disabled: bool,
}

/// An Input Group around an Input. The Input then draws no frame, has no padding, and neither moves nor dims: the
/// group does so for all that stands in it.
#[derive(Clone, Default)]
pub struct InputGroupScope {
    /// The texts beside the Input. They are announced with it, before what a Field says.
    pub texts: Option<String>,
    pressed: Option<Id>,
    lifts: Vec<usize>,
    said: Arc<Mutex<Option<InputInGroup>>>,
}

impl fmt::Debug for InputGroupScope {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        let mut shown = formatter.debug_struct("InputGroupScope");
        let shown = shown.field("texts", &self.texts);
        shown.field("said", &self.said()).finish()
    }
}

impl InputGroupScope {
    #[must_use]
    pub fn new(texts: Option<String>) -> Self {
        Self {
            texts,
            ..Self::default()
        }
    }

    /// With these events of the frame, the pointer has pressed the group beside this Input. The caret stays where it is
    /// then, and nothing stays selected. What the user has typed before in the same frame still replaces what was.
    #[must_use]
    pub(crate) fn pressed(mut self, input: Option<Id>, lifts: Vec<usize>) -> Self {
        self.pressed = input;
        self.lifts = lifts;
        self
    }

    /// The events that press this Input.
    pub(crate) fn lifts(&self, input: Id) -> &[usize] {
        if self.pressed == Some(input) {
            &self.lifts
        } else {
            &[]
        }
    }

    /// The group that `ui` stands in, if there is one. It does not reach into a panel, which has a layer of its
    /// own.
    #[must_use]
    pub fn of(ui: &Ui) -> Option<Self> {
        let scopes = ui.stack().iter();
        let mut scopes = scopes.filter_map(|stack| stack.tags().get_downcast::<Self>(TAG));
        scopes.next().cloned()
    }

    /// Draws the Input in this group.
    pub fn show<R>(&self, ui: &mut Ui, draw: impl FnOnce(&mut Ui) -> R) -> R {
        let info = UiStackInfo::default().with_tag_value(TAG, self.clone());
        ui.scope_builder(UiBuilder::new().ui_stack_info(info), draw).inner
    }

    /// The Input says how it stands.
    pub fn say(&self, input: InputInGroup) {
        *self.said.lock() = Some(input);
    }

    /// What the Input has said, and nothing before it was drawn.
    #[must_use]
    pub fn said(&self) -> Option<InputInGroup> {
        *self.said.lock()
    }
}
