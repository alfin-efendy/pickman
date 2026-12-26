// The pictures of the Flutter gallery are the accepted ones. They belong to Linux, and elsewhere they are left out.

import { checkPictures } from "../../pictures/check"
import type { CheckInput, CheckResult } from "../types"

export const part = "flutter"

export const run = (input: CheckInput): Promise<CheckResult> => checkPictures("flutter", input)
