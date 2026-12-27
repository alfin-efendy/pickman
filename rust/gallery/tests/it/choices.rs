//! What stands on the command line.

use pickman_egui::{Color, Mode, MotionPreference};
use pickman_gallery::choices::Choices;
use pickman_gallery::pages;

fn read(line: &str) -> Result<Choices, String> {
    Choices::read(line.split_whitespace().map(str::to_owned))
}

#[test]
fn a_page_and_the_three_choices_are_read_in_any_order() {
    let wanted = Choices {
        page: pages::find("tokens"),
        mode: Mode::Dark,
        accent: Some(Color::new(0x7c, 0x4d, 0xff, 0xff)),
        motion: MotionPreference::Reduced,
    };
    assert_eq!(
        read("tokens --mode dark --accent violet --motion reduced"),
        Ok(wanted)
    );
    assert_eq!(
        read("--motion reduced --accent violet tokens --mode dark"),
        Ok(wanted)
    );
}

#[test]
fn without_a_word_it_is_the_list_of_pages_as_the_system_has_it() {
    let nothing = Choices {
        page: None,
        mode: Mode::System,
        accent: None,
        motion: MotionPreference::System,
    };
    assert_eq!(read(""), Ok(nothing));
}

#[test]
fn what_does_not_exist_is_refused_with_what_there_is_instead() {
    for (line, wanted) in [
        ("tokn", &["tokn", "tokens", "motion"][..]),
        ("--mode dusk", &["dusk", "system", "light", "dark"]),
        ("--accent puce", &["puce", "black-and-white", "violet"]),
        ("--motion slow", &["slow", "system", "reduced"]),
        ("--device phone", &["--device", "--mode", "--accent", "--motion"]),
        ("--mode", &["--mode"]),
        ("tokens motion", &["motion"]),
    ] {
        let refused = read(line).err().unwrap_or_else(|| panic!("{line} is taken"));
        for word in wanted {
            assert!(
                refused.contains(word),
                "{line}: \"{refused}\" does not name {word}"
            );
        }
    }
}
