//! The words the kit itself shows or announces, in English. An application can replace the whole
//! list, and then gives every word:
//!
//! ```
//! use pickman_behavior::words::Words;
//!
//! let words = Words {
//!     close: "Tutup".into(),
//!     back: "Kembali".into(),
//!     no_results: "Tidak ada hasil".into(),
//!     one_result: "Satu hasil".into(),
//!     results: "Ada {count} hasil".into(),
//!     loading: "Memuat".into(),
//!     notifications: "Pemberitahuan".into(),
//!     cut: "Potong".into(),
//!     copy: "Salin".into(),
//!     paste: "Tempel".into(),
//!     select_all: "Pilih semua".into(),
//! };
//! ```
//!
//! The same list without `back` does not compile:
//!
//! ```compile_fail,E0063
//! use pickman_behavior::words::Words;
//!
//! let words = Words {
//!     close: "Tutup".into(),
//!     no_results: "Tidak ada hasil".into(),
//!     one_result: "Satu hasil".into(),
//!     results: "Ada {count} hasil".into(),
//!     loading: "Memuat".into(),
//!     notifications: "Pemberitahuan".into(),
//!     cut: "Potong".into(),
//!     copy: "Salin".into(),
//!     paste: "Tempel".into(),
//!     select_all: "Pilih semua".into(),
//! };
//! ```

mod list;

pub use list::Words;

/// What a list says about the number of its rows, in the words of the application.
#[must_use]
pub fn results_text(words: &Words, count: usize) -> String {
    match count {
        0 => words.no_results.clone(),
        1 => words.one_result.clone(),
        _ => words.results.replace("{count}", &count.to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::{Words, results_text};

    #[test]
    fn the_words_are_the_english_texts_of_the_design() {
        let words = Words::english();
        assert_eq!(
            [
                words.close,
                words.back,
                words.no_results,
                words.one_result,
                words.results,
                words.loading
            ],
            [
                "Close",
                "Back",
                "No results",
                "1 result",
                "{count} results",
                "Loading"
            ]
        );
        assert_eq!(
            [
                words.notifications,
                words.cut,
                words.copy,
                words.paste,
                words.select_all
            ],
            ["Notifications", "Cut", "Copy", "Paste", "Select all"]
        );
    }

    #[test]
    fn results_text_says_none_one_or_their_number() {
        let words = Words::english();
        assert_eq!(
            [0, 1, 2, 1284].map(|count| results_text(&words, count)),
            ["No results", "1 result", "2 results", "1284 results"]
        );
    }

    #[test]
    fn results_text_takes_the_words_of_the_application() {
        let words = Words {
            results: "Ada {count} hasil".into(),
            ..Words::english()
        };
        assert_eq!(results_text(&words, 2), "Ada 2 hasil");
    }
}
