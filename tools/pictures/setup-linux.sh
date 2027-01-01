#!/usr/bin/env bash
# Installs the versions of versions.json in a Linux distribution: Bun, Flutter, and Chromium, Firefox
# and WebKit for Playwright. From Windows, in the root of the repository:
#
#   wsl -d my-ubuntu -- bash tools/pictures/setup-linux.sh
#
# `bash tools/pictures/setup-linux.sh [--with-libraries] [bun] [flutter] [browsers]` installs what is
# named, and everything when nothing is named. Bun is always installed, because the other two need it.
# The browsers come with Playwright, and `--with-libraries` is about them alone.
#
# It asks for no password and writes below one folder, which linux-env.sh names. What is there already
# stays as it is, so a second run changes nothing. With `--with-libraries`, as on a runner of GitHub, it
# also installs the libraries of the system that the browsers need, with sudo and before it asks for the
# first browser. A mirror of Ubuntu that is too slow for them is given up once, and on such a runner the
# next one of its list takes its place. Bun, Flutter and Playwright are unpacked beside
# their place and moved there when they are whole, so a run that is broken off installs nothing by half.

set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/linux-env.sh"

with_libraries=false
named=()
for word in "$@"; do
  case "$word" in
  --with-libraries) with_libraries=true ;;
  bun | flutter | browsers) named+=("$word") ;;
  *)
    echo "setup-linux.sh knows --with-libraries, bun, flutter and browsers, and not $word." >&2
    exit 2
    ;;
  esac
done

# Whether a tool was asked for: all of them are when none is named.
wants() {
  [ "${#named[@]}" -eq 0 ] || [[ " ${named[*]} " == *" $1 "* ]]
}

if [ "$(uname -m)" != x86_64 ]; then
  echo "Flutter offers its Linux version for x86_64 alone, and this is $(uname -m)." >&2
  exit 1
fi

lacking=()
for tool in curl unzip tar xz git rsync flock sha256sum; do
  command -v "$tool" >/dev/null || lacking+=("$tool")
done
if [ "${#lacking[@]}" -gt 0 ]; then
  echo "This distribution lacks ${lacking[*]}. This installs them:" >&2
  echo "  sudo apt-get install curl unzip tar xz-utils git rsync util-linux coreutils" >&2
  exit 1
fi

take_turn "the set-up of $pictures_root"

changed=()
parts="$PICKMAN/parts"
rm -rf "$parts"
mkdir -p "$parts"
trap 'rm -rf "$parts"' EXIT

fetch() {
  echo "downloads $1"
  curl --fail --silent --show-error --location --retry 3 --output "$2" "$1"
}

# Whether a download is the file its maker names.
is_whole() {
  echo "$2  $1" | sha256sum --check --quiet --strict -
}

if [ ! -x "$bun_folder/bun" ]; then
  releases="https://github.com/oven-sh/bun/releases/download/bun-v$(version bun)"
  fetch "$releases/bun-linux-x64.zip" "$parts/bun.zip"
  fetch "$releases/SHASUMS256.txt" "$parts/bun.sums"
  is_whole "$parts/bun.zip" "$(sed -n 's/ .*bun-linux-x64\.zip$//p' "$parts/bun.sums")"
  unzip -q "$parts/bun.zip" -d "$parts"
  mv "$parts/bun-linux-x64" "$bun_folder"
  changed+=("Bun $(version bun)")
fi

if wants flutter && [ ! -x "$flutter_folder/bin/flutter" ]; then
  releases="https://storage.googleapis.com/flutter_infra_release/releases"
  fetch "$releases/releases_linux.json" "$parts/flutter.json"
  release="$(
    FILE="$parts/flutter.json" VERSION="$(version flutter)" bun -e '
      const { releases } = await Bun.file(process.env.FILE).json()
      const { VERSION } = process.env
      const release = releases.find((one) => one.version === VERSION && one.channel === "stable")
      if (release === undefined) throw new Error("Flutter has no stable release " + VERSION)
      console.log(release.archive, release.sha256)
    '
  )"
  fetch "$releases/${release% *}" "$parts/flutter.tar.xz"
  is_whole "$parts/flutter.tar.xz" "${release#* }"
  tar -xJf "$parts/flutter.tar.xz" -C "$parts"
  mv "$parts/flutter" "$flutter_folder"
  changed+=("Flutter $(version flutter)")
fi

# The mirrors of Ubuntu that apt asks on a runner of GitHub, one a line, and the first one first. Another
# system has no such list. A test names one of its own.
mirrors="${PICKMAN_APT_MIRRORS:-/etc/apt/apt-mirrors.txt}"

