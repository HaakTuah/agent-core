// What the cases of the shape check's readers share (tests/shape-readers-csharp-test.mjs, tests/shape-readers-python-test.mjs):
// two comparisons. Not a test: no workflow runs it.
export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const shown = fns => fns.map(f => `${f.name}:${f.line}:${f.lines}:${f.depth}:${f.branches}`);
