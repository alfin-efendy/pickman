//! Comparing text: lower case, and without the accents of Latin letters.

mod table;

use table::LETTERS;

/// The text in lower case and without accents, as two texts are compared.
#[must_use]
pub fn fold(text: &str) -> String {
    // An accent that stands behind its letter, in a text that is already decomposed, is dropped.
    text.chars()
        .filter(|letter| !('\u{300}'..='\u{36f}').contains(letter))
        .flat_map(|letter| without_accent(letter).to_lowercase())
        .collect()
}

fn without_accent(letter: char) -> char {
    match LETTERS.binary_search_by_key(&letter, |pair| pair.0) {
        Ok(at) => LETTERS[at].1,
        Err(_) => letter,
    }
}

#[cfg(test)]
mod tests {
    use super::fold;

    const VECTORS: &str = include_str!("../../../../design/vectors/letters.json");

    /// Every string of a JSON text, in its order. This crate has no JSON reader, and the vectors
    /// hold nothing else that this test needs.
    fn strings(json: &str) -> Vec<String> {
        let mut found = Vec::new();
        let mut rest = json.chars();
        while rest.any(|sign| sign == '"') {
            let mut units: Vec<u16> = Vec::new();
            loop {
                match rest.next().expect("a string ends") {
                    '"' => break,
                    '\\' => {
                        assert_eq!(rest.next(), Some('u'), "the vectors use no other escape");
                        let digits: String = rest.by_ref().take(4).collect();
                        units.push(u16::from_str_radix(&digits, 16).expect("four hexadecimal digits"));
                    }
                    sign => units.extend(sign.encode_utf16(&mut [0; 2]).iter()),
                }
            }
            found.push(String::from_utf16(&units).expect("whole letters"));
        }
        found
    }

    #[test]
    fn fold_gives_the_text_of_the_vectors() {
        let strings = strings(VECTORS);
        // "about", its text and "cases", and then three keys with their texts for each case.
        let (head, cases) = strings.split_at(3);
        assert_eq!(head[2], "cases");
        assert_eq!(cases.len(), 6 * VECTORS.matches(r#""folded":"#).count());
        let mut wrong = Vec::new();
        for case in cases.chunks(6) {
            let [name_key, name, text_key, text, folded_key, folded] = case else {
                panic!("a case is cut off: {case:?}")
            };
            assert_eq!([name_key, text_key, folded_key], ["name", "text", "folded"]);
            if fold(text) != *folded {
                wrong.push(format!("{name}: {:?}, wanted {folded:?}", fold(text)));
            }
        }
        assert!(wrong.is_empty(), "{wrong:#?}");
    }
}
