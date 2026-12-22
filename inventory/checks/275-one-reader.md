- `scripts/own-read.mjs`, `scripts/one-reader.mjs`, `tests/own-read-test.mjs`, `tests/one-reader-test.mjs`: read every
  file the core's scripts read through one reader, which refuses a file reached through a link out of the folder it
  names, a device, a pipe, a folder or a file past its bound, and fail each script of `scripts/` that reads another way
  (#1579; `floor/topics/weaknesses.md`, "A weakness fixed twice is fixed at its root"). *Runs:* the reader, wherever a
  script runs; the check, here alone, in its test and before ready when `scripts/` or `.claude/settings.json` changes.
  *Else:* not weighed: Node gives no reader that refuses a link out of
  a folder, and a linter rule would hold the names alone, not the folder. *Bugs:* 0. **Keep**: it closes the kind three
  fixes mended one reader at a time.
