import { describe, expect, test } from "bun:test"

import vectors from "../../../../design/vectors/letters.json"
import { fold } from "./letters"

describe("fold gives the text of design/vectors/letters.json", () => {
  for (const { name, text, folded } of vectors.cases) {
    test(name, () => expect(fold(text)).toBe(folded))
  }
})
