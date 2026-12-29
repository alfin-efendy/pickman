/// A row that scrolls sideways when it does not fit, keeping the focused item in view.
library;

import 'package:flutter/widgets.dart';

/// Scrolls [child] horizontally when the room is too narrow, and brings the item with the focus
/// into view.
class ScrollRow extends StatefulWidget {
  const ScrollRow({super.key, required this.child});

  final Widget child;

  @override
  State<ScrollRow> createState() => _ScrollRowState();
}

class _ScrollRowState extends State<ScrollRow> {
  final _controller = ScrollController();

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  /// Brings the focused widget into view, if it is in this scrollable.
  void _onFocusChange() {
    final focus = FocusManager.instance.primaryFocus;
    if (focus == null) return;
    final context = focus.context;
    if (context == null) return;
    final render = context.findRenderObject();
    if (render is! RenderBox || !render.attached) return;
    // Scroll the focused item into the viewport.
    _controller.position.ensureVisible(
      render,
      alignment: 0.5,
      duration: const Duration(milliseconds: 160),
    );
  }

  @override
  Widget build(BuildContext context) => NotificationListener<FocusNotification>(
    onNotification: (_) {
      // When a child gets focus, scroll to it.
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _onFocusChange();
      });
      return false;
    },
    child: SingleChildScrollView(
      controller: _controller,
      scrollDirection: Axis.horizontal,
      clipBehavior: Clip.none,
      child: widget.child,
    ),
  );
}

/// Sent up the tree when a child gets focus. The [ScrollRow] listens for it.
class FocusNotification extends Notification {
  const FocusNotification();
}
