// #2371. Read the headings from the kit, then check each form separately.
// Markdown prompts and YAML descriptions are not headings on the filed issue.
import { formText, issueForms, kitForm } from "../issue-forms.mjs";
import { FILES, TEMPLATES, fill } from "../kit-files.mjs";
import { TEMPLATED, TEMPLATE_MOST, labelsOf, markdownTemplate, norm } from "../labels.mjs";
import { coreText } from "../own-read.mjs";
import { parseYaml } from "../parse-yaml.mjs";
import { ownerOf } from "../releases.mjs";
import { COST, atCopy, shown } from "../step-checks.mjs";
import { copyAt } from "../workflow-calls.mjs";

// The field's label becomes a heading. A static Markdown block has no answer.
function yamlForm(text) {
  let data;
  try { data = parseYaml(text, { strict: true }); } catch { return null; }
  const labels = labelsOf(data);
  if (!labels || !Array.isArray(data?.body)) return null;
  const headings = [];
  for (const field of data.body) {
    if (field?.type === "markdown") continue;
    const label = field?.attributes?.label;
    if (!["input", "textarea", "dropdown", "checkboxes"].includes(field?.type) || typeof label !== "string") return null;
    headings.push(norm(label.trim()));
  }
  return { labels, headings };
}

function check(p) {
  const owner = ownerOf(p.manifest) ?? "the-owner";
  const kit = FILES.filter(([, to]) => kitForm(to)).map(([name, to]) =>
    [to, atCopy(fill(coreText(`${TEMPLATES}/${name}`), { owner }), copyAt(p))]);
  const forms = issueForms(p, kit);
  if (!forms.project.length) return null;
  const wanted = new Map(kit.map(([to, text]) => {
    const { labels, headings } = markdownTemplate(text);
    return [labels[0], { to, headings }];
  }));
  const asks = [];
  for (const f of forms.project) {
    const text = formText(p.root, f), name = `\`${shown(f)}\``;
    const form = text === null ? null : /\.md$/iu.test(f) ? markdownTemplate(text) : yamlForm(text);
    if (!form?.labels) {
      asks.push(`Check ${name}, unreadable as a plain Markdown template or YAML issue form of at most ${TEMPLATE_MOST} bytes.`);
      continue;
    }
    const kinds = TEMPLATED.filter(label => form.labels.includes(label));
    if (!form.labels.length) asks.push(`Check ${name}. If it takes bugs or ideas, give it the corresponding bug or enhancement label.`);
    for (const kind of kinds) {
      const { to, headings } = wanted.get(kind);
      const missing = headings.filter(h => !form.headings.includes(h));
      if (missing.length) asks.push(`Give ${name} the missing ${kind} headings: ${missing.join(", ")}.`);
      if (forms.matches.includes(to)) asks.push(`Review the matching kit template \`${to}\` and retire it if redundant.`);
    }
  }
  return asks.length ? `In a separate pull request keep the project's fields. Use YAML answer labels (attributes.label) or Markdown headings as in core/setup/template/issue-*.md.tmpl. ${asks.join(" ")}` : null;
}

export default { lead: "17 December 2026, the project's own issue forms", cost: COST.read, work: true, check };
