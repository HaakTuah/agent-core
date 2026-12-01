#!/usr/bin/env bash
# The maintained tools the workflow check (scripts/workflows.mjs) runs, fetched at set-up as their own programs
# (core-changes/parts.md, "A tool that only runs is fetched at set-up, as its own program"; #580): zizmor, from PyPI by the version
# and the SHA-256 of each of its wheels that the core's .packages/requirements.txt names, installed by the machine's
# pip with no dependency and none of its code run; and actionlint, the release its maker publishes on GitHub for the
# machine's system, the archive and the program in it each checked against the SHA-256 written here (the archive's as
# its checksums file publishes it); and ShellCheck, which actionlint runs over each step's script (#590), from its maker's
# release by the sums written below, for the systems that have a pin. Each goes into a folder of this run's own under the runner's temporary folder,
# outside the repository, and is never run here. Run by the job before the check, from the project's root:
#
#   bash core/scripts/workflow-tools.sh >> "$GITHUB_ENV"      (scripts/workflow-tools.sh in the core's own repository)
#
# It prints ZIZMOR=<path>, ACTIONLINT=<path> and SHELLCHECK=<path> for each tool it fetched, which the check reads; for one it could not,
# it says why on its error output and prints nothing, and the check then says it did not run that part and decides
# nothing by it. Each download is bounded (curl's limits below, its tries again on any failed answer, #1881; pip's run
# within what is left of the step's five minutes, and run once more where it fails while time is left, #1884,
# #1893), and each tool's line is printed as soon as it is fetched, so a step that stalls past the five minutes
# the jobs give it, and which they let fail without failing them, only leaves the tool that stalled, and those after it,
# unfetched. actionlint and ShellCheck, fetched by curl, come first and zizmor, fetched by pip, last, so that a slow
# PyPI costs zizmor alone (#1893).
# A new pin moves the version and every sum at once (zizmor's in requirements.txt; ShellCheck's two for each system, below). Always exits 0.
core=$(cd "$(dirname "$0")/.." && pwd) || exit 0
temp="${RUNNER_TEMP:-${TMPDIR:-/tmp}}"
# (a log shown with the temporary and home folders named, never written out; where that is not beside it, not shown)
. "$(dirname "$0")/unnamed.sh" 2> /dev/null || unnamed() { cat > /dev/null; echo "(not shown: scripts/unnamed.sh is not beside this script)"; }
digest() { { sha256sum < "$1" || shasum -a 256 < "$1"; } 2> /dev/null | cut -c1-64; }

# (actionlint: the archive for the machine's system and the program in it, each checked before it is kept; in a subshell, so
# that a system it has no pin for, which ends it, still goes on to the tools after it)
(
version=1.7.12 exe=
case $(uname -s)/$(uname -m) in
  Linux/x86_64) file=linux_amd64.tar.gz archive=8aca8db96f1b94770f1b0d72b6dddcb1ebb8123cb3712530b08cc387b349a3d8 sum=c872d6db8c6bf83a8eaa704fc93999f027d55dffbc63b8a6abdccb47df5f4cd4 ;;
  Linux/aarch64 | Linux/arm64) file=linux_arm64.tar.gz archive=325e971b6ba9bfa504672e29be93c24981eeb1c07576d730e9f7c8805afff0c6 sum=ac0323433c2853ec3fb978c611430c5b3dc5d43c58d1a1ec031b00ab572beb60 ;;
  Darwin/x86_64) file=darwin_amd64.tar.gz archive=5b44c3bc2255115c9b69e30efc0fecdf498fdb63c5d58e17084fd5f16324c644 sum=d1f7cee75ae2873609bd9567b4600bebc5315a5e733e73202987a44fafdd53b2 ;;
  Darwin/arm64) file=darwin_arm64.tar.gz archive=aba9ced2dee8d27fecca3dc7feb1a7f9a52caefa1eb46f3271ea66b6e0e6953f sum=8db11704dc296f096216db4db65d86cd7f0ebfdf4c38453a1da276b137b88388 ;;
  MINGW*/x86_64 | MSYS*/x86_64 | CYGWIN*/x86_64) file=windows_amd64.zip exe=.exe archive=6e7241b51e6817ea6a047693d8e6fed13b31819c9a0dd6c5a726e1592d22f6e9 sum=54ca21be3de4c7cfa26914aa8b61bd76bf573ef3caac5f80d110558cdf241718 ;;
  MINGW*/aarch64 | MINGW*/arm64 | MSYS*/aarch64 | MSYS*/arm64 | CYGWIN*/aarch64 | CYGWIN*/arm64) file=windows_arm64.zip exe=.exe archive=cadcf7ea4efe3a68728893813643cebe1185e5b1d4be5b96245f65c9a4d5ea41 sum=dc172c9dd32275b4a563143a318a48c91dff44fabafb23b7d1a05ed9c106a488 ;;
  *) echo "actionlint $version is not fetched: no pin stands here for $(uname -s)/$(uname -m)." >&2; exit 0 ;;
