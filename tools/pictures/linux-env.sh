# Where the tools of versions.json stand in a Linux distribution. Sourced by setup-linux.sh, which
# installs them, by linux.sh, which makes pictures with them, and by whoever wants to start them:
#
#   . tools/pictures/linux-env.sh && bun --version && flutter --version
#
# Everything lies below one folder, $PICKMAN. HOME points into it too, so that Bun, Flutter and
# Playwright keep their caches and settings there: nothing else in the home folder changes, no Bun or
# Flutter of another project is touched, and no setting of the user reaches a picture.

if [ "$(uname -s)" != Linux ]; then
  echo "tools/pictures: these scripts run in a Linux distribution, and this is $(uname -s)." >&2
  exit 1
fi

export PICKMAN="${PICKMAN:-$HOME/.local/share/pickman}"
export HOME="$PICKMAN/home"
pictures_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

# One version of versions.json, by its name. Prettier keeps each of them on a line of its own.
version() {
  local found
  found="$(sed -n "s/^ *\"$1\": \"\([^\"]*\)\".*/\1/p" "$pictures_root/versions.json" | head -n 1)"
  if [ -z "$found" ]; then
    echo "versions.json names no version of $1" >&2
    return 1
  fi
  printf '%s' "$found"
}

# Each version has a folder of its own, so two checkouts can ask for two versions.
bun_folder="$PICKMAN/bun-$(version bun)"
flutter_folder="$PICKMAN/flutter-$(version flutter)"
playwright_folder="$PICKMAN/playwright-$(version playwright)"

# The PATH of Windows, which WSL adds, is left out: its bun and its git are not the ones meant here.
export PATH="$bun_folder:$flutter_folder/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"

# The browsers of versions.json that are not installed, by the names of their folders.
missing_browsers() {
  local folder
  for folder in "chromium-$(version chromium)" \
    "chromium_headless_shell-$(version chromium-headless-shell)" \
    "firefox-$(version firefox)" "webkit-$(version webkit)"; do
    [ -e "$HOME/.cache/ms-playwright/$folder/INSTALLATION_COMPLETE" ] || echo "$folder"
  done
}

# Everything of versions.json that is not installed, one name a line.
missing_tools() {
  [ -x "$bun_folder/bun" ] || echo "Bun $(version bun)"
  [ -x "$flutter_folder/bin/flutter" ] || echo "Flutter $(version flutter)"
  missing_browsers
}

# One run at a time uses the distribution, and the next one waits for it. The turn ends with the
# process that took it. What that process starts is given 9>&-, so that nothing it leaves behind
# keeps the turn.
take_turn() {
  mkdir -p "$PICKMAN"
  exec 9>>"$PICKMAN/turn.lock"
  if ! flock --nonblock 9; then
    echo "waits for $(cat "$PICKMAN/turn" 2>/dev/null || echo "another run"), which uses ${WSL_DISTRO_NAME:-this system} now"
    flock 9
  fi
  printf '%s\n' "$1" >"$PICKMAN/turn"
}

# Runs a command and ends all of it when the standard input of the script closes, which it does when
# the process that started the script is gone. So a run that is broken off does not keep its turn.
while_input_is_open() {
  local job watch code=0
  # With set -m each of the two is a group of its own, so that all of it can be ended at once.
  exec 3<&0
  set -m
  "$@" 3<&- </dev/null &
  job=$!
  {
    cat <&3 >/dev/null
    kill -TERM -- "-$job"
    sleep 3
    kill -KILL -- "-$job"
  } 2>/dev/null &
  watch=$!
  set +m

  wait "$job" || code=$?
  kill -TERM -- "-$watch" 2>/dev/null || true
  return "$code"
}
