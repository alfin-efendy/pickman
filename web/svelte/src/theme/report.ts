// The bundler of an application puts its own value here, so nothing of a process reaches a browser.
declare const process: { env: { NODE_ENV?: string } }

function inDevelopment(): boolean {
  try {
    return process.env.NODE_ENV !== "production"
  } catch {
    return false // A page without a bundler: nobody has said that it is under development.
  }
}

/** The places that have spoken. It is a log for a developer: nothing on a page depends on it. */
const reported = new Set<string>()

/**
 * Tells a developer what an application does wrong, in one line of the console, once for each place
 * and in development builds only. The kit goes on after it.
 */
export function report(place: string, message: string): void {
  if (!inDevelopment() || reported.has(place)) return
  reported.add(place)
  console.warn(`pickman: ${place}: ${message}`)
}
