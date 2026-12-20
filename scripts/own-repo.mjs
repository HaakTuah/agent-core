// Whether a repository is an account's own all the way back, one reading for every script that asks which projects are
// the owner's own (scripts/state-report.mjs). Node alone.
// Last line: yes
// Done: refuse unread fork ancestry or archive state before the state report classifies a project.

export function archived(r) {
  if (typeof r.archived !== "boolean") throw new Error("GitHub did not say whether the repository is archived");
  return r.archived;
}

// Whether the repository GitHub answers for as `r` is `account`'s own all the way back: the account owns it, and it is
// no fork, or a fork whose parent and source the account owns too: true or false. Where `r` gives a fork, or a
// repository it does not say is none, no parent or source (as a list's answer does), the repository's own answer,
// `whole(its full name)`, is read, and where that gives none, or one that does not say whether it is a fork or, for a
// fork, whose its parent and source are, null: not read, never read as own or not.
export function ownWhole(account, r, whole) {
  const owned = repo => {
    const login = repo?.owner?.login;
    if (typeof login !== "string" || !login.trim()) return null;
    return login.toLowerCase() === String(account).toLowerCase();
  };
  if (!owned(r)) return false;
  if (r.fork === false) return true;
  const full = r.parent || r.source ? r : whole(r.full_name);
  if (full?.fork === false) return true;
  if (full?.fork !== true) return null;
  const parent = owned(full.parent), source = owned(full.source);
  return parent === null || source === null ? null : parent && source;
}
