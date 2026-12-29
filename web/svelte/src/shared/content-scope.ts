// A content that an application writes as a component of its own, such as <CardAction>, and that its Card
// draws in another place than where it stands.

import { getContext, onDestroy, setContext, untrack, type Snippet } from "svelte"

import { report } from "../theme/report"

export type Contents = { readonly [name: string]: Snippet | undefined }

type Take = (name: string, content: Snippet | undefined, instead?: Snippet) => void

const keyOf = (owner: string) => `pickman contents of ${owner}`

/** For contents.svelte: tells what comes and goes. */
export const setContentScope = (owner: string, take: Take): Take => setContext(keyOf(owner), take)

/**
 * Hands a content to the nearest owner around this component, such as `Card`. Call it while the component
 * starts, so that a server hands it on too. `content` stays the same one: a snippet of the component itself,
 * which renders the children that the application gives now.
 */
export function handOver(owner: string, name: string, content: Snippet): void {
  const take = getContext<Take | undefined>(keyOf(owner))
  if (!take)
    return report(`the content ${name} of a ${owner}`, "it stands outside of one, so nobody sees it.")
  untrack(() => take(name, content))
  onDestroy(() => take(name, undefined, content))
}
