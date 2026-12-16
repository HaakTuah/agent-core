# Game design: a game with model players

Read when a task touches the rules or play of a game whose players or characters are language models: the kind
`game-rule`. The base it is read with, for every game, is `kinds/game/game-design.md`.

Issue numbers refer to agent-core.

- **Code decides facts; models phrase them,** in a game with language-model players or characters.
  - The game's code decides what is true and what each seat learns; a model adds only voice, personality and judgement
    within its own seat.
  - A model is called only where its judgement can change what happens; the obvious, the routine and the mechanical are
    the code's.
  - **Play that is measured and play that entertains are told apart** (#484). By default the computer players play as
    strongly as they can ("Strong computer players") and a model is called as the point above says. The one condition
    that changes it: a game may have a mode whose *game page* says its purpose is the show, in which who decides a move
    may follow what makes the show, a model seat taking a move a script would find plain among them; nothing is
    measured in that mode. It does not mean a script that errs on purpose, nor a seat kept from what a player in its
    place would see: a model's mistakes are its own. Reason: in a party game a model's mistake at a high point is the
    show. Held by no check: whether a mode is for the show is the game page's to say.
