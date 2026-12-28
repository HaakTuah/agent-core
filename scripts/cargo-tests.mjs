// Cargo owns execution. A command tells us what was requested, never what ran.
// Keep the scope vocabulary closed. No paths, arguments or child output reach the report.
import path from "node:path";

const general = new Set(["--workspace", "--all", "--frozen", "--offline", "--locked", "--no-fail-fast", "--all-features", "--release", "--quiet", "-q"]);
const targets = new Map([
  ["--lib", "library unit only"], ["--doc", "documentation only"],
  ["--all-targets", "all targets without documentation"], ["--tests", "test targets without documentation"],
]);

function requested(args) {
  if (args.includes("--no-run")) return "build only";
  if (args.includes("--help") || args.includes("-h")) return "help";
  const options = args.filter(arg => !general.has(arg));
  if (!options.length) return "unit, integration and documentation";
  if (options.length === 1 && targets.has(options[0])) return targets.get(options[0]);
  if (options.length === 2 && options[0] === "--test") return "integration only";
  if (options.length === 1 && !options[0].startsWith("-")) return "name filter";
  return "unknown scope";
}

export function cargoScope([program, command, ...args]) {
  if (command !== "test" || !program || !/^cargo(?:\.exe)?$/iu.test(path.win32.basename(program))) return null;
  if (args.includes(null)) return "unknown scope";
  const end = args.indexOf("--");
  if (end < 0) return requested(args);
  const scope = requested(args.slice(0, end));
  if (scope === "build only" || scope === "help") return scope;
  const harness = args.slice(end + 1);
  if (harness.length === 1 && harness[0] === "--include-ignored") return scope + ", including ignored";
  if (harness.includes("--list")) return "list only";
  if (harness.includes("--ignored")) return scope + ", ignored only";
  return harness.length ? scope + ", possible filter or harness options" : scope;
}

// Stable libtest does not provide a trusted case channel. Only note possible gaps,
// including empty targets alongside nonempty ones. Never credit a pass, even on exit zero.
const RESULT = /^test result: (?:ok|FAILED)\. (\d{1,9}) passed; (\d{1,9}) failed; (\d{1,9}) ignored; \d{1,9} measured; (\d{1,9}) filtered out; finished in \d{1,9}\.\d{1,9}s$/u;
export function cargoHints(hints, line) {
  const summary = line.length <= 256 && RESULT.exec(line);
  if (!summary) return;
  hints.add("summary seen");
  const [, passed, failed, ignored, filtered] = summary.map(Number);
  if (!(passed + failed + ignored + filtered)) hints.add("empty");
  if (failed) hints.add("failed");
  if (ignored) hints.add("ignored");
  if (filtered) hints.add("filtered");
}

export function noteCargo(counts, scope, conclusion, match) {
  const status = ["success", "failure", "cancelled", "skipped"].includes(conclusion) ? conclusion : "unknown";
  const hints = match?.confirmed && match.hints?.size ? [...match.hints].sort().join(", ") : "missing or ambiguous summary";
  const label = `Cargo test request (${scope}), step ${status}, untrusted log hints (${hints})`;
  counts.set(label, (counts.get(label) ?? 0) + 1);
}
