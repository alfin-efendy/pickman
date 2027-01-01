#[rustfmt::skip]
pub(crate) mod look;

use core::fmt;

use egui::accesskit::Role;
use egui::{Id, Ui, vec2};
use pickman_behavior::placement::{Align, Side};

use crate::shared::look::Content;
use crate::shared::{
    PanelChange, PanelFocus, PanelKind, PanelLook, PanelMotion, PanelMovements, PanelOptions, TriggerScope,
    keep, kept, mark, panel,
};
use crate::theme::{Theme, report};
use look::{PopoverAlign, PopoverAnswer, PopoverEvent, PopoverSide};

/// A small panel with controls that belong to its trigger, as in
/// `Popover::new("Settings").trigger(|ui| { Button::new("Settings").show(ui); }).show(ui, |ui| { … })`.
///
/// It opens and closes with a press on the trigger. Escape, a press beside it and Tab past its last control close it
/// too. An application that no longer shows its Popover closes it as well, but hears nothing of that: see `open`.
pub struct Popover<'a> {
    label: String,
    trigger: Option<Content<'a>>,
    open: Option<&'a mut bool>,
    side: PopoverSide,
    align: PopoverAlign,
    id: Option<Id>,
}

impl fmt::Debug for Popover<'_> {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        let mut popover = formatter.debug_struct("Popover");
        popover
            .field("label", &self.label)
            .field("open", &self.open)
            .field("side", &self.side)
            .field("align", &self.align);
        popover.finish_non_exhaustive()
    }
}

/// Whether the panel is open, where the application does not say so.
#[derive(Clone, Copy)]
struct IsOpen(bool);

impl<'a> Popover<'a> {
    /// `label` is announced and not shown.
    #[must_use]
    pub fn new(label: impl Into<String>) -> Self {
        Self {
            label: label.into(),
            trigger: None,
            open: None,
            side: PopoverSide::default(),
            align: PopoverAlign::default(),
            id: None,
        }
    }

    /// The Button that opens it.
    #[must_use]
    pub fn trigger(mut self, trigger: impl FnOnce(&mut Ui) + 'a) -> Self {
        self.trigger = Some(Box::new(trigger));
        self
    }

    /// Whether it is open. Without it, the Popover knows that by itself.
    ///
    /// What the user does changes the value while `show` runs, and the answer tells of each change. So call the
    /// Popover in every frame, also while it is closed, and also when its trigger is not there: then it closes, sets
    /// the value to false and says so.
    ///
    /// One that is open from the first call on stands there from its first frame on: it does not move, takes no focus and
    /// tells nothing. It comes one frame later, with every Popover in its panel, where egui has no drawing pass left to
    /// place it: with `max_passes` 1, or when the application has asked for the last pass itself (`request_discard`) and
    /// draws the Popover only in that one. All of this is so whenever the last frame has not called it, as on a page that
    /// comes back or in the panel of another Popover that opens. To have it move and take the focus, call it closed for
    /// one frame.
    ///
    /// An application that stops calling it hears nothing more. The panel leaves, but the value stays true, and the
    /// Popover stands there again as soon as it is called again. Whoever stops calling it, such as a page that shows
    /// something else, sets the value to false. One that stands in the panel of another Popover is told that it is
    /// closed when that one closes.
    ///
    /// To refuse a close, set the value back to true after `show` reports `OpenChange(false)`. Allow a second drawing
    /// pass (`max_passes` in egui's `Options`, 2 by default). It puts the panel back before egui decides what a press
    /// or Escape in the next frame reaches. With one pass that can be the page or a panel underneath instead.
    /// A second pass cannot undo another dismissal in the same frame: two Escapes can close two panels even if the
    /// application refuses the first close.
    ///
    /// The stack decides where a dismissal goes before it knows whether a trigger still takes a press. For example,
    /// disable the top panel's trigger while the mouse is down on it. If the release and then Escape arrive in one
    /// frame, the top panel can stay open and Escape can close the panel below or reach the application instead.
    /// The same limit applies to a press outside after the release. It does not apply in the next frame.
    #[must_use]
    pub fn open(mut self, open: &'a mut bool) -> Self {
        self.open = Some(open);
        self
    }

