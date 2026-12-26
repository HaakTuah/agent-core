// #3315. The look hands personal work to the owner, including on an existing issue.
// The host can decline an assignment silently. A notice is separate from the assignee list.
import { BOT, handoff, keepIssues, mine, text, toFolder } from "../scripts/look-keep.mjs";
import { dueIssue, handOverText, leaseText } from "../scripts/lease.mjs";
import { dueNow, TITLES } from "../scripts/look.mjs";
import { auditBody, TITLES as dose } from "../scripts/dose.mjs";
import { check, toMake } from "../scripts/labels.mjs";
import { tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const owner = "responsible", repo = "group/sample", carrier = "a session's run";
const ctx = { repo, owner, carrier, at: "2026-12-26T00:00:00Z", manifest: `| *owner's account* | \`${owner}\` |` };
const setting = { title: TITLES.settings, what: "Only the owner can change this setting.", owner: true };
const task = { title: TITLES.stale, what: "Update the packages." };
const existing = { number: 7, title: setting.title, state: "open", user: { login: BOT },
  body: text(setting.what, carrier), labels: ["queued", "by:look"], assignees: [{ login: "helper" }] };

function run({ findings = [setting], prior, removed = false, answer = "accept", labels = "accept", options, report = {} } = {}) {
  const lines = [], writes = [], created = [];
  const assigned = new Set(prior?.assignees.map(a => a.login));
  const issue = () => ({ number: 7, assignees: [...assigned].map(login => ({ login })) });
  const write = (method, route, data) => {
    if (route.endsWith("/issues/9")) return {};
    writes.push({ method, route, data });
    if (method === "PUT" && route.endsWith("/labels")) {
      if (labels === "refuse") throw new Error("private host reply");
      return (labels === "ignore" ? prior.labels : data.labels).map(name => ({ name }));
    }
    if (data.assignees?.length && answer === "refuse") throw new Error("assignment refused");
    if (route.endsWith("/issues")) {
      if (answer === "lost") throw new Error("issue write refused");
      created.push(data);
    }
    if (removed && method === "PATCH") assigned.delete(owner);
    if (data.assignees && answer === "accept") {
      if (!route.endsWith("/assignees")) assigned.clear();
      for (const login of data.assignees) assigned.add(login);
    }
    return issue();
  };
  keepIssues({ ...ctx, say: line => lines.push(line), ...options }, mine(prior ? [prior] : [], owner), { number: 9 }, findings, report, write);
  return { created, writes, issue: { ...created[0], ...issue() }, assigned: [...assigned].sort().join(), summary: lines.join("\n") };
}

const routine = run({ findings: [task], report: { reportTitle: "Monthly report", monthly: "Progress" } });
ok(routine.created.length === 2 && routine.created.every(i => i.labels.join() === "queued,by:look") &&
  !routine.writes.some(w => w.data.assignees?.length), "maintenance and monthly reports open queued and unassigned");

const notice = s => /notify|tell|brief/iu.test(s) && s.includes("#7");
const debt = { state: "in debt", read: 10, listed: 2, config: { baseline: "baseline.json" },
  baseline: { audited: { day: "2026-10-01", read: 10, listed: 2 } } };
const findings = dueNow(ctx, [() => ({ title: dose.audit, ...auditBody(debt, ctx.at, "core/") })]);
const audit = run({ findings });
ok(audit.created[0]?.labels.includes("needs-owner") && !audit.assigned && notice(audit.summary),
  "the owner still sees a debt warning without being assigned the auditor's work", audit.summary);
// A queued advisory can become personal. The job must leave a warning when the
// owner label is missing, even if the body or the assignment succeeded.
const lease = comments => dueNow(ctx, [c => dueIssue(c, () => ({
  issues: () => [{ number: 6, comments: comments.short ? 1001 : comments.length }],
  comments: () => comments,
  stopped: () => false,
}))]);
const queued = lease([
  { user: { login: owner }, created_at: "2026-12-25T18:00:00Z", body: leaseText({ session: "first", tool: "codex", builders: 0 }) },
  { user: { login: owner }, created_at: "2026-12-25T19:01:00Z", body: handOverText("next") },
]);
const unreadLease = lease(Object.assign([{ body: "remark", user: { login: "other" }, created_at: ctx.at }], { short: true }));
const wake = issue => {
  const lines = [];
  handoff({ job: false, say: line => lines.push(line) }, mine([issue], owner));
  return lines.join("\n");
};
for (const next of [findings, unreadLease]) {
  const prior = { ...existing, assignees: [], title: next[0].title, body: "Previous advisory" };
  for (const labels of ["refuse", "ignore", "accept"]) {
    const r = run({ findings: next, prior, labels, options: { job: true } });
    const warned = /::warning::.*owner.*#7/iu.test(r.summary);
    ok(r.writes[0]?.method === "PATCH" && r.writes[0].data.body.includes(next[0].what) &&
      r.writes.some(w => w.method === "PUT" && w.data.labels.includes("needs-owner")) &&
      r.assigned === (next === findings ? "" : owner) && notice(r.summary) &&
      (labels === "accept" ? !warned : warned && !/labelled needs-owner|private host reply/u.test(r.summary)),
      `${prior.title}: a job distinguishes what the host will ${labels} when a queued advisory needs the owner`, r.summary);
    if (labels === "accept") continue;
    const saved = { ...prior, body: r.writes[0].data.body, assignees: r.issue.assignees };
    const later = wake(saved);
    ok(later.includes("#7 " + prior.title) && /verify/iu.test(later) && !/lease \(#6|baseline|private host reply/iu.test(later) &&
      !wake({ ...saved, user: { login: "other" } }).includes("#7"),
      `after the host will ${labels} the owner label, the next session can verify ${prior.title} without exposing the body`, later);
    if (next === unreadLease && labels === "ignore") {
      const back = run({ findings: queued, prior: saved });
      ok(!wake({ ...saved, body: back.writes[0].data.body }).includes("#7") &&
        !wake({ ...saved, body: text(saved.body, carrier) }).includes("#7"), "a routine lease or quoted request clears the lead");
    }
  }
}
const ordinary = run({ findings: queued, prior: { ...existing, title: queued[0].title, assignees: [] }, options: { job: true } });
ok(queued[0].owner === false && queued[0].what.includes("next") && !ordinary.assigned && !/::warning::/u.test(ordinary.summary) && !notice(ordinary.summary) &&
  ordinary.writes.length === 1 && ordinary.writes[0].method === "PATCH", "a routine lease advisory stays queued", ordinary.summary);

const opened = run();
ok(opened.created.length === 1 && opened.created[0].labels.join() === "needs-owner,by:look" &&
  opened.assigned === owner && notice(opened.summary), "a personal setting goes to the project's owner with a separate notice", opened.summary);

// The next look reads both kinds of issue under the same state and sender.
for (const login of [owner, BOT]) {
  const options = { carrier: login === owner ? carrier : "GitHub's daily job" };
  const advisory = login === owner ? audit : run({ findings, options });
  const request = login === owner ? opened : run({ options });
  const refused = run({ options, answer: "refuse" });
  for (const { issue } of [advisory, request]) {
    const found = check({ owner, have: toMake([]), issues: [{ ...issue, user: { login }, created_at: ctx.at }] });
    ok(!found.length, `the next label check accepts ${issue.title} filed by ${login}`, JSON.stringify(found));
  }
  ok(!advisory.assigned && notice(advisory.summary) && request.assigned === owner && notice(request.summary) &&
    refused.writes.some(w => w.route.endsWith("/assignees")) && !refused.assigned && notice(refused.summary) &&
    /could not assign/iu.test(refused.summary), "the look still verifies personal assignments and reports a refusal", refused.summary);
}

for (const prior of [existing, { ...existing, body: "earlier" }, { ...existing, state: "closed" }]) {
  const r = run({ prior });
  ok(!r.created.length && r.writes.some(w => w.data.labels?.includes("needs-owner")) &&
    r.writes.some(w => w.method === "POST" && w.route.endsWith("/issues/7/assignees")) &&
    r.assigned === "helper,responsible" && notice(r.summary),
    "a label change alone, update or reopening adds the owner without replacing an existing contributor", r.summary);
}
for (const state of ["open", "closed"]) {
  const prior = { ...existing, state, body: "old", assignees: [...existing.assignees, { login: owner }] };
  const r = run({ prior, removed: true, answer: "ignore" });
  ok(r.writes.some(w => w.route.endsWith("/issues/7/assignees")) && r.assigned === "helper" &&
    /could not assign/iu.test(r.summary), `a newer ${state} issue response overrides the stale assignment`, r.summary);
}
const lost = run({ answer: "lost", options: { job: true } });
ok(!lost.created.length && /::warning::.*owner/iu.test(lost.summary), "a lost personal issue leaves a job warning for the next hand-off", lost.summary);
const waiting = { ...existing, labels: ["needs-owner", "by:look"] };
ok(run({ prior: waiting }).assigned === "helper,responsible", "a missing assignment is noticed even with no body or label change");
ok(!run({ prior: { ...waiting, assignees: [{ login: owner.toUpperCase() }] } }).writes.length,
  "the same responsibility on the next run needs no write");
for (const state of ["later", "on-hold"]) {
  const held = run({ prior: { ...existing, labels: [state, "by:look"] } });
  ok(!held.writes.length, `no automatic assignment over ${state}`);
  ok(notice(held.summary) && /held|hold|later/iu.test(held.summary), `a personal need still reaches the hand-off under ${state}`, held.summary);
}

const deferred = { ...existing, body: "held for review", labels: ["on-hold", "by:look"] };
for (const state of ["closed", "open"]) {
  const twin = { ...waiting, number: 8, state, assignees: [] };
  const changes = [], lines = [];
  keepIssues({ ...ctx, say: line => lines.push(line) }, mine([twin, deferred], owner), { number: 9 },
    [setting], {}, (method, route) => { if (!route.endsWith("/issues/9")) changes.push(route); });
  ok(!changes.length && notice(lines.join("\n")) && /hold|held/iu.test(lines.join("\n")),
    `a newer ${state} copy cannot close, overwrite or assign through a held personal claim`, changes.join());
}
for (const answer of ["refuse", "ignore"]) {
  const r = run({ answer });
  ok(r.created.length === 1 && r.created[0].labels.includes("needs-owner") && !r.assigned &&
    notice(r.summary) && /unassigned|not assigned|could not assign/iu.test(r.summary),
    `a host that will ${answer} assignment leaves the issue and an actionable notice`, r.summary);
}
for (const answer of ["refuse", "ignore"]) {
  const r = run({ prior: waiting, answer });
  ok(!r.created.length && r.assigned === "helper" && notice(r.summary) && /could not assign/iu.test(r.summary),
    `a host that will ${answer} the addition leaves the current claim and notice intact`, r.summary);
}
const personal = run({ options: { manifest: "", account: { login: "group", type: "User" } } });
ok(personal.assigned === "group" && notice(personal.summary), "the host can identify a personal repository holder");
const team = run({ options: { owner: "group", manifest: "", account: { login: "group", type: "Organization" } } });
ok(team.created.length === 1 && !team.assigned && notice(team.summary),
  "an organisation without a named person gets no guessed recipient", team.summary);
for (const options of [
  { manifest: "", account: { login: "different", type: "User" } },
  { manifest: "| *owner's account* | missing-ticks |", account: { login: "group", type: "User" } },
  { manifest: ctx.manifest + "\n" + ctx.manifest, account: { login: "group", type: "User" } },
  { manifest: "| *owner's account* | `group` |", account: { login: "group", type: "Organization" } },
  { manifest: "| *owner's account* | `group` |" },
]) {
  const r = run({ options });
  ok(!r.assigned && notice(r.summary) && /could not assign/iu.test(r.summary),
    "the look preserves the notice when a recipient is ambiguous or the repository holder is unverified", r.summary);
}
const files = [];
toFolder({ ...ctx, say: line => files.push(line) }, { why: "disabled" }, [setting, task], {});
ok(files.some(line => line.startsWith("State: needs-owner\nBy: look") && line.includes(setting.what) && !line.includes("agent takes alone")) &&
  files.some(line => line.startsWith("State: queued\nBy: look") && line.includes(task.what)),
  "the single file inbox keeps personal decisions distinct from agent work");
done("the look's assignments");
