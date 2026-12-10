# The reasons behind the core: issue #2463

The index, and how an item is written: `archive/instructions.md`.

#2463. **10 December 2026**, #2463, from a chat session with the owner. The owner asked whether Haiku could take
     development work at lower cost with no real loss of quality, then whether Sonnet should be tried further, then
     whether the review sessions were spending well, and agreed to the trials the issue sets out, points 1 to 11: Haiku
     at high against Sonnet as each lane runs it on bug fixes and reworks of tests; Sonnet at high against Opus at high
     on pull requests that change only scripts, checks or records, with no rule text and nothing in automated workflows
     or settings; and the revision's reviewer on Sonnet at high against Opus at high, on pull requests that change no
     rule text and nothing that runs with power. Each arm runs until 20 pull requests on each model have merged, stops
     early where the cheaper model's blocking findings are clearly worse after 10, and moves its kind only where quality
     is no worse within noise and the cost is lower; rules, security, the design checks, the orchestrator and every
     other review stay on Opus. The reason: no one had measured where the cheaper models' threshold lies, and the reviews
     can cost more than the build while no cost line counted them. The reason the rule gave before, kept here as it
     left the rule: on 19 November 2026 all eleven of the core's builders ran on Opus at high, three bug fixes among
     them, and the earlier rework of the tests (#715) on Opus too, where the tier table gives routine work to the middle
     tier; two trials, each changing one thing, then read the findings, rounds of review and bugs that reached `main` by
     `scripts/builder-trial.mjs`: Sonnet against Opus for bug fixes, "no worse within noise" on 20 November 2026
     (#1023), and Sonnet at medium against Sonnet at high (#767.4). It stands behind "A bug fix and a rework of tests are
     built on Sonnet" in `AGENTS.md`.
