// A change of the mode or of the accent is no movement: every colour has its new value at once.

/** How a browser writes a colour that is part of a running transition. */
const COLOR = /\b(rgba?|color|lab|lch|oklab|oklch)\(|currentcolor/i

const fadesColor = (animation: Animation): boolean =>
  animation instanceof CSSTransition &&
  animation.effect instanceof KeyframeEffect &&
  animation.effect
    .getKeyframes()
    .some((frame) => Object.values(frame).some((value) => COLOR.test(`${value}`)))

/**
 * Brings every colour that is fading on the page to its end. What travels, grows or fades in is left
 * alone, so a panel that opens while the mode changes opens on.
 */
export function settleColors(): void {
  // An end reached by an element is a change for what inherits its colour, which may begin a fade of
  // its own. getAnimations() works out the styles again, so each round goes one step further down.
  // A fade that is cancelled leaves the new colour. One that is finished would run on for a frame in
  // WebKit on Linux, whose clock can go back by a few milliseconds. An application that listens to such a
  // fade of its own gets `transitioncancel` and no `transitionend`, and its `finished` is rejected.
  for (let round = 0; round < 100; round++) {
    const fading = document.getAnimations().filter(fadesColor)
    if (fading.length === 0) return
    for (const animation of fading) animation.cancel()
  }
}
