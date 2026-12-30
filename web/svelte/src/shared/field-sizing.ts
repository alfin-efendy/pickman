/** Whether the browser gives a text field the size of its text, as every browser of versions.json does. */
export const growsByItself = (element: HTMLElement): boolean =>
  getComputedStyle(element).getPropertyValue("field-sizing") === "content"
