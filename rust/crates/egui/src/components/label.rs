#[rustfmt::skip]
pub(crate) mod look;

use egui::{Event, Id, Sense, Ui};
use egui::accesskit::{Action, ActionRequest, TreeId};

use crate::shared::look::States;
use crate::shared::{part, take_room};
use crate::theme::{Theme, color32};

/// The visible name of a control, as in `Label::new("Accept terms").control(checkbox_id).show(ui)`.
///
/// A press on it gives the named control the focus and fires its press. Without a `control`, it is
/// only text.
#[derive(Clone, Debug)]
pub struct Label {
    text: String,
    control: Option<Id>,
    disabled: bool,
}

impl Label {
    #[must_use]
    pub fn new(text: impl Into<String>) -> Self {
        Self {
            text: text.into(),
            control: None,
            disabled: false,
        }
    }

    /// The control it names. A Field sets it by itself.
    #[must_use]
    pub fn control(mut self, id: Id) -> Self {
        self.control = Some(id);
        self
    }

    #[must_use]
    pub fn disabled(mut self, disabled: bool) -> Self {
        self.disabled = disabled;
        self
    }

    pub fn show(self, ui: &mut Ui) {
        let theme = Theme::of(ui.ctx());
        let style = look::text_text();
        let color = look::text_color(&theme.colors);
        let opacity = look::text_opacity(States {
            disabled: self.disabled,
            ..States::default()
        });

        let format = theme.format(style, color);
        let galley = ui
            .painter()
            .layout_no_wrap(self.text.clone(), format.font_id, color32(color));
        let size = galley.size();
        let rect = take_room(ui, size);

        let sense = if self.control.is_some() && !self.disabled {
            Sense::click()
        } else {
            Sense::empty()
        };
        let id = ui.next_auto_id();
        let response = ui.interact(rect, id, sense);
        part(ui, "text", &response);

        if response.clicked()
            && let Some(control) = self.control
        {
            ui.memory_mut(|memory| memory.request_focus(control));
            // Tell the control to fire, as a screen reader would. It picks it up in the same
            // frame if it draws after this Label, and in the next one otherwise.
            let request = ActionRequest {
                action: Action::Click,
                target_tree: TreeId::ROOT,
                target_node: control.accesskit_id(),
                data: None,
            };
            ui.input_mut(|input| {
                input.events.push(Event::AccessKitActionRequest(request));
            });
        }

        let color = color32(color);
        if opacity < 1.0 {
            let mut child = ui.new_child(egui::UiBuilder::new().max_rect(rect));
            child.multiply_opacity(opacity);
            child.painter().galley(rect.min, galley, color);
        } else {
            ui.painter().galley(rect.min, galley, color);
        }
    }
}
