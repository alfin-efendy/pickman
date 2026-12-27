// A row of entries in which one looks chosen, and the pill that a script puts there: as in Tabs and in a
// Toggle Group.

const CHOSEN = "color: rgb(255, 255, 255); background: rgb(23, 23, 23)"
const OTHER = "color: rgb(98, 98, 98)"

/** Three entries of a row such as a Toggle Group, and the names of those that look chosen. */
export const row = (...chosen: string[]) => {
  const entries = ["System", "Light", "Dark"].map(
    (name) => `<b style="flex: none; ${chosen.includes(name) ? CHOSEN : OTHER}">${name}</b>`,
  )
  return `<div style="position: relative; display: flex; gap: 8px; width: max-content; background: rgb(245, 245, 245)">${entries.join("")}</div>`
}

/**
 * The pill of ticket 38: every label a second time in its colours, clipped to the place of "Light". That is
 * a little off, as it is when a script reads it in whole px.
 */
export const clips = (root: HTMLElement) => {
  const row = root.querySelector("div")!
  const upper = row.cloneNode(true) as HTMLElement
  const around = row.getBoundingClientRect()
  const { left, right } = row.children[1]!.getBoundingClientRect()
  upper.ariaHidden = "true"
  upper.style.cssText += `position: absolute; inset: 0; background: rgb(23, 23, 23); clip-path: inset(0 calc(100% - ${right - around.left}px) 0 ${left - around.left + 0.8}px round 9px)`
  for (const label of row.children)
    (label as HTMLElement).style.cssText = "flex: none; color: rgb(98, 98, 98)"
  for (const label of upper.children) (label as HTMLElement).style.color = "rgb(255, 255, 255)"
  row.append(upper)
}

/** The same with a pill that cuts off what does not stand on it. */
export const holds = (root: HTMLElement) => {
  const row = root.querySelector("div")!
  const upper = row.cloneNode(true) as HTMLElement
  const { offsetLeft: left, offsetWidth: width, offsetHeight: height } = row.children[1] as HTMLElement
  upper.style.cssText += `position: absolute; left: ${-left}px; top: 0; background: none`
  for (const label of row.children)
    (label as HTMLElement).style.cssText = "flex: none; color: rgb(98, 98, 98)"
  for (const label of upper.children)
    (label as HTMLElement).style.cssText = "flex: none; color: rgb(255, 255, 255)"
  const pill = document.createElement("span")
  pill.ariaHidden = "true"
  pill.style.cssText = `position: absolute; left: ${left}px; width: ${width}px; height: ${height}px; overflow: hidden; background: rgb(23, 23, 23)`
  pill.append(upper)
  row.append(pill)
}

/** A pill with a fill and a line of its own. The copies lie clipped over it, with no fill. */
export const lies = (root: HTMLElement) => {
  const row = root.querySelector("div")!
  const upper = row.cloneNode(true) as HTMLElement
  const { offsetLeft: left, offsetWidth: width, offsetHeight: height } = row.children[1] as HTMLElement
  upper.ariaHidden = "true"
  upper.style.cssText += `position: absolute; inset: 0; pointer-events: none; background: none; clip-path: inset(0 calc(100% - ${left + width}px) 0 ${left}px)`
  for (const label of row.children)
    (label as HTMLElement).style.cssText = "flex: none; color: rgb(98, 98, 98)"
  for (const label of upper.children)
    (label as HTMLElement).style.cssText = "flex: none; color: rgb(255, 255, 255)"
  const pill = document.createElement("span")
  pill.ariaHidden = "true"
  pill.style.cssText = `position: absolute; left: ${left}px; width: ${width}px; height: ${height}px; pointer-events: none; box-sizing: border-box; border: 1px solid black; background: rgb(23, 23, 23)`
  row.append(pill, upper)
}

/** A pill behind the labels, which a script puts there. The chosen label has its colour already. */
export const stands = (root: HTMLElement) => {
  const row = root.querySelector("div")!
  const chosen = row.children[1] as HTMLElement
  const { offsetLeft: left, offsetWidth: width, offsetHeight: height } = chosen
  row.style.zIndex = "0"
  chosen.style.background = "none"
  const pill = document.createElement("span")
  pill.style.cssText = `position: absolute; z-index: -1; left: ${left}px; width: ${width}px; height: ${height}px; background: rgb(23, 23, 23)`
  row.prepend(pill)
}
