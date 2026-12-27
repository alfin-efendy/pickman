//! What the runner needs of a contract. `bun run check design` has found the file sound.

use std::collections::BTreeMap;
use std::fs;

use pickman_gallery::options::{Options, Value};
use serde_json::{Map, Value as Json, json};

use super::Fault;

pub struct Contract(Json);

impl Contract {
    /// The contract in `design/components/`, by the name of its file.
    pub fn read(file: &str) -> Self {
        let path = format!(
            "{}/../../design/components/{file}.json",
            env!("CARGO_MANIFEST_DIR")
        );
        let text = fs::read_to_string(&path).unwrap_or_else(|error| panic!("{path}: {error}"));
        Self(serde_json::from_str(&text).unwrap_or_else(|error| panic!("{path}: {error}")))
    }

    /// One that a test writes itself.
    pub fn new(json: Json) -> Self {
        Self(json)
    }

    pub fn name(&self) -> &str {
        self.0["name"].as_str().unwrap_or_default()
    }

    /// The cases, as the file has them.
    pub fn cases(&self) -> &[Json] {
        self.0["cases"].as_array().map_or(&[], Vec::as_slice)
    }

    /// What the options hold that nobody sets. A mount gives a further value that changes, such as
    /// `open`, to the component only when the options hold it.
    pub fn defaults(&self) -> Options {
        let mut defaults = Options::default();
        for (name, option) in entries(&self.0["options"]) {
            if platforms(option).is_none_or(|only| only.contains(&"egui")) {
                defaults.set(name, value_of(&option["default"]));
            }
        }
        defaults
    }

    /// The other components of a fixture, each by the name that the fixture gives it.
    pub fn uses(&self, fixture: &str) -> BTreeMap<String, String> {
        let uses = entries(&self.0["fixtures"][fixture]["uses"]);
        uses.map(|(name, component)| (name.clone(), component.as_str().unwrap_or_default().to_owned()))
            .collect()
    }

    /// What a fixture is, in words.
    pub fn about(&self, fixture: &str) -> &str {
        self.0["fixtures"][fixture]["about"].as_str().unwrap_or_default()
    }

    /// The parts with a role of their own, such as the title of a Card.
    pub fn parts_with_a_role(&self) -> Vec<&str> {
        let parts = entries(&self.0["access"]["parts"]);
        parts.map(|(name, _)| name.as_str()).collect()
    }

    /// Every role that the component can have.
    pub fn roles(&self) -> Vec<&str> {
        match &self.0["access"]["role"] {
            Json::String(role) => vec![role],
            // A map along one option.
            map => entries(map)
                .flat_map(|(_, along)| entries(along))
                .filter_map(|(_, role)| role.as_str())
                .collect(),
        }
    }
}

/// The platforms on which a case or an option exists, or none when it exists on all of them.
pub fn platforms(one: &Json) -> Option<Vec<&str>> {
    let only = one["only"].as_array()?;
    Some(only.iter().filter_map(Json::as_str).collect())
}

/// Refuses what stands beside these keys. A key that nobody reads would pass for one that holds.
pub fn only_known(json: &Json, keys: &[&str]) -> Result<(), Fault> {
    let mut found = entries(json);
    match found.find(|(key, _)| !keys.contains(&key.as_str())) {
        Some((key, _)) => Err(unknown(key)),
        None => Ok(()),
    }
}

pub fn unknown(what: &str) -> Fault {
    format!("the runner does not know {what}")
}

/// The entries of an object, and nothing of what is missing.
pub fn entries(json: &Json) -> impl Iterator<Item = (&String, &Json)> {
    json.as_object().into_iter().flat_map(Map::iter)
}

/// A value of a contract, as the mounts read it.
pub fn value_of(json: &Json) -> Value {
    match json {
        Json::Null => Value::Null,
        Json::Bool(value) => Value::Bool(*value),
        Json::Number(value) => Value::Number(value.as_f64().unwrap_or(f64::NAN)),
        Json::String(value) => Value::Text(value.clone()),
        Json::Array(values) => Value::List(values.iter().map(value_of).collect()),
        Json::Object(_) => {
            let mut fields = Options::default();
            for (name, value) in entries(json) {
                fields.set(name, value_of(value));
            }
            Value::Object(fields)
        }
    }
}

/// A value of a component, as a contract writes it.
pub fn json_of(value: &Value) -> Json {
    match value {
        Value::Null => Json::Null,
        Value::Bool(value) => json!(value),
        // A contract writes 5, not 5.0.
        Value::Number(value) if value.fract() == 0.0 => json!(*value as i64),
        Value::Number(value) => json!(value),
        Value::Text(value) => json!(value),
        Value::List(values) => values.iter().map(json_of).collect(),
        Value::Object(fields) => {
            let fields = fields.iter();
            fields
                .map(|(name, value)| (name.to_owned(), json_of(value)))
                .collect()
        }
    }
}
