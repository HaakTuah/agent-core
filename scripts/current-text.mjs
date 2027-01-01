// "One current text" (roles/shared/inbox.md). Read a snapshot from newest to oldest.
// The lease and the issue checks gather different page sizes and can stop for different reasons.
import { aLogin, parseBounded } from "./guards.mjs";
import { coreText } from "./own-read.mjs";

export const LIST = parseBounded(coreText("scripts/labels.json"));
export const CURRENT = LIST.headings.current;
export const LEASE_OPENER = "From the orchestrator, on its lease:";

// The declaration opens the note, optionally after its session opener. Skip blank lines
// and up to three spaces (four can start a code block). Keep the original text.
const opening = body => body.replace(/^(?:[ \t]*\r?\n)* {0,3}/u, "");
// Older gathered notes also used these complete opening lines. The number names
// the session's task, which can differ from the issue carrying the declaration.
const datedChat = /^From a chat session with the owner, on #\d+, (?:[1-9]|[12]\d|3[01]) (?:January|February|March|April|May|June|July|August|September|October|November|December) \d{4} UTC\.[ \t]*\r?\n/u;
const olderSession = /^(?:From a chat session with the owner \(the adviser\)|From the orchestrator session), on #\d+:[ \t]*\r?\n/u;
function afterOpener(start) {
  const older = datedChat.exec(start) ?? olderSession.exec(start);
  if (older) return opening(start.slice(older[0].length));
  const opener = start.slice(0, start.indexOf(":") + 1);
  const sender = opener.slice(0, -1).replace(/, on #\d+$/u, "");
  const session = opener === LEASE_OPENER || (sender.startsWith("From ") && LIST.openers.includes(sender));
  return session ? opening(start.slice(opener.length)) : start;
}
function declaresBrief(body) {
  const text = afterOpener(opening(body));
  return text.startsWith(CURRENT) && (text.length === CURRENT.length || /\s/u.test(text[CURRENT.length]));
}

export const issueText = text => typeof text === "string" && text.length <= 65536;

// undefined means no declaration here. null means a newer declaration could be missing.
export function gathered(rows, owner) {
  for (let i = rows.length - 1; i >= 0; i--) {
    const row = rows[i], author = row?.user?.login;
    if (typeof author !== "string" || !author || !aLogin(owner)) return null;
    if (!aLogin(author) || author.toLowerCase() !== owner.toLowerCase()) continue;
    if (!issueText(row.body)) return null;
    if (declaresBrief(row.body)) return row.body;
  }
}

// A complete set of notes already gathered by a caller, in creation order.
export function currentText(body, notes = [], owner = "") {
  const latest = gathered(notes.map(n => ({ user: { login: n?.author }, body: n?.body })), owner);
  return latest === undefined ? String(body ?? "") : latest;
}

// GitHub lists an issue's comments oldest first. Read at most three pages back from
// the end. A declaration settles the question even when older pages are unavailable.
export const PAGES = 3;
const PER_PAGE = 100;
export function readGathered(count, owner, read) {
  if (count !== undefined && (!Number.isSafeInteger(count) || count < 0)) return null;
  const last = count === undefined ? 1 : Math.ceil(count / PER_PAGE);
  for (let page = last; page >= 1 && page > last - PAGES; page--) {
    const rows = read(`comments?per_page=${PER_PAGE}&page=${page}`);
    if (!Array.isArray(rows)) return null;
    // Without a count only a short first page proves we have reached the newest note.
    if (count === undefined ? rows.length >= PER_PAGE : rows.length !== Math.min(PER_PAGE, count - (page - 1) * PER_PAGE)) return null;
    if (rows.length && typeof owner === "function") owner = owner();
    const latest = gathered(rows, owner);
    if (latest !== undefined) return latest;
  }
  return last > PAGES ? null : undefined;
}
