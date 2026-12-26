/// pickman: one UI kit for Svelte, Flutter and egui.
///
/// An application takes this one library. Values come from the theme, group by group:
/// `PmTheme.of(context).colors.primaryText`, and in the same way `space`, `radius`, `text`,
/// `shadow` and `motion`. Nothing here imports `material` or `cupertino`.
library;

export 'src/behavior/words.dart';
export 'src/components/components.dart';
export 'src/theme/theme.dart';
export 'src/tokens/fonts.dart';
export 'src/tokens/icons.dart';
export 'src/tokens/tokens.dart';
export 'src/tokens/value.dart';
