// A copy of the repository with the two Flutter packages as they are, for the tests of the gates that
// read them. The tests of the packages, their pictures and their platforms stay out.

import { sandbox, ROOT } from "../check/sandbox"
import { tracked } from "../check/tracked"

const NEEDED = /^flutter\/(pickman|gallery)\/(lib\/|fonts\/|assets\/|pubspec\.|analysis_options\.yaml$)/

/** With these checks, and these files written into it. */
export function flutterPackagesCopy(checks: string[], write: Record<string, string>): string {
  return sandbox({
    checks,
    // .gitattributes says which files are generated.
    files: [".gitattributes", ...tracked(ROOT).filter((path) => NEEDED.test(path))],
    write,
    git: true,
  })
}
