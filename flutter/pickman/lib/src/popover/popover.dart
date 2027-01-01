import 'package:flutter/semantics.dart';
import 'package:flutter/widgets.dart';

import '../behavior/placement.dart';
import '../shared/moving_presence.dart';
import '../shared/panel.dart';
import '../shared/part.dart';
import '../shared/placed.dart';
import '../shared/surface.dart';
import '../theme/theme.dart';
import 'look.g.dart';

/// Opens a small panel with controls beside the Button that belongs to it, as in
/// `PmPopover(trigger: PmButton(label: 'Accent'), label: 'Accent', open: open, onOpenChange: setOpen, …)`.
///
/// It needs an Overlay above it, which every Navigator brings along.
///
/// A press outside only closes the panel. This includes a screen reader pressing another control of the
/// kit. Flutter sends a screen reader's tap action straight to the control, so a control outside the kit
/// still gets that action and the panel stays open.
///
/// The Back of Android that closes the panel also reaches each `PopScope` and `NavigatorPopHandler` of the application
/// on the page of the Popover, also one beside it, and on the pages around that, with `didPop` false. So such a
/// callback first looks at its own reason to keep the page, and goes on with `maybePop`: a `pop` would take the page of
/// the Popover along.
class PmPopover extends StatelessWidget {
  const PmPopover({
    super.key,
    this.open,
    this.onOpenChange,
    required this.trigger,
    required this.label,
    required this.content,
    this.side = PopoverDefaults.side,
    this.align = PopoverDefaults.align,
  });

  /// Whether the panel is there. It opens and closes when the application changes this. Without it, the
  /// Popover holds that itself.
  ///
  /// One that is open when it comes onto the page stands there at once and leaves the focus where it is. It
  /// moves and takes the focus each time that this becomes true.
  final bool? open;

  /// Is told what the user wants: yes for a press on the trigger, and no for another one, a press outside,
  /// Escape, Back and Tab past an end. It is also told no when the trigger goes while the panel is open.
  ///
  /// When the whole Popover is taken out of the tree while it is open, it is told so only if the widget with a
  /// state that stands nearest around it is still there. Without that nobody can know whether the owner of
  /// this callback still lives, so an application that takes the two away together sets [open] to no itself.
  /// An open Popover keeps its row in a list that builds only some of them, so scrolling does not close it.
  final ValueChanged<bool>? onOpenChange;

  /// A Button, which needs no `onPress` of its own.
  final Widget trigger;

  /// The accessible name of the panel. It is only announced.
  final String label;

  /// What stands in the panel. It scrolls when the window has no room for it.
  final Widget content;

  /// Where the panel stands, as long as there is room.
  final PmPopoverSide side;

  final PmPopoverAlign align;

  static final _moves = {
    PlacedMove.opacity: presenceMove(
      PopoverLook.panelOpacityWhenItOpensMotion,
      PopoverLook.panelOpacityWhenItClosesMotion,
    ),
    PlacedMove.scale: presenceMove(
      PopoverLook.panelScaleWhenItOpensMotion,
      PopoverLook.panelScaleWhenItClosesMotion,
    ),
    PlacedMove.travel: presenceMove(
      PopoverLook.panelYWhenItOpensMotion,
      PopoverLook.panelYWhenItClosesMotion,
    ),
  };

  @override
  Widget build(BuildContext context) => Panel(
    name: 'PmPopover "$label"',
    open: open,
    onOpenChange: onOpenChange,
    moves: _moves,
    firstFocus: (focus) => focus.firstControl,
    onTabPastEnd: (focus, {required forward}) => focus.leave(forward: forward),
    closesOutside: true,
    trigger: Part('trigger', child: trigger),
    builder: _panel,
  );

  Widget _panel(BuildContext context, PanelScene scene) {
    final theme = PmTheme.of(context);
    final look = PopoverLook(theme.colors, theme.text, theme.iconScale);
    return Placed(
      scene: scene,
      side: PanelSide.values.byName(side.name),
      align: PanelAlign.values.byName(align.name),
      gap: look.panelOffset(),
      edge: PopoverLook.edgeDistance,
      maxWidth: look.panelMaxWidth(),
      child: Part(
        'panel',
        child: PanelBody(
          scene: scene,
          semantics: SemanticsProperties(
            role: SemanticsRole.dialog,
            label: label,
            // A screen reader says its name when it opens, and goes into it.
            scopesRoute: true,
            namesRoute: true,
          ),
          child: Surface(
            radius: look.panelRadius(),
            shadow: look.panelShadow(),
            fill: look.panelFill(),
            line: look.panelLine(),
            lineWidth: look.panelLineWidth(),
            child: ClipRRect(
              borderRadius: BorderRadius.circular(look.panelRadius()),
              child: ScrollConfiguration(
                behavior: ScrollConfiguration.of(context)
                    .copyWith(overscroll: false),
                child: SingleChildScrollView(
                  controller: scene.scroll,
                  primary: false,
                  padding: EdgeInsets.symmetric(
                    horizontal: look.panelPaddingX(),
                    vertical: look.panelPaddingY(),
                  ),
                  child: content,
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
