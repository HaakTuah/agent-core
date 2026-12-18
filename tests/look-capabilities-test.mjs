// #2649. Only the core's weekly job reads providers. Pending review survives gaps and successors.
import { CORE } from "../scripts/core-address.mjs";
import { capabilities } from "../scripts/look.mjs";
import { BOT, keepIssues, mine, plan } from "../scripts/look-keep.mjs";
import { tally } from "../scripts/scratch-core.mjs";
import { readSources, sources as official } from "../core-changes/capability-sources.mjs";

const { ok, done } = tally();

// Only digests of bounded, recognized publication formats can supply a comparison.
{
  const feed = '<rss version="2.0"><channel><item><title>New work</title></item></channel></rss>';
  const samples = {
    codex: feed, kiro: feed, claude: "# Changelog\n\n## 3\n\n- New", antigravity: "# Changelog\n\n## App\n\n- New",
    models: "# Models\n\n## Families", chrome: "# Use Claude Code with Chrome\n\n## Capabilities",
    remote: "# Remote Agents\n\n## Permissions\nAsk",
    persistent: "# Long-running work\n\n## Modes", skydive: "# Skydive\n\n## Access",
    copilot: JSON.stringify({ tag_name: "v1", body: "First" }),
  };
  let safe = true;
  const read = overrides => readSources(async (url, options) => {
    const name = Object.keys(official).find(k => official[k] === url);
    safe &&= name && url.startsWith("https://") && options.signal instanceof AbortSignal &&
      options.redirect === "error" && options.credentials === "omit" && !options.headers;
    return new Response(({ ...samples, ...overrides })[name]);
  });
  const a = await read({});
  const remote = await read({ remote: samples.remote.replace("Ask", "Deny") });
  ok(remote.remote !== a.remote && remote.antigravity === a.antigravity, "a remote permission change can precede a changelog entry");
  const unknown = await read({ codex: feed.replace("2.0", "3.0"), kiro: feed.replace(' version="2.0"', "") });
  ok(!unknown.codex && !unknown.kiro && unknown.models === a.models, "unknown or absent RSS versions give no reading");
  const declared = '<?xml version="1.0" encoding="UTF-8"?>\n' + feed.replace('"><channel>', '" xmlns:atom="http://www.w3.org/2005/Atom"><channel>');
  ok((await read({ codex: declared })).codex === a.codex, "the declaration and feed namespace leave item evidence unchanged");
  ok(safe && Object.keys(a).length === Object.keys(official).length && Object.values(a).every(s => /^[a-f0-9]{64}$/.test(s)),
    "each fixed anonymous source supplies only a digest");
  const b = await read({ skydive: samples.skydive + "\nSupported", copilot: '{"tag_name":"v1","body":"First","count":5}',
    kiro: feed.replace("<item>", "<lastBuildDate>today</lastBuildDate><item>") });
  ok(a.skydive !== b.skydive && a.copilot === b.copilot && a.kiro === b.kiro,
    "access wording matters, download counters and feed build dates do not");
  const c = await read({ skydive: "<html>Sign in</html>", remote: "# Remote Agents", models: " ", kiro: feed.slice(0, -10),
    chrome: "# Use Claude Code with Chrome\n" + "x".repeat(1024 * 1024), copilot: "{}", persistent: new Uint8Array([255]) });
  ok(Object.keys(c).sort().join() === "antigravity,claude,codex", "unread, truncated, excessive and invalid inputs leave unrelated evidence intact");
  ok(!Object.keys(await readSources(async () => new Response(feed, { status: 403 }))).length &&
    !Object.keys(await readSources(async () => { throw new Error("unavailable"); })).length,
    "a denied or interrupted read supplies no digest");
}

const a = "a".repeat(64), b = "b".repeat(64), c = "c".repeat(64);
const sources = { codex: "https://example.org/updates", skydive: "https://example.org/access" };
const first = { codex: a, skydive: b };
const carrier = "GitHub's daily job";