esac
a=$(mktemp -d "$temp/actionlint.XXXXXX" 2> /dev/null) || { echo "actionlint $version is not fetched: no temporary folder could be made." >&2; exit 0; }
bin="actionlint$exe" got="archive.${file#*.}"
if (cd "$a" && curl -fsSL --proto =https --proto-redir =https --connect-timeout 20 --max-time 90 --retry 4 --retry-all-errors --retry-max-time 120 -o "$got" \
    "https://github.com/rhysd/actionlint/releases/download/v$version/actionlint_${version}_$file" \
  && [ "$(digest "$got")" = "$archive" ] \
  && case $file in
       *.zip) if command -v unzip > /dev/null 2>&1; then unzip -q "$got" "$bin"
              else powershell -NoProfile -NonInteractive -Command "Expand-Archive -LiteralPath $got -DestinationPath out" && mv out/"$bin" .; fi ;;
       *) tar -xzf "$got" "$bin" ;;
     esac \
  && [ "$(digest "$bin")" = "$sum" ] && chmod 755 "$bin") > "$a/log" 2>&1; then
  echo "ACTIONLINT=$a/$bin"
else
  echo "actionlint $version is not fetched: its release for $(uname -s)/$(uname -m) could not be downloaded or differs from its sum here. Of the fetch:" >&2
  tail -n 5 "$a/log" | unnamed "$temp" >&2; echo "the archive's SHA-256: $(digest "$a/$got")" >&2
fi
)

# (ShellCheck, which actionlint runs over each step's script where it is given the program: a tool of its own, GPL-3.0, that
# only runs here, never ships; its release for the machine's system, the archive and the program in it each checked as
# actionlint's are; #590, #1760. A system with no pin here gets none, and the check then runs actionlint without it:
# Windows on arm64, for which ShellCheck publishes no build, and Windows on x86_64, where actionlint given ShellCheck
# 0.11.0 ran past its 60 s on each workflow with a step's script over about 4 KB on GitHub's runner, 30 November 2026;
# in a subshell, as actionlint's)
(
sc=0.11.0
case $(uname -s)/$(uname -m) in
  Linux/x86_64) file=linux.x86_64.tar.xz archive=8c3be12b05d5c177a04c29e3c78ce89ac86f1595681cab149b65b97c4e227198 sum=4da528ddb3a4d1b7b24a59d4e16eb2f5fd960f4bd9a3708a15baddbdf1d5a55b ;;
  Linux/aarch64 | Linux/arm64) file=linux.aarch64.tar.xz archive=12b331c1d2db6b9eb13cfca64306b1b157a86eb69db83023e261eaa7e7c14588 sum=127f13925eadd52c341bca0ebaf9ab0dbd78c6468f30a8f262a528bf8de47546 ;;
  Darwin/x86_64) file=darwin.x86_64.tar.xz archive=3c89db4edcab7cf1c27bff178882e0f6f27f7afdf54e859fa041fca10febe4c6 sum=2589be755bb115f4421b8271eb7c08df1e03729f00350c1e4cf53b4a0bf9c2df ;;
  Darwin/arm64) file=darwin.aarch64.tar.xz archive=56affdd8de5527894dca6dc3d7e0a99a873b0f004d7aabc30ae407d3f48b0a79 sum=61c17246d69f012cd458ae82f244c46023dac75d1b69733ca1cc7d28fb270fd7 ;;
  *) echo "ShellCheck $sc is not fetched: no pin stands here for $(uname -s)/$(uname -m)." >&2; exit 0 ;;
