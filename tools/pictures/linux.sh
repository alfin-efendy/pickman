#!/usr/bin/env bash
# Makes the pictures of a platform in a Linux distribution, for a checkout that stands on Windows.
# `bun run pictures` starts it in the root of the checkout, as tools/pictures/linux.ts says, with:
#
#   the checkout as Windows names it, the platform, the scale, the folder the pictures go to, the list
#   of the files to copy with a zero byte behind each, and the pages
#
# The packages of the checkout are made for Windows, and its disk is slow from here. So the sources are
# copied into the file system of the distribution, into one folder for each checkout, where the
# packages and the caches of a build stay for the next run.
#
# The standard input stays open as long as the command on Windows lives. When it closes, everything
# that was started here ends, so a run that is broken off does not keep its turn.

set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/linux-env.sh"

# Removes the copies whose checkout is gone, such as those of a finished worktree or of a test.
forget_the_gone() {
  local copy
  for copy in "$PICKMAN"/checkouts/*/; do
    [ -d "$copy" ] || continue
    [ -d "$(cat "$copy/checkout" 2>/dev/null)" ] || rm -rf "$copy"
  done
}

work() {
  local checkout="$1" platform="$2" scale="$3" folder="$4" files="$5"
  shift 5
  take_turn "$checkout"

  local copy
  copy="$PICKMAN/checkouts/$(printf '%s' "$PWD" | sha256sum | cut -c 1-16)"
  mkdir -p "$copy/sources"
  printf '%s' "$PWD" >"$copy/checkout"
  forget_the_gone

  # What the last run copied and the checkout no longer has goes first; what a build made here stays.
  sort -z "$files" >"$copy/files.new"
  if [ -e "$copy/files" ]; then
    comm -z -23 "$copy/files" "$copy/files.new" | (cd "$copy/sources" && xargs -0 -r rm -f --)
  fi
  mv "$copy/files.new" "$copy/files"
  # By content, because a file may change within a second and keep its size.
  rsync --checksum --from0 --files-from="$copy/files" ./ "$copy/sources/" 9>&-

  cd "$copy/sources"
  if [ -e bun.lock ]; then
    bun install --frozen-lockfile >"$copy/install.txt" 2>&1 9>&- || {
      cat "$copy/install.txt" >&2
      return 1
    }
  fi
  rm -rf "$copy/pictures"
  mkdir "$copy/pictures"
  bun tools/pictures/one.ts "$platform" "$copy/pictures" "$scale" "$@" 9>&-

  mkdir -p "$folder"
  cp -r "$copy/pictures/." "$folder/"
}

missing="$(missing_tools)"
if [ -n "$missing" ]; then
  echo "${WSL_DISTRO_NAME:-This system} lacks what versions.json asks for:" $missing >&2
  exit 3
fi

arguments=("$@")
arguments[3]="$(wslpath -u "$4")"
arguments[4]="$(wslpath -u "$5")"

# With set -m each of the two is a group of its own, so that all of it can be ended at once.
exec 3<&0
set -m
work "${arguments[@]}" 3<&- </dev/null &
job=$!
{
  cat <&3 >/dev/null
  kill -TERM -- "-$job"
  sleep 3
  kill -KILL -- "-$job"
} 2>/dev/null &
watch=$!
set +m

code=0
wait "$job" || code=$?
kill -TERM -- "-$watch" 2>/dev/null || true
exit "$code"
