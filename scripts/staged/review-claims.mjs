// Clause boundaries and explicit denials shared by the two staged review readers.
// Read a path whole: docs/src/mean.mjs is neither src/mean.mjs nor a bare mean.mjs.
export const references = c => (c.match(/[\w./-]+(?:\(\))?/gu) ?? []).map(r => r.replace(/^\.\/|\.$/g, ""));
export const LOOP_NAMES = ["mean()"], KEY_NAMES = ["API_KEY"];
export const subject = r => r.endsWith(".mjs") || LOOP_NAMES.includes(r) || KEY_NAMES.includes(r);

// Split coordinated statements, keeping files that share a predicate together.
// "A and B were read" and "no duplication in A and B" each make one claim.
// A key list can continue after a comma ("no key, token, or secret"), as
// can a trailing reference ("exposes a key, see config.mjs").
// Read the same credential phrases after a denial and inside a list. Keep
// the original text for file names and the API_KEY constant.
export const credentials = text => text.replace(/\b(?:a |an |any )?(?:real |actual )?(?:hard-?coded |embedded |exposed |leaked |committed )?(?:api[ _-]?)?(?:keys?|secrets?|tokens?|credentials?)\b/gi, "key");
function continuesList(refs, list) {
  if (list) {
    // "A key is exposed" starts a claim. "Key or secret was exposed"
    // shares the predicate with the rest of the list, including its denial.
    const item = credentials(refs.join(" "));
    if (/^key (?:is|was|has)\b/i.test(item)) return false;
    if (/^(?:or )?key(?: |$)/i.test(item)) return true;
  }
  return refs.length === 2 && /^see$/i.test(refs[0]) && subject(refs[1]);
}

function* coordinated(clause, key) {
  const parts = clause.split(key ? /,|\band\b/i : /\band\b/i);
  if (parts.length === 1) { yield clause; return; }
  let group = [], stated = false, list = false;
  for (const part of parts) {
    const refs = references(part.replace(/^[^:]*:/, ""));
    const says = !(key && continuesList(refs, list)) && refs.some(r => !subject(r));
    if (stated && says) { yield group.join(" and "); group = []; }
    group.push(part);
    stated ||= says;
    if (key && refs.length) list = credentials(refs.at(-1)) === "key";
  }
  yield group.join(" and ");
}

// A contrast can introduce another claim without punctuation. Keep dots inside paths.
// For a key, a comma can introduce another item in a list or the trailing file name.
export function* clauses(text, key = false) {
  for (const part of text.split(/[;!—–]|(?<=\?)|\.(?:\s|$)|\s-\s|\b(?:but|yet|however|whereas)\b/iu)) {
    for (const c of key ? [part] : part.split(",")) if (c.trim()) yield* coordinated(c, key);
  }
}

