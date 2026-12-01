import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addCustomAttribute, setScriptData, type PropertyItemsData } from "../../base";
import { Attributes } from "../../types/attributes";
import { LookupEditor } from "../editors/lookupeditor";
import { Widget } from "../widgets/widget";
import { DataGrid } from "./datagrid";
import { QuickFilterBar } from "./quickfilterbar";

const lookupData = { items: [{ id: 1, text: "One" }, { id: 2, text: "Two" }], idField: "id", textField: "text" };

let release: () => void;
let syncCalls: number;

beforeEach(() => {
    setScriptData("Lookup.QuickFilterTest", lookupData);
    syncCalls = 0;
    let resolve: () => void;
    const pending = new Promise<void>(r => resolve = r);
    release = () => resolve();
    const getLookup = (LookupEditor.prototype as any).getLookup;
    vi.spyOn(LookupEditor.prototype as any, "getLookup").mockImplementation(function (this: any) {
        syncCalls++;
        return getLookup.call(this);
    });
    vi.spyOn(LookupEditor.prototype as any, "getLookupAsync").mockImplementation(function (this: any) {
        return pending.then(() => getLookup.call(this));
    });
});

afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
});

const lookupFilter = (init?: (w: LookupEditor) => void) => ({
    field: "Category",
    type: LookupEditor,
    options: { lookupKey: "QuickFilterTest" },
    init
});

describe("QuickFilterBar", () => {
    it("creates the editors of a bar that doesn't defer as before, with their items at once", () => {
        let value: string;
        const bar = new QuickFilterBar({ filters: [lookupFilter(w => { w.value = "2"; value = w.value; })] });
        expect(value).toBe("2");
        expect(bar.getEditorsLoading()).toBeNull();
        bar.destroy();
    });

    it("lets the editors of a bar that defers load their lookups asynchronously, and inits them once they did", async () => {
        const init = vi.fn((w: LookupEditor) => { w.value = "2"; });
        const bar = new QuickFilterBar({ deferInit: true, filters: [lookupFilter(init)] });
        expect(init).not.toHaveBeenCalled();
        const loading = bar.getEditorsLoading();
        expect(loading).toBeTruthy();

        release();
        await loading;
        expect(init).toHaveBeenCalledTimes(1);
        const editor = init.mock.calls[0][0];
        expect(editor.items.map(x => x.text)).toEqual(["One", "Two"]);
        // the value set by init found its item
        expect(editor.value).toBe("2");
        expect(syncCalls).toBe(1); // updateItems reads the lookup that getLookupAsync loaded
        expect(bar.getEditorsLoading()).toBeNull();
        bar.destroy();
    });
});

describe("DataGrid deferring its initialization, with a lookup quick filter", () => {
    class FilterGrid extends DataGrid<any, any> {
        static { addCustomAttribute(this, Attributes.deferInit()); }
        initValue: LookupEditor;
        protected override getPropertyItemsDataAsync(): Promise<PropertyItemsData> {
            return Promise.resolve({ items: [{ name: "Category", title: "Category" }], additionalItems: [] });
        }
        protected override getQuickFilters() {
            return [lookupFilter(w => { w.value = "1"; this.initValue = w; })] as any;
        }
    }

    it("is initialized once its quick filter editors are, with their initial values", async () => {
        const grid = new FilterGrid({});
        const ready = grid.initAsync();
        let done = false;
        ready.then(() => done = true);
        // the initialization went as far as it can until the lookup is released
        await vi.waitFor(() => expect(LookupEditor.prototype["getLookupAsync"]).toHaveBeenCalled());
        expect(done).toBe(false);

        release();
        await ready;
        expect(grid.initValue).toBeTruthy();
        expect(grid.initValue.value).toBe("1");
        expect(grid.initValue.items.length).toBe(2);
        grid.destroy();
    });
});

describe("Widget.defaultDeferInit and quick filters", () => {
    let defaultDeferInit: boolean;
    beforeEach(() => {
        defaultDeferInit = Widget.defaultDeferInit;
    });
    afterEach(() => {
        Widget.defaultDeferInit = defaultDeferInit;
    });

    it("a grid that doesn't defer keeps its quick filter editors as before, with the default on", () => {
        Widget.defaultDeferInit = true;
        class ClassicGrid extends DataGrid<any, any> {
            static { addCustomAttribute(this, Attributes.deferInit(false)); }
            initValue: string;
            protected override getPropertyItemsData(): PropertyItemsData {
                return { items: [{ name: "Category", title: "Category" }], additionalItems: [] };
            }
            protected override getQuickFilters() {
                return [lookupFilter(w => { w.value = "2"; this.initValue = w.value; })] as any;
            }
        }
        const grid = new ClassicGrid({});
        expect(grid.initValue).toBe("2");
        grid.destroy();
    });
});
