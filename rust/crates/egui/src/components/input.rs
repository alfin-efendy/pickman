#[rustfmt::skip]
pub(crate) mod look;

use egui::{Id, Ui, vec2};
use pickman_tokens::Colors;

use crate::shared::look::States;
use crate::shared::{Lines, Step, TextField, TextFieldLook, TextFrameLook};
use crate::theme::Theme;
use look::{InputAnswer, InputEvent, InputKind};

/// One line of text, as in `Input::new(&mut name).label("Name").show(ui)`.
///
/// It is as wide as its parent allows. A text that is longer follows the caret.
///
/// As with egui's `TextEdit`, if a frame contains typing and a click elsewhere, the letters can be lost, even those
/// typed before the click. This includes a paste or a replacement from a screen reader. The field that receives the
/// click, directly or through a label, may not read text until the next frame. The same applies to a newly drawn field.
/// In an already focused field, the click moves the caret after the field reads the frame's text.
///
/// With Tab or Shift+Tab, letters typed after the key in the same frame can still go to the old field, even when the
/// next field is a password. When a screen reader moves the focus before drawing, the new field can receive the whole
/// frame's text. The application hears about changes and presses in the order in which it draws the controls.
#[derive(Debug)]
pub struct Input<'a> {
    value: &'a mut String,
    label: Option<String>,
    placeholder: Option<String>,
    kind: InputKind,
    mono: bool,
    read_only: bool,
    invalid: bool,
    disabled: bool,
    id: Option<Id>,
}

impl<'a> Input<'a> {
    #[must_use]
    pub fn new(value: &'a mut String) -> Self {
        Self {
            value,
            label: None,
            placeholder: None,
            kind: InputKind::default(),
            mono: false,
            read_only: false,
            invalid: false,
            disabled: false,
            id: None,
        }
    }

    /// Its name for a screen reader. A Field or a Label around it gives its own instead. Without any of the
    /// three, development builds report it.
    #[must_use]
    pub fn label(mut self, label: impl Into<String>) -> Self {
        self.label = Some(label.into());
        self
    }

    /// An example, shown while there is no text. It is never the only label.
    #[must_use]
    pub fn placeholder(mut self, placeholder: impl Into<String>) -> Self {
        self.placeholder = Some(placeholder.into());
        self
    }

    /// A password shows a dot for each letter, and nobody can copy it. The other kinds are for an on-screen
    /// keyboard, which egui does not choose. `Decimal` stays text: the application reads the number.
    #[must_use]
    pub fn kind(mut self, kind: InputKind) -> Self {
        self.kind = kind;
        self
    }

    /// In the text style `code`.
    #[must_use]
    pub fn mono(mut self, mono: bool) -> Self {
        self.mono = mono;
        self
    }

    /// The text can be selected and copied, and the user cannot change it. Enter submits nothing.
    #[must_use]
    pub fn read_only(mut self, read_only: bool) -> Self {
        self.read_only = read_only;
        self
    }

    /// Shows an error. When it appears, the control moves sideways once.
    #[must_use]
    pub fn invalid(mut self, invalid: bool) -> Self {
        self.invalid = invalid;
        self
    }

    #[must_use]
    pub fn disabled(mut self, disabled: bool) -> Self {
        self.disabled = disabled;
        self
    }

    /// Its id in egui, such as for a Label that names it. Without one, its place in the window gives it.
    /// When switching accounts in place, you must give each account's password a distinct id, even if the
    /// passwords are equal. Otherwise the editor may treat them as the same field and share undo history.
    /// With an automatic id, only typing at the end of a password can be undone.
    #[must_use]
    pub fn id(mut self, id: Id) -> Self {
        self.id = Some(id);
        self
    }

    pub fn show(self, ui: &mut Ui) -> InputAnswer {
        let theme = Theme::of(ui.ctx());
        let field = TextField {
            component: "Input",
            id: self.id,
            label: self.label.as_deref(),
            value: self.value,
            placeholder: self.placeholder.as_deref(),
            lines: Lines::One {
                height: look::control_height(),
                password: self.kind == InputKind::Password,
            },
            read_only: self.read_only,
            invalid: self.invalid,
            disabled: self.disabled,
            look: TextFieldLook {
                own_width: look::OWN_WIDTH,
                padding: vec2(look::control_padding_x(), 0.0),
                text: look::text_text(self.mono),
                text_color: look::text_color(&theme.colors),
                placeholder: look::placeholder_text(self.mono),
                placeholder_color: look::placeholder_color(&theme.colors),
                caret: look::caret_color(&theme.colors),
                caret_width: look::caret_width(),
                selection: look::selection_fill(&theme.colors),
                press_area: look::press_area(),
            },
            frame,
        };
        let typed = field.show(ui);
        let mut answer = InputAnswer::new(typed.response);
        let events = typed.steps.into_iter().map(|step| match step {
            Step::Change(value) => InputEvent::ValueChange(value),
            Step::Submit => InputEvent::Submit,
        });
        answer.events.extend(events);
        answer
    }
}

fn frame(colors: &Colors, states: States) -> TextFrameLook {
    TextFrameLook {
        radius: look::control_radius().into(),
        line: look::control_line(colors, states),
        line_width: look::control_line_width(states),
        line_motion: &look::CONTROL_LINE_MOTION,
        ring: look::control_ring(colors, states),
        ring_width: look::control_ring_width(),
        ring_gap: look::control_ring_gap(),
        ring_motion: &look::CONTROL_RING_MOTION,
        opacity: look::control_opacity(states),
        error_motion: &look::CONTROL_X_MOTION,
    }
}
