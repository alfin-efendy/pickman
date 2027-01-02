# What the jobs of security.yml do with a scanner: install it, run it, and ask whether it read what it was
# given. A scanner that read nothing finds nothing either, and would look as if all were well. Sourced in the
# root of the checkout, by a step with `bash -eo pipefail`:
#
#   . tools/security/scanner.sh
#   install_scanner osv-scanner
#   scan osv-scanner scan source --lockfile bun.lock
#   has_read bun.lock 'bun\.lock file and found [1-9]'

# install_scanner <tool>: the version of versions.json, on the PATH of the steps that follow.
install_scanner() {
  local tool="$1" version name sum release folder found
  version="$(jq -er --arg tool "$tool" '.tools[$tool].version' versions.json)"
  name="$(jq -er --arg tool "$tool" '.tools[$tool].files["linux-x64"].name' versions.json)"
  sum="$(jq -er --arg tool "$tool" '.tools[$tool].files["linux-x64"].sha256' versions.json)"
  case "$tool" in
  osv-scanner) release="https://github.com/google/osv-scanner/releases/download/v$version" ;;
  cargo-deny) release="https://github.com/EmbarkStudios/cargo-deny/releases/download/$version" ;;
  gitleaks) release="https://github.com/gitleaks/gitleaks/releases/download/v$version" ;;
  zizmor) release="https://github.com/zizmorcore/zizmor/releases/download/v$version" ;;
  actionlint) release="https://github.com/rhysd/actionlint/releases/download/v$version" ;;
  *)
    echo "scanner.sh does not know where the release of $tool stands." >&2
    exit 1
    ;;
  esac
  folder="$RUNNER_TEMP/$tool-$version"
  mkdir -p "$folder"
  echo "downloads $release/$name"
  curl --fail --silent --show-error --location --retry 3 --output "$folder/$name" "$release/$name"
  if ! echo "$sum  $folder/$name" | sha256sum --check --strict -; then
    echo "$name is not the file that versions.json names." >&2
    exit 1
  fi
  found="$folder/$name"
  if [[ "$name" == *.tar.gz ]]; then
    tar -xzf "$folder/$name" -C "$folder"
    found="$(find "$folder" -type f -name "$tool" | head -n 1)"
  fi
  mkdir -p "$folder/bin"
  mv "$found" "$folder/bin/$tool"
  chmod +x "$folder/bin/$tool"
  echo "$folder/bin" >>"$GITHUB_PATH"
}

# semgrep <argument…>: the Semgrep of versions.json, which is not installed: it comes as an image, taken by its
# digest. It reads the checkout as the user of the runner, because git in the image refuses the checkout of
# another user, and that user needs a home it can write.
# A scan needs --json. Of what Semgrep finds, only the file, the line and the rule are printed: in every other
# form it also prints the line of code, or a message that quotes a part of it, and that may hold a secret.
semgrep() {
  local image sum found code=0
  image="$(jq -er '.tools.semgrep.files["linux-x64"].name' versions.json)" || return
  sum="$(jq -er '.tools.semgrep.files["linux-x64"].sha256' versions.json)" || return
  found="$RUNNER_TEMP/semgrep.json"
  docker run --rm --user "$(id -u):$(id -g)" --env HOME=/tmp --volume "$PWD:/src" --workdir /src \
    "$image@sha256:$sum" semgrep "$@" >"$found" || code=$?
  if [ "$1" != scan ]; then
    cat "$found"
    return "$code"
  fi
  # What is wrong with a file may quote it too, so only its name is told. The last line is always there.
  jq -er '
    (.results[] | "\(.path):\(.start.line): \(.check_id)"),
    (.errors[] | select(.level == "error") |
      "\(.type | if type == "array" then .[0] else . end): \(.path // .message)"),
    "What a rule looks for stands at https://semgrep.dev/r/<rule>."
  ' "$found" || [ "$code" -ne 0 ] || code=1
  return "$code"
}

# scan <tool> <argument…>: runs the scanner, and ends the job when it does not pass.
scan() {
  scanned=("$@")
  said="$RUNNER_TEMP/$1.txt"
  local code=0
  "$@" 2>&1 | tee "$said" || code=$?
  if [ "$code" -ne 0 ]; then
    fail_scan "$1 ended with $code."
  fi
}

# has_read <what> <pattern>: ends the job when no line of the last scan has the pattern, which says that the
# scanner read this.
has_read() {
  grep -Eq -- "$2" "$said" || fail_scan "${scanned[0]} did not read $1."
}

# Ends the job with the reason and with what repeats the scan elsewhere.
fail_scan() {
  printf '\n%s The command line:\n\n ' "$1"
  printf ' %q' "${scanned[@]}"
  printf '\n\nThe version of its tool:\n\n'
  "${scanned[0]}" --version
  exit 1
}
