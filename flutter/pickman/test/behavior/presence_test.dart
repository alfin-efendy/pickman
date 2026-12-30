import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/behavior/curve.dart';
import 'package:pickman/src/behavior/presence.dart';
import 'package:pickman/src/behavior/spring.dart';

/// Goes evenly, so that every value can be worked out.
PmTimed timed(int ms) => PmTimed(
  duration: Duration(milliseconds: ms),
  curve: const PmCubic(0, 0, 1, 1),
);

void main() {
  late Presence panel;
  setUp(
    () => panel = Presence({
      'opacity': PresenceMove(
        before: 0,
        there: 1,
        after: 0,
        enters: timed(100),
        leaves: timed(100),
        jumps: false,
      ),
      'y': PresenceMove(
        before: -6,
        there: 0,
        after: 3,
        enters: timed(200),
        leaves: timed(100),
      ),
    }),
  );

  void shows(PresenceState state, double opacity, double y) {
    expect(panel.state, state);
    // An even curve is searched for, too, and not worked out.
    expect(panel.valueOf('opacity'), closeTo(opacity, 1e-6));
    expect(panel.valueOf('y'), closeTo(y, 1e-6));
    expect(
      panel.isMoving,
      state == PresenceState.entering || state == PresenceState.leaving,
    );
  }

  test('it is gone until it enters, and open when all of it has arrived', () {
    shows(PresenceState.gone, 0, -6);
    panel.enter(1000);
    shows(PresenceState.entering, 0, -6);
    panel.advance(1050);
    shows(PresenceState.entering, 0.5, -4.5);
    panel.advance(1100);
    shows(PresenceState.entering, 1, -3);
    panel.advance(1200);
    shows(PresenceState.open, 1, 0);
  });

  test('it leaves in its own way, and is gone', () {
    panel
      ..enter(0)
      ..advance(200)
      ..leave(200);
    shows(PresenceState.leaving, 1, 0);
    panel.advance(250);
    shows(PresenceState.leaving, 0.5, 1.5);
    panel.advance(300);
    shows(PresenceState.gone, 0, 3);
    // The next time it comes from where it always comes from.
    panel.enter(400);
    shows(PresenceState.entering, 0, -6);
  });

  test('it turns round from where it is, in either direction', () {
    panel
      ..enter(0)
      ..advance(200)
      ..leave(200)
      ..advance(240)
      ..enter(240);
    shows(PresenceState.entering, 0.6, 1.2);
    panel.advance(290);
    shows(PresenceState.entering, 0.8, 0.9);
    panel.leave(290);
    shows(PresenceState.leaving, 0.8, 0.9);
    panel.advance(340);
    shows(PresenceState.leaving, 0.4, 1.95);
  });

  test('to enter or to leave a second time changes nothing', () {
    panel
      ..leave(0)
      ..enter(0)
      ..advance(50)
      ..enter(50)
      ..advance(100);
    shows(PresenceState.entering, 1, -3);
    panel
      ..leave(100)
      ..advance(150)
      ..leave(150)
      ..advance(200);
    expect(panel.state, PresenceState.gone);
  });

  test('a spring takes its speed along', () {
    const spring = PmSpring(stiffness: 420, damping: 40, mass: 0.5);
    final sheet =
        Presence({
            'y': const PresenceMove(
              before: 1,
              there: 0,
              after: 1,
              enters: spring,
              leaves: spring,
            ),
          })
          ..enter(0)
          ..advance(40)
          ..leave(40)
          ..advance(60);
    final turned = springAt(
      spring,
      const PmMotionStart(position: 1, target: 0, speed: 0),
      40,
    );
    final back = springAt(
      spring,
      PmMotionStart(position: turned.position, target: 1, speed: turned.speed),
      20,
    );
    expect(sheet.valueOf('y'), back.position);
  });

  test('its curve is that of the move', () {
    final curve = PmMotion.base.curveOut;
    final fades =
        Presence({
            'opacity': PresenceMove(
              before: 0,
              there: 1,
              after: 0,
              enters: PmTimed(
                duration: const Duration(milliseconds: 120),
                curve: curve,
              ),
              leaves: timed(120),
            ),
          })
          ..enter(0)
          ..advance(60);
    expect(fades.valueOf('opacity'), curveAt(curve, 0.5));
  });

  group('under reduced motion', () {
    test('a place is at its end at once, and an opacity goes its way', () {
      panel
        ..reduced = true
        ..enter(0);
      shows(PresenceState.entering, 0, 0);
      panel.advance(50);
      shows(PresenceState.entering, 0.5, 0);
      panel.advance(100);
      shows(PresenceState.open, 1, 0);
      panel.leave(100);
      shows(PresenceState.leaving, 1, 3);
    });

    test('also when it begins on the way', () {
      panel
        ..enter(0)
        ..advance(50)
        ..reduced = true;
      shows(PresenceState.entering, 0.5, 0);
      panel.advance(100);
      shows(PresenceState.open, 1, 0);
    });

    test('a panel that only moves is there and gone at once', () {
      final card =
          Presence({
              'y': PresenceMove(
                before: 1,
                there: 0,
                after: 1,
                enters: timed(100),
                leaves: timed(100),
              ),
            })
            ..reduced = true
            ..enter(0);
      expect((card.state, card.valueOf('y')), (PresenceState.open, 0.0));
      card.leave(0);
      expect(card.state, PresenceState.gone);
    });
  });

  test('it can be at its end at once, for a page that nobody sees', () {
    panel
      ..enter(0)
      ..finish();
    shows(PresenceState.open, 1, 0);
    panel
      ..leave(0)
      ..finish();
    shows(PresenceState.gone, 0, 3);
  });

  test('it says nothing of what does not move', () {
    expect(panel.valueOf('scale'), isNull);
  });
}