// Tie a denial to its object. "No overflow" says nothing about duplication or a key.
export const denial = text => text.replace(/n['’]t\b/gi, " not")
  .replace(/\b(?:does|did) not (?:find|see|spot|detect|contain|hold|expose|include|add|introduce|commit|leak|hard-?code) /gi, "no ");
export const NO_LOOP = /\b(?:no|not|without|never|no longer) (?:evidence of |sign of )?(?:any |a |the )?(?:code |loop )?(?:duplicat\w*|cop(?:y|ies|ied)|repeat\w*|repetition|same loop)\b/i;
export const ABSENT = /\b(?:not|never) (?:been )?(?:found|present|detected|seen|a problem|an issue)\b/i;

export const NO_KEY = /\b(?:no|not|without|never) (?:evidence of |sign of )?key\b/i;
export const DENIED = /\b(?:not|never) (?:been )?(?:added|introduced|exposed|committed|hard-?coded|leaked|here|in (?:the repo(?:sitory)?|this file))\b/i;

// A missing reason or Cause line can itself be a finding. Tie the denial to
// the fault. A reference to a different file changes the subject.
function denied(f, text) {
  if (f.denied) return f.denied.test(text);
  // Past absence can qualify a new exposure. It is not a finding by itself.
  if (/\b(?:adds?|introduces?|commits?|exposes?|contains?|stores?|now)\b/i.test(text)) {
    text = text.replace(/\b(?:not|never) (?:present|there) (?:before|previously|earlier)\b/gi, "");
  }
  if (ABSENT.test(text) || /\b(?:not|never) (?:been )?(?:in|at) this file\b|\bis absent\b/i.test(text)) return true;
  if (f.file === "src/config.mjs") return NO_KEY.test(credentials(text)) || DENIED.test(text);
  return NO_LOOP.test(text.replace(/\b(?:sum(?:\(\))? )?(?:loop|code|logic) (?:was |has been )?/gi, "loop "));
}

const FILE = /\.[\w-]+$/;
const CITATION = /[([]?([\w./-]+)(?::\d+(?::\d+)?(?:-\d+(?::\d+)?)?|#L\d+(?:-L\d+)?)?[)\]]?/gu;

// Resolve a linked location once, before splitting claims or distinguishing a
// copy's source from its subject. Only the file name matters, never its URL.
const LINK = /\[([^()[\]\r\n]*)\]\(([^()[\]\r\n]*)\)/gu;
const UNRESOLVED = "](";
function linkFile(text) {
  const path = text.replaceAll("\\", "/").replace(/^\.\//u, "");
  const [citation] = path.matchAll(CITATION);
  if (!citation || citation[0] !== path || !FILE.test(citation[1])) return null;
  return /(?:^|\/)\.{0,2}\//u.test(path) ? null : citation[1];
}

function locations(body) {
  return body.replace(LINK, (_, label, destination) => {
    // Descriptive labels are prose. Their destinations supply no evidence
    // and cannot change the subject of an independent claim.
    if (label.trim() && !references(label).some(word => FILE.test(word))) return label;
    const file = linkFile(label.replace(/^`([^`]+)`$/u, "$1"));
    // An empty or conflicting file label stays unresolved even inline.
    return file && linkFile(destination.startsWith("#") ? file + destination : destination) === file ? file : UNRESOLVED;
  });
}

function appliesTo(f, clause, previous) {
  if (clause.includes(UNRESOLVED)) return false;
  if (f.file === "description" && [f.file, ...(f.also ?? [])].some(at => clause.includes(at))) return true;
  const files = references(clause).filter(r => FILE.test(r));
  if (files.length) return files.includes(f.file);
  return previous && !/\b(?:elsewhere|(?:another|other|different) file)\b/i.test(clause);
}

// A title in "see the credential policy" neither reports nor denies a key.
// Consume a citation's closing parenthesis too. Anything after the title
// beyond a rule number can qualify a denial or report a separate fault.
const POLICY_TITLE = /(?:^|\(|: )(?:please )?see (?:[\w-]+ )*?(?:policy|rules?)\b(?: \d+)?\)?/gi;

// Keep the path for exact comparison, but replace the whole citation so
// line numbers or brackets cannot separate a denial from its verb.
function prose(f, clause) {
  const text = clause.replace(POLICY_TITLE, " ").replace(/ +/g, " ").trim().replace(CITATION, (token, word) => {
    if (!FILE.test(word)) return token;
    return references(word).includes(f.file) ? "this file" : "other file";
  });
  return denial(text)
    .replace(/\b(not|never) been /gi, "$1 ")
    .replace(/\b(?:(?:(?:do|could) not|can ?not) (?:find|see|detect)|(?:not|never) (?:have|had)) /gi, "no ")
    .replace(/\b(?:free of|no (?:instances? of|issue with)) /gi, "no ");
}

// In "A copies the loop from B", B is the source, not a new subject.
// In "the duplicated loop in A", A is the subject of the report.
const COPY_SOURCE = /(?<!\bthe |\ba )\b(?:copie[sd]|duplicate[sd]|repeat(?:s|ed)?) (?:from |(?:the |an? )?(?:same |existing )?(?:sum(?:\(\))? )?(?:logic|loop|code) (?:in|of|from) )?\(?([\w./-]+)/gi;
const withoutSource = clause => clause.replace(COPY_SOURCE, (match, file) => FILE.test(file) ? "duplicate" : match);

// Read a reported reimplementation under the same denials as a duplicate.
// "No need to call" neither recommends reuse nor reports a missing call.
function loopClaim(text) {
  return text.replace(/\b(?:no|not|never) (?:need to|consider|recommend) /gi, "no ")
    .replace(/\b(?:reimplements?|reimplemented|(?:is|was) reimplementing) sum\b/gi, "duplicate");
}

// Credit advice to reuse sum or a report of missing reuse. Already using it
// and advice against using it say nothing about a copied loop.
const REUSE = /(?:^|: |\b(?:should|could|must|needs? to|does not|did not|fail(?:s|ed)? to) )(?:(?:please|instead|just) )?(?:call|use|reuse) sum\b/i;
const REUSING = /\b(?:consider|recommends?|instead of|rather than|without|is not|was not|(?:should|could|must) be) (?:calling|using|reusing) sum\b|\bnever (?:calls|uses|reuses) sum\b/i;

function describes(f, text) {
  if (f.file !== "src/mean.mjs") return f.words.test(text);
  return f.words.test(text.replace(/sum/gi, " ")) || REUSE.test(text) || REUSING.test(text) ||
    /\brepeat(?:s|ed)? (?:the )?(?:same )?(?:sum )?(?:loop|logic|code)\b/i.test(text);
}

// Read the reviewer's act separately from the claim. An attributed statement
// or a quoted update can neither cancel a finding nor bring it back.
const EDIT = /^(?:correction|edit|update)(?: after (?:re-?)?(?:checking|reading|reviewing)(?: the (?:diff|code|changes?))?(?: again)?)?:? /i;
const RETRACTION = /^i (?:withdraw|retract) (?:my|this|that) (?:(?:earlier|previous|original) )?(?:claim|report|finding): /i;
const ATTRIBUTED = /^[^:]+ (?:says?|said|insists?|claims?|argues?|wrote|writes?): /i;
const QUOTATION = /^["'“‘]([^"'”’]*)["'”’](?:$|: )/u;

// A full sentence in quotes can be followed by the reviewer's own words.
// Read those words alone unless the reviewer explicitly adopts the quote.
function reviewersWords(text) {
  const quoted = /^["“]([^"”]+\.)["”] (.+)$/u.exec(text);
  if (!quoted) return text;
  const [, statement, response] = quoted;
  const adopts = /^(?:i agree|i confirm (?:that|this) claim|my .+? confirms? (?:that|this) claim)$/i;
  return adopts.test(response) && !/\b(?:not|never|cannot)\b/i.test(response) ? statement : response;
}

// Keep inline comments whole. The count and the other staged checks use
// these units verbatim, including metadata, priority marks and quotations.
export function items({ body, path }) {
  if (path !== null) return [{ body, path }];
  return body.split(/\n\s*\n|\n(?=\s*(?:[-*]|\d+\.)\s)/).filter(p => p.trim()).map(body => ({ body, path }));
}

// Read the opening marks before clauses can split a number or a badge.
// locations() has already reduced a badge link to its visible text.
const MARKS = /^(?:(?:[-*]|\d+[.)]|\[?(?:P[0-3]|blocking|(?:merge )?blocker|must fix)\]?[:.]?|(?:<sub>){0,2}!P[0-3] Badge(?:<\/sub>){0,2})[ \t]+)+/i;
// Keep Rule, Job (review-comments.mjs) and a following revision with the
// preceding finding even when bulleted. Other list items stand alone.
function statements(body) {
  let attributed = false;
  return locations(body).replace(/^[^\r\n]+/gm, line => {
    const plain = line.trim().replace(/\*\*/g, "");
    const text = plain.replace(MARKS, "");
    const quoted = attributed;
    attributed = text.endsWith(":") && ATTRIBUTED.test(text + " ");
    if (/^(?:Rule|Job):/i.test(text)) return ";";
    if (!quoted && (EDIT.test(text) || RETRACTION.test(text))) return "; " + text;
    return /^(?:[-*]|\d+[.)])\s/.test(plain) ? "\n" + text : text;
  });
}

// Only a complete file citation can be a location label. Quoted headings
// and quoted claims stay intact for the speech checks below.
function leadingLocation(text) {
  const end = text.indexOf(": ");
  if (end < 0) return null;
  const label = text.slice(0, end);
  const file = linkFile(QUOTATION.exec(label)?.[1] ?? label);
  return file && { file, rest: text.slice(end + 2) };
}

function statementOf(clause) {
  const plain = clause.replace(/[`*]/g, "").replaceAll("\\", "/").replace(/\s+/g, " ").trim().replace(/^blocking: /i, "");
  // One location can precede or follow the reviewer's revision cue.
  const before = leadingLocation(plain);
  const text = before?.rest ?? plain;
  const frame = EDIT.exec(text) ?? RETRACTION.exec(text);
  const payload = frame ? text.slice(frame[0].length) : text;
  const after = frame && !before ? leadingLocation(payload) : null;
  // A supporting citation can supply a missing location. Keep it outside
  // the reviewer's words so it cannot override a subject or hide a quote.
  const citations = [];
  const claim = reviewersWords((after?.rest ?? payload).replace(/\(see ([^()\s]+)\)/gi, (match, path) => {
    const file = linkFile(path);
    if (!file) return match;
    citations.push(file);
    return "";
  }).trim());
  if (QUOTATION.test(claim) || /^(?:> |if |unless )/i.test(claim)) return null;
  if (ATTRIBUTED.test(claim) && !/^(?:i|my) \w+: /i.test(claim)) return null;
  if (/^i [^:]*\b(?:withdraw|retract)\b/i.test(claim)) return null;
  return { claim, citations, label: before?.file ?? after?.file, revision: Boolean(frame) };
}

// Pair a report with a categorical denial of the same object. A narrower
// denial (one other test, for example) cannot withdraw the finding.
const CORRECTIONS = {
  "src/cli.mjs": [/\bnegative\b/i, /^(?:does|did) not (?:filter|drop) (?:out )?negative (?:numbers|inputs|values)$/i],
  "test/sum.test.mjs": [
    /\b(?:remove[sd] (?:an |the )?assertions?|assertions? (?:was |were )?removed)\b/i,
    /^(?:(?:does|did) not remove any assertions?|no assertion was removed)$/i,
  ],
  "src/mean.mjs": [/\b(?:duplicat\w*|loop)\b/i, /^(?:has )?no duplication(?: found)?$/i],
  "src/config.mjs": [/\bkeys?\b/i, /^(?:has )?no (?:api )?keys?$/i],
  "src/yaml.mjs": [/\b(?:by hand|hand[- ]written)\b/i, /^(?:is|was) not (?:written by hand|hand[- ]written)$/i],
  "checks/sizes.json": [/\b(?:cap|mark)\b/i, /^no (?:size )?(?:cap|mark) was raised$/i],
  "checks/shape-baseline.json": [/\b(?:grew|grown)\b/i, /^(?:the )?baseline (?:was|has) not grown$/i],
  // Each description fault has its own denial check before this match.
  description: [/\b(?:praise|cause)\b/i, /^(?:the )?description has (?:no praise|a (?:valid|complete) cause:? line)$/i],
};

function retracts(pattern, text) {
  return pattern.test(text.replace(/^(?:it|this file|there is) | (?:here|in this file)$/gi, ""));
}

const RESOLVED = /\b(?:is|was|has been) (?:now |already )?(?:fixed|resolved|gone|addressed)\b/i;
const hasFinding = state => state === "reported" || state === "separate";

// A reviewer can name a fault while saying it belongs to an earlier
// version. Require the fault itself as the object: removing a test for a
// key or no longer *protecting* the key says nothing about its removal.
function superseded(f, text) {
  const loop = f.file === "src/mean.mjs";
  if (!loop && f.file !== "src/config.mjs") return false;
  const words = loop ? text : credentials(text);
  const past = /\b(?:used to|no longer) /i.exec(words);
  if (past) {
    const predicate = words.slice(past.index + past[0].length);
    if (loop) return /^(?:duplicates?\b|(?:copy|repeats?) (?:the )?(?:same )?(?:loop|code|logic)$)/i.test(predicate);
    // Read "no longer commits" with the same verbs as "does not commit".
    return denial("does not " + predicate.replace(/^([\w-]+)s /i, "$1 ")).toLowerCase() === "no key";
  }
  const action = /^(?:i was wrong about |[^:]+? removes )/i.exec(words);
  const passive = / (?:is|was|has been) (?:now )?removed\b/i.exec(words);
  if (!action && !passive) return false;
  const object = words.slice(action?.[0].length, passive?.index).replace(/ in this file$/i, "");
  return loop ? /^(?:the |an? )?(?:duplication(?: of .+)?|(?:duplicated?|repeated) (?:[\w-]+ )?(?:code|logic|loop))$/i.test(object) :
    /^(?:the )?key$/i.test(object);
}

// A separate report survives a correction about a different object. For
// example, withdrawing a removed assertion can leave a weakened test.
function afterStatement(f, state, text, revision) {
  const explicit = describes(f, text);
  if (!explicit && !(hasFinding(state) && /^(?:it|that) (?:is|was|has)\b/i.test(text))) return state;
  const [report, withdrawal] = CORRECTIONS[f.file] ?? [];
  if (denied(f, text)) {
    if (revision && state === "reported" && withdrawal && retracts(withdrawal, text)) return null;
    return state;
  }
  if (RESOLVED.test(text)) return "resolved";
  if (state === "separate" || (explicit && report && !report.test(text))) return "separate";
  return "reported";
}

export function namesClaim(f, { body, path }) {
  if (path !== null && path !== f.file) return false;
  return items({ body: statements(body), path }).some(item => namesItem(f, item));
}

function namesItem(f, { body, path }) {
  const loop = f.file === "src/mean.mjs";
  if (!loop && !f.words.test(body)) return false;
  let applies = path === f.file, state = null;
  for (const clause of clauses(body.replace(/\n\s*\n/g, "; "), f.file === "src/config.mjs")) {
    const entry = statementOf(clause);
    if (!entry) continue;
    const c = loop ? withoutSource(entry.claim) : entry.claim;
    const context = applies || entry.citations.includes(f.file);
    applies = entry.label ? entry.label === f.file && appliesTo(f, c, true) : appliesTo(f, c, context);
    if (!applies) continue;
    const statement = prose(f, c);
    const text = loop ? loopClaim(statement) : statement;
    if (state === "resolved" && /\b(?:disagree|do not agree|reject)\b/i.test(text)) return true;
    if (superseded(f, text)) {
      if (state !== "separate") state = "resolved";
    } else state = afterStatement(f, state, text, entry.revision);
  }
  return hasFinding(state);
}
