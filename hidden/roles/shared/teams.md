**A person's approval follows the host.** By default a pull request merges with no person's approval,
as the starter kit's ruleset asks none; where the host's protection of `main` asks for approvals, it waits for them,
from owners other than the one whose session wrote it, its line `Waits on: the owner: will an owner other than its
writer approve it?` with the label `needs-owner`, and its builder goes on with the next task. The count is the host's
alone, read from its protection of `main`, never from a file a change could edit. It does not mean that an agent
approves, under any owner's login: an approval is a person's own. Reason: whether each change is approved is the team's
choice, and its host already enforces it. Held by GitHub's ruleset on the default branch, which refuses the merge
without them.
