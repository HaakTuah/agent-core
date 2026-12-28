// A planning question about a single source already in hand. Only line numbers and
// structural facts leave the reader. Even an exact match may concern a different part.
import { SHOWN } from "./queue-form.mjs";
import { own } from "./own-mend.mjs";

function location(line) {
  const flags = [];
  if (line.issues.length > 1) flags.push("shared");
  if (line.owner) flags.push("owner");
  if (line.words) flags.push("wait");
  if (line.kept) flags.push("uncertain");
  return String(line.at + 1) + (flags.length ? ` (${flags.join(", ")})` : "");
}

function references(lines, show = l => l.at + 1) {
  const rest = lines.length - SHOWN;
  return lines.slice(0, SHOWN).map(show).join(", ") + (rest > 0 ? ` and ${rest} more` : "");
}

export function trace(lines, args) {
  const ref = args.length === 1 && typeof args[0] === "string" && /^([1-9]\d{0,8})(?::([1-9]\d{0,19}))?$/u.exec(args[0]);
  if (!ref) return { status: 1, out: own`FAIL: missing or invalid source. Mend: use --trace ISSUE or --trace ISSUE:COMMENT with positive decimal numbers (9 and 20 digits at most)` };
  if (!lines.length) return { status: 1, out: own`FAIL: no readable issue lines. Mend: check the progress file and its format by hand` };
  const n = Number(ref[1]), rows = lines.filter(l => l.issues.includes(n));
  const waits = lines.filter(l => l.waits.includes(n) || l.after.includes(n));
  const out = [`Source supplied: issues/${n}${ref[2] ? "#issuecomment-" + ref[2] : ""}. Local numbered lines only. Check other records directly.`];
  if (rows.length) out.push(`Issue lines: ${references(rows, location)}. Check scope, holds and delivery separately.`);
  else out.push("No matching issue line read. If approved and due, check prior work and refer any missing admission to the queue writer.");
  if (waits.length) out.push(`Wait references: ${references(waits)}.`);
  // A second scope may be in a range too wide or reversed for the queue reader.
  const uncertain = lines.filter(l => l.kept && (!rows.length || l.ranges?.some(([lo, hi]) => lo < n && n < hi)));
  if (uncertain.length) out.push(`Verify uncertain lines: ${references(uncertain)}.`);
  return { status: 0, out: out.join("\n") };
}
