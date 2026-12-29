#!/usr/bin/env bash
# Runs a command in its turn, for a run of `bun run pictures` or `bun run check` that was started inside
# the distribution: it uses the distribution as one from Windows does, so the two never draw at once.
#
#   bash tools/pictures/in-turn.sh <command> [argument...]
#
# The command keeps the HOME and the PATH it was started with.

set -euo pipefail
own_home="$HOME"
own_path="$PATH"
. "$(dirname "${BASH_SOURCE[0]}")/linux-env.sh"

in_turn() {
  take_turn "$PWD"
  HOME="$own_home" PATH="$own_path" "$@" 9>&-
}

while_input_is_open in_turn "$@"
