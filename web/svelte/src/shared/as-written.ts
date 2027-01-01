import type { Attachment } from "svelte/attachments"

/**
 * For an element whose `style` has to hold also on a page that refuses style attributes, by the `style-src-attr` of
 * its Content-Security-Policy. The browser then takes no notice of what a server has written there, and Svelte sees
 * that nothing has to change. A script may write the same.
 */
export const asWritten: Attachment<HTMLElement> = (element) => {
  const written = element.getAttribute("style")
  if (written && element.style.length === 0) element.style.cssText = written
}
