# Game design

Read before changing a game's rules, features, controls, feedback, pacing, computer play or
screens, and before polish work. For changes to play, including bug fixes, list the kind
`game-rule` under “What to read”. For screens and polish use the kinds `screen` and `polish`.
A feature is any move, rule or power a player can choose to use.

Issue numbers refer to agent-core.

These rules hold for every game. Those for a kind of game stand in a part of their own beside this file, taken with
it and left out with it, as a project takes or leaves any module: `kinds/game/game-design.designed.md`, a game the project
designs; `kinds/game/game-design.model-players.md`, a game with model players; `kinds/game/game-design.online.md`, a game played
online; and `kinds/game/game-design.screen.md`, how a game played through a screen answers a player.

- **Play the changed moment.** When a change affects controls, choices, feedback or pace, even with
  the screen unchanged, the builder tries it in play before review.
  - Choose from a cue in the game, observe the response and use it to choose the next move.
    A model can play this way with suitable observations and controls, including text in a text
    game. Distinguish those choices from scripted reactions, fixed inputs and watching a run.
  - Are the controls intuitive and responsive? Does the player understand the choices and have
    time to act? Retry to see whether practice helps. For example, after a miss, what
    prompted an earlier jump? Separate tool delay from game delay. Paused play cannot show
    real-time feel.
  - Use screenshots for layout, clarity and what stands out. Use short recordings where motion,
    timing, sound or a transition matters and can be observed. Keep the screen checks and
    independent critique (`kinds/screens.md`, points 17 and 18).
  - In the change, separate what happened and what informed the next choice from impressions
    of fun, mastery, confusion or frustration. The owner decides enjoyment and direction.
    Fix clear problems within approved goals through ordinary review and retry the affected
    moment where possible. Queue uncertain design questions or larger changes as usual.
  - The one condition that changes it is an unavailable method. Use only available, authorised
    means. Say what remains untested and continue with what works. This adds no requirement
    for tools, access, spending or approval and waives no safeguard.
    Reason: identical scores can hide whether a player learned from a miss or guessed.
    Held in part by `tests/round-trip-test.mjs` in the core for delivery. Reviewers judge the play evidence.
