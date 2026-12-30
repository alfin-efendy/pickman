/// Back on Android, which closes the topmost panel, or takes away what stands at a text field, and leaves no page
/// meanwhile.
library;

import 'package:flutter/foundation.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/widgets.dart';

import 'panel_stack.dart';

/// The page or the dialog that [context] stands in, and those around that.
List<ModalRoute<Object?>> routesAround(BuildContext context) {
  final routes = <ModalRoute<Object?>>[];
  BuildContext? at = context;
  while (at != null) {
    final route = ModalRoute.of(at);
    if (route != null) routes.add(route);
    at = route?.navigator?.context;
  }
  return routes;
}

/// Keeps Back for the [panelStack] as long as one panel is open. A `Panel` makes one for itself.
///
/// Something that is no panel gives [onBack]. It is called in place of what Back does to the panels.
class PanelBack {
  PanelBack([this.onBack]);

  final VoidCallback? onBack;
  final _entry = _BackEntry();
  List<ModalRoute<Object?>> _routes = const [];

  /// The overlay that has told Android of it, where no route does.
  OverlayState? _teller;
  var _isKept = false;

  /// [routes] are those around the panel, and [overlay] holds the panel. With other routes than before it lets go of
  /// these.
  void keep(List<ModalRoute<Object?>> routes, OverlayState overlay) {
    if (_isKept) {
      if (listEquals(routes, _routes)) return;
      release();
    }
    _isKept = true;
    if (onBack case final onBack?) panelStack.takeBack(onBack);
    _routes = routes;
    for (final route in routes) {
      route.registerPopEntry(_entry);
    }
    if (routes.isEmpty) _tell(_teller = overlay);
  }

  void release() {
    if (!_isKept) return;
    _isKept = false;
    if (onBack case final onBack?) panelStack.leaveBack(onBack);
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
      NavigationNotification(canHandlePop: panelStack.wantsBack)
          .dispatch(overlay.context);
    })
    ..ensureVisualUpdate();
}

/// Keeps a route from being left by Back, which the [panelStack] takes instead.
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
