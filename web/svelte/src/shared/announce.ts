// Has a screen reader say a text by itself, by putting it into a live region that nothing else draws.
// The region stays on the page but out of sight, so a second call replaces the first text.
//
//   announce("Connected", "status")
//
// `role` is `status` (polite) or `alert` (assertive). Toast uses it for titles that come and go.

let region: HTMLElement | undefined

/** Has a screen reader say `text` by itself. `role` is `status` or `alert`. */
export function announce(text: string, role: "status" | "alert"): void {
  if (!region) {
    region = document.createElement("span")
    Object.assign(region.style, {
      position: "absolute",
      width: "1px",
      height: "1px",
      padding: "0",
      margin: "-1px",
      overflow: "hidden",
      clip: "rect(0, 0, 0, 0)",
      whiteSpace: "nowrap",
      border: "0",
    })
    document.body.append(region)
  }
  region.setAttribute("role", role)
  region.setAttribute("aria-live", role === "alert" ? "assertive" : "polite")
  // Clear and set again so that screen readers see the change, also when the same text is announced twice.
  region.textContent = ""
  // A microtask later, so that the browser picks up the empty state first.
  queueMicrotask(() => {
    if (region) region.textContent = text
  })
}
