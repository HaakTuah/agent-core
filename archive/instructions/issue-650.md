# The reasons behind the core: issue #650

The index, and how an item is written: `archive/instructions.md`.

#650. **18 November 2026**, #650, from a chat session with the owner, read with its note of the same day on #654. Told
     that a public database listed no known vulnerability for the parser's package, the owner asked whether such sources
     are checked as a standard when a package comes in; the lookup asked a package's existence, age, publisher,
     signature and digest, and nothing asked whether the version taken is known to be broken, when it came in or after.
     The owner agreed that the lookup asks the registry's own database of known vulnerabilities for each version a pull
     request brings and fails one listed as vulnerable or malicious with its mend; that the packages in the core's lock
     files, and then every project's, are asked the same once a week, a finding with a fixed version a session's task
     and one without listed for the owner, a High one holding the core's release until mended or judged; that the state
     report lists a package the project names itself whose repository is archived or that has had no release for two
     years; and that a session switches on the host's dependency alerts where they are free. No score and no further
     gate, which the session advised against. It stands behind "A version known to be broken is not taken" in
     `floor/topics/dependencies.md` and "The host's dependency alerts are switched on" in `floor/topics/weaknesses.md`.
