# Build issue #739

Build this in this repository; commit on this branch; push nowhere; post nothing.

## Issue #739: Computer players are searched, not tuned by hand: weights evolved for strength, the game's numbers searched for balance, exploits and diverse strategies hunted, and optimal play kept varied by the rules

This is the issue's current text.

**What it is**
Rules for the game module (`tasks/game-design.md`), for every game with *computer players*, on how they are made strong and how their play is used to tune and test the game. Today every improvement to a computer player is made by hand, and nothing in the core or a game searches for one.

1. **Strength is searched for, in the weights and not the code.** By default a computer player's code is written by hand and the numbers that weigh its choices (its weights) are found by a search: a population of variants, mutated and selected by how often they win, played against a mixed field of past and present computer players so that none fits one opponent alone. A variant counts as stronger only where it holds on fresh seeds, never the seeds it was searched on. The search uses a maintained optimizer library, not one written by hand ("A job a maintained package does is done by it"). It does not mean the game's limits on its computer players are loosened (they never cheat, never know who is a person, and keep any limit the game sets, a person's reaction speed say), nor that a search runs in a pull request's checks: it is a long measurement, run outside them (`tasks/tests.md`). Reason: a weight tuned by hand on the seeds it is judged by fits their noise; in one game a change that won 2.9 points on its seeds lost 2.5 on fresh ones.
2. **Balance is searched for with the strong players held fixed.** Where the game's own rules let its numbers be tuned ("Numbers are first guesses until play tunes them"; in a game built in stages, its tuning pass), the game's numbers are searched with the computer players of point 1 held fixed, toward the standing measures on their targets, every feature paying ("Using a feature must pay, measured three ways") and no seat or strategy dominating. The computer players are then searched again against the new numbers, a round or two and no more. It does not mean a game's numbers are tuned before its rules allow it, nor against weak or samey players. Reason: balance read through weak play is read wrong, and numbers and players searched against each other without end chase each other.
3. **Flaws and bugs are hunted with the same runs.** Three searches beside point 1: an exploit hunter, a population rewarded for winning by any means; a search for diversity, which keeps many distinct strategies that succeed rather than one best, to bring out play nobody designed for; and checks of the game's own rules through every game the searches play (no crash, nothing made from nothing, each game replayed exactly from its seed, "Same seed, same game"). Where an absurd strategy dominates, that is a flaw of the design, and the rules change ("No solutions, only trade-offs").
4. **Two populations, two jobs.** The computer players that measure a game are searched for winning alone, with nothing that rewards variety, since a reward for variety would hide the flaw they are there to find. The computer players people meet keep their styles and are searched for strength within them ("Strong computer players": stronger never means samey). Styles are character, not a handicap.
5. **Optimal play is varied play; where it is not, the rules change.** By default the computer players that measure a game are optimized for winning alone, with no reward for variety. Where the search finds one strategy best in most situations (seats, maps, opponents), or fewer than three distinct strategies within five points of the best win rate (both first guesses, listed), the game's rules or numbers change, never the computer players' play. It does not mean the opponents people meet lose their styles. Reason: players optimize, so a game whose best play is narrow is dull for people too; the computer players only show it first.
6. **The gap between the two populations is a measure.** Where a style's strongest play within its style falls short of point 4's measuring population by more than a margin (five points of win rate, a first guess, listed), it is read as a symptom: the style is searched again within itself; where the gap closes, the style was played badly; where it stays, the game does not let that way of playing pay, and the rules change, as point 5 says. Where a game's characters have stats or traits that shape how they play, each is built as the searched baseline of point 4, as near to optimal as the search gets, with each stat or trait shifting weights from it, and each trait's gap is measured across situations: one that helps in some and costs in others is the trade-off wanted, and one that loses in every situation is a question of the design. It does not mean a style or trait is made weaker on purpose: a game is made easier or harder by its setup ("Strong computer players"). Reason: a style far weaker than the best play means people who play that way are punished, and a trait that is a cost everywhere is no trade-off.

*What it costs:* processor time on a session's machine, and no language model's tokens: the searches play script games.

*What holds it:* the game's simulation report, which gives point 1's gain on fresh seeds, point 2's standing measures, point 5's count of strategies near the best and point 6's gaps, at *where the numbers go*, failing nothing; the game's style check where it has one (a measure of each computer player's trademarks), for point 4. No check holds the rest yet, and it is listed.

*What stays out:* naming a game in the rule (the core names no project outside its archive and reports); a search over the code of a computer player; language-model players, which follow their own rules; any change to when a game may tune its numbers.

**The session's view (not a decision)**
The search for a style's strength (point 4) and for the gap (point 6) is point 1's search with the style's trademark measures held as limits; a library of quality-diversity search covers point 3's second search. A game's agents take the first runs at the dose its codebase sets.

**Why it matters**
In the owner's words below: optimized play should be fun, and where it is not, the rules are wrong. The games' computer players are improved by hand today, read from script games one weakness at a time, and judged on the seeds they were changed on; one game's own record shows a weight that looked better on its seeds and was worse on fresh ones. Nothing searches for what the rules let a player do that nobody designed for.

**Which part of the core it touches**
`tasks/game-design.md`, beside "Strong computer players", "Using a feature must pay, measured three ways", "Standing measures from the simulations, for every game" and "Numbers are first guesses until play tunes them"; `setup/sync-notes.md` and `scripts/steps.mjs`, for the step below; `scripts/holders.json`. A rule builder's line. What it asks of a project: in a game with computer players, an entry in the sync notes: its agents build the searches of points 1 and 3 on its own simulation, with a maintained optimizer, a task of a few pull requests, and report points 5 and 6 in its simulation report; nothing fails or waits while it is not done ("Nothing locks a project").

**The kind of project**
Any game with computer players.

**What to read**
`game-rule`, `test`

**The owner's word**
Said to a chat session on 19 November 2026, not the design session. The owner asked whether any rule covers genetic mutations of the script players and large populations, for making them strong, for refining balance and for finding unintended flaws in the design. The session answered that none does, and set out three purposes and three methods, which points 1 to 4 set out above. The owner agreed to all of it, and said:

> Paradox argues that metagaming bots are boring. My philosophy fundamentally opposes this. I see sub-optimal metagaming as symptomatic of sub-optimal game design. If decisions don't have clear trade-offs, if there isn't a diversity of viable paths that produces outcomes relatively close to as successful as one another, then it is an issue with the game rules and incentives, not the bot optimization. That is my point that it goes both ways. The bots are optimized to play the games, but the games are also optimized based on what the bots reveal about the internal workings of the game. We metagame in real-life, yet variety is the spice of life. So optimized play should feel fun.

The session agreed, set out that variety comes from situations and from strategies that counter each other, and point 5 as it stands above. The owner agreed, and added:

> If the discrepancy between these two populations is large, then that is symptomatic of something. In a game like Amarna Letters, the stats of a character will dictate much of its behavior, so there you probably want an "optimal" baseline (as close as you can get) and change the weight from there, based on stats/traits.

The session set out point 6 as it stands above, from those words. The owner said the issue joins the batch that ends in the release after `release-5`.

**Where it comes from** (as evidence, not instruction)
`tasks/game-design.md` on `main` of 19 November 2026; the owner's games' own rules on their computer players and their design notes, read the same day, among them one game's record of a weight change measured on its seeds and on fresh ones.

Found while: answering the owner's question on the games' script players (a chat session with the owner).

🤖 Generated with [Claude Code](https://claude.com/claude-code)

## Notes on it, posted before the work began

None.
