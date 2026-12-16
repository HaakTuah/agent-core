// Remove only the detached worktree this run added (#2760). Pruning also drops the indexes of unrelated
// worktrees whose folders are temporarily unavailable. On refusal, leave the tree and its parent for recovery.
import { gitExec } from "./git-entry.mjs";
import { own } from "./own-mend.mjs";
import { guardProcess } from "./revision.mjs";
guardProcess();

/** The cleanup problem, or null. The caller keeps any earlier failure and can still remove its other copies. */
export function removeWorktree(root, tree) {
  try {
    gitExec(["worktree", "remove", "--force", tree], { cwd: root, stdio: "ignore" });
    return null;
  } catch {
    return own`git could not remove the temporary worktree ${tree}. Mend: inspect it with git worktree list --verbose, preserve any unfinished work and resolve any lock before removing only that worktree and its temporary files`;
  }
}
