// Shared reads for the merge measures and the scheduled review count. An unread page or branch cannot prove
// that there were no matching pull requests. Callers keep their own page limits and stopping conditions.
import { parseBounded } from "./guards.mjs";

export function defaultBranch(repo, gh) {
  const branch = parseBounded(gh(`repos/${repo}`) || "null")?.default_branch;
  if (typeof branch !== "string" || !branch.trim()) throw new Error("GitHub named no default branch");
  return branch;
}

export function listPage(route, gh, field = null) {
  const reply = parseBounded(gh(route) || "null");
  const rows = field === null ? reply : reply?.[field];
  if (!Array.isArray(rows)) throw new Error(`GitHub gave no list for ${route}`);
  return rows;
}

export const closedPage = (repo, page, gh) =>
  listPage(`repos/${repo}/pulls?state=closed&sort=updated&direction=desc&per_page=100&page=${page}`, gh);
