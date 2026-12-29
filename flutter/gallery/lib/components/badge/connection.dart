import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

import '../../mounts.g.dart';
import '../../use.dart';

Widget connectionFixture(Map<String, Object?> options, Emit emit) =>
    _Connection(options: options, emit: emit);

/// A Button that connects, and the Badge that says how far it is.
class _Connection extends StatefulWidget {
  const _Connection({required this.options, required this.emit});

  final Map<String, Object?> options;
  final Emit emit;

  @override
  State<_Connection> createState() => _ConnectionState();
}

class _ConnectionState extends State<_Connection> {
  /// What the connection has changed of the options.
  var _state = const <String, Object?>{};
  Timer? _connecting;

  @override
  void dispose() {
    _connecting?.cancel();
    super.dispose();
  }

  void _connect() {
    setState(
      () => _state = const {
        'label': 'Connecting…',
        'variant': 'secondary',
        'loading': true,
      },
    );
    _connecting?.cancel();
    _connecting = Timer(
      const Duration(milliseconds: 1500),
      () => setState(
        () => _state = const {
          'label': 'Connected',
          'variant': 'success',
          'loading': false,
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) => Row(
    mainAxisSize: MainAxisSize.min,
    spacing: PmTheme.of(context).space.s12,
    children: [
      Use(
        'connect',
        child: PmButton(label: 'Connect', onPress: _connect),
      ),
      Flexible(child: mountBadge({...widget.options, ..._state}, widget.emit)),
    ],
  );
}
