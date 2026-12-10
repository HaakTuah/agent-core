// Where a release's tag can stand (core-changes/releases.md, "A release is cut from the commit its trial tried"; #2413,
// #2416): the release workflow's token, a GitHub App's, may create no ref on a commit whose workflows differ from main's
// newest, by git's push or by GitHub's API alike (the probe of #2413). So where the commit its trial tried has other
// workflows than main's newest, the tag stands on the newest commit between the two whose workflows are main's newest's
// and that ships what the commit tried ships, once its checks passed; where there is none, a renewed trial on main's
// newest is due. Read by the cut (release.mjs, beside this file) and by the count of a trial due (release-due.mjs).
// Git and Node's own modules only.
import { KEPT } from "./copy-tree.mjs";
import { OWN_FILES } from "./releases.mjs";

export const WORKFLOWS = ".github/workflows";
// The core's own issue forms, which no project reads.
export const FORMS = ".github/ISSUE_TEMPLATE/";
// How many commits the cut weighs at most (the newest that fit), and how far back from main's newest it looks for them.
export const MOST = 20, SCAN = 1000;

// A file that does not ship to a project: the folders .gitattributes keeps in the core alone (copy-tree.mjs, KEPT), the
// core's own issue forms and its own files (releases.mjs, OWN_FILES). Every other file of the copy's tree ships,
// whatever it is named (a script named like a test, a record under archive/ or scripts/holders/ included): the way
// takes a commit on its push's checks alone, so what it leaves out is only what no file a project runs
// imports (tests/release-test.mjs ties the two).
export const stays = f => KEPT.some(k => f.startsWith(`${k}/`)) || f.startsWith(FORMS) || OWN_FILES.includes(f);

// What of what ships to a project changed from `from` to `to`, each file by its name, a removed or renamed one by both;
// null where git cannot say, never an all-clear. `git` runs git in a repository that holds both commits and gives what
// it prints.
export function shipped(git, from, to) {
  let files;
  try { files = git(["diff", "--name-only", "--no-renames", "-z", from, to]).split("\0").filter(Boolean); } catch { return null; }
  return files.filter(f => !stays(f));
}

// Whether the commit `c`, one `tried` leads to, can carry the tag of a release whose trial tried it, `head` being main's
// newest: its workflows are head's and it ships what `tried` ships. true, false, or null where git cannot say.
export function fits(git, tried, c, head) {
  try { git(["merge-base", "--is-ancestor", tried, c]); } catch (e) { return e?.status === 1 ? false : null; }
  try { if (git(["diff", "--name-only", c, head, "--", WORKFLOWS]).trim() !== "") return false; } catch { return null; }
  const files = shipped(git, tried, c);
  return files === null ? null : files.length === 0;
}

// The way the cut takes for the commit `tried` its trial tried, main's newest being `head`: "tried", its tag on that
// commit, where its workflows are head's; "pick", the tag on one of `shas`, up to `most` commits, newest first, each one
// that fits (fits), where they differ; "renew", a renewed trial on `head` due first, with the `files` that ship and
// changed, where none fits; "unread", where git cannot say, which cuts nothing and makes nothing due.
export function cutWay(git, tried, head, most = MOST) {
  if (tried === head) return { way: "tried" };
  let differ, between;
  try {
    differ = git(["diff", "--name-only", tried, head, "--", WORKFLOWS]).trim() !== "";
    between = differ ? git(["rev-list", "--first-parent", "--max-count", String(SCAN), `${tried}..${head}`]).split("\n").filter(Boolean) : [];
  } catch { return { way: "unread" }; }
  if (!differ) return { way: "tried" };
  const shas = [];
  for (const c of between) {
    const fit = fits(git, tried, c, head);
    if (fit === null) return { way: "unread" };
    if (fit && shas.push(c) >= most) break;
  }
  if (shas.length) return { way: "pick", shas };
  const files = shipped(git, tried, head);
  return files?.length ? { way: "renew", files } : { way: "unread" };
}
