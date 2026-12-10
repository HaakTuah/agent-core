# Game design: a game the project designs

Read when a task touches the rules of a game the project designs, its features or its computer players: the kind
`game-rule`. Of a game whose rules are given, these points bind only what the project adds or may choose (the base they
are read with, `tasks/game-design.md`, "A game whose rules are given is built as given").

- **Don't prohibit; give it its real cost,** so the player keeps its agency. An action a player
  could realistically take is never forbidden because it seems unwise; the game's own rules make it as costly, risky and
  rare as it really was, so the rare exception stays possible, as Hannibal crossed the Alps.
- **No solutions, only trade-offs.** Every feature helps in some situations and costs in
  others: none is always right or always wrong to use, nor makes a player safe, as the measurement
  of `tasks/game-design.md` checks ("Using a feature must pay").
- **Reality first.** Where the real world, or the history a game is set in, is interesting
  enough on its own, the game takes it as it was and invents nothing in its place; invention fills only what reality
  leaves silent, or what play cannot bear, and only after trying to keep both.
- **Effects from causes, as deep as pays.** Every effect comes from a cause, and the deeper
  and better grounded the cause, the more compelling the outcome, even where a player never sees every link:
  - a quantity follows what drives it, never a flat share;
  - what goes wrong for a player comes from a cause it could reason about, chance standing in only for causes too small
    to model;
  - nothing appears or vanishes without a cause it could name.
  - Depth stops where more simulation no longer pays for what it costs to build and run.
  - Depth underneath costs a player no attention; what a player must follow is kept readable by teaching and showing it,
    never by making the simulation shallower.
- **Levers, not luck.** Where chance enters, players have levers to prepare for it or answer
  it, so no outcome is decided by chance alone.
- **Chance comes before the choice where it can.** By default a draw comes before the choice that
  answers it, so the player decides knowing it; where it must come after, a lever ("Levers, not luck") lets the player
  answer it once it is known. The trigger is a change that adds or moves a draw: its builder places it so, and says in
  the change which of the two holds. It does not mean no chance after a choice, nor a lever that takes the risk away
  ("No solutions, only trade-offs"). Reason: chance after a choice no lever answers turns a good decision into a coin
  toss. The design check reads it; no check holds it.
- **Different data, same rules.** No rule checks which player, faction or character it is: what sets
  one apart lives in its data and starting conditions, which every rule reads alike; only presentation and voice may
  name one.
- **The order of resolution never decides.** When two act at the same moment, the outcome does not
  depend on which the game settles first: they share, or a seeded draw decides.
- **Everything new belongs.** Every new feature feels balanced, cohesive and purposeful, and fits the
  rest of the game: it reads and changes quantities other systems use, never keeping its own beside them, each through what the system that owns it offers (`tasks/code-shape.md`, where the *computer players* are a
  system of their own, of the domain `computer-players`).