// Reconstruct every run from just the host's answers. Hold writes to interleave two runs.
async function run(day, values, issue = null, input = {}) {
  let loads = 0, reads = 0;
  const log = [], say = line => log.push(line);
  const ctx = { repo: CORE, manifest: null, job: true, at: `2027-01-${day}T04:17:00Z`, carrier, say, ...input };
  const load = async () => {
    loads++;
    return { sources, readSources: async () => {
      reads++;
      if (values instanceof Error) throw values;
      return values;
    } };
  };
  const kept = mine(issue ? [issue] : [], "owner");
  const tasks = await capabilities(ctx, kept, load);
  const publish = (current = issue, refuse = 0) => {
    let next = current, daily, writes = 0, attempts = 0;
    keepIssues(ctx, kept, { number: 11 }, tasks, {}, (method, route, patch) => {
      const number = method === "POST" ? 10 : Number(route.split("/").at(-1));
      if (number === 10) attempts++;
      if (refuse === number) throw new Error(`refused #${number}`);
      if (number === 11) daily = patch.body;
      else {
        writes++;
        const opened = { number, user: { login: BOT }, state: "open" };
        next = { ...(method === "POST" ? opened : next), ...patch };
      }
      return { number };
    });
    return { next, daily, writes, attempts, report: log.join("\n") };
  };
  return { reads, loads, task: tasks[0], publish };
}

const close = issue => ({ ...issue, state: "closed" });
const shown = issue => issue.body.split("<!--")[0];
const noSources = task => !task.what.includes("https://");
const initial = await run("01", first);
const { next: start, daily } = initial.publish();
{
  const short = start.body.replace(/\nskydive [^\n]+/u, "").replace("codex 2027", "antigravity 2027");
  const upgrade = body => capabilities({ repo: CORE, manifest: null, job: true, at: "2027-01-08T04:17:00Z", say() {} },
    mine([close({ ...start, body })], "owner"), async () => ({
      sources: { antigravity: official.antigravity, remote: official.remote },
      readSources: async () => ({ antigravity: c, remote: b }),
    }));
  const tasks = await upgrade(short.replace("With remote agents\n", ""));
  ok(!(await upgrade(short)).length, "a truncated current record cannot be mistaken for a previous set of sources");
  ok(tasks[0]?.what.includes(a) && tasks[0].what.includes(c) && tasks[0].what.includes(b)
    && tasks[0].what.includes("no earlier reading"), "a new remote source preserves earlier comparisons and identifies its first reading");
}
ok(initial.reads === 1 && noSources(initial.task) && start.body.includes(a) && start.body.includes(b) &&
   !daily.includes(a) && !start.assignees.length, "first successes set baselines only, saved with the unassigned review");
const refusedStart = initial.publish(null, 10);
ok(refusedStart.attempts === 1 && !refusedStart.next && refusedStart.report.includes("refused #10"),
  "the unassigned review reports a refused creation without a second POST");
for (const other of [{ repo: "example/example" }, { manifest: "project" }]) {
  const away = await run("08", first, start, other);
  ok(!away.loads && !away.task && !away.publish().writes, "outside the core the reader is never loaded");
}
const origin = CORE.toLowerCase();
const session = await run("08", {}, start, { repo: origin, job: false, now: true });
ok(!session.reads && !session.task && session.publish().next.body === start.body,
  "a session with a differently cased origin keeps the review without advancing or rewriting the week");
const early = await run("07", {}, close(start));
ok(!early.task && !early.reads, "a closed access check is not requested again within the week");
const same = await run("08", first, close(start), { repo: origin, at: "2027-01-08T04:16:59Z" });
ok(same.reads === 1 && noSources(same.task), "a differently cased origin is due on the seventh UTC day despite runner jitter");
ok(same.task.what.includes("Skydive") && same.task.what.includes("access gaps") &&
   same.task.unassigned && plan(same.publish().next.body, close(start)) === "reopen",
  "the weekly access check remains visible without a publication or a new issue");
ok(same.task.what.includes("tools-offer.mjs --gaps"), "an unchanged week still points to dated limits and unfinished offers");
const partialRun = await run("08", { codex: c }, close(start));
const { next: partial, report } = partialRun.publish();
ok(report.includes("Unread: skydive") && report.includes("RSS 2.0") && shown(partial).includes("No current reading for skydive") &&
   partial.body.includes(b) && shown(partial).includes(a) && shown(partial).includes(c) &&
   !shown(partial).includes(b) && partialRun.task.owner === false,
  "a partial run reports the gap, keeps prior evidence and queues only the changed source without an owner decision");
const carried = await run("10", {}, partial, { job: false });
ok(!carried.reads && !carried.task && carried.publish().next.body === partial.body,
  "a session carries pending work without rewriting the issue");
const pending = (await run("15", { codex: c }, partial)).publish().next;
const failed = (await run("22", new Error("untrusted"), pending)).publish();
ok(shown(pending) === shown(partial) && shown(failed.next) === shown(partial) &&
   failed.report.includes("Unread: codex, skydive") && !failed.next.body.includes("untrusted"),
  "unread and unchanged weeks cannot close, duplicate or discard pending work");
