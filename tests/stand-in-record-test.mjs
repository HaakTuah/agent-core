// Tests of the stand-in's record (stand-in-record.mjs): what reads as a verdict, its kind and sureness, how the owner's
// marked answers are set against the verdict before them, the printed lines, the open ideas that lack a verdict, and
// a title's control characters. Node's own modules only; the calls to
// git and gh are the program's own and are not made here.
//
//   node tests/stand-in-record-test.mjs
import { byAgent, entry, lacking, plain, print, recordOf, tally, verdict } from "../scripts/stand-in-record.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

ok(same(verdict("**The stand-in's verdict: yes, SURE.** Build it when"), { kind: "yes", sure: "sure" })
  && same(verdict("Stand-in's verdict: later (unsure). - The aim"), { kind: "later", sure: "unsure" })
  && same(verdict("**The stand-in's verdict, updated: yes (sure)**, as the rest"), { kind: "yes", sure: "sure" })
  && same(verdict("\n\nThe stand-in’s verdict: no."), { kind: "no", sure: "unmarked" }), "a verdict's kind and sureness, in the forms sessions have written");
ok(verdict("Queued, since the stand-in's verdict is a sure yes") === null && verdict("Not queued: the stand-in's verdict is unsure") === null
  && verdict("The stand-in's verdict matched the owner's answer.") === null, "a comment that only speaks of a verdict is none");
ok(verdict("<!--\nThe stand-in's verdict: yes, sure.\n-->\nBuilt.") === null && verdict("```\nThe stand-in's verdict: yes, sure.\n```\nBuilt.") === null
  && same(verdict("<!-- a note -->\nThe stand-in's verdict: yes, sure."), { kind: "yes", sure: "sure" }), "a verdict hidden from the reader, in an HTML comment or a fenced block, is none; one after a comment is read");
ok(verdict("A first line about something else.\n**The stand-in's verdict: yes, sure.**") === null && verdict(null) === null, "only the first line counts, so a quote further down is no verdict");
ok(verdict("> The stand-in's verdict: yes, unsure.\n\nBuilt. The stand-in's verdict matched.") === null && same(verdict("The stand-in's verdict: later, not sure."), { kind: "later", sure: "unsure" }),
  "a first line that quotes a verdict is none, and \"not sure\" is unsure");

const c = (issue, at, body, writer = true) => ({ issue, at, body, writer });
const t = tally([
  c("7", "2026-11-12T17:00:00Z", "The stand-in's verdict matched the owner's answer."), // (given out of order)
  c("7", "2026-11-12T16:00:00Z", "**The stand-in's verdict: yes, UNSURE.** A look."),
  c("8", "2026-11-12T16:00:00Z", "**The stand-in's verdict: later, unsure.**"),
  c("8", "2026-11-12T16:30:00Z", "**The stand-in's verdict, updated: yes (sure)**"),
  c("8", "2026-11-13T09:00:00Z", "From the owner's design session: no. The stand-in's verdict missed."),
  c("9", "2026-11-12T16:00:00Z", "**The stand-in's verdict: yes, sure.**", false),
  c("9", "2026-11-13T09:00:00Z", "The stand-in's verdict matched.", false),
  c("10", "2026-11-13T09:00:00Z", "The stand-in's verdict matched."),
]);
ok(same(t.verdicts, { "unsure yes": 1, "unsure later": 1, "sure yes": 1 }), "every verdict counts, an updated one too", JSON.stringify(t.verdicts));
ok(same(t.answers, { matched: { unsure: 1, "no verdict seen": 1 }, missed: { sure: 1 } }), "an answer is set against the issue's last verdict before it; none from another account counts", JSON.stringify(t.answers));
ok(print(t, "some-one/x") === "The stand-in's record in some-one/x, from 8 comments:\n  verdicts on ideas: 3 (sure yes 1, unsure later 1, unsure yes 1)\n  the owner's answers marked: 3, matched 2 (no verdict seen: 1 of 1; sure: 0 of 1; unsure: 1 of 1)", "the printed record", print(t, "some-one/x"));
ok(print(tally([]), "some-one/x") === "The stand-in's record in some-one/x, from 0 comments:\n  verdicts on ideas: 0\n  the owner's answers marked: 0, matched 0", "an empty record prints its zeros");

// #3381: a reminder can precede a real answer. Count reports, never mentions or the number of points covered.
const reminder = "Please record later whether the stand-in's verdict matched or missed.";
const match = "The stand-in's verdict matched", miss = "The stand-in's verdict missed";
const reports = (...bodies) => tally(bodies.map((body, at) => c("1", at, body))).answers;
ok(same(reports(reminder, `${miss}.`), { matched: {}, missed: { "no verdict seen": 1 } }),
  "only the later miss counts without a prediction");
