import type { Column } from "@serenity-is/sleekgrid";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Fluent } from "../../base";
import { StringEditor } from "../editors/stringeditor";
import { EntityGrid } from "./entitygrid";
import { QuickFilterBar } from "./quickfilterbar";
import type { SettingStorage } from "./datagrid-persistence";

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

class ProductRow {
    static readonly idProperty = "ID";
    static readonly isActiveProperty = "IsActive";
    static readonly localTextPrefix = "Test.Product";
}

interface TestOptions {
    storage?: SettingStorage;
    filters?: any[];
    whenVisible?: boolean;
    noButtons?: boolean;
    quickSearch?: boolean;
}

class ProductGrid extends EntityGrid<any, TestOptions> {
    protected override getRowDefinition() { return ProductRow as any; }
    protected override getServiceUrl() { return "/list"; }
    protected override getColumns(): Column[] {
        return [{ id: "ID", field: "ID" }, { id: "NameColumn", field: "Name" }, { id: "Category", field: "Category" }];
    }
    protected override getPersistenceStorage() { return this.options.storage ?? null; }
    protected override getPersistenceKey() { return "ProductGrid"; }
    protected override gridPersistenceFlags() { return { quickSearch: this.options.quickSearch !== false }; }
    protected override getQuickFilters() { return this.options.filters ?? null; }
    protected override populateWhenVisible() { return !!this.options.whenVisible; }
    protected override getButtons() { return this.options.noButtons ? null : super.getButtons(); }
    protected override createToolbarExtensions() { !this.options.noButtons && super.createToolbarExtensions(); }
    protected override getViewOptions() { return { ...super.getViewOptions(), rowsPerPage: 10 }; }
    protected override getPagerOptions() { return { ...super.getPagerOptions(), rowsPerPage: 10 }; }
    get searchInput() { return this.domNode.querySelector<HTMLInputElement>(".s-QuickSearchInput"); }
}

function storageOf(settings: any) {
    const storage = {
        text: typeof settings === "string" ? settings : settings ? JSON.stringify(settings) : null as string,
        getItem: () => storage.text as string | Promise<string>,
        setItem: vi.fn((_: string, value: string) => { storage.text = value; })
    };
    return storage;
}

async function create(options: TestOptions = {}) {
    const grid = await new ProductGrid({ ...options, element: document.body.appendChild(document.createElement("div")) } as any).initAsync();
    await idle();
    return grid;
}

