/// The menu that an iPhone has itself for a text that is selected.
library;

import 'dart:async';

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

import 'selection_toolbar.dart';

/// Shows that menu and takes it away again. It belongs to the connection of a field with the keyboard, so Flutter
/// fails when nobody has one.
class SelectionSystemMenu {
  SelectionSystemMenu({required this.onGone});

  /// The system has taken it away itself, after a press in it or elsewhere.
  final VoidCallback onGone;

  SystemContextMenuController? _controller;

  /// Whether the system shows it, as far as anybody has said so.
  bool get isShown => _isShown;
  var _isShown = false;

  /// Shows it beside [around], a place in the window, or moves it there.
  void show(
    EditableTextState editable,
    Rect around,
    List<SelectionDeed> deeds,
  ) {
    final words = WidgetsLocalizations.of(editable.context);
    final controller = _controller ??= SystemContextMenuController(
      onSystemHide: () {
        _isShown = false;
        onGone();
      },
    );
    _isShown = true;
    unawaited(
      controller.showWithItems(around, [
        for (final deed in deeds)
          switch (deed) {
            SelectionDeed.cut => const IOSSystemContextMenuItemCut(),
            SelectionDeed.copy => const IOSSystemContextMenuItemCopy(),
            SelectionDeed.paste => const IOSSystemContextMenuItemPaste(),
            SelectionDeed.selectAll =>
              const IOSSystemContextMenuItemSelectAll(),
          }.getData(words),
        if (editable.lookUpEnabled)
          const IOSSystemContextMenuItemLookUp().getData(words),
        if (editable.searchWebEnabled)
          const IOSSystemContextMenuItemSearchWeb().getData(words),
        if (editable.shareEnabled)
          const IOSSystemContextMenuItemShare().getData(words),
      ]),
    );
  }

  void hide() {
    if (!_isShown) return;
    _isShown = false;
    unawaited(_controller!.hide());
  }

  void dispose() {
    hide();
    _controller?.dispose();
  }
}