ok(same(reports("The stand-in's verdict: yes, unsure.", reminder, `${miss}.`), { matched: {}, missed: { unsure: 1 } }),
  "the reminder gives no extra answer to an unsure prediction");
for (const body of [
  `${match} or missed: report this later.`, `${miss}/matched`, `${match}?`, `${miss} and matched.`,
  `${match} (or missed).`, `${miss} the owner's answer?`, `Example:\n\n${match}.`,
  `${miss}, or matched.`, `${match} but ${miss}.`,
  `Please record later whether\n${match}.`, `${match}\nor missed.`,
  `Examples:\n${match}.\n${miss}.`, `    ${match}.\n    ${miss}.`,
  `Example: ${match}.`, `- Say "${miss}" or "matched".`, `“${match}.”`, `\`${miss}.\``,
  `> From an earlier reply. ${match}.`, `    ${miss}.`, `<!--\n${match}.\n-->`, `~~~\n${miss}.\n~~~`,
  `${match}.\n${miss}.`, `${miss}. ${match}.`, [match], null,
]) ok(same(reports(body), { matched: {}, missed: {} }), "no answer from " + JSON.stringify(body));
ok(same(reports(`From a builder session:\n\n${match} on each (yes, unsure).\n- One\n- Two\n${match}.`,
  `Example: "${miss}."\n${match} (yes, unsure).`, `- ${match} and the owner confirmed it.`),
  { matched: { "no verdict seen": 3 }, missed: {} }),
  "keep separate reports on the same issue, one per comment, even after a quoted opposite");
ok(same(reports(`Updated:\r\n> ${match}.\r\n\r\n**The stand-in’s verdict MISSED:** it was unsure.`,
  `<!-- ${match}. -->\n${miss} this time.`, `Examples:\n> ${match}.\n> ${miss}.\n\n${miss}.`),
  { matched: {}, missed: { "no verdict seen": 3 } }),
  "keep a later report after a quotation or hidden text");

