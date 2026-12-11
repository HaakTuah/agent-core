// The mark of a test that did not run (tasks/test-writing.md, "A test that did not run is counted as not run"; #457, point 3;
// #2019, point 4): the opening of the line a test prints where it cannot find what it needs. Apart from the core's own
// runner so that the shape check and the check of a weakened test, which every project takes, need not import it.
export const NOT_RUN = "not run:";
