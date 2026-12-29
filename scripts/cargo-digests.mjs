// #278. GitHub's dependency review does not compare literal registry checksums
// across locks. Compare only the claims we can read. Never select a winner.
import { label, lockIdentity } from "./cargo-inventory.mjs";
import { originReports } from "./cargo-origins.mjs";
import { own } from "./own-mend.mjs";

// Keep the first witness for each distinct claim. The inventory retains every
// occurrence, including duplicates and unsupported rows. Only an accepted
// registry row can have a checksum. No path forms part of a package identity.
function claims({ locks }) {
  const byIdentity = new Map();
  for (const { lockPath, rows } of locks) {
    const file = label(lockPath);
    for (const [i, row] of rows.entries()) {
      if (!row?.checksum) continue;
      const id = lockIdentity(row);
      if (!byIdentity.has(id)) byIdentity.set(id, new Map());
      const seen = byIdentity.get(id);
      if (!seen.has(row.checksum)) seen.set(row.checksum, file + " row " + (i + 1));
    }
  }
  return byIdentity;
}

const conflict = "conflicting registry checksums";
export function digestGap(inventory) {
  for (const group of claims(inventory).values()) {
    if (group.size > 1) return own`Cargo has ${conflict}. Mend: inspect both locations in the licence report and compare each claim with the trusted index and archive`;
  }
  return null;
}

function witnesses(reports, what, pairs) {
  const examples = [];
  let count = 0;
  for (const [left, right] of pairs) {
    if (++count <= 5) examples.push(left + " and " + right);
  }
  if (!count) return;
  const more = count > examples.length ? " and " + (count - examples.length) + " more" : "";
  reports.push(own`Cargo ${what} for the same name, full version and registry source at ${examples.join(", ")}${more}. Mend: reconcile every claim with the independently trusted registry index and SHA-256 of the original archive before refreshing any lock`);
}

function* contradictions(groups, revision) {
  for (const seen of groups.values()) {
    if (seen.size < 2) continue;
    const [one, other] = seen.values();
    yield [revision + " " + one, revision + " " + other];
  }
}

// Sets can overlap without being equal. Show a claim absent on the other
// side, even if an earlier row matches. Compare in linear time, not all pairs.
function absent(group, other) {
  for (const [digest, at] of group) if (!other.has(digest)) return at;
  return null;
}

function* differences(now, then) {
  for (const [id, current] of now) {
    const prior = then.get(id);
    if (!prior) continue;
    const added = absent(current, prior), removed = absent(prior, current);
    if (added || removed) yield ["base " + (removed ?? prior.values().next().value), "HEAD " + (added ?? current.values().next().value)];
  }
}

export function digestReports(inventory, readBase) {
  const now = claims(inventory), reports = [];
  if (!now.size) return [own`Cargo has no comparable registry claims in HEAD's readable rows. Mend: check the owning locks and verify each package's origin independently`];
  witnesses(reports, conflict, contradictions(now, "HEAD"));
  const base = readBase();
  if (!base) {
    reports.push(own`Cargo base comparison unavailable. Mend: check out the merge with both parents or provide the matching base commit locally and rerun the licence check`);
    return reports;
  }
  if (base.unread.length) {
    const faults = new Map([...base.origins].filter(([key]) => ["missing", "malformed", "badRegistry"].includes(key)));
    for (const report of originReports(faults)) reports.push("At the base: " + report);
    const more = base.unread.length > 5 ? " and " + (base.unread.length - 5) + " more" : "";
    reports.push(own`Cargo base evidence incomplete or ambiguous (${base.unread.slice(0, 5).join(", ")}${more}). Mend: inspect the base lists, restore missing Git objects and resolve unread rows and limits before relying on a comparison`);
  }
  const then = claims(base);
  witnesses(reports, conflict, contradictions(then, "base"));
  witnesses(reports, "observed registry checksum claims differ", differences(now, then));
  let shared = 0;
  for (const id of now.keys()) if (then.has(id)) shared++;
  if (!then.size) reports.push(own`Cargo has no comparable registry claims in the base's readable rows. Mend: check the base locks and verify the current claims independently`);
  else if (!shared) reports.push(own`Cargo registry claims have no shared identity among readable rows. Mend: review changes to names, full versions and registry sources`);
  else reports.push(`Cargo compared readable registry claims for ${shared} shared ${shared === 1 ? "identity" : "identities"} of ${now.size} in HEAD and ${then.size} in the base. Agreement cannot verify source bytes or the build`);
  return reports;
}
