# Recovering an unavailable review capability

Use this only under floor topic 3 in `floor/topics/protected-files.md` **as already adopted**.
For a temporary interruption hold the affected step. If an allowed substitute can do the work,
assign it as usual. A new provider, a hosted integration and a signing service are all optional.

## Who decides

1. The owner identifies a permanent loss with no permitted substitute and initiates a single
   amendment. Record the missing duty, how its outcome will be protected on this amendment,
   the proposed lasting change and the way back. Bind it to the repository, PR, base and head.
   Verify the base against the actual target branch tip. A PR's recorded base can lag.
   Record the expiry and a rising decision number under owner control outside the proposal.
   The owner alone can authorize this substitution. It expires with this revision.
2. The assigned independent reader checks the original duty against the replacement, the
   consequences for each protection and the way back. Read the actual change. Record support
   or opposition and why. Keep all objections. Require evidence of the replacement work itself.
   For example, if a required service closed, have qualified independent reviewers perform its
   work on this revision and record their findings and dispositions. Preserve every other
   applicable review, check and approval. Only the owner can reconcile an unavailable host
   requirement with its verified replacement. If the host still refuses, the merge waits.
3. A fresh successor verifies the decision and assessment through sources independent of
   the proposal and its writers. Confirm the owner's identity, the assignment, qualifications,
   separate sessions and actual work from original records. A shared login, a quotation, a PR
   attachment or two different keys alone cannot establish those facts. If both original
   authenticated records are independently accessible, compare them directly. For portable
   signed records use the procedure below. Never trust the PR's verifier or choice of keys.
4. Immediately before integration recheck the actual revision, owner decision, current
   assignments and checks. Hold on missing, expired, disputed or withdrawn evidence, dissent
   or any unresolved blocker. On a change or withdrawal advance the decision number and require
   fresh evidence. Record the scope, sources, judgments and outcome with the PR, keeping
   confidential evidence private. No agent grants itself powers or changes a host setting.
5. After an eligible merge verify the actual default branch policy and host rules. Reassess
   open PRs against their current revisions. Carry forward only evidence that still qualifies.
   If the replacement fails, hold affected integrations and restore the last working policy
   by reviewed PR, verifying host settings again. If that would restore a lost dependency,
   use a working equivalent by fresh amendment. A prior recovery cannot authorize rollback.

## Portable verification with Node

Use a trusted release of the core in a separate folder. Run these commands from a clean
directory holding only the public inputs, with that release at `core/`. The owner and reader
each sign independently with their own Ed25519 tool. Keep all private material out of the
repository, sessions and verifier. Use compact UTF-8 JSON as written by `JSON.stringify`,
at most 16,384 bytes per file. The values here illustrate the format only.

1. The owner writes `scope.json`. Use positive integers for the host's repository ID,
   PR number, decision number (`generation`) and expiry (Unix seconds). Use full commit IDs.

   ```json
   {"repository":8,"number":23,"base":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","head":"cccccccccccccccccccccccccccccccccccccccc","generation":2,"expires":4000,"lost":"Required service closed","change":"Use independent direct readers for the same duty here and in future","restore":"Return to the previous route by reviewed PR if available"}
   ```

   ```sh
   node core/scripts/review-recovery.mjs request scope.json > request.txt
   ```

   Check success and read the exact output. Sign its bytes, with no trailing newline.
   Share the scope and detached signature in lowercase hex (128 characters).
2. The reader builds `assignment.json` from independent sources. Obtain the public keys
   through previously authenticated channels for the owner and assigned reader. Use lowercase
   hex of each DER SubjectPublicKeyInfo (88 characters). Replace `{}` with the complete
   expected scope verified against the host and the owner's current record. Set the flags
   only after confirming standing, independence and assignment. Check the local clock too.

   ```json
   {"owner":"OWNER_PUBLIC_HEX","assessor":"READER_PUBLIC_HEX","current":true,"independent":true,"expected":{}}
   ```

   Put the owner's signature and the reader's own judgment in `draft.json`.
   Use `support` or `oppose` and give the actual reason.

   ```json
   {"request":"OWNER_SIGNATURE","opinion":{"verdict":"oppose","reason":"No independent reading was supplied"}}
   ```

   ```sh
   node core/scripts/review-recovery.mjs opinion assignment.json draft.json > opinion.txt
   ```

   This checks the owner's signature before producing the reader's signing text. On success
   read and sign those exact bytes. Add `"signature":"READER_SIGNATURE"` inside `opinion`
   in a copy called `signed.json`. Keep both signed texts and their signatures.
3. The successor **rebuilds** `assignment.json` independently and runs

   ```sh
   node core/scripts/review-recovery.mjs verify assignment.json signed.json
   ```

   Exit 0 verifies signed support. Exit 2 verifies opposition and holds the amendment.
   Both print fingerprints and the verdict. Any other result holds it as unverified.
   The command checks signatures, scope and expiry. The successor checks the trust sources,
   completeness and actual work above. No exit code supplies a PR approval or enables a policy.
