// How long a test of the check may take. Every one of them starts a tool in a copy of the
// repository, and several of those tools are slower than Bun's five seconds, the more so while the
// whole suite runs beside them.

export const SLOW = 300_000
