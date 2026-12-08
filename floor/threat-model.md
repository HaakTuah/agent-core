# The threat model: what every project shares

Each project's own threat model adds its users, their ways in and its lower stakes, and a security review reads both.
Rules cited: the floor's.

- **Everything counts as public,** whoever can read it today: every file, its history, every PR, issue, comment and
  workflow run. An attacker reads the code, the workflows and these rules first: no defence may rest on not being known.
- **Who:** anyone on the internet: they write issues and comments, open PRs from forks, publish a package or action a
  repository uses, or plant text on a page an agent reads; and whoever the project's own model adds.
- **What is protected:** the owner's accounts and their tokens (rules 1 to 4), the owner's own computer (rule 8), any
  machine of the owner's where agents hold sign-ins (rule 18), `main`, the workflows that deploy and what users get
  (rules 2, 3 and 12), and the project's users, as its own model says.
- **Lower stakes:** a slowdown or crash confined to one user's own session, from input only that user chose, is Low;
  from input someone else shaped, it is not.
- **The ways in:** the workflows (rule 2); dependencies and actions (rules 2, 7, 10, 15 and 17); outsiders' text
  reaching an agent (rule 4), above all one holding sign-ins (rule 18); a message from the adviser carrying the owner's
  yes for money, a step that cannot be undone or a run without permission checks (rule 4), where an adviser tricked by
  text it read, or a session that started the receiver and names it a false hand-off, could relay a yes never given,
  narrowed by the log written first, the sender the host stamps, the hand-off known from a brief or the owner, never
  the message, and each yes's limit, the rest a risk the design takes; the project's own inputs (rule 5); in a team,
  the account of any person the host lets write, whose words the agents follow (rule 4).
