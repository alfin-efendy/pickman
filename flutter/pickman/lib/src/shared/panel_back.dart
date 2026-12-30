/// Back on Android, which closes the topmost panel and leaves no page meanwhile.
library;

import 'package:flutter/foundation.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/widgets.dart';

import 'panel_stack.dart';

/// Keeps Back for the [panelStack] as long as one panel is open. A `Panel` makes one for itself.
class PanelBack {
  final _entry = _BackEntry();
  List<ModalRoute<Object?>> _routes = const [];

  /// The overlay that has told Android of it, where no route does.
  OverlayState? _teller;
  var _isKept = false;

  /// [routes] are the page that the panel stands in and those around that, and [overlay] holds the panel.
  void keep(List<ModalRoute<Object?>> routes, OverlayState overlay) {
    if (_isKept) return;
    _isKept = true;
    _routes = routes;
    for (final route in routes) {
      route.registerPopEntry(_entry);
    }
    if (routes.isEmpty) _tell(_teller = overlay);
  }

  void release() {
    if (!_isKept) return;
    _isKept = false;
    for (final route in _routes) {
      route.unregisterPopEntry(_entry);
    }
    if (_routes.isEmpty) _tell(_teller!);
  }

  /// Android asks an application for Back only when it wants to hear of it. A route says so by itself.
  /// The overlay does it here, because it is still there when the panel is not.
  static void _tell(OverlayState overlay) => SchedulerBinding.instance
    ..addPostFrameCallback((_) {
      if (!overlay.mounted) return;
      NavigationNotification(canHandlePop: panelStack.top != null)
          .dispatch(overlay.context);
    })
    ..ensureVisualUpdate();
}

/// Keeps a route from being left by Back, which closes the topmost panel instead.
class _BackEntry extends PopEntry<Object?> {
  @override
  final canPopNotifier = const _Never();

  @override
  void onPopInvokedWithResult(bool didPop, Object? result) {
    if (!didPop) panelStack.goBack();
  }
}

class _Never implements ValueListenable<bool> {
  const _Never();

  @override
  bool get value => false;

  @override
  void addListener(VoidCallback listener) {}

  @override
  void removeListener(VoidCallback listener) {}
}
