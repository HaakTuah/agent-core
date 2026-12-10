# Game design: how a game answers a player

Read when a task touches a game's screen, or polishes one: the kinds `screen` and `polish`. It is read with
`tasks/screens.md` and the game rules' base, `tasks/game-design.md`.

- **The polish lane** also takes its finds from whole games watched at top speed, on a phone and on desktop, and proves
  play unchanged by "Same seed, same game" (`tasks/game-design.md`).
- **A game's own scene is no desktop program's window** (#484). By default `tasks/screens.md`, point 15 (the
  platform's own controls, windows that resize, right-click menus) binds a game on a desktop as it binds any program.
  The one condition that changes it: in a game, it binds the game's menus and settings and not its playing scene. It
  does not mean the menus and settings are spared it. Reason: a playing scene read from across a room has no window to
  resize, and a builder holding it to point 15 would add one. Held by the critique and the pictures of point 15.
- **How a game answers a player.** In a game played through a screen, each point below binds as
  `tasks/screens.md`'s points do ("Whom it binds, and when"), and each check it names is one of that module's, the
  project's own and off until its *screen checks* name it ("What holds it" there). It does not mean that a game with no
  screen is asked anything here. Reason: a game's feel is lost in changes no one times or pictures.
  - **Every action is answered within a tenth of a second.** By default `tasks/screens.md` point 7's tenth of a second
    holds for every input of a game, even where its outcome comes later: a press shows pressed, a move starts, an order
    shows given. The builder of a change to how an input is handled makes it so. It does not mean the outcome comes that
    soon, nor that a computer player answers at once: "The computer players never know who is a person"
    (`tasks/game-design.md`) stands as it is. Reason: past a tenth of a second a player stops feeling the game answer
    its hand. Held by the timed run (`tasks/screens.md`, point 7), from an input to the first change on the screen: the
    check `timing`.
  - **An effect is sized to the event and returns to rest.** The trigger is a change that adds or changes an effect (a
    shake, a flash, a burst): its builder keeps it short and in proportion to what happened, as `tasks/screens.md`
    point 6 asks of any motion, ends it with the screen at rest, takes its length from the system's motion values
    (`tasks/screens.md`, point 2), and spends no effect on every routine action alike, so that the ones that matter
    stand out. It does not mean no effects, nor a routine action left unanswered: the point above answers it. Reason: an
    effect on every action drowns those that tell a player something happened. Held by the check `values`, for its
    length, in part; that it is in proportion only a reader can judge, and the critique asks it ("Is each effect in
    proportion to what happened, and do routine actions go without one?").
  - **The display is judged over the busiest scene,** not an empty one. The builder of a change to what the game shows
    takes its pictures (`tasks/screens.md`, point 17) over the busiest scene a test can stage, which is the play
    screen's state "too many" (`tasks/screens.md`, point 5), and makes what a player must read stay readable there
    under motion and effects. It does not mean a picture of every scene: the busiest one the game's tests can stage.
    Reason: a builder judges the display on the quiet screen it was built on, and the owner finds in play what the busy
    one hides. Held by the check `pictures`, a missing one failing, read by the critique.
  - **A player's settings are remembered.** By default a game lets a player remap the controls, set the size of text,
    have less shake and less flashing, and set each volume apart, and keeps each setting after the game is closed and
    opened again. The builder of a change that adds an input, text, an effect or a sound makes a new input remappable
    and brings the rest under the game's setting for the size of text, for shake and flashing, or for its volume. It
    does not mean a setting with nothing to act on (a game with one sound has one volume), nor that a game that stands
    gains them all in one change: the check's baseline lists what is missing, and tasks bring it. Reason: these are the
    settings players most often miss, and one lost at each launch is set again every time. Held by the check `settings`:
    a game's own test that each setting is there and still there after the game is closed and opened again.
  - **Nothing is told by sound alone.** The builder of a change that adds a sound that tells a player something (a
    warning, a turn, a hit) gives it a sign on the screen at the same moment. It does not mean that a sound that tells
    nothing, such as music, needs one. Reason: a player with the sound off, or who cannot hear, misses what only a sound
    told. The critique asks it ("Is anything told by sound alone?"); no check holds it yet.
  - **Sound has jobs.** By default a sound that tells a player something does one of three jobs: it
    confirms an action, warns, or marks a change of state, with one voice for each job across the game, and the music
    never covers them. The builder of a change that adds a sound or music gives each sound its job and voice and keeps
    the music under them. It does not mean a verdict on how a sound sounds, which stays the owner's taste, nor a job for
    music. Reason: a sound with no job, or a job with two voices, gives a player nothing to listen for. The critique
    asks it ("Does each sound confirm, warn or mark a change, with one voice for each job, and does the music leave them
    clear?"); no check holds it.
