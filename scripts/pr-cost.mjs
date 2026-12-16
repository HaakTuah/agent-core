// The cost line a description carries, or the mark that the script printed none (split from pr-description.mjs, #888; "An exemption leaves a mark" in tasks/reviews.md; #302). pr-description.mjs,
// beside this file, says what the check asks as a whole, runs this one and exports what it holds.
import { observedLine, PREFIX } from "./usage.mjs";
import { own } from "./own-mend.mjs";

export const NO_COST = "No cost line: the script printed none.";

// A scoped line stands alone, never alongside another snapshot, a tally or the missing mark.
export function scoped(body) {
  if (typeof body !== "string" || !body.includes(PREFIX)) return null;
  const lines = String(body ?? "").split(/\r\n|\r|\n/u).map(l => l.trim());
  const snapshots = lines.filter(l => l.startsWith(PREFIX));
  if (!snapshots.length) return null;
  return snapshots.length === 1 && observedLine(snapshots[0]) &&
    !lines.some(l => l.startsWith("Session so far:") || l === NO_COST);
}

// The mend where a description has neither the line session-cost.mjs prints ("Session so far: ...") nor the mark that
// it printed none, each on a line of its own; null where it has one.
export function costMend(body) {
  const snapshot = scoped(body);
  if (snapshot !== null) return snapshot ? null :
    own`the description has conflicting or incomplete usage. Mend: paste one line from \`node core/scripts/session-cost.mjs\` or its --usage mode, or where it prints nothing, "${NO_COST}" alone`;
  const lines = String(body ?? "").split(/\r\n|\r|\n/u).map(l => l.trim());
  if (lines.some(l => /^Session so far: [\d,]+ answers\b/u.test(l) || l === NO_COST)) return null;
  return own`the description has neither the line the cost script prints nor the mark that it printed none. Mend: run \`node core/scripts/session-cost.mjs\` (\`node scripts/session-cost.mjs\` in the core) and put the line it prints above the closing lines; where it prints nothing, put there instead, on a line of its own, "${NO_COST}"`;
}
