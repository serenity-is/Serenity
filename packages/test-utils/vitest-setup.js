import { beforeEach, inject } from "vitest";

// A test that runs without a DOM (environment: "node") needs none of this, and
// corelib itself needs window, so everything is imported only when there is one.
//
// This applies to every test of a package, and the escapes are per test:
// - no dynamic data: unmockDynamicData() from test-utils, in a beforeEach rather
//   than an afterEach, as the install is once per file and an afterEach would only
//   drop it for the rest of the file
// - a different text: addLocalText("Forms.Some.Key", "Custom"), which sets one key
// - a different address: spy on getWindowLocation / windowOpen, or call
//   mockLocation() and check what it recorded
if (typeof window !== "undefined") {
    const { addLocalText, Widget } = await import("@serenity-is/corelib");
    const { mockDynamicData } = await import("./mocks");
    const { mockLocation } = await import("./location");
    const { mockHistory } = await import("./history");

    // the forms, columns and lookups the server would send, from the dynamic data
    // that vitest-defaults loads into provide, once per project
    mockDynamicData();

    // the texts the server would send: this project's own, the framework's and
    // those of the @serenity-is packages it references, so a test sees what a user does
    addLocalText(inject("localTexts") ?? {});

    // jsdom does not navigate: the location records where the page would go
    // instead, installed again before each test as a spec may restore its mocks
    beforeEach(() => mockLocation().reset());

    // jsdom goes back in the history later, which would change the address of the next test: the
    // history goes back at once, installed again and reset before each test as the location is
    beforeEach(() => mockHistory().reset());

    // SERENITY_DEFER_INIT=1 runs the tests as in an application whose script init turns on
    // Widget.defaultDeferInit, to find the code that still expects the widgets to be initialized
    // by their constructors; set before each test, as a spec may change it
    if (globalThis.process?.env?.SERENITY_DEFER_INIT === "1")
        beforeEach(() => { Widget.defaultDeferInit = true; });

    // jsdom has these but they only log "Not implemented" to the console. The stubs
    // behave the same (no scrolling, no 2d context) without the noise. A spec can
    // still spy on them. Remove the canvas stub if a canvas package is ever installed.
    window.scrollTo = () => { };
    window.HTMLCanvasElement.prototype.getContext = () => null;
}
