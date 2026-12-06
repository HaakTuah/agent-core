// The daily look's reading of the host and of its own record (look.mjs, beside this file; #1092): what GitHub answers for
// the repository, read once in a project, with the labels of the core's list made first in GitHub's job; and the lines of
// the record that say when the packages were looked up and the host read. Node's own modules, through the scripts named.
import { ghApi, makeLabels } from "./labels.mjs";
import { readHost, refusal } from "./host.mjs";
import { ghAsk, scanOf } from "./owner-settings.mjs";
import { TITLES } from "./look-kinds.mjs";
import { HOST_READ, LOOKED } from "./step-checks-host.mjs";
import { project } from "./steps.mjs";
import { recordBody } from "./look-keep.mjs";
import { auditFinding, staleFinding } from "./look-checks.mjs";

// What GitHub answers for the repository, read once in a project (host.mjs), with the record as this run writes it, so
// the steps that read the record (330, 600, 820) read this run; and, in GitHub's job, the labels of the core's list made
// first, each write refused said: { host (null where it was not read), refused }. `gh` and `ask` are labels.mjs's and
// host.mjs's ways to GitHub, or a test's stand-ins.
export function hostOf(ctx, reach, { gh = ghApi, ask, root = process.cwd() } = {}) {
  const { repo, manifest, job, dry, at, say } = ctx, refused = [];
  if (job && !dry && reach.yes) { try { makeLabels(repo, gh, say); } catch (e) { refused.push(refusal("The labels of the core's list", e, "issues: write")); } }
  refused.forEach(r => say(r));
  if (manifest === null) return { host: null, refused };
  try { return { host: readHost(project(root), repo, { ...(ask ? { ask } : {}), reach, record: { body: recordBody({ ...ctx, hostRead: at }) }, at, looking: true }), refused }; } catch (e) { say(`The host was not read here (${e?.name ?? "an error"} in core/scripts/host.mjs), so the steps read on it are left out of this run.`); return { host: null, refused }; }
}

// What the look finds, kind by kind, each { title, what, unread }; and `stepsLeft`, the count of a release's steps not
// done (null where they were not read), for the state report.
// The packages a project holds looked up (look-checks.mjs's staleFinding), the record's line written where they were.
function lookUp(ctx) {
  const stale = staleFinding();
  if (!stale.unread) ctx.looked = ctx.at;
  return stale;
}

// The finding of the packages gone stale, where they were looked up this run: at once, or with the monthly report.
export function staleOf(ctx, report, stale) {
  if (!stale && report.monthly !== null && ctx.manifest !== null) return [lookUp(ctx)];
  return stale ? [stale] : [];
}

// The record's line that says when the packages were last asked of their registries' advisories, and how long after it
// the look asks again: once a week (#650, point 2), with a daily run's slack.
export const AUDITED = /^Packages audited: (\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ)/m;
export const AUDIT_HOURS = 7 * 24 - 12;

// The packages with a known vulnerability, in the core and in a project, where the record shows no audit in the last
// AUDIT_HOURS: the two findings, the record's line written where they were asked; else none, the issues left as they stand.
export function auditOf(ctx, find = auditFinding) {
  if (ctx.audited && (Date.parse(ctx.at) - Date.parse(ctx.audited)) / 3600000 < AUDIT_HOURS) return [];
  const found = find();
  if (!found[0].unread) ctx.audited = ctx.at;
  return found;
}

// What the record says of the look's runs before (its lines "Packages looked up:", "Host read:" and "Packages
// audited:"), set on `ctx`; in a
// project, the packages it holds looked up at once where the record shows they never were, as step 600 asks, and then
// once a month with the state report (#488, point 8; #1092).
export function recordRead(ctx, record) {
  ctx.looked = LOOKED.exec(record?.body ?? "")?.[1] ?? null;
  ctx.hostRead = HOST_READ.exec(record?.body ?? "")?.[1] ?? null;
  ctx.audited = AUDITED.exec(record?.body ?? "")?.[1] ?? null;
  return ctx.manifest !== null && !ctx.looked ? lookUp(ctx) : null;
}

// Secret scanning and its push protection, in the core's own repository (#553, point 2; floor/topics/weaknesses.md,
// "Secret scanning with push protection is switched on"), read from GitHub's answer for the repository through `ask`
// (owner-settings.mjs's ghAsk, which only reads, or a test's stand-in) as owner-settings.mjs's scanOf reads each
// state, with the token the look already holds: [] in a project, where the steps' issue (step 390) and "Settings only
// the owner gives" (host.mjs) hold it from the host read once; else one finding. Where the repository is public, where
// GitHub gives them free, and either is off, its issue names each: a task (queued) where the sign-in that read it may
// change the repository's settings, as GitHub's answer says, else the owner's to switch on (needs-owner); the look
// itself writes no setting. Both on, or a private repository, where they may be billed, closes it. GitHub shows them
// to the repository's admins alone, so where its answer holds no state, as a job's token reads it, the issue stays as
// it stands, said: never a guess either way, and never a broader or stored token reached for (floor rules 1 and 18).
const SCANS = [["secret_scanning", "Secret scanning"], ["secret_scanning_push_protection", "Secret scanning's push protection"]];
const SCANS_AT = repo => `https://github.com/${repo}/settings/security_analysis`;
const RULE = `(\`scripts/look.mjs\`; floor/topics/weaknesses.md, "Secret scanning with push protection is switched on")`;
export function scanningOf(ctx, ask = ghAsk) {
  const { repo, manifest } = ctx;
  if (manifest !== null) return [];
  const unread = why => [{ title: TITLES.scanning, what: null, unread: why }];
  const answer = repo ? ask(`repos/${repo}`) : { why: "no repository is named here" };
  if (typeof answer?.body?.private !== "boolean") return unread(answer?.why ?? "GitHub gave no answer for the repository here");
  const admin = answer.body.permissions?.admin === true;
  if (answer.body.private) return [{ title: TITLES.scanning, what: null, unread: null, owner: !admin }];
  const states = SCANS.map(([key, name]) => [name, scanOf({ repo: answer }, key)]);
  const lost = states.find(([, s]) => s.given === null);
  if (lost) return unread(lost[1].said.replace(/^not read: /u, ""));
  const off = states.filter(([, s]) => s.given === false).map(([name]) => name);
  const opening = admin
    ? `Off in this public repository, where GitHub gives it free ${RULE}: the sign-in that read it may change the repository's settings, so a session switches each on at ${SCANS_AT(repo)} and reads it back. Nothing waits on it.`
    : `Off in this public repository, where GitHub gives it free ${RULE}: the owner switches each on at ${SCANS_AT(repo)}, since the sign-in that read it may not. Nothing waits on it.`;
  return [{ title: TITLES.scanning, what: off.length ? [opening, "", ...off.map(name => `- ${name}: off.`)].join("\n") : null, unread: null, owner: !admin }];
}
