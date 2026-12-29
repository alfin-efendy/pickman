// The pictures of the web gallery are the accepted ones. They belong to Linux, and elsewhere they are left out.

import { checkPictures } from "../../pictures/check"
import type { CheckInput, CheckResult } from "../types"

export const part = "web"

export const run = (input: CheckInput): Promise<CheckResult> => checkPictures("web", input)