// Both public routes must agree on each result, including after an unsure prediction.
const prediction = "The stand-in's verdict: yes, unsure.";
function checkReport(body, outcome) {
  const summary = tally([c("1", 0, prediction), c("1", 1, body)]);
  const report = recordOf("o/r", "o", false, (route, jq, keep) =>
    [prediction, body].map((text, at) => keep(["1", at, "o", text])).filter(Boolean));
  const expected = { matched: {}, missed: {} };
  if (outcome) expected[outcome].unsure = 1;
  ok(same(summary.answers, expected) && report === print(summary, "o/r"),
    `both readers give ${outcome ?? "no answer"} for ${JSON.stringify(body)}`, JSON.stringify({ summary, report }));
}
for (const [open, close] of [["“", "”"], ['"', '"']]) {
  const quote = `${open}The owner answered.\n${match}.${close}`;
  checkReport(quote, null);
  checkReport(`${quote}\n\n${miss}.`, "missed");
}
// A completed quotation can precede a new report. A quoted modifier
// still qualifies the heading. Soft wraps change neither reading.
for (const [open, close] of [["“", "”"], ['"', '"'], ["‘", "’"], ["'", "'"]]) {
  const list = `Examples:\n- ${match}.\n\n`;
  const update = `${open}${match}.${close} Correction: ${miss}.`;
  checkReport(list + update, "missed");
  checkReport(`${match}.\n\n${list}${update}`, null);
  checkReport(list + "  " + update, null);
  checkReport((`> Draft.\n${list}  ${update}`).replaceAll("\n", "\r\n"), null);
  const example = `Example:\n\n${open}${match}.${close}`;
  const request = `${example} Please record later whether\n- ${match}.`;
  const quotedRequest = `Please record later:\n${open}The owner answered.\n\n${match}.${close}`;
  checkReport(`${example} Correction: ${miss}.`, "missed");
  checkReport(`${match}.\n\n${example} Correction: ${miss}.`, null);
  for (const body of [request, quotedRequest]) {
    checkReport(body, null);
    checkReport(`${body}\n\nCorrection: ${miss}.`, "missed");
  }
  for (const gap of [" ", "\n"]) {
    const quoted = `${open}${match}.${close}`;
    checkReport(`${quoted}${gap}Correction: ${miss}.`, "missed");
    checkReport(`${quoted}${gap}${miss}.`, "missed");
    const proposed = `${open}Possible${close}${gap}answer: ${match}.`;
    checkReport(proposed, null);
    checkReport(`${proposed}\n\n${miss}.`, "missed");
  }
}
checkReport(`“The owner answered.\n${miss}!” ${match}.`, "matched");
checkReport(`‘The stand-in’s verdict missed?’\nAnswer: ${match}.`, "matched");
checkReport(`Example: "${match}". ${miss}.`, "missed");
checkReport(`“A sentence. Possible”\nanswer: ${match}.`, null);
checkReport(`“Possible”\nanswer:\n${match}.\n\n${miss}.`, "missed");
checkReport(`${match}. “A past example.” Correction: ${miss}.`, null);
checkReport(`${match}: the owner asked “Really?”`, "matched");
for (const separator of [", ", ",\n", "; ", " — ", " (", "; (", ":\n", "\n- ", ",\n- "]) {
  const condition = `${match}${separator}if the owner agrees${separator.endsWith("(") ? ")" : ""}.`;
  checkReport(condition, null);
  checkReport(`${condition} ${miss}.`, "missed");
  checkReport(condition.replace("if", "only if"), null);
}
checkReport(`${match} only if the owner agrees tomorrow.`, null);
checkReport(`${miss}. Only if the owner agrees should we proceed.`, "missed");
checkReport(`${match} only in part.`, "matched");
checkReport(`${match}, iffy reasoning aside.`, "matched");
checkReport(`${miss}, but only narrowly.`, "missed");
for (const gap of [`~~~\n${match}.\n~~~`, `> ${match}.`]) checkReport(`Background\n${gap}\n${miss}.`, "missed");
checkReport(`${miss}. If the owner later changes the answer, please record it.`, "missed");
for (const gap of [" ", "\n"]) {
  checkReport(`Example:${gap}“${match}.” Correction: ${miss}.`, "missed");
  checkReport(`Example:${gap}“${match}.” Please report later:\n${miss}.`, null);
}
for (const wrap of [" ", "\n", "\n\n", "\n- "]) {
  const request = `If the owner agrees, record:${wrap}${match}.`;
  checkReport(request, null);
  checkReport(`${request}\n\n${miss}.`, "missed");
  checkReport(`The owner confirmed:${wrap}${match}.`, "matched");
  checkReport(`From an auditor, on #7:${wrap}${miss}.`, "missed");
  checkReport(`From the scheduled look, on #7:${wrap}${match}.`, "matched");
}
for (const lead of ["Please record later:", "If the owner agrees,\nuse these words:", "If the owner agrees,\nAnswer:",
  "From an auditor, on #7: When the owner answers, write:", "Examples:\n- If the owner agrees,\nuse these words:",
  "Examples:\n- Suggested text\nAnswer:", "Reminder: If the owner approves v2.1, record:",
  "Read this. If the owner agrees, record:", "Record later:", "After the owner replies, record:",
  "When the owner decides:", "Once the owner agrees:"]) {
  const example = `${lead}\n${match}.`;
  checkReport(example, null);
  checkReport(`${example}\n\n${miss}.`, "missed");
}
checkReport(`Examples:\n- If the owner agrees,\n\n  use these words:\n\n  ${match}.`, null);
checkReport(`Please record\nlater:\n\n${match}.`, null);
checkReport(`${miss}. If the owner changes the answer, record:\n${match}.`, "missed");
checkReport(`From the scheduled look, on #7: Answer: ${match}.`, "matched");
checkReport(`From the owner’s adviser session: ${miss}.`, "missed");
checkReport(`From an auditor, on #7: ${match}. Correction: ${miss}.`, null);
checkReport(`From an auditor, on #7: ${match} or missed.`, null);
checkReport(`Update:\n${miss}.`, "missed");
checkReport(`The owner confirmed the fix:\n${match}.`, "matched");
checkReport(`The owner replied. ${miss}:\nThe owner agreed with the reviewers.`, "missed");
checkReport(`The owner answered. Answer:\n${match}.`, "matched");
checkReport(`When the owner was asked, we noted the result:\n${miss}.`, "missed");
checkReport(`“The owner answered:\n${match}.”\n\n${miss}.`, "missed");
checkReport(`If the owner agrees:\nAnswer:\n\n${match}.`, null);
checkReport(`Please record the result: ${match}.`, null);
checkReport(`Example answer: ${miss}.`, null);
checkReport(`An example result:\n${match}.\n\n${miss}.`, "missed");
checkReport(`Example: "${match}."\n\n${miss}.`, "missed");
checkReport(`Example: \`${match}.\`\n\n${miss}.`, "missed");
checkReport(`When the owner replies later:\n\n${miss}.`, null);
checkReport(`The stand-in's\nverdict\nmissed.`, "missed");
// A heading qualifies its whole example, whatever the verb or layout.
// Check both false marks and real reports lost to a false conflict.
for (const [heading, observed] of [
  ["Possible answer", false], ["Reminder to record the result", false], ["Please report later", false],
  ["The owner may reply", false], ["Potential result", false], ["If confirmed, answer", false],
  ["From an auditor: Suggested correction", false], ["Please report tomorrow", false],
  ["Observed answer", true], ["The owner's answer", true], ["The owner confirmed the result", true],
  ["The owner answered yes", true], ["From an auditor: Final result", true],
]) {
  for (const gap of [" ", "\n", "\n\n", "\n- "]) {
    const report = `${heading}:${gap}${match}.`;
    checkReport(report, observed ? "matched" : null);
    checkReport(`${report}\n\n${miss}.`, observed ? null : "missed");
  }
}
checkReport(`**Please report tomorrow:**\n${match}.`, null);
checkReport(`**Observed result:** ${miss}.`, "missed");
checkReport(`Possible answer:\n- ${match}.\n- ${match}.\n\n${miss}.`, "missed");
checkReport(`Possible answer:\n\nAnswer:\n\n${match}.\n\n${miss}.`, "missed");
checkReport(`“Possible” answer: ${match}.`, null);
checkReport(`The owner has confirmed:\n${miss}.`, "missed");
checkReport(`Recorded result:\n${match}.`, "matched");
checkReport(`Please note the result\n\n${miss}.`, "missed");
checkReport(`When asked, the owner said yes\n\n${match}.`, "matched");
// The whole heading distinguishes an observed result from a request. A soft
// wrap anywhere in it must not change either a report or a conflict.
for (const heading of ["Please note the result:", "When asked, the owner said no:", "The owner said no:",
  "Record of the owner's answer:", "When the owner answered, we recorded this result:", "The owner confirmed:"]) {
  for (const text of [heading, heading.replaceAll(" ", "\n")]) {
    checkReport(`${text}\n${miss}.`, "missed");
    checkReport(`${match}. ${text}\n${miss}.`, null);
    checkReport(`${text} ${miss}.`, "missed");
    checkReport(`${match}. ${text} ${miss}.`, null);
  }
}
for (const request of ["Please record this answer\nlater:", "Please record\nthis answer\nlater:",
  "Please\nrecord\nthis\nanswer\nlater:", "If the owner\nagrees, use\nthese words:"]) {
  for (const gap of ["\n", "\n\n", "\n- "]) {
    const example = `${request}${gap}${match}.`;
    checkReport(example, null);
    checkReport(`${example}\n\n${miss}.`, "missed");
  }
}
// A soft wrap changes neither the scope of the prompt nor where a real report can resume.
for (const wrap of [" ", "\n  ", "\n\n  "]) {
  const example = `Examples:\n- If the owner agrees, say${wrap}${match}.`;
  const choice = `Please record later whether\n- ${match}${wrap}the owner's answer, or\n- ${miss}.`;
  checkReport(example, null);
  checkReport(`${example}\n\n${miss}.`, "missed");
  checkReport(choice, null);
  checkReport(`${choice}\n\n${match}.`, "matched");
  checkReport(`Examples:\n- ${match}${wrap}the owner's answer.\n\n- ${miss}.`, null);
}
for (const body of [
  `Answer: ${match}.`, `Answer:\n${match}.`, `${match}. ${match}.`, `12.  ${match}.`, `* ${match}.`,
  `From a builder session, on #7: ${match}.`, `From the orchestrator: ${match}.`,
  `${match}: the draft missed a detail.`, `Examples:\n${miss}.\n\n${match}.`,
  `${match}: the draft ran long and missed a detail.`, `${match}: both reviewers checked the draft and missed a typo.`,
  `${match}, or so the owner confirmed.`, `${match} and matched again.`, `- ${match}.`,
  `Answer: ${match}: both readers checked whether\nthe draft ran long.`,
  `Examples:\n- ${miss}.\n\n${match}.`,
  `${match}, but not for the reasons it gave.`, `Stand-in's verdict matched, and not by chance.`,
]) checkReport(body, "matched");
for (const body of [
  `~~~\nExample:\n~~~\n${miss}.`, `~~~\n~~~\n${miss}.`, `From a chat session with the owner: The stand-in’s verdict missed.`,
  `${miss}: the owner's answer matched the original plan.`, `+ ${miss}.`, `Correction: ${miss}.`,
  `Example:\n~~~\n${match}.\n~~~\n${miss}.`, `- First point\n2) ${miss}.`,
  `${miss}: the reviewers checked and matched both values.`, `Examples:\n\n${match}.\n\n${miss}.`,
  `${miss}, but not by much.`, `The answer was no:\n${miss}.`,
]) checkReport(body, "missed");
for (const body of [
  `${match}. Correction: ${miss}.`, `${miss}, but ${match}.`, `${match} if the owner agrees.`,
  `${match} or not.`, `**Examples:**\n- ${miss}.`, `An example: ${match}.`,
  `Example:\n\n${match}.\n${match}.`, `${match} is the text to use.`, `-${miss}.`,
  `${match}, or it missed. Please record which after the owner answers.`, `${miss}, but it matched.`,
  `${match} and missed.`, `${miss}: ${match}.`, `- ${match}\n- or missed.`,
  `Please record later whether\n- ${match}\n- or missed.`, `Please record later whether\n- ${match}\n- ${miss}.`,
  `1. ${miss}\n2. or it matched.`, `Examples:\n\n- ${match}.\n- ${match}.`,
  `- ${match}.\n- or missed.`, `1. ${miss}\n\n2. or it matched.`, `${match}; or it missed.`,
  `Please record later whether\n- ${match}.`, `Please record later whether\n- ${match}\n\n- ${miss}.`,
  `${match}. Or ${miss}.`,
  `${match}, or not.`, `${miss}, or\nnot.`, `${miss}, but\nit  matched.`,
]) checkReport(body, null);

