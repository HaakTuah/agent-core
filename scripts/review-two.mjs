// Floor rule 3's count for the security-review check (security-review.mjs, beside this file), which it asks too of
// every pull request review-every.mjs names (#2581): whether a pull request
// changes what runs with power beyond its pins, so that it asks two security reviews, with what that reads: the list
// of files whole, what runs by itself with the copy of the core aside, a file that only moves pins, a posted
// printout of comments alone, the queue-only shape, and what power.mjs wrote of light commits and paths with power.
// A part of the check that one who changes it reads alone (#931); code-review-wait.mjs and security-review-record.mjs
// read it too. It reads; it writes nothing. Node's own modules.
import { RUNS } from "./runs-by-itself.mjs";
import { mayRun } from "./power.mjs";
import { WAIT, flat } from "./review-codex.mjs";
import { SHA, named } from "./review-stands.mjs";
import { assigned } from "./review-assessment.mjs";
import { impactOf, missingOf, requiredReview, projectWait } from "./review-every.mjs";
import { CHECKS } from "./review-status.mjs";
import { postedKind } from "./review-comments.mjs";
import { own } from "./own-mend.mjs";

// floor rule 3's two, where what runs with power changed beyond its pins and no proof of comments alone is posted (a
// pure sync needs neither: floor rule 8). What runs with power is `power`, as power.mjs read it (#1134, point 4); where
// it ran and could not read it (null), each changed file that may run (any but text, data and pictures) and each that
// runs by itself beyond .github/ (an agent tool's folder, the install and build files), as power.mjs's mayRun reads them; where it did not run (a
// default branch whose core is older), what runs by itself alone, as that core reads it
const withPower = (file, copy, power) => (power instanceof Set ? [file.filename, file.previous_filename].some((name) => typeof name === "string" && power.has(name))
  : runs(file, copy) || (power === null && [file.filename, file.previous_filename].some((name) => typeof name === "string" && !aside(name, copy) && mayRun(name))));
// and, given `every` (a pull request every review is asked of: review-every.mjs, #2581), the same count whatever it
// changes: Codex's and the revision's reviewer's, or two posted, one after the ready mark
export function floorTwo(verdict, given) {
  if (given.pure === true) return verdict;
  const duties = given.every ? impactOf(given.pull, given.list, flat(given.files), given.checkout, given) : undefined;
  if (duties?.scope > given.ready && Number.isFinite(given.ready) && given.untouched
      && given.power instanceof Set && !given.power.size) {
    return { sha: verdict.sha, done: true, impact: duties.impact, why: "code reader confirmed no security duty on this revision" };
  }
  if (!verdict.done) return verdict;
  return duties === undefined ? earlier(verdict, given) : assessed(verdict, given, duties);
}

function earlier(verdict, given) {
  const { sha, posted, late = posted, review, bound, every = false } = given;
  const three = asksTwo(given);
  if (!three && !every) return verdict;
  const codexDone = review !== null && typeof review === "object" && review.status === "completed";
  // (where Codex's has not run, two posted, one of them after the ready mark, `late`, in its place: #2497; floor rule
  // 3's two keep the count that stood)
  const floor = three ? missingOf({ codexDone, posted, late }) : null;
  const missing = floor ?? (every ? everyMissing(codexDone, given, three) : null);
  if (missing !== null) {
    // (while Codex's runs, where `every` is asked too, its words name the wait that floor rule 3's do not)
    const why = floor !== null && !(every && given.running === true) ? own`floor rule 3 asks two. Mend: the fallback reviewer reviews, posts the second, or comment-only.mjs's printout for ${sha.slice(0, 7)}` : everyWhy(missing, codexDone, given.running === true);
    // a pull request whose head does not hold this check as the default branch does stood before it came: reported
    return bound ? { sha, done: false, why } : { sha, done: true, why: `before this check came, so not waited for: ${why}` };
  }
  return three ? { ...verdict, why: `${verdict.why}; floor rule 3's two are there` } : verdict;
}
// the words of what `every` misses: no posted review of the head beside Codex's completed one, none at all where
// Codex's has not completed, or the second; while Codex's runs (`running`), any of them is to wait for it first, the
// fallback's past point 3's wait (review-codex.mjs's WAIT)
const everyWhy = (missing, codexDone, running) => running ? own`Codex's runs. Mend: start+${WAIT.security / 60000}m, ${CHECKS}`
  : projectWait(missing) ?? (missing !== "posted" ? own`second review due. Mend: fallback ${CHECKS}`
  : codexDone ? own`Codex's alone ran. Mend: ${CHECKS}` : own`security review not posted. Mend: ${CHECKS}`);
// The adopted assessment replaces the earlier path trigger only with complete inputs.
// Require the head for a consequential duty. A light path does not prove the effect unchanged.
function assessed(verdict, given, duties) {
  const { pull, files, power, bound, running } = given;
  if (!duties || !(power instanceof Set) || !Array.isArray(files) || !whole(pull, files))
    return { ...verdict, done: !bound, why: projectWait("scope") };
  const pair = duties.security === 2;
  const done = duties.prior.includes("security"); // a reverified earlier pair only
  // Power proves only that a commit is light. The assessment must also confirm
  // that the earlier single reading still covers this duty on the new revision.
  const standing = (given.standing ?? []).filter(c => c.id === duties.coverage || named(c.body).some(at => given.chain?.has(at)));
  const missing = everyMissing(done, { ...given, standing }, pair, pair, duties);
  if (missing === null) return { ...verdict, impact: duties.impact };
  return { ...verdict, done: !bound, why: everyWhy(missing, done, running === true) };
}

