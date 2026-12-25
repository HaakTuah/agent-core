// The short form of the pruning list (#2552). Use the same decisions, order and counts as the full list.
// Leave room in GitHub's 65,536 characters for the session's opening and attribution.
import { UNHELD } from "./pruning-record.mjs";

const LIMIT = 64000;
const FULL = "Run `node scripts/pruning.mjs --full` at this pruning's revision for every proposal, reason, form and number.";

// A rule named twice (first for its proposal, then for its judgement) gets a short reference on its second mention.
export function proposal(refs, key, where, x, by, harm, form) {
  const ref = `U${refs.unheld.size + 1}`;
  refs.unheld.set(key, ref);
  const issue = by ? ` ${by}` : ["case", "check"].includes(x?.mark) ? " (no issue)" : "";
  const reason = String(x?.why ?? "").trim() ? "" : ", missing reason";
  const how = x ? `${x.mark}${issue}${form}${reason}` : `no proposal${form}`;
  const warning = harm && !["case", "check"].includes(x?.mark) ? " (rare and severe harm, check or case only)" : "";
  return `- ${refs.indexed ? ref : `${ref} ${key}`} — ${where}, ${how}${warning}`;
}

export function byReason(unjudged, refs) {
  const lines = [];
  const position = new Map(unjudged.map((x, i) => [x, i + 1]));
  for (const [why, rules] of Map.groupBy(unjudged, x => x.why)) {
    const repeated = rules.filter(r => refs.unheld.has(r.key)).map(r => refs.unheld.get(r.key));
    lines.push(`- Not judged (${rules.length}) because ${why}.`);
    if (repeated.length) lines.push(`  - ${repeated.join(", ")}`);
    for (const r of rules) if (!refs.unheld.has(r.key)) lines.push(`  - ${refs.indexed ? `N${position.get(r)}` : r.key}`);
  }
  return lines;
}

const LEGEND = [
  "- The first no decides a move from a start to reading on need (step 1) or removal to the archive (step 2, only if nothing changed after a move). Two yeses mean it stays and may be made cheaper, costliest first.",
  '- Decision | changes what happens? possible delivery? (sources for change) | when, bytes × merged PRs = estimated span bytes, check seconds, bugs, review rounds, citations | number if named. For need, count only PRs listing the file under "Read for it:". For start and tool, assume one copy per PR (the tool maximum). Positive rounds are lower bounds and ? means uncounted.',
];

export function decisions(rows, refs, now, numbers) {
  if (!rows.length) return [];
  return [...LEGEND, ...rows.map(({ r, a, s }, i) => {
    const c = a.cost, prs = c.where === "need" ? c.picks : c.merged;
    const number = numbers[r.key] ? ` | ${numbers[r.key]}` : "";
    const rule = refs.indexed ? `J${i + 1}` : refs.unheld.get(r.key) ?? r.key;
    const why = a.changes.sources ? ` (${a.changes.sources.join(", ")})` : "";
    return `- ${rule} — ${s.step} | ${a.changes.answer} ${a.reaches.answer}${why} | ${c.where} ${c.size}×${prs ?? "?"}=${c.read ?? "?"} ${c.seconds ?? "?"}s ${c.bugs ?? "?"} ${c.rounds ?? "?"} ${now.cited?.[r.key] ?? 0}${number}`;
  })];
}

// Never cut a line or silently omit a tail if a later record outgrows even the short form.
export function note(full, render, counts) {
  const lines = render();
  if (full || lines.join("\n").length <= LIMIT) return lines;
  for (const indexed of [false, true]) {
    const brief = render({ unheld: new Map(), indexed });
    const lookup = indexed ? " U and J number the no-holder and decision rows respectively in that list. N gives the position on the line for rules the record cannot judge. All start at 1." : "";
    brief.splice(-1, 0, `- ${FULL}${lookup} Find a proposal by its rule key in \`${UNHELD}/\`. Role and start mark role startup. Tool assumes startup based on the file path. Need means on demand. Actual reading is unknown. Find form or noForm there and noCheck in the rule's entry in \`scripts/holders/\`.`);
    if (brief.join("\n").length <= LIMIT) return brief;
  }
  return [`- This pruning exceeds one note even in short form. ${FULL}`, ...counts];
}
