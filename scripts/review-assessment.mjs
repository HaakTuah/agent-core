// Read the combined Code review itself (#2649). The host identifies the account.
// The session relaying a reading verifies who wrote the change and who reviewed
// it, the reasoning, applicable protections and actual checks behind these lines.
// Last line: yes
// Done: count only matching combined declarations on the revision, with design on rule paths.
import { createHash } from "node:crypto";
import { seen } from "./guards.mjs";
import { INPUTS } from "./rule-files.mjs";
import { blockingOf, otherOf, postedKind, showsRead, stanceOf } from "./review-comments.mjs";
import { pathsOf } from "./review-lines.mjs";
import { declaredSelection, DESIGNED } from "./review-marks.mjs";
import { scoreStop } from "./review-score.mjs";
import { asPosted, counted, writersOf, WRITERS } from "./review-writers.mjs";
import { SHA } from "./review-stands.mjs";
import { codexState, RUNNING } from "./review-codex.mjs";

const effects = ["authority", "protection", "irreversible", "verification"];
export const alias = /^[a-z][a-z0-9-]{0,39}$/u;
const positive = id => Number.isSafeInteger(id) && id > 0;
const rulePath = path => path === INPUTS || DESIGNED.test(path) || /^(?:core-changes\/|SECURITY\.md$)|(?:^|\/)(?:AGENTS|CLAUDE|GEMINI|REVIEW)\.md$/u.test(path);

// Offline brief only. Consequential work can demand a challenge with no second
// reader. One focused judgment covers all material consequences together.
export function reviewPlan(change) {
  if (![change?.rule, change?.step, change?.projectDesign].every(flag => typeof flag === "boolean")
      || !["routine", "significant"].includes(change.consequence)
      || Object.keys(change).length !== 5 || Object.keys(change.effects ?? {}).length !== effects.length
      || !effects.every(k => typeof change.effects[k] === "boolean" && Object.hasOwn(change.effects, k))) return null;
  const focus = effects.filter(k => change.effects[k]);
  const challenge = focus.length || change.rule || change.consequence === "significant";
  return { stance: challenge ? "adversarial" : "regular", design: change.rule || change.step || change.projectDesign, focus };
}

function fields(text) {
  const data = {};
  for (const line of text.split("\n")) {
    const match = /^(Base|Reader|Writers|Effects|Focus|Reason|Checks|Design):(.*)$/u.exec(line);
    if (!match) continue;
    const [, key, value] = match;
    if (Object.hasOwn(data, key) || !value.trim()) return null;
    data[key] = value.trim();
  }
  return data;
}

function attribution(data) {
  if (!data?.Base || !SHA.test(data.Base) || !data.Reader || !alias.test(data.Reader)
      || !data.Writers || !data.Reason || !data.Checks || Boolean(data.Effects) === Boolean(data.Focus)) return null;
  const writers = data.Writers.split(" ").sort();
  return writers.every(name => alias.test(name)) && !writers.includes(data.Reader) ? writers : null;
}

function impact(data) {
  const names = data.Effects === "none" ? [] : (data.Effects ?? data.Focus).split(" ");
  const material = effects.filter(name => names.includes(name));
  return material.join(" ") === names.join(" ") ? material : null;
}

const clear = body => blockingOf(body) === 0 && otherOf(body) !== null;

// The declaration itself can carry blockers. Only combinedPost judges a clear reading for acceptance.
export function combinedDeclaration(body) {
  if (typeof body !== "string") return null;
  const head = /^Code review: ([0-9a-f]{40})\r?\n/u.exec(body)?.[1];
  const text = seen(body), data = fields(text), writers = attribution(data);
  if (!head || !writers) return null;
  const focus = Boolean(data.Focus), material = impact(data);
  if (!material) return null;
  return { head, base: data.Base, design: data.Design, focus, effects: material, reader: data.Reader, writers };
}

export function combinedPost(body, paths) {
  const post = combinedDeclaration(body);
  if (!post || !clear(body) || !showsRead(body, paths)) return null;
  const rules = paths.filter(rulePath);
  if (!post.focus && rules.length && !post.design) return null;
  const kept = new Set(pathsOf(seen(body)));
  const challenge = post.effects.length || rules.some(path => !kept.has(path));
  const stance = stanceOf(body);
  if (!stance || (challenge && stance !== "adversarial")) return null;
  return post;
}

function matches(parsed, selected) {
  const [first, second] = parsed;
  if (first.focus || Boolean(first.effects.length) !== Boolean(second)) return false;
  return !second || (second.focus && first.reader !== second.reader && first.effects.join() === second.effects.join()
    && first.writers.join() === second.writers.join() && selected[0].id < selected[1].id
    && Date.parse(selected[0].created_at) <= Date.parse(selected[1].created_at));
}

export const originalReview = (c, ready) => positive(c.id) && c.user.type === "User" && WRITERS.includes(c.author_association)
  && asPosted(c) && Date.parse(c.created_at) > ready;

// A missing hosted review adds no duty. An actual outcome must be readable.
// Explicit null flags can mean no findings. Missing flags cannot establish it.
function known(review) {
  if (review === undefined || review === null) return true;
  if (review.status === null) return !review.has_any_findings && !review.has_unresolved_findings;
  if (RUNNING.includes(review.status)) return true;
  return review.status === "completed" && SHA.test(review.commit_sha)
    && [review.has_any_findings, review.has_unresolved_findings].every(flag => flag === null || typeof flag === "boolean");
}

// Use the latest primary and any subsequent focused answer. Keep the open
// finding and declaration checks on all kinds, including separate duties.
function readings(comments, whose, ready, stop) {
  const { state, unread } = codexState(comments);
  if (unread || !known(state?.code_review) || !known(state?.security_review)) return null;
  const codes = comments.filter(c => whose(c.user) && postedKind(c.body) === "code");
  const primary = codes.findLast(c => !/^Focus:/mu.test(seen(c.body)));
  if (!primary) return null;
  const selected = primary === codes.at(-1) ? [primary] : [primary, codes.at(-1)];
  if (!selected.every(c => originalReview(c, ready)) || !declaredSelection(selected, comments, whose, stop)) return null;
  if (codes.some(c => !asPosted(c) && !(Date.parse(c.updated_at) < Date.parse(primary.created_at)))) return null;
  return selected;
}

export function assessmentRecord(pull, comments, files, checkout, more) {
  const repo = pull.base?.repo, head = pull.head.sha;
  if (!positive(repo?.id) || !repo.default_branch || pull.base.ref !== repo.default_branch
      || !positive(pull.number) || !Number.isFinite(more.ready) || !files.length
      || files.length !== pull.changed_files || files.some(f => typeof f.filename !== "string" || !f.filename)) return null;
  const selected = readings(comments, counted(pull, more.reviewers, writersOf(more.rights)), more.ready, scoreStop(pull));
  if (!selected) return null;
  const paths = files.flatMap(f => [f.filename, f.previous_filename]).filter(Boolean);
  const parsed = selected.map(c => combinedPost(c.body, paths));
  if (parsed.some(r => !r || r.head !== head || r.base !== checkout) || !matches(parsed, selected)) return null;
  const facts = [repo.id, pull.number, checkout, head, selected.map(c => [c.id, c.body])];
  return { selected, impact: createHash("sha256").update(JSON.stringify(facts)).digest("hex") };
}
