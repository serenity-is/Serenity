import { afterEach, describe, expect, it, vi } from "vitest";
import { type PropertyItemsData } from "../../base";
import { DataGrid } from "./datagrid";
import { EntityGrid } from "./entitygrid";
import { addCustomAttribute } from "../../base";
import { Attributes } from "../../types/attributes";

const items = (): PropertyItemsData => ({ items: [{ name: "Name", title: "Name" }], additionalItems: [] });

function deferred<T>() {
    let resolve: (value: T) => void;
    const promise = new Promise<T>(r => resolve = r);
    return { promise, resolve: (value: T) => resolve(value) };
}

afterEach(() => {
    DataGrid.onAfterInit.clear();
    document.body.innerHTML = "";
});

describe("DataGrid deferring its initialization", () => {
    it("has its title when init returns, its overrides see its fields, and its columns when initAsync resolves", async () => {
        class DeferredGrid extends DataGrid<any, any> {
            static { addCustomAttribute(this, Attributes.deferInit()); }
            readonly title = "From a field";
            protected override getInitialTitle() { return this.title; }
            protected override getPropertyItemsDataAsync() { return Promise.resolve(items()); }
        }
        const afterInit = vi.fn();
        DataGrid.onAfterInit.subscribe(afterInit);
        const grid = new DeferredGrid({});
        expect(grid.slickGrid).toBeUndefined();

        grid.init();
        expect(grid.getTitle()).toBe("From a field");

        await grid.initAsync();
        expect(grid.slickGrid).toBeTruthy();
        expect(afterInit).toHaveBeenCalledTimes(1);
        grid.destroy();
    });
});

describe("DataGrid deferring its initialization, waiting for its columns", () => {
    it("has its view at once, its columns when its property items arrive, and waits for an async afterInit", async () => {
        const pending = deferred<PropertyItemsData>();
        const steps: string[] = [];
        class AsyncGrid extends EntityGrid<any, any> {
            static { addCustomAttribute(this, Attributes.deferInit()); }
            protected override getPropertyItemsData(): PropertyItemsData { throw new Error("the sync loader is not used"); }
            protected override getPropertyItemsDataAsync() { return pending.promise; }
            protected override async afterInit() {
                await Promise.resolve();
                steps.push("afterInit");
            }
        }
        const grid = new AsyncGrid({});
        const ready = grid.initAsync();
        // before the property items: the view, so that e.g. setEquality can be called
        expect(grid.view).toBeTruthy();
        expect(grid.slickGrid).toBeUndefined();
        grid["setEquality"]("Name", "a");
        expect(() => grid.refresh()).not.toThrow();

        pending.resolve(items());
        expect(await ready).toBe(grid);
        expect(grid.slickGrid).toBeTruthy();
        expect(steps).toEqual(["afterInit"]);
        expect(grid.view.params.EqualityFilter?.Name).toBe("a");
        grid.destroy();
    });
});

describe("DataGrid useAsync", () => {
    it("an override of the deprecated method still makes a grid load its columns asynchronously", async () => {
        const pending = deferred<PropertyItemsData>();
        const sync = vi.fn(() => items());
        class UseAsyncGrid extends DataGrid<any, any> {
            protected override useAsync() { return true; }
            protected override getPropertyItemsData() { return sync(); }
            protected override getPropertyItemsDataAsync() { return pending.promise; }
        }
        const grid = new UseAsyncGrid({});
        expect(sync).not.toHaveBeenCalled();
        pending.resolve(items());
        await vi.waitFor(() => expect(grid.slickGrid).toBeTruthy());
        grid.destroy();
    });
});

describe("DataGrid deferring its initialization, with sync-only item overrides", () => {
    it("uses an override of only the sync getPropertyItemsData", async () => {
        class SyncItemsGrid extends DataGrid<any, any> {
            static { addCustomAttribute(this, Attributes.deferInit()); }
            protected override getPropertyItemsData() { return items(); }
        }
        const grid = await new SyncItemsGrid({}).initAsync();
        expect(grid.slickGrid.getColumns().map(x => x.field)).toContain("Name");
        grid.destroy();
    });

    it("uses an override of getPropertyItems when there is no columns script", async () => {
        class LocalItemsGrid extends DataGrid<any, any> {
            static { addCustomAttribute(this, Attributes.deferInit()); }
            protected override getColumnsKey() { return undefined as string; }
            protected override getPropertyItems() { return items().items; }
        }
        const grid = await new LocalItemsGrid({}).initAsync();
        expect(grid.slickGrid.getColumns().map(x => x.field)).toContain("Name");
        grid.destroy();
    });
});

describe("DataGrid destroyed while it defers its initialization", () => {
    it.each([true, false])("doesn't create its grid when its property items arrive after that, deferring %s", async defer => {
        const pending = deferred<PropertyItemsData>();
        const ready = vi.fn();
        class LateItemsGrid extends DataGrid<any, any> {
            static { defer && addCustomAttribute(this, Attributes.deferInit()); }
            protected override useAsync() { return !defer; }
            protected override getPropertyItemsDataAsync() { return pending.promise; }
            protected override propertyItemsReady(itemsData: PropertyItemsData) {
                ready();
                return super.propertyItemsReady(itemsData);
            }
        }
        const errorSpy = vi.spyOn(console, "error");
        try {
            const grid = new LateItemsGrid({});
            const initDone = grid.initAsync();
            grid.destroy();
            pending.resolve(items());
            await initDone;
            await pending.promise;

            expect(ready).not.toHaveBeenCalled();
            expect(grid.slickGrid).toBeFalsy();
            expect(errorSpy).not.toHaveBeenCalled();
        }
        finally {
            errorSpy.mockRestore();
        }
    });

    it("doesn't restore its settings or populate once it is destroyed", async () => {
        const afterInitWait = deferred<void>();
        class DeferredGrid extends DataGrid<any, any> {
            static { addCustomAttribute(this, Attributes.deferInit()); }
            protected override getPropertyItemsDataAsync() { return Promise.resolve(items()); }
            protected override afterInit(): any { return afterInitWait.promise; }
        }
        const errorSpy = vi.spyOn(console, "error");
        try {
            const grid = new DeferredGrid({});
            const restoreSpy = vi.spyOn(grid as any, "restoreSettings");
            const initDone = grid.initAsync();
            await vi.waitFor(() => expect(grid.slickGrid).toBeTruthy());

            grid.destroy();
            afterInitWait.resolve();
            await initDone;

            expect(restoreSpy).not.toHaveBeenCalled();
            expect(errorSpy).not.toHaveBeenCalled();
        }
        finally {
            errorSpy.mockRestore();
        }
    });
});
