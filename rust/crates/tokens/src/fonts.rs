//! Inter and JetBrains Mono, cut to Latin, Greek and Cyrillic, with general punctuation and
//! currency signs.
//!
//! Both are variable TrueType fonts with the axis `wght`, and both stand under the SIL Open Font
//! License 1.1; the licences lie beside the files in `fonts/`. A program that names neither of the
//! two does not carry them.

/// Inter, the font of every text style but `code`. Its axis `wght` goes from 100 to 900.
pub static INTER: &[u8] = include_bytes!("../fonts/Inter.ttf");

/// JetBrains Mono, the font of the text style `code`. Its axis `wght` goes from 100 to 800.
pub static JETBRAINS_MONO: &[u8] = include_bytes!("../fonts/JetBrainsMono.ttf");
