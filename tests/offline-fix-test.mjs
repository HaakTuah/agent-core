// #2965. What a delegated builder and an independent reader actually get from the
// trusted checkout, including missing proof, a changed operation and recovery.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { guide } from "../core-changes/offline-fix.mjs";
import { removeScratch, root, scratchRepositories } from "../scripts/scratch-core.mjs";

const { tmp, git, run, fresh } = scratchRepositories("offline-fix-");
try {
  const dir = fresh("base");
  const at = file => path.join(dir, file);
  const source = file => fs.readFileSync(at(file), "utf8");
  const change = (...args) => git(dir, ...args);
  const commit = () => {
    change("add", "-A");
    change("commit", "-qm", "fixture");
    return change("rev-parse", "HEAD");
  };
  for (const part of ["AGENTS.md", "SECURITY.md", "floor", "roles", "tasks", "tools", "core-changes"])
    fs.cpSync(path.join(root, part), at(part), { recursive: true });
  const code = "scripts/reader.mjs", test = "tests/reader-test.mjs", other = "tests/reader-other-test.mjs";
  fs.mkdirSync(at("scripts"));
  fs.mkdirSync(at("tests"));
  for (const file of [code, test, other]) fs.writeFileSync(at(file), "// local\n");
  const base = commit();
  const main = "refs/remotes/origin/main";
  change("update-ref", main, base);
  const builder = ["builder", "offline", base, base, code, test];
  const cli = args => run(dir, path.join(root, "core-changes/offline-fix.mjs"), ...args);
  const rejected = (args, mend) => {
    const { status, out } = cli(args);
    assert.equal(status, 1, out);
    assert.match(out, mend);
    assert.match(out, /return to AGENTS.md and scripts\/reading.mjs/i);
    assert.doesNotMatch(out, /private|case contents/);
  };
  const read = (args, ...files) => guide(dir, [...args, ...files.flatMap(f => ["--read", f])]);
  const plan = guide(dir, builder);
  assert.match(plan, /Start: .*AGENTS.md.*floor\/security.md.*roles\/builder.md.*tools\/codex.md/);
  assert.match(plan, /Task: .*tasks\/bugs.md.*tasks\/code-shape.md.*floor\/topics\/licences.md/);
  assert.equal(read(builder, "floor/security.md"), source("floor/security.md"));
  assert.match(read(builder, "AGENTS.md"), /quick check/);
  assert.match(read(builder, "roles/shared/work-flow.md"), /Next:/);
  assert.match(read(builder, "tasks/reviews.md"), /SELECT_BASE/);
  assert.match(read(builder, "tasks/bugs.md"), /a neighbour on each side/);
  const restored = read(builder, "tools/codex.md");
  assert.match(restored, /unknown unless independently observed/);
  assert.equal(read(builder, "tools/codex.md", "tools/codex.md"), restored);
  assert.doesNotMatch(restored, /git ls-remote|# The floor/);
  rejected(builder.slice(0, -1), /existing local/);
  rejected(["builder", "restore", ...builder.slice(2)], /before possible network use/i);
  rejected([...builder, ".github/workflows/tests.yml"], /existing local/);
  rejected([...builder, "scripts/reading.mjs"], /own dependencies/);
  rejected([...builder, "scripts/guards.mjs"], /own dependencies/);
  rejected([...builder, "--read", "../private"], /listed file/);
  rejected([...builder, "--check"], /regression test/);

  fs.appendFileSync(at(code), "// fix\n");
  rejected(builder, /clean checkout/);
  fs.appendFileSync(at(test), "// case contents  \n");
  rejected([...builder, "--check"], /git diff --check .*tests\/reader-test.mjs:2/);
  fs.writeFileSync(at(test), "// case\n");
  assert.deepEqual(cli([...builder, "--check"]), { status: 0, out: "" });
  assert.equal(read(builder, "tools/codex.md"), restored);
  fs.appendFileSync(at(other), "// another case\n");
  rejected([...builder, "--check"], /Unassigned/);
  assert.equal(guide(dir, [...builder, other, "--check"]), "");
  const head = commit();
  fs.appendFileSync(at("AGENTS.md"), "\nchanged instructions\n");
  const wider = commit();
  change("switch", "--detach", base);
  const reviewer = ["reviewer", "offline", base, head];
  const review = guide(dir, reviewer);
  assert.match(read(reviewer, "AGENTS.md"), /Every file here is protected/);
  assert.match(read(reviewer, "AGENTS.md"), /This repository uses direct reviews/);
  assert.match(review, /Start: .*review-guidelines.md.*SECURITY.md/);
  for (const f of ["SECURITY.md", "roles/shared/review-guidelines.md", "floor/threat-model.md",
    ...fs.readdirSync(at("floor/topics")).filter(f => f.endsWith(".md")).map(f => "floor/topics/" + f)])
    assert.equal(read(reviewer, f), source(f));
  const verdict = read(reviewer, "tasks/reviews.md");
  assert.match(verdict, /wrong result could admit harm/);
  assert.match(verdict, /independence, scope, access and evidence/);
  assert.match(verdict, /Score: S of 10/);
  rejected([...reviewer, code], /without hand-picked paths/);
  rejected(["reviewer", "offline", base, wider], /existing local/);
  rejected(["reviewer", "offline", head, head], /assigned origin/);
  rejected(["reviewer", "offline", base, "0".repeat(40)], /Git access/);

  fs.appendFileSync(at("tasks/tests.md"), "\nNew test requirement.\n");
  rejected([...reviewer, "--read", "tasks/tests.md"], /clean main/);
  rejected([...builder, "--read", "tasks/tests.md"], /Unassigned/);
  const revised = commit();
  change("update-ref", main, revised);
  const current = ["builder", "offline", revised, revised, code, test];
  assert.equal(read(current, "tasks/tests.md"), source("tasks/tests.md"));
  change("rm", "tasks/bugs.md");
  const missing = commit();
  change("update-ref", main, missing);
  rejected(["builder", "offline", missing, missing, code, test], /missing guidance/);
  console.log("ok   offline fix, alternatives, feedback, recovery, independent review and scope changes");
} finally { removeScratch(tmp); }
