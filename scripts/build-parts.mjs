// Optional comparisons for a project's test (setup/build-parts.md). A release host cannot compare
// a build's generator output or the link actually offered by the product.
// Last line: yes
// Done: check the reported asset against this build's bytes and the reported link against the repository.
import { createHash } from "node:crypto";
import { aRepository } from "./guards.mjs";
import { guard } from "./mend.mjs";
import { own } from "./own-mend.mjs";
import { MIB } from "./own-read.mjs";

function output(generated) {
  const bytes = generated?.stdout;
  if (generated?.status !== 0 || generated.error || !Buffer.isBuffer(bytes) || !bytes.length || bytes.length > 16 * MIB) {
    throw new Error(own`FAIL: missing or failed parts generator. Mend: run the project's generator on this build and supply its successful result with 1 byte to 16 MiB of list output.`);
  }
  return bytes;
}

export function buildParts(audience, id, generated, release) {
  if (audience === "owner") return "Owner alone can take this build. Parts not checked.";
  if (audience !== "shared") {
    throw new Error(own`FAIL: unknown build audience. Mend: check who can take this build and give owner or shared independently of repository visibility.`);
  }
  const bytes = output(generated);
  if (!Number.isSafeInteger(id) || id < 1 || release?.id !== id || release.draft !== false ||
      !Array.isArray(release.assets) || release.assets.length > 1000) {
    throw new Error(own`FAIL: no matching published release read. Mend: read this build's published release by its positive numeric ID, including up to 1000 assets.`);
  }
  const digest = "sha256:" + createHash("sha256").update(bytes).digest("hex");
  const uploads = release.assets.filter(asset => asset?.state === "uploaded" && asset.size === bytes.length);
  if (uploads.some(asset => asset.digest === digest)) return "Uploaded asset matches the parts generator output.";
  if (uploads.some(asset => typeof asset.digest !== "string" || !/^sha256:[a-f0-9]{64}$/u.test(asset.digest))) {
    throw new Error(own`FAIL: upload digest unavailable. Mend: verify the matching size upload separately or supply the host's SHA-256 digest.`);
  }
  throw new Error(own`FAIL: no matching upload observed. Mend: check this release's uploaded assets, sizes and SHA-256 digests against the original list from this build.`);
}

export function githubReporting(repository, link, setting) {
  if (repository?.visibility === "private") return "Private repository. Reporting not checked.";
  const name = repository?.full_name;
  if (repository?.visibility !== "public" || typeof name !== "string" || name.length > 140 || !aRepository(name)) {
    throw new Error(own`FAIL: missing repository evidence. Mend: read the project's visibility and repository name from GitHub. Review other hosts separately.`);
  }
  if (link !== `https://github.com/${name}/security/advisories/new`) {
    throw new Error(own`FAIL: no matching product reporting link observed. Mend: check the product's visible private report link for this repository or review a different reporting method under floor topic 9.`);
  }
  const match = "Product reporting link matches.";
  if (setting?.enabled === true) return match + " GitHub private reporting enabled.";
  const status = setting?.enabled === false ? "disabled" : "unknown";
  return match + ` Warning: GitHub private reporting ${status}. Review the way users can report under floor topic 9.`;
}

if (guard(import.meta.url)) {
  throw new Error(own`FAIL: no build observations read. Mend: import the comparisons into the project's test as shown in core/setup/build-parts.md.`);
}