- **The computer players never know who is a person.**
  - Nothing in the logic of the *computer players*, nor in *what they are shown*, says whether another player is a
    person; they judge every player by behaviour alone, so the game tests everyone alike.
  - The game makes no tells that give a person away, such as computer players that answer at once.
  - The one condition that changes it (#484): a game may make knowing who is a person a setting, where knowing is part
    of what the game is for and its *game page* says so; whatever is measured (the simulations, the standing measures,
    an experiment) runs with the setting off. It does not mean a tell stays in where the setting is off. Reason: a
    party game with model players may be played for knowing, and a rule that forbids it would stop that game.
- **The computer players never cheat.** They hold nothing a player in their place could not
  see or know: no sight through what hides the game from a player, no knowledge it was not given.
- **What must be remembered is decided once for each game.** By default the *game page* says, once
  for each game, whether remembering what has been played is part of the skill. Where it is not, the game shows what has
  been played to every player, people and *computer players* alike, in *what they are shown*; where it is, the computer
  players remember no better than a person at their setting could. The trigger is a change that lets something played
  leave the view (a card discarded, a move made): where the page holds no decision, its builder writes one from the
  owner's past words (the *settling references*), or the stand-in's reading where they say none, marked so until the
  owner's words replace it, and holds the change to it. It does not mean a computer player forgets on purpose what the
  game shows to all. Reason: a computer player with perfect memory among people who forget cheats in effect, and one
  that forgets what all can see plays weak. Held, in part, by the game's own test that compares *what they are shown*
  with what the game shows a person, where it has one.
- **Using a feature must pay, measured three ways.**
  - For every feature, the *use-against-ignore measurement* plays *measured players* that use it where it fits, as they
    play, against copies that always use it and copies that never do, the rule itself unchanged, and *where the numbers
    go* shows how often each used it, how often it worked and who came out ahead, by more than chance (its threshold a
    first guess, listed).
  - If those that use it where it fits do not beat both those that never and those that always do, the change says why:
    the feature does not matter, and is reworked or cut, or they play it badly, fixed in the same change; or, in a game
    built in stages and not yet feature complete, what it needs to pay comes in a later stage, which the change names,
    none left unpaid once the game is complete; its counterweight never waits ("No stopgaps").
  - One too rare to move whole games is judged per use, each use played on with and without it.
  - Every feature is measured against players who play its counter.
- **Standing measures from the simulations, for every game.** By default every game reports, from the
  whole games its *measured players* play, five measures at *where the numbers go*: the win rate by seat or starting
  place; how often the leader at a third of the game goes on to win; the spread of a game's length; the time a player
  spends knocked out or with no real choice; and the share of turns with only one sensible move. Each stands against a
  target, a first guess listed beside it ("Numbers are first guesses until play tunes them"). The trigger is a change to
  the rules: its builder runs the simulations and reports each measure against its target in the change. It does not
  mean a measure past its target blocks the change, which says why, as "Using a feature must pay" asks of a feature; nor
  that the leader is held back, or whoever is behind helped, by breaking the rules for them ("Different data, same
  rules"). Reason: a leader who runs away, a seat with an edge and players with nothing to decide show in these numbers
  long before the owner finds them in play. The simulation's report shows it, failing nothing; no check holds it yet.
- **No feature only people use.** Every feature a person can use, the *computer players*
  use too, where it pays and with success at least sometimes: one only people use goes untested and hands them an edge
  no rule intended.
  - A feature is not finished until the *measured players* use it so, by the point above's numbers.
- **No rule untaught.**
  - Every rule a player needs is in *where rules are taught*, added or changed in the same change as the rule.
  - When a rule acts on a player, the game shows it where and when that player could know it.
  - Whatever the game shows, a last-known position or an old report among it, and every mistake a player makes in
    testing, are held to `kinds/screens.md`, point 13; a player may still lie.
- **Teaching has an order.** By default a game teaches one new thing at a time, in play, not in text:
  first where a mistake costs nothing, then under pressure, then combined with what came before. The trigger is a change
  that adds or changes a rule a player must learn, or what comes before the first real choice (one that changes how the
  game goes, not a menu's): its builder places what it teaches in that order and measures the time from opening the game
  to the first real choice against the target the *game page* gives, a first guess until play tunes it, which it writes
  there where none stands. It does not mean a rule is left out of *where rules are taught*, nor difficulty that shifts
  in secret: a game is made easier or harder by its setup ("Strong computer players"). Reason: a player handed several
  new things at once, or text before the first choice, learns none of them. Held, in a game with a screen, by the check
  `first-choice` (`kinds/screens.md`, "What holds it"), for the time; the design check reads the order.
- **A loss explains itself.** By default, after a round a player has lost, the game lets that player
  see what beat them: the moves, causes or numbers that decided it. The builder of a change to how a round ends, or to
  what decides it, makes it so. It does not mean the game tells a player what to do next time. Reason: a loss a player
  cannot explain reads as unfair, and the owner finds it in play and sends it back. In a game with a screen the critique
  asks it ("After a loss, can the player see what beat them?"); no check holds it.
- **Strong computer players.** The *computer players* play as competently as they can,
  within the limits their game sets them, never weaker on purpose (a game is made easier or harder by its setup
  instead): the rules are measured through their play, and weak play hides what is wrong with a rule.
  - Stronger never means samey: where there are several, each keeps its own style, checked before and after a change to
    their play.
- **A game whose rules are given is built as given** (#484). By default, where a game is a traditional one, or its
  rules come from a rule set the owner hands in, those rules as written down are its spec, and the points on design
  of this module ("Don't prohibit", "No solutions", "Reality first", "Effects from causes", "Levers, not luck" and "Using a
  feature must pay") bind only what the project adds or may choose: options, table sizes, variants, and how the
  *computer players* play. Where the measures show a given rule never pays, or that chance alone decides it, the
  builder who finds it reports it to the owner on the *game page*, and no session changes the rule. It does not mean
  the measures are not taken. Reason: a traditional card game forbids a play outright, and a builder holding it to
  these points would either stop or break them without saying so. Held by no check: whether a rule is given is read
  from the game page by the design check.
- **Every game says what it is for, on one page,** its *game page*: what the player does from minute
  to minute, what winning is, two or three kinds of experience it aims at, in the owner's words, the target of "Teaching
  has an order" and what "What must be remembered is decided once for each game" asks it to decide. By default the
  builder of a game's first stage writes it; for a game that stands with none, the builder of its next change that adds a feature,
  quoting the owner's past words (the *settling references*), and where they name no experience, the stand-in's reading,
  marked so until the owner's words replace it (`roles/shared/inbox.md`). The builder of a change that adds a feature
  says in the feature's entry (its issue, or the task that names it) which of those experiences it serves, and the
  design check reads the feature against the page. It does not mean a theory of play used as a checklist, tricks that
  hold a player (daily rewards, streaks, timers that punish leaving), or a model's verdict on whether it is fun, which
  stays the owner's own play. Reason: a feature that serves none of the aims the owner set is still built, and the owner
  finds it only in play. The design check reads it; no check holds it yet.
- **A game takes each kind that is true of it** (#484). By default a game is sorted by what it is made of, never by a
  genre, and takes every kind that is true of it: a game the project designs, an emergent simulation, a traditional
  game, a game with model players, a game played in real time, a game played online, a show for a room; one game takes
  several. The trigger is a game's first stage, or a change that makes another kind true of it: its builder writes
  each kind that is true of it on the *game page*, which holds them, since nothing reads a game's kinds yet (#484,
  points 6 and 11). It does not mean a list of genres, nor that a kind binds before it is true of the game. Reason: a
  list of genres puts each game in one box, where one game is made of several kinds. The design check reads the page;
  no check holds it yet.
- **A game's copy of a rule of its kind goes at the sync that brings it** (#484, point 10). By default a game keeps the
  rules it writes for itself, and whom each is about, this game, its kind or every game, is answered as the project's
  own rules are listed (`setup/rules/holders.md`, "A project's own rules name what holds them"). The one condition that
  changes it: a sync brings the core's rule for the kind, or for every game, written from a game's own once a second
  game needed it, as the core's `core-changes/rules.md` says. Then the session that syncs takes out the game's own copy at that
  sync, in a pull request of its own beside the sync's, which stays pure, and points to the core's rule ("One fact, one
  place"). It does not mean the copy goes before the core's rule has reached the game, nor that what the game's rule
  held beyond the core's is dropped: that part stays the game's own. Reason: a rule kept in two places drifts apart.
  Held by the copies check, once a rule stands in both places, in part.
- **Every stage is a game.** A game built in stages ends each stage in one someone can play from
  start to finish and enjoy; a feature that makes sense only once later ones exist waits for them.
- **The first stage is the loop alone.** By default a game built in stages has as its first stage
  only what the player does from minute to minute and its win, as the *game page* says them. The trigger is a change to
  a game whose loop cannot yet be played from start to finish: its builder builds only toward that loop, and a feature
  beyond it waits for it, as the change says. It does not mean the loop is final: a later stage may change it, measured
  as any change is. Reason: what a game is for is proven only in play, and what is built before the loop plays rests on
  a guess. The design check reads it; no check holds it.
- **No stopgaps.** The work serves the finished game, so nothing is built for the meantime: where a
  change comes before a feature it would want, the game stays as it is until that feature comes, and the change says so.
  - A lever is built with the counterweight that answers it, never with a stand-in for it, one moved in the order of
    work if need be.
  - It speaks of what the game offers its players, not of how its code is rebuilt: a named bridge that a stage of a
    large refactor leaves, with the task that removes it queued, is none (`tasks/cleaning.md`).
- **Numbers are first guesses until play tunes them.** A number a change sets that neither
  reality nor its causes fix (a time, a cost, a chance) is a first guess, listed in the change and tuned by measured
  play, never just picked.
  - While the systems that change its effect are still being built it stays untuned, and a tuning pass takes them
    together once they stand.
  - Anything that makes the game unplayable for testing is fixed at once.
- **Players always play the newest version:** the one built from the default branch's newest commit whose checks all
  passed, published within one run of its merge (floor rule 12); the general form, and the check after a release:
  `tasks/keeps-working.md`.
  - Opening the game starts its newest version; where it cannot load itself anew, the game says a newer one is out, with
    one click to play it.
  - A version that only fixes or looks different takes over by itself as soon as it interrupts no game in play (between
    rounds, at a turn of the game's clock, or at the next launch); one that changes play waits until the game in play
    ends or the game is next opened.
  - A saved game opened in a newer version carries on in the newer rules, and its log marks where they changed.
- **Same seed, same game.** The general form: "A failure can be replayed from what it left" (`tasks/keeps-working.md`).
  A game replays exactly from its seed within one version of its
  rules, and where people or language models play, from its log of every input and every model answer, the model and its
  prompts counting as part of the version:
  - a change that should change no play proves it by the same seeds and logs;
  - an optimization that changes decisions proves, on fresh seeds, that nothing a player would notice did (skill,
    styles, feel and look, within noise);
  - one that changes play says what it changes and starts a new version;
  - one made for speed, of either kind, shows its numbers before and after, against a game's *speed budget* (the time
    of a frame and of a turn's computing): `tasks/keeps-working.md`.
  - A game whose rules changed while it was played replays exactly only from the change on.
- **Readable by every player.** *What they are shown* tells the *computer players* what
  the game shows a person, as plainly and in the same order, so that every player reads the game on equal terms. The
  general forms (at a glance, nothing by colour alone, reduced motion keeping whatever informs, one name for each
  thing) are `kinds/screens.md`'s points 9, 12 and 13: a game with a screen takes both modules.
