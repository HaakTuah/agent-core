# Testing a person's deletion request

For the [data map check](reference-checks.md#data-map), include in `kept` each kind of
personal data the product retains, including server-side data. Use safe names and give
each need as for the other declarations. Describe the stores and retention in the prose
below the header. Give copies that need separate checks distinct names.

```md
---
{
  "addresses": {}, "keys": {}, "files": {},
  "kept": {"profile": "show a chosen name", "history": "resume recent work"}
}
---
```

Without such data, omit `kept` or use an empty object and omit `deletion` in the report.
A device key alone says nothing about personal data. The check cannot discover kinds
left in prose or missing from the map. Leave host logs outside the product's control in
the prose.

In the same unprivileged test, use an isolated disposable installation with synthetic
data only. Create records through the product and query the stores directly for that
test person. Exercise the product's deletion path as that person, wait for completion,
then read the stores again from scratch. A hidden record still counts as present.
Check that another test person's records survive where applicable.

For example, adapt these calls to the project's test harness. Each `has` query must
return a boolean and fail on read errors. Check every store for the kind.

```js
const person = await product.createExample(run);
const inspect = async () => ({
  profile: await profiles.has(person),
  history: await history.has(person)
});
const before = await inspect();
await product.deleteAccount(person);
const after = await inspect();
report.deletion = { run, before, after };
```

Use the fresh ID from the observation run. If any step fails, times out or cannot
observe a store, fail the test and keep the report incomplete. Include no values or
identifiers of people. For example, a complete run with no contacts or device writes
could yield this report.

```json
{"run":"test-37","complete":true,"addresses":[],"keys":[],"files":[],
 "deletion":{"run":"test-37","before":{"profile":true,"history":true},"after":{"profile":false,"history":false}}}
```

Run the same check as for the data map. It requires a matching run and exactly the
mapped kinds in both reads, each present before and absent after. Review the project
test for coverage and accuracy. The check itself never runs the product or deletes data.
