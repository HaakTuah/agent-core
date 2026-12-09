// Holds the tally the core's tests stand on (scripts/scratch-core.mjs; #812): an assertion that holds prints "ok" and
// never reads its detail, given as a function; one that fails prints "FAIL" with what the function returns, or the
// detail as given where it is no function; a function that throws leaves the failure named, saying it could not be
// read and why; and `done` counts each kind. The tally under test prints into a stand-in for the console, read here.
//
//   node tests/tally-test.mjs
import { tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();

// (the tally under test, its console's two streams caught while `run` runs)
function caught(run) {
  const said = { out: [], err: [] }, was = { log: console.log, error: console.error };
  console.log = (...a) => said.out.push(a.join(" "));
  console.error = (...a) => said.err.push(a.join(" "));
  const code = process.exitCode;
  try { run(tally()); } finally { Object.assign(console, was); process.exitCode = code; }
  return said;
}

let read = 0;
let said = caught(t => t.ok(true, "it holds", () => { read++; return "never read"; }));
ok(read === 0 && said.out.join("\n") === "ok   it holds" && !said.err.length, "an assertion that holds prints ok and never reads a detail given as a function", JSON.stringify(said));

said = caught(t => t.ok(false, "it fails", () => { read++; return "the state\nthat failed"; }));
ok(read === 1 && said.err.join("\n") === "FAIL it fails\n     the state\n     that failed", "one that fails reads the function once and prints what it returns under the failure", JSON.stringify(said));

said = caught(t => t.ok(false, "it fails", "a detail as given"));
ok(said.err.join("\n") === "FAIL it fails\n     a detail as given", "a detail that is no function is printed as given", JSON.stringify(said));

said = caught(t => t.ok(false, "it fails"));
ok(said.err.join("\n") === "FAIL it fails", "a failure with no detail prints its line alone", JSON.stringify(said));

said = caught(t => t.ok(false, "it fails", () => { throw new Error("no such file"); }));
ok(said.err.join("\n") === "FAIL it fails\n     (the detail could not be read: no such file)", "a detail that throws leaves the failure named, saying it could not be read and why", JSON.stringify(said));

said = caught(t => t.ok(false, "it fails", () => "x".repeat(900)));
ok(said.err.join("\n") === `FAIL it fails\n     ${"x".repeat(800)}`, "a detail is cut at 800 characters", JSON.stringify(said).slice(0, 200));
{
  const was = console.error, err = [];
  console.error = (...a) => err.push(a.join(" "));
  try { tally({ cut: 1200 }).ok(false, "it fails", () => "x".repeat(1300)); } finally { console.error = was; }
  ok(err.join("\n") === `FAIL it fails\n     ${"x".repeat(1200)}`, "a tally given a cut cuts its details there", err.join("\n").slice(0, 200));
}

let code;
said = caught(t => { t.ok(true, "one"); t.ok(false, "two"); t.ok(false, "three", () => "why"); t.done("the tally"); code = process.exitCode; });
ok(said.out.at(-1) === "2 of 3 failed" && code === 1, "done counts the failures of all the assertions and sets the exit code", JSON.stringify({ said, code }));
said = caught(t => { t.ok(true, "one"); t.ok(true, "two"); t.done("the tally"); code = process.exitCode; });
ok(said.out.at(-1) === "ok   2 assertions on the tally" && code === 0, "with none failed it counts the assertions on what it names", JSON.stringify({ said, code }));

done("the tests' tally");
