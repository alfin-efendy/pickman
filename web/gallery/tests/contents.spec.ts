// A content that is a component of its own, such as <CardAction>, and that its owner draws elsewhere.

import { expect, set, test } from "./controls/controls"

test("each content shows the snippet that it is given now", async ({ open }) => {
  await open("other-contents", {}, async (page) => {
    const texts = () =>
      page
        .locator("[data-part=action], [data-part=media], [data-part=actions], [data-part=footer]")
        .allInnerTexts()
    expect(await texts()).toEqual(Array(4).fill("A1"))
    await set(page, { isOther: true, count: 2 })
    expect(await texts()).toEqual(Array(4).fill("B2"))
    await set(page, { count: 3 })
    expect(await texts()).toEqual(Array(4).fill("B3"))
    await set(page, { isOther: false })
    expect(await texts()).toEqual(Array(4).fill("A3"))
  })
})
