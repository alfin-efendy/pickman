#[rustfmt::skip]
pub(crate) mod look;

use egui::accesskit::{Invalid, Role, Toggled};
use egui::{Id, Key, Rect, Sense, Stroke, Ui, Vec2, WidgetInfo, pos2, vec2};
use pickman_tokens::Color;

use crate::shared::look::{Choices, States};
use crate::shared::{
    ChoiceLook, ChoiceRow, FieldScope, PressOptions, PressScale, Surface, faint, keep, kept, moved, name_of,
    part, pressable_as, take_room,
};
use crate::theme::{Theme, color32};
use look::{CheckboxAnswer, CheckboxEvent};

/// The check on a grid of 12, which is the size of the mark.
const CHECK: [[f32; 2]; 3] = [[2.5, 6.5], [5.0, 9.0], [9.5, 3.5]];

/// The line that takes its place while `mixed` holds, on the same grid. It is 8 long.
const LINE: [[f32; 2]; 2] = [[2.0, 6.0], [10.0, 6.0]];

const GRID: f32 = 12.0;

/// One choice that is on, off or mixed, as in `Checkbox::new("Read files", &mut checked).show(ui)`.
///
/// The whole row can be pressed, with the label and the description. It is as wide as its texts and at most as
/// wide as its parent, and they wrap.
#[derive(Debug)]
pub struct Checkbox<'a> {
    label: String,
    checked: &'a mut bool,
    label_hidden: bool,
    description: Option<String>,
    mixed: Option<&'a mut bool>,
    invalid: bool,
    disabled: bool,
    id: Option<Id>,
}

impl<'a> Checkbox<'a> {
    /// `label` is the visible text beside the square. With `label_hidden` it is announced only.
    #[must_use]
    pub fn new(label: impl Into<String>, checked: &'a mut bool) -> Self {
        Self {
            label: label.into(),
            checked,
            label_hidden: false,
            description: None,
            mixed: None,
            invalid: false,
            disabled: false,
            id: None,
        }
    }

    /// The label is announced only, not drawn.
    #[must_use]
    pub fn label_hidden(mut self, label_hidden: bool) -> Self {
        self.label_hidden = label_hidden;
        self
    }

    /// Under the label.
    #[must_use]
    pub fn description(mut self, description: impl Into<String>) -> Self {
        self.description = Some(description.into());
        self
    }

    /// Shows a line instead of the check. A press ends it and sets `checked` to yes: `onMixedChange` fires with
    /// no, then `onCheckedChange` with yes, unless `checked` was yes already.
    #[must_use]
    pub fn mixed(mut self, mixed: &'a mut bool) -> Self {
        self.mixed = Some(mixed);
        self
    }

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
    #[must_use]
    pub fn id(mut self, id: Id) -> Self {
        self.id = Some(id);
        self
    }

    pub fn show(mut self, ui: &mut Ui) -> CheckboxAnswer {
        let theme = Theme::of(ui.ctx());
        let field = FieldScope::of(ui);
        let id = self.id.unwrap_or_else(|| ui.next_auto_id());

        let measures = ChoiceLook {
            mark: vec2(look::square_width(), look::square_height()),
            gap: look::row_gap(),
            texts_gap: look::texts_gap(),
            label: look::label_text(),
            description: look::description_text(),
        };
        let label = (!self.label_hidden).then_some(self.label.as_str());
        let description = self.description.as_deref();
        let row = ChoiceRow::lay_out(ui, measures, label, description, ui.available_width());
        let height = look::row_height().unwrap_or(0.0);
        let place = take_room(ui, vec2(row.size.x, row.size.y.max(height)));
        let square = row.mark(place);

        let options = PressOptions {
            keys: &[Key::Space],
            disabled: self.disabled || field.disabled,
            scale: Some(PressScale {
                of: look::square_scale,
                motion: &look::SQUARE_SCALE_MOTION,
            }),
            by_label: true,
            ..PressOptions::new(look::press_area())
        };
        let name = name_of(self.id, Some(&self.label), &field);
        let press = pressable_as(ui, id, place, options, name);
        let mut response = press.response;
        let events = if press.fires { self.press() } else { Vec::new() };
        if !events.is_empty() {
            response.mark_changed();
        }

        let choices = Choices {
            checked: *self.checked,
            mixed: self.mixed.as_deref().copied().unwrap_or(false),
            ..Choices::default()
        };
        let is_invalid = self.invalid || field.error.is_some();
        response.widget_info(|| WidgetInfo::labeled(Role::CheckBox, response.enabled(), &self.label));
        ui.ctx().accesskit_node_builder(id, |node| {
            node.set_toggled(match choices {
                Choices { mixed: true, .. } => Toggled::Mixed,
                Choices { checked: true, .. } => Toggled::True,
                _ => Toggled::False,
            });
            if is_invalid {
                node.set_invalid(Invalid::True);
            }
        });
        field.announce_with(ui, id, self.description.as_deref());

        // A Field dims all that stands in it, and so does a piece of the window that egui disables.
        let opacity = look::row_opacity(States {
            disabled: self.disabled && !field.disabled && ui.is_enabled(),
            ..press.states
        });
        // The part of the row has an id of its own, because the press and the focus belong to the square.
        part(ui, "row", &ui.interact(place, id.with("row"), Sense::empty()));
        moved(ui, square, Vec2::ZERO, press.scale, |ui| {
            let mut of_square = response.clone();
            of_square.rect = square;
            part(ui, "square", &of_square);
            let states = States {
                error: is_invalid,
                ..press.states
            };
            let surface = Surface {
                radius: look::square_radius(),
                fill: look::square_fill(&theme.colors, choices),
                fill_motion: Some(&look::SQUARE_FILL_MOTION),
                line: Some(look::square_line(&theme.colors, choices, states)),
                line_motion: Some(&look::SQUARE_LINE_MOTION),
                line_width: look::square_line_width(),
                ring: look::square_ring(&theme.colors, states),
                ring_width: look::square_ring_width(),
                ring_gap: look::square_ring_gap(),
                opacity,
            };
            let surface = surface.dimmed_with(ui, field.disabled);
            surface.paint(ui, id, square);
            mark(ui, id.with("mark"), square, choices, |choices| {
                let color = look::mark_color(&theme.colors, choices)?;
                Some(surface.over(ui, color))
            });
        });
        let colors = [
            look::label_color(&theme.colors),
            look::description_color(&theme.colors),
        ];
        row.paint(ui, id, place, "", colors, opacity);

        let mut answer = CheckboxAnswer::new(response);
        answer.events = events;
        answer
    }

