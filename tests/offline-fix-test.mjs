// #2965. What a delegated builder and an independent reader actually get from the
// trusted checkout, including missing proof, a changed operation and recovery.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import * as trial from "../core-changes/offline-fix.mjs";
import { removeScratch, root, scratchRepositories } from "../scripts/scratch-core.mjs";

// #2697. Security reviewers read these nine topics. Delegated contributor
// work has its own trigger, covered by contribution-reading-test.mjs.
const reviewTopics = ["accounts", "dependencies", "input", "licences", "protected-files",
  "reviews", "weaknesses", "what-ships", "workflows"].map(name => "floor/topics/" + name + ".md");
const contributions = "floor/topics/contributions.md";
const topics = fs.readdirSync(path.join(root, "floor/topics"))
  .filter(f => f.endsWith(".md")).map(f => "floor/topics/" + f);
assert.deepEqual(topics.sort(), [...reviewTopics, contributions].sort(), "Restore missing topics or classify new ones");

// Source versions reviewed for excerpts. A new version must be delivered in full.
const excerptSources = {
  "tasks/code-shape.md": "3161527125a61fc0ba891f1e0b9313cd2f53a600213ec85e5a0431f896de2630",
  "AGENTS.md": "f99360925cad1cda2e3763d2df8e703c5047f08fb8680b79849cde4fc38a99ac",
  "tasks/cleaning.md": "7398d2c9787a276490779fe5c28a77ca24c499c28ce46935ba080de8ffd9303a",
  "tasks/tests.md": "546f0e1151a4bb78ad9ae8940d48db39d4549cd9bb814008ed1e408b032ec734",
  "core-changes/projects.md": "22fcc7d8cedaee346626fb56a463db0f854a4bd07b1e4dc0d5cdec2785902f74",
  "tasks/reviews.md": "3d0a658b2f0a017934cc8da2c233bcd4550ec04241261dd17e543cf9e8c1b580",
};
const { guide } = trial;
const { tmp, env, git, run, fresh } = scratchRepositories("offline-fix-");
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
  const code = "scripts/licence-commands.mjs", test = "tests/licence-fetch-test.mjs", other = "tests/licence-scan-test.mjs";
  const shape = ["scripts/shape-config.mjs", "tests/shape-config-test.mjs"];
  const size = ["scripts/reading-size.mjs", "tests/reading-size-reports-test.mjs"];
  const markup = "scripts/private&lt;tag.mjs", long = "scripts/" + "a".repeat(117) + ".mjs";
  const many = Array.from({ length: 30 }, (_, i) => "tests/private-" + i + "-test.mjs");
  fs.mkdirSync(at("scripts"));
  fs.mkdirSync(at("tests"));
  for (const file of [code, test, other, ...shape, ...size, markup, long, ...many]) fs.writeFileSync(at(file), "// local\n");
  const marks = ".github/sizes.json", answer = { mark: 12, why: "private" };
  fs.mkdirSync(at(".github"));
  fs.writeFileSync(at(marks), JSON.stringify({ split: 10, past: {
    [many[2]]: answer, [many[3]]: answer, [many[4]]: 12, [many[5]]: 12, [many[6]]: { mark: 12, why: "!" },
  } }));
  fs.writeFileSync(at(many[0]), "// ééé\r\n"); // 10 counted bytes
  [11, 15, 16, 12, 13, 12].forEach((n, i) => fs.writeFileSync(at(many[i + 1]), "// " + "x".repeat(n - 4) + "\n"));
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
    assert.match(out, /full files before acting/);
    assert.doesNotMatch(out, /retry.*or return/i);
    assert.doesNotMatch(out, /private|case contents/);
  };
  const warned = args => {
    // Have Git itself warn on stderr while still returning the normal listing and exit code.
    const previous = env.GIT_TRACE;
    env.GIT_TRACE = "private";
    try { rejected(args, /^Stop the trial\. Git status .*incomplete.*\r?\n$/); }
    finally {
      if (previous === undefined) delete env.GIT_TRACE;
      else env.GIT_TRACE = previous;
    }
  };
  const read = (args, ...files) => guide(dir, [...args, ...files.flatMap(f => ["--read", f])]);
  const reviewed = file => createHash("sha256").update(source(file)).digest("hex") === excerptSources[file];
  const checkPassages = (args, file, needed, omitted) => {
    const whole = source(file);
    const output = read(args, file);
    if (!reviewed(file)) {
      assert.equal(output, whole, `${args[0]} reads all of changed ${file}`);
      return;
    }
    const words = text => text.trim().replace(/\s+/g, " ");
    const delivered = words(output);
    const sections = whole.split(/(?=^(?:\d+\. |[ \t]*- \*\*))/m).map(words);
    for (const heading of needed) {
      const passage = sections.find(section => section.split("**")[1]?.startsWith(heading));
      const label = `${args[0]} reading ${file} needs “${heading}”`;
      assert.ok(passage && delivered.includes(passage), label + " in full");
      assert.equal(delivered.split("**" + heading).length - 1, 1, label + " once");
    }
    for (const heading of omitted)
      assert.ok(!delivered.includes("**" + heading), `${args[0]} reading ${file} omits “${heading}”`);
  };
  const projects = "core-changes/projects.md", tests = "tasks/tests.md";
  const checkDesign = (args, plan) => {
    const file = "tasks/code-shape.md";
    const whole = source(file), actual = read(args, file);
    if (!reviewed(file)) return assert.equal(actual, whole);
    // Compare source lines independently of the reader's markers. The plan already
    // gave the opening. Only the first builder of a new project needs lines 199–204.
    const lines = whole.split("\n");
    assert.ok(plan.split("\n").includes(lines.slice(2, 7).join(" ")), args[0] + " needs the complete design trigger");
    const expected = [...lines.slice(10, 198), "", ...lines.slice(204)].join("\n");
    assert.ok(actual === expected, args[0] + " needs all applicable design guidance once");
  };
  const proof = "Proof is sized to what a thing costs others";
  const pointers = new Map([
    [tests, 'When adding or reviewing a new safeguard, apply "' + proof + '"\nin `tasks/rules.md` where taken.'],
    [projects, 'For new safeguards apply "' + proof + '" in `tasks/rules.md`.'],
  ]);
  const safeguards = (args, plan) => {
    const required = plan.match(/^Task: ([^|\n]+)/m)[1].split(" ");
    for (const [file, pointer] of pointers) {
      assert.ok(required.includes(file));
      const text = read(args, file);
      if (reviewed(file)) assert.equal(text.split(pointer).length - 1, 1, args[0] + " needs the pointer in " + file);
      else assert.equal(text, source(file));
    }
    assert.doesNotMatch(plan, /tasks\/rules\.md/);
    assert.match(plan.split("\n")[0], /listed.*directly.*trusted base/i);
  };
  // A stepped change needs the project's own rules for release and issue closure.
  const projectSettings = args => {
    const entry = "AGENTS.md";
    const delivered = read(args, entry, entry);
    const whole = source(entry);
    if (!reviewed(entry)) return assert.equal(delivered, whole);
    assert.ok(!delivered.includes("Each `QUEUE.md` line is a task."),
      args[0] + " received unrelated queue instructions in the project settings");
    const settings = whole.split("\n\n").find(part => part.startsWith("The slots here:"));
    assert.ok(settings && delivered.split(settings).length === 2, args[0] + " needs every setting in full once");
    const lines = whole.split("\n");
    for (const slot of ["progress file", "milestone", "releasable main", "hard work",
      "owner's account", "design-checked PRs", "review reference"]) {
      const line = lines.find(line => line.includes("*" + slot + "*:"));
      assert.ok(line, slot);
      assert.equal(delivered.split(line).length - 1, 1, args[0] + " needs the project setting once at start: " + slot);
    }
  };
  const inbox = "roles/shared/inbox.md";
  const sizes = (args, plan) => {
    const sized = guide(dir, [...args, "--bytes"]);
    assert.match(sized, /UTF-8 bytes.*one.*between.*tokens unknown/i);
    const paths = [...sized.matchAll(/([\w./-]+\.md) \((\d+)\)/g)];
    const expected = plan.match(/^(?:Start|Task): .+|--read [\w./-]+\.md/gm).join(" ").match(/[\w./-]+\.md/g);
    assert.deepEqual(paths.map(([, file]) => file), expected);
    for (const [, file, bytes] of paths)
      assert.equal(Number(bytes), Buffer.byteLength(read(args, file)), args[0] + " bytes for " + file);
    assert.equal(sized.slice(sized.indexOf("\n") + 1).replace(/(\.md) \(\d+\)/g, "$1"), plan);
  };
  const firstRead = (args, plan) => {
    sizes(args, plan);
    checkDesign(args, plan);
    const instruction = plan.split("\n")[0];
    assert.match(instruction, /append --read FILE.*original command/i);
    assert.match(instruction, /all arguments/i);
    assert.match(instruction, /missing from context/);
    assert.ok(![base, args[3], code, test].some(value => plan.includes(value)));
    const start = plan.match(/^Start: (.+)$/m)[1].split(" ");
    assert.deepEqual(start.filter(file => file === "AGENTS.md"), ["AGENTS.md"]);
    projectSettings(args);
    assert.deepEqual(start.filter(file => file === inbox), args[0] === "builder" ? [inbox] : []);
    const task = plan.match(/^Task: (.+)$/m)[1].split(" ");
    assert.deepEqual(start.filter(file => task.includes(file)), [], "Keep even conditional task files out of Start");
    assert.ok(![...start, ...task].includes(contributions));
    assert.throws(() => read(args, contributions), /listed file/);
    const required = task.includes("|") ? task.slice(0, task.indexOf("|")) : task;
    const delivered = read(args, ...required);
    for (const [file, lead] of [
      ["tasks/reviews.md", "4. **The design check:"],
      ["tasks/tests.md", "- **A test that reaches the network"],
    ]) {
      assert.ok(required.includes(file), file + " belongs in the initial task reading");
      const whole = source(file);
      const passage = whole.split(/(?=^(?:\d+\.|-) \*\*)/m).find(part => part.startsWith(lead));
      assert.ok(passage, lead);
      const copies = args[0] === "reviewer" || delivered.includes(whole) ? 1 : 0;
      assert.equal(delivered.split(passage).length - 1, copies, lead);
    }
    // A combined read can hide a missing passage or give a whole file without failing.
    const reviewing = args[0] === "reviewer";
    const networkTest = "A test that reaches the network";
    checkPassages(args, "tasks/tests.md", [
      "A pull request runs the tests", "A test is seen to fail first", "A test keeps its place",
      "A test that fails for no reason", "Tests are asked only where they can run", ...(reviewing ? [networkTest] : []),
    ], [
      "A time mark measures", "A test that guards only what a release brings", "A long measurement runs outside",
      ...(reviewing ? [] : [networkTest]),
    ]);
    checkPassages(args, projects, ["Nothing locks a project", "A writer of the core", "A check that fails says"],
      ["One process takes", "The host is read", "A release says"]);
    safeguards(args, plan);
    assert.ok(source("tasks/rules.md").includes("**" + proof + "**"));
    assert.ok(!delivered.includes(source("tasks/rules.md")));
    const localRun = "The session's own run comes first", designCheck = "The design check:";
    const description = ["Each PR has the headings", "An exemption leaves a mark"];
    const host = ["Review in the background", "Auto-merge goes on as a pull request is marked ready"];
    if (reviewing) {
      checkPassages(args, "tasks/reviews.md", [
        "The revision's reviewer and the second", "A fix of a weakness is read for its root",
        "What a posted review declares", designCheck, "It goes down the lines", "It asks whether the approach was known",
        "The fallback reviewer's brief", ...description,
      ], ["A review already running is waited for", "When a PR passes", localRun, ...host]);
    } else {
      checkPassages(args, "tasks/reviews.md", [localRun], [
        designCheck, "Readiness starts verification", ...host, ...description,
      ]);
    }
    if (reviewed("tasks/reviews.md")) assert.doesNotMatch(delivered, /Turn auto-merge off before a push/);
    // The guide and floor are already in context. Request just two missing readings together.
    assert.deepEqual(cli([...args, "--read", "AGENTS.md", "--read", "tasks/bugs.md"]),
      { status: 0, out: read(args, "AGENTS.md") + "\n" + source("tasks/bugs.md") });
    return new Set([...start, ...required]);
  };
  rejected(builder, /assigned task branch/);
  change("switch", "-c", "repair");
  warned(builder);
  const plan = guide(dir, builder);
  firstRead(builder, plan);
  assert.ok(read(builder, inbox, inbox) === source(inbox),
    "Give the builder the whole inbox once, including who can accept an outside issue and how long an order lasts");
  const instructions = read(builder, tests, projects);
  const cleaning = "tasks/cleaning.md";
  const listed = /^(Start|Task): .*tasks\/cleaning/m;
  const fullCleaning = (args, initial) => {
    assert.match(initial, /^Task: [^|\n]*tasks\/cleaning\.md\b/m);
    assert.ok(!initial.includes("--read " + cleaning));
    assert.equal(read(args, cleaning), source(cleaning));
  };
  if (reviewed(cleaning)) {
    const advice = initial => {
      assert.doesNotMatch(initial, listed);
      const before = initial.split("\n").find(line => line.includes("--read " + cleaning));
      assert.ok(before, "Builder needs the size question before editing");
      assert.deepEqual(initial.split("\n").slice(5), [before, ""]); // after both triggers
      for (const part of [/before editing/i, /bytes.*path order/i, /growth.*exceed/i,
        /who.*read less/i, /audit/i, /splits/i, /doubt/i, /whole/i]) assert.match(before, part);
      assert.doesNotMatch(before, /file-size|sizes\.json|split-mark|unanswered|private/);
      return before;
    };
    const clean = advice(plan);
    assert.match(clean, /path order\): 1, 1\./);
    assert.doesNotMatch(clean, /due|answered/);
    const mixed = advice(guide(dir, [...builder, ...many.slice(0, 7)]));
    assert.match(mixed, /path order\): 1, 1, 0, due, answered, due, answered, due, due\./);
    assert.match(mixed, /current bytes\/mark: #5 15\/12, #7 12\/12 \(mark alone\)/i);
    assert.match(mixed, /--read tasks\/cleaning.*where due/i);
    assert.match(mixed, /answered.*growth.*new reader/i);
  } else fullCleaning(builder, plan);
  checkPassages(builder, cleaning, ["Size asks"], ["The state of a codebase", "How cleaning is done", "The audit's reader"]);
  rejected(["--read", "AGENTS.md"], /Only assigned offline/);
  assert.match(plan, /Start: .*AGENTS.md.*floor\/security.md.*roles\/builder.md.*tools\/codex.md/);
  assert.match(plan, /Task: .*tasks\/bugs.md.*tasks\/code-shape.md.*floor\/topics\/licences.md/);
  const design = "tasks/code-shape.md", licence = "floor/topics/licences.md";
  const report = [...builder.slice(0, 4), ...size];
  // Only the verified report brief rules out both decisions. Paths alone never do.
  const reportPlan = guide(dir, report);
  const also = " | Read now unless explicitly excluded: ";
  const [now, conditional] = reportPlan.split(also);
  assert.equal(conditional?.split("\n")[0], design + " " + licence);
  assert.ok(plan.includes(also + design + " " + licence));
  assert.match(conditional, /system is designed.*ported or rewritten.*\b50 lines\b/);
  assert.match(conditional, /adds or updates a package.*security review/);
  const narrow = read(report, ...now.split("Task: ")[1].split(" "));
  assert.match(narrow, /a neighbour on each side/);
  assert.doesNotMatch(narrow, /Never worse\.\*\*|Licences: free to use/);
  assert.match(read(report, "roles/shared/how-to-work.md"), /Seek reuse first/);
  // The same paths can need the search before work. Only delivery is observable here.
  const guidance = read(report, design);
  assert.match(guidance, /Never worse\.\*\*/);
  const search = guidance.replace(/\s+/g, " ").split(". ").find(line => /\b50 lines\b/i.test(line) && /registry/i.test(line));
  assert.match(search, /\bbefore (?:writing|starting to write)\b/i);
  assert.match(search, /search [^.]*\bweb\b/i);
  assert.match(guidance, /Looked for:/);
  assert.equal(read(report, licence), source(licence));
  assert.equal(read(builder, design, licence), read(report, design, licence));
  assert.equal(read(builder, "floor/security.md"), source("floor/security.md"));
  assert.match(read(builder, "AGENTS.md"), /quick check/);
  assert.equal(read(builder, "floor/topics/weaknesses.md"), source("floor/topics/weaknesses.md"));
  const local = read(builder, "roles/shared/work-flow.md", "tools/other-builders.md", "tasks/github-calls.md");
  assert.match(local, /Next:/);
  assert.match(local, /each task on a branch of its own/);
  assert.match(local, /One plain command per Git or host change/);
  assert.doesNotMatch(local, /Push after every commit|you open if none/);
  const assignment = read(builder, "core-changes/offline-fix.md").replace(/\s+/g, " ");
  assert.match(assignment, /only the assigner[\s\S]*push at once, open or update/);
  const estimate = assignment.split(". ").find(line => /assigner/i.test(line) && /builder/i.test(line));
  for (const part of [/fix/i, /test/i, /caller/i, /before (?:work|starting)/i]) assert.match(estimate, part);
  const trigger = assignment.split(". ").find(line => line.includes(design));
  assert.match(trigger, /\b50 lines\b/);
  assert.match(trigger, /unclear|uncertain|unsure/i);
  assert.match(trigger, /\b(?:now|immediately|at once|before work)\b/i);
  assert.match(trigger, /search/i);
  assert.match(assignment, /Stop for reassignment before scope, paths, revisions or assumptions change/);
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
  rejected([...builder, "scripts/file-size.mjs"], /own dependencies/);
  rejected([...builder, "scripts/split-mark.mjs"], /own dependencies/);
  rejected([...builder, "--read", "../private"], /listed file/);
  rejected([...builder, "--bytes", "--read", "AGENTS.md"], /--bytes.*plan/);
  rejected([...builder, "--bytes", "--check"], /--bytes.*plan/);
  rejected([...builder, "--check"], /regression test/);

  // The index can show which files are staged, never whether the test failed.
  const check = [...builder, "--check"];
  fs.appendFileSync(at(test), "// case contents\n");
  change("add", test);
  const pending = cli(check);
  assert.equal(pending.status, 1);
  assert.doesNotMatch(pending.out, /stop the trial|full files|AGENTS\.md|case contents/i);
  assert.ok(assignment.includes("Only tests staged") && pending.out.startsWith("Only tests staged"));
  assert.match(pending.out, /do not commit|cannot commit|not ready to commit/i);
  assert.match(pending.out, /test.*fail/i);
  assert.match(pending.out, /fix.*--check/i);
  // Compare real staged paths with an earlier status, without racing Git.
  const indexAfter = (...paths) => trial.checkIndex(change, [code, test, other], base, paths.map(file => "M  " + file));
  assert.deepEqual(indexAfter(test), [test]);
  assert.throws(() => indexAfter(test, other), /staged paths disagree/);
  assert.throws(() => indexAfter(other), /staged paths disagree/);
  assert.equal(read(builder, "tools/codex.md"), restored);
  assert.equal(read(builder, tests, projects), instructions);
  warned(check);
  rejected([...check, "scripts/reading.mjs"], /own dependencies/);
  rejected([...builder.slice(0, -1), "--check"], /Unassigned/);
  fs.appendFileSync(at(test), "// private  \n");
  rejected(check, /Stage all/);
  change("add", test);
  rejected(check, /whitespace.*tests\/licence-fetch-test.mjs:3/);
  fs.writeFileSync(at(test), "// case contents\n");
  fs.appendFileSync(at(code), "// fix\n");
  change("add", code, test);
  assert.deepEqual(cli(check), { status: 0, out: "" });
  change("restore", "--staged", "--worktree", code, test);

  // Set the executable bit through Git even where the filesystem ignores it.
  for (const [modeOnly, edited] of [[code, test], [test, code]]) {
    fs.appendFileSync(at(edited), "// private\n");
    change("add", edited);
    change("add", "--chmod=+x", modeOnly);
    change("restore", "--worktree", modeOnly);
    rejected(check, /stage.*content.*mode/i);
    fs.appendFileSync(at(modeOnly), "// case contents\n");
    change("add", "--chmod=+x", modeOnly);
    assert.deepEqual(cli(check), { status: 0, out: "" });
    change("restore", "--staged", "--worktree", code, test);
  }
  fs.appendFileSync(at(code), "// fix\n");
  rejected(builder, /clean checkout/);
  change("add", code);
  rejected([...builder, "--check"], /regression test/);
  fs.appendFileSync(at(test), "// case contents  \n");
  rejected([...builder, "--check"], /Stage all/);
  change("add", test);
  rejected([...builder, "--check"], /git diff --cached --check .*tests\/licence-fetch-test.mjs:2/);
  fs.writeFileSync(at(test), "// private" + " ".repeat(1 << 20) + "\n");
  change("add", test);
  rejected([...builder, "--check"], /output limits|whitespace/);
  fs.writeFileSync(at(test), "// case\n");
  rejected([...builder, "--check"], /Stage all/);
  change("add", test);
  fs.appendFileSync(at(code), "// private  \n");
  change("add", code);
  fs.writeFileSync(at(code), "// fix\n");
  fs.writeFileSync(at(test), "// local\n");
  change("add", test);
  fs.writeFileSync(at(test), "// case\n");
  rejected([...builder, "--check"], /Stage all/);
  change("add", code, test);
  const staged = change("ls-files", "--stage");
  warned([...builder, "--read", "tools/codex.md"]);
  warned([...builder, "--check"]);
  assert.equal(change("ls-files", "--stage"), staged);
  assert.deepEqual(cli([...builder, "--check"]), { status: 0, out: "" });
  const raw = change("diff", "--cached", "--raw", "--no-abbrev", "-z", "--no-renames", base, "--");
  const rows = [code, test].map(file => "M  " + file);
  for (const bad of [raw.slice(0, -1), raw.replace(test, code), raw.replace(/^:100/, ":bad"), raw + "private",
    raw.replace(" M\0", " T\0"), raw.replace(/[a-f0-9]{40}/, "0".repeat(40))])
    assert.throws(() => trial.checkIndex(() => bad, [code, test], base, rows), /staged paths disagree/);
  change("add", "--chmod=+x", other);
  change("restore", "--worktree", other);
  rejected(check, /Unassigned/);
  assert.equal(guide(dir, [...builder, other, "--check"]), "");
  change("restore", "--staged", "--worktree", other);
  assert.equal(read(builder, "tools/codex.md"), restored);
  fs.appendFileSync(at(other), "// another case\n");
  rejected([...builder, "--check"], /Unassigned/);
  change("add", other);
  assert.equal(guide(dir, [...builder, other, "--check"]), "");
  const head = commit();
  fs.appendFileSync(at("AGENTS.md"), "\nchanged instructions\n");
  const wider = commit();
  change("switch", "--detach", base);
  rejected(builder, /assigned task branch/);
  const reviewer = ["reviewer", "offline", base, head];
  warned(reviewer);
  warned([...reviewer, "--read", "tools/codex.md"]);
  const review = guide(dir, reviewer);
  const initialReview = firstRead(reviewer, review);
  assert.ok(!review.includes(inbox));
  assert.throws(() => read(reviewer, inbox), /listed file/);
  assert.ok(!review.includes("--read " + cleaning));
  assert.doesNotMatch(review, listed);
  assert.deepEqual(review.split("\n").slice(4), [""]); // after the design trigger
  assert.match(read(reviewer, "AGENTS.md"), /Every file here is protected/);
  assert.match(read(reviewer, "AGENTS.md"), /This repository uses direct reviews/);
  assert.match(review, /Start: .*review-guidelines.md.*SECURITY.md/);
  for (const f of ["SECURITY.md", "roles/shared/review-guidelines.md", "floor/security.md", "floor/threat-model.md",
    ...reviewTopics]) {
    assert.ok(initialReview.has(f), "Reviewer needs " + f + " before work");
    assert.equal(read(reviewer, f), source(f));
  }
  const verdict = read(reviewer, "tasks/reviews.md");
  assert.match(verdict, /wrong result could admit harm/);
  assert.match(verdict, /independence, scope, access and evidence/);
  assert.match(verdict, /Score: S of 10/);
  rejected([...reviewer, code], /without hand-picked paths/);
  rejected(["reviewer", "offline", base, wider], /existing local/);
  rejected(["reviewer", "offline", base, wider, "--bytes"], /existing local/);
  rejected(["reviewer", "offline", head, head], /assigned origin/);
  rejected(["reviewer", "offline", base, "0".repeat(40)], /Git access/);
  rejected(["reviewer", "offline", base, base], /existing local/);

  change("switch", "-c", "config");
  assert.deepEqual(cli(builder), { status: 0, out: plan });
  rejected(["builder", "offline", base, head, code, test], /Start the builder at base/);
  const config = [...builder.slice(0, 4), ...shape];
  const roundTrip = args => assert.match(read(args, "core-changes/projects.md"), /round trip in the same pull request/);
  roundTrip(config);
  for (const f of shape) fs.appendFileSync(at(f), "// change\n");
  const changed = commit();
  change("switch", "-c", "report", base);
  roundTrip(["reviewer", "offline", base, changed]);
  for (const file of size) fs.appendFileSync(at(file), "// change\n");
  const reportHead = commit();
  change("switch", "-c", "clean", base);
  const reader = ["reviewer", "offline", base, reportHead];
  assert.match(guide(dir, reader), /Task: .*floor\/topics\/licences.md .*\| Read now .*: tasks\/code-shape.md\n/);
  projectSettings(reader);
  assert.equal(read(reader, licence), source(licence));
  const hostile = (name, files, reason) => {
    change("switch", "-c", name, head);
    for (const f of files) fs.appendFileSync(at(f), "// private\n");
    const bad = commit();
    change("switch", "clean");
    rejected(["reviewer", "offline", base, bad], reason);
  };
  hostile("markup", [markup], /existing local/);
  hostile("length", [long], /128 characters/);
  hostile("count", many, /32 paths/);
  rejected([...builder, "scripts/../private.mjs"], /existing local/);
  rejected([...builder, "--private"], /arguments/);

  // Changed guides reach both roles whole. Losing either pointer leaves the other intact.
  for (const [file, removed] of [...pointers,
    [design, "Only branching and nesting can block a change."],
    ["AGENTS.md", "*releasable main*: `yes`; "], ["tasks/reviews.md", "Review in the background."]]) {
    change("switch", "-c", "edit-" + path.basename(file), base);
    fs.writeFileSync(at(file), source(file).replace(removed, "") + "\nNew requirement.\n");
    const before = commit();
    change("update-ref", main, before);
    for (const f of [code, test]) fs.appendFileSync(at(f), "// change\n");
    const after = commit();
    change("switch", "-c", "read-" + path.basename(file), before);
    for (const args of [["builder", "offline", before, before, code, test], ["reviewer", "offline", before, after]]) {
      if (pointers.has(file)) safeguards(args, guide(dir, args));
      else assert.equal(read(args, file), source(file));
    }
  }
  change("switch", "clean");
  change("update-ref", main, base);
  fs.appendFileSync(at("tasks/tests.md"), "\nNew test requirement — é.\n");
  rejected([...reviewer, "--read", "tasks/tests.md"], /clean main/);
  rejected([...builder, "--read", "tasks/tests.md"], /Unassigned/);
  fs.appendFileSync(at(inbox), "\nNew instruction for the next batch.\n");
  const revised = commit();
  change("update-ref", main, revised);
  const current = ["builder", "offline", revised, revised, code, test];
  sizes(current, guide(dir, current));
  assert.equal(read(current, "tasks/tests.md"), source("tasks/tests.md"));
  assert.equal(read(current, inbox), source(inbox));
  fs.writeFileSync(at(design), source(design).replace("the kinds", "the path `" + size[0] + "`; the kinds"));
  const scoped = commit();
  change("update-ref", main, scoped);
  const forced = ["builder", "offline", scoped, scoped, ...size];
  assert.match(guide(dir, forced), /Task: .*tasks\/code-shape.md .*\| Read now .*: floor\/topics\/licences.md\n/);
  change("rm", licence);
  const incomplete = commit();
  change("update-ref", main, incomplete);
  rejected(["builder", "offline", incomplete, incomplete, ...size], /missing guidance/);
  change("restore", "--source=" + scoped, "--staged", "--worktree", licence);
  change("rm", "tasks/bugs.md");
  const missing = commit();
  change("update-ref", main, missing);
  rejected(["builder", "offline", missing, missing, code, test], /missing guidance/);
  change("switch", "-c", "sizes", base);
  const sizePlan = () => {
    const tip = commit();
    change("update-ref", main, tip);
    return ["builder", "offline", tip, tip, code, test];
  };
  const role = "roles/builder.md";
  fs.writeFileSync(at(role), source(role).replace("start:**", "start:** `tasks/cleaning.md`,"));
  const required = sizePlan();
  assert.match(guide(dir, required), /^Start: .*tasks\/cleaning/m);
  assert.equal(read(required, cleaning), source(cleaning));
  // An independent start requirement has no conditional trigger in the plan.
  change("switch", "-c", "assigned-design", base);
  for (const file of [role, "roles/reviewer.md"])
    fs.writeFileSync(at(file), source(file).replace("start:**", "start:** `tasks/code-shape.md`,"));
  const assigned = sizePlan();
  for (const file of [code, test]) fs.appendFileSync(at(file), "// change\n");
  const next = commit();
  change("switch", "-c", "both", assigned[2]);
  for (const args of [assigned, ["reviewer", "offline", assigned[2], next]]) {
    assert.match(guide(dir, args), /^Start: .*tasks\/code-shape/m);
    assert.equal(read(args, design), source(design));
  }
  change("switch", "sizes");
  change("restore", "--source=" + base, role);
  if (reviewed(cleaning)) {
    const missingFacts = /sizes\.json/i;
    for (const bad of [{ split: -1 }, { split: 8, past: [] },
      { split: 8, past: { [code]: { mark: "12", why: "private" } } },
      { split: 8, past: { [test]: { mark: 12, why: ["private"] } } }]) {
      fs.writeFileSync(at(marks), JSON.stringify(bad));
      const invalid = sizePlan();
      assert.throws(() => guide(dir, invalid), missingFacts);
    }
    fs.writeFileSync(at(marks), "<private>");
    rejected(sizePlan(), missingFacts);
    change("rm", marks);
    const absent = sizePlan();
    rejected(absent, missingFacts);
    assert.equal(read(absent, "tools/codex.md"), restored);
    for (const file of [code, test]) fs.appendFileSync(at(file), "// change\n");
    change("add", code, test);
    assert.equal(guide(dir, [...absent, "--check"]), "");
    change("restore", "--staged", "--worktree", code, test);
    change("restore", "--source=" + base, marks);
  }
  fs.appendFileSync(at(cleaning), "\nChanged guidance.\n");
  const drift = sizePlan();
  fullCleaning(drift, guide(dir, drift));
  change("rm", cleaning);
  rejected([...sizePlan(), "--read", cleaning], /missing guidance/);
  console.log("ok   offline fix, alternatives, feedback, recovery, independent review and scope changes");
} finally { removeScratch(tmp); }
