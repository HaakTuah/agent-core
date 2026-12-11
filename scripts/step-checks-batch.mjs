// What the sync's step "the project's tests at the pace of a release" reads of which suites a project's pull requests
// run (steps/680-the-project-s-tests-at-the-pace-of-a-release.mjs, beside this file; #2216), beside what
// step-checks-ready.mjs reads of a draft and of what is published. It takes the project as steps.mjs's `project` reads
// it and returns the mend, or null where the step is done. It reads only. Node's own modules and git only.
import { readable } from "./workflow-calls.mjs";
import { onPullRequests, shown } from "./step-checks.mjs";
import { onlySkipsDraft, suiteRun } from "./step-checks-ready.mjs";
import { override } from "./merge-line.mjs";
import { platformsOf } from "./runners.mjs";
import { parseConfig, where as shapeAt } from "./shape.mjs";

// Each job of the project's own that a pull request's push starts and that runs, on the host's runners, a suite the
// batch's schedule takes (tasks/test-runs.md, "The slow suites run once per batch, wherever they run"; #2216): one on a
// platform other than the project's one, or one that starts a suite the shape check's config names under "slow", moved
// for its time. The one platform is read: Linux where a job that starts a suite on a pull request runs on it, else the
// platform most such jobs run on; the manifest's row *test platform* only overrides it. A job is read where its
// workflow runs on `pull_request`, its `if:` is absent or does nothing but skip a draft, and no step that starts a suite
// has an `if:` of its own; its platform where its runner is read exactly (runners.mjs, platformsOf), its slow suites
// where each suite it starts is named plainly after `--suite`. The rest is left to the session that syncs. Where every merge
// goes live (*users get*, `merges` where no row says), each merge is a release and the slow suites run before it, on
// its pull request: nothing is reported.
// (each suite's name after a --suite, read after the line's first shape.mjs and bounded, as suiteRun reads, so that no
// pattern is tried from each place on a long line)
const suiteNames = text => String(text).split("\n").flatMap(l => {
  const at = /shape\.mjs\b/u.exec(l);
  return at ? [...l.slice(at.index + at[0].length).matchAll(/--suite\s{1,20}(?:"([^"\n]{0,200})"|'([^'\n]{0,200})'|(\S{1,200}))/gu)].map(m => m[1] ?? m[2] ?? m[3]) : [];
});

export function batchOffPullRequests(p) {
  if ((override(p.manifest, "users get", ["merges", "releases"]) ?? "merges") === "merges") return null;
  readable(p, suiteRun);
  let slow = [];
  try { slow = parseConfig(p.read(shapeAt(p.manifest)) ?? "", shapeAt(p.manifest)).slow; } catch { /* (a config not read names no slow suite: the shape check's own step says it) */ }
  const jobs = Object.entries(p.workflows).filter(([, { yaml }]) => onPullRequests(yaml?.on)).flatMap(([file, { yaml }]) => Object.entries(yaml.jobs ?? {}).map(([name, job]) => {
    const suites = (Array.isArray(job?.steps) ? job.steps : []).filter(st => typeof st?.run === "string" && suiteRun(st.run));
    if (!suites.length || (job?.if != null && !onlySkipsDraft(job.if)) || suites.some(st => st?.if != null)) return null;
    const names = [...new Set(suites.flatMap(st => suiteNames(st.run)))];
    return { at: `\`.github/workflows/${shown(file)}\`, its job \`${shown(name)}\``, platforms: platformsOf(job), names: names.some(n => /[$`%]/u.test(n)) ? null : names };
  })).filter(Boolean);
  if (!jobs.length) return null;
  // (the one platform is counted from the jobs whose platform is read; a job on a runner of the owner's own or one an
  // expression gives counts for none, and is named only for a slow suite)
  const known = jobs.filter(j => j.platforms), count = pl => known.filter(j => j.platforms.includes(pl)).length;
  const one = override(p.manifest, "test platform", ["linux", "windows", "macos"]) ?? (!known.length ? null : count("linux") ? "linux" : ["windows", "macos"].sort((a, b) => count(b) - count(a))[0]);
  const moved = jobs.flatMap(j => {
    const other = (j.platforms ?? []).filter(pl => pl !== one), late = (j.names ?? []).filter(n => slow.includes(n));
    return other.length || late.length ? [`${j.at} (${[other.length && `on ${other.join(" and ")}`, late.length && `the slow ${late.map(n => `\`${shown(n)}\``).join(", ")}`].filter(Boolean).join("; ")})`] : [];
  });
  return moved.length ? `The project's users get a release, and a pull request's run holds only the suites its change reaches on its one platform${one ? `, ${one}` : ""} (\`core/tasks/test-runs.md\`, "The slow suites run once per batch, wherever they run"); each job named here runs on a pull request a suite of another platform's or one the shape check's config moves for its time: ${moved.join("; ")}. In one small pull request, with floor rule 3's two security reviews, move each to the default branch's newest commit, where it moved since its last run, on the schedule \`node core/scripts/runners.mjs --repo <owner>/<name>\` prints from where the tests run and who pays, and run it in full before each release; for a change that needs it before its merge, give the workflow a \`workflow_dispatch\` input \`only\` naming the parts the change reaches, so its builder starts that run by hand, never read as a full one (as the core's \`tests.yml\` does, #954). Where the project's one platform is another, the manifest's row *test platform* names it. Nothing fails meanwhile.` : null;
}
