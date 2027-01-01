// What setup-linux.sh does with a system, tried with tools that only say how they were called.

import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

const ROOT = join(import.meta.dir, "..", "..")
const versions = JSON.parse(readFileSync(join(ROOT, "versions.json"), "utf8")) as Record<string, unknown>
const bun = `bun-${String(versions["bun"])}`
const flutter = `flutter-${String(versions["flutter"])}`

/** A folder of tools, as linux-env.sh names them, each of which only says how it was called. */
function toolsFolder() {
  const place = mkdtempSync(join(tmpdir(), "pickman-setup-"))
  const tool = (path: string, text: string) => {
    mkdirSync(join(place, path, ".."), { recursive: true })
    writeFileSync(join(place, path), `#!/bin/bash\n${text}\n`, { mode: 0o755 })
  }
  const says = `echo "$(basename "$0") $*" | head -n 1 | cut -c 1-60 >> "${place}/called"`
  tool(`${bun}/bun`, says)
  // It stands in front of the real one, and starts what it is given, as that one does.
  tool(`${bun}/sudo`, `${says}\nexec "$@"`)
  if (process.platform !== "linux") {
    tool(`${bun}/uname`, `if [ "$1" = -m ]; then echo x86_64; else echo Linux; fi`)
    for (const name of ["flock", "xz"]) tool(`${bun}/${name}`, "exit 0")
  }

  const setUp = (...given: string[]) => {
    writeFileSync(join(place, "called"), "")
    const ran = Bun.spawnSync(["bash", join(ROOT, "tools/pictures/setup-linux.sh"), ...given], {
      env: {
        ...process.env,
        PATH: `${join(place, bun)}:${process.env["PATH"]}`,
        PICKMAN: place,
        PICKMAN_APT_MIRRORS: join(place, "apt-mirrors.txt"),
      },
      timeout: 20_000,
    })
    const called = readFileSync(join(place, "called"), "utf8").trim().split("\n")
    return { code: ran.exitCode, text: `${ran.stdout}${ran.stderr}`, called }
  }
  return { place, tool, says, setUp }
}

// The script is for Linux. A Mac can try it too, where a few more tools only say that they are there, and where
// it has the `timeout` that macOS brings since version 27. The `bash` of Windows may be the one of WSL.
const onLinux = describe.skipIf(
  process.platform !== "linux" && !(process.platform === "darwin" && existsSync("/usr/bin/timeout")),
)

onLinux("setup-linux.sh where all but the browsers is there", () => {
  let system: ReturnType<typeof toolsFolder>
  const setUp = (...given: string[]) => system.setUp(...given)
  beforeAll(() => {
    system = toolsFolder()
    system.tool(`${flutter}/bin/flutter`, system.says)
    mkdirSync(join(system.place, `playwright-${String(versions["playwright"])}`))
  })
  afterAll(() => rmSync(system.place, { recursive: true, force: true }))

  test("asks for the libraries of the system before it asks for a browser, when it is told to", () => {
    const { called } = setUp("--with-libraries")
    expect(called[0]).toStartWith("sudo env PATH=")
    expect(called.filter((line) => line.startsWith("bun x")).slice(0, 3)).toEqual([
      "bun x playwright install-deps chromium firefox webkit",
      "bun x playwright install-deps chromium firefox webkit",
      "bun x playwright install chromium firefox webkit",
    ])
  })

  test("asks for no password without that word", () => {
    const { called } = setUp()
    expect(called[0]).toBe("bun x playwright install chromium firefox webkit")
    expect(called.join("\n")).not.toContain("sudo")
  })

  test("installs no browser when only Bun and Flutter are named", () => {
    const { code, called } = setUp("bun", "flutter")
    expect({ code, browsers: called.filter((line) => /playwright|sudo|bun -e/.test(line)) }).toEqual({
      code: 0,
      browsers: [],
    })
    expect(called).toContain("flutter --version")
  })

  test("asks for no library of a browser when no browser is named", () => {
    const { code, called } = setUp("--with-libraries", "bun", "flutter")
    expect({ code, sudo: called.some((line) => line.startsWith("sudo")) }).toEqual({ code: 0, sudo: false })
  })

  test("installs the browsers when they are named", () => {
    const { called } = setUp("browsers", "--with-libraries")
    expect(called).toContain("bun x playwright install chromium firefox webkit")
    expect(called.join("\n")).toContain("install-deps")
    expect(called.join("\n")).not.toContain("flutter")
  })

  test("names a word that it does not know, and changes nothing", () => {
    for (const given of [["--with-everything"], ["bun", "chromium"]]) {
      const { code, text, called } = setUp(...given)
      expect({ code, called }).toEqual({ code: 2, called: [""] })
      expect(text).toContain(given.at(-1)!)
    }
  })
})

