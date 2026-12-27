// The page of the cases. It knows every component of the kit that has a page in the gallery.

import { openStage } from "./page"

import { kit } from "../../src/components"

openStage(({ component, fixture }) => {
  const one = kit.get(component)
  return fixture === undefined ? one?.component : one?.fixtures.get(fixture)
})
