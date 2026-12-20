// GitHub does not check the project's score declarations. Only a project
// which used the trial can keep its exception for earlier posts (#2043).
import { CORE, CORE_ID } from "./core-address.mjs";
import { MANIFEST, manifestText, readCore } from "./core-path.mjs";
import { HOST_TIME, hostTime } from "./pr-waits.mjs";
import { postedKind, scoreOf } from "./review-comments.mjs";

const restored = Date.parse("2026-12-20T18:49:25Z");
export const ROUTINE_SINCE = "2026-12-05T00:00:00Z";

// Git blob IDs of scripts/review-marks.mjs on main from #2073 to the end of
// the trial. Every one used the same date and regular-stance rule. A project
// that skipped the trial, or a reader we cannot identify, gets no exception.
const trial = new Set([
  "0edab9a943f152effcc3daf883ec78d2cca48980",
  "1cf77d9c4ad2a8bb41b51627137c19b4062bc62e",
  "8bef573790be6b008faab380c773236665641c4e",
  "26c0f80155238bb0f33fefb869c778daa5e8715b",
  "fb1795f6956d388596d467bc5554587a66dc264a",
  "2b4e913f4713b5544a591816f41674aeb6d9154d",
  "fd4b838f82c9433acd9b51f5d0a85b25861ae716",
  "7416ff1d8aa3623be5aed8c71621c94f0df29cef",
  "ff7bc19d28a72555f78942623aade0e5131f5f16",
  "90fe167c9e2dd55f59fa0621639476f255fcd446",
  "31d5b67ede3bbffa39c6f2ccbb3e1c941e1d9aa4",
]);

// The installed copy and the first parent's manifest must name the same
// location. An unrelated old copy at that path cannot establish adoption.
export function sameCopy(previous, root) {
  const installed = readCore(manifestText(MANIFEST, { linked: false }));
  return installed.path === root + "/" && readCore(previous).path === installed.path;
}

// A missing or unreadable date cannot extend the exception.
export function scoreStop(pull, proof = process.env.REVIEW_SCORES) {
  const repo = pull?.base?.repo;
  if (!pull) return restored;
  if (!Number.isSafeInteger(repo?.id) || repo.id <= 0 || typeof repo.full_name !== "string") return 0;
  const core = repo.full_name.toLowerCase() === CORE.toLowerCase();
  if (core || repo.id === CORE_ID) return core && repo.id === CORE_ID ? restored : 0;
  const [at, reader, extra] = typeof proof === "string" ? proof.split(" ") : [];
  if (extra !== undefined || !trial.has(reader) || !HOST_TIME.test(at)) return 0;
  const time = Date.parse(at);
  return time > restored && hostTime(time) === at ? time : 0;
}

// Avoid host calls when the cutoff cannot matter. The statuses themselves
// check authority, stance and which posts count.
export const needsHistory = comments => comments.some(c => typeof c?.created_at === "string"
  && c.created_at >= ROUTINE_SINCE && typeof c.body === "string"
  && ["security", "design", "code"].includes(postedKind(c.body)) && scoreOf(c.body) === null);
