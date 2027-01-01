#[rustfmt::skip]
pub(crate) mod look;

use std::sync::Arc;

use egui::accesskit::{Node, Role};
use egui::{Align, Galley, Id, Layout, Pos2, Rect, Response, Sense, Ui, UiBuilder, WidgetInfo, pos2, vec2};
use pickman_tokens::Color;

use crate::shared::look::States;
use crate::shared::{
    ControlInField, ErrorMotion, ErrorNow, ErrorOf, FieldScope, MeantFor, PressOptions, TakesFocus, digits,
    follow_error, hand_on, hands_on, keep, kept, mark, moved, part, plain_text, pressable, takes_press,
    without_pointer, wrapped,
};
use crate::theme::{TextStyle, Theme, color32};

/// Ties a label, a control, a help text and an error together, as in
/// `Field::new("Name").description("Shown to the agent.").show(ui, |ui| Input::new(&mut name).show(ui))`.
///
/// It is as wide as its parent allows, and its texts wrap. A press on the label does to the control what a Label does.
/// Several fields stand 20 apart: whoever stacks them sets that.
///
/// In a list whose order may change, give each control an id. Its error and a press that is held on its label then go
/// with it. Another control in the same place with the same label is in the same Field when the one before has gone.
///
/// Around a Radio Group the gaps are wider, and only when the control is drawn the Field knows which one it is. When it
/// is another one, egui draws the frame once more. With `max_passes` 1 in the options of egui it cannot. Then the gaps
/// are those of the last frame, for the one frame in which the control changes. An error with which a Field comes into a
/// list, above another one with the same label, may be seen one frame later too. The presses, the keys, the focus and
/// what a screen reader gets are right in every frame.
#[derive(Clone, Debug)]
pub struct Field {
    label: String,
    description: Option<String>,
    error: Option<String>,
    required: bool,
    disabled: bool,
}

impl Field {
    /// `label` becomes the name of the control. Checkbox, Switch and Toggle keep their own.
    #[must_use]
    pub fn new(label: impl Into<String>) -> Self {
        Self {
            label: label.into(),
            description: None,
            error: None,
            required: false,
            disabled: false,
        }
    }

    /// A help text below the control. It is announced with the control.
    #[must_use]
    pub fn description(mut self, description: impl Into<String>) -> Self {
        self.description = Some(description.into());
        self
    }

    /// Takes the place of the description and makes the control invalid. An empty one is none.
    #[must_use]
    pub fn error(mut self, error: impl Into<String>) -> Self {
        self.error = Some(error.into());
        self
    }

    /// Announced only.
    #[must_use]
    pub fn required(mut self, required: bool) -> Self {
        self.required = required;
        self
    }

    /// Also for the control. The whole Field is dimmed once.
    #[must_use]
    pub fn disabled(mut self, disabled: bool) -> Self {
        self.disabled = disabled;
        self
    }