    /// The side of the trigger on which it stands, as long as there is room.
    #[must_use]
    pub fn side(mut self, side: PopoverSide) -> Self {
        self.side = side;
        self
    }

    #[must_use]
    pub fn align(mut self, align: PopoverAlign) -> Self {
        self.align = align;
        self
    }

    /// Its id in egui. Without one, its place in the window gives it.
    #[must_use]
    pub fn id(mut self, id: Id) -> Self {
        self.id = Some(id);
        self
    }

    pub fn show(self, ui: &mut Ui, content: impl FnOnce(&mut Ui)) -> PopoverAnswer {
        let theme = Theme::of(ui.ctx());
        let id = self.id.unwrap_or_else(|| ui.next_auto_id());
        let mut own = kept::<IsOpen>(ui.ctx(), id).is_some_and(|open| open.0);
        let is_own = self.open.is_none();
        let open = self.open.unwrap_or(&mut own);
        if self.trigger.is_none() {
            let place = format!("Popover \"{}\"", self.label);
            report(
                ui.ctx(),
                &place,
                "it has no trigger, so it cannot stand anywhere.",
            );
        }

        let mut events = Vec::new();
        let mut change = |open: &mut bool, to: bool| {
            *open = to;
            events.push(PopoverEvent::OpenChange(to));
        };
        let drawn = ui.scope(|ui| {
            let trigger = self.trigger?;
            TriggerScope::new(Some(*open)).show(ui, trigger)
        });
        let trigger = drawn.inner;
        match trigger {
            Some(trigger) => mark(ui, "trigger", id.with("trigger"), trigger.place),
            // The application would not learn of it otherwise.
            None if *open => change(open, false),
            None => {}
        }

        let options = PanelOptions {
            is_open: *open,
            kind: PanelKind::Panel,
            is_modal: false,
            role: Role::Dialog,
            name: &self.label,
            around: ui.unique_id(),
            trigger,
            side: match self.side {
                PopoverSide::Top => Side::Top,
                PopoverSide::Right => Side::Right,
                PopoverSide::Bottom => Side::Bottom,
                PopoverSide::Left => Side::Left,
            },
            align: match self.align {
                PopoverAlign::Start => Align::Start,
                PopoverAlign::Center => Align::Center,
                PopoverAlign::End => Align::End,
            },
            focus: PanelFocus::FirstControl,
            toggles: true,
            stays_open: false,
            closes_with_tab: true,
            look: PanelLook {
                fill: look::panel_fill(&theme.colors),
                line: look::panel_line(&theme.colors),
                line_width: look::panel_line_width(),
                shadow: look::panel_shadow(),
                radius: look::panel_radius(),
                padding: vec2(look::panel_padding_x(), look::panel_padding_y()),
                max_width: look::panel_max_width(),
                offset: look::panel_offset(),
                edge_distance: look::EDGE_DISTANCE,
            },
            motion: PanelMotion {
                opens: PanelMovements {
                    opacity: Some(&look::PANEL_OPACITY_WHEN_IT_OPENS_MOTION),
                    scale: Some(&look::PANEL_SCALE_WHEN_IT_OPENS_MOTION),
                    travel: Some(&look::PANEL_Y_WHEN_IT_OPENS_MOTION),
                },
                closes: PanelMovements {
                    opacity: Some(&look::PANEL_OPACITY_WHEN_IT_CLOSES_MOTION),
                    scale: Some(&look::PANEL_SCALE_WHEN_IT_CLOSES_MOTION),
                    travel: Some(&look::PANEL_Y_WHEN_IT_CLOSES_MOTION),
                },
            },
        };
        let shown = panel(ui.ctx(), id, &options, content);
        for to in shown.changes {
            change(open, to == PanelChange::Opens);
        }
        if is_own {
            // Also when it is closed: a frame that egui draws once more would else find what was before.
            keep(ui.ctx(), id, IsOpen(*open));
        }

        let mut answer = PopoverAnswer::new(drawn.response);
        answer.events = events;
        answer
    }
}
