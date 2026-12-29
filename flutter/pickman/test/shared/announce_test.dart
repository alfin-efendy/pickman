import 'package:flutter/semantics.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/src/shared/announce.dart';

void main() {
  testWidgets('a status waits for its turn and an alert does not', (
    tester,
  ) async {
    announce('Copied', AnnounceRole.status);
    announce('No connection', AnnounceRole.alert);
    await tester.pump();
    expect(
      [
        for (final one in tester.takeAnnouncements())
          (one.message, one.assertiveness),
      ],
      [
        ('Copied', Assertiveness.polite),
        ('No connection', Assertiveness.assertive),
      ],
    );
  });
}
