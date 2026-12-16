// The scheduled look's readers of what the host and the registries say (look.mjs): the checks failed on the default
// branch's newest commit (#542), the late review findings (review-marks.mjs; #551) and the packages gone stale
// (held.mjs). Split from look.mjs along what each part reads.

import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { ghApi, pagesOf } from "./labels.mjs";
import { lateBody, lateOf, pullOf, repliersOf } from "./review-marks.mjs";
import { codexFind } from "./review-record.mjs";
import { writersOf } from "./review-writers.mjs";
import { plain, TITLES } from "./look-kinds.mjs";
import { parseBounded } from "./guards.mjs";
import { CORE } from "./core-address.mjs";
import { sinceIncluding } from "./moment.mjs";
import { OWN, CUT_JOB } from "./releases.mjs";
import { guardProcess } from "./revision.mjs";
guardProcess();

// How far back a late finding is read (tasks/reviews.md, "A late review is still read": the last week), the most pull
// requests whose merge is read for it in one run, and the most pages of the week's review comments read for it.
export const LATE_DAYS = 7, LATE_PULLS = 30, LATE_PAGES = 50;

// The conclusions of a check run that count as failed on the default branch's newest commit, as merge-line.mjs's `held`
// reads them: any that is not a pass. A newer merge cancels only a run still waiting (tasks/test-runs.md, "The default
// branch is tested at its newest commit"), which belongs to an older commit, so a run cancelled on the newest one was
// cut short by hand or by its time: that commit is left untested, and the look asks for a run again (#817).
export const FAILED = ["failure", "timed_out", "startup_failure", "action_required", "cancelled"];

// The red issue's body, from the latest check runs of the default branch's newest commit (GitHub's "latest" filter, so
// a job run again and passed counts as passed): each that failed, its name as data and its address where it is
// GitHub's own; null where none failed.
// The cut of a run in `aside` (cutsOf, below) is left out: GitHub Actions' own job named CUT_JOB, its address that
// run's whole.
export function redBody(runs, branch, aside = []) {
  const ofRun = id => new RegExp(`^https://github\\.com/[\\w.-]+/[\\w.-]+/actions/runs/${id}/job/\\d+$`, "u");
  const ofAside = r => r?.name === CUT_JOB && r?.app?.slug === "github-actions" && aside.some(id => ofRun(id).test(String(r?.html_url ?? "")));
  const red = runs.filter(r => r?.status === "completed" && FAILED.includes(r.conclusion) && !ofAside(r));
  if (!red.length) return null;
  const sha = String(red[0].head_sha ?? "");
  const at = /^[0-9a-f]{40}$/u.test(sha) ? `, \`${sha.slice(0, 7)}\`` : "";
  const link = r => (/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/(?:actions\/runs\/\d+\/job\/\d+|runs\/\d+)$/u.test(String(r.html_url ?? "")) ? ` (${r.html_url})` : "");
  return [`Checks failed on the newest commit of \`${plain(branch).replace(/`/g, "'")}\`${at} (\`core/scripts/look.mjs\`). Each has an owner, who reads its mend and runs it again once where the mend says so, as \`core/tasks/test-runs.md\`, "A check that fails on the default branch has an owner", says. One that failed only on a platform the pull requests do not test on, its suites there run on a schedule alone, holds no merge but every release and everything published, save in a project that still publishes on each merge and save a check that guards against harm (floor rule 14): it is filed as a bug at once, or added to the one that stands, and fixed in a lane of its own ahead of the other bugs. Which others hold merges, \`core/tasks/hosts.md\` says. This closes once none of that branch's newest commit has failed.`,
    "", ...red.map(r => `- \`${plain(r.name).replace(/`/g, "'")}\`: ${r.conclusion}${link(r)}.`)].join("\n");
}

// In the core alone, the ids of the runs of its release workflow on `sha`, whose cut (releases.mjs, CUT_JOB) is no
// check of the commit, so a cut refused never reads as a red default branch, its own run saying the mend and the daily
// run trying it again; their other jobs, the Windows test among them, are counted as any check is (#2355). None where
// they cannot be read: each cut is then counted too.
export function cutsOf(repo, sha, ask = ghApi) {
  if (String(repo).toLowerCase() !== CORE.toLowerCase() || !/^[0-9a-f]{40}$/u.test(String(sha))) return [];
  try {
    const runs = parseBounded(ask(`repos/${repo}/actions/workflows/${OWN.split("/").at(-1)}/runs?head_sha=${sha}&per_page=100`)).workflow_runs;
    return Array.isArray(runs) ? runs.map(r => r?.id).filter(Number.isSafeInteger) : [];
  } catch { return []; }
}

