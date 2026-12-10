// Where a release's tag can stand (core-changes/releases.md, "A release is cut from the commit its trial tried"; #2413):
// the release workflow's token, a GitHub App's, may create no ref on a commit whose workflows differ from main's, by
// git's push or by GitHub's API alike (the probe of #2413), so where the commit its trial tried has other workflows
// than main's newest, the tag stands on main's newest instead where nothing that ships to a project changed between
// the two, and a renewed trial on main's newest is due where something did. Read by the cut (release.mjs, beside this
// file) and by the count of a trial due (release-due.mjs). Git and Node's own modules only.
import { KEPT } from "./copy-tree.mjs";
import { matters } from "./releases.mjs";

export const WORKFLOWS = ".github/workflows";

// What of what ships to a project changed from `from` to `to`, each file by its name, a removed or renamed one by both:
// the copy's tree, which leaves out the folders .gitattributes keeps in the core alone (copy-tree.mjs, KEPT), less
// what no project reads, every module counted as taken (releases.mjs, matters); null where git cannot say, never an
// all-clear. `git` runs git in a repository that holds both commits and gives what it prints.
export function shipped(git, from, to) {
  let files;
  try { files = git(["diff", "--name-only", "--no-renames", "-z", from, to]).split("\0").filter(Boolean); } catch { return null; }
  return files.filter(f => !KEPT.some(k => f.startsWith(`${k}/`)) && matters(f, null));
}

// The way the cut takes for the commit `tried` its trial tried, main's newest being `head`: "tried", its tag on that
// commit, where its workflows are main's; "head", the tag on `head`, where they differ and nothing that ships changed
// since; "renew", a renewed trial on `head` due first, with the `files` that ship and changed; "unread", where git
// cannot say, which cuts nothing and makes nothing due.
export function cutWay(git, tried, head) {
  if (tried === head) return { way: "tried" };
  let differ;
  try { differ = git(["diff", "--name-only", tried, head, "--", WORKFLOWS]).trim() !== ""; } catch { return { way: "unread" }; }
  if (!differ) return { way: "tried" };
  const files = shipped(git, tried, head);
  if (files === null) return { way: "unread" };
  return files.length ? { way: "renew", files } : { way: "head" };
}
