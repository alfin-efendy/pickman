// What stands at the chosen entry of a group and glides to the next one: a pill, a mark or a dot. At rest
// it lies in its entry, so nobody measures it there: a server draws it, and it stays with its entry when
// the window changes. Only on its way does it stand beside the entry that it goes to.
//
//   const glide = gliding({ chosen: () => chosen, transition: pillX.transition, first: pillOpacity, kind: "look" })
//   <button {@attach (element) => glide.entry(value, element)}>

import { untrack } from "svelte"

import type { Transition } from "../behavior/spring"
import { moving, type Kind } from "../theme/moving"

type Place = { readonly left: number; readonly top: number; readonly width: number }

type Options = {
  /** The value of the chosen entry, or nothing. */
  readonly chosen: () => string | undefined
  /** How it goes to another entry. Its width follows. */
  readonly transition: Transition
  /** How the first one appears, which has no place to come from. Without it, it is there at once. */
  readonly first?: { readonly from: number; readonly to: number; readonly transition: Transition }
  /** What `first` changes: `look` for an opacity, `place` for a scale. */
  readonly kind?: Kind
}

export type Gliding = {
  /** Tells the element of an entry. Gives what forgets it again, for an attachment. */
  entry(value: string, element: HTMLElement): () => void
  elementOf(value: string): HTMLElement | undefined
  /** Whether it is on its way now. */
  readonly glides: boolean
  /** The opacity or the scale of the first one while it appears. */
  readonly first: number
  /** On its way: where it stands in the box of an entry, from three of its sides. Nothing at rest. */
  from(value: string): (Place & { readonly right: number }) | undefined
}

/** Call it while the component starts. */
export function gliding({ chosen, transition, first: appears, kind = "look" }: Options): Gliding {
  const entries = new Map<string, HTMLElement>()
  const [left, top, width] = [moving(0, "place"), moving(0, "place"), moving(0, "place")]
  const first = moving(appears?.to ?? 1, kind)
  /** Where each entry stood when it set off, and the one that it goes to. */
  let places = $state.raw<ReadonlyMap<string, Place>>(new Map())
  let goal = $state.raw<Place>()

  const glides = $derived(
    goal !== undefined && (left.value !== goal.left || top.value !== goal.top || width.value !== goal.width),
  )

  /** It is at its entry at once. */
  function arrive() {
    goal = undefined
    for (const one of [left, top, width]) one.stop()
  }

  function appear() {
    arrive()
    if (!appears) return
    first.jump(appears.from)
    first.to(appears.to, appears.transition)
  }

  function go(to: Place) {
    goal = to
    left.to(to.left, transition)
    top.to(to.top, transition)
    width.to(to.width, transition)
  }

  /** Where the entries stand in the window, moved by as much as the page has scrolled since it set off. */
  const measure = (by: Pick<Place, "left" | "top">): Map<string, Place> =>
    new Map(
      [...entries].map(([value, element]) => {
        const { left, top, width } = element.getBoundingClientRect()
        return [value, { left: left + by.left, top: top + by.top, width }]
      }),
    )

  function change(old: string | undefined, now: string | undefined) {
    const element = old === undefined ? undefined : entries.get(old)
    if (now === undefined || !entries.has(now)) return arrive()
    if (old === undefined || !element) return appear()
    // On its way it goes on from where it is, with its speed.
    const known = glides ? places.get(old) : undefined
    const there = element.getBoundingClientRect()
    const by = known ? { left: known.left - there.left, top: known.top - there.top } : { left: 0, top: 0 }
    places = measure(by)
    if (!known) {
      left.jump(there.left)
      top.jump(there.top)
      width.jump(there.width)
    }
    go(places.get(now)!)
  }

  let before = untrack(chosen)
  $effect(() => {
    const now = chosen()
    untrack(() => {
      if (now !== before) change(before, now)
      before = now
    })
  })

  // Where an entry gets another size, all of them may have another place. An observer also tells of each
  // entry that is new to it, which changes nothing.
  let sizes: ResizeObserver | undefined
  const known = new WeakMap<Element, number>()
  function look(changes: ResizeObserverEntry[]) {
    const isOther = ({ target, contentRect }: ResizeObserverEntry) =>
      known.has(target) && known.get(target) !== contentRect.width
    if (changes.some(isOther)) arrive()
    for (const { target, contentRect } of changes) known.set(target, contentRect.width)
  }
  $effect(() => () => sizes?.disconnect())

  return {
    entry(value, element) {
      entries.set(value, element)
      sizes ??= new ResizeObserver(look)
      sizes.observe(element)
      return () => {
        sizes?.unobserve(element)
        if (entries.get(value) === element) entries.delete(value)
      }
    },
    elementOf: (value) => entries.get(value),
    get glides() {
      return glides
    },
    get first() {
      return first.value
    },
    from(value) {
      const own = places.get(value)
      if (!glides || !own) return undefined
      const [x, y] = [left.value - own.left, top.value - own.top]
      return { left: x, top: y, width: width.value, right: own.width - x - width.value }
    },
  }
}
