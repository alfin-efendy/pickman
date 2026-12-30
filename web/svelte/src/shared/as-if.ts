/**
 * Reads something of an element as if it had another style, which nobody sees. All that the application has
 * written into its style stands there again afterwards.
 */
export function asIf<Read>(element: HTMLElement, style: Record<string, string>, read: () => Read): Read {
  const own = element.style.cssText
  for (const [name, value] of Object.entries(style)) element.style.setProperty(name, value, "important")
  const found = read()
  // As a whole: one `overflow` would not bring back an `overflow-y` of the application.
  element.style.cssText = own
  return found
}
