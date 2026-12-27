//! The options of a case or an example, as the mounts read them. A value that the component changes
//! is written back, so whoever holds the options sees what an application would.

use std::collections::BTreeMap;

use eframe::egui;
use pickman_tokens::icons::Icon;

/// One value, as JSON has it.
#[derive(Clone, Debug, PartialEq)]
pub enum Value {
    Null,
    Bool(bool),
    Number(f64),
    Text(String),
    List(Vec<Value>),
    Object(Options),
}

impl From<bool> for Value {
    fn from(value: bool) -> Self {
        Self::Bool(value)
    }
}

impl From<f32> for Value {
    fn from(value: f32) -> Self {
        Self::Number(f64::from(value))
    }
}

impl From<&str> for Value {
    fn from(value: &str) -> Self {
        Self::Text(value.to_owned())
    }
}

impl From<String> for Value {
    fn from(value: String) -> Self {
        Self::Text(value)
    }
}

impl From<Options> for Value {
    fn from(value: Options) -> Self {
        Self::Object(value)
    }
}

impl<T: Into<Value>> From<Option<T>> for Value {
    fn from(value: Option<T>) -> Self {
        value.map_or(Self::Null, Into::into)
    }
}

impl<T: Into<Value>> From<Vec<T>> for Value {
    fn from(values: Vec<T>) -> Self {
        Self::List(values.into_iter().map(Into::into).collect())
    }
}

/// Takes each event of a component: its name in the contract, and its value if it has one.
pub type Emit<'a> = dyn FnMut(&str, Option<Value>) + 'a;

/// Options by their name in the contract. One that is missing or null is not set, and so is one of
/// another kind than it is asked for: the generator refuses a case or an example with such a value.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Options(BTreeMap<String, Value>);

impl Options {
    #[must_use]
    pub fn with(mut self, name: &str, value: impl Into<Value>) -> Self {
        self.set(name, value);
        self
    }

    pub fn set(&mut self, name: &str, value: impl Into<Value>) {
        self.0.insert(name.to_owned(), value.into());
    }

    /// Every option that was set, also one that holds null.
    pub fn iter(&self) -> impl Iterator<Item = (&str, &Value)> {
        self.0.iter().map(|(name, value)| (name.as_str(), value))
    }

    #[must_use]
    pub fn get(&self, name: &str) -> Option<&Value> {
        self.0.get(name).filter(|value| **value != Value::Null)
    }

    #[must_use]
    pub fn flag(&self, name: &str) -> Option<bool> {
        match self.get(name)? {
            Value::Bool(value) => Some(*value),
            _ => None,
        }
    }

    #[must_use]
    pub fn number(&self, name: &str) -> Option<f32> {
        match self.get(name)? {
            Value::Number(value) => Some(*value as f32),
            _ => None,
        }
    }

    #[must_use]
    pub fn text(&self, name: &str) -> Option<&str> {
        match self.get(name)? {
            Value::Text(value) => Some(value),
            _ => None,
        }
    }

    /// The texts of a list, such as the values that are chosen.
    #[must_use]
    pub fn texts(&self, name: &str) -> Option<Vec<String>> {
        let Value::List(values) = self.get(name)? else {
            return None;
        };
        let texts = values.iter().filter_map(|value| match value {
            Value::Text(text) => Some(text.clone()),
            _ => None,
        });
        Some(texts.collect())
    }

    /// The entries of a list, each with its fields.
    pub fn entries(&self, name: &str) -> Option<impl Iterator<Item = &Self>> {
        let Value::List(values) = self.get(name)? else {
            return None;
        };
        Some(values.iter().filter_map(|value| match value {
            Value::Object(entry) => Some(entry),
            _ => None,
        }))
    }

    #[must_use]
    pub fn group(&self, name: &str) -> Option<&Self> {
        match self.get(name)? {
            Value::Object(fields) => Some(fields),
            _ => None,
        }
    }

    /// What an option holds that a component cannot be without.
    ///
    /// # Panics
    ///
    /// When it is not set. Then the case or the fixture is wrong, and nothing can be drawn.
    #[must_use]
    pub fn needed<T>(&self, name: &str, value: Option<T>) -> T {
        value.unwrap_or_else(|| panic!("the option {name} is required, and nobody set it"))
    }

    /// An icon of the kit, by its name in `design/icons/`.
    #[must_use]
    pub fn icon(&self, name: &str) -> Option<Icon> {
        let word = self.text(name)?;
        Icon::ALL
            .into_iter()
            .find(|icon| format!("{icon:?}").eq_ignore_ascii_case(word))
    }

    /// Another control. A case names it with a text, and its id is made from that text.
    #[must_use]
    pub fn target(&self, name: &str) -> Option<egui::Id> {
        self.text(name).map(egui::Id::unique)
    }
}

#[cfg(test)]
mod tests {
    use super::{Options, Value};
    use pickman_tokens::icons::Icon;

    #[test]
    fn null_takes_an_option_back() {
        let mut options = Options::default().with("value", "light");
        assert_eq!(options.text("value"), Some("light"));
        options.set("value", Value::Null);
        assert_eq!(options.text("value"), None);
        assert_eq!(options.get("value"), None);
    }

    #[test]
    fn an_icon_is_found_by_its_name_in_a_contract() {
        let options = Options::default().with("icon", "eyeOff").with("other", "eye");
        assert_eq!(options.icon("icon"), Some(Icon::EyeOff));
        assert_eq!(options.icon("other"), Some(Icon::Eye));
        assert_eq!(options.icon("missing"), None);
    }
}
