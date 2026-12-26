#!/usr/bin/env bash
# Last line: yes
# Done: Never run or install downloaded Node unless its SHA-256 matches the checksum for the pinned version and this machine's architecture.
# The Node every project's cloud machines run the core's scripts on ("Node" in tasks/updates.md). The machine's own is
# kept where it is at or above the least long-term line, the major version in the core's `.node-least`
# (`core/.node-least` in a project), on which the core's suites run beside the pin (#526); otherwise the exact version in
# the core's `.node-version` (`core/.node-version`, which a project's workflows' setup-node reads too) is fetched, with
# that version's checksums here. A project's cloud setup runs this file from the project's root, as its copy of the core
# on its own `main` holds it (`git show <main>:core/scripts/node.sh`), never a branch's. The pin comes from the npm
# registry, the download host the cloud allows: its node-linux-<arch> package holds the official binary, which takes the
# place of the machine's own node, so every shell's PATH finds it, or, where the machine has none, goes to
# /usr/local/bin; npm stays as it is. No package's install script runs (floor rule 15): the package is only fetched
# (`npm pack`, or with no npm, curl from the registry's own address for it, tried again on any failed answer, a passing
# fault of the registry's, where the curl is 7.71 or later, its tries ending inside the 600 s its one try had; #1893) and its binary taken out and checked against
# its SHA-256, then run once to show its version, before it replaces anything; a version with no checksum here is never
# installed, whatever `.node-version` says. The sums are the SHA-256 of `bin/node` in that version's node-linux-<arch>
# packages, published by the Node.js project, recomputed in the PR that sets the pin.
# Safe to run twice; always exits 0 and says what it could not do, and, where the machine has no npm, that this brings
# Node alone and what to do about it.
have() { command -v "$1" >/dev/null 2>&1; }
trap 'have npm || echo "note: npm is not here, and this script brings Node alone. Mend: install npm beside Node (the system package for it, or the Node distribution'"'"'s own), which each check that installs the core'"'"'s packages needs"' EXIT
digits() { case "$1" in ''|*[!0-9]*) return 1 ;; esac; }
want=$(tr -d '[:space:]' 2>/dev/null <core/.node-version)
least=$(tr -d '[:space:]' 2>/dev/null <core/.node-least)
now=$(node -v 2>/dev/null) major=${now#v} major=${major%%.*}
if [ -n "$want" ] && [ "$now" = "v$want" ]; then echo "node: v$want present"; exit 0; fi
if [ "${now#v}" != "$now" ] && digits "$least" && digits "$major" && [ "$major" -ge "$least" ] 2>/dev/null; then
  echo "node: $now present, at or above the least long-term line, $least (the checks run the pin, ${want:-none named})"; exit 0
fi
case "$want-$(uname -m)" in
  26.15.1-x86_64) arch=x64 sum=6ed25b3b5f44fc7cc4802bd4e71535b0a55a0b693f4d60c7f134b0ee06042a33 ;;
  26.15.1-aarch64) arch=arm64 sum=62ef2e996f2243b00e542354359321a1fad6325906847ae49f6df1db3c2b5f5b ;;
  *) echo "NOT INSTALLED: Node ${want:-(no core/.node-version)} (no checksum here for it on $(uname -m))"; exit 0 ;;
esac
if have node && have npm; then get() { npm pack --silent --ignore-scripts "node-linux-$arch@$want"; }
elif have curl; then
  # (--retry-all-errors where this curl knows it, 7.71 and later; an older one, still found on such machines, tries
  # again on curl's own few answers alone, rather than stopping at an option it does not know; #1893)
  case $(curl --help all 2> /dev/null) in *--retry-all-errors*) retry_all=--retry-all-errors ;; *) retry_all= ;; esac
  get() { curl -fsS --proto =https --connect-timeout 30 --max-time 240 --retry 3 $retry_all --retry-max-time 300 -o "node-linux-$arch.tgz" \
  "https://registry.npmjs.org/node-linux-$arch/-/node-linux-$arch-$want.tgz"; }
else echo "NOT INSTALLED: Node $want (no npm, or no node to run it, and no curl to fetch it with)"; exit 0; fi
if have node; then bin=$(readlink -f "$(command -v node)")
else
  case ":$PATH:" in *:/usr/local/bin:*) bin=/usr/local/bin/node ;;
    *) echo "NOT INSTALLED: Node $want (no node here, and /usr/local/bin, where it would go, is not on PATH)"; exit 0 ;; esac
fi
dir=$(mktemp -d) && log=$(mktemp) && [ -n "$bin" ] || { echo "NOT INSTALLED: Node $want (no temporary folder, or no node path)"; exit 0; }
new=""
if (cd "$dir" && get && tar xzf node-linux-*.tgz package/bin/node \
  && echo "$sum  package/bin/node" | sha256sum -c - && [ "$(package/bin/node -v)" = "v$want" ]) >"$log" 2>&1 \
  && new=$(mktemp "$bin.XXXXXX") && cp "$dir/package/bin/node" "$new" && chmod 755 "$new" \
  && [ "$("$new" -v 2>/dev/null)" = "v$want" ] && mv "$new" "$bin"; then
  echo "node: $(node -v) installed"; rm -f "$log"
else
  [ -n "$new" ] && rm -f "$new"
  echo "NOT INSTALLED: Node $want (see $log); the machine keeps its own, ${now:-none}"
fi
rm -rf "$dir"
exit 0
