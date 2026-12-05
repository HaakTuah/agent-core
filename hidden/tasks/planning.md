- **The pull request that takes out a milestone's last line reaches it.** By default the builder whose pull request
  takes out the last line under a milestone's heading takes the heading out with it, closes the milestone's issue
  ("Fixes #n") and names it under "What the owner can try", saying what the owner can now use and try from start to
  finish. The one condition that changes it: where lines still lead to it, the file's writer puts them under it first.
  It does not mean that the milestone's issue closes before its last line merges, nor that a heading is taken out to
  drop a milestone without its issue closed first, saying why. Reason: the owner learns that a whole is ready to try
  from the pull request that made it so. Held by the same check, which fails a pull request that closes a milestone's
  issue and leaves its heading or does not name it under "What the owner can try", or takes out a heading whose issue
  stays open.
