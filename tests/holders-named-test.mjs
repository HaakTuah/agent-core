// Tests holders-named.mjs (core-changes/holders.md, "A rule added or changed names what holds it"; #2471): of the rules
// a change adds or whose own text it changes, each that names none of the three fails, saying its mend: a check or
// staged case that holds it, the issue filed for one in its proposal in reports/unheld/, or why no check can read its
// breach ("noCheck" in its entry). On rules read from a text, on a scratch git repository, and on the core's own.
//
//   node tests/holders-named-test.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { entryFile, holders } from "../scripts/holders.mjs";
import { unnamed, unnamedAt } from "../scripts/holders-named.mjs";
import { gitExec } from "../scripts/git-entry.mjs";
import { baseOf } from "../scripts/holder-form.mjs";
import { mended } from "../scripts/mend.mjs";
import { ruleOf } from "../scripts/printer.mjs";
import { rulesOf } from "../scripts/rules.mjs";
import { installed } from "../scripts/packages.mjs";
import { projectIn, text } from "../scripts/holders-scratch.mjs";
import { scratch, scratchDir, withoutGitVars } from "../scripts/scratch-core.mjs";

if (!installed("ajv")) { console.error("FAIL: the core's packages are not installed, so the form of scripts/holders/ cannot be read (ajv). Mend: run `node scripts/install.mjs` first, then run this again"); process.exit(1); }

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 1200)}`}`); } };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tmp = scratchDir("holders-named-test-");
const project = projectIn(tmp);

// ---- which rules are asked, and what names a holder ----
// (the base: the scratch rule file; the head: one rule's words changed, one item's changed, one rule added)
const changed = text.replace("said in one line.", "said in two lines.").replace("**Its own item,** indented.", "**Its own item,** indented twice.") + "\n- **A new rule.** Its text.\n";
const base = rulesOf("tasks/x.md", text), head = rulesOf("tasks/x.md", changed);
const asked = (heldBy = {}, extra = {}) => unnamed({ head, base, heldBy: k => (heldBy[k] ?? []).map(by => (by === "describes" || by === "audit" ? { kind: by, by: "", part: false } : by.startsWith("case: ") ? { kind: "case", by: by.slice(6), part: false } : { kind: "check", by, part: false })), ...extra });
const k = lead => `tasks/x.md: ${lead}`;
ok(JSON.stringify(asked()) === JSON.stringify([k("2. The next one"), k("Its own item"), k("A new rule")]),
  "a rule added and one whose own text changes are asked, an item's change its own alone, never its parent's; a rule left as it was is not", JSON.stringify(asked()));
ok(JSON.stringify(unnamed({ head: [...rulesOf("tasks/y.md", "# Y\n\n- **A last item.**\n")], base, heldBy: () => [] })) === "[]", "a rule moved word for word to another file is not asked");
const held = asked({ [k("2. The next one")]: ["scripts/a-check.mjs"], [k("Its own item")]: ["case: a-case"], [k("A new rule")]: ["describes"] });
ok(held.length === 0, "a check named by its path, a staged case, and \"describes\" alone each name what holds a rule", JSON.stringify(held));
const notHeld = asked({ [k("2. The next one")]: ["audit"], [k("Its own item")]: ["scripts/work-saved.sh"], [k("A new rule")]: ["a reviewer reads it"] });
ok(notHeld.length === 3, "the audit, a hook alone, and a check named by neither a path nor a setting the core lists name none", JSON.stringify(notHeld));
const proposals = { [k("2. The next one")]: { mark: "check", by: "#12" }, [k("Its own item")]: { mark: "case", by: " #7 " }, [k("A new rule")]: { mark: "check" } };
ok(JSON.stringify(asked({}, { proposals })) === JSON.stringify([k("A new rule")]), "a proposal of a check or a case with the issue filed for it names one; a proposal with no issue does not", JSON.stringify(asked({}, { proposals })));
const odd = { [k("2. The next one")]: { mark: "move", by: "#3" }, [k("Its own item")]: { mark: "check", by: "project" }, [k("A new rule")]: { mark: "case", by: "#0" } };
ok(asked({}, { proposals: odd }).length === 3, "a move, a check a project keeps, and an issue in no form name none", JSON.stringify(asked({}, { proposals: odd })));
const noChecks = { [k("2. The next one")]: "its breach lies in what a session thinks", [k("Its own item")]: "x", [k("A new rule")]: 5 };
ok(JSON.stringify(asked({}, { noChecks })) === JSON.stringify([k("Its own item"), k("A new rule")]), "why no check can read the breach names one, given in two words at least; a mark alone or no text does not", JSON.stringify(asked({}, { noChecks })));

