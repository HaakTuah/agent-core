// rulesAt (#812) caches commits, never moving names. One case uses the core's own git.
// Project readings (#464, #971) cover the rules taken, then what changed. Reports use the Markdown lexer.
//
//   node tests/rules-test.mjs
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { RECORD, due, main, record, said } from "../scripts/core-reading.mjs";
import { whenOf } from "../scripts/reading.mjs";
import { fixtureReport } from "../scripts/stages/770-a-project-read-against-the-core.mjs";
import { mended } from "../scripts/mend.mjs";
import { ROOT, rulesAt, rulesWithHidden, takenRules, rules } from "../scripts/rules.mjs";
import { removeScratch, scratchDir, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const ID = n => String(n).repeat(40);
// (a repository: commits by id, each its files; names by what they point at; and a count of the file reads)
const repository = (commits, names = {}) => {
  const asked = { show: 0, list: 0 };
  const git = (...args) => {
    const [command, ...rest] = args;
    if (command === "rev-parse") {
      const name = rest.at(-1).replace(/\^\{commit\}$/u, "");
      const id = names[name] ?? (commits[name] ? name : null);
      if (!id) throw new Error(`unknown revision ${name}`);
      return `${id}\n`;
    }
    if (command === "ls-tree") {
      asked.list++;
      // (each file a path after "--" names, itself or a folder above it, as git lists them)
      const files = Object.keys(commits[rest.find(a => commits[a])]), specs = rest.slice(rest.indexOf("--") + 1);
      return files.filter(f => specs.some(s => f === s || f.startsWith(`${s}/`))).join("\n");
    }
    if (command === "show") { asked.show++; const [id, file] = rest[0].split(":"); return commits[id][file]; }
    throw new Error(`unexpected ${args.join(" ")}`);
  };
  return { git, asked };
};
const leads = rs => rs.map(r => r.lead).join();
const one = "tasks/a.md";
const A = ID("a"), B = ID("b"), C = ID("c");
const commits = {
  [A]: { [one]: "- **Rule one.** Its text.\n" },
  [B]: { [one]: "- **Rule one.** Its text.\n- **Rule two.** More.\n", "AGENTS.md": "- **Own rule.** Here.\n" },
  [C]: { [one]: "- **Rule three.** Last.\n" },
};

{
  const { git, asked } = repository(commits);
  ok(leads(rulesAt("/r1", A, { git })) === "Rule one" && leads(rulesAt("/r1", B, { git })) === "Rule one,Rule two" && leads(rulesAt("/r1", A, { git })) === "Rule one",
    "the rules of two commits of one repository are each its own, in either order they are asked");
  const reads = asked.show;
  rulesAt("/r1", A, { git }); rulesAt("/r1", B, { git });
  ok(asked.show === reads, "a commit asked again is not read again");
}
{
  const { git } = repository(commits);
  const first = rulesAt("/r2", A, { git });
  first[0].text = "changed by a caller"; first.pop();
  ok(rulesAt("/r2", A, { git }).length === 1 && rulesAt("/r2", A, { git })[0].text === "- **Rule one.** Its text.", "what a caller does with the first answer it was given changes none that is asked after");
  const later = rulesAt("/r2", A, { git });
  later[0].text = "changed again";
  ok(rulesAt("/r2", A, { git })[0].text === "- **Rule one.** Its text.", "nor what it does with a later one");
}
{
  const { git } = repository(commits);
  ok(leads(rulesAt("/r3", B, { git })) === "Rule one,Rule two" && leads(rulesAt("/r3", B, { git, agents: true })) === "Own rule,Rule one,Rule two" && leads(rulesAt("/r3", B, { git })) === "Rule one,Rule two",
    "a commit asked with its AGENTS.md and without are each their own");
}
{
  // (the hidden place, #692 point 13's plan, step 4: a rule moved there is read under its old file, after the file's
  // own rules, and a file standing there alone is read too)
  const D = ID("d");
  const { git } = repository({ [D]: { [one]: "- **Rule one.** Its text.\n", [`hidden/${one}`]: "- **Rule two.** Moved.\n", "hidden/tasks/b.md": "- **Rule four.** Only there.\n", "hidden/AGENTS.md": "- **Own rule.** Moved too.\n" } });
  const read = rulesAt("/r7", D, { git, agents: true });
  ok(read.map(r => r.key).join() === "AGENTS.md: Own rule,tasks/a.md: Rule one,tasks/a.md: Rule two,tasks/b.md: Rule four" && read[1].text === "- **Rule one.** Its text.",
    `a commit's hidden place is read under each rule's old key, each part apart: ${read.map(r => r.key)}`);
}
{
  const made = scratchDir("rules-hidden-test-");
  try {
    const put = (f, t) => { fs.mkdirSync(path.dirname(path.join(made, f)), { recursive: true }); fs.writeFileSync(path.join(made, f), t); };
    put("AGENTS.md", "@floor/security.md\n"); put("hidden/AGENTS.md", "- **Own rule.** Moved.\n");
    put("tasks/a.md", "- **Rule one.** Its text,\n  wrapped.\n"); put("hidden/tasks/a.md", "  and not run on.\n- **Rule two.** Moved.\n");
    put("hidden/tools/c.md", "**Rule five.** Only there.\n");
    const keys = rules(made, { agents: true }).map(r => r.key).join();
    ok(keys === "AGENTS.md: Own rule,tasks/a.md: Rule one,tasks/a.md: Rule two,tools/c.md: Rule five" && rules(made)[0].text === "- **Rule one.** Its text,\n  wrapped.",
      `a folder's hidden place is read the same way, and a rule never runs on into the hidden part: ${keys}`);
  } finally { fs.rmSync(made, { recursive: true, force: true }); }
}
{
  // (an item moved to the hidden place out of a rule left in its file, under the line that says where it stood, is put
  // back there: each rule's text, its parent's too, as before the move, in a folder and at a commit alike)
  const before = "1. **Parent.** Opens.\n   - **Child one.** a,\n     more.\n   - **Child two.** b.\n   - plain c.\n2. **Next.** z.\n";
  const after = "1. **Parent.** Opens.\n   - plain c.\n2. **Next.** z.\n";
  const moved = "- **Rule four.** Apart.\n<!-- under \"Parent\", line 4 -->\n   - **Child two.** b.\n<!-- under \"Parent\", line 2 -->\n   - **Child one.** a,\n     more.\n<!-- under \"Gone\", line 2 -->\n   - **Orphan.** o.\n";
  const made = scratchDir("rules-hidden-item-test-");
  try {
    const put = (f, t) => { fs.mkdirSync(path.dirname(path.join(made, f)), { recursive: true }); fs.writeFileSync(path.join(made, f), t); };
    put("tasks/b.md", before); const was = rules(made);
    put("tasks/b.md", after); put("hidden/tasks/b.md", moved);
    const { git } = repository({ [ID("e")]: { "tasks/b.md": after, "hidden/tasks/b.md": moved } });
    for (const [where, now] of [["a folder", rules(made)], ["a commit", rulesAt("/r8", ID("e"), { git })]]) {
      const text = new Map(now.map(r => [r.key, r.text]));
      ok(was.every(r => text.get(r.key) === r.text) && now.map(r => r.lead).join() === "Parent,Child one,Child two,Next,Rule four,Orphan",
        `${where}: a hidden item is back in its parent's text where it stood, one whose parent stands nowhere read apart: ${now.map(r => r.lead)}`);
    }
  } finally { fs.rmSync(made, { recursive: true, force: true }); }
}
{
  // (a last item that stood after a blank line goes back where it stood, the parent's lines bounding its line as they
  // stand, blank lines kept: #2136)
  const before = "1. **Parent.** Opens.\n\n   - **Child.** a.\n2. **Next.** z.\n";
  const after = "1. **Parent.** Opens.\n\n2. **Next.** z.\n";
  const moved = "<!-- under \"Parent\", line 3 -->\n   - **Child.** a.\n";
  const was = rulesWithHidden("tasks/b.md", before, null), now = rulesWithHidden("tasks/b.md", after, moved);
  ok(was.map(r => r.lead).join() === "Parent,Child,Next" && now.map(r => r.lead).join() === "Parent,Child,Next" && was.every((r, i) => r.text === now[i].text),
    `a last item that stood after a blank line is back in its parent's text: ${now.map(r => r.lead)}`);
}
{
  const other = repository({ [A]: { [one]: "- **Elsewhere.** Another repository, the same id.\n" } });
  const { git } = repository(commits);
  ok(leads(rulesAt("/r4", A, { git })) === "Rule one" && leads(rulesAt("/r5", A, { git: other.git })) === "Elsewhere" && leads(rulesAt("/r4", A, { git })) === "Rule one",
    "the same id in two repositories gives each its own rules");
}
{
  const names = { HEAD: A, ["f".repeat(64)]: A, "main": A };
  const { git, asked } = repository(commits, names);
  const before = leads(rulesAt("/r6", "HEAD", { git }));
  const lists = asked.list;
  Object.assign(names, { HEAD: C, ["f".repeat(64)]: B, main: B });
  ok(before === "Rule one" && leads(rulesAt("/r6", "HEAD", { git })) === "Rule three" && asked.list > lists, "a name that moves (HEAD) is read again, and gives the commit it names now");
  ok(leads(rulesAt("/r6", "f".repeat(64), { git })) === "Rule one,Rule two" && leads(rulesAt("/r6", "main", { git })) === "Rule one,Rule two" && leads(rulesAt("/r6", A, { git })) === "Rule one",
    "so does a name written like an id, and a name beside the id it once named is not mistaken for it");
  let thrown = null;
  try { rulesAt("/r6", "nothing-such", { git }); } catch (e) { thrown = e; }
  ok(thrown !== null, "a name that is no commit is no rules");
}
{
  // (the git it runs by itself, on the core's own commit: the floor's first rule, and AGENTS.md's rules only where asked)
  const floor = "floor/security.md: 1. Nothing secret in the repository";
  const without = rulesAt(ROOT, "HEAD"), within = rulesAt(ROOT, "HEAD", { agents: true });
  ok(without.some(r => r.key === floor) && !without.some(r => r.file === "AGENTS.md") && within.some(r => r.key === floor) && within.some(r => r.file === "AGENTS.md"),
    "its own git reads the core's commit: the floor's rules, and those of AGENTS.md where asked");
}
// the rules a project takes, and what a reading against the core finds due
{
  const tmp = scratchDir("core-reading-");
  const write = (f, t) => { fs.mkdirSync(path.dirname(path.join(tmp, f)), { recursive: true }); fs.writeFileSync(path.join(tmp, f), t); };
  write("floor/security.md", "**1. Nothing secret.** None.\n");
  write("tasks/a.md", "- **Rule one.** Its text.\n");
  write("tasks/b.md", "- **Rule two.** Left out.\n");
  const manifest = "Modules: `a.md`\nNot taken: `b.md` (none here)\n";
  ok(takenRules(rules(tmp), manifest).map(r => r.key).join("|") === "floor/security.md: 1. Nothing secret|tasks/a.md: Rule one",
    "a project takes the floor's rules and those of the modules its manifest does not leave out");
  const whole = due(manifest, null, tmp), unreadable = due(manifest, "{\"day\": \"today\"}", tmp);
  ok(whole.whole && /no reading/.test(whole.why) && unreadable.whole && /cannot be read/.test(unreadable.why), "with no record, or one in no form it reads, a whole reading is due");
  const recorded = record("2026-11-20", tmp);
  ok(due(manifest, recorded, tmp) === null && said(null) === null, "once recorded, nothing is due");
  ok(due(manifest, record("2000-02-29", tmp), tmp) === null, "a reading on a past leap day still covers its rules");
  write("tasks/a.md", "- **Rule one.** Its text, changed.\n- **Rule three.** New.\n");
  write("tasks/b.md", "- **Rule two.** Left out, and changed.\n");
  const after = due(manifest, recorded, tmp);
  ok(!after.whole && after.day === "2026-11-20" && after.keys.join("|") === "tasks/a.md: Rule one|tasks/a.md: Rule three",
    "after a release, each rule it takes that was added or changed is due, by its key, and none it leaves out", JSON.stringify(after));
  write("tasks/a.md", "- **Rule one.** Its text.\n");
  write("tasks/b.md", "- **Rule two.** Left out.\n");
  ok(due("Modules: all\n", recorded, tmp) === null, "a module taken after the reading asks nothing by itself: its rules stood in the copy then, and are read for what a release changes in them");
  ok(/^2 rules the project takes were added or changed since the reading of 2026-11-20/.test(said(after)) && said(after).includes("`tasks/a.md: Rule three`") && said(after).includes("core-reading.mjs --recorded") && said(whole, "lib/core/").includes("lib/core/roles/auditor.md"),
    "what is due is said with each rule and the command that records the reading, in the copy's own path", said(after));
  fs.rmSync(tmp, { recursive: true, force: true });
}
{
  const tmp = scratchDir("core-reading-move-");
  const tasks = path.join(tmp, "tasks");
  const rule = "- **Use a test.** Run the suite before recording the result.\n";
  const stay = "- **Keep the logs.** Store them with the report.\n";
  const manifest = "Modules: all\nNot taken: `ignored.md` (unused here)\n";
  const write = (file, contents) => fs.writeFileSync(path.join(tasks, file), contents);
  const check = text => due(manifest, text, tmp);
  const key = "tasks/b.md: Use a test";
  const moved = text => check(text)?.keys?.includes(key);
  try {
    fs.mkdirSync(tasks);
    const header = "# Checks\n\nRead for the kind `test`.\n\n";
    const logs = header + "## Logging\n\n" + stay;
    const sectionHeader = "## Running tests\n\n";
    const together = logs + "\n" + sectionHeader + rule;
    const separate = header + sectionHeader + rule;
    write("a.md", together);
    const read = record("2026-11-20", tmp);
    const { day, read: marks } = JSON.parse(read);
    const legacy = JSON.stringify({ day, read: marks });
    ok(check(legacy) === null, "a legacy reading still covers unchanged rules at their recorded keys");

    write("a.md", logs);
    write("b.md", separate);
    ok(check(read) === null, "a split keeps the mark on a unique word-for-word move through a module's routing header");
    ok(check(legacy)?.keys?.join() === key, "without move evidence only the moved rule is due in a legacy reading");

    const partial = JSON.parse(read);
    partial.read = [];
    ok(moved(JSON.stringify(partial)), "a move mark without its original reading mark covers nothing");
    const ambiguous = JSON.parse(read);
    ambiguous.moves.push(ambiguous.moves[0]);
    ok(check(JSON.stringify(ambiguous))?.keys?.join() === key, "ambiguous move evidence leaves exact marks usable");

    write("ignored.md", separate);
    ok(moved(read), "a destination duplicate defeats move matching even in a module the project leaves out");
    fs.rmSync(path.join(tasks, "ignored.md"));

    write("a.md", together);
    ok(check(read)?.keys?.join() === key, "a copy is due and the original keeps its exact mark");
    write("b.md", "");
    write("ignored.md", separate);
    const duplicated = record(day, tmp);
    write("a.md", logs);
    write("b.md", separate);
    fs.rmSync(path.join(tasks, "ignored.md"));
    ok(moved(duplicated), "a single destination cannot inherit a mark from duplicated source rules");

    const rewrap = text => text.replace("before recording", "before\n  recording");
    write("a.md", rewrap(together));
    ok(check(read)?.keys?.join() === key, "rewrapping the original cannot also cover a copy at a new key");
    write("a.md", together);
    write("b.md", "");
    write("ignored.md", rewrap(separate));
    const repeated = record(day, tmp);
    fs.rmSync(path.join(tasks, "ignored.md"));
    write("a.md", logs);
    write("b.md", separate);
    ok(check(repeated)?.keys?.join() === key, "a rewrapped source copy defeats transfer even when it was excluded");

    for (const [why, changed] of [
      ["a changed module title", separate.replace("Checks", "Private projects")],
      ["a conditional opening", separate.replace("Read for", "Read only for")],
      ["a restriction in the opening", separate.replace("Read for", "Apply only to games. Read for")],
      ["a changed rule body", separate.replace("before", "after")],
      ["a new heading scopes the rule", separate.replace("Running tests", "For private projects")],
      ["new introductory prose scopes the rule", header + "These rules apply to games only.\n\n" + sectionHeader + rule],
      ["the rule becomes an item of a different rule", header + sectionHeader + "- **For maintainers only.** Follow the checks.\n  " + rule],
    ]) {
      write("b.md", changed);
      ok(moved(read), `${why} leaves the moved rule due`);
    }

    const old = "# Checks\n\nRead by builders: the kind `test`.\n\n";
    const split = "# Using tests\n\nRead by builders: the path `tests/`. What to run: `tasks/a.md`.\n\n";
    write("a.md", old + stay + rule);
    write("b.md", "");
    const original = record(day, tmp);
    write("a.md", old + stay);
    write("b.md", split + rule);
    ok(moved(original), "a mention of the source alone cannot establish a split across different titles");
    write("a.md", old.trimEnd() + " Using tests: `tasks/b.md`.\n\n" + stay);
    ok(moved(original), "reciprocal pointers establish a split but cannot prove the same scope");
    for (const restriction of [
      split.replace("Read by", "Read only by"),
      split.replace("builders:", "builders if publishing:"),
      split.replace("builders:", "reviewers:"),
      split.replace("builders:", "builders when publishing:"),
      split.replace("builders:", "builders of games:"),
      split.replace("tests/`.", "tests/` when publishing `packages`."),
      split.replace("What to run:", "What to run for games:"),
      split.replace("Using tests", "Tests"),
      split.trimEnd() + " Apply to games.\n\n",
      split + "## Private projects\n\n",
    ]) {
      write("b.md", restriction + rule);
      ok(moved(original), "a changed title or restriction defeats reciprocal pointers: " + restriction.trim());
    }

    write("a.md", old.trimEnd() + " Using tests: `tasks/b.md`.\n\n" + stay.replace("Store", "Keep"));
    write("b.md", split.replace("builders:", "auditors:") + rule);
    fs.writeFileSync(path.join(tmp, "core-manifest.md"), manifest);
    const saved = path.join(tmp, RECORD), reports = path.join(tmp, "docs/audits");
    fs.mkdirSync(path.dirname(saved), { recursive: true });
    fs.mkdirSync(reports, { recursive: true });
    fs.writeFileSync(saved, original);
    fs.writeFileSync(path.join(reports, day + ".md"), "tasks/a.md: Keep the logs | met | test #17");
    let refused = "";
    try { await main(["--recorded"], tmp, day, tmp); } catch (e) { refused = e.message; }
    ok(refused.includes(key) && fs.readFileSync(saved, "utf8") === original,
      "a report answering only the remaining rule cannot record an unanswered move to a new audience", refused);

    const suite = "1. **Run tests.** Run the unit suite.\n";
    const point = "2. **Verify coverage.** Repeat point 1 with coverage enabled.\n";
    const other = suite.replace("unit", "integration");
    write("a.md", header + suite + point);
    write("b.md", header + other);
    const inOrder = record(day, tmp);
    write("a.md", header + suite);
    write("b.md", header + other + point);
    ok(check(inOrder)?.keys?.join() === "tasks/b.md: Verify coverage",
      "an unchanged reference to point 1 can name a different suite after a move");

    const incomplete = async (before, why) => {
      fs.writeFileSync(saved, before);
      write("a.md", fs.readFileSync(path.join(tasks, "a.md"), "utf8") + stay);
      let error = "";
      try { await main(["--recorded"], tmp, day, tmp); } catch (e) { error = e.message; }
      ok(error.includes(key) && fs.readFileSync(saved, "utf8") === before,
        why + " cannot be recorded by answering only the unrelated new rule", error);
    };
    write("a.md", separate);
    write("b.md", "");
    const oneCopy = record(day, tmp);
    write("a.md", rewrap(separate));
    write("b.md", separate);
    await incomplete(oneCopy, "a copy whose original was rewrapped");

    for (const [instruction, after] of [
      ["Run the suite named by the next rule.", false],
      ["Repeat the first rule with coverage enabled.", true],
      ["Use the suite selected in the neighboring instruction.", true],
    ]) {
      const dependent = "- **Use a test.** " + instruction + "\n";
      const withSuite = which => header + (after ? which + dependent : dependent + which);
      write("a.md", withSuite(suite));
      write("b.md", header + other);
      const before = record(day, tmp);
      write("a.md", header + suite);
      write("b.md", withSuite(other));
      ok(moved(before), "a changed neighboring suite leaves the move due: " + instruction);
      await incomplete(before, instruction);
    }

    write("a.md", logs.replace("Store", "Keep"));
    write("b.md", separate);
    fs.writeFileSync(saved, read);
    await main(["--recorded"], tmp, day, tmp);
    ok(fs.readFileSync(saved, "utf8") === record(day, tmp),
      "answering the changed logging rule alone records the independent split at its new key");

    const selection = "## Test selection\n\n- **Pick a suite.** Run the unit suite.\n\n";
    for (const title of ['"Test selection"', "'Test selection'", "‘Test selection’", "“Pick a suite”", "pick a suite", '"Pick"']) {
      const target = title.toLowerCase().includes("pick") ? selection.replace("Test selection", "Defaults") : selection;
      const coverage = "## Coverage\n\n- **Use a test.** Run the suite under " + title + " with coverage enabled.\n";
      write("a.md", header + target + coverage);
      write("b.md", header + target.replace("unit", "integration"));
      const before = record(day, tmp);
      write("a.md", header + target);
      write("b.md", header + target.replace("unit", "integration") + coverage);
      ok(moved(before), "a different local target leaves the move due: " + title);
      await incomplete(before, title);
      write("b.md", header + coverage);
      ok(moved(before), "the move cannot leave its named target behind: " + title);
    }
    write("a.md", logs);
    write("b.md", header + selection + sectionHeader + rule);
    ok(moved(read), "an extraction cannot acquire another section even without a direct reference");

    const opening = old.trimEnd() + "\nAlso read for the path `docs/`.\n\n";
    const separated = opening.replace("\nAlso", "\n\nAlso");
    write("a.md", opening + rule);
    write("b.md", "");
    const routed = record(day, tmp);
    write("a.md", "");
    write("b.md", separated + rule);
    ok(whenOf(opening).paths.includes("docs/") && !whenOf(separated).paths.length && moved(routed),
      "a blank line ending the opening removes a real path trigger and leaves the move due");
    await incomplete(routed, "an opening that dropped a path");

    const unbroken = old.trimEnd() + "\n";
    const withDocs = unbroken + "## Logs\nAlso read for the path `docs/`.\n\n" + stay;
    const afterDocs = unbroken + sectionHeader + rule;
    write("a.md", withDocs + "\n" + sectionHeader + rule);
    write("b.md", "");
    const routeInSection = record(day, tmp);
    write("a.md", withDocs);
    write("b.md", afterDocs);
    ok(whenOf(withDocs).paths.includes("docs/") && !whenOf(afterDocs).paths.length && moved(routeInSection),
      "moving a complete section still checks the actual opening if it crosses a heading");

    const wrapped = rule.replace("the suite", "[the test\n  suite](#suite)");
    const section = "\n## Suite\n\nRun the unit suite.\n";
    write("a.md", header + wrapped + section);
    write("b.md", "");
    const linked = record(day, tmp);
    write("a.md", "");
    write("b.md", header + wrapped + section.replace("unit", "integration"));
    ok(moved(linked), "a local link whose label wraps across lines can resolve differently after a move");

    const kinds = path.join(tmp, "kinds"), map = path.join(tmp, "scripts/moved.json");
    fs.mkdirSync(kinds);
    fs.mkdirSync(path.dirname(map));
    const dest = path.join(kinds, "a.md"), to = "kinds/a.md";
    const mapText = JSON.stringify({ "tasks/a.md": { to } });
    const fileKey = "kinds/a.md: Verify coverage";
    const whole = header + suite + point;
    write("a.md", whole);
    write("b.md", "");
    const previous = record(day, tmp);
    fs.rmSync(path.join(tasks, "a.md"));
    fs.writeFileSync(dest, whole);
    ok(check(previous)?.keys.includes(fileKey), "a folder change alone cannot identify the same module");
    fs.writeFileSync(map, mapText);
    ok(check(previous) === null, "a declared whole-file move preserves its audience and local numbered references");
    const partialFile = JSON.parse(previous);
    partialFile.read = [];
    ok(check(JSON.stringify(partialFile))?.keys.includes(fileKey), "a whole file still needs each original reading mark");
    const ambiguousFile = JSON.parse(previous);
    ambiguousFile.files.push(ambiguousFile.files[0]);
    ok(check(JSON.stringify(ambiguousFile))?.keys.includes(fileKey), "ambiguous whole-file evidence covers nothing");
    fs.writeFileSync(map, JSON.stringify({ "tasks/a.md": { to, also: ["tasks/new.md"] } }));
    ok(check(previous)?.keys.includes(fileKey), "a split path cannot corroborate a whole-file move");
    fs.writeFileSync(map, mapText);
    fs.writeFileSync(dest, whole.replace("unit", "integration"));
    ok(check(previous)?.keys.includes(fileKey), "even one changed instruction defeats whole-file credit");
    fs.writeFileSync(dest, whole.replace("Read for", "Read only for"));
    ok(check(previous)?.keys.includes(fileKey), "a changed reading instruction defeats a mapped move");
    for (const reference of ["[the tests](./test.md)", "`../test.md`", "the file `test.md`", "the parent folder", "`local/test.md`"]) {
      const local = whole.replace("the unit suite", reference);
      fs.rmSync(dest);
      write("a.md", local);
      const before = record(day, tmp);
      fs.rmSync(path.join(tasks, "a.md"));
      fs.writeFileSync(dest, local);
      ok(check(before)?.keys.includes(fileKey), "a folder change leaves a relative reference due: " + reference);
    }
    fs.rmSync(dest);
    const make = header + "- **Verify coverage.** Run the suite specified by the `Makefile` beside this file.\n";
    const sourceFile = path.join(tasks, "Makefile"), destinationFile = path.join(kinds, "Makefile");
    fs.writeFileSync(sourceFile, "unit");
    write("a.md", make);
    const beforeMove = record(day, tmp);
    fs.rmSync(sourceFile);
    fs.rmSync(path.join(tasks, "a.md"));
    fs.writeFileSync(dest, make);
    ok(check(beforeMove)?.keys.includes(fileKey), "the old extensionless sibling cannot be forgotten after the move");
    fs.writeFileSync(destinationFile, "integration");
    ok(check(beforeMove)?.keys.includes(fileKey), "a declared move can change which Makefile supplies the suite");
    fs.rmSync(destinationFile);
    fs.rmSync(dest);
    const plain = whole.replace("the unit suite", "the suite specified by the build recipe");
    write("a.md", plain);
    const withoutSibling = record(day, tmp);
    fs.writeFileSync(sourceFile, "unit");
    const withSibling = record(day, tmp);
    fs.rmSync(path.join(tasks, "a.md"));
    fs.rmSync(sourceFile);
    fs.writeFileSync(dest, plain);
    ok(check(withoutSibling) === null && check(withSibling)?.keys.includes(fileKey),
      "presence of an extensionless source file disqualifies the original scope, even after it disappears");
    fs.writeFileSync(destinationFile, "integration");
    ok(check(withoutSibling)?.keys.includes(fileKey), "an extra file in the destination disqualifies the new scope");
    fs.rmSync(destinationFile);
    fs.rmSync(dest);

    const nested = "- **For maintainers only.** Follow the checks.\n  " + rule;
    write("a.md", nested);
    write("b.md", "");
    const readNested = record(day, tmp);
    write("a.md", "");
    write("b.md", nested);
    ok(check(readNested) === null, "a nested rule can keep its mark when its containing rule moves unchanged");
    write("b.md", nested.replace("checks", "checks for new code"));
    ok(moved(readNested), "an edit to an enclosing rule leaves its moved item due");

    const anchored = rule.replace("the suite", "[the suite](#suite)");
    write("a.md", anchored);
    write("b.md", "");
    const readAnchored = record(day, tmp);
    write("a.md", "");
    write("b.md", anchored);
    ok(moved(readAnchored), "a relative Markdown link leaves the moved rule due");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
{
  const here = scratchDir("core-reading-cli-");
  const checks = path.join(here, "checks"), at = path.join(here, RECORD), manifest = path.join(here, "core-manifest.md");
  const saved = () => fs.readFileSync(at, "utf8");
  ok(/takes no copy/.test(await main([], here)), "without a manifest there is no reading");
  fs.writeFileSync(manifest, "Modules: all\n");
  ok(/A whole reading of the project against the core is due/.test(await main([], here)), "a project with no record is asked a whole reading");
  const keys = (await main(["--rules"], here)).split("\n");
  ok(keys.includes("floor/security.md: 1. Nothing secret in the repository"), "--rules lists every rule it takes, by its key");
  const day = "2026-11-21", file = path.join(here, "docs/audits", day + ".md");
  const report = keys.map((k, i) => k + " | " + ["met", "not met", "partly", "not applicable"][i % 4] + " | test #17");
  const save = (args = ["--recorded"]) => main(args, here, day);
  const refusal = async args => { try { await save(args); } catch (e) { return e.message; } return ""; };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const yesterday = path.join(path.dirname(file), "2026-11-20.md");
  fs.writeFileSync(yesterday, report.join("\r\n"));
  ok(mended("FAIL: " + await refusal()) && !fs.existsSync(at), "#971: no report today leaves the reading due");
  fs.renameSync(yesterday, file);
  ok(/recorded/.test(await save()) && fs.existsSync(at) && /No reading of the project against the core is due/.test(await main([], here)), "--recorded writes the record, and then nothing is due");
  const full = saved(), old = JSON.parse(full);
  old.day = "2026-11-20";
  old.read.shift();
  const before = JSON.stringify(old);
  fs.writeFileSync(at, before);
  const [key] = due("Modules: all", before).keys;
  const answer = key + " | partly | 3 checks missing";
  const slot = "| *audits* | `notes/reviews/` |";
  fs.writeFileSync(manifest, "| *audits* | `../` |");
  ok(mended("FAIL: " + await refusal()) && saved() === before, "refuse an audits folder outside the project");
  fs.writeFileSync(manifest, "## Slots\n| Slot | Here |\n| --- | --- |\n" + slot);
  const custom = path.join(here, "notes/reviews", day + ".md");
  fs.mkdirSync(path.dirname(custom), { recursive: true });
  fs.writeFileSync(custom, answer);
  for (const fields of [{ day: [old.day] }, { day: "2026-02-29" }, { day: "2026-13-01" }, { read: [...old.read, [old.read[0]]] }]) {
    const broken = JSON.stringify({ ...old, ...fields });
    fs.writeFileSync(at, broken);
    ok(/A whole reading/.test(await main([], here)) && mended("FAIL: " + await refusal()) && saved() === broken,
      "marks from a malformed record cover nothing in listing or recording");
  }
  const sample = "- Example\n\n    ~~~\n    " + answer + "\n    ~~~";
  for (const bad of ["", key + " more | met | #4", key + " | met partly | #4", key + " | 3 | #4",
    sample, "- ```\n  " + answer + "\n  ```", "    " + answer, "<pre>\n" + answer + "\n</pre>",
    key + " | met | \rQ2: 3", answer + "\r" + key + " | met | #4", key + " | met | \u2028Q2: 3",
    ...["\u200b", "\u2060\t\u00ad", "\u0000", "\ufe0f", "\u2800", "&#8203;", "&nbsp;", "<br>", "[](#4)", "<style>i{}</style>"]
      .map(proof => key + " | met | " + proof),
    key + " | met | <!-- hidden -->", key + " | not applicable |  ", "```\n" + answer + "\n```", "<!--\n" + answer + "\n-->",
    answer + "\n" + answer, answer + "\n" + key + " | met | #4", answer + "\n" + key + " | met"]) {
    fs.writeFileSync(at, before);
    fs.writeFileSync(custom, bad);
    const why = await refusal();
    ok(why.includes(key) && mended("FAIL: " + why) && saved() === before,
      "an incomplete or repeated answer leaves the prior record intact: " + JSON.stringify(bad), why);
  }
  fs.writeFileSync(at, before);
  fs.writeFileSync(custom, answer + "\n");
  fs.truncateSync(custom, (1 << 20) + 1);
  ok(mended("FAIL: " + await refusal()) && saved() === before, "refuse a report past 1 MiB");
  fs.writeFileSync(custom, ">".repeat(101) + " note\n\n" + answer);
  ok(mended("FAIL: " + await refusal()) && saved() === before, "refuse excessive Markdown nesting before lexing");
  for (const proof of ["0", "未対応", "👩‍💻", "[#17](./tests)", "`check()`"]) {
    fs.writeFileSync(at, before);
    fs.writeFileSync(custom, sample + "\n\nQ2: 3\r" + key + " | not met | " + proof);
    ok(/recorded/.test(await save()) && saved() === full, "only the changed rule needs its answer, in the project's audits");
  }
  const oldDay = full.replace(day, "2026-11-20");
  fs.writeFileSync(at, oldDay);
  ok(/unchanged/.test(await save()) && saved() === oldDay, "nothing due preserves the last reading's date");
  fs.writeFileSync(at, "{");
  ok(mended("FAIL: " + await refusal()) && saved() === "{", "an unreadable record requires the whole reading");
  fs.writeFileSync(manifest, "Modules: all\n");
  // No reads or writes through links (#961).
  const outside = path.join(here, "..", `${path.basename(here)}-outside.json`);
  fs.writeFileSync(outside, "kept\n");
  fs.rmSync(at);
  let canLink = true;
  try { fs.symlinkSync(outside, at); } catch { canLink = false; }
  if (!canLink) console.log("not run: the links: this machine lets the test make none");
  else {
  const elsewhere = path.join(here, "elsewhere"), moved = path.join(here, "manifest-elsewhere.md");
  let refused = await refusal();
  ok(mended(`FAIL: ${refused}`) && /reached through a link/.test(refused) && fs.readFileSync(outside, "utf8") === "kept\n", "refuse a linked record with a mend and preserve its target", refused);
  fs.rmSync(at);
  fs.renameSync(file, yesterday);
  fs.symlinkSync(yesterday, file);
  ok(/reached through a link/.test(await refusal()) && !fs.existsSync(at), "even a linked report in the same folder is refused");
  fs.rmSync(file);
  fs.renameSync(yesterday, file);
  fs.rmSync(checks, { recursive: true });
  fs.mkdirSync(elsewhere);
  fs.symlinkSync(elsewhere, checks, "dir");
  refused = await refusal();
  ok(/reached through a link \(checks\)/.test(refused) && !fs.readdirSync(elsewhere).length, "and so is one whose folder is a link, writing nothing", refused);
  // (nor read through: the record, or the manifest, a link when what is due is read)
  fs.rmSync(checks);
  fs.mkdirSync(checks);
  fs.symlinkSync(outside, at);
  refused = await refusal([]);
  ok(mended(`FAIL: ${refused}`) && /reached through a link/.test(refused), "a record that is a link is not read either, with its mend", refused);
  fs.rmSync(at);
  fs.renameSync(manifest, moved);
  fs.symlinkSync(moved, manifest);
  refused = await refusal([]);
  ok(/core-manifest\.md is reached through a link/.test(refused), "nor a manifest that is a link", refused);
  fs.rmSync(manifest);
  fs.renameSync(moved, manifest);
  }
  fs.rmSync(outside, { force: true });
  fs.rmSync(checks, { recursive: true, force: true });
  fs.mkdirSync(at, { recursive: true });
  const folder = await refusal();
  ok(mended(`FAIL: ${folder}`) && /is not a plain file/.test(folder) && fs.statSync(at).isDirectory(), "refuse a directory as a record and leave it alone", folder);
  fs.rmSync(checks, { recursive: true });
  fs.writeFileSync(checks, "a file where the record's folder goes\n"); // the system's error names the whole path
  const script = fileURLToPath(new URL("../scripts/core-reading.mjs", import.meta.url));
  const cli = arg => spawnSync(process.execPath, ["--no-experimental-require-module", script, arg], { cwd: here, encoding: "utf8" });
  fixtureReport(here, report.join("\n"));
  const run = cli("--recorded");
  ok(run.status === 1 && mended(run.stderr.trim()) && /<the project>/.test(run.stderr) && !run.stderr.includes(fs.realpathSync(here)) && !run.stderr.includes(here), "the command's failure line names no path of the machine's", run.stderr);
  fs.rmSync(checks);
  const recorded = cli("--recorded");
  ok(recorded.status === 0 && due("Modules: all", saved()) === null, "record every answer without require(ESM)", recorded.stderr);
  // (the command's own exit code and failure line, which only a process shows)
  const wrong = cli("--all");
  ok(wrong.status === 1 && mended(wrong.stderr.trim()), "an option it does not know fails, with its mend", wrong.stderr);
  removeScratch(here);
}
done("what rulesAt reads once and what it reads each time, and what a reading against the core finds due");
