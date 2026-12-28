// The step of setup/sync-notes/941-rust-copies.md. The check proves any
// additions against the old Rust files, again on the adopting pull request.
import { RUST_NOTE } from "../copies-rust.mjs";
import { COST, shown } from "../step-checks.mjs";
import { rustCopiesReading } from "../step-checks-tool-files.mjs";
import { copiesWriter } from "../step-writers.mjs";

export default {
  lead: "28 December 2026, Rust copies",
  cost: COST.config,
  check: p => {
    const { due } = rustCopiesReading(p);
    return due ? `Run \`node core/scripts/copies.mjs ${shown(due)} --rust\` on a clean checkout after the sync and commit the baseline in its own pull request. Until then the pull request's base holds the old Rust copies.` : null;
  },
  write: copiesWriter(RUST_NOTE, "--rust", "listed no Rust copies"),
};