// A whole check beside a rule's own admission of a gap (#2183), even without --base.
{
  const ruleset = "GitHub's ruleset on the default branch", shape = "check: scripts/shape.mjs";
  const file = [
    `**Approval.** Wait. Held, in part, by ${ruleset}; that an agent never approves, by nothing yet.`,
    "- **Not run.** Count it. Held, in\n  part, by the shape check and by the record.",
    "- **Plain.** Held in part by the shape check.",
    "- **Gap.** Held by `scripts/shape.mjs`; the rest, by\n  nothing yet.",
    "- **Postfix.** Held by the shape check, in part.",
    "- **Empty.** Held by nothing yet.",
    "- **Higher right.** Held, for changes to the floor, by the description check; for the other yeses, by nothing yet.",
    "- **Milestones.** Held by the description check (`scripts/pr-description.mjs`, with `scripts/milestones.mjs`),\n  in part: it checks the heading.",
    "- **Project.** Held in a project by the check; the rest, by nothing yet.",
    "- **Challenge.** Held, in part, where a check reads the list.",
    "- **Effect.** Held by the check, for its length, in part; the rest needs judgment.",
    "- **Copy.** Held by the copies check, once a rule stands in both places, in part.",
    "- **Aside.** Held by the check (tested in part by another check).",
    "- **Detail.** Held by the check, which matches a heading, in part.",
    "- **Whole.** Held by the shape check. An example says it is held in part, by nothing yet.",
    "- **Parent.** A separate rule follows.",
    "  - **Nested.** Held in part by a check.",
    "**Examples.** Read \"One. Held by nothing yet.\" and `Two. Held in part by a check.`.",
    "> Example. Held in part by another check.",
    "```", "Held in part by another check.", "```",
    "**Mixed.** Held in part by the first check.",
    "**Another.** Held in part by the audit and in full by the shape check.",
  ].join("\n");
  const partial = ["Not run", "Plain", "Postfix", "Higher right", "Milestones", "Project", "Challenge", "Effect", "Copy"];
  const inspect = suffix => holders(project({
    ...Object.fromEntries(partial.map(lead => [k(lead), shape + suffix])),
    [k("Approval")]: `check: ${ruleset}${suffix}`, [k("Gap")]: [shape + suffix], ...(!suffix && { [k("Empty")]: shape }),
    [k("Parent")]: shape, [k("Aside")]: shape, [k("Detail")]: shape, [k("Whole")]: shape, [k("Another")]: shape,
    [k("Examples")]: shape, [k("Mixed")]: [shape, "check: scripts/a-check.mjs, in part"],
  }, { "tasks/x.md": file, "scripts/shape.mjs": "" }), []).wrong;
  const wrong = inspect("");
  const gaps = ["Approval", "Gap", "Empty", ...partial];
  ok(wrong.length === gaps.length && gaps.every(lead => wrong.some(w =>
    w.includes(entryFile(k(lead))) && w.includes(k(lead)) && w.includes(", in part") && mended(`FAIL ${w}`))),
    "the approval (#2168) and not-run (#2190) gaps and an explicit unheld remainder each name the entry and mend", wrong.join("\n"));
  const fixed = inspect(", in part");
  ok(!fixed.length, "partial and mixed entries pass, and examples, other sentences and nested rules cannot qualify a whole check", fixed.join("\n"));
}

