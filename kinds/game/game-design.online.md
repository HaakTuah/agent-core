# Game design: a game played online

Read when a task touches the rules or the screen of a game people play over a network: the kinds `game-rule` and
`screen`. What holds offline too stands in `kinds/game/game-design.md`.

- **In a game played online, everything new works online,** the same on every screen, with the
  protocol's version raised when its messages change, which an older client refuses as floor topic 5 says ("A reader
  refuses a version it does not know").