# Lets Playwright install the libraries with apt. What is given stands in front of its command, behind `env`.
install_deps() {
  (cd "$playwright_folder" && sudo env PATH="$bun_folder:/usr/bin:/bin" "$@" \
    bun x playwright install-deps chromium firefox webkit 9>&-)
}

# Only downloads the libraries, and gives up after so many seconds. dpkg does not run here, so all of it can be
# killed at any moment: apt keeps what is whole, and its locks end with its processes. `timeout` stands behind
# sudo, because only root may end what root started, and ends the whole group, itself included. `cat` ends when
# the last of them has closed its output, so nothing of this try is left when the next one begins.
fetch_libraries() {
  local limit="$1" start="$SECONDS" code=0
  install_deps APT_CONFIG="$parts/apt.conf" timeout --signal=KILL "$limit" 2>&1 | cat 9>&- || code=$?
  case "$code" in
  0) ;;
  137) echo "The download of the libraries was too slow and is given up after $((SECONDS - start)) s." ;;
  *) echo "The download of the libraries failed with $code after $((SECONDS - start)) s." ;;
  esac
  return "$code"
}

# A good runner has the libraries in 10 to 90 s, and a slow mirror would need half an hour. The step in ci.yml
# has 10 minutes: these two limits leave 4 of them for dpkg, Flutter and the browsers. A try that fails by itself
# is made again too, because another mirror helps there as well, and any other fault costs only seconds more.
install_libraries() {
  local next=""
  echo 'APT::Get::Download-Only "true";' >"$parts/apt.conf"
  if ! fetch_libraries 120; then
    if [ -e "$mirrors" ]; then next="$(awk 'NR == 2 { print $1 }' "$mirrors")"; fi
    # The old list stays beside the new one.
    if [ -n "$next" ]; then sudo sed -i.before 1d "$mirrors"; fi
    echo "Tries once more, from ${next:-the same mirrors}."
    if ! fetch_libraries 240; then
      echo "The libraries of the system could not be fetched in two tries, for the reasons above." \
        "A second run goes on with what has been downloaded whole." >&2
      exit 1
    fi
  fi
  install_deps
}

# Playwright, the libraries of the system and the browsers.
install_browsers() {
  if [ ! -d "$playwright_folder" ]; then
    mkdir "$parts/playwright"
    echo '{ "private": true }' >"$parts/playwright/package.json"
    (cd "$parts/playwright" && bun add --exact --silent "playwright@$(version playwright)" 9>&-)
    mv "$parts/playwright" "$playwright_folder"
    changed+=("Playwright $(version playwright)")
  fi

  if [ "$with_libraries" = true ]; then
    echo "installs the libraries of the system that the browsers need"
    install_libraries
  fi

  missing="$(missing_browsers)"
  if [ -n "$missing" ]; then
    echo "downloads the browsers of Playwright"
    # Playwright would remove the browsers of its other versions, which another checkout may need.
    if ! (cd "$playwright_folder" && PLAYWRIGHT_SKIP_BROWSER_GC=1 \
      bun x playwright install chromium firefox webkit >"$parts/browsers.txt" 2>&1 9>&-); then
      cat "$parts/browsers.txt" >&2
      exit 1
    fi
    still="$(missing_browsers)"
    if [ -n "$still" ]; then
      echo "Playwright $(version playwright) brings other browsers than versions.json asks for. Missing:" >&2
      echo "$still" >&2
      exit 1
    fi
    while read -r folder; do changed+=("the browser $folder"); done <<<"$missing"
  fi
}
if wants browsers; then
  install_browsers
fi

# Each tool is started once, because a file that stands there proves little. Flutter reports its use
# to Google unless it is told not to; telling it again changes nothing.
if wants flutter; then
  flutter --disable-analytics >/dev/null 9>&-
fi
echo "Bun $(bun --version)"
if wants flutter; then
  flutter --version 9>&-
fi
if wants browsers && ! (cd "$playwright_folder" && bun -e '
    const playwright = await import("playwright")
    for (const name of ["chromium", "firefox", "webkit"]) {
      const browser = await playwright[name].launch()
      const page = await browser.newPage()
      await page.goto("about:blank")
      console.log(name + " " + browser.version() + " starts")
      await browser.close()
    }
  ' 9>&-); then
  echo "A browser does not start. If it lacks libraries of the system, this installs them:" >&2
  echo "  cd $playwright_folder && sudo env PATH=$bun_folder:/usr/bin:/bin bun x playwright install-deps" >&2
  exit 1
fi

if [ "${#changed[@]}" -eq 0 ]; then
  echo "Nothing changed: what was asked for was installed already."
else
  printf 'Installed: %s\n' "${changed[@]}"
fi
echo "It stands in $PICKMAN. To use it: . tools/pictures/linux-env.sh"
