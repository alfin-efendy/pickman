// How long a test or a hook may take that has no limit of its own. bunfig.toml loads this file before
// the tests, so it holds for `bun test` as for the check. Many tests start a process or copy the
// repository, and on a busy machine that takes longer than Bun's five seconds.
//
// bunfig.toml itself has no such setting, and `setDefaultTimeout` holds for the first test file only.

import { vi } from "bun:test"

const LIMIT = 60_000

vi.setConfig({ testTimeout: LIMIT, hookTimeout: LIMIT })
