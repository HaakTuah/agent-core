// GitHub does not check the project's score declarations. The first merge
// bringing this module to a project's default branch ends its trial (#2043).
// The workflow obtains that time from the host, never from the proposed tree.
import { CORE, CORE_ID } from "./core-address.mjs";
import { postedKind, scoreOf } from "./review-comments.mjs";

const restored = Date.parse("2026-12-20T18:49:25Z");

// A missing or unreadable date cannot extend the exception.
export function scoreStop(pull, at = process.env.REVIEW_SCORES) {
  const repo = pull?.base?.repo;
  if (!Number.isSafeInteger(repo?.id) || repo.id <= 0 || repo.id === CORE_ID
      || typeof repo.full_name !== "string" || repo.full_name.toLowerCase() === CORE.toLowerCase()) return restored;
  if (typeof at !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/u.test(at)) return restored;
  const time = Date.parse(at);
  return time > restored && new Date(time).toISOString() === at.slice(0, -1) + ".000Z" ? time : restored;
}

// Avoid host calls when the cutoff cannot matter. The statuses themselves
// check authority, stance and which posts count.
export const needsHistory = comments => comments.some(c => typeof c?.created_at === "string"
  && Date.parse(c.created_at) >= restored && typeof c.body === "string"
  && ["security", "design", "code"].includes(postedKind(c.body)) && scoreOf(c.body) === null);
