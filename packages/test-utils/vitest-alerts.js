import { afterEach, beforeEach } from "vitest";

// A message of the page, e.g. the error of a service call, is shown with alert() when there is no Bootstrap or jQuery UI, as in the
// tests. jsdom only logs "Not implemented" for it, which nobody sees, so a test that shows one it doesn't expect fails here instead.
// If the message is right, expect it: vi.spyOn(window, "alert").mockImplementation(() => { }), else mock the request that fails.
if (typeof window !== "undefined") {
    let alerts = [];
    const unexpected = message => { alerts.push(String(message)); };
    window.alert = unexpected;

    // a spec may not restore its spy
    beforeEach(() => { window.alert = unexpected; });

    afterEach(() => {
        const shown = alerts;
        alerts = [];
        if (shown.length)
            throw new Error("The test showed a message with alert() that it doesn't expect: " + shown.join(" | "));
    });
}