esac
s=$(mktemp -d "$temp/shellcheck.XXXXXX" 2> /dev/null) || { echo "ShellCheck $sc is not fetched: no temporary folder could be made." >&2; exit 0; }
got="archive.${file#*.*.}" bin="shellcheck-v$sc/shellcheck"
if (cd "$s" && curl -fsSL --proto =https --proto-redir =https --connect-timeout 20 --max-time 90 --retry 4 --retry-all-errors --retry-max-time 120 -o "$got" \
    "https://github.com/koalaman/shellcheck/releases/download/v$sc/shellcheck-v$sc.$file" \
  && [ "$(digest "$got")" = "$archive" ] && tar -xJf "$got" "$bin" \
  && [ "$(digest "$bin")" = "$sum" ] && chmod 755 "$bin") > "$s/log" 2>&1; then
  echo "SHELLCHECK=$s/$bin"
else
  echo "ShellCheck $sc is not fetched: its release for $(uname -s)/$(uname -m) could not be downloaded or differs from its sums here. Of the fetch:" >&2
  tail -n 5 "$s/log" | unnamed "$temp" >&2; echo "the archive's SHA-256: $(digest "$s/$got"); the program's: $(digest "$s/$bin")" >&2
fi
)

# (zizmor: its lines alone of the lock file, so that the code scan's engine beside it is not installed for this; pip
# tries again on a few answers alone, so its install is run once more, into a fresh folder, where it fails, a passing
# fault of PyPI's, the hashes still required; #1884; with no mark of a minute, as test-downloads.sh has, since nothing
# follows zizmor in the step and bash's SECONDS counts the tools' fetches before it; each run within the step's five
# minutes less 20 s, so that the script still says why where it is cut off, by coreutils' timeout where the machine has it (macOS has none, and there pip keeps its own
# limits alone); #1893)
within() { left=$((280 - SECONDS)); [ "$left" -gt 0 ] || return 124
  if timeout --version > /dev/null 2>&1; then timeout -k 5 "$left" "$@"; else "$@"; fi; }
zizmor() { within "$python" -I -m pip install --require-hashes --no-deps --only-binary=:all: --no-compile --no-input --disable-pip-version-check --timeout 30 --retries 1 \
  --target "$z/pypi" -r "$z/zizmor.txt"; }
z=$(mktemp -d "$temp/zizmor.XXXXXX" 2> /dev/null) || z=
python=$(command -v python3 || command -v python)
if [ -z "$z" ] || [ -z "$python" ]; then echo "zizmor is not fetched: ${python:+no temporary folder could be made}${python:-no Python here to run pip}." >&2
elif ! awk '/^zizmor==/ { on = 1 } on { print; if ($0 !~ /\\$/) exit }' "$core/.packages/requirements.txt" > "$z/zizmor.txt" 2> /dev/null || [ ! -s "$z/zizmor.txt" ]; then
  echo "zizmor is not fetched: the core's .packages/requirements.txt names no version of it." >&2
elif [ "$SECONDS" -ge 280 ]; then echo "zizmor is not fetched: the step's time was spent on the tools before it." >&2
elif ! { zizmor > "$z/log" 2>&1 || { sleep 5 && rm -rf "$z/pypi" && zizmor >> "$z/log" 2>&1; }; }; then
  echo "zizmor is not fetched: pip could not install it from PyPI by the sums the core names. Of the install:" >&2; tail -n 5 "$z/log" | unnamed "$temp" >&2
else
  for bin in "$z/pypi/bin/zizmor" "$z/pypi/bin/zizmor.exe"; do [ -f "$bin" ] && { echo "ZIZMOR=$bin"; break; }; done
  [ -f "$z/pypi/bin/zizmor" ] || [ -f "$z/pypi/bin/zizmor.exe" ] || echo "zizmor is not fetched: its wheel held no program where pip puts one." >&2
fi
exit 0
