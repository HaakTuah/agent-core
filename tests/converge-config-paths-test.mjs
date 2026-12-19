// #1383: a marked workflow keeps the project's check paths when it takes a kit update.
import fs from "node:fs";
import path from "node:path";
import { kits, plan } from "../scripts/converge.mjs";
import { kind } from "../scripts/fresh.mjs";
import { scratchDir, tally } from "../scripts/scratch-core.mjs";
import { kitIn } from "../scripts/steps-kit.mjs";
import { configs, project } from "../scripts/steps.mjs";

const { ok, done } = tally();
const kit = kitIn(scratchDir("converge-configs-"));
const wf = name => `.github/workflows/${name}.yml`;

for (const priv of [false, true]) {
  const name = priv ? "folded" : "separate";
  const root = kit(name, { packages: ".", nuget: ".", private: priv });
  const file = f => path.join(root, f);
  const read = f => fs.readFileSync(file(f), "utf8");
  const put = (f, text) => fs.writeFileSync(file(f), text);
  const propose = (fold = priv) => {
    const p = project(root), k = kind(p, { private: fold });
    const { kit, before } = kits(p, null, k);
    return plan(p, kit, before);
  };
  ok(!propose().write.length, `${name}: the kit's own paths already agree`);
  fs.mkdirSync(file("config"));
  for (const key of ["copies", "sizes", "licences"]) fs.renameSync(file(`checks/${key}.json`), file(`config/${key}.json`));
  if (!priv) {
    const { nuget, ...licences } = JSON.parse(read("config/licences.json"));
    put("config/licences.json", JSON.stringify(licences));
    put("config/dotnet.json", JSON.stringify({ nuget }));
  }
  const calls = (priv ? ["core"] : ["copies", "licences", "nuget"]).map(wf);
  for (const f of calls) {
    const text = read(f).replaceAll("checks/", "config/");
    put(f, (f === wf("nuget") ? text.replace("config/licences.json", "config/dotnet.json") : text) + "# old kit\n");
  }
  const f = calls[0], original = read(f).replace("# old kit\n", "");
  const result = propose();
  ok(calls.every(f => result.write.find(w => w.to === f)?.text === read(f).replace("# old kit\n", "")),
    `${name}: only the old kit text changes, including when NuGet has its own config`, result.write.map(w => w.to));
  for (const { to, text } of result.write) put(to, text);
  const at = configs(project(root));
  ok(at.copies === "config/copies.json" && at.sizes === "config/sizes.json" && at.nuget === (priv ? "config/licences.json" : "config/dotnet.json")
    && at.licences === "config/licences.json" && !propose().write.length, `${name}: the reader finds the same paths and a second run changes nothing`, JSON.stringify(at));

  if (!priv) {
    const folded = propose(true), core = folded.write.find(w => w.to === wf("core"))?.text;
    ok(core?.includes("copies: config/copies.json") && core.includes("sizes: config/sizes.json") && core.includes("nuget: config/dotnet.json")
      && ["copies", "nuget"].every(key => folded.remove.some(w => w.to === wf(key))), "moving the checks into one job transfers paths before removing calls");
  }
  const input = priv ? "copies" : "config";
  const change = value => put(f, original.replace(`${input}: config/copies.json`, `${input}: ${value}`));
  for (const value of ['"${{ vars.CONFIG }}"', '"../other.json"', '"x\\n  job: value"', '"x # y"', "[]"]) {
    change(value);
    const refused = propose();
    ok(!refused.write.length && !refused.remove.length && String(refused.bad).includes("Mend:"), `${name}: an unreadable or unsafe path stops the write for ${value}`);
  }
  change('"@config/copies.json"');
  const quoted = propose();
  for (const { to, text } of quoted.write) put(to, text);
  ok(configs(project(root)).copies === "@config/copies.json", `${name}: a quoted path still reads as one YAML string`);
  put(wf("another"), original);
  const conflict = propose();
  ok(!conflict.write.length && !conflict.remove.length && conflict.bad, `${name}: two different calls give no default`);
  fs.unlinkSync(file(wf("another")));
  put(f, original + "# project keeps this\n");
  put("core-manifest.md", read("core-manifest.md").replace(/## Differences\r?\n+None\./u, `## Differences\n\n- "${f}": the project's own.`));
  const declared = propose();
  ok(!declared.write.some(w => w.to === f) && !declared.left.some(w => w.to === f), `${name}: a declared difference stays untouched`);
  put("core-manifest.md", read("core-manifest.md").replace(`- "${f}": the project's own.`, "None."));
  put(f, original.replace(/^# The core's file:.*\n/u, ""));
  const own = propose();
  ok(!own.write.some(w => w.to === f) && own.left.some(w => w.to === f), `${name}: changing the path alone in an unmarked file leaves it the project's`);
}
done("workflow config paths at sync");
