// The rounds of review a pull request took (#477), which review-record.mjs, beside this file, prints: each head of the
// pull request a review was asked or posted on is a round, the first among them, and an update from the default branch
// (a merge whose second parent is no commit of the pull request's) counts with the commit before it, as a review of that
// commit stands for it (review-stands.mjs, standsFrom). A round found something blocking where a review on it did.
// It is a count, read at the reviews of the core the owner asks for and at the pruning of the rules, and at the
// orchestrator's wake, where a pull request at round LOOP is named with the files unchanged since (loopOf; #1182), and
// one with a round asked after a round that found nothing blocking (afterCleared; #2043): nothing fails or waits for it. What a comment says (which review it is, the head it names, whether it blocks) review-record.mjs reads;
// this file folds those heads into rounds. Node's own modules.
import { standsFrom } from "./review-stands.mjs";

export const LAST = 30,
  MOST = 5;

// The commit of the pull request's that a SHA names: a whole one, or a short one (seven characters or more) that one
// commit alone starts with; null where none does. `commits`: the pull request's, as GitHub gives them.
export function commitOf(commits, sha) {
  if (typeof sha !== "string" || !/^[0-9a-f]{7,40}$/iu.test(sha)) return null;
  const all = commits.filter(
    (c) => typeof c.sha === "string" && c.sha.startsWith(sha.toLowerCase()),
  );
  return all.length === 1 ? all[0].sha : null;
}

// The head at `at` (an ISO time): the commit its committer made last by then, or null where none was made by then. A
// commit is pushed after it is made, so a review asked between the two is read as on that commit: a round of its own
// only where no review is asked or posted on it afterwards.
export function headAt(commits, at) {
  const when = Date.parse(at);
  let head = null,
    latest = -Infinity;
  for (const c of commits) {
    const made = Date.parse(c.at);
    if (made <= when && made >= latest) {
      head = c.sha;
      latest = made;
    }
  }
  return head;
}

// The rounds of one pull request, from `events` ({ sha, at, blocking }: the commit a review names, else the time it
// was asked or posted) and its commits ({ sha, at, parents: [{ sha }] }): { rounds, blocking }, blocking the rounds in
// which a review found something blocking. An event whose commit cannot be told is left out.
export function roundsOf(events, commits) {
  const heads = roundHeads(events, commits);
  return {
    rounds: heads.length,
    blocking: heads.filter((h) => h.events.some((e) => e.blocking === true)).length,
  };
}

// The rounds of one pull request, as roundsOf reads them, in the order their commits were made: each { sha, events },
// `sha` the commit the round stands on and `events` those read on it.
export function roundHeads(events, commits) {
  const by = new Map(),
    chain = (sha) => [...standsFrom({ commits: commits.length }, commits, sha)].at(-1);
  for (const e of events) {
    const sha = commitOf(commits, e.sha) ?? (e.at ? headAt(commits, e.at) : null);
    if (!sha) continue;
    const round = chain(sha);
    by.set(round, [...(by.get(round) ?? []), e]);
  }
  const order = new Map(commits.map((c, i) => [c.sha, i])),
    made = (sha) => Date.parse(commits[order.get(sha)]?.at) || 0;
  return [...by]
    .map(([sha, es]) => ({ sha, events: es }))
    .sort((a, b) => made(a.sha) - made(b.sha) || order.get(a.sha) - order.get(b.sha));
}

// The round from which a pull request is in a loop (tasks/reviews.md, point 6, "Loops end by themselves"; #1182).
export const LOOP = 4;

