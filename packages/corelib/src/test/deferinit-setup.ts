import { beforeEach } from "vitest";

// loaded by the corelib-deferred project, see vitest.config.ts: runs the tests as in an application whose script init turns
// on Widget.defaultDeferInit, to find the code that still expects the widgets to be initialized by their constructors;
// set before each test, as a spec may change it. Imported in the hook, after the spec's own imports and mocks, so that
// it gets the same module and doesn't load the base modules before a spec mocks them.
// A spec that mocks parts of the base modules can't load it, and has no widgets to defer.
beforeEach(async () => {
    try {
        const { Widget } = await import("../ui/widgets/widget");
        Widget.defaultDeferInit = true;
    }
    catch {
    }
});
