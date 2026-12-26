// The pictures of the egui gallery are the accepted ones. They belong to Windows, and elsewhere they are left out.

import { checkPictures } from "../../pictures/check"
import type { CheckInput, CheckResult } from "../types"

export const part = "rust"

export const run = (input: CheckInput): Promise<CheckResult> => checkPictures("egui", input)