// The checks failed on the default branch's newest commit, through `add`, or why they could not be read.
export function redFinding(repo, add) {
  try {
    const branch = JSON.parse(ghApi(`repos/${repo}`)).default_branch;
    if (typeof branch !== "string" || !branch) throw new Error("no default branch");
    const runs = pagesOf(`repos/${repo}/commits/${encodeURIComponent(branch)}/check-runs`, (...a) => JSON.stringify(parseBounded(ghApi(...a)).check_runs ?? []));
    add(TITLES.red, redBody(runs, branch, cutsOf(repo, runs[0]?.head_sha)));
  } catch {
    add(TITLES.red, null, `the default branch's checks could not be read: the token here may not read them. A project's daily job reads them where it calls the core's \`look.yml\` with \`checks: read\`, as \`core/setup/template/workflows/look.yml.tmpl\` has it`);
  }
}

// The packages the project holds that have gone stale (held.mjs's --issue): its body, null where none has, or unread
// where they could not be looked up.
export function staleFinding(run = () => spawnSync(process.execPath, [fileURLToPath(new URL("./held.mjs", import.meta.url)), "--issue"], { encoding: "utf8", timeout: 180000, maxBuffer: 1 << 24 })) {
  const r = run();
  if (r.status === 0) return { title: TITLES.stale, what: r.stdout.trim() || null, unread: null };
  return { title: TITLES.stale, what: null, unread: "the packages the project holds could not be looked up in their registries this time" };
}

// The late findings, through `add` (review-marks.mjs; #551): Codex's findings of the last LATE_DAYS days made after
// their pull request merged with no reply, or why they could not be read; `gh` in ghApi's form. Only pull requests
// with a finding of Codex's from the window are looked up, newest first. Anything past LATE_PULLS or LATE_PAGES is
// reported as unread: with nothing found, the issue is left as it stands. The comments are read newest first, so a
// reply, always newer than its finding, is read before it past the cap. The rights of at most LATE_PULLS accounts that
// replied are read; a reply of any other counts as none, and that too is said.
export function lateFinding(repo, add, at, gh = ghApi) {
  try {
    const first = Date.parse(at) - LATE_DAYS * 86400000;
    const since = new Date(first).toISOString().replace(/\.\d{3}Z$/, "Z");
    let pages = 0;
    const inline = pagesOf(`repos/${repo}/pulls/comments?sort=created&direction=desc&since=${sinceIncluding(first)}`, route => (++pages > LATE_PAGES ? "[]" : gh(route)));
    const findings = inline.filter(c => String(c?.created_at ?? "") >= since && codexFind(c));
    const all = [...new Set(findings.map(pullOf).filter(Number.isInteger))].sort((a, b) => b - a);
    const merged = new Map(all.slice(0, LATE_PULLS).map(n => [n, parseBounded(gh(`repos/${repo}/pulls/${n}`)).merged_at ?? null]).filter(([, m]) => typeof m === "string"));
    const left = [pages > LATE_PAGES && `the review comments past the first ${LATE_PAGES * 100} of the week`, all.length > LATE_PULLS && `Codex's findings on ${all.length - LATE_PULLS} older pull requests`].filter(Boolean);
    // a reply answers a finding only where the host says its author may write: a right not read, or past LATE_PULLS
    // accounts, counts as none, so its finding stays listed, and is said
    const repliers = repliersOf(inline, findings), rights = [], unknown = repliers.slice(LATE_PULLS);
    for (const login of repliers.slice(0, LATE_PULLS)) { try { rights.push(JSON.parse(gh(`repos/${repo}/collaborators/${login}/permission`))); } catch { unknown.push(login); } }
    if (unknown.length) left.push(`the rights of ${unknown.length} account${unknown.length === 1 ? "" : "s"} that replied, whose replies are counted as none`);
    const body = lateBody(lateOf(inline, merged, since, writersOf(rights)));
    if (left.length === 0) return add(TITLES.late, body);
    if (body === null) return add(TITLES.late, null, `${left.join(" and ")} could not be read this run`);
    add(TITLES.late, `${body}\n\nNot read this run: ${left.join("; ")}.`);
  } catch {
    add(TITLES.late, null, "the review comments could not be read: the token here may not read pull requests");
  }
}
