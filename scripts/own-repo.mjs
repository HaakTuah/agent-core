// Whether a repository is an account's own all the way back, one reading for every script that asks which projects are
// the owner's own (scripts/state-report.mjs). Node alone.
// Last line: yes
// Done: refuse unread or inconsistent ownership evidence and unread archive state before the state report classifies a project.
import { aRepository } from "./guards.mjs";

export function archived(r) {
  if (typeof r.archived !== "boolean") throw new Error("GitHub did not say whether the repository is archived");
  return r.archived;
}

// Repository owners include managed accounts (core-cost.mjs, REPO).
const loginOf = value => typeof value === "string" && /^[A-Za-z0-9][\w-]{0,38}$/u.test(value) ? value.toLowerCase() : null;
const matches = (a, b) => a !== undefined && a === b;
const conflicts = (a, b) => a !== undefined && b !== undefined && a !== b;
const ancestry = r => r.parent !== undefined || r.source !== undefined;

// A numeric GitHub id is stable across renames. Node ids are corroborating
// facts only, including the older padded form (issue-terms.mjs).
function validIds({ id, node_id: node }) {
  if (id !== undefined && (!Number.isSafeInteger(id) || id < 1)) return false;
  return node === undefined || (typeof node === "string" && node.length <= 100 && /^[\w+/-]+={0,2}$/u.test(node));
}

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
  const login = loginOf(r?.owner?.login);
  if (!login || !validIds(r) || !validIds(r.owner) || !validStatus(r)) return null;
  if (matches(r.node_id, r.owner.node_id)) return null;
  if (r.full_name !== undefined && !aRepository(r.full_name)) return null;
  if (r.name !== undefined && (typeof r.name !== "string" || !aRepository(`${login}/${r.name}`))) return null;
  const name = r.name ?? r.full_name?.split("/")[1];
  const full = name && `${login}/${name}`.toLowerCase();
  if (r.full_name !== undefined && r.full_name.toLowerCase() !== full) return null;
  return { login, ownerId: r.owner.id, ownerNode: r.owner.node_id, id: r.id, node: r.node_id, full,
    fork: r.fork, private: r.visibility === undefined ? r.private : r.visibility !== "public", visibility: r.visibility };
}

// A candidate needs its full name and privacy status on each read.
function candidate(r, name) {
  if (!aRepository(name) || !aRepository(r?.full_name) || typeof r.private !== "boolean") return null;
  return r.full_name.toLowerCase() === name.toLowerCase() ? identity(r) : null;
}

const sameRepo = (a, b) => ["full", "id", "node"].some(key => matches(a[key], b[key]));

// Every fact supplied by a listing must be confirmed in the detail answer.
// Sparse ancestors can each omit facts, but every shared fact must agree.
function agrees(a, b, sparse = false) {
  return Object.keys(a).every(key => a[key] === undefined || a[key] === b[key] || (sparse && b[key] === undefined));
}

function ownersAgree(a, b) {
  if (matches(a.node, b.ownerNode) || matches(a.ownerNode, b.node)) return false;
  return ["ownerId", "ownerNode"].every(key => a[key] === undefined || b[key] === undefined
    || (a[key] === b[key]) === (a.login === b.login));
}

function ancestors(repo, r) {
  const parent = identity(r.parent), source = identity(r.source);
  if (!parent || !source || source.fork === true) return null;
  if (!ownersAgree(repo, parent) || !ownersAgree(repo, source) || !ownersAgree(parent, source)) return null;
  if (sameRepo(repo, parent) || sameRepo(repo, source)) return null;
  // A parent that is not a fork is the source, even in sparse records.
  if (parent.fork === false || sameRepo(parent, source)) {
    if (parent.fork === true || !agrees(parent, source, true)) return null;
  }
  return parent.login === repo.login && source.login === repo.login;
}

// Null means unread. Only a listing can require a second read. The listing
// must identify the repository independently of its current name.
export function ownWhole(account, r, whole, name = undefined) {
  const login = loginOf(account), listed = candidate(r, name ?? r?.full_name);
  if (!listed || !login) return null;
  const mine = listed.login === login;
  if (!mine && !ancestry(r)) return false;
  let repo = listed;
  if (name === undefined && r.fork !== false && !ancestry(r)) {
    if (listed.id === undefined) return null;
    r = whole(r.full_name);
    repo = candidate(r, listed.full);
    if (!repo || !agrees(listed, repo)) return null;
  }
  if (repo.fork === false) return mine;
  if (repo.fork !== true) return null;
  const owned = ancestors(repo, r);
  return owned === null ? null : mine && owned;
}
