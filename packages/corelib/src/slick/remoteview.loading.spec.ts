import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Culture } from "../base";
import { RemoteView } from "./remoteview";

let pending = 0;

/** A server that answers after a while, whose requests can be cancelled. */
function mockServer(answer: (request: any) => any) {
    const requests: any[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation((_: any, init: any) => new Promise((resolve, reject) => {
        const request = JSON.parse(init.body);
        requests.push(request);
        pending++;
        init.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
        setTimeout(() => {
            pending--;
            const response = answer(request);
            response == null ? reject(new TypeError("Failed to fetch")) :
                resolve(new Response(JSON.stringify(response), { status: 200, headers: { "content-type": "application/json" } }));
        }, 10);
    }));
    return requests;
}

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/** Waits until all the requests are answered, and the ones that are sent after them. */
async function idle() {
    do {
        await wait(5);
    } while (pending > 0);
    await wait(5);
    pending > 0 && await idle();
}

/** The rows of a page of a table with the given number of rows. */
function pageOf(total: number, request: any) {
    const skip = request.Skip ?? 0, take = request.Take || total;
    const Entities: any[] = [];
    for (let id = skip + 1; id <= Math.min(total, skip + take); id++)
        Entities.push({ ID: id, Name: "n" + id });
    return { Entities, TotalCount: total, Skip: skip, Take: request.Take ?? 0 };
}

// the cancelled and failed requests are rejected, which an application only tells the user
const ignoreRejection = () => { };
const { process } = globalThis as any;

beforeEach(() => {
    process.on("unhandledRejection", ignoreRejection);
});

afterEach(async () => {
    await wait(0);
    process.off("unhandledRejection", ignoreRejection);
    vi.restoreAllMocks();
});

describe("RemoteView pages", () => {
    it("shows the last page that has rows when the only row of the last one is deleted", async () => {
        let total = 21;
        const requests = mockServer(r => pageOf(total, r));
        const view = new RemoteView<any>({ idField: "ID", url: "/list", rowsPerPage: 10, seekToPage: 3 });
        view.populate();
        await idle();
        expect(view.getItems().map(x => x.ID)).toEqual([21]);

        total = 20;
        view.populate();
        await idle();
        expect(view.getPagingInfo().page).toBe(2);
        expect(view.getLength()).toBe(10);
        expect(requests.map(x => x.Skip)).toEqual([20, 20, 10]);
    });

    it("asks once when there are no rows left at all", async () => {
        let total = 11;
        const requests = mockServer(r => pageOf(total, r));
        const view = new RemoteView<any>({ idField: "ID", url: "/list", rowsPerPage: 10, seekToPage: 2 });
        view.populate();
        await idle();
        total = 0;
        view.populate();
        await idle();
        expect(view.getPagingInfo().page).toBe(1);
        expect(requests.length).toBe(2);
    });

    it("shows rows when the pages get longer than the ones before the current page", async () => {
        mockServer(r => pageOf(25, r));
        const view = new RemoteView<any>({ idField: "ID", url: "/list", rowsPerPage: 10, seekToPage: 3 });
        view.populate();
        await idle();
        view.setPagingOptions({ rowsPerPage: 20 });
        await idle();
        expect(view.getPagingInfo().page).toBe(2);
        expect(view.getLength()).toBe(5);
    });
});

describe("RemoteView events", () => {
    it("tells that it is loading, and that it is loaded once, when a newer request takes the place of one", async () => {
        mockServer(r => pageOf(3, r));
        const view = new RemoteView<any>({ idField: "ID", url: "/list" });
        const loading: boolean[] = [];
        const loaded: number[] = [];
        view.onPagingInfoChanged.subscribe(() => loading.push(view.getPagingInfo().loading));
        view.onDataLoaded.subscribe(() => loaded.push(view.getLength()));
        view.populate();
        expect(loading).toEqual([true]);
        view.populate();
        await idle();
        expect(loaded).toEqual([3]);
        expect(view.getPagingInfo().loading).toBe(false);
    });

    it("can drop the populate calls that were made while it was locked", async () => {
        const requests = mockServer(r => pageOf(3, r));
        const view = new RemoteView<any>({ idField: "ID", url: "/list" });
        view.populateLock();
        view.populate();
        view.populateUnlock(true);
        expect(requests.length).toBe(0);
        view.populateLock();
        view.populate();
        view.populateUnlock();
        expect(requests.length).toBe(1);
        await idle();
    });
});

describe("RemoteView order", () => {
    const rows = (values: any[]) => values.map((x, i) => ({ id: i + 1, x }));
    const sorted = (values: any[], sortBy: string) => {
        const view = new RemoteView<any>({ localSort: true, sortBy: [sortBy] });
        view.setItems(rows(values));
        return view.getItems().map(x => x.x);
    };
    const groups = (values: any[], sortBy: string[] = []) => {
        const view = new RemoteView<any>({ sortBy });
        view.setGrouping([{ getter: "x" }]);
        view.setItems(rows(values));
        return view.getGroups().map(x => x.value);
    };

    it("puts the empty values first, and last when it is descending", () => {
        expect(sorted(["b", null, "a", undefined, "c"], "x").slice(2)).toEqual(["a", "b", "c"]);
        expect(sorted(["b", null, "a", undefined, "c"], "x desc").slice(0, 3)).toEqual(["c", "b", "a"]);
        expect(sorted([3, null, -1, 0], "x")).toEqual([null, -1, 0, 3]);
    });

    it("compares the texts by the rules of the culture", () => {
        const previous = Culture.stringCompare;
        Culture.stringCompare = (a, b) => a.localeCompare(b, "en");
        try {
            expect(sorted(["Z", "a", "f", "z", "é"], "x")).toEqual(["a", "é", "f", "z", "Z"]);
        }
        finally {
            Culture.stringCompare = previous;
        }
    });

    it("orders the groups with an empty value, and by the sort of their field", () => {
        expect(groups(["b", null, "a", "c"])).toEqual([null, "a", "b", "c"]);
        expect(groups([10, null, 2, 3], ["y", "x DESC"])).toEqual([10, 3, 2, null]);
    });

    it("keeps the order of a comparer that a page gives", () => {
        const view = new RemoteView<any>({ sortBy: ["x desc"] });
        view.setGrouping([{ getter: "x", comparer: (a: any, b: any) => a.value - b.value }]);
        view.setItems(rows([2, 3, 1]));
        expect(view.getGroups().map(x => x.value)).toEqual([1, 2, 3]);
    });
});
