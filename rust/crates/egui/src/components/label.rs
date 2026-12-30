#[rustfmt::skip]
pub(crate) mod look;

use egui::{Id, Ui};

use crate::shared::look::States;
use crate::shared::{
    MeantFor, PressOptions, TakesFocus, faint, hand_on, name_control, part, plain_text, pressable, take_room,
    wrapped,
};
use crate::theme::{Theme, color32};

/// The visible name of a control, as in `Label::new("Accept terms").control(id).show(ui)`, where the control
/// has the same `id`.
///
/// The control is announced with this text. A press on it gives the control the focus: a Checkbox or a Switch
/// also changes, and a Radio Group gets the focus on its chosen item. A Button is not pressed by it. Without a `control` it is only text. It is
/// as wide as its text and at most as wide as its parent, and it wraps.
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

    /// The control it names, by the id that the control was given with `id(…)`.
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
        let id = ui.next_auto_id();
        let galley = wrapped(ui, &self.text, look::text_text(), ui.available_width());
        let place = take_room(ui, galley.size());
        // A piece of the window that egui disables is dimmed by egui.
        let opacity = look::text_opacity(States {
            disabled: self.disabled && ui.is_enabled(),
            ..States::default()
        });
        let color = faint(look::text_color(&theme.colors), opacity);
        let Some(control) = self.control else {
            let response = plain_text(ui, id, place.min, galley, color, None);
            part(ui, "text", &response);
            return;
        };

        name_control(ui.ctx(), control, &self.text);
        let options = PressOptions {
            keys: &[],
            disabled: self.disabled,
            focus: TakesFocus::Never,
            // Its press area is the text. The control has one of its own.
            ..PressOptions::new(0.0)
        };
        let press = pressable(ui, id, place, options);
        part(ui, "text", &press.response);
        ui.painter().galley(place.min, galley, color32(color));
        let name = Id::unique(&self.text);
        // Whether the control itself is disabled, it knows best.
        hand_on(
            ui.ctx(),
            &press,
            MeantFor { control, name },
            !self.disabled,
            |_| true,
        );
    }
}