// A pull request in a loop: null where its rounds (roundHeads) are fewer than LOOP; else { rounds, files, unread },
// `files` each file a finding of round LOOP or later names (`files` of its events) that has not changed since an
// earlier round, as { file, round, sha }, the earliest such round and its commit, and `unread` the earlier rounds whose
// changes could not be read. `changed(sha)` gives the files changed from that commit to the head (git diff <sha> HEAD:
// a Set, or null where it cannot be told), and is asked once a round, only where a file needs it. Which finding is
// new it does not read: the reviewer says so.
export function loopOf(events, commits, changed) {
  const heads = roundHeads(events, commits);
  if (heads.length < LOOP) return null;
  const named = new Map(); // (each file, and the first round of LOOP or later whose finding names it, from 0)
  heads.forEach((h, i) => {
    if (i + 1 >= LOOP)
      for (const e of h.events) for (const f of e.files ?? []) if (!named.has(f)) named.set(f, i);
  });
  const since = new Map(),
    files = [];
  for (const [file, at] of named)
    for (let j = 0; j < at; j++) {
      if (!since.has(j)) since.set(j, changed(heads[j].sha));
      const set = since.get(j);
      if (set && !set.has(file)) {
        files.push({ file, round: j + 1, sha: heads[j].sha });
        break;
      }
    }
  return {
    rounds: heads.length,
    files,
    unread: [...since].filter(([, set]) => !set).map(([j]) => j + 1),
  };
}

// The rounds asked after one that found nothing blocking (tasks/reviews.md, point 5, "Cleared reviews end the edits";
// #2043, point 2): of `heads` (roundHeads's answer), the number, from 1, of each round whose round before it cleared:
// a review answered in it, and each of its events an ask or a review that answered with nothing blocking (one whose
// count cannot be read clears nothing). Whether a failing check's mend, an update from main with a conflict or a late
// blocking finding explains it, the orchestrator asks the builder: nothing here fails.
const cleared = (h) =>
  h.events.some((e) => e.answered) &&
  h.events.every((e) => e.blocking === false && (e.answered || e.asked));
export const afterCleared = (heads) =>
  heads.flatMap((h, i) => (i > 0 && cleared(heads[i - 1]) ? [i + 1] : []));

// The lines the orchestrator reads at its wake (stalled.mjs), from `loops` as { number, title, rounds, files, unread,
// after } (loopOf's answer, where the pull request is in a loop, and afterCleared's; or { number, title, problem }
// where it could not be read), each naming the mend.
export function loopLines(loops, clean = String) {
  const read = loops.filter((l) => !l.problem && l.files),
    not = loops.filter((l) => l.problem),
    after = loops.filter((l) => !l.problem && l.after?.length);
  const out =
    !read.length && !not.length
      ? [`No pull request at its round ${LOOP} of review or past it.`]
      : [
          ...(read.length
            ? [
                `At round ${LOOP} of review or past it (tasks/reviews.md, point 6, "Loops end by themselves"): ${read.length} open. Its builder files each finding its reviewer says is new, in code an earlier round read and unchanged since, in a follow-up issue for the pull request, and does not fix it there, so that it holds no merge; a security finding, or one a failing test shows, still blocks and is fixed. It chooses, saying which in the pull request: repair the one blocker it names, simplify the approach, or park the work: it stops, the pull request left open, its line "Waits on:" saying what would end the loop, and hands its line back to the orchestrator. The orchestrator escalates a builder that does not.`,
              ]
            : []),
          ...read.map(
            (l) =>
              `  #${l.number} (${clean(l.title)}): ${l.rounds} rounds; files a finding of round ${LOOP} or later names, unchanged since an earlier round: ${l.files.length ? l.files.map((f) => `${clean(f.file)} (since round ${f.round}, ${f.sha.slice(0, 12)})`).join(", ") : "none read"}${l.unread.length ? `; the changes since round${l.unread.length > 1 ? "s" : ""} ${l.unread.join(", ")} could not be read` : ""}`,
          ),
          ...not.map(
            (l) =>
              `  #${l.number} (${clean(l.title)}): its rounds could not be read (${clean(l.problem)})`,
          ),
        ];
  if (after.length)
    out.push(
      `Asked again after a round that found nothing blocking (tasks/reviews.md, point 5, "Cleared reviews end the edits"): ${after.length} open. A cleared pull request takes no push but a nit's fix that needs no review, an update from main, a failing check's mend or the fix of a blocking finding made after it cleared; the orchestrator asks its builder which it was.`,
      ...after.map(
        (l) =>
          `  #${l.number} (${clean(l.title)}): round${l.after.length > 1 ? "s" : ""} ${l.after.join(", ")} of ${l.rounds}`,
      ),
    );
  return out.join("\n");
}

