import { Router, getWindowHistory, getWindowLocation } from "@serenity-is/corelib";
import { mockHistory } from "test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

// the test-utils setup installs the mock history and resets it before each test
afterEach(() => getWindowHistory().replaceState(null, "", getWindowLocation().pathname));

describe("the mock history of test-utils", () => {
    it("is what getWindowHistory returns", () => {
        expect(getWindowHistory()).toBe(mockHistory());
    });

    it("goes back and forward at once, raising popstate and hashchange", () => {
        const events: string[] = [];
        const popstate = (e: PopStateEvent) => events.push("popstate:" + JSON.stringify(e.state));
        const hashchange = (e: HashChangeEvent) => events.push("hashchange:" + new URL(e.newURL).hash);
        window.addEventListener("popstate", popstate);
        window.addEventListener("hashchange", hashchange);
        try {
            getWindowHistory().pushState({ step: 1 }, "", "#one");
            getWindowHistory().pushState({ step: 2 }, "", "#two");
            expect(getWindowLocation().hash).toBe("#two");

            getWindowHistory().back();
            expect(getWindowLocation().hash).toBe("#one");
            expect(getWindowHistory().state).toEqual({ step: 1 });

            getWindowHistory().forward();
            expect(getWindowLocation().hash).toBe("#two");

            getWindowHistory().go(-2);
            expect(getWindowLocation().hash).toBe("");
            expect(events).toEqual([
                'popstate:{"step":1}', "hashchange:#one",
                'popstate:{"step":2}', "hashchange:#two",
                "popstate:null", "hashchange:"
            ]);
        }
        finally {
            window.removeEventListener("popstate", popstate);
            window.removeEventListener("hashchange", hashchange);
        }
    });

    it("ignores a move out of its entries, and drops the forward entries on a push", () => {
        getWindowHistory().back();
        expect(getWindowLocation().hash).toBe("");

        getWindowHistory().pushState(null, "", "#one");
        getWindowHistory().pushState(null, "", "#two");
        getWindowHistory().back();
        getWindowHistory().pushState(null, "", "#three");
        getWindowHistory().forward();
        expect(getWindowLocation().hash).toBe("#three");
        getWindowHistory().back();
        expect(getWindowLocation().hash).toBe("#one");
    });

    it("adds an entry for a hash set through the location, which it goes back from", () => {
        const hashchange = vi.fn();
        window.addEventListener("hashchange", hashchange);
        try {
            getWindowLocation().hash = "#set";
            expect(hashchange).toHaveBeenCalledTimes(1);
            getWindowHistory().back();
            expect(getWindowLocation().hash).toBe("");
            expect(hashchange).toHaveBeenCalledTimes(2);
        }
        finally {
            window.removeEventListener("hashchange", hashchange);
        }
    });

    it("keeps an address that was changed without it, e.g. by a link, as an entry it goes back from", () => {
        getWindowHistory().pushState(null, "", "#mine");
        // the real history on purpose, as a link that navigates in jsdom would change the address
        window.history.pushState(null, "", "#elsewhere");
        getWindowHistory().back();
        expect(getWindowLocation().hash).toBe("#mine");
    });

    it("is used by the router of corelib, which goes back at once", () => {
        Router.navigate("#first");
        Router.navigate("#second");
        expect(getWindowLocation().hash).toBe("#second");
        // the router goes back to the entry before, as the hash is the one it came from
        Router.navigate("#first", true);
        expect(getWindowLocation().hash).toBe("#first");
    });
});
