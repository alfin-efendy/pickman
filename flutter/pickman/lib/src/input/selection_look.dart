import 'package:flutter/widgets.dart';

import '../shared/selection_toolbar.dart';
import '../shared/selection_tools.dart';
import '../theme/theme.dart';
import '../tokens/tokens.dart';
import 'look.g.dart';

/// The look of the handles and of the toolbar, which the contract of Input has for every text field.
SelectionToolsLook selectionToolsLook(PmThemeData theme) {
  final look = InputLook(theme.colors, theme.text, theme.iconScale);
  return (
    handleSize: look.handleSize(),
    handleFill: look.handleFill(),
    toolbarOffset: look.toolbarOffset(),
    toolbar: SelectionToolbarLook(
      padding: EdgeInsets.symmetric(
        horizontal: look.toolbarPaddingX(),
        vertical: look.toolbarPaddingY(),
      ),
      minWidth: look.toolbarMinWidth(),
      maxWidth: look.toolbarMaxWidth(),
      radius: look.toolbarRadius(),
      fill: look.toolbarFill(),
      line: look.toolbarLine(),
      lineWidth: look.toolbarLineWidth(),
      shadow: look.toolbarShadow(),
      itemHeight: look.toolbarItemHeight(),
      itemPaddingX: look.toolbarItemPaddingX(),
      itemRadius: look.toolbarItemRadius(),
      itemFill: look.toolbarItemFill,
      itemFillMotion: InputLook.toolbarItemFillMotion,
      itemText: look.toolbarItemText(),
      itemColor: look.toolbarItemColor(),
      // The contract names no press area for a handle or a button. This is the 48 of a finger.
      pressArea: PmControl.base.touchMd,
    ),
  );
}
