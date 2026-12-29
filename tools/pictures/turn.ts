// One run at a time makes the pictures of a platform in a checkout, and the next one waits for it.
// Without that, two of them would empty the same folder and accept over each other.

import { Database, SQLiteError } from "bun:sqlite"
import { mkdirSync } from "node:fs"
import { dirname } from "node:path"

/**
 * Does the work when no other process holds the file, and calls `waits` once if it has to wait. The
 * file is an empty database, because SQLite locks one on every system without a package, and the
 * system frees it however its process ends: a run that is broken off never keeps its turn. Windows and
 * a distribution of WSL do not see each other's locks, so each of them needs a file of its own.
 */
export async function inTurn<Result>(
  file: string,
  waits: () => void,
  work: () => Promise<Result>,
): Promise<Result> {
  mkdirSync(dirname(file), { recursive: true })
  const turn = new Database(file)
  try {
    turn.run("PRAGMA busy_timeout = 0")
    if (!take(turn)) {
      waits()
      while (!take(turn)) await Bun.sleep(200)
    }
    return await work()
  } finally {
    turn.close()
  }
}

function take(turn: Database): boolean {
  try {
    turn.run("BEGIN EXCLUSIVE")
    return true
  } catch (error) {
    if (error instanceof SQLiteError && error.code === "SQLITE_BUSY") return false
    throw error
  }
}