    /// Draws it around the control that `control` draws, and gives back what that gives.
    pub fn show<R>(self, ui: &mut Ui, control: impl FnOnce(&mut Ui) -> R) -> R {
        let theme = Theme::of(ui.ctx());
        let ctx = ui.ctx().clone();
        let id = ui.next_auto_id();
        let some = |text: Option<String>| text.filter(|text| !text.is_empty());
        let (description, error) = (some(self.description), some(self.error));
        let outside = FieldScope::of(ui);
        let is_disabled = self.disabled || outside.disabled;

        let start = ui.available_rect_before_wrap().min;
        let available = ui.available_width();
        let bottom = ui.max_rect().bottom().max(start.y);
        let room = Rect::from_min_max(start, pos2(start.x + available, bottom));
        let builder = UiBuilder::new().scope_id(id.with("field")).max_rect(room);
        let mut inside = ui.new_child(builder.layout(Layout::top_down(Align::Min)));
        // What stands around it may dim it already.
        inside.multiply_opacity(look::root_opacity(States {
            disabled: self.disabled && !outside.disabled && ui.is_enabled(),
            ..States::default()
        }));

        let mut at = start;
        let mut widest: f32 = 0.0;
        let gap = kept::<Gap>(&ctx, id).unwrap_or_default();
        let label = (!self.label.is_empty()).then(|| {
            let (style, color) = (look::label_text(), look::label_color(&theme.colors));
            let galley = wrapped(&inside, &self.label, style, available);
            let place = Rect::from_min_size(at, galley.size());
            at.y = place.bottom() + gap.width();
            widest = place.width();
            let options = PressOptions {
                keys: &[],
                disabled: is_disabled,
                focus: TakesFocus::Never,
                ..PressOptions::new(0.0)
            };
            let press = pressable(&mut inside, id.with("label"), place, options);
            part(&inside, "label", &press.response);
            inside.painter().galley(place.min, galley, color32(color));
            press
        });

        let builder = UiBuilder::new().scope_id(id.with("control"));
        let mut place = inside.new_child(builder.max_rect(Rect::from_min_max(at, room.max.max(at))));
        let scope = FieldScope {
            label: label.as_ref().map(|_| self.label.clone()),
            description: description.clone(),
            error: error.clone(),
            required: self.required,
            disabled: is_disabled,
        };
        let hides = label.as_ref().is_some_and(|label| hands_on(&ctx, label));
        let (drawn, found) = without_pointer(&ctx, hides, || scope.show_and_find(&mut place, control));
        let size = place.min_rect().size();
        at.y += size.y;
        widest = widest.max(size.x);
        if let (Some(label), Some(ControlInField { id: control, .. })) = (&label, found) {
            let name = Id::unique(&self.label);
            let takes = !is_disabled && takes_press(&ctx, control);
            hand_on(&ctx, label, MeantFor { control, name }, takes, |_| true);
        }
        if let Some(label) = &label {
            // A control that keeps its own name has it beside that, as a text. Any other says it itself.
            let is_said = found.is_some_and(|control| {
                let is_name = |node: &mut Node| node.label() == Some(&self.label);
                ctx.accesskit_node_builder(control.id, is_name) == Some(true)
            });
            if !is_said {
                let is_enabled = label.response.enabled();
                let info = || WidgetInfo::labeled(Role::Label, is_enabled, &self.label);
                label.response.widget_info(info);
            }
        }
        let wanted = match found {
            Some(control) if control.is_radio_group => Gap::OfRadioGroup,
            _ => Gap::OfOthers,
        };
        keep(&ctx, id, wanted);
        if wanted != gap {
            ctx.request_discard("the control of a Field is another one");
            // Where egui draws no second pass, it is right in the next frame.
            ctx.request_repaint();
        }

        let of = ErrorOf {
            field: id,
            label: &self.label,
            control: found.map_or(id, |control| control.id),
            layer: ui.layer_id(),
        };
        let motion = ErrorMotion {
            opacity: &look::ERROR_OPACITY_MOTION,
            y: &look::ERROR_Y_MOTION,
        };
        let now = follow_error(&ctx, of, error.as_deref(), motion);
        if let Some(text) = error.as_deref().or(description.as_deref()) {
            at.y += gap.width();
            let (style, color, name) = if error.is_some() {
                (look::error_text(), look::error_color(&theme.colors), "error")
            } else {
                let color = look::description_color(&theme.colors);
                (look::description_text(), color, "description")
            };
            let galley = counting(&inside, text, style, available);
            let size = galley.size();
            if error.is_some() {
                let place = Rect::from_min_size(at, size);
                let ErrorNow { opacity, y } = now;
                moved(&mut inside, place, vec2(0.0, y), 1.0, |ui| {
                    ui.multiply_opacity(opacity);
                    let error = show(ui, id, name, at, galley, color);
                    // It is said by itself only once, and this node stays.
                    ctx.accesskit_node_builder(error.id, |node| {
                        node.set_role(Role::Status);
                        node.set_label(text);
                    });
                });
            } else {
                show(&inside, id, name, at, galley, color);
            }
            at.y += size.y;
            widest = widest.max(size.x);
        }

        let width = if available.is_finite() { available } else { widest };
        let whole = Rect::from_min_size(start, vec2(width, at.y - start.y));
        ui.allocate_rect(whole, Sense::empty());
        mark(ui, "root", id.with("root"), whole);
        drawn
    }
}

/// The gap between the parts. The label is drawn before the control, so it is that of the last pass.
#[derive(Clone, Copy, Debug, Default, Eq, PartialEq)]
enum Gap {
    #[default]
    OfOthers,
    OfRadioGroup,
}

impl Gap {
    fn width(self) -> f32 {
        match self {
            Self::OfOthers => look::root_gap(),
            Self::OfRadioGroup => look::RADIO_GROUP_GAP,
        }
    }
}

/// Lays out a text that wraps, with digits of equal width.
fn counting(ui: &Ui, text: &str, style: TextStyle, width: f32) -> Arc<Galley> {
    let mut job = digits(ui, text, style);
    job.wrap.max_width = width.max(0.0);
    ui.painter().layout_job(job)
}

/// Paints the text below the control.
fn show(ui: &Ui, field: Id, name: &str, at: Pos2, galley: Arc<Galley>, color: Color) -> Response {
    let response = plain_text(ui, field.with(name), at, galley, color, None);
    part(ui, name, &response);
    response
}
