// Whether a repository is an account's own all the way back, one reading for every script that asks which projects are
// the owner's own (scripts/state-report.mjs). Node alone.
// Last line: yes
// Done: refuse unread fork ancestry or archive state before the state report classifies a project.
import { aRepository } from "./guards.mjs";

export function archived(r) {
  if (typeof r.archived !== "boolean") throw new Error("GitHub did not say whether the repository is archived");
  return r.archived;
}

// Both named and listed repositories use GitHub's case-insensitive owner/name.
function identifies(repo, name) {
  if (!aRepository(repo?.full_name) || typeof repo.owner?.login !== "string") return false;
  const full = repo.full_name.toLowerCase();
  return full === name.toLowerCase() && full.split("/")[0] === repo.owner.login.toLowerCase();
}

// Only use a detail answer consistent with the candidate that needed it.
function details(r, whole) {
  const full = whole(r.full_name);
  if (!identifies(full, r.full_name) || full.private !== r.private) return null;
  if (r.id !== undefined && (!Number.isSafeInteger(r.id) || r.id <= 0 || full.id !== r.id)) return null;
  if (r.fork !== undefined && full.fork !== r.fork) return null;
  return full;
}

// True for the account's own repositories, including forks with both ancestors owned.
// Null means unread. Only a candidate without ancestry needs a detail lookup.
export function ownWhole(account, r, whole, name = r.full_name) {
  if (!identifies(r, name) || typeof r.private !== "boolean") return null;
  const owned = repo => {
    const login = repo?.owner?.login;
    if (typeof login !== "string" || !login.trim()) return null;
    return login.toLowerCase() === String(account).toLowerCase();
  };
  if (!owned(r)) return false;
  if (r.fork === false) return true;
  const full = r.parent || r.source ? r : details(r, whole);
  if (full?.fork === false) return true;
  if (full?.fork !== true) return null;
  const parent = owned(full.parent), source = owned(full.source);
  return parent === null || source === null ? null : parent && source;
}
