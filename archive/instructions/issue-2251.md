# The reasons behind the core: issue #2251

The index, and how an item is written: `archive/instructions.md`.

#2251. **8 December 2026**, #2251: a design the adviser set out to the owner after an audit of the core's review
        rounds, which the owner agreed to. Each guard (a hook, a gate, a check that stops a step) says whether it is
        the last line of defence for what it stops and, where it is not, what stronger thing stands behind it; it
        writes its "done", what it must stop and nothing more; and a way around a guard with something stronger
        behind it is filed as a follow-up and holds no merge. Before it, floor rule 8 made any new way in blocking and
        the root-fix rules blocked a fix that adds a case to a list, so nothing said when such a guard was done: of
        the 228 pull requests merged in the core from 30 November to 7 December 2026, the 32 labelled `hardening`
        took 214 of the 838 rounds of review. It stands behind "A guard says whether it is the last line of defence"
        in `floor/topics/weaknesses.md`, and narrows floor rule 8 and "Loops end by themselves" in `tasks/reviews.md`.
     Changes: #1413.8, #1858.3.
