// Whether a repository is an account's own all the way back, one reading for every script that asks which projects are
// the owner's own (scripts/state-report.mjs). Node alone.
// Last line: yes
// Done: refuse unread or inconsistent ownership evidence and unread archive state before the state report classifies a project.
import { aLogin, aRepository } from "./guards.mjs";

export function archived(r) {
  if (typeof r.archived !== "boolean") throw new Error("GitHub did not say whether the repository is archived");
  return r.archived;
}

const validId = id => id === undefined || (Number.isSafeInteger(id) && id > 0);
const matches = (a, b) => a !== undefined && a === b;
const conflicts = (a, b) => a !== undefined && b !== undefined && a !== b;
const ancestry = r => r.parent !== undefined || r.source !== undefined;

function validStatus(r) {
  if (r.fork !== undefined && typeof r.fork !== "boolean") return false;
  if (r.fork !== true && ancestry(r)) return false;
  if (r.private !== undefined && typeof r.private !== "boolean") return false;
  if (r.visibility === undefined) return true;
  return ["public", "private", "internal"].includes(r.visibility) && !conflicts(r.private, r.visibility !== "public");
}

// A login alone can identify an ancestor's owner. Validate each supplied fact
// independently before comparing the records, including on a first read.
function identity(r) {
  const login = r?.owner?.login;
  if (!aLogin(login) || !validId(r.id) || !validId(r.owner.id) || !validStatus(r)) return null;
  if (r.full_name !== undefined && !aRepository(r.full_name)) return null;
  if (r.name !== undefined && (typeof r.name !== "string" || !aRepository(`${login}/${r.name}`))) return null;
  const name = r.name ?? r.full_name?.split("/")[1];
  const full = name && `${login}/${name}`.toLowerCase();
  if (r.full_name !== undefined && r.full_name.toLowerCase() !== full) return null;
  return { login: login.toLowerCase(), ownerId: r.owner.id, id: r.id, full, fork: r.fork,
    private: r.visibility === undefined ? r.private : r.visibility !== "public", visibility: r.visibility };
}

// A candidate needs its full name and privacy status on each read.
function candidate(r, name) {
  if (!aRepository(name) || !aRepository(r?.full_name) || typeof r.private !== "boolean") return null;
  return r.full_name.toLowerCase() === name.toLowerCase() ? identity(r) : null;
}

const sameRepo = (a, b) => matches(a.full, b.full) || matches(a.id, b.id);
const ownersAgree = (a, b) => a.login === b.login ? !conflicts(a.ownerId, b.ownerId) : !matches(a.ownerId, b.ownerId);

function consistent(a, b) {
  return a.login === b.login && !conflicts(a.full, b.full) && !conflicts(a.id, b.id)
    && !conflicts(a.private, b.private) && !conflicts(a.visibility, b.visibility);
}

// Neither ancestor may be the candidate. When parent and source can be
// identified, the parent is a fork exactly when it differs from the source.
function ancestors(repo, r) {
  const parent = identity(r.parent), source = identity(r.source);
  if (!parent || !source || source.fork === true) return null;
  if (!ownersAgree(repo, parent) || !ownersAgree(repo, source) || !ownersAgree(parent, source)) return null;
  if (sameRepo(repo, parent) || sameRepo(repo, source)) return null;
  if (sameRepo(parent, source)) {
    if (parent.fork === true || !consistent(parent, source)) return null;
  } else if (parent.fork === false && (conflicts(parent.full, source.full) || conflicts(parent.id, source.id))) return null;
  return parent.login === repo.login && source.login === repo.login;
}

// A detail answer must confirm any identifiers and fork status the list supplied.
function confirms(listed, repo) {
  return repo && consistent(listed, repo)
    && ["id", "ownerId", "fork"].every(key => listed[key] === undefined || listed[key] === repo[key]);
}

// Only a listing can need a detail read. A named read already has its answer.
// Null means unread. A known foreign owner requires no additional read.
export function ownWhole(account, r, whole, name = undefined) {
  const listed = candidate(r, name ?? r?.full_name);
  if (!listed || !aLogin(account)) return null;
  const mine = listed.login === account.toLowerCase();
  if (!mine && !ancestry(r)) return false;
  let repo = listed;
  if (name === undefined && r.fork !== false && !ancestry(r)) {
    r = whole(r.full_name);
    repo = candidate(r, listed.full);
    if (!confirms(listed, repo)) return null;
  }
  if (repo.fork === false) return mine;
  if (repo.fork !== true) return null;
  const owned = ancestors(repo, r);
  return owned === null ? null : mine && owned;
}