describe("DataGrid loading", () => {
    let requests: any[];

    beforeEach(() => {
        process.on("unhandledRejection", ignoreRejection);
        requests = mockServer(r => pageOf(25, r));
    });

    afterEach(async () => {
        Fluent(document.body).empty();
        await wait(0);
        process.off("unhandledRejection", ignoreRejection);
        vi.restoreAllMocks();
    });

    it("asks for the list once when Include Deleted is saved, with all the saved filters", async () => {
        await create({
            storage: storageOf({ includeDeleted: true, quickFilters: { Name: "x" } }),
            filters: [{ field: "Name", type: StringEditor }]
        });
        expect(requests.length).toBe(1);
        expect(requests[0].IncludeDeleted).toBe(true);
        expect(requests[0].EqualityFilter).toEqual({ Name: "x" });
    });

    it("loads when Include Deleted changes with settings that are restored later", async () => {
        const grid = await create();
        grid["restoreSettingsFrom"]({ includeDeleted: true });
        await idle();
        expect(requests.length).toBe(2);
    });

    it.each([
        ["is rejected", () => Promise.reject(new Error("offline"))],
        ["throws", () => { throw new Error("offline"); }]
    ])("loads without the saved settings when reading them %s, and doesn't replace them", async (_, getItem) => {
        const warn = vi.spyOn(console, "warn").mockImplementation(() => { });
        const storage = storageOf(null);
        storage.getItem = getItem;
        const grid = await create({ storage });
        expect(requests.length).toBe(1);
        expect(warn).toHaveBeenCalled();
        grid.persistSettings();
        expect(storage.setItem).not.toHaveBeenCalled();
        grid.resetSettings();
        grid.persistSettings();
        expect(storage.setItem).toHaveBeenCalled();
    });

    it("loads when the saved settings are not valid", async () => {
        vi.spyOn(console, "warn").mockImplementation(() => { });
        await create({ storage: storageOf("{ broken }") });
        expect(requests.length).toBe(1);
    });

    it("loads without a toolbar when the quick search is saved", async () => {
        const storage = storageOf(null);
        (await create({ storage, noButtons: true })).persistSettings();
        await create({ storage, noButtons: true });
        expect(requests.length).toBe(2);
    });

    it("loads once it is shown when it is hidden in the beginning", async () => {
        const grid = await create({ whenVisible: true });
        expect(requests.length).toBe(0);
        grid["refreshIfNeeded"]();
        expect(requests.length).toBe(1);
        grid["refreshIfNeeded"]();
        expect(requests.length).toBe(1);
        await idle();
    });

    it("asks for the fields of the groups also when their columns are hidden", async () => {
        const grid = await create();
        grid.view.setGrouping([{ getter: "Category" }]);
        grid.sleekGrid.setVisibleColumns(["ID"]);
        grid.refresh();
        await idle();
        expect(requests[requests.length - 1].IncludeColumns).toEqual(["ID", "Category"]);
    });

    it("sorts by the field of a saved column", async () => {
        const grid = await create({ storage: storageOf({ columns: [{ id: "NameColumn", sort: -1, visible: true }] }) });
        expect(requests[0].Sort).toEqual(["Name DESC"]);
        expect(grid.sleekGrid.getSortColumns().map(x => x.columnId)).toEqual(["NameColumn"]);
    });

    it("doesn't use a saved filter that has a field that doesn't exist anymore", async () => {
        const line = (field: string) => ({ field, operator: "eq", criteria: [[field], "=", "1"], displayText: field });
        const grid = await create();
        const store: any = { items: [] as any[], get_items: () => store.items, raiseChanged: vi.fn(), get_fieldByName: () => ({ Name: { name: "Name" } }) };
        grid["filterBar"] = { get_store: () => store, domNode: null } as any;
        grid["restoreSettingsFrom"]({ filterItems: [line("Name"), line("Removed")] });
        expect(store.items).toEqual([]);
        grid["restoreSettingsFrom"]({ filterItems: [line("Name")] });
        expect(store.items.length).toBe(1);
    });

    it("keeps the initial value of a quick filter that is newer than the saved settings", async () => {
        const filters = [{ field: "Name", type: StringEditor }, { field: "Category", type: StringEditor, init: (w: StringEditor) => { w.value = "new"; } }];
        const grid = await create({ storage: storageOf({ quickFilters: { Name: "x" } }), filters });
        expect(requests[0].EqualityFilter).toEqual({ Name: "x", Category: "new" });

        // other settings, e.g. a saved view, are applied as they are
        grid["restoreSettingsFrom"]({ quickFilters: { Name: "y" } });
        expect(grid["findQuickFilter"](StringEditor, "Category").value).toBeFalsy();
    });

    it("clears the quick search and goes to the first page when the settings are reset", async () => {
        const grid = await create({ storage: storageOf({ quickSearchText: "abc" }) });
        expect(grid.searchInput.value).toBe("abc");
        expect(grid.searchInput.parentElement.classList.contains("s-QuickSearchFiltered")).toBe(true);
        grid.view.seekToPage = 2;
        grid.resetSettings();
        await idle();
        const last = requests[requests.length - 1];
        expect(last.ContainsText).toBeUndefined();
        expect(last.Skip).toBeUndefined();
    });

    it("finds the next record while the list is refreshing, and none when the page can't be loaded", async () => {
        const grid = await create();
        grid.refresh();
        expect(await grid.getAdjacentRecordId(10, 1)).toBe(11);

        vi.mocked(fetch).mockImplementation(() => Promise.reject(new TypeError("Failed to fetch")));
        expect(await grid.getAdjacentRecordId(20, 1)).toBeNull();
        expect(grid.view.seekToPage).toBe(2);
    });

    it("marks the quick search until its own answer comes, and when the grid can't load", async () => {
        const grid = await create();
        const bar = grid.searchInput.parentElement;
        const search = (text: string) => {
            grid.searchInput.value = text;
            grid.searchInput.dispatchEvent(new Event("execute-search"));
        };
        const loading = () => bar.classList.contains("s-QuickSearchLoading");
        // the first request is only answered with the error of its cancellation
        let answer: () => void;
        vi.mocked(fetch).mockImplementation((_: any, init: any) => new Promise((resolve, reject) => {
            init.signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
            answer = () => resolve(new Response(JSON.stringify(pageOf(25, {})), { status: 200, headers: { "content-type": "application/json" } }));
        }));
        search("a");
        search("ab");
        await wait(10);
        expect(loading()).toBe(true);
        answer();
        await vi.waitFor(() => expect(loading()).toBe(false));

        grid.onCanSubmit.subscribe(e => { e.cancel = true; });
        search("abc");
        expect(loading()).toBe(false);
    });

    it("doesn't search after the grid is destroyed", async () => {
        const grid = await create();
        const search = vi.spyOn(grid, "persistSettings");
        grid.searchInput.value = "a";
        grid.searchInput.dispatchEvent(new Event("input"));
        grid.destroy();
        await wait(550);
        expect(search).not.toHaveBeenCalled();
    });
});

describe("QuickFilterBar date-time range", () => {
    function criteriaOf(start: string, end: string, useUtc?: boolean) {
        const filter = QuickFilterBar.dateTimeRange("D", "D", useUtc);
        const bar = new QuickFilterBar({ filters: [filter] });
        filter.loadState(bar["items"][0].widget() as any, [start, end]);
        const request: any = {};
        bar.onSubmit(request);
        bar.destroy();
        return request.Criteria;
    }

    it("includes the last day, or the last minute when there is a time", () => {
        expect(criteriaOf(null, "2026-12-25")).toEqual([["D"], "<", "2026-12-26T00:00:00.000"]);
        expect(criteriaOf(null, "2026-12-25T14:30")).toEqual([["D"], "<", "2026-12-25T14:31:00.000"]);
        const next = new Date(2026, 11, 26).toISOString().substring(0, 19);
        expect(criteriaOf(null, new Date(2026, 11, 25).toISOString(), true)[2]).toContain(next);
    });
});

describe("QuickFilterBar with an editor that is loaded later", () => {
    it("tells the change when its initial value was not in a request before", async () => {
        const onChange = vi.fn();
        const add = async (send: boolean, value: string) => {
            const bar = new QuickFilterBar({ filters: [{ field: "A", type: Promise.resolve(StringEditor) as any, init: (w: any) => { w.value = value; } }] });
            bar.onChange = onChange;
            send && bar.onSubmit({});
            await wait(5);
            bar.destroy();
            return onChange.mock.calls.length;
        };
        expect(await add(false, "x")).toBe(0);
        expect(await add(true, "")).toBe(0);
        expect(await add(true, "x")).toBe(1);
    });
});