const gaps = (await run("23", {}, close(failed.next))).publish().next;
ok(shown(gaps).includes("No current reading for codex, skydive") && !shown(gaps).includes("[codex]"),
  "the next access check reports gaps without repeating the reviewed change");
const closed = { ...close(partial), labels: ["needs-owner", "by:look"] };
const recovered = (await run("15", { ...first, codex: c }, closed)).publish().next;
ok(shown(recovered).includes("[skydive]") && shown(recovered).includes("readable after a gap") &&
   !shown(recovered).includes("[codex]") && plan(recovered.body, closed) === "reopen" && recovered.labels.includes("queued"),
  "same digest on recovery revisits only the gap, reusing the issue after acknowledgment");

// A state-only close can land just before or just after the job patches the issue by number.
for (const prior of [start, recovered]) {
  const job = await run("22", { codex: c, skydive: a }, prior);
  for (const concurrent of [job.publish(close(prior)).next, close(job.publish().next)]) {
    const successor = await run("23", {}, concurrent), { next } = successor.publish();
    ok(concurrent.state === "closed" && shown(concurrent) === shown(prior) && !successor.reads &&
       next.state === "open" && shown(next).includes(a) && shown(next).includes(b) && shown(next).includes("[skydive]"),
      "closing on either side of a patch acknowledges only what was visible, reopening with the new interval");
    const settled = await run("29", { codex: c, skydive: a }, close(next));
    ok(noSources(settled.task) && settled.reads === 1, "after closing the matching finding, no identical repeat");
  }
}

// The weekly state travels with the review. Neither half of a failed daily run nor a stale
// session can leave the next job comparing against an older week than the published issue.
const published = partialRun.publish(undefined, 11);
const stale = session.publish(published.next);
const retry = await run("09", first, stale.next), retried = retry.publish();
ok(published.report.includes("refused #11") && published.writes === 1 && !stale.writes &&
   !stale.daily.includes(a) && !retry.reads && !retried.writes && retried.next.body === partial.body,
  "a missed daily record write followed by a stale session preserves a transient change without a repeat read");
const refused = partialRun.publish(undefined, 10);
const again = await run("09", { codex: c }, refused.next);
ok(refused.report.includes("refused #10") && refused.daily && refused.next.body === start.body &&
   again.reads === 1 && shown(again.publish().next).includes(c),
  "a refused review write leaves its prior evidence and due date intact despite a successful daily record");
const reverted = (await run("15", first, stale.next)).publish().next;
const after = (await run("16", {}, close(reverted))).publish().next;
ok(shown(reverted) === shown(partial) && shown(after).includes(c) && shown(after).includes(a),
  "a return to the baseline remains reviewable separately from the first change");
const waiting = (await run("08", { ...first, codex: c }, start)).publish().next;
const back = (await run("15", first, waiting)).publish().next;
const transient = (await run("16", {}, close(back))).publish().next;
ok(shown(transient).includes("2027-01-08") && shown(transient).includes(c) && shown(transient).includes(a),
  "a change and reversal while the initial access check stands keep the first changed digest too");

const unavailable = (await run("01", { codex: a })).publish().next;
const available = await run("08", first, close(unavailable));
ok(available.task.what.includes("no earlier reading") && available.task.what.includes("autonomous operation") &&
   available.task.what.includes("authority") && available.task.what.includes("access gaps") &&
   available.task.what.includes("human understanding"), "a newly readable source prompts judgment, never automatic credit");

for (const body of [null, {}, "x".repeat(65537), start.body.replaceAll("2027-01-01", "2027-02-30"),
  start.body.replaceAll("2027-01-01", "2099-12-01"), start.body.replace("codex", "../../extra"),
  start.body.replace(a, "<script>"), partial.body.replace("[codex]", "unrelated"), back.body.replace(c, "invalid")]) {
  const safe = await run("22", first, { ...close(start), body }), result = safe.publish();
  ok(!safe.reads && !safe.task && !result.writes && result.report.includes("Restore"),
    "malformed or inconsistent review records are left intact for recovery without trusting or relaying their text");
}
const wrong = (await run("01", { codex: [a], skydive: b, extra: "<script>" })).publish().next;
ok(!wrong.body.includes(a) && !wrong.body.includes("<script>") && !wrong.body.includes("../"),
  "malformed or unsolicited readings cannot supply evidence");
done("weekly provider comparisons");
