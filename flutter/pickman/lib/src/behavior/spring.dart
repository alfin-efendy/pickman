/// Where a movement is at a moment. A spring is solved exactly, not step by step, so a long frame
/// lands where many short ones would have. The cases stand in `design/vectors/springs.json`.
library;

import 'dart:math' as math;

import 'package:flutter/physics.dart';

import '../tokens/value.dart';
import 'curve.dart';

/// How a movement goes: on a [PmSpring], or for a fixed time along a curve, as [PmTimed].
sealed class PmTransition {
  const PmTransition();
}

/// A spring as the tokens write it. [damping] is the coefficient, not the ratio.
class PmSpring extends PmTransition {
  const PmSpring({
    required this.stiffness,
    required this.damping,
    required this.mass,
  });

  final double stiffness;
  final double damping;
  final double mass;
}

/// A movement that takes [duration], along [curve].
class PmTimed extends PmTransition {
  const PmTimed({required this.duration, required this.curve});

  final Duration duration;
  final PmCubic curve;
}

/// Where a movement begins and where it goes. [speed] is per second, in the unit of [position].
class PmMotionStart {
  const PmMotionStart({
    required this.position,
    required this.target,
    required this.speed,
  });

  final double position;
  final double target;
  final double speed;
}

/// Where a movement is. Once it has [settled], it is exactly at its target and rests.
class PmMotionState {
  const PmMotionState({
    required this.position,
    required this.speed,
    required this.settled,
  });

  final double position;
  final double speed;
  final bool settled;
}

/// A spring has settled when it will never again be further from its target than this.
const _settledWithin = 0.00005;

/// The spring [ms] milliseconds after [start].
PmMotionState springAt(PmSpring spring, PmMotionStart start, double ms) {
  final PmSpring(:stiffness, :damping, :mass) = spring;
  final time = math.max(0.0, ms) / 1000;
  final simulation = SpringSimulation(
    SpringDescription(mass: mass, stiffness: stiffness, damping: damping),
    start.position - start.target,
    0,
    start.speed,
  );
  final distance = simulation.x(time);
  final speed = simulation.dx(time);

  // What is left of its energy, as a distance. It never grows, so a settled spring stays settled.
  final left = math.sqrt(
    distance * distance + speed * speed * mass / stiffness,
  );
  if (left <= _settledWithin) return _atRest(start.target);
  return PmMotionState(
    position: start.target + distance,
    speed: speed,
    settled: false,
  );
}

/// The movement [ms] milliseconds after [start]. A curve begins with its own speed: only a spring
/// takes over the speed of [start].
PmMotionState transitionAt(
  PmTransition transition,
  PmMotionStart start,
  double ms,
) {
  switch (transition) {
    case PmSpring():
      return springAt(transition, start, ms);
    case PmTimed(:final curve):
      final duration = transition.duration.inMicroseconds / 1000;
      final time = math.max(0.0, ms);
      if (time >= duration) return _atRest(start.target);
      final way = start.target - start.position;
      final share = time / duration;
      return PmMotionState(
        position: start.position + way * curveAt(curve, share),
        speed: way * curveSlopeAt(curve, share) * 1000 / duration,
        settled: false,
      );
  }
}

PmMotionState _atRest(double target) =>
    PmMotionState(position: target, speed: 0, settled: true);
