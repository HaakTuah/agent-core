// #1144. Missing evidence on a budget stop cannot be used as a completed measurement.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { scratchDir, removeScratch } from "../scripts/scratch-core.mjs";
import { checkDispatch, dispatch } from "../scripts/stryker.mjs";
import { catchesAt, progress } from "../scripts/stryker-plugin.mjs";
import { counted, faultsOf } from "../scripts/strength-report.mjs";
import { verdict } from "../scripts/strength-verdict.mjs";

process.env.CORE_OFFLINE = "1";
for (const every of [false, true]) {
  const cwd = scratchDir("lost-evidence-");
  try {
    const plan = path.join(cwd, "plan"), asIs = path.join(cwd, "unchanged"), file = "test.mjs";
    fs.mkdirSync(asIs);
    const state = progress({ cwd, plan, read: () => "x > 10" });
    const location = { start: { line: 0, column: 0 }, end: { line: 0, column: 6 } };
    const { of, report } = state.plan(["miss", "waiting"].map(id => ({ plan: "Run", mutant: {
      id, fileName: path.join(cwd, file), location, replacement: "x >= 10", mutatorName: "EqualityOperator",
    } })));
    fs.writeFileSync(plan, JSON.stringify(of));
    const code = await dispatch({ plan, asIs, files: { [file]: ["broken"] }, every }, "miss", () => ({ result: "failed", took: 1 }));
    assert.equal(code, 0);
    const tested = { ...report.files[file].mutants[0], status: "Survived" };
    const at = catchesAt(plan, "miss"), saved = fs.readFileSync(at);
    fs.rmSync(at);
    const lost = state.tested(tested);
    fs.writeFileSync(at, saved);
    // The saved snapshot must stand on its own, even when an ordinary warning comes first.
    const other = { mutants: [{ status: "Pending", statusReason: "outer timeout" }] };
    for (const ended of [false, true]) {
      const mixed = { files: { other, ...lost.files } };
      assert.throws(() => checkDispatch(mixed, ended, every, () => {}), /dispatch.*Mend:/u);
    }
    assert.throws(() => faultsOf(JSON.stringify(lost), null), /dispatch.*Mend:/u);
    const restored = state.tested(tested);
    checkDispatch(restored, false, every);
    const faults = faultsOf(JSON.stringify(restored), null), [{ id }] = faults;
    assert.equal(counted(faults).unmeasured, 1);
    assert.equal(counted(faults).pending, 1);
    const baseline = { listed: new Map([[id, { count: 1 }]]), grown: {} };
    for (const changed of [1, 2]) {
      const result = verdict({ faults: faults.slice(0, changed), still: faults.slice(changed), baseline, was: baseline, at: "baseline.json", deleted: [] });
      assert.equal(result.fails, true);
      assert.match(result.lines.join(" "), /budget.*upper bound/u);
      assert.doesNotMatch(result.lines.join(" "), /not held here|not failed for them/u);
    }
    // A malformed record during the final report is just as inconclusive.
    fs.writeFileSync(at, "{");
    const final = state.ended({ files: { [file]: { source: "x > 10", mutants: [tested] } } });
    assert.throws(() => checkDispatch(final, true, every), /dispatch.*Mend:/u);
    assert.throws(() => faultsOf(JSON.stringify(final), null), /dispatch.*Mend:/u);
    assert.throws(() => checkDispatch(null, false, every), /budget.*plan.*Mend:/u);
    assert.throws(() => checkDispatch({ files: {} }, false, every), /budget.*plan.*Mend:/u);
    checkDispatch({ files: {} }, true, every);
  } finally { removeScratch(cwd); }
}
console.log("ok   no dispatch record, no plan and a completed empty run remain distinct");