    /// What a press changes.
    fn press(&mut self) -> Vec<CheckboxEvent> {
        let mut events = Vec::new();
        match &mut self.mixed {
            Some(mixed) if **mixed => {
                **mixed = false;
                events.push(CheckboxEvent::MixedChange(false));
                if *self.checked {
                    return events;
                }
                *self.checked = true;
            }
            _ => *self.checked = !*self.checked,
        }
        events.push(CheckboxEvent::CheckedChange(*self.checked));
        events
    }
}

/// What was drawn last.
#[derive(Clone, Copy)]
struct Last {
    /// How often a mark has entered. Each one moves under an id of its own.
    turn: u64,
    mark: Option<Mark>,
}

/// The mark as it was drawn last.
#[derive(Clone, Copy)]
struct Mark {
    choices: Choices,
    /// Whether it is on its way out.
    leaves: bool,
}

/// Draws the check or the line. It enters when it has not been there or was the other one. When it comes back
/// before it has left, it turns round where it is.
fn mark(ui: &Ui, id: Id, square: Rect, choices: Choices, color: impl Fn(Choices) -> Option<Color>) {
    let ctx = ui.ctx();
    let is_there = choices.checked || choices.mixed;
    let last = kept::<Last>(ctx, id);
    let mut turn = last.map_or(0, |last| last.turn);
    let was = last.and_then(|last| last.mark);
    // What is chosen from the start is there at once.
    let enters = is_there && last.is_some() && was.is_none_or(|was| was.choices.mixed != choices.mixed);
    if enters {
        turn += 1;
        look::MARK_OPACITY_WHEN_IT_ENTERS_MOTION.begin(ctx, id.with(("opacity", turn)), None);
        look::MARK_SCALE_WHEN_IT_ENTERS_MOTION.begin(ctx, id.with(("scale", turn)), None);
        look::MARK_LENGTH_MOTION.after_its_delay(ctx, id.with(("length", turn)), false);
    }
    let shown = if is_there {
        Some(Mark {
            choices,
            leaves: false,
        })
    } else {
        was.map(|was| Mark { leaves: true, ..was })
    };
    let Some(shown) = shown else {
        keep(ctx, id, Last { turn, mark: None });
        return;
    };

    let (opacity, scale) = if shown.leaves {
        (
            look::MARK_OPACITY_WHEN_IT_LEAVES_MOTION,
            look::MARK_SCALE_WHEN_IT_LEAVES_MOTION,
        )
    } else {
        (
            look::MARK_OPACITY_WHEN_IT_ENTERS_MOTION,
            look::MARK_SCALE_WHEN_IT_ENTERS_MOTION,
        )
    };
    let opacity = opacity.between(ctx, id.with(("opacity", turn)), true);
    let scale = scale.between(ctx, id.with(("scale", turn)), true);
    let length = look::MARK_LENGTH_MOTION.after_its_delay(ctx, id.with(("length", turn)), true);
    let is_gone = shown.leaves && opacity <= 0.0;
    let mark = (!is_gone).then_some(shown);
    keep(ctx, id, Last { turn, mark });
    let Some(color) = color(shown.choices).filter(|_| !is_gone) else {
        return;
    };

    let place = Rect::from_center_size(square.center(), Vec2::splat(look::mark_size() * scale));
    part(ui, "mark", &ui.interact(place, id, Sense::empty()));
    let points: &[[f32; 2]] = if shown.choices.mixed { &LINE } else { &CHECK };
    let unit = place.width() / GRID;
    let points = points.iter().map(|[x, y]| place.min + vec2(*x, *y) * unit);
    let color = color32(faint(color, opacity));
    let width = look::mark_line_width() * scale;
    let drawn = first_piece(&points.collect::<Vec<_>>(), length);
    // egui ends a line flat, and the mark has round ends.
    for end in [drawn.first(), drawn.last()].into_iter().flatten() {
        ui.painter().circle_filled(*end, width / 2.0, color);
    }
    ui.painter().line(drawn, Stroke::new(width, color));
}

/// The first piece of a line through these points, as a share of its length. Nothing of it is no point.
fn first_piece(points: &[egui::Pos2], share: f32) -> Vec<egui::Pos2> {
    let lengths = points.windows(2).map(|ends| ends[0].distance(ends[1]));
    let mut left = lengths.sum::<f32>() * share;
    if left <= 0.0 {
        return Vec::new();
    }
    let mut piece = vec![points[0]];
    for ends in points.windows(2) {
        let length = ends[0].distance(ends[1]);
        let part = (left / length).min(1.0);
        let way = (ends[1] - ends[0]) * part;
        piece.push(pos2(ends[0].x + way.x, ends[0].y + way.y));
        left -= length;
        if left <= 0.0 {
            break;
        }
    }
    piece
}
