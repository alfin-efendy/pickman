import 'package:flutter/foundation.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';

/// What a group of controls says to the presses in it.
///
/// While [isShut] says so, a `Pressable` in it is as one that is disabled, at once and also between two of
/// its builds: it takes no press, no key and no focus, and a press that is on its way is lost. An Input Group
/// shuts its Buttons with it when its Input is disabled, of which they hear only after the frame. To draw
/// them as disabled is up to the `FieldScope` that they get then.
class PressGate extends InheritedWidget {
  const PressGate({
    super.key,
    required ValueListenable<bool> this.isShut,
    required this.allowsPress,
    required this.isKnownByName,
    required super.child,
  });

  /// Lets everything through, whatever stands around it.
  const PressGate.none({super.key, required super.child})
    : isShut = null,
      allowsPress = null,
      isKnownByName = false;

  /// Where the group cuts its controls off, a press ends too. The point is in window coordinates.
  /// Only the last check, just before the Button takes the focus for a press, sets `forPress`.
  final bool Function(BuildContext context, Offset point, {bool forPress})?
  allowsPress;

  /// It may change while other widgets are built or laid out.
  final ValueListenable<bool>? isShut;

  /// Whether a control in it is another one as soon as it has another name, because nothing else tells it from
  /// the one that stood in its place. A press on the first one is then none on the second.
  final bool isKnownByName;

  /// The one around [context], or one that lets everything through.
  static PressGate of(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<PressGate>() ?? _none;

  static const _none = PressGate.none(child: SizedBox.shrink());

  @override
  bool updateShouldNotify(PressGate before) =>
      isShut != before.isShut ||
      allowsPress != before.allowsPress ||
      isKnownByName != before.isKnownByName;

  /// A Button may already be built when the Input shuts the gate. Read it again when the semantics are made.
  Widget announce({required bool disabled, required Widget child}) =>
      isShut == null ? child : _Enabled(isShut!, disabled, child);
}

class _Enabled extends SingleChildRenderObjectWidget {
  const _Enabled(this.shut, this.disabled, Widget child) : super(child: child);

  final ValueListenable<bool> shut;
  final bool disabled;

  @override
  _RenderEnabled createRenderObject(BuildContext context) =>
      _RenderEnabled(this);

  @override
  void updateRenderObject(BuildContext context, _RenderEnabled renderObject) =>
      renderObject.update(this);
}

class _RenderEnabled extends RenderProxyBox {
  _RenderEnabled(this._state);

  _Enabled _state;

  void update(_Enabled state) {
    if (attached && state.shut != _state.shut) {
      _state.shut.removeListener(markNeedsSemanticsUpdate);
      state.shut.addListener(markNeedsSemanticsUpdate);
    }
    _state = state;
    markNeedsSemanticsUpdate();
  }

  @override
  void attach(PipelineOwner owner) {
    super.attach(owner);
    _state.shut.addListener(markNeedsSemanticsUpdate);
  }

  @override
  void detach() {
    _state.shut.removeListener(markNeedsSemanticsUpdate);
    super.detach();
  }

  @override
  void describeSemanticsConfiguration(SemanticsConfiguration config) {
    super.describeSemanticsConfiguration(config);
    config.isEnabled = !_state.disabled && !_state.shut.value;
  }
}
