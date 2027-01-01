import type { Component } from "svelte"

import type { Values } from "../../src/options"

/** The component with these properties set, as the page of the gallery sets them. */
// `any`, because it takes every component, whatever its properties are.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const withGiven = (component: Component<any>, given: Values = {}): Component<Values> =>
  // To the browser and to a server alike, a component is a function of its place and its properties.
  ((place: never, properties: Values) => component(place, { ...given, ...properties })) as Component<Values>
