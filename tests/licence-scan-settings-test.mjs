// The licence check and sync step 840 both give a mend for malformed scan path lists (#2256, point 5).
import { asOutput, done, entry, ok, run, write } from "../scripts/licence-scan-stage.mjs";
import { notDone } from "../scripts/steps.mjs";
import weights from "../scripts/steps/840-a-model-s-weights-named-in-the-licence-audit.mjs";

const file = "site/tools/lichen.js", address = new URL("fern-1.gguf", "https://models.example.org/").href;
const configPath = "checks/licences.json";
const dottedFile = "...lichen.js";
function readBoth(scan) {
  let steps;
  const failures = run(dir => {
    const config = JSON.stringify({ ships: [], audit: "audit.json", scan });
    write("licences.json", config)(dir);
    write(configPath, config)(dir);
    write(file, `fetch("${address}");\n`)(dir);
    write(dottedFile, "")(dir);
    entry({ name: "Fern", kind: "model", licence: "MIT", address, fetched: false, version: "1", publisher: "Moss", digest: "a".repeat(64) })(dir);
    steps = notDone(dir, [weights]);
  });
  return { steps, failures };
}

const valid = { served: ["site/"], tools: ["site/tools/"], skip: ["docs/"] };
for (const [key, value] of [["served", "site/"], ["tools", {}], ["tools", null], ["served", [false]], ["tools", ["../site/"]], ["skip", ["./docs/"]]]) {
  const { steps, failures } = readBoth({ ...valid, [key]: value });
  const field = `scan.${key}`, step = steps?.[0];
  const namesField = message => message.includes(field) || message.includes(`"scan", "${key}"`);
  ok(failures.some(message => namesField(message) && message.includes("Mend: ")), `the licence check gives a mend for ${field} = ${JSON.stringify(value)}`, asOutput(failures));
  ok(steps?.length === 1 && !step.unread && step.mend.includes(configPath) && namesField(step.mend) && step.mend.includes("Mend: list each as a path from the project's root"),
    `step 840 gives a mend for ${field} = ${JSON.stringify(value)}`, step?.mend);
}

for (const key of ["served", "tools", "skip"]) for (const path of ["..", "./"]) {
  const { steps, failures } = readBoth({ ...valid, [key]: [...valid[key], path] });
  const givesPathMend = message => message.includes(`scan.${key}`) && message.includes("Mend: list each as a path from the project's root");
  const step = steps?.[0];
  ok(failures.some(givesPathMend), `the licence check gives a path mend when scan.${key} contains "${path}"`, asOutput(failures));
  ok(steps?.length === 1 && !step.unread && step.mend.includes(configPath) && givesPathMend(step.mend),
    `step 840 gives a path mend when scan.${key} contains "${path}"`, step?.mend);
}

const dotted = readBoth({ ...valid, served: [...valid.served, dottedFile] });
ok(dotted.failures.length === 0, `the licence check accepts a tracked file named ${dottedFile}`, asOutput(dotted.failures));
ok(dotted.steps?.length === 0, `step 840 accepts a file named ${dottedFile}`, dotted.steps?.[0]?.mend);

for (const scan of [valid, { served: [] }, { served: [""], tools: [file] }, { served: [""], skip: [file] }]) {
  const { steps } = readBoth(scan);
  ok(steps?.length === 0, `step 840 accepts ${JSON.stringify(scan)}`, steps?.[0]?.mend);
}
const { steps } = readBoth({ served: [""] });
ok(steps?.length === 1 && !steps[0].unread && steps[0].mend.includes(`${file} reaches users and fetches a model's weights`),
  "with no tools exclusion, the whole-project setting still finds the misclassified fetch", steps?.[0]?.mend);
done();
