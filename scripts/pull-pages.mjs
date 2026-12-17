// Shared reads for the merge measures and the scheduled review count. An unread page or branch cannot prove
// that there were no matching pull requests. Callers keep their own page limits and stopping conditions.
import { aBranch, parseBounded } from "./guards.mjs";
import { timeOf } from "./moment.mjs";

export function pullRepository(repo, gh) {
  const repository = parseBounded(gh(`repos/${repo}`) || "null");
  if (!aBranch(repository?.default_branch)) throw new Error("GitHub named no valid default branch");
  return repository;
}

export const defaultBranch = (repo, gh) => pullRepository(repo, gh).default_branch;

export function listPage(route, gh, field = null) {
  const reply = parseBounded(gh(route) || "null");
  const rows = field === null ? reply : reply?.[field];
  if (!Array.isArray(rows)) throw new Error(`GitHub gave no list for ${route}`);
  return rows;
}

export function closedPage(repo, page, gh) {
  const rows = listPage(`repos/${repo}/pulls?state=closed&sort=updated&direction=desc&per_page=100&page=${page}`, gh);
  for (const p of rows) {
    if (p?.merged_at === null) continue;
    if (timeOf(p?.merged_at) === null) throw new Error("GitHub gave a closed pull request with no valid merge status");
    if (!Number.isSafeInteger(p.number) || p.number <= 0 || !aBranch(p.base?.ref)) {
      throw new Error("GitHub gave a merged pull request with no valid number or base branch");
    }
  }
  return rows;
}

// A coordinator's proposed delivery plan, never proof of incorporation. Match local PRs against the
// open inventory, including both heads. An interrupted or contradictory plan gives no partial credit.
function pinned(token, open, branch, seen) {
  const match = /^([1-9]\d{0,8})@([a-f0-9]{40})$/u.exec(token);
  if (!match) return null;
  const number = Number(match[1]), p = open.get(number);
  if (p?.number !== number || p.head?.sha !== match[2] || typeof p.draft !== "boolean" ||
    p.base?.ref !== branch || seen.has(number)) return null;
  seen.add(number);
  return p;
}

// --integrations 'delivery@head=draft@head,draft@head;...' in new-lane.mjs.
export function integrations(value, open, branch) {
  const components = new Map(), deliveries = new Set(), seen = new Set();
  const plan = { components, deliveries, problem: null };
  if (value === undefined) return plan;
  if (typeof value !== "string" || !(open instanceof Map) || typeof branch !== "string" || !branch.trim()) return invalid();
  for (const group of value.split(";")) {
    const [target, members, extra] = group.split("=");
    if (!members || extra !== undefined) return invalid();
    const delivery = pinned(target, open, branch, seen);
    if (!delivery) return invalid();
    deliveries.add(delivery.number);
    for (const member of members.split(",")) {
      const component = pinned(member, open, branch, seen);
      if (!component?.draft) return invalid();
      components.set(component.number, delivery.number);
    }
  }
  return plan;
}

function invalid() {
  return { components: new Map(), deliveries: new Set(),
    problem: "--integrations needs disjoint open deliveries and component drafts targeting the default branch at their current heads" };
}
