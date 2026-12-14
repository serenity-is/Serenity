import { afterEach, describe, expect, it, vi } from "vitest";
import { Fluent, type PropertyItemsData } from "../../base";
import { StringEditor } from "../editors/stringeditor";
import { ColumnPickerDialog } from "./columnpickerdialog";
import { DataGrid } from "./datagrid";

afterEach(() => {
    Fluent(document.body).empty();
    vi.restoreAllMocks();
});

function createStorage(saved: any) {
    const items: Record<string, string> = {};
    return {
        items,
        getItem: vi.fn((key: string) => items[key] ?? JSON.stringify(saved)),
        setItem: vi.fn((key: string, value: string) => { items[key] = value; })
    };
}

class FilterGrid extends DataGrid<any, any> {
    declare storage: ReturnType<typeof createStorage>;
    protected override getPropertyItemsData(): PropertyItemsData {
        return { items: [{ name: "Name", title: "Name" }, { name: "City", title: "City" }], additionalItems: [] };
    }
    protected override getQuickFilters() {
        return [{ field: "Name", type: StringEditor, init: (w: StringEditor) => { w.value = "initial"; } }] as any;
    }
    protected override getPersistenceStorage() {
        return this.options.storage;
    }
    protected override getPersistenceKey() {
        return "ResetSettingsTest";
    }
}

function nameFilter(grid: DataGrid<any, any>): StringEditor {
    return grid["findQuickFilter"](StringEditor, "Name");
}

describe("DataGrid.resetSettings", () => {
    it("restores the settings the grid had before its saved ones, and deletes the saved ones", async () => {
        const storage = createStorage({ quickFilters: { Name: "saved" } });
        const grid = await new FilterGrid({ storage, element: document.body.appendChild(document.createElement("div")) } as any).initAsync();
        expect(nameFilter(grid).value).toBe("saved");

        const refresh = vi.spyOn(grid, "refresh");
        grid.resetSettings();

        expect(nameFilter(grid).value).toBe("initial");
        expect(storage.setItem).toHaveBeenLastCalledWith("ResetSettingsTest", null);
        expect(refresh).toHaveBeenCalled();
        grid.destroy();
    });

    it("removes the saved settings from a storage that can, e.g. the local storage", async () => {
        const storage = { ...createStorage({ quickFilters: { Name: "saved" } }), removeItem: vi.fn() };
        const grid = await new FilterGrid({ storage, element: document.body.appendChild(document.createElement("div")) } as any).initAsync();
        const writes = storage.setItem.mock.calls.length;
        grid.resetSettings();
        expect(storage.removeItem).toHaveBeenCalledWith("ResetSettingsTest");
        expect(storage.setItem.mock.calls.slice(writes).some(c => c[1] === null)).toBe(false);
        expect(nameFilter(grid).value).toBe("initial");
        grid.destroy();
    });

    it("keeps the columns of a grid that had none when its initial settings were taken", async () => {
        const grid = await new FilterGrid({ storage: createStorage(null), element: document.body.appendChild(document.createElement("div")) } as any).initAsync();
        grid["initialSettings"] = { ...grid.initialSettings, columns: [] };
        vi.spyOn(grid, "refresh").mockImplementation(() => { });
        grid.resetSettings();
        expect(grid.sleekGrid.getColumns().map(x => x.id)).toEqual(["Name", "City"]);
        grid.destroy();
    });

    it("is not restored again the next time, as the deleted settings are not read back", async () => {
        const storage = createStorage({ quickFilters: { Name: "saved" } });
        (await new FilterGrid({ storage, element: document.body.appendChild(document.createElement("div")) } as any).initAsync()).resetSettings();
        // a storage that keeps a null as a text, e.g. the local storage
        storage.items["ResetSettingsTest"] = "null";

        const grid = await new FilterGrid({ storage, element: document.body.appendChild(document.createElement("div")) } as any).initAsync();
        expect(nameFilter(grid).value).toBe("initial");
        grid.destroy();
    });
});

describe("ColumnPickerDialog reset all settings", () => {
    it("has the item for a grid that can reset its settings, which resets them after a confirmation", () => {
        const resetSettings = vi.fn();
        const dataGrid = { getGrid: () => ({ getAllColumns: () => [{ id: "A", name: "A" }] }), resetSettings, element: Fluent(document.createElement("div")) };
        const dialog = new ColumnPickerDialog({ dataGrid } as any);
        dialog.dialogOpen();

        const item = dialog.domNode.querySelector<HTMLElement>(".reset-all-settings");
        expect(item).toBeTruthy();

        // the confirmation, which is the confirm of the browser without a dialog library
        const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
        item.click();
        expect(confirm).toHaveBeenCalledTimes(1);
        expect(resetSettings).not.toHaveBeenCalled();

        item.click();
        expect(resetSettings).toHaveBeenCalledTimes(1);
    });

    it("has no such item for columns that are not of a data grid", () => {
        const dialog = new ColumnPickerDialog({ sleekGrid: { getAllColumns: () => [{ id: "A", name: "A" }] } as any });
        dialog.dialogOpen();
        expect(dialog.domNode.querySelector(".reset-all-settings")).toBeNull();
        expect(dialog.domNode.querySelector("[id$=_RestoreDefaults]")).toBeTruthy();
    });
});
