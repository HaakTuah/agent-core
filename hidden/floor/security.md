**12. `main` is the owners'.**
- It is never pushed to, and changes only by a merged pull request, its checks passed and the approvals the host asks
  given.
- What users get is published only from a green `main`'s newest commit or a release cut there, never on a merge
  alone; a red `main` is fixed first (save as `tasks/hosts.md` says), and while a project publishes per merge, a pull
  request is brought up to date first.
