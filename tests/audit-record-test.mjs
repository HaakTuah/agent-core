// #558. A fixed question needs a score, regardless of what its evidence says. For the two writers and git see dose-test.mjs.
import { answers, auditRecord } from "../scripts/audit-record.mjs";
import { mended } from "../scripts/mend.mjs";
import { tally } from "../scripts/scratch-core.mjs";
const { ok, done } = tally();
const report = lines => answers(lines.join("\n"), "audit.md");
const rows = Array.from({ length: 13 }, (_, i) => `## Question ${i + 1}\n**Score:** ${i % 4}/3. 42 files.`);
const refused = lines => {
  const { fail } = report(lines);
  return fail && fail.includes("question(s) 6.") && mended(fail);
};
ok(!Object.keys(report(rows)).length, "each scale value passes on a numbered heading with a separate score");
ok(["", "4", "-1", "10", "2.5", "0/4", "none", "../a", "<b>2</b>"].every(s => refused(rows.with(5, `Q6: score: ${s}`))),
  "an empty, nonnumeric, negative, fractional, wrong-scale, path or markup score fails with the question and mend");
ok(refused(rows.with(5, "6. Does any data have two owners? See 2 files and #3.\n<!-- Q6: 3 -->\n```\nQ6: 1\n```")),
  "neither evidence numbers, hidden text nor a fenced sample supply a score");
ok(refused(rows.with(5, rows[2])), "a repeated answer never compensates for another question");
ok(mended(report([]).fail) && /by hand/.test(report(["All thirteen ratings are zero."]).note),
  "an empty file fails, and a prose layout the check cannot tell asks the review to read it");
ok(/by hand/.test(report(["1. 4 paths", "2. 6 systems", "Our ratings follow in prose."]).note)
  && /by hand/.test(report([...rows, "Q1: 3"]).note),
  "incidental numbered prose and conflicting answers stay with the reviewer");
const accepted = lines => !Object.keys(report(lines)).length;
ok(refused(rows.with(5, "Q6: 2 files. Score: 4.")) && accepted(rows.with(5, "Q6: 6 files. Score: 3."))
  && accepted(rows.with(5, "Q6: Score: 2. 6 files.")), "the label gives the score, whichever side the evidence is on");
ok(refused(rows.with(5, "Q6: 4/3 — two owners. Previous score: 2/3."))
  && accepted(rows.with(5, "Q6: 2/3 — two owners. Previous score: 4/3."))
  && refused(rows.with(5, "Q6: Previous score: 2/3.")), "a prior score can neither replace nor supply a current score");
ok(accepted(rows.with(5, "Q6: Previous score: 4/3. Current score: 2/3."))
  && refused(rows.with(5, "Q6: 2 files. Previous score: 2. Score: 4.")), "a labelled current score stands apart from history and counts");
const disputed = report(rows.with(5, "Q6: Score: 2. Score: 3."));
ok(!disputed.fail && /by hand/.test(disputed.note) && accepted(rows.with(5, "Q6: 2/3. Score: 2.")),
  "disagreeing scores on one line need review and agreeing ones pass");
ok(refused(rows.with(5, "Q6: 2 files.")) && accepted(rows.with(5, "Q6: 6 files.\nScore: 2"))
  && /by hand/.test(report(["Q1: 2 files.", "Q2: 6 systems."]).note),
  "a count alone supplies no score and leaves room for a score on the next line");
ok(accepted(rows.with(5, "Q6: 2 — a | b")) && accepted(rows.with(5, "Q6: 2 | two owners"))
  && accepted(rows.with(5, "Q6: 2 — `a | b`")), "a bar in the evidence does not make a table");
const table = score => ["| Question | Score | Evidence |", "|---|---|---|", ...rows.map((_, i) => `| ${i + 1} | ${i === 5 ? score : 2} | 6 files |`)];
ok(["2/4", "2 / 4", "2 /4", "2/ 4"].every(s => refused(table(s)) && refused(rows.with(5, `Q6: Score: ${s}`)))
  && accepted(table("2 / 3")) && accepted(rows.with(5, "Q6: 2 / 3 — evidence")),
  "a table and a numbered answer read the whole scale with or without spaces");
const conflict = report([...rows.slice(0, -1).with(4, "Q5: 4"), "Q6: 3"]);
ok(/by hand/.test(conflict.note) && /question\(s\) 5, 13\./u.test(conflict.fail) && mended(conflict.fail),
  "a conflict on question 6 stays for review but neither covers a missing 13 nor excuses a 4 on question 5");
const held = { day: "2026-11-14", read: 2, listed: 1 };
const base = { baseline: JSON.stringify({ audited: held, listed: {} }) };
const audit = (record, project) => auditRecord({}, base, JSON.stringify(record), () => {
  if (!project) throw new Error("no new audit was recorded");
  return { manifest: project, rules: project };
});
ok(!audit({ listed: {}, audited: { listed: 1, day: held.day, read: 2 } }).fail && !audit({ listed: {} }).fail,
  "reordered fields and a baseline without a new record never regrade an earlier report");
ok(!audit({ audited: { ...held, day: "2027-01-01" } }, "Modules: `code-shape.md`\nNot taken: `cleaning.md` (own audit)").fail,
  "a project that leaves the cleaning module out does not take this audit check");
done("the audit record");