// ---- on a scratch git repository, its entries and proposals as files ----
const env = { ...withoutGitVars(), GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid", GIT_CONFIG_GLOBAL: path.join(tmp, "none"), GIT_CONFIG_NOSYSTEM: "1" };
const git = (dir, ...args) => gitExec(args, { cwd: dir, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const dir = project({ "tasks/x.md: 1. A rule of a paragraph": "check: scripts/a-check.mjs" });
git(dir, "init", "-q", "-b", "main"); git(dir, "add", "-A"); git(dir, "commit", "-q", "-m", "the base");
fs.writeFileSync(path.join(dir, "tasks", "x.md"), changed);
git(dir, "commit", "-q", "-am", "the change");
const at = () => unnamedAt(dir, "HEAD^1", holders(dir, []));
const first = at();
ok(first.length === 3 && first.every(w => /^".+" is added or changed here and names nothing that holds it\. Mend: /u.test(w)) && first.some(w => w.includes(`scripts/holders/${entryFile(k("A new rule"))}`) && w.includes(`reports/unheld/${entryFile(k("A new rule"))}`)) && mended(first.map(w => `FAIL ${w}`).join("\n")),
  "each rule the change adds or changes that names none fails once, its mend naming the entry and the proposal to write", first.join("\n"));
const entry = (key, part) => fs.writeFileSync(path.join(dir, "scripts", "holders", entryFile(key)), JSON.stringify({ rule: key, ...part }));
entry(k("2. The next one"), { noCheck: "its breach lies in what a session thinks" });
entry(k("Its own item"), { holder: "check: scripts/a-check.mjs, in part" });
fs.mkdirSync(path.join(dir, "reports", "unheld"), { recursive: true });
fs.writeFileSync(path.join(dir, "reports", "unheld", entryFile(k("A new rule"))), JSON.stringify({ rule: k("A new rule"), mark: "check", by: "#41", why: "a script reads it" }));
ok(at().length === 0 && holders(dir, []).wrong.length === 0, "and each passes once its entry gives why no check can read it or names a check, or its proposal names the issue filed", [...at(), ...holders(dir, []).wrong].join("\n"));
const bad = unnamedAt(dir, "no-such-commit", holders(dir, []));
ok(bad.length === 1 && /^the base "no-such-commit" is no commit the checkout holds/u.test(bad[0]) && mended(`FAIL ${bad[0]}`), "a base the checkout does not hold fails, saying its mend", bad.join("\n"));
// A proposed case is not a holder. A registered one, or a recognised check, conflicts even in part.
const why = "a session alone sees it", second = k("2. The next one"), item = k("Its own item");
entry(item, { holder: "check: scripts/a-check.mjs, in part", noCheck: why });
const conflicts = holders(dir, [{ name: "sample", holds: [second], inPart: [second] }]).wrong;
ok(conflicts.length === 2 && [item, second].every(key => conflicts.some(w => w.includes(entryFile(key)) && w.includes("noCheck") && mended(`FAIL ${w}`))),
  "a check and a staged case each fail beside noCheck with the file and mend", conflicts.join("\n"));
entry(item, { holder: "audit", noCheck: why });
entry(second, { holder: "describes", noCheck: why });
ok(!holders(dir, []).wrong.length, "neither an audit nor a description is a check or staged case");
entry(k("Gone"), { noCheck: "its breach lies in what a session thinks" });
entry(k("Numbered"), { noCheck: 3 });
const wrong = holders(dir, []).wrong;
ok(wrong.length === 2 && wrong.some(w => w.includes("(\"noCheck\") names \"tasks/x.md: Gone\", which is no rule")) && wrong.some(w => /"noChecks", ".*" must be string\. Mend: /u.test(w)) && mended(wrong.map(w => `FAIL ${w}`).join("\n")),
  "a \"noCheck\" whose key is no rule, and one that is no string, each fail with its mend", wrong.join("\n"));

// ---- on the core's own ----
const self = unnamedAt(root, "HEAD", holders());
ok(self.length === 0, "the core's own rules against its own head name nothing new", self.join("\n"));
const none = unnamedAt(root, undefined, holders());
ok(none.length === 1 && /^the base "" is no commit/u.test(none[0]) && mended(`FAIL ${none[0]}`), "with no base given, it fails, saying its mend", none.join("\n"));

// ---- the base, as the command line gives it ----
const forms = [[["node", "h", "--base", "X"], "X"], [["node", "h", "--base=X"], "X"], [["node", "h", "--list", "--base=X", "--own"], "X"], [["node", "h", "--base"], ""], [["node", "h", "--base="], ""], [["node", "h"], null], [["node", "h", "--basex"], null]];
const misread = forms.filter(([argv, want]) => baseOf(argv) !== want);
ok(misread.length === 0, "--base <commit> and --base=<commit> give the commit, either form with none gives \"\" (which then fails), and no --base gives none", JSON.stringify(misread));

// ---- what the printer gives for each kind of failed run ----
const fixture = scratch("holders-rule-test-");
const printed = base => fixture.run(fixture.core, "scripts/printer.mjs", process.execPath, "scripts/holders.mjs", "--base", base);
const invalid = printed("no-such-commit");
ok(invalid.status === 1 && /the base "no-such-commit" is no commit/u.test(invalid.out) && mended(invalid.out) && !invalid.out.includes("The check scripts/holders.mjs"),
  "an unreadable base on its own gives its mend without rule text", invalid.out);
fs.writeFileSync(path.join(fixture.core, "tasks/fixture.md"), "# Fixture\n\n- **A rule without a holder.** Its text.\n");
fixture.git(fixture.core, "add", "tasks/fixture.md");
fixture.git(fixture.core, "commit", "-qm", "add a rule");
const added = printed(fixture.pin);
ok(added.status === 1 && added.out.includes("is added or changed here and names nothing that holds it") && mended(added.out)
  && added.out.match(/^From `/gmu)?.length === 1 && added.out.includes("**A rule added or changed names what holds it**."),
  "the rule for naming a holder is given whole when only that part of the check fails", added.out);
const gone = "tasks/fixture.md: Gone";
fs.writeFileSync(path.join(fixture.core, "scripts", "holders", entryFile(gone)), JSON.stringify({ rule: gone, holder: "audit" }));
const mixed = printed("no-such-commit");
const fallback = await ruleOf(process.execPath, ["scripts/holders.mjs"], root);
ok(mixed.status === 1 && /the base "no-such-commit" is no commit/u.test(mixed.out) && mixed.out.includes(`names "${gone}", which is no rule`)
  && mended(mixed.out) && fallback && mixed.out.includes(fallback),
  "an unreadable base beside a broken entry keeps both mends and the full set of rules", mixed.out);

console.log(failed ? `${failed} of ${count} failed` : `all ${count} passed`);
process.exit(failed ? 1 : 0);
