<script lang="ts">
  // Holds the options of a component as an application does, with a binding for each value that the
  // component changes. The pages of the gallery and the cases mount every component through it.
  import { untrack, type Component } from "svelte"

  import type { Contract } from "../../../tools/contracts/types"
  import { changing, handlersOf, withEvents, type Emit, type Values } from "./options"

  type Props = {
    /** The component alone, or a fixture around it. */
    component: Component<Values>
    contract: Contract
    /** What the options are at the start, as JSON holds them. */
    options?: Values
    /** Is told every event of the component. */
    onEvent?: Emit
  }

  let { component: Shown, contract, options: start = {}, onEvent }: Props = $props()

  const emit: Emit = (...event) => onEvent?.(...event)
  // What stands here at the start never changes: another component is another Mounted.
  const bound = untrack(() => changing(contract))
  const handlers = untrack(() => handlersOf(contract, emit))

  let options = $state.raw<Values>(
    untrack(() => ({
      ...Object.fromEntries(bound.map((name) => [name, contract.options[name]!.default])),
      ...start,
    })),
  )

  /** A list with functions in it stays the same list until somebody sets another one. */
  const made = new WeakMap<object, unknown>()
  function valueOf(name: string): unknown {
    const value = options[name]
    const option = contract.options[name]
    if (option === undefined || typeof value !== "object" || value === null) return value
    if (!made.has(value)) made.set(value, withEvents(contract, option, value, emit))
    return made.get(value)
  }

  // The component changes a value only through its binding, and only its events are told. So one that
  // forgets either of the two is found.
  const given = $derived.by(() => {
    const values: Values = { ...handlers }
    for (const name of Object.keys(options)) {
      Object.defineProperty(values, name, {
        enumerable: true,
        configurable: true,
        get: () => valueOf(name),
        ...(bound.includes(name) && { set: (value: unknown) => set({ [name]: value }) }),
      })
    }
    return values
  })

  /** Changes options from outside the component, which tells no event. */
  export function set(changes: Values): void {
    options = { ...options, ...changes }
  }

  /** The options now. */
  export function current(): Values {
    return options
  }
</script>

<Shown {...given} />
