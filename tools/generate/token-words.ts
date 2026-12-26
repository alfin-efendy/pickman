// The word list for the names of tokens, and the words no name may be.
// Every step of a name stands on the list as it is written: color.primary.text is made of `color`,
// `primary` and `text`. A new name is a new line here, so that it is chosen and never slips in.

/** Every step a name may be made of. */
export const TOKEN_WORDS: ReadonlySet<string> = new Set([
  // The groups.
  ...["color", "space", "radius", "control", "breakpoint", "opacity", "text", "shadow", "motion"],
  // Colours, the families of the accent rule and their eight roles.
  ...["background", "card", "foreground", "mutedForeground", "border", "borderStrong", "outline", "ring"],
  ...["hover", "pressed", "selection", "scrim"],
  ...["primary", "destructive", "success", "warning"],
  ...["fill", "on", "tint", "tintHover"],
  // Distances, corners, heights and window widths.
  ...["s2", "s4", "s6", "s8", "s12", "s16", "s20", "s24", "s32"],
  ...["mark", "row", "panel", "container", "full"],
  ...["pointer", "touch", "sm", "md", "lg", "tab"],
  ...["compact", "disabled"],
  // Text.
  ...["family", "sans", "mono", "size", "line", "weight", "tracking"],
  ...["display", "title", "heading", "subheading", "body", "label", "caption", "captionStrong", "micro"],
  "code",
  // Shadows and motion.
  "dialog",
  ...["duration", "d120", "d160", "d200", "d300"],
  ...["curve", "out", "standard", "inOut"],
  ...["spring", "press", "swap", "glide", "pill", "unroll", "sheet", "stiffness", "damping", "mass"],
])

/** The words that cannot be a name in Dart, with `await` and `yield`, which an async body reserves. */
const DART = [
  ...["assert", "await", "break", "case", "catch", "class", "const", "continue", "default", "do", "else"],
  ...["enum", "extends", "false", "final", "finally", "for", "if", "in", "is", "new", "null", "rethrow"],
  ...["return", "super", "switch", "this", "throw", "true", "try", "var", "void", "while", "with", "yield"],
]

/** The words that Rust uses in edition 2024, and those it keeps for later. */
const RUST = [
  ...["as", "async", "await", "break", "const", "continue", "crate", "dyn", "else", "enum", "extern"],
  ...["false", "fn", "for", "if", "impl", "in", "let", "loop", "match", "mod", "move", "mut", "pub", "ref"],
  ...["return", "self", "Self", "static", "struct", "super", "trait", "true", "type", "unsafe", "use"],
  ...["where", "while"],
  ...["abstract", "become", "box", "do", "final", "gen", "macro", "override", "priv", "try", "typeof"],
  ...["unsized", "virtual", "yield"],
]

export const RESERVED_WORDS: { language: string; words: ReadonlySet<string> }[] = [
  { language: "Dart", words: new Set(DART) },
  { language: "Rust", words: new Set(RUST) },
]
