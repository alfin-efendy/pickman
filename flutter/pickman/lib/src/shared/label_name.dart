/// The name that a Label gives to a control elsewhere. Both were given the same focus node, and by it
/// they find each other.
library;

import 'package:flutter/rendering.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/widgets.dart';

/// The text of the Label that names the control with one focus node.
class LabelName extends ChangeNotifier {
  LabelName._();

  factory LabelName.of(FocusNode control) => _all[control] ??= LabelName._();

  static final _all = Expando<LabelName>();

  RenderExcludeSemantics? _label;
  Object? _taker;

  /// Null while no Label names the control.
  String? get text => _text;
  String? _text;

  /// Where two name one control, the last one counts.
  void give(RenderExcludeSemantics label, String text) {
    if (_label == label && _text == text) return;
    _label?.excluding = false;
    _label = label;
    _text = text;
    label.excluding = false;
    _tell();
  }

  void takeBack(RenderExcludeSemantics label) {
    if (_label != label) return;
    label.excluding = false;
    _label = null;
    _text = null;
    _tell();
  }

  // Update the semantics before Flutter assembles this frame's tree. A rebuild
  // in the next frame would leave two names when a control comes and none when it goes.
  String? _take(Object control) {
    _taker = control;
    _label?.excluding = true;
    return text;
  }

  void _leave(Object control) {
    if (_taker != control) return;
    _taker = null;
    _label?.excluding = false;
  }

  /// A Label and its control tell this while they are built, so what depends on it waits for the next
  /// frame.
  void _tell() => SchedulerBinding.instance
    ..addPostFrameCallback((_) => notifyListeners())
    ..ensureVisualUpdate();
}

/// Builds with the text of the Label that names [control], or with null.
class LabelNameBuilder extends StatefulWidget {
  const LabelNameBuilder({
    super.key,
    required this.control,
    required this.builder,
  });

  /// The focus node that the application has given to the control. Without one, no Label can name it.
  final FocusNode? control;

  final Widget Function(BuildContext context, String? name) builder;

  @override
  State<LabelNameBuilder> createState() => _LabelNameBuilderState();
}

class _LabelNameBuilderState extends State<LabelNameBuilder> {
  LabelName? _name;

  @override
  void initState() {
    super.initState();
    _listen();
  }

  @override
  void didUpdateWidget(LabelNameBuilder before) {
    super.didUpdateWidget(before);
    if (before.control != widget.control) _listen();
  }

  @override
  void deactivate() {
    _stop();
    super.deactivate();
  }

  @override
  void activate() {
    super.activate();
    _listen();
  }

  void _listen() {
    _stop();
    _name = switch (widget.control) {
      final control? => LabelName.of(control)..addListener(_changed),
      null => null,
    };
  }

  void _stop() {
    _name
      ?..removeListener(_changed)
      .._leave(this);
    _name = null;
  }

  void _changed() => setState(() {});

  @override
  Widget build(BuildContext context) =>
      widget.builder(context, _name?._take(this));
}

/// What a screen reader gets of a control: [properties], with the text of the Label that names
/// [control] in place of its own label.
class NamedByLabel extends StatelessWidget {
  const NamedByLabel({
    super.key,
    required this.control,
    required this.properties,
    required this.child,
  });

  final FocusNode? control;
  final SemanticsProperties properties;
  final Widget child;

  /// The name that the control around [context] is announced by now.
  static String? around(BuildContext context) =>
      switch (context.findAncestorWidgetOfExactType<NamedByLabel>()) {
        NamedByLabel(:final control, :final properties) =>
          textFor(control) ?? properties.label,
        null => null,
      };

  /// The text of the Label that names the control with this focus node now.
  static String? textFor(FocusNode? control) =>
      control == null ? null : LabelName.of(control).text;

  @override
  Widget build(BuildContext context) => LabelNameBuilder(
    control: control,
    builder: (context, name) =>
        _Named(name: name, properties: properties, child: child),
  );
}

class _Named extends SingleChildRenderObjectWidget {
  const _Named({
    required this.name,
    required this.properties,
    required super.child,
  });

  final String? name;
  final SemanticsProperties properties;

  @override
  _RenderNamed createRenderObject(BuildContext context) => _RenderNamed(
    name,
    properties: properties,
    textDirection: Directionality.maybeOf(context),
  );

  @override
  void updateRenderObject(BuildContext context, _RenderNamed renderObject) =>
      renderObject
        ..name = name
        ..properties = properties
        ..textDirection = Directionality.maybeOf(context);
}

/// Properties cannot be copied with another label, so that one is set here.
class _RenderNamed extends RenderSemanticsAnnotations {
  _RenderNamed(
    this._name, {
    required super.properties,
    required super.textDirection,
  }) : super(container: true);

  String? _name;
  set name(String? value) {
    if (value == _name) return;
    _name = value;
    markNeedsSemanticsUpdate();
  }

  @override
  void describeSemanticsConfiguration(SemanticsConfiguration config) {
    super.describeSemanticsConfiguration(config);
    if (_name case final name?) config.label = name;
  }
}
