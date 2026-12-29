// The section on the motion of a component: what moves, when, between which values, and how.

import type { Contract, Motion } from "../../contracts/types"
import { LOOKS, PLAIN } from "../look/svelte/motion"
import { and, code, platformsIn, prose, table } from "./text"
import { endOf } from "./values"

const propertyOf = ({ what }: Motion) => what.split(".")[1]!

/** The unit of the numbers in a movement, with the space before it. */
function unitOf(motion: Motion): string {
  if (motion.unit === "share") return " of its natural size"
  return motion.unit === "px" || !PLAIN.includes(propertyOf(motion)) ? " px" : ""
}

function valuesOf(motion: Motion): string {
  const { from, to, values, at } = motion
  const unit = unitOf(motion)
  // A share of the time is no value of the property, so the unit stands between the two.
  if (values && at)
    return values
      .map((value, index) => `${value}${unit} at ${Number((at[index]! * 100).toFixed(2))}%`)
      .join(", ")
  if (values) return values.join(", ") + unit
  const ends = [from === undefined ? "" : `from ${from}`, to === undefined ? "" : `to ${to}`].filter(Boolean)
  return ends.length === 0 ? "to its new value" : ends.join(" ") + unit
}

function howOf({ spring, duration, curve, follows, delay, loop }: Motion): string {
  const time = () => (typeof duration === "number" ? `${duration} ms` : endOf(duration!))
  const course =
    typeof spring === "string"
      ? `spring ${endOf(spring)}`
      : spring
        ? `spring with stiffness ${spring.stiffness}, damping ${spring.damping} and mass ${spring.mass}`
        : follows
          ? `follows ${code(follows)}`
          : curve === "linear"
            ? `${time()}, linear`
            : `${time()} on ${endOf(curve!)}`
  return [course, delay && `after ${delay} ms`, loop && "in a loop"].filter(Boolean).join(", ")
}

const REDUCED = {
  jump: "jumps to its end",
  keep: "keeps moving",
  pulse: "gives way to the pulse of Spinner",
}

export function motionOf({ motion: movements = [] }: Contract): string {
  if (movements.length === 0) return "Nothing in it moves."
  return table(
    ["What moves", "When", "Values", "How", "Under reduced motion", "Platforms"],
    movements.map((motion) => {
      const held = Object.entries(motion.if ?? {}).map(
        ([option, value]) => `${code(option)} is ${code(String(value))}`,
      )
      return [
        code(motion.what),
        [prose(motion.when), held.length > 0 && `while ${and(held)}`].filter(Boolean).join(", "),
        valuesOf(motion),
        howOf(motion),
        REDUCED[motion.reduced ?? (LOOKS.includes(propertyOf(motion)) ? "keep" : "jump")],
        platformsIn(motion.only),
      ]
    }),
  )
}