export function median(ns) {
  const s = [...ns].sort((a, b) => a - b),
    m = s.length >> 1;
  return !s.length ? null : s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// The LAST merged before `since` (a day, YYYY-MM-DD), as the last report read them, or null where no day is given.
// `all`: every merge read, as { number, when }, newest first.
const mergedBefore = (all, since) =>
  since
    ? all.filter((m) => Date.parse(m.when) < Date.parse(`${since}T00:00:00Z`)).slice(0, LAST)
    : null;

// The pull requests whose rounds are counted, by number: those counted (`counted`), the last LAST merged, and, given
// `since`, the LAST merged before it.
export const wanted = (counted, all, since) =>
  new Set(
    [...counted, ...all.slice(0, LAST), ...(mergedBefore(all, since) ?? [])].map((m) => m.number),
  );

const one = (n, r) => `#${n}${r.blocking ? ` (${r.blocking} blocking)` : ""}`;
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

// The median over `pulls`' rounds where a review was read, and of how many: "median N over M", or why there is none.
function medianOf(pulls, rounds) {
  const read = pulls
    .map((m) => rounds.get(m.number))
    .filter((r) => r && r.rounds > 0)
    .map((r) => r.rounds);
  return read.length
    ? `median ${median(read)} over the ${read.length} on which a review was read`
    : "no review read";
}

// The lines review-record.mjs prints: `counted` and `all` as wanted() takes them, `rounds` a Map of number to roundsOf's
// answer, or null where the pull request's commits could not be read.
export function roundsLines(counted, all, since, rounds) {
  const read = counted.filter((m) => rounds.get(m.number)?.rounds > 0),
    none = counted.filter((m) => rounds.get(m.number)?.rounds === 0);
  const unread = counted.filter((m) => !rounds.get(m.number));
  const by = new Map();
  for (const m of read) {
    const r = rounds.get(m.number);
    by.set(r.rounds, [...(by.get(r.rounds) ?? []), one(m.number, r)]);
  }
  const last = all.slice(0, LAST),
    before = mergedBefore(all, since);
  const most = last
    .filter((m) => rounds.get(m.number)?.rounds > 0)
    .sort((a, b) => rounds.get(b.number).rounds - rounds.get(a.number).rounds)
    .slice(0, MOST) // (stable: of equal rounds, the newest first)
    .map((m) => {
      const r = rounds.get(m.number);
      return `#${m.number} ${plural(r.rounds, "round")}${r.blocking ? `, ${r.blocking} blocking` : ""}`;
    });
  return [
    'Rounds of review: each head a review was asked or posted on is one, the first among them, an update from the default branch counted with the commit before it; "blocking", the rounds in which a review found something blocking. A count: nothing fails or waits for it.',
    `- of the ${counted.length} pull requests counted: ${medianOf(counted, rounds)}; ${read.filter((m) => rounds.get(m.number).blocking).length} with a round that found something blocking.`,
    ...[...by]
      .sort((a, b) => b[0] - a[0])
      .map(([n, ps]) => `- ${plural(n, "round")}: ${ps.join(", ")}`),
    ...(none.length
      ? [
          `- no review asked or posted that the count reads: ${none.map((m) => `#${m.number}`).join(", ")}`,
        ]
      : []),
    ...(unread.length
      ? [`- not read (GitHub gave no commits): ${unread.map((m) => `#${m.number}`).join(", ")}`]
      : []),
    `- the last ${last.length} merged: ${medianOf(last, rounds)}${!before ? "" : before.length ? `; the ${before.length} merged before ${since}, as the last report read them: ${medianOf(before, rounds)}` : `; none merged before ${since} was read`}.`,
    `- the most rounds among them: ${most.length ? most.join("; ") : "none read"}.`,
  ].join("\n");
}