const i = (issue, owner = true) => ({ issue, title: issue, owner });
const l = lacking([i("7"), i("8"), i("9"), i("11"), i("12", false)], [
  c("8", "2026-11-12T16:30:00Z", "**The stand-in's verdict, updated: yes (sure)**"),
  c("8", "2026-11-12T16:00:00Z", "**The stand-in's verdict: later, unsure.**"), // (given out of order)
  c("9", "2026-11-12T16:00:00Z", "**The stand-in's verdict: yes, sure.**", false),
  c("11", "2026-11-12T16:00:00Z", "Stand-in's verdict: later (unsure)."),
]);
ok(same(l.none.map(i => i.issue), ["7", "9"]) && same(l.later.map(i => i.issue), ["11"]), "an idea lacks a verdict where none came from a writer; a later is its last", JSON.stringify(l));
ok(l.others === 1 && !l.none.some(x => x.issue === "12"), "an idea another account filed, a member's or a collaborator's too, is left out and counted (floor rule 4)");
const sig = "\n\n---\n_Generated by [Claude Code](https://claude.ai/code)_";
const taken = lacking([i("20", false), i("21", false), i("22", false), i("23", false), i("24", false), i("25", false)], [
  c("20", "2026-11-14T10:00:00Z", "Go ahead with this one."), // (the owner's own comment: no attribution line)
  c("21", "2026-11-14T10:00:00Z", `The owner's yes, relayed by a session.${sig}`), // (an agent's comment under the owner's login)
  c("22", "2026-11-14T10:00:00Z", "Go ahead.", false), // (another account's)
  c("23", "2026-11-14T10:00:00Z", "**The stand-in's verdict: later, unsure.**"), // (a verdict is not taking an idea up)
  c("24", "2026-11-14T10:00:00Z", "Yes, build it."),
  c("24", "2026-11-14T11:00:00Z", "**The stand-in's verdict: later, unsure.**"),
]);
ok(same(taken.none.map(x => x.issue), ["20"]) && same(taken.later.map(x => x.issue), ["24"]) && taken.others === 4,
  "another account's idea the owner's own comment took up is listed, with its verdict; one with only an agent's comment, a verdict or another's comment stays out and is counted", JSON.stringify(taken));
ok(entry(i("20", false)).includes("filed by another account") && !entry(i("7")).includes("another"), "another account's idea is printed marked, the owner's own not");
ok(byAgent(`x${sig}`) && !byAgent("Go ahead.") && byAgent(`${"_ ".repeat(40000)}\n`.repeat(2)) === false, "an attribution line is told from the owner's own words, in time in step with the text");
ok(plain("a\u001b[31mb\nc\u0085d") === "a [31mb c d" && plain(null) === "", "a title loses its control characters");
ok(plain("a\u202eb\u2066c\u200bd\ufeffe\u{E0061}f") === "a b c d e f", "a title loses its format characters, including a supplementary tag");

console.log(`\n${count - failed} of ${count} passed`);
if (failed) process.exit(1);
