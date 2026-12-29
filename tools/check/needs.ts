// A test that calls a development tool. On a machine without that tool the test is skipped, under a
// name that says which tool is missing: a test that returns early would count as passed, and nobody
// would learn that it checked nothing.

import { test } from "bun:test"

import { onPath } from "./sandbox"

export function testNeeding(tool: string): (name: string, body: () => void, timeout?: number) => void {
  if (onPath(tool)) return test
  return (name, body, timeout) => test.skip(`${name} (${tool} is not on the PATH)`, body, timeout)
}
