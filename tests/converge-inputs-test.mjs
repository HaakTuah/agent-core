// #1383: a sync must keep held inputs and distinguish a valid path move from other edits.
import fs from "node:fs";
import path from "node:path";
import { kits, plan } from "../scripts/converge.mjs";
import { kind } from "../scripts/fresh.mjs";
import { scratchRepositories, tally } from "../scripts/scratch-core.mjs";
import { kitIn } from "../scripts/steps-kit.mjs";
import { project } from "../scripts/steps.mjs";

const { ok, done } = tally();
const { tmp, git, run } = scratchRepositories("kit-inputs-");
const kit = kitIn(tmp);
const settled = r => !r.bad && !r.write.length && !r.remove.length;
for (const priv of [false, true]) {
  const dir = kit(priv ? "private" : "public", { private: priv });
  const name = priv ? "core.yml" : "copies.yml", file = path.join(dir, ".github/workflows", name);
  const start = fs.readFileSync(file, "utf8");
  const propose = text => {
    fs.writeFileSync(file, text);
    const p = project(dir), { kit, before } = kits(p, null, kind(p, { private: priv }));
    return plan(p, kit, before);
  };
  ok(settled(propose(start)), `${name}: no optional project or input, no changes`);
  if (priv) {
    const empty = propose(`${start}      nuget: ""\n`);
    ok(!empty.bad && empty.write.some(w => w.text === start) && !empty.remove.length, "the workflow's empty default needs no NuGet project");
    for (const value of ["null", "false", "[]", "42"]) {
      const r = propose(`${start}      nuget: ${value}\n`);
      ok(r.bad && String(r.bad).includes("Mend:") && !r.write.length && !r.remove.length, `non-string NuGet input ${value} stops the plan`);
    }
  }
  const moved = start.replaceAll("checks/", "config/");
  const update = propose(moved + "# older kit\n");
  const written = update.write.find(w => w.to === `.github/workflows/${name}`);
  ok(!update.bad && written?.text === moved && settled(propose(written.text)), `${name}: updating the call leaves no further write or removal`);
  const commit = () => {
    git(dir, "add", ".github/workflows");
    git(dir, "commit", "-qm", "project inputs");
  };
  commit();
  const again = moved.replaceAll("config/", "files/");
  const check = text => {
    fs.writeFileSync(file, text);
    commit();
    return run(dir, "core/scripts/converge.mjs", "--check", "--base", "HEAD~1");
  };
  const valid = check(again);
  ok(valid.status === 0 && !valid.out.includes("stood otherwise"), `${name}: another path move is valid`, valid.out);
  const changed = check(moved + "# extra\n");
  ok(changed.status === 1 && changed.out.includes(`FAIL .github/workflows/${name}`), `${name}: the base agreed with its paths, so other edits fail`, changed.out);
  const stale = check(again + "# still different\n");
  ok(stale.status === 0 && stale.out.includes("stood otherwise"), `${name}: an existing difference is still reported`, stale.out);
}
done("held workflow inputs");
