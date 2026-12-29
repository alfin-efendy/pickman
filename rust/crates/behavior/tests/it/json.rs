//! Reads the files of `design/vectors/`. This crate depends on pickman-tokens alone, also in its
//! tests, so it brings the little JSON that those files use: no escapes in a text.

/// One value of a JSON file.
#[derive(Clone, Debug, PartialEq)]
pub enum Json {
    Number(f64),
    Text(String),
    List(Vec<Json>),
    Object(Vec<(String, Json)>),
}

impl Json {
    /// Reads a whole file. Panics with the place of what it cannot read.
    pub fn read(text: &str) -> Self {
        let mut reader = Reader { text, at: 0 };
        let value = reader.value();
        reader.skip_spaces();
        assert_eq!(reader.at, text.len(), "something stands behind the JSON value");
        value
    }

    #[track_caller]
    pub fn get(&self, name: &str) -> &Self {
        let Self::Object(entries) = self else {
            panic!("no object: {self:?}")
        };
        let found = entries.iter().find(|(key, _)| key == name);
        &found.unwrap_or_else(|| panic!("no {name} in {self:?}")).1
    }

    #[track_caller]
    pub fn list(&self) -> &[Self] {
        let Self::List(values) = self else {
            panic!("no list: {self:?}")
        };
        values
    }

    #[track_caller]
    pub fn number(&self) -> f64 {
        let Self::Number(value) = self else {
            panic!("no number: {self:?}")
        };
        *value
    }

    #[track_caller]
    pub fn text(&self) -> &str {
        let Self::Text(value) = self else {
            panic!("no text: {self:?}")
        };
        value
    }
}

struct Reader<'a> {
    text: &'a str,
    at: usize,
}

impl Reader<'_> {
    fn rest(&self) -> &str {
        &self.text[self.at..]
    }

    fn skip_spaces(&mut self) {
        self.at = self.text.len() - self.rest().trim_start().len();
    }

    /// Whether `token` comes next. If so, the reader stands behind it afterwards.
    fn takes(&mut self, token: &str) -> bool {
        self.skip_spaces();
        let next = self.rest().starts_with(token);
        if next {
            self.at += token.len();
        }
        next
    }

    fn expect(&mut self, token: &str) {
        assert!(self.takes(token), "expected {token} at byte {}", self.at);
    }

    /// Everything up to the first character that `ends` accepts.
    fn until(&mut self, ends: impl Fn(char) -> bool) -> String {
        let length = self.rest().find(ends).unwrap_or(self.rest().len());
        let taken = self.rest()[..length].to_owned();
        self.at += length;
        taken
    }

    fn quoted(&mut self) -> String {
        let taken = self.until(|c| c == '"' || c == '\\');
        self.expect("\"");
        taken
    }

    /// The entries of a list or an object, up to `end`.
    fn entries<T>(&mut self, end: &str, mut entry: impl FnMut(&mut Self) -> T) -> Vec<T> {
        let mut entries = Vec::new();
        if self.takes(end) {
            return entries;
        }
        loop {
            entries.push(entry(self));
            if self.takes(end) {
                return entries;
            }
            self.expect(",");
        }
    }

    fn value(&mut self) -> Json {
        if self.takes("{") {
            return Json::Object(self.entries("}", |reader| {
                reader.expect("\"");
                let name = reader.quoted();
                reader.expect(":");
                (name, reader.value())
            }));
        }
        if self.takes("[") {
            return Json::List(self.entries("]", Self::value));
        }
        if self.takes("\"") {
            return Json::Text(self.quoted());
        }
        let at = self.at;
        let number = self.until(|c| c.is_whitespace() || ",]}".contains(c));
        Json::Number(
            number
                .parse()
                .unwrap_or_else(|_| panic!("no JSON value that is known here at byte {at}: {number}")),
        )
    }
}

#[test]
fn a_file_is_read_as_it_is_written() {
    let read = Json::read(r##"{ "a": [1, -0.5, 2e3], "b": { "c": "#ee343b" }, "d": [] }"##);
    let numbers: Vec<f64> = read.get("a").list().iter().map(Json::number).collect();
    assert_eq!(numbers, [1.0, -0.5, 2000.0]);
    assert_eq!(read.get("b").get("c").text(), "#ee343b");
    assert_eq!(read.get("d").list(), []);
}
