// Has a screen reader say a text by itself, by putting it into a live region that nothing else draws.
//
//   announce("Connected", "status")
//
// `status` is said when the screen reader has finished, `alert` at once. Toast uses it for titles that come
// and go.

type Role = "status" | "alert"

/** One region for each role. They stay on the page, out of sight. */
const regions = new Map<Role, HTMLElement>()

/** When each text came. What was said this long ago leaves with the next one, in ms. */
const times = new WeakMap<Element, number>()
const SAID = 1000

function regionOf(role: Role): HTMLElement {
  const known = regions.get(role)
  if (known?.isConnected) return known
  const region = document.createElement("div")
  region.setAttribute("role", role)
  region.setAttribute("aria-live", role === "alert" ? "assertive" : "polite")
  // Each text that comes is said alone, and not all of them once more.
  region.setAttribute("aria-atomic", "false")
  // Without any size, cut off, and fixed so that the page does not scroll to it. With `overflow: hidden`, WebKit
  // would take the text in a box without a size for none.
  Object.assign(region.style, {
    position: "fixed",
    inset: "0 auto auto 0",
    width: "0",
    height: "0",
    clipPath: "inset(50%)",
    whiteSpace: "nowrap",
  })
  document.body.append(region)
  regions.set(role, region)
  return region
}

/**
 * Puts the region of a role on the page, where it has to stand before its first text: one that comes together with
 * a text says nothing in some browsers. For what may have to say something later.
 */
export const standBy = (role: Role): void => void regionOf(role)

/** Has a screen reader say `text` by itself. Texts that come one right after the other are all said. */
export function announce(text: string, role: Role): void {
  const region = regionOf(role)
  // A moment later, so that a region that is new stands on the page before its text comes.
  queueMicrotask(() => {
    const now = performance.now()
    for (const old of [...region.children]) if (now - (times.get(old) ?? 0) > SAID) old.remove()
    const line = document.createElement("div")
    line.textContent = text
    times.set(line, now)
    region.append(line)
  })
}
