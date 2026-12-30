//! What a panel tells the control that opens it, and what that control tells the panel.

use std::sync::Arc;

use egui::mutex::Mutex;
use egui::{Id, Key, LayerId, Rect, Ui, UiBuilder, UiStackInfo};

use super::look::States;

/// The name of the scope among the tags that a `Ui` of egui carries.
const TAG: &str = "pickman trigger";

/// What stands around the trigger of a panel, mostly a Button. `pressable` reads it, so every control of the kit can
/// be a trigger: it tells the panel of its press, its place and its states, and a screen reader hears whether the
/// panel is expanded.
///
/// One can stand in another, as a Popover whose trigger has a Tooltip. The control then tells both of them.
#[derive(Clone, Default)]
pub struct TriggerScope {
    /// Whether the panel is open. None for one that is not announced so, such as a Tooltip.
    pub expanded: Option<bool>,
    told: Arc<Mutex<Option<Trigger>>>,
}

/// The trigger of a panel, as it was drawn in this frame.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Trigger {
    /// The control in it, which gets the focus back. None when no control of the kit stands there, and when it is
    /// disabled or takes no focus.
    pub control: Option<Id>,
    /// Where it stands in the window.
    pub place: Rect,
    /// Where it takes a press. It may be larger.
    pub area: Rect,
    pub layer: LayerId,
    pub states: States,
    /// Whether it was pressed, with a pointer, a key or a screen reader.
    pub fires: bool,
    /// The keys that press it. None when it takes no press.
    pub(super) keys: Option<&'static [Key]>,
}

impl TriggerScope {
    #[must_use]
    pub fn new(expanded: Option<bool>) -> Self {
        Self {
            expanded,
            ..Self::default()
        }
    }

    /// The innermost scope that `ui` stands in. It does not reach into a panel, which has a layer of its own.
    #[must_use]
    pub fn of(ui: &Ui) -> Option<Self> {
        Self::around(ui).next().cloned()
    }

    /// Draws the trigger in this scope, and gives it back. None when nothing was drawn, as when the application has
    /// taken it away.
    pub fn show(self, ui: &mut Ui, draw: impl FnOnce(&mut Ui)) -> Option<Trigger> {
        let told = Arc::clone(&self.told);
        let info = UiStackInfo::default().with_tag_value(TAG, self);
        let drawn = ui.scope_builder(UiBuilder::new().ui_stack_info(info), draw);
        let place = drawn.response.rect;
        let there = place.is_positive().then(|| Trigger {
            control: None,
            place,
            area: place,
            layer: ui.layer_id(),
            states: States::default(),
            fires: false,
            keys: None,
        });
        let trigger = told.lock().take().or(there)?;
        // The application may have moved the whole layer.
        let to_window = ui.ctx().layer_transform_to_global(trigger.layer);
        let to_window = |rect: Rect| to_window.map_or(rect, |transform| transform * rect);
        Some(Trigger {
            place: to_window(trigger.place),
            area: to_window(trigger.area),
            ..trigger
        })
    }

    /// Tells every panel around `ui` what its trigger does. Of several controls the first one is the trigger.
    pub(super) fn tell(ui: &Ui, control: Id, trigger: Trigger) {
        for scope in Self::around(ui) {
            scope.told.lock().get_or_insert(trigger);
        }
        if let Some(expanded) = Self::around(ui).find_map(|scope| scope.expanded) {
            ui.ctx()
                .accesskit_node_builder(control, |node| node.set_expanded(expanded));
        }
    }

    fn around(ui: &Ui) -> impl Iterator<Item = &Self> {
        let scopes = ui.stack().iter();
        scopes.filter_map(|stack| stack.tags().get_downcast::<Self>(TAG))
    }
}
