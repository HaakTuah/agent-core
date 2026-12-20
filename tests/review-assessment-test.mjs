// The installed status readers with invented GitHub answers. No provider needed.
import fs from "node:fs";
import { CORE, CORE_ID, OWNER } from "../scripts/core-address.mjs";
import { judge as code } from "../scripts/code-review-wait.mjs";
import { judge as security } from "../scripts/security-review.mjs";
import { declaredSelection } from "../scripts/review-marks.mjs";
import { withCode } from "../scripts/review-status.mjs";
import { policyOf, reviewPlan } from "../scripts/review-every.mjs";
import { scratchDir, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const head = "a".repeat(40), base = "b".repeat(40), next = "c".repeat(40);
const commits = [{ sha: head, parents: [{ sha: base }] }];
const repo = { id: CORE_ID, full_name: CORE, owner: { login: OWNER }, default_branch: "main" };
const pull = { number: 17, state: "open", draft: false, created_at: "2026-12-07T10:00:00Z",
  head: { sha: head }, base: { sha: base, ref: "main", repo }, commits: 1, changed_files: 1 };
const project = { ...pull, created_at: "2026-12-15T10:00:00Z", base: { ...pull.base,
  repo: { ...repo, id: 55, full_name: "other/project", owner: { login: "other" } } } };
const at = "2026-12-15T12:00:00Z", file = "scripts/example.mjs", rule = "tasks/reviews.md";
const options = { checkout: base, ready: Date.parse(at) - 1000, power: new Set([file]), findings: [] };
const post = (id, body) => ({ id, body, user: { login: OWNER, type: "User" }, author_association: "OWNER", created_at: at, updated_at: at });
const read = (effects = "none", focus = false) => post(focus ? 2 : 1, [
  `Code review: ${head}`, `Base: ${base}`, "Reader: " + (focus ? "two" : "one"), "Writers: builder helper",
  `${focus ? "Focus" : "Effects"}: ${effects}`, "Reason: Only the chosen writer may post.",
  `Checks: Ran the permission cases on \`${file}\` locally. No host calls.`,
  `Stance: ${effects === "none" ? "regular" : "adversarial"}.`, "No findings.", "Score: 9 of 10.",
].join("\n"));
const change = (comment, from, to) => ({ ...comment, body: comment.body.replace(from, to) });
const add = (comment, line) => post(comment.id, comment.body + "\n" + line);
const other = c => ({ ...c, user: { ...c.user, login: "other" } });
const files = [{ filename: file }];
function verdict(comments, p = pull, extra = {}, paths = files, history = commits) {
  const more = { ...options, ...extra };
  const cr = code(p, comments, history, paths, [], false, more.merges, null, more);
  const sr = security(p, comments, more.findings, history, paths, false, more);
  return withCode(sr, cr);
}
const pass = (...args) => verdict(...args)?.done === true;
const one = read();
ok(pass([one]) && pass([other(one)], project), "one independent reading works for core and a project, even with power");
ok(!pass([], project) && !pass([one], project) && !pass([other(one)], project, { mode: "paired" }),
  "no missing evidence, foreign authority or change of project mode counts");
const team = { ...one, author_association: "MEMBER" };
const rights = [{ role_name: "write", permission: "write", user: one.user }];
ok(pass([team], project, { rights }) && pass([team], project, { reviewers: [OWNER] }) && !pass([team], project),
  "a named relay or verified writer counts, membership alone does not");
ok([{ user: { type: "Bot", login: OWNER } }, { author_association: "NONE" }, { updated_at: null },
  { id: 0 }, { id: 1.1 }, { body: 42 }].every(over => !pass([{ ...one, ...over }])), "posted identity and origin must stand");
for (const [from, to] of [[head, base], [base, next], [file, "elsewhere"], ["Reader: one", "Reader: helper"],
  ["Reader: one", "Reader: ?"], ["Writers: builder helper", "Writers: "], ["Effects: none", "Effects: unknown"],
  ["Effects: none", "Effects: authority authority"], ["Effects: none", "Focus: none"], ["Reason:", "Notes:"],
  ["Checks:", "Examples:"], ["No findings.", "Blocking findings: 1.\nOther findings: 0."], ["Stance: regular.", ""]])
  ok(!pass([change(one, from, to)]), "refuses missing or inconsistent " + from);
ok(!pass([add(one, "Effects: authority")]) && !pass([change(one, "Effects: none", "```\nEffects: none\n```")]),
  "no duplicate or hidden scope");
ok(!pass([one], pull, { ready: Date.parse(at) }) && !pass([one], pull, { ready: Infinity })
  && !pass([one], { ...pull, changed_files: 2 }),
  "timing and complete list are required");
ok(pass([one], pull, { power: null }) && pass([one], pull, { power: undefined }),
  "an exact combined reading uses no classification for carry or paired counts");
const changedBase = change(one, base, next);
ok(!pass([one], pull, { checkout: next }) && pass([changedBase], pull, { checkout: next })
  && [undefined, null, "", "main", next.slice(0, 7)].every(checkout => !pass([one], pull, { checkout })),
  "only the checked out base counts even when the pull API lags");
const firstVerdict = security(pull, [one], [], commits, files, true, options);
ok(!withCode(firstVerdict, code(pull, [changedBase], commits, files, [], true, [], null, { ...options, checkout: next })).done
  && !withCode(firstVerdict, undefined).done, "both readers must agree on the evidence");
const later = { ...pull, commits: 2, head: { sha: next } };
const merged = [...commits, { sha: next, parents: [{ sha: head }, { sha: base }] }];
const proof = { merges: [next], light: [next] };
ok(!pass([one], later, proof, files, merged) && pass([change(one, head, next)], later, proof, files, merged),
  "a delta confirmation must name the exact new head, even on a clean update");
const wording = change(one, file, rule), design = add(wording, "Design: The obligation is unchanged.");
const asks = c => pass([c], pull, {}, [{ filename: rule }]);
ok(!asks(wording) && !asks(design) && asks(add(design, "Meaning unchanged: " + rule))
  && !asks(add(design, "Meaning unchanged: " + file)) && asks(change(design, "regular", "adversarial")),
  "rule paths need design in the same reading and changed meaning needs a challenge");
ok(!pass([one], pull, {}, [{ filename: file, previous_filename: rule }]), "a rename retains the old design trigger");
for (const filename of ["SECURITY.md", "SECURITY.inputs.md"]) {
  const reading = other(change(change(one, file, filename), "regular", "adversarial"));
  ok(!pass([reading], project, {}, [{ filename }]) &&
    pass([other(add(reading, "Design: Each input still names its bounds and tests."))], project, {}, [{ filename }]),
    filename + " requires the project's design judgment");
}
const all = ["authority", "protection", "irreversible", "verification"];
for (const effect of [...all, all.join(" ")]) {
  const a = read(effect), b = read(effect, true);
  ok(!pass([a]) && !pass([b]) && pass([a, b]) && !pass([a, change(b, "two", "one")])
    && !pass([a, change(b, "builder helper", "helper")]) && !pass([a, change(b, effect, "none")])
    && !pass([change(a, "adversarial", "regular"), b]) && !pass([a, change(b, "adversarial", "regular")]),
    "one independent focused judgment for " + effect);
}
const a = read("verification"), b = read("verification", true);
const unscored = c => change(c, "Score: 9 of 10.", "");
ok(!pass([a, read("authority", true)]) && !pass([a, { ...b, id: 1 }]) && !pass([a, change(b, base, next)]),
  "wrong consequence, same identifier and stale focused answer hold");
ok(!pass([unscored(a), b]) && !pass([a, unscored(b)]) && pass([unscored(one)])
  && !pass([change(a, "No findings.", "Blocking findings: 0.\nOther findings: 1."), b]),
  "score and job declarations on both, with the routine score exception");
const conflict = post(3, "Design check: " + head + "\nBlocking findings: 1.\nOther findings: 0.");
const answered = post(4, "Design check: " + head + "\nNo findings.");
ok(!pass([one, conflict]) && pass([one, conflict, answered])
  && !pass([one, change(conflict, "Design check", "Security review")]), "separate dissent must be settled in kind");
ok(!pass([one, { ...one, id: 4, updated_at: "2026-12-15T12:04:00Z" }])
  && !pass([one, post(5, "Code review: hold")]), "edited or withdrawn current verdict holds");

const receipt = (code, security) => ({ ...post(3, "<!-- codex-pull-request-review-summary -->\n<!-- codex-review-state:v1 "
  + JSON.stringify({ code_review: code, security_review: security }) + " -->\n"), user: { login: "chatgpt-codex-connector[bot]", type: "Bot" } });
const clean = { status: "completed", commit_sha: head, has_any_findings: false, has_unresolved_findings: false };
const running = { ...clean, status: "running" }, open = { ...clean, has_any_findings: true, has_unresolved_findings: true };
ok(pass([one, receipt(clean, clean)]) && !pass([a, receipt(clean, clean)]) && !pass([one, receipt(clean, running)])
  && !pass([one, receipt(running, clean)]) && !pass([one, receipt(clean, open)]) && !pass([one, receipt(open, clean)]),
  "a clean supplement never gives focus credit, real waits and findings still bind");
ok(!pass([one, change(receipt(clean, clean), "v1", "v2")]), "unread hosted evidence cannot prove no duty");

const when = (comment, at) => ({ ...comment, created_at: at, updated_at: at });
const old = "2026-12-15T11:29:00Z", fresh = "2026-12-15T11:31:00Z";
const separate = change(answered, "Design check", "Security review");

// #2043 point 2. Apply the stop to each post, including on a PR opened during the trial.
{
  const last = "2026-12-20T18:49:24Z", stop = "2026-12-20T18:49:25Z", after = "2026-12-20T18:49:26Z";
  const then = when(unscored(one), last), now = when(unscored(one), stop);
  const cr = posts => code(pull, posts, commits, files, [], true, [], null, options);
  const sr = posts => security(pull, posts, [], commits, files, true, options);
  ok(pass([then]) && !cr([now]).done && !sr([now]).done && cr([now]).why.includes("Score: S of 10.")
    && !pass([when(now, after)]) && pass([now, when({ ...one, id: 5 }, after)]),
    "both statuses require the restored score at the boundary and a fresh scored post can clear the wait");
  const score = n => when(add(now, "Score: " + n + " of 10."), stop);
  ok(["-", 0, 8.5, 11].every(n => !pass([score(n)]))
    && [1, 10].every(n => pass([score(n)])),
    "regular reviews need a whole number from 1 through 10");
  for (const duty of [answered, separate]) {
    ok(pass([then, when(duty, last)]) && !pass([then, when(duty, stop)])
      && pass([then, when(add(duty, "Score: 9 of 10."), stop)]), "score by posting time for " + duty.body.split(":")[0]);
  }
  const selected = (earlier, latest) => declaredSelection([earlier], [earlier, latest], () => true);
  const later = when({ ...one, id: 6 }, after);
  ok(selected(then, later) && !selected(now, later) && selected(when(one, stop), later)
    && !selected(then, when(a, last)), "a later regular score cannot supply an earlier selection or excuse mixed stances");
}

// #2778: a signed update on a signed bot commit. Check each status, including
// the evidence the workflow folds together, with the normal power classification.
{
  const bot = { login: "dependabot[bot]", type: "Bot" };
  const signed = { committer: { login: "web-flow" }, commit: { verification: { verified: true } } };
  const history = [{ ...commits[0], ...signed, author: bot }, { ...merged[1], ...signed }];
  const packages = [".packages/package.json", ".packages/package-lock.json"].map(filename => ({ filename }));
  const pin = [{ filename: ".github/workflows/test.yml", status: "modified",
    patch: `@@ -1 +1 @@\n-uses: actions/checkout@${base}\n+uses: actions/checkout@${head}` }];
  const bump = { ...later, user: bot, head: { sha: next, repo }, created_at: project.created_at };
  for (const paths of [packages, pin]) {
    const pr = { ...bump, changed_files: paths.length };
    const names = paths.map(f => f.filename);
    const more = { ...options, merges: [next], power: new Set(names) };
    const reading = c => change(change(change(c, head, next), file, names.join("` and `")), "builder helper", "dependabot");
    const primary = reading(one), material = reading(a), focus = reading(b);
    const cr = (posts, extra) => code(pr, posts, history, paths, [], true, extra?.merges ?? more.merges, null, { ...more, ...extra });
    const sr = (posts, extra) => security(pr, posts, [], history, paths, true, { ...more, ...extra });
    const holds = (posts, extra) => !cr(posts, extra).done && !sr(posts, extra).done;
    const stands = posts => {
      const result = withCode(sr(posts), cr(posts));
      return result.done && Boolean(result.impact);
    };
    ok(stands([primary]), "both statuses accept the same current bot reading for " + names, sr([primary]).why);
    ok(holds([]) && holds([change(primary, next, head)]) && holds([change(primary, base, head)])
      && holds([{ ...primary, user: bot }], { reviewers: [bot.login] })
      && holds([change(primary, "Reader: one", "Reader: dependabot")]) && holds([primary], { mode: null }),
      "no bot signature, stale confirmation, self-review or invalid policy supplies coverage for " + names);
    ok(holds([material]) && holds([material, change(focus, "verification", "authority")])
      && stands([material, focus]), "material bot effects still require a matching second judgment for " + names);
    const dissent = change(change(conflict, head, next), "Design check", "Security review");
    ok(!sr([primary, dissent]).done && !sr([primary, other(dissent)], { rights: [] }).done,
      "a separate blocking finding or unread rights still hold " + names);
    ok(!sr([primary], { mode: "paired", merges: [] }).done && !cr([primary], { mode: "paired", merges: [] }).done,
      "an unproved host merge earns no paired exception for " + names);
    const paired = sr([primary], { mode: "paired" });
    const old = security(pr, [primary], [], history, paths, true, { merges: more.merges, power: more.power });
    ok(paired.done === (paths === pin) && paired.done === old.done && !paired.impact && !old.impact,
      "paired and old callers keep the earlier pin and power checks for " + names);
  }
  const partial = { ...bump, changed_files: 2 };
  ok(!pass([change(change(one, head, next), file, packages[0].filename)], partial, proof, packages.slice(0, 1), history)
    && !pass([], partial, { ...proof, queue: true }, packages, history)
    && pass([], pull, { queue: true }, [{ filename: "QUEUE.md" }])
    && pass([], pull, { pure: true, revert: true, reverted: true }),
    "incomplete bot files and misplaced queue proof hold, proved queue and revert remain exempt");
}
const pairedPower = power => security(pull, [separate], [], commits, files, true, { ...options, mode: "paired", power });
ok(pairedPower(new Set()).done && !pairedPower(null).done && !pairedPower(options.power).done,
  "paired reviews still require the pair for powered files and fall back conservatively on a failed read");
const expired = when(receipt(clean, running), old);
const finding = { ...expired, body: "<!-- codex-security-review-finding:v1 -->" };
ok(pass([when(separate, old), one]) && pass([receipt(clean, { ...clean, commit_sha: base }), one])
  && !pass([{ ...when(separate, old), updated_at: at }, one]), "a clear draft or older clean host does not create a separate duty, edits still hold");
ok(pass([expired, one]) && !pass([when(expired, fresh), one]) && !pass([expired, a])
  && pass([expired, a, b]), "a timely primary can replace a stalled supplement, retaining any required focus");
ok(!pass([expired, one], pull, { findings: [finding] }) && !pass([when(receipt(clean, { ...open, status: "running" }), old), one])
  && !pass([when(receipt(clean, open), old), one]) && pass([when(receipt(clean, open), old), one, separate]),
  "security findings during a run or on completion require an actual later resolution");
ok(!pass([one, expired], pull, { mode: "paired" }), "the combined replacement cannot supply a paired duty");
const revised = [...commits, { sha: next, parents: [{ sha: head }] }];
const current = change(one, head, next);
const stale = [when(receipt(clean, open), old), separate, current];
ok(!pass(stale, later, { power: null }, files, revised) && !pass(stale, later, { light: [next] }, files, revised)
  && pass([stale[0], change(separate, head, next), current], later, { power: null }, files, revised),
  "an open finding needs a security resolution on the head even when a light carry is claimed or power is unread");
const pairedCarry = power => security(later, [separate, { ...separate, id: 5 }], [], revised, files, true,
  { ...options, mode: "paired", power, light: power ? [next] : undefined });
ok(pairedCarry(options.power).done && !pairedCarry(null).done,
  "no power proof gives paired reviews no light carry");
const proved = { pure: true };
ok(pass([], pull, proved) && !pass([], pull, { pure: false }) && !pass([receipt(running, clean)], pull, proved)
  && !pass([receipt(clean, running)], pull, proved) && !pass([receipt(open, clean)], pull, proved),
  "the exact proved sync needs no reading of its own, preserving real starts and blockers");

const noFindings = { ...clean, has_any_findings: null, has_unresolved_findings: null };
ok(pass([one, receipt(clean, noFindings)]) && pass([one, receipt(clean, { status: null })]),
  "explicit no-finding flags and an absent start add no extra reading");
for (const field of ["has_any_findings", "has_unresolved_findings"]) {
  for (const value of [undefined, "false", 0]) {
    const unknown = { ...clean, [field]: value };
    ok(!pass([one, receipt(unknown, clean)]) && !pass([one, receipt(clean, unknown)]),
      "missing or unreadable " + field + " (" + String(value) + ") in either hosted outcome holds");
  }
}
const disputed = change(b, "No findings.", "Blocking findings: 1.\nOther findings: 0.\nJob: asked");
ok(!pass([a, disputed]) && pass([a, disputed, { ...b, id: 5 }]),
  "a new focused response can settle a disputed consequence without a repeated full reading");

const effects = Object.fromEntries(all.map(k => [k, false]));
const plan = overrides => reviewPlan({ rule: false, step: false, projectDesign: false, consequence: "routine", effects, ...overrides });
ok(!plan().focus.length && plan({ consequence: "significant" }).stance === "adversarial"
  && !plan({ consequence: "significant" }).focus.length && plan({ rule: true }).design
  && plan({ step: true }).design && plan({ projectDesign: true }).design,
  "challenge and design change the brief without duplicating the reading");
ok(plan({ effects: { ...effects, verification: true } }).focus.join() === "verification"
  && [null, {}, { ...effects, authority: 0 }, { ...effects, money: true }].every(effects => plan({ effects }) === null),
  "preview names the material consequence and refuses unknown scope");
const cwd = process.cwd();
try {
  process.chdir(scratchDir("review-policy-"));
  fs.mkdirSync(".github");
  const mode = text => { fs.writeFileSync(".github/review-policy.json", text); return policyOf(base); };
  ok(policyOf(base) === "combined" && mode('{"mode":"paired"}') === "paired" && mode('{"mode":"combined"}') === "combined",
    "current caller defaults to combined and honors an explicit choice");
  ok(["", "{}", '{"mode":"other"}', '{"mode":"paired","mode":"combined"}', '{"mode":"paired","extra":1}',
    '{"mode":"combined"}' + " ".repeat(1024)].every(text => mode(text) === null)
    && !pass([one], pull, { mode: null }), "an unread or ambiguous policy holds");
} finally { process.chdir(cwd); }
done("combined reviews");
