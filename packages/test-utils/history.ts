import * as corelib from "@serenity-is/corelib";

/**
 * A history whose `back()`, `forward()` and `go()` take effect at once.
 *
 * jsdom runs a traversal of the history in a later task, so a `back()` that a
 * test causes, e.g. by closing a dialog that added an entry, may change the
 * address after the test has ended, in the middle of the next one. This history
 * keeps the entries of the test, moves between them synchronously, and raises
 * `popstate` (and `hashchange` when the hash changes) as the browser would.
 * `pushState` / `replaceState` go to the real history too, so the location
 * reflects them.
 */
export interface MockHistory extends History {
    /**
     * Forgets the entries of the previous test, starting again with the
     * current address.
     */
    reset(): void;
    /**
     * Sets the hash as an assignment to `location.hash` does: adds an entry,
     * unless it is the same hash, and raises `hashchange`.
     */
    setHash(hash: string): void;
}

type Entry = { url: string, state: any };

let entries: Entry[] = [];
let index = 0;

const current = (): Entry => ({ url: window.location.href, state: window.history.state });

/** Adds the address as an entry if it was changed without this history, e.g. by a link. */
const sync = () => {
    if (!entries.length) {
        entries = [current()];
        index = 0;
    }
    else if (entries[index].url !== window.location.href) {
        entries.splice(index + 1);
        entries.push(current());
        index = entries.length - 1;
    }
};

const withoutHash = (url: string) => url.replace(/#.*$/, "");

const history: MockHistory = {
    get length() { return window.history.length; },
    get state() { return window.history.state; },
    get scrollRestoration() { return window.history.scrollRestoration; },
    set scrollRestoration(value: ScrollRestoration) { window.history.scrollRestoration = value; },
    pushState(state: any, unused: string, url?: string | URL | null) {
        sync();
        window.history.pushState(state, unused, url);
        entries.splice(index + 1);
        entries.push(current());
        index = entries.length - 1;
    },
    replaceState(state: any, unused: string, url?: string | URL | null) {
        sync();
        window.history.replaceState(state, unused, url);
        entries[index] = current();
    },
    go(delta?: number) {
        sync();
        const target = index + (delta ?? 0);
        // like the browser, a move out of the entries does nothing, and go(0) would reload the page
        if (!delta || target < 0 || target >= entries.length)
            return;

        const oldURL = window.location.href;
        index = target;
        const entry = entries[index];
        window.history.replaceState(entry.state, "", entry.url);
        window.dispatchEvent(new PopStateEvent("popstate", { state: entry.state }));
        if (entry.url !== oldURL && withoutHash(entry.url) === withoutHash(oldURL))
            window.dispatchEvent(new HashChangeEvent("hashchange", { oldURL, newURL: entry.url }));
    },
    back() { history.go(-1); },
    forward() { history.go(1); },
    reset() {
        entries = [current()];
        index = 0;
    },
    setHash(hash: string) {
        hash = (hash ?? "").replace(/^#/, "");
        const oldURL = window.location.href;
        const newURL = withoutHash(oldURL) + (hash ? "#" + hash : "");
        if (newURL === oldURL)
            return;

        history.pushState(null, "", newURL);
        window.dispatchEvent(new HashChangeEvent("hashchange", { oldURL, newURL }));
    }
};

/**
 * Makes `getWindowHistory()` return a history whose `back()`, `forward()` and
 * `go()` take effect at once, see {@link MockHistory}, so that a test that goes
 * back, e.g. by closing a dialog, doesn't change the address of the next test.
 * The location of {@link mockLocation} sets its hash through it.
 *
 * The test-utils setup installs it, and resets it before each test, as it does
 * the location. A spec that restores its mocks gets it back before the next test.
 * @returns The history, which is the same object on every call.
 */
export function mockHistory(): MockHistory {
    // a hook, not a spy on getWindowHistory, as a spy doesn't reach the calls inside corelib, e.g. of its router
    corelib.windowHooks.history = opt => opt?.top ? void 0 : history;
    return history;
}

/** Removes the mock history, so getWindowHistory() returns the window's own again. */
export function unmockHistory(): void {
    corelib.windowHooks.history = void 0;
}

/** Whether getWindowHistory() returns the mock history. */
export function isHistoryMocked(): boolean {
    return corelib.getWindowHistory() === history;
}
