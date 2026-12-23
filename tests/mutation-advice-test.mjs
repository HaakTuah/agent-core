// A Git warning is no basis for choosing a mutation tool or declaring setup done (#2965).
import fs from "node:fs";
import path from "node:path";
import { root as core, scratchRepositories, tally } from "../scripts/scratch-core.mjs";
import { lineOf, named, NO_TESTS } from "../scripts/mutation-tools.mjs";
import { strengthNamed } from "../scripts/step-checks-tests.mjs";
import { doneLeads, notDone, STEPS } from "../scripts/steps.mjs";

const { ok, done } = tally();
const { fresh, git, env, run, tmp } = scratchRepositories("tool-advice-");
const dir = fresh("project"), manifest = "core-manifest.md";
const put = (f, text) => fs.writeFileSync(path.join(dir, f), text);
const tool = path.join(core, "scripts/mutation-tools.mjs");
const advise = () => run(dir, tool);
const steps = STEPS.filter(s => [named, strengthNamed].includes(s.check));
const original = lineOf({ none: NO_TESTS });
const privateMend = text => /git.*Mend: .*rerun/iu.test(text) && ![tmp, core, "private-", "\n    at "].some(t => text.includes(t));
const unknown = r => r.status === 0 && /^Not read/mu.test(r.out) && privateMend(r.out) && !/The list gives|Read:|no tests/iu.test(r.out);
put(manifest, original);
put("app.js", "export {};");
fs.mkdirSync(path.join(dir, "checks"));
const configure = test => put("checks/shape.json", JSON.stringify({ code: ["."], tests: [test], baseline: "baseline.json" }));
configure("test.js");
const empty = advise();
ok(empty.status === 0 && empty.out.includes(NO_TESTS), "a complete empty test list still gives the default");
put("test.js", "import './app.js';");
const suggested = (r = advise()) => r.status === 0 && /The list gives: .*Stryker/u.test(r.out);
ok(suggested(), "an untracked test counts");

// Git itself emits a diagnostic even on a successful listing. The starter's existing core folder
// prevents installation even if an earlier check regresses.
const starter = fresh("starter");
fs.mkdirSync(path.join(starter, "core"));
env.GIT_TRACE = "private-warning";
ok(unknown(advise()), "a warning from the initial listing gives private advice and no row");
const init = run(starter, path.join(core, "scripts/init.mjs"), "--owner", "sample", "--private");
ok(init.status === 1 && privateMend(init.out) && !fs.existsSync(path.join(starter, manifest)), "the starter refuses before rendering a default");
delete env.GIT_TRACE;
const read = f => f === "checks/shape.json" ? fs.readFileSync(path.join(dir, f), "utf8") : null;
const p = { root: dir, read, manifest: original }, trace = process.env.GIT_TRACE;
function refused(read) {
  try { read(); } catch (e) { return privateMend(e.message); }
  return false;
}
try {
  process.env.GIT_TRACE = "private-warning";
  ok(steps.length === 2 && refused(() => notDone(dir, steps)) && refused(() => doneLeads(dir, steps)), "an uncertain inventory cannot establish any step verdict");
  ok(refused(() => named(p)), "a warning after entry prevents a recommendation");
  ok(refused(() => strengthNamed(p)), "a warning after entry leaves the default row unverified");
  const own = { ...p, manifest: lineOf({ none: "no tests yet worth measuring, a prototype" }) };
  ok(named(own) === null && strengthNamed(own) === null, "an owner's similar reason needs no file list");
  ok(named({ ...p, manifest: "| *mutation tool* | `node own.js {lines} {report}` |" }) === null, "a project's own command needs no recommendation");
  const kit = lineOf({ command: "node core/scripts/stryker.mjs", tool: "Stryker" });
  ok(refused(() => named({ ...p, manifest: kit })), "the kit's command still requires the list");
} finally {
  if (trace === undefined) delete process.env.GIT_TRACE;
  else process.env.GIT_TRACE = trace;
}
configure(":(private-magic)test.js");
const missed = notDone(dir, steps);
ok(unknown(advise()), "a failing configured list is private advice");
ok(missed.length === 2 && missed.every(m => m.unread && privateMend(m.mend)) && !doneLeads(dir, steps).length,
  "a failing configured list leaves both checks unread");
configure("test.js");
ok(suggested(), "recovery restores the CLI recommendation");
const recovered = notDone(dir, steps);
ok(recovered.length === 1 && !recovered[0].unread && recovered[0].mend.includes("Stryker") && strengthNamed(p) === null,
  "recovery restores the recommendation while the workflow step counts only tracked files");
git(dir, "add", "test.js");
ok(strengthNamed(p)?.includes("has tests now") && fs.readFileSync(path.join(dir, manifest), "utf8") === original && !fs.existsSync(path.join(dir, "checks/mutation")),
  "a tracked test displaces the generated default without writing anything");
done("mutation tool advice");
