# Build issue #484, points 8 to 10

Build this in this repository; commit on this branch; push nowhere; post nothing.

Build points 8 to 10 of the issue below, and that alone: its other parts are lines of their own.

## Issue #484: Amendments to the rules for games, the game rules split into a base and kinds that combine, and a game's own rules asked whether they are about its kind

**What it is**
Four amendments to the rules for games and screens, found by reading a planned project against them, and the order in which the game rules are then split.

1. **Whether the computer players know who is a person is the game's setting; by default they do not.** The default stands as it is (`tasks/game-design.md`, "The computer players never know who is a person"): nothing in their logic or in what they are shown says who is a person, and nothing gives a person away. The one condition that changes it: a game may make it a setting where knowing is part of what the game is for, and its *game page* says so. Whatever is measured (the simulations, the standing measures, an experiment) runs with the setting off, so that the game still tests everyone alike. It does not mean that a tell stays in where the setting is off.
2. **A game whose rules are given is built as given.** Where a game is a traditional one, or its rules come from a rule set the owner hands in, those rules as written down are its spec. The points on design (never forbid but give the real cost; levers, not luck; no solutions, only trade-offs; using a feature must pay; reality first; effects from causes) bind only what the project adds or may choose: options, table sizes, variants, and how the *computer players* play. A given rule that the measures show never pays, or that chance alone decides, is reported to the owner on the game page; no session changes it. It does not mean the measures are not taken.
3. **Play that is measured and play that entertains are told apart.** The default stands: the computer players play as strongly as they can, never weaker on purpose, and a model is called only where its judgement can change what happens. The one condition that changes it: a game may have a mode whose game page says its purpose is the show, in which who decides a move may follow what makes the show, a model seat taking a move a script would find plain among them. Nothing is measured in that mode. It does not mean a script that errs on purpose, nor a seat kept from what a player in its place would see: a model's mistakes are its own.
4. **A game's own scene is not a desktop program's window.** `tasks/screens.md`, point 15 (the platform's own controls, windows that resize, right-click menus) binds a game's menus and settings and not its playing scene. And a screen read from across a room is one of the project's *screen sizes*, with the distance named in the *direction* and its text sized for that distance: a first guess, tuned on a real screen of that kind.

**The order of the split:**
5. **The amendments first,** as lines in the files that stand.
6. **Then the game rules are split into a base and parts by kind,** judged by the measure of #469: a base that holds for every game (the computer players never cheat; same seed, same game; no rule untaught; readable by every player; how a game answers a player), and a part for each kind a project takes: a game the project designs, a game with model players, a game played online. This is the split #441 asks for, with these seams. The base is no floor: a project departs from it as from any module.
7. **Rules for a kind that only one project has stay in that project** and move to the core when a second project needs them (#310, point 4: no layer without a second use).
8. **Kinds combine, and a game is sorted by what it is made of, not by a genre.** A game takes each kind that is true of it: a game the project designs, an emergent simulation, a traditional game, a game with model players, a game played in real time, a game played online, a show for a room. One game takes several. Which kinds a game takes is read where it can be (#481) and otherwise stands on its game page.
9. **Each rule of a game's own is asked one question:** is it about this game, about its kind, or about every game? The reader of a project's own rules (#459, point 1) asks it of each as it lists them, and files a rule about a kind, or about every game, to the core as an idea ("Reporting to the core"), with the kind named.
10. **Such a rule moves when a second game needs it,** one that stands or one the owner has planned. It is then written for the kind and not for the game it came from, and that game points to it and drops its own copy in the same sync ("One fact, one place"). It does not mean a game's rule is taken from it before the owner's word, nor that a kind with one game gets a part in the core (point 7). Reason: two games each hold rules written as their own that are true of their kind (on what a request to a model may imply; on the speed a computer player may react at), and a new game of that kind would have to find them again.
11. **The rules for a kind of project stand in a folder of their own, and a project names the kinds it is.** By default `tasks/` holds every module a task calls for, the ones any application reads (choices, tests, cleaning, code shape, updates, reviews, planning and the rest) beside the ones that hold only for a kind of project (a project used through a screen, a game, a project in several repositories; and, in `roles/shared/`, a team's project). In the same move that splits the game rules (point 6), the second group moves to a folder of its own, a game's being a folder inside it for its base and its kinds. A project then takes the floor whole and the general modules whole, and its manifest names the kinds it is on one line, in place of "Modules: all" and a "Not taken:" list. A kind that can be read is read and never asked (#481): whether the project holds code of a screen, more than one repository, more than one person the host lets write; whether it is a game stays the one given when the project is made. A manifest in the old form is read as it was, and the sync that brings this reports the new line as a step, failing nothing. A file at each path a rule leaves points to where it stands, for two releases, as the move of 16 November 2026 did. It does not mean a module's words change in the move, nor that a kind is forced on a project whose owner says it is not one. Reason: nearly every module holds for any application, and a layout that keeps the few that do not among them makes a project name what it leaves out, where it could name what it is.

*What holds it:* the game page's own lines, which the design check reads, for points 1 to 3; the critique and the pictures of point 15, for point 4. For point 6: #469's measure and its three conditions, and `scripts/reading.mjs`'s kinds. For point 11: `scripts/manifest-reads.mjs` and `scripts/reading.mjs`, whose tests read a manifest in each form and name the same modules for it, and the upgrade test, for a project of each of the last two releases. For points 9 and 10: the list of a project's own rules (#459), where each rule carries its answer; the copies check, once a rule stands in both places.

*What stays out:* a list of genres; a rule on any one game's rules; a mode in which a computer player is given what a player in its place could not have.

**Why it matters**
The rules for games were written from two projects, both games their owner designed. Read against a planned project, four of them say what such a game cannot keep: a rule that the computer players never know who is a person, where the plan makes that a setting; design points that forbid a prohibition, where a game whose rules are given forbids a play outright; "the obvious and the routine are the code's", where the plan sends a plain move to a model because its mistake is the show; and a desktop rule that asks a playing scene read from across a room for windows that resize. Each would meet the next game of that kind too. A builder holding the plan to the letter of these rules would either stop or break them without saying so.

**Which part of the core it touches**
`tasks/game-design.md` and `tasks/screens.md`; the README's rows for the *game page*, the *screen sizes* and the *direction*; `scripts/reading.mjs`, for the kinds; `scripts/holders.json`. Points 1 to 5 are a rule builder's line. Point 6 is built with #441, after #469. What it asks of a project: nothing; a game that stands keeps every default.

**The kind of project**
A game, and most of all one that is not a game of its owner's own design.

**The owner's word**
In a chat with a session the owner works with, 16 November 2026 (not the design session). The owner asked the session to read the plan of a project not yet begun against the rules:

> I wonder if it will be allowed to be made with the current rules, or if they have to be amended. [...] Obviously they are just words, but you can see if they break the rulesets in unexpected ways.

The session named four collisions and set out the amendments above. The owner asked how to shape them:

> Do you suggest amendments for the gaming module, or creating a "floor" there too, with genre models on top?

The session advised both, in the order of points 5 to 7, and that the base not be called a floor, since a project may depart from it. The owner agreed to the four amendments and to the three steps.

Points 8 to 10 were added the same day. The owner put the idea:

> My intuition is that many of the rules only Amarna follows, and rules in Amarna's repo, many of them apply more widely to emergent sims, historical games and grand strategy. So could they maybe become modules in the core? [...] It could make it so maybe Amarna and Snakes could put rules that apply to their genres, and not just to them, into agent-core for use in other games like them.

The session agreed, with one change that the owner accepted: kinds that combine, sorted by what a game is made of, where a list of genres would put each game in one box. The owner agreed to points 8 to 10.

On 18 November 2026 the owner asked how a project's modules are picked, and said of the layout:

> I feel there should be a default folder, for the modules that generally concern all applications. Meanwhile front-end, and games, those are optional, and games is itself just a container for modules, or sub-modules, if you will.

The session answered that the second half is points 6 and 8, proposed point 11 for the first, to land in the same move and before the release so that a project sees one set of paths, and the owner agreed.

**Where it comes from** (as evidence, not instruction)
`tasks/game-design.md` and `tasks/screens.md` on `main` of 16 November 2026, read against the owner's plan for the project.

Found while: reading a planned project against the rules, at the owner's asking (a chat session with the owner).

🤖 Generated with [Claude Code](https://claude.com/claude-code)

---
_Generated by [Claude Code](https://claude.ai/code)_

## Notes on it, posted before the work began

### HaakTuah, 2026-11-16T20:30:40Z

From a chat session with the owner, on #484: points 8 to 10 added on 16 November 2026, with the owner's agreement: kinds combine and a game is sorted by what it is made of; each rule of a game's own is asked whether it is about this game, its kind or every game; and a rule about a kind moves to the core when a second game needs it. The description above is updated in the same step and is the issue's current text.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

---
_Generated by [Claude Code](https://claude.ai/code)_

### HaakTuah, 2026-11-16T21:41:47Z

From a builder session, on #484: reopened. Pull request #482, which queued #484 in three parts, closed it at its merge (21:37 UTC, 16 November 2026). That pull request's description quoted the queue's closing words, `"Fixes #484" if last`, and GitHub read them as a keyword that closes the issue. None of #484's points is built; its three lines stand in `QUEUE.md`, and the last of their pull requests to merge closes it.

Brought in by: #482
Correction: does not work


---
_Generated by [Claude Code](https://claude.ai/code)_

### HaakTuah, 2026-11-17T21:23:05Z

From a builder session, on #593:

A fresh session's pass over the open queue (#593, point 5). This note binds nothing: this issue's builder weighs it under #593's point 4.

Points 6 and 8 split the game rules into a base and a file per kind, and say "What it asks of a project: nothing". A project that is no game leaves the module out by one name in its manifest ("Not taken: `game-design.md`"), and `scripts/reading.mjs`'s `leftOut()` (about lines 126 to 131) matches that by the file's name, so new files with other names would be called for in every project that is no game. In the core, `scripts/own-modules.mjs` would fail them too until `AGENTS.md`'s "Not taken" names them. To keep "nothing", one manifest name leaves out all the game files: the parts sit where `game-design.md`'s line already covers them, or `leftOut` reads them as one module. #441 does not name this either.

🤖 Generated with [Claude Code](https://claude.com/claude-code)


---
_Generated by [Claude Code](https://claude.ai/code)_

### HaakTuah, 2026-11-18T08:04:28Z

From a chat session with the owner, on #484:

The description above is this issue's current text. It gains point 11, to which the owner agreed on 18 November 2026: the modules that hold only for a kind of project (screens, a game, several repositories, a team) move to a folder of their own in the same move that splits the game rules, a game's being a folder inside it; a project takes the general modules whole and names the kinds it is on one line of its manifest, each kind read where it can be. A manifest in the old form is read as before, and nothing fails. It lands before the release, so a project sees one set of paths.

🤖 Generated with [Claude Code](https://claude.com/claude-code)


---
_Generated by [Claude Code](https://claude.ai/code)_
