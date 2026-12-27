import vitestDefaults from "./vitest-defaults.js";

export default vitestDefaults({
    name: "test-utils",
    projectRoot: import.meta.dirname,
    // these tests don't need it, and on a new checkout two projects that start together would both build the web project for it
    dynamicData: false
});
