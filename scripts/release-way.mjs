// Where a release's tag can stand (core-changes/releases.md, "A release is cut from the commit its trial tried"; #2413):
// the release workflow's token, a GitHub App's, may create no ref on a commit whose workflows differ from main's, by
// git's push or by GitHub's refs API alike (the probe of #2413), so where the commit its trial tried has other workflows
// than main's newest, the tag stands on main's newest instead where nothing that ships to a project changed between
// the two, and a renewed trial on main's newest is due where something did. Read by the cut (release.mjs, beside this
// file) and by the count of a trial due (release-due.mjs). Git and Node's own modules only.
// Last line: yes. The cut relies on this comparison to decide whether the newest commit can carry the tag.
// Done: refuse that substitution if the comparison fails or any change falls outside the release rule's exceptions.
import { KEPT_AT_CUT, kept } from "./copy-tree.mjs";
import { OWN_FILES } from "./releases.mjs";

export const WORKFLOWS = ".github/workflows";
// The core's own issue forms, which no project reads.
export const FORMS = ".github/ISSUE_TEMPLATE/";

// What the cut leaves out: the entries named in KEPT_AT_CUT (core-changes/ stays subject to the trial even though
// the copy leaves it out), the core's own issue forms and its own files (releases.mjs, OWN_FILES). Every other file of the copy's
// tree ships, whatever it is named (a script named like a test, a record under archive/ or scripts/holders/ included):
// where the workflows differ the tag stands on main's newest on its push's checks alone, so what is left out here is
// only what no file that ships imports (tests/release-test.mjs ties the two; #2416, point 3).
export const stays = f => kept(f, KEPT_AT_CUT) || f.startsWith(FORMS) || OWN_FILES.includes(f);

// What of what ships to a project changed from `from` to `to`, each file by its name, a removed or renamed one by both;
// null where git cannot say, never an all-clear. `git` runs git in a repository that holds both commits and gives what
// it prints.
export function shipped(git, from, to) {
  let files;
  try { files = git(["diff", "--name-only", "--no-renames", "-z", from, to]).split("\0").filter(Boolean); } catch { return null; }
  return files.filter(f => !stays(f));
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
