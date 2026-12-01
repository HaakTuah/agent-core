#!/usr/bin/env bash
# What the core's tests workflow downloads while the network is up, for tests that run with it cut off (.github/workflows/tests.yml,
# scripts/offline.sh; #772), each as a file kept under the runner's temporary folder, outside the repository, and never run
# here. Run by the job's set-up step, from the repository's root, naming one:
#
#   bash scripts/test-downloads.sh wheels >> "$GITHUB_ENV"     the wheels of .packages/requirements.txt (the code scan's
#                                                                engine, zizmor), each held to its SHA-256 there by pip
#                                                                (--require-hashes); prints CORE_WHEELS=<folder>
#   bash scripts/test-downloads.sh archives >> "$GITHUB_ENV"   Betterleaks' release for Linux x64, at the version and the
#                                                                archive's SHA-256 that .github/workflows/personal-terms.yml
#                                                                pins for it (tests/workflows-test.mjs holds the two
#                                                                together), checked here before the folder is passed on;
#                                                                prints CORE_ARCHIVES=<folder>
#
# What a download prints goes to the error output, so that the standard output holds the one line for GITHUB_ENV. Where a
# download fails, or its checksum differs, it says so on the error output, prints nothing and exits 0, and the tests that
# need it fail saying their own mend where the run's network is cut off (they name the step), never passing unread. As
# scripts/lychee.sh does, it tries a download again on any failed answer, a passing fault of the host's (#1881), and
# bounds its tries by curl's limits, inside the five minutes the step is given; pip's download, which tries again on a few
# answers alone, it runs once more where it fails within the step's first minute, so the second try has the rest of the
# five, and holds each run within them (#1884, #1893; both held by tests/pinned-fetch-test.mjs). Each fetch goes into a folder of its own.
temp="${RUNNER_TEMP:-${TMPDIR:-/tmp}}"
case "${1:-}" in
  wheels)
    # (pip tries again on a few answers alone, so its download is run once more where it fails, a passing fault of
    # PyPI's, the hashes still required; #1884; only where the first ended within the step's first minute, as bash's
    # SECONDS counts it, so that the second never starts with too little of the step's time left; and each run within
    # the step's five minutes less 20 s, by coreutils' timeout, so that the script still says why where it is cut off,
    # where the machine has it (macOS has none, and there pip keeps its own limits alone); #1893)
    wheels() { left=$((280 - SECONDS)) bound=; [ "$left" -gt 0 ] || return 124
      timeout --version > /dev/null 2>&1 && bound="timeout -k 5 $left"
      $bound python3 -I -m pip download --require-hashes --no-deps --only-binary=:all: --no-input --disable-pip-version-check --timeout 30 --retries 2 -r .packages/requirements.txt -d "$dir" >&2; }
    dir=$(mktemp -d "$temp/wheels.XXXXXX") &&
      { wheels || { [ "$SECONDS" -lt 60 ] && sleep 5 && wheels; }; } &&
      echo "CORE_WHEELS=$dir" ||
      echo "The wheels of .packages/requirements.txt were not fetched: pip's download failed or a wheel differs from its SHA-256." >&2
    ;;
  archives)
    version=1.10.1 sum=c174b42d7aa60caf58c0c3e555c0e4bed01fe6b0d99a412bce777b5af4ce913e
    file="betterleaks_${version}_linux_x64.tar.gz"
    dir=$(mktemp -d "$temp/archives.XXXXXX") &&
      curl -fsSL --proto =https --proto-redir =https --connect-timeout 30 --max-time 120 --retry 4 --retry-all-errors --retry-max-time 170 -o "$dir/$file" "https://github.com/betterleaks/betterleaks/releases/download/v$version/$file" >&2 &&
      echo "$sum  $dir/$file" | sha256sum -c - >&2 &&
      echo "CORE_ARCHIVES=$dir" ||
      echo "Betterleaks $version's archive was not fetched: the download failed or the archive differs from its SHA-256." >&2
    ;;
  *)
    echo "scripts/test-downloads.sh takes wheels or archives and was given \"${1:-}\"; it fetched nothing." >&2
    ;;
esac
