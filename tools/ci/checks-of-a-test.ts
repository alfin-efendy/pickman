// The checks as a trial knows them: made-up facts, so that a new check of this checkout changes no trial.

import type { Part } from "../check/types"
import type { Known } from "./jobs"

const named = (part: Part, names: string[], more: Partial<Known> = {}): Known[] =>
  names.map((name) => ({ name, part, ...more }))

export const TRIAL_CHECKS: Known[] = [
  ...named("design", ["10-design-versions", "11-design-generated", "12-design-md", "13-design-contracts"]),
  ...named("web", ["20-web-versions", "21-web-format", "22-web-types", "23-web-tests"]),
  ...named("web", ["24-web-browser"], { splits: true, records: "writes" }),
  ...named("web", ["25-web-layers", "26-web-pictures", "28-web-options"]),
  ...named("web", ["29-web-cases", "29-web-coverage"], { records: "reads" }),
  ...named("flutter", ["30-flutter-versions", "31-flutter-format", "32-flutter-analyze"]),
  ...named("flutter", ["33-flutter-tests"], { records: "writes" }),
  ...named("flutter", ["34-flutter-layers", "35-flutter-pictures"]),
  ...named("flutter", ["38-flutter-cases", "39-flutter-coverage"], { records: "reads" }),
  ...named("rust", ["40-rust-versions", "41-rust-format", "42-rust-clippy"]),
  ...named("rust", ["43-rust-tests"], { records: "writes" }),
  ...named("rust", ["44-rust-layers", "45-rust-pictures", "47-rust-options"]),
  ...named("rust", ["48-rust-cases", "49-rust-coverage", "49-rust-sweeps"], { records: "reads" }),
  ...named("quality", ["50-quality-duplicates", "55-quality-rust-unused"]),
]
