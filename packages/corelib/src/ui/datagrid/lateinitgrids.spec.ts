import { afterEach, describe, expect, it, vi } from "vitest";
import { type PropertyItemsData } from "../../base";
import { DataGrid } from "./datagrid";
import { EntityGrid } from "./entitygrid";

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

describe("DataGrid with lateInit", () => {
    it("has its title when init returns, its overrides see its fields, and its columns when initAsync resolves", async () => {
        class LateGrid extends DataGrid<any, any> {
            static override lateInit = true;
            readonly title = "From a field";
            protected override getInitialTitle() { return this.title; }
            protected override getPropertyItemsDataAsync() { return Promise.resolve(items()); }
        }
        const afterInit = vi.fn();
        DataGrid.onAfterInit.subscribe(afterInit);
        const grid = new LateGrid({});
        expect(grid.slickGrid).toBeUndefined();

        grid.init();
        expect(grid.getTitle()).toBe("From a field");

        await grid.initAsync();
        expect(grid.slickGrid).toBeTruthy();
        expect(afterInit).toHaveBeenCalledTimes(1);
        grid.destroy();
    });
});

describe("DataGrid with lateInit, waiting for its columns", () => {
    it("has its view at once, its columns when its property items arrive, and waits for an async afterInit", async () => {
        const pending = deferred<PropertyItemsData>();
        const steps: string[] = [];
        class AsyncGrid extends EntityGrid<any, any> {
            static override lateInit = true;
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
        grid.setEquality("Name", "a");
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
