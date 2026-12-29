// How often a text stands in what a screen reader reads out of a page.

import type { Page } from "@playwright/test"

/** How often a text is read. A name or a description counts once with what stands inside its element. */
export async function timesHeard(page: Page, text: string): Promise<number> {
  if (page.context().browser()!.browserType().name() !== "chromium") return await timesToldOf(page, text)
  const session = await page.context().newCDPSession(page)
  const { nodes } = await session.send("Accessibility.getFullAXTree")
  const all = new Map(nodes.map((node) => [node.nodeId, node]))
  const says = ({ ignored, name, description }: (typeof nodes)[number]) =>
    !ignored && [name, description].some((said) => String(said?.value ?? "").includes(text))
  return nodes.filter((node) => {
    if (!says(node)) return false
    for (let at = all.get(node.parentId ?? ""); at; at = all.get(at.parentId ?? ""))
      if (says(at)) return false
    return true
  }).length
}

/** Firefox and WebKit show their tree to nobody. This is the one that Playwright works out from their page. */
async function timesToldOf(page: Page, text: string): Promise<number> {
  const lines = (await page.locator("body").ariaSnapshot()).split("\n")
  // It writes no descriptions down.
  const described = await page.locator("[aria-describedby]").evaluateAll(
    (all, text) =>
      all.filter((one) => {
        const ids = one.getAttribute("aria-describedby")!.split(" ")
        return ids.some((id) => document.getElementById(id)?.textContent?.includes(text))
      }).length,
    text,
  )
  return lines.filter((line) => line.includes(text)).length + described
}
