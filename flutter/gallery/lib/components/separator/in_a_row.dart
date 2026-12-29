import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

import '../../mounts.g.dart';

Widget inARowFixture(Map<String, Object?> options, Emit emit) => Builder(
  builder: (context) {
    final PmThemeData(:colors, :space, :text) = PmTheme.of(context);
    final style = text.body.copyWith(color: colors.foreground);
    return IntrinsicHeight(
      child: Row(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: space.s12,
        children: [
          Text('General', style: style),
          mountSeparator(options, emit),
          Text('Model', style: style),
        ],
      ),
    );
  },
);
