// #2649. Only the core's weekly job reads providers. Pending review survives gaps and successors.
import { CORE } from "../scripts/core-address.mjs";
import { capabilities } from "../scripts/look.mjs";
import { BOT, mine, plan, recordBody, reopening, text } from "../scripts/look-keep.mjs";
import { tally } from "../scripts/scratch-core.mjs";
import { checkSources } from "./capability-sources.mjs";

const { ok, done } = tally();
await checkSources(ok);

const a = "a".repeat(64), b = "b".repeat(64), c = "c".repeat(64);
const sources = { codex: "https://example.org/updates", skydive: "https://example.org/access" };
const first = { codex: a, skydive: b };
const carrier = "GitHub's daily job";

// Each run starts from just the prior record and issues as GitHub would give them.
async function run(day, values, last = {}, issue = null, input = {}) {
  let loads = 0, reads = 0, report;
  const say = line => { report = line; };
  const ctx = { repo: CORE, manifest: null, job: true, at: `2027-01-${day}T04:17:00Z`, carrier, say, ...input };
  const load = async () => {
    loads++;
    return { sources, readSources: async () => {
      reads++;
      if (values instanceof Error) throw values;
      return values;
    } };
  };
  const [task] = await capabilities(ctx, mine(issue ? [issue] : [], "owner"), last, load);
  const next = task && { number: 10, user: { login: BOT }, state: "open", title: task.title, body: text(task.what, carrier) };
  return { body: recordBody(ctx), reads, loads, task, next, report };
}

const noSources = task => !task.what.includes("https://");
const start = await run("01", first);
ok(start.reads === 1 && noSources(start.task) && start.body.includes(a) && start.body.includes(b),
  "first successful readings set baselines only");
for (const other of [{ repo: "example/example" }, { manifest: "project" }]) {
  const away = await run("08", first, start, null, other);
  ok(!away.loads && !away.task && !away.body.includes(a), "outside the core the reader is never loaded");
}
const session = await run("08", {}, start, null, { job: false });
ok(!session.reads && session.body.includes(a), "a session carries the weekly record without moving the week");
const firstDone = { ...start.next, state: "closed" };
const early = await run("07", {}, start, firstDone);
ok(!early.task && !early.reads, "a closed access check is not requested again within the week");
const same = await run("08", first, early, firstDone, { at: "2027-01-08T04:16:59Z" });
ok(!early.reads && same.reads === 1 && noSources(same.task), "the seventh UTC day is due despite runner jitter, no repeated work");
ok(same.task.what.includes("Skydive") && same.task.what.includes("access gaps") &&
   same.task.unassigned && plan(same.next.body, firstDone) === "reopen",
  "the weekly access check remains visible without a publication or a new issue");
const partial = await run("08", { codex: c }, session);
ok(partial.report.includes("Unread: skydive") && partial.task.what.includes("No current reading for skydive") && partial.body.includes(b) && partial.task.what.includes(a) &&
   partial.task.what.includes(c) && !partial.task.what.includes(b) && partial.task.owner === false,
  "a partial run reports the gap, keeps prior evidence and queues only the changed source without an owner decision");
const retry = await run("09", {}, partial);
ok(!retry.reads && retry.next.body === partial.next.body && plan(retry.next.body, null) === "open",
  "a missed issue write recovers without another provider read");
const carried = await run("10", {}, retry, retry.next, { job: false });
ok(!carried.reads && !carried.task && carried.body.includes(c), "a session carries pending work without rewriting the issue");
const pending = await run("15", { codex: c }, carried, retry.next);
const failed = await run("22", new Error("untrusted"), pending, pending.next);
ok(plan(pending.next.body, retry.next) === "nothing" && failed.next.body.includes("No current reading for codex, skydive") &&
   failed.report.includes("Unread: codex, skydive") && !failed.body.includes("untrusted"),
  "unread and unchanged weeks cannot close, duplicate or discard pending work");
const closed = { ...partial.next, state: "closed", labels: ["needs-owner", "by:look"] };
const recovered = await run("15", { ...first, codex: c }, partial, closed);
ok(recovered.task.what.includes("[skydive]") && recovered.task.what.includes("readable after a gap") &&
   !recovered.task.what.includes("[codex]") && plan(recovered.next.body, closed) === "reopen" &&
   reopening(closed, recovered.next.body, recovered.task.owner).labels.includes("queued"),
  "same digest on recovery revisits only the gap, reusing the issue after acknowledgment");
const changed = await run("22", { codex: c, skydive: a }, recovered, recovered.next);
const stale = await run("23", {}, changed, { ...recovered.next, state: "closed" });
ok(changed.next.body.includes(a) && changed.next.body.includes(b) && stale.next.body.includes(a) && stale.next.body.includes(b),
  "closing a stale revision does not lose the latest change or the start of its interval");
const settled = await run("29", { codex: c, skydive: a }, stale, { ...stale.next, state: "closed" });
ok(noSources(settled.task) && settled.reads === 1, "after closing the matching finding, no identical repeat");
const unavailable = await run("01", { codex: a });
const available = await run("08", first, unavailable);
ok(available.task.what.includes("no earlier reading") && available.task.what.includes("autonomous operation") &&
   available.task.what.includes("authority") && available.task.what.includes("access gaps") &&
   available.task.what.includes("human understanding"), "a newly readable source prompts judgment, never automatic credit");

for (const bad of [null, {}, "x".repeat(65537), "Capabilities: 2027-02-30", "Capabilities: 2099-12-01",
  "Capabilities: 2027-01-01\nSource ../../extra 2027-01-01 " + a + "\nSource codex 2027-01-01 <script>"]) {
  const safe = await run("08", { codex: [a], skydive: b }, { body: bad });
  ok(safe.reads === 1 && noSources(safe.task) && !safe.body.includes(a) && !safe.body.includes("<script>") &&
     !safe.body.includes("../"), "unknown or invalid records and malformed or unsolicited values cannot supply evidence");
}
done("weekly provider comparisons");
