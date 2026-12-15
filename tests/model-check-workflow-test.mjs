// #1119: no pull request preparation without a model key. Evaluate the workflow's conditions without a provider.
import fs from "node:fs";
import { parseYaml } from "../scripts/parse-yaml.mjs";
import { tally } from "../scripts/scratch-core.mjs";
import { fill, holds } from "../scripts/workflow-expressions.mjs";

const { ok, done } = tally();
const workflow = parseYaml(fs.readFileSync(new URL("../.github/workflows/own-model-checks.yml", import.meta.url), "utf8"));
const { ask } = workflow.jobs;
function selected(secrets) {
  const env = Object.fromEntries(Object.entries(ask.env ?? {}).map(([k, v]) => [k, fill(v, { secrets })]));
  return ask.steps.filter(step => holds(step.if, { env }, { failed: false }));
}

for (const secrets of [{}, { MODEL_CHECK_KEY: "" }]) {
  const [notice, ...rest] = selected(secrets);
  const line = notice?.run?.trim() ?? "";
  ok(!rest.length && /^echo "[^"\n]*"$/u.test(line) && line.includes("did not run")
    && line.includes("MODEL_CHECK_KEY") && line.includes("No added lines were assessed"),
    `with ${"MODEL_CHECK_KEY" in secrets ? "an empty" : "a missing"} key the only step reports that no added lines were assessed`);
}
const secrets = { MODEL_CHECK_KEY: ["made", "up"].join("-") };
const [checkout, version, setup, archive, run, ...extra] = selected(secrets);
ok(checkout?.uses?.startsWith("actions/checkout@") && checkout.with["persist-credentials"] === false
  && version?.run?.includes("git show HEAD^1:.node-version") && setup?.uses?.startsWith("actions/setup-node@")
  && archive?.run?.includes("HEAD^1 scripts") && run?.run?.includes('node "$runner" --base HEAD^1') && !extra.length,
  "a configured job still checks out, sets up the base's Node and runs the base's checks");
const givenKey = scope => Object.values(scope.env ?? {}).some(value => fill(value, { secrets }).includes(secrets.MODEL_CHECK_KEY));
ok(run?.env?.MODEL_CHECK_KEY === "${{ secrets.MODEL_CHECK_KEY }}" && ![workflow, ask, ...ask.steps.slice(0, -1)].some(givenKey),
  "only the final step receives the key");
done("the optional model check workflow");