onLinux("setup-linux.sh where only Bun is there", () => {
  let system: ReturnType<typeof toolsFolder>
  beforeAll(() => {
    system = toolsFolder()
    // Nothing is downloaded in a test: the one that asks is told that there is no network.
    system.tool(`${bun}/curl`, `${system.says}\nexit 1`)
  })
  afterAll(() => rmSync(system.place, { recursive: true, force: true }))

  test("downloads nothing when only Bun is named", () => {
    const { code, called } = system.setUp("bun")
    expect({ code, called }).toEqual({ code: 0, called: ["bun --version"] })
  })

  test("asks for Flutter when Flutter is named", () => {
    const { code, called } = system.setUp("flutter")
    expect(code).not.toBe(0)
    expect(called[0]).toStartWith("curl ")
  })
})

onLinux("the libraries of the system that setup-linux.sh installs", () => {
  /** The list on the image ubuntu-24.04: images/ubuntu/scripts/build/configure-apt-sources.sh of its makers. */
  const AZURE = "http://azure.archive.ubuntu.com/ubuntu/"
  const ARCHIVE = "https://archive.ubuntu.com/ubuntu/"
  const MIRRORS = `${AZURE}\tpriority:1\n${ARCHIVE}\tpriority:2\nhttps://security.ubuntu.com/ubuntu/\tpriority:3\n`

  const GOOD = "exit 0"
  const BROKEN = "exit 100"
  /** It goes on for far longer than its limit, with a process that does not end when it is asked to. */
  const SLOW = `bash -c 'trap "" TERM; echo $$ >> "$0/started"; sleep 8; sleep 8' "$PICKMAN" & sleep 8`

  /** The same, with a process in a group of its own, which the limit does not reach and which ends after 3 s. */
  const LINGERING = `set -m; sleep 3 & set +m; echo $! >> "$PICKMAN/started"; sleep 8`

  const places: string[] = []
  afterAll(() => {
    for (const place of places) rmSync(place, { recursive: true, force: true })
  })

  /**
   * Runs the script where Playwright does this each time it is asked for the libraries, one after the other. What
   * was done is `fetch` when apt was told to download only, and else `install`, with the first mirror of the list.
   */
  const setUp = (mirrors: string | undefined, ...times: string[]) => {
    const { place, tool, says, setUp } = toolsFolder()
    places.push(place)
    const list = join(place, "apt-mirrors.txt")
    if (mirrors !== undefined) writeFileSync(list, mirrors)
    mkdirSync(join(place, `playwright-${String(versions["playwright"])}`))
    for (const [name, revision] of Object.entries(versions["browsers"] as Record<string, string>)) {
      const folder = `${name.replaceAll("-", "_")}-${revision}`
      tool(`home/.cache/ms-playwright/${folder}/INSTALLATION_COMPLETE`, "")
    }
    // The real one, with a second in place of each limit.
    tool(
      `${bun}/timeout`,
      `${says}
given=()
for word in "$@"; do case "$word" in *[!0-9]*) given+=("$word") ;; *) given+=(1) ;; esac; done
exec /usr/bin/timeout "\${given[@]}"`,
    )
    tool(
      `${bun}/bun`,
      `case "$*" in *install-deps*) ;; *) exit 0 ;; esac
export PICKMAN="${place}"
for started in $(cat "$PICKMAN/started" 2>/dev/null); do
  case "$(ps -o stat= -p "$started")" in "" | Z*) ;; *) echo "$started is left behind" >> "$PICKMAN/called" ;; esac
done
what=install
if grep -qx 'APT::Get::Download-Only "true";' "\${APT_CONFIG:-/dev/null}"; then what=fetch; fi
echo "$what $(head -n 1 "${list}" 2>/dev/null | cut -f 1)" >> "$PICKMAN/called"
echo >> "$PICKMAN/times"
case "$(grep -c "" "$PICKMAN/times")" in
${times.map((does, index) => `${index + 1}) ${does} ;;`).join("\n")}
esac`,
    )
    const { code, text, called } = setUp("--with-libraries", "browsers")
    return {
      code,
      text,
      limits: called.flatMap((line) => /^timeout .*?(\d+) /.exec(line)?.[1] ?? []).map(Number),
      // Whether a limit stood before it.
      done: called.flatMap((line, index) =>
        /^(sudo|timeout) /.test(line)
          ? []
          : [`${called[index - 1]?.startsWith("timeout ") ? "limited " : ""}${line}`.trim()],
      ),
      mirrors: existsSync(list) ? readFileSync(list, "utf8") : undefined,
    }
  }

  test("are fetched once and from the first mirror when that goes well, and then installed without a limit", () => {
    const { code, text, done, mirrors } = setUp(MIRRORS, GOOD, GOOD)
    expect({ code, done, mirrors }).toEqual({
      code: 0,
      done: [`limited fetch ${AZURE}`, `install ${AZURE}`],
      mirrors: MIRRORS,
    })
    expect(text).not.toContain("once more")
  })

  test("are fetched from the next mirror when the first one is too slow, with nothing left of that try", () => {
    const { code, text, done } = setUp(MIRRORS, SLOW, GOOD, GOOD)
    expect({ code, done }).toEqual({
      code: 0,
      done: [`limited fetch ${AZURE}`, `limited fetch ${ARCHIVE}`, `install ${ARCHIVE}`],
    })
    expect(text).toMatch(/given up after \d+ s/)
    expect(text).toContain(`Tries once more, from ${ARCHIVE}.`)
  })

  test("are fetched again only when the last process of the try that was given up has ended", () => {
    const { code, done } = setUp(MIRRORS, LINGERING, GOOD, GOOD)
    expect({ code, done }).toEqual({
      code: 0,
      done: [`limited fetch ${AZURE}`, `limited fetch ${ARCHIVE}`, `install ${ARCHIVE}`],
    })
  })

  test("end the script with a failure when they cannot be installed after a good download", () => {
    const { code, done } = setUp(MIRRORS, GOOD, BROKEN)
    expect({ code, done }).toEqual({
      code: 100,
      done: [`limited fetch ${AZURE}`, `install ${AZURE}`],
    })
  })

  test("are fetched from the next mirror also when the first try fails by itself", () => {
    const { code, text, done } = setUp(MIRRORS, BROKEN, GOOD, GOOD)
    expect({ code, done }).toEqual({
      code: 0,
      done: [`limited fetch ${AZURE}`, `limited fetch ${ARCHIVE}`, `install ${ARCHIVE}`],
    })
    expect(text).toMatch(/failed with 100 after \d+ s/)
  })

  test.each([
    ["slow", SLOW],
    ["broken", BROKEN],
  ])("end the script with the reason when both tries are %s, and nothing is installed", (_, does) => {
    const { code, text, done } = setUp(MIRRORS, does, does, GOOD)
    expect({ code, done }).toEqual({
      code: 1,
      done: [`limited fetch ${AZURE}`, `limited fetch ${ARCHIVE}`],
    })
    const last = text.trimEnd().split("\n").at(-1)
    expect(last).toContain("could not be fetched in two tries")
    expect(last).toContain("A second run goes on with what has been downloaded whole")
  })

  test.each([
    ["there is no list of mirrors", undefined, ""],
    ["the list has only one mirror", `${ARCHIVE}\tpriority:2\n`, ` ${ARCHIVE}`],
  ])("are fetched once more in the same way where %s", (_, list, from) => {
    const { code, done, mirrors } = setUp(list, BROKEN, GOOD, GOOD)
    expect({ code, done, mirrors }).toEqual({
      code: 0,
      done: [`limited fetch${from}`, `limited fetch${from}`, `install${from}`],
      mirrors: list,
    })
  })

  // So long took the rest of the step at most: 62 s before the libraries, 41 s for dpkg and 30 s for the browsers.
  test("leave the rest of the step enough of its 10 minutes when the second try takes all of its time", () => {
    const { limits } = setUp(MIRRORS, BROKEN, GOOD, GOOD)
    expect(limits).toHaveLength(2)
    // A good try with its dpkg took up to 110 s.
    expect(limits[0]).toBeGreaterThanOrEqual(110)
    expect(limits[0]! + limits[1]! + 62 + 41 + 30).toBeLessThan(600)
  })
})