// whether floor rule 3 asks two: what runs with power changed beyond its pins (a list cut short counts so), and no
// printout of comments alone is posted for the head
const asksTwo = ({ sha, pull, files, posted, copy, power }) => files !== undefined && (!whole(pull, files) || flat(files).some((file) => withPower(file, copy, power) && !pinsAlone(file))) && !posted.some((comment) => commentsAlone(comment.body, sha));
// what `every` asks (review-every.mjs's missingOf): reviews and never notes, each standing for the head (`standing`),
// the one after the ready mark among them (`waited`: of those `late`, while Codex's runs, the ones past point 3's wait,
// which floor rule 3's own count does not ask); while Codex's runs the caller gives only those posted after it began,
// since a stalled Codex's is not told from a running one (floor rule 8)
const isReview = (comment) => postedKind(comment.body) === "security";
const everyMissing = (codexDone, { sha, pull, ready, power, posted, late = posted, waited = late, standing = posted }, three, exact = false, duties = undefined) => {
  const clear = standing.filter(comment => isReview(comment) && (!exact || named(comment.body).includes(sha)));
  const stands = assigned(duties, "security", clear);
  return requiredReview(pull, "security", { ready, codexDone, posted: stands, late: stands.filter((comment) => waited.includes(comment)), standing: stands },
    three || !(power instanceof Set));
};

// whether a pull request's files are those of a queue-only one, which its caller proved with queue-only.mjs (#750): the
// list whole, one file, Markdown, none of what runs by itself; scripts/code-review-wait.mjs reads it too
export const queueOnly = (pull, files, copy) => files !== undefined && whole(pull, files) && flat(files).length === 1 && /\.md$/iu.test(String(flat(files)[0].filename)) && !runs(flat(files)[0], copy);
// whether GitHub gave every file the pull request changes (it gives at most 3000): a list cut short is read as one
// that changes what runs by itself, never as one that does not
export const whole = (pull, files) => Number.isInteger(pull.changed_files) && pull.changed_files >= 0 && flat(files).length >= pull.changed_files;
// what runs by itself, as comment-only.mjs reads it, the copy of the core aside (only a sync changes it, and its code
// passed its reviews in the core's own pull request: floor rule 8), under core/ or the path the default branch's manifest
// names (`copy`, core-path.mjs's copyHeld, given by the script's caller); a file moved counts on either side
const runs = (file, copy) => [file.filename, file.previous_filename].some((name) => typeof name === "string" && !aside(name, copy) && RUNS.test(name));
// (a name under the copy: none where the caller found no copy, null, as in the core's own repository; core/ where a caller
// gives none, undefined, as an older default branch's does)
const aside = (name, copy) => copy !== null && name.startsWith(copy ?? "core/");
// a `uses:` line pinned to a whole SHA, with the note after it if any: [the line with the pin and note set aside]
const USES = /^(\s*(?:-\s+)?["']?uses["']?\s*:\s*["']?[^\s"'@#]+@)[0-9a-f]{40}(["']?)(?:\s+#\s*[\w.+-]*)?$/u;
// whether a file, as GitHub's API gives it among a pull request's files, only moves pins: changed in place, and in
// each hunk of its patch the removed and added lines pair one to one, each pair a `uses:` line whose whole SHA moved
// and that differs in nothing else but the note after it, a version's word (a patch GitHub leaves out, a file too
// large, is no proof); or, given another pattern, lines it reads alike once its groups alone are kept
export function pinsAlone(file, pinned = USES) {
  if (file?.status !== "modified" || typeof file.patch !== "string" || file.patch === "") return false;
  const hunks = [];
  for (const line of file.patch.split("\n")) {
    if (line.startsWith("@@")) hunks.push({ "-": [], "+": [] });
    else if (hunks.length && (line[0] === "-" || line[0] === "+")) hunks.at(-1)[line[0]].push(line.slice(1));
  }
  const bare = (line) => pinned.exec(line)?.slice(1).join("\u0000");
  const pin = (line) => /(?<![0-9a-f])[0-9a-f]{40}(?![0-9a-f])/u.exec(line)?.[0];
  return hunks.length > 0 && hunks.every((hunk) => hunk["-"].length === hunk["+"].length
    && hunk["-"].every((line, i) => bare(line) !== undefined && bare(line) === bare(hunk["+"][i]) && pin(line) !== pin(hunk["+"][i])));
}
// whether a posted review holds what comment-only.mjs printed on this head: comments and steps' names alone
const ALONE = /^[^\S\n\r\u2028\u2029]*(?:comments and steps' names alone in \.github\/|nothing changed in \.github\/)/mu;
export const commentsAlone = (body, sha) => typeof body === "string" && ALONE.test(body) && new RegExp(`^[^\\S\\n\\r\\u2028\\u2029]*checked head ${sha}(?![0-9a-f])`, "mu").test(body);

// the commits power.mjs read as light, from the file it wrote (POWER, set by the workflow where it ran), or undefined
// where it did not run or wrote no list, so that a review stands as before
export function lightOf(file, read) {
  if (!file) return undefined;
  const light = read(file)?.light;
  return Array.isArray(light) ? light.filter((at) => typeof at === "string" && SHA.test(at)) : undefined;
}
// the paths power.mjs read as running with power, from the same file: a Set, null where it wrote none it could read,
// or undefined where it did not run
export function powerFilesOf(file, read) {
  if (!file) return undefined;
  const power = read(file)?.power;
  return Array.isArray(power) && power.every((name) => typeof name === "string") ? new Set(power) : null;
}
