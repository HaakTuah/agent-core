// Counts of pure-sync readings in historical trials.
// A copy, by the core's release at its pin, `main` for a commit of the core's main that is no release, `unknown` where
// neither could be read: the core's names alone, never a project's.
const FROM = /^(release-\d+|main|unknown)$/;
// The project's main a sync was read against: fetched from its `origin`, the `clone`'s own branch main where the clone
// has no origin, or `unknown` for an answer written before #1394 or none at all.
const MAIN = /^(origin|clone|unknown)$/;
// The record's counts of the answers: the syncs pure and not, of those not the ones not proved, whose file held no
// answer, the copies the runs before started from, and the project's main each sync was read against (#1394).
export function syncCounts(answers) {
  const copiesFrom = {}, mainsRead = {};
  for (const { from, main = "unknown" } of answers) { copiesFrom[from] = (copiesFrom[from] ?? 0) + 1; mainsRead[main] = (mainsRead[main] ?? 0) + 1; }
  return { syncPure: answers.filter(a => a.pure).length, syncNotPure: answers.filter(a => !a.pure).length, syncUnproved: answers.filter(a => a.unproved).length, copiesFrom, mainsRead };
}

// Whether a record's counts of the syncs are in their form: counts, one for each project; the copies and the mains read
// against, each data a record written before it came may leave out, adding up to them where it holds them, each named
// as FROM or MAIN says; the syncs not proved, which a record written before #1361's point 18 leaves out, no more than
// those not pure.
export function syncFormed(r) {
  const counts = [r.syncPure, r.syncNotPure].every(n => Number.isInteger(n) && n >= 0) && r.syncPure + r.syncNotPure === r.projects
    && (r.syncUnproved === undefined || (Number.isInteger(r.syncUnproved) && r.syncUnproved >= 0 && r.syncUnproved <= r.syncNotPure));
  const tallied = (t, names) => t === undefined || (t !== null && typeof t === "object" && !Array.isArray(t)
    && Object.entries(t).every(([k, n]) => names.test(k) && Number.isInteger(n) && n > 0) && Object.values(t).reduce((sum, n) => sum + n, 0) === r.syncPure + r.syncNotPure);
  return counts && tallied(r.copiesFrom, FROM) && tallied(r.mainsRead, MAIN);
}

// What a record says of them.
export function syncSaid(r) {
  const from = Object.entries(r.copiesFrom ?? {}).map(([k, n]) => `${n} from ${k === "main" ? "a commit of the core's main that is no release" : k === "unknown" ? "a copy not read" : k}`);
  const main = Object.entries(r.mainsRead ?? {}).map(([k, n]) => `${n} against ${k === "origin" ? "the project's main fetched from the clone's origin" : k === "clone" ? "a clone's own branch main, the clone having no origin" : "a main their reading does not name"}`);
  return `Against the commit tried, as pure-sync.mjs --trial reads it, holding no cut: ${r.syncPure} of the syncs pure, ${r.syncNotPure} not${r.syncUnproved ? `, ${r.syncUnproved} of them not proved, their reading holding no answer` : ""}${from.length ? `; the runs before the update started from the copies their main held, ${from.join(", ")}` : ""}${main.length ? `; the syncs read ${main.join(", ")}` : ""}.`;
}
