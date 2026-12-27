//! What the generated looks are made of. `look.rs` of a component takes its types from here, so that
//! a state, a movement and a text style are the same thing in every component.

use core::fmt;
use core::time::Duration;
use std::rc::Rc;

use pickman_behavior::spring::Transition;
use pickman_tokens::icons::Icon;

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

/// A text style of the tokens, with the numbers as the tokens write them.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct TextLook {
    pub family: &'static [&'static str],
    pub size: f32,
    pub line: f32,
    pub weight: u16,
    pub tracking: f32,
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
