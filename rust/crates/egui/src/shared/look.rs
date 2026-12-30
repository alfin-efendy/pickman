//! What the generated looks are made of. `look.rs` of a component takes its types from here, so that
//! a state, a movement and a text style are the same thing in every component.

use core::fmt;
use core::time::Duration;
use std::rc::Rc;

use egui::{Context, Id};
use pickman_behavior::curve::curve_at;
use pickman_behavior::spring::Transition;
use pickman_tokens::Cubic;
use pickman_tokens::icons::Icon;

use crate::theme::{Kind, Moves, moving};

/// What an application draws inside a component.
pub type Content<'a> = Box<dyn FnOnce(&mut egui::Ui) + 'a>;

/// Draws an icon of the application into its place, in the colour of the text beside it.
pub type DrawIcon<'a> = Rc<dyn Fn(&mut egui::Ui, egui::Rect, egui::Color32) + 'a>;

/// What an icon option takes: an icon of the kit, or a closure that draws one.
#[derive(Clone)]
pub enum IconOption<'a> {
    Kit(Icon),
    Own(DrawIcon<'a>),
}

impl fmt::Debug for IconOption<'_> {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Kit(icon) => formatter.debug_tuple("Kit").field(icon).finish(),
            Self::Own(_) => formatter.write_str("Own(..)"),
        }
    }
}

impl From<Icon> for IconOption<'_> {
    fn from(icon: Icon) -> Self {
        Self::Kit(icon)
    }
}

impl<'a, F: Fn(&mut egui::Ui, egui::Rect, egui::Color32) + 'a> From<F> for IconOption<'a> {
    fn from(draw: F) -> Self {
        Self::Own(Rc::new(draw))
    }
}

/// The states that a part is in. Several can hold at once. A value of a contract looks only at those
/// that it names, and the last of them in the order of these fields counts.
#[derive(Clone, Copy, Debug, Default, Eq, PartialEq)]
pub struct States {
    pub hover: bool,
    pub active: bool,
    pub pressed: bool,
    pub focus: bool,
    pub error: bool,
    pub loading: bool,
    pub disabled: bool,
}

/// What is chosen about a part, read as `States` are.
#[derive(Clone, Copy, Debug, Default, Eq, PartialEq)]
pub struct Choices {
    pub checked: bool,
    pub mixed: bool,
    pub selected: bool,
    pub open: bool,
}

/// What the numbers of a movement mean. A scale, an opacity and a turn have no unit.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum MovementUnit {
    None,
    /// Points.
    Px,
    /// Of the natural size: 1 is all of it.
    Share,
}

/// What a movement does under reduced motion.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Reduced {
    /// It is at its end at once.
    Jump,
    /// It moves as ever.
    Keep,
    /// It stands still, and the opacity goes up and down instead.
    Pulse,
}

/// Where a movement has its time from.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Timing {
    Own(Transition),
    /// The progress of another movement.
    Follows(&'static Movement),
}

/// A movement of a contract.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Movement {
    pub unit: MovementUnit,
    /// Missing: the value that the property has.
    pub from: Option<f32>,
    /// Missing: the natural value of the property.
    pub to: Option<f32>,
    /// What it passes through instead of `from` and `to`, with straight lines between them.
    pub values: &'static [f32],
    /// When it reaches each of `values`, as a share of the whole.
    pub at: &'static [f32],
    pub timing: Timing,
    pub delay: Duration,
    /// It begins again for ever, and its curve runs once between two of its values.
    pub repeats: bool,
    pub reduced: Reduced,
}

impl Movement {
    /// The value on its way to `target`, as `moving` of the theme gives it. A movement that repeats goes
    /// through `looping`, and the component itself waits for a delay.
    pub fn toward<T: Moves>(&self, ctx: &Context, id: Id, target: T) -> T {
        let kind = match self.reduced {
            Reduced::Jump => Kind::Place,
            Reduced::Keep | Reduced::Pulse => Kind::Look,
        };
        moving(ctx, id, target, self.transition(), kind)
    }

    /// The value on its way to `to` while something is there, and back to `from` when it is not.
    pub fn between(&self, ctx: &Context, id: Id, is_there: bool) -> f32 {
        self.toward(ctx, id, self.end(is_there))
    }

    /// Starts it at `now`, or without one at `from`, on its way to `to`. The `id` is a new one each time.
    pub fn begin(&self, ctx: &Context, id: Id, now: Option<f32>) {
        self.toward(ctx, id, now.unwrap_or_else(|| self.end(false)));
        self.between(ctx, id, true);
    }

    /// The same as `between` for a movement that waits for its delay first. It has a duration, not a spring.
    pub fn after_its_delay(&self, ctx: &Context, id: Id, is_there: bool) -> f32 {
        let Transition::Timed { duration, curve } = self.transition() else {
            return self.between(ctx, id, is_there);
        };
        // One movement goes over the delay and the duration, so that no frame has to come between them.
        let clock = Self {
            from: Some(0.0),
            to: Some(1.0),
            timing: Timing::Own(Transition::Timed {
                duration: self.delay + duration,
                curve: Cubic::new(0.0, 0.0, 1.0, 1.0),
            }),
            ..*self
        };
        let passed = clock.between(ctx, id, is_there) * (self.delay + duration).as_secs_f32();
        let share = (passed - self.delay.as_secs_f32()) / duration.as_secs_f32();
        let share = curve_at(curve, f64::from(share.clamp(0.0, 1.0))) as f32;
        let (from, to) = (self.end(false), self.end(true));
        from + (to - from) * share
    }

    /// Where `between` comes to rest.
    #[must_use]
    pub fn end(&self, is_there: bool) -> f32 {
        let end = if is_there { self.to } else { self.from };
        end.unwrap_or_default()
    }

    /// How long it takes, or its spring.
    pub(super) fn transition(&self) -> Transition {
        match self.timing {
            Timing::Own(transition) => transition,
            Timing::Follows(other) => other.transition(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::IconOption;
    use pickman_tokens::icons::Icon;

    #[test]
    fn an_icon_option_takes_an_icon_of_the_kit_and_a_closure_that_draws() {
        let kit = IconOption::from(Icon::Eye);
        assert!(matches!(kit, IconOption::Kit(Icon::Eye)));
        let own = IconOption::from(|_: &mut egui::Ui, _: egui::Rect, _: egui::Color32| {});
        assert!(matches!(own, IconOption::Own(_)));
    }
}
