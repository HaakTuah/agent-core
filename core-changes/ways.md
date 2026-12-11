# What the core asks of itself for each way of running sessions

Read in the core by users and writers of a way's part in `tasks/ways.md`: the kind `way`, the paths `scripts/ways.mjs`
and `setup/server.md`.

**A way's part says only what lies around a session** (#397). Whoever adds or changes what the core says of a way
writes it in its part, naming a product only as an example and "not yet" with its issue where the core has not read
the way's documentation. End the heading with the way's name in backticks. Give each label one item in the order
`tasks/ways.md` lists them. Nothing changes it. A way's part repeats nothing a tool's part or `tasks/reviews.md`
says. Reason: the agents inside follow the same rules. Held in part by `scripts/tools-offer.mjs` for the heading
and labels. No check yet reads whether each way has a part.

**What a way installs is listed** (#397). By default a hook or a setting a way writes into an agent tool's own folder
is named on its part's line *Installs:*, in backticks as the agent-tools check names it (`hook Stop: <its command>`);
"none" where it writes nothing there. The trigger is a part written, or a way found writing what its line does not
name: whoever writes the part, or finds it, names it there in that pull request. The agent-tools check reads those
lines, from the core's copy in a project, and prints each configured hook or setting a line names as installed by that
way, failing nothing for its being unlisted under "agentTools". Nothing changes it. It does not mean the rest of the
check passes it: a hook whose command is not in the starter kit's form fails as any hook does (floor rule 3); nor that
what a way writes outside the project's files is read. Reason: a hook a way writes would read as the project's own,
unlisted, or pass unseen. Held, in part, by `scripts/agent-tools.mjs`, which fails a line *Installs:* in no form it
reads; that a line names all a way writes, by nothing yet.

**The floor, said for each way** (#397). By default a session started through a way is one started, at any depth,
from a session the owner started (floor rules 3 and 18), each in a folder and a clone of its own, and the way is given
no sign-in of another tool's. The trigger is a part written or changed: whoever writes it says so on its line
*Floor:* in plain words, and what else of the floor the way meets. Nothing changes it.
It does not mean a way loosens or adds to the floor. Reason: a way starts sessions that no agent tool's part covers,
and floor rules 3 and 18 name only the sessions the owner starts and those started from them. Held, in part, by the check of
the parts' form (`scripts/tools-offer.mjs`), as a line *Floor:* is one of the labels; what the way is given, by nothing yet.

**A staged run through each way** (#397). By default the staged cases are run once through each way, with sessions
started through it, and recorded with its name beside the tool and the model (`node scripts/staged.mjs --read <case>
<folder> --record --way <its name>`); `node scripts/staged.mjs` says of each way whether a run through it is recorded.
The trigger is a way with no run recorded: a session that can start sessions through it runs them, as
`core-changes/tools.md`, "Proven by the staged cases, tool by tool", says of a tool. It does not mean a way waits for its run
before it is used, nor that its runs change a tool's standing or what holds a release. Reason: the cases had been run
only in a cloud session, so nothing showed that a session started through another way keeps the rules. Held, in
part, by `scripts/staged.mjs`, which records no run whose way has no part and says of each way whether one is
recorded; that the runs are made, by nothing yet.
