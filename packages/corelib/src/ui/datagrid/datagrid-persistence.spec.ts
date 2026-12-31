import { afterEach, describe, expect, it, vi } from "vitest";
import type { Column, ISleekGrid } from "@serenity-is/sleekgrid";
import { cssEscape, Fluent } from "../../base";
import type { FilterLine } from "../filtering/filterline";
import type { FilterStore } from "../filtering/filterstore";
import { tryGetWidget } from "../widgets/widgetutils";
import { getCurrentSettings, omitAllGridPersistenceFlags, restoreSettingsFrom } from "./datagrid-persistence";
import { QuickFilterBar } from "./quickfilterbar";

vi.mock("../../base", async (importOriginal) => {
    const actual = await importOriginal() as typeof import("../../base");
    const Fluent = Object.assign(vi.fn(), actual.Fluent, { trigger: vi.fn() });
    return {
        ...actual,
        Fluent,
        cssEscape: vi.fn((s) => s),
        FilterPanelTexts: { ...actual.FilterPanelTexts, And: "AND" }
    };
});

vi.mock("../widgets/widgetutils", () => ({
    tryGetWidget: vi.fn()
}));

vi.mock("./quickfilterbar", () => ({
    QuickFilterBar: {
        getItemData: vi.fn()
    }
}));

afterEach(() => {
    vi.clearAllMocks();
});

function mockSleekGrid(columns?: any[], sortColumns?: any[]): ISleekGrid {
    return {
        getAllColumns: vi.fn(() => columns || []),
        getSortColumns: vi.fn(() => sortColumns || []),
        invalidate: vi.fn(),
        invalidateColumns: vi.fn(),
        reorderColumns: vi.fn(),
        setVisibleColumns: vi.fn(),
        setSortColumns: vi.fn()
    } satisfies Partial<ISleekGrid> as unknown as ISleekGrid;
}

function mockFilterStore(items?: FilterLine[]): FilterStore {
    return {
        get_items: vi.fn(() => items || []),
        raiseChanged: vi.fn()
    } satisfies Partial<FilterStore> as unknown as FilterStore;
}

describe("getCurrentSettings", () => {
    it("does not persist restore options or mutate supplied flags", () => {
        const flags = { ...omitAllGridPersistenceFlags, restoreOptions: { newVisibleColumns: true }, customFlag: true };
        const settings = getCurrentSettings({
            filterStore: null,
            flags,
            includeDeletedToggle: null,
            quickFiltersDiv: null,
            sleekGrid: mockSleekGrid(),
            toolbarNode: null,
            uniqueName: "TestGrid"
        });

        expect(settings.flags).not.toHaveProperty("restoreOptions");
        expect(settings.flags).toHaveProperty("customFlag", true);
        expect(flags.restoreOptions).toEqual({ newVisibleColumns: true });
    });

    it("stores columnsRevision only when positive and columns are persisted", () => {
        const base = {
            filterStore: null,
            flags: { ...omitAllGridPersistenceFlags, columnVisibility: true },
            includeDeletedToggle: null,
            quickFiltersDiv: null,
            sleekGrid: mockSleekGrid([{ id: "col1" }]),
            toolbarNode: null,
            uniqueName: "TestGrid"
        };

        expect(getCurrentSettings({ ...base, columnsRevision: 2 }).columnsRevision).toBe(2);
        expect(getCurrentSettings({ ...base, columnsRevision: 0 }).columnsRevision).toBeUndefined();
        expect(getCurrentSettings({ ...base, columnsRevision: 2, flags: omitAllGridPersistenceFlags }).columnsRevision).toBeUndefined();
    });

    it("omits all settings when all flags are false", () => {
        const grid = mockSleekGrid();
        const settings = getCurrentSettings({
            filterStore: null,
            flags: omitAllGridPersistenceFlags,
            includeDeletedToggle: document.createElement("div"),
            quickFiltersDiv: document.createElement("div"),
            sleekGrid: grid,
            toolbarNode: null,
            uniqueName: "TestGrid"
        });

        expect(settings).toEqual({ flags: omitAllGridPersistenceFlags });
    });

    it("captures column visibility when flag is true", () => {
        const columns = [
            { id: "col1", visible: true },
            { id: "col2", visible: false },
            { id: "col3", visible: true }
        ];
        const grid = mockSleekGrid(columns);
        const flags = { ...omitAllGridPersistenceFlags, columnVisibility: true };
        const settings = getCurrentSettings({
            filterStore: null,
            flags: flags,
            includeDeletedToggle: document.createElement("div"),
            quickFiltersDiv: document.createElement("div"),
            sleekGrid: grid,
            toolbarNode: null,
            uniqueName: "TestGrid"
        });

        expect(settings.columns).toEqual([
            { id: "col1", visible: true },
            { id: "col2", visible: false },
            { id: "col3", visible: true }
        ]);
    });

    it("captures column widths when flag is true", () => {
        const columns = [
            { id: "col1", width: 100 },
            { id: "col2", width: 200 },
            { id: "col3", width: 150 }
        ];
        const grid = mockSleekGrid(columns);
        const settings = getCurrentSettings({
            filterStore: null,
            flags: { ...omitAllGridPersistenceFlags, columnWidths: true },
            includeDeletedToggle: document.createElement("div"),
            quickFiltersDiv: document.createElement("div"),
            sleekGrid: grid,
            toolbarNode: null,
            uniqueName: "TestGrid"
        });

        expect(settings.columns).toEqual([
            { id: "col1", width: 100 },
            { id: "col2", width: 200 },
            { id: "col3", width: 150 }
        ]);
    });

    it("captures column pinning when flag is true", () => {
        const columns = [
            { id: "col1", frozen: false },
            { id: "col2", frozen: true },
            { id: "col3", frozen: "end" }
        ];
        const grid = mockSleekGrid(columns);
        const settings = getCurrentSettings({
            filterStore: null,
            flags: { ...omitAllGridPersistenceFlags, columnPinning: true },
            includeDeletedToggle: document.createElement("div"),
            quickFiltersDiv: document.createElement("div"),
            sleekGrid: grid,
            toolbarNode: null,
            uniqueName: "TestGrid"
        });

        expect(settings.columns).toEqual([
            { id: "col1", pin: false },
            { id: "col2", pin: "start" },
            { id: "col3", pin: "end" }
        ]);
    });

    it("captures sort columns when flag is true", () => {
        const columns = [
            { id: "col1" },
            { id: "col2" },
            { id: "col3" }
        ];
        const sortColumns = [
            { columnId: "col2", sortAsc: true },
            { columnId: "col1", sortAsc: false }
        ];
        const grid = mockSleekGrid(columns, sortColumns);
        const settings = getCurrentSettings({
            filterStore: null,
            flags: { ...omitAllGridPersistenceFlags, sortColumns: true },
            includeDeletedToggle: document.createElement("div"),
            quickFiltersDiv: document.createElement("div"),
            sleekGrid: grid,
            toolbarNode: null,
            uniqueName: "TestGrid"
        });

        expect(settings.columns).toEqual([
            { id: "col1", sort: -2 },
            { id: "col2", sort: 1 },
            { id: "col3" }
        ]);
    });

    it("captures filter items when flag is true", () => {
        const filterItems: FilterLine[] = [
            { field: "field1", operator: "eq", criteria: ["value1"] },
            { field: "field2", operator: "contains", criteria: ["value2"] }
        ];
        const filterStore = mockFilterStore(filterItems);
        const grid = mockSleekGrid();
        const settings = getCurrentSettings({
            filterStore,
            flags: { ...omitAllGridPersistenceFlags, filterItems: true },
            includeDeletedToggle: document.createElement("div"),
            quickFiltersDiv: document.createElement("div"),
            sleekGrid: grid,
            toolbarNode: null,
            uniqueName: "TestGrid"
        });

        expect(settings.filterItems).toEqual(filterItems);
    });

    it("captures quick search when flag is true", () => {
        const toolbarNode = document.createElement("div");
        const qsInput = document.createElement("input");
        qsInput.className = "s-QuickSearchInput";
        qsInput.value = "search text";
        toolbarNode.appendChild(qsInput);

        // Mock tryGetWidget to return a QuickSearchInput-like object
        vi.mocked(tryGetWidget).mockReturnValue({
            get_field: vi.fn(() => ({ name: "field1", title: "Field 1" })),
            domNode: qsInput
        });

        const grid = mockSleekGrid();
        const settings = getCurrentSettings({
            filterStore: null,
            flags: { ...omitAllGridPersistenceFlags, quickSearch: true },
            includeDeletedToggle: document.createElement("div"),
            quickFiltersDiv: document.createElement("div"),
            sleekGrid: grid,
            toolbarNode,
            uniqueName: "TestGrid"
        });

        expect(settings.quickSearchField).toEqual({ name: "field1", title: "Field 1" });
        expect(settings.quickSearchText).toBe("search text");
    });

    it("captures quick filters when flag is true", () => {
        const quickFiltersDiv = document.createElement("div");
        const filterItem = document.createElement("div");
        filterItem.className = "quick-filter-item";
        filterItem.setAttribute("data-qffield", "field1");
        const label = document.createElement("div");
        label.className = "quick-filter-label";
        label.textContent = "Field 1";
        filterItem.appendChild(label);
        quickFiltersDiv.appendChild(filterItem);

        // Mock tryGetWidget to return a widget
        vi.mocked(tryGetWidget).mockReturnValue({} as any);

        // Mock QuickFilterBar.getItemData to return saveState function
        vi.mocked(QuickFilterBar.getItemData).mockReturnValue({
            saveState: vi.fn(() => "filter value")
        });

        const grid = mockSleekGrid();
        const settings = getCurrentSettings({
            filterStore: null,
            flags: { ...omitAllGridPersistenceFlags, quickFilters: true },
            includeDeletedToggle: document.createElement("div"),
            quickFiltersDiv: quickFiltersDiv,
            sleekGrid: grid,
            toolbarNode: null,
            uniqueName: "TestGrid"
        });

        expect(settings.quickFilters).toEqual({ field1: "filter value" });
    });

    it("escapes field name when looking up quick filter widget", () => {
        const quickFiltersDiv = document.createElement("div");
        const filterItem = document.createElement("div");
        filterItem.className = "quick-filter-item";
        filterItem.setAttribute("data-qffield", "field:1");
        const label = document.createElement("div");
        label.className = "quick-filter-label";
        label.textContent = "Field";
        filterItem.appendChild(label);
        quickFiltersDiv.appendChild(filterItem);

        vi.mocked(tryGetWidget).mockReturnValue({} as any);

        const grid = mockSleekGrid();
        getCurrentSettings({
            filterStore: null,
            flags: { ...omitAllGridPersistenceFlags, quickFilters: true },
            includeDeletedToggle: document.createElement("div"),
            quickFiltersDiv: quickFiltersDiv,
            sleekGrid: grid,
            toolbarNode: null,
            uniqueName: "TestGrid"
        });

        expect(cssEscape).toHaveBeenCalledWith('TestGrid_QuickFilter_field:1');
    });

    it("captures include deleted when flag is true", () => {
        const includeDeletedToggle = document.createElement("div");
        includeDeletedToggle.className = "pressed";

        const grid = mockSleekGrid();
        const settings = getCurrentSettings({
            filterStore: null,
            flags: { ...omitAllGridPersistenceFlags, includeDeleted: true },
            includeDeletedToggle,
            quickFiltersDiv: document.createElement("div"),
            sleekGrid: grid,
            toolbarNode: null,
            uniqueName: "TestGrid"
        });

        expect(settings.includeDeleted).toBe(true);
    });

    it("saves the base width of a column fitted with forceFitLimits, not the fitted one", () => {
        const columns = [
            { id: "col1", width: 150, baseWidth: 100, fittedWidth: 150 },
            { id: "col2", width: 90, baseWidth: 200, fittedWidth: 300 }
        ];
        const grid = mockSleekGrid(columns);
        const settings = getCurrentSettings({
            filterStore: null,
            flags: { columnWidths: true },
            includeDeletedToggle: document.createElement("div"),
            quickFiltersDiv: document.createElement("div"),
            sleekGrid: grid,
            toolbarNode: null,
            uniqueName: "TestGrid"
        });

        expect(settings.columns!.map(c => c.width)).toEqual([100, 90]);
    });

    it("uses default flags when no flags are provided", () => {
        const columns = [
            { id: "col1", visible: true, width: 100 },
            { id: "col2", visible: false, width: 200 }
        ];
        const grid = mockSleekGrid(columns);
        const settings = getCurrentSettings({
            filterStore: null,
            flags: {}, // No flags provided
            includeDeletedToggle: document.createElement("div"),
            quickFiltersDiv: document.createElement("div"),
            sleekGrid: grid,
            toolbarNode: null,
            uniqueName: "TestGrid"
        });

        // Should use defaults: persist columns, filters, etc. but not quickSearch/quickFilterText
        expect(settings.columns).toBeDefined();
        expect(settings.columns!.length).toBe(2);
        expect(settings.columns![0]).toEqual({ id: "col1", visible: true, width: 100, pin: false });
        expect(settings.columns![1]).toEqual({ id: "col2", visible: false, width: 200, pin: false });
        expect(settings.quickSearchField).toBeUndefined();
        expect(settings.quickSearchText).toBeUndefined();
    });

    it("respects default flags for quick search (should not persist by default)", () => {
        const toolbarNode = document.createElement("div");
        const qsInput = document.createElement("input");
        qsInput.className = "s-QuickSearchInput";
        qsInput.value = "search text";
        toolbarNode.appendChild(qsInput);

        vi.mocked(tryGetWidget).mockReturnValue({
            get_field: vi.fn(() => ({ name: "field1", title: "Field 1" })),
            domNode: qsInput
        } as any);

        const grid = mockSleekGrid();
        const settings = getCurrentSettings({
            filterStore: null,
            flags: {}, // No flags provided - should use defaults
            includeDeletedToggle: document.createElement("div"),
            quickFiltersDiv: document.createElement("div"),
            sleekGrid: grid,
            toolbarNode,
            uniqueName: "TestGrid"
        });

        // quickSearch defaults to false, so should not be persisted
        expect(settings.quickSearchField).toBeUndefined();
        expect(settings.quickSearchText).toBeUndefined();
    });

    it("allows overriding defaults with explicit flags", () => {
        const columns = [
            { id: "col1", visible: true, width: 100 }
        ];
        const grid = mockSleekGrid(columns);
        const settings = getCurrentSettings({
            filterStore: null,
            flags: { columnWidths: false, quickSearch: true }, // Override defaults
            includeDeletedToggle: document.createElement("div"),
            quickFiltersDiv: document.createElement("div"),
            sleekGrid: grid,
            toolbarNode: null,
            uniqueName: "TestGrid"
        });

        // columnWidths overridden to false, so width should not be persisted
        // columnPinning still defaults to true, so dummy pin is added
        expect(settings.columns![0]).toEqual({ id: "col1", visible: true, pin: false });
        expect(settings.columns![0].width).toBeUndefined();

        // quickSearch overridden to true, but no toolbar so no search data
        expect(settings.quickSearchField).toBeUndefined();
    });

    it("merges partial flags with defaults correctly", () => {
        const columns = [
            { id: "col1", visible: true, width: 100 }
        ];
        const grid = mockSleekGrid(columns);
        const settings = getCurrentSettings({
            filterStore: null,
            flags: { columnVisibility: false }, // Only override visibility
            includeDeletedToggle: document.createElement("div"),
            quickFiltersDiv: document.createElement("div"),
            sleekGrid: grid,
            toolbarNode: null,
            uniqueName: "TestGrid"
        });

        // columnVisibility overridden to false, so visible should not be persisted
        // columnWidths should still use default (true), so width should be persisted
        // columnPinning defaults to true, so dummy pin is added for only first column
        expect(settings.columns![0]).toEqual({ id: "col1", width: 100, pin: false });
        expect(settings.columns![0].visible).toBeUndefined();
    });
});

function restoreSettingsArgs(opt: Partial<Parameters<typeof restoreSettingsFrom>[0]>) {
    const defaultGrid = mockSleekGrid();
    return {
        filterStore: null,
        includeDeletedToggle: null,
        quickFiltersDiv: null,
        sleekGrid: defaultGrid,
        toolbarNode: null,
        uniqueName: "TestGrid",
        view: { sortBy: [] } as any,
        ...opt
    } as Parameters<typeof restoreSettingsFrom>[0];
};

describe("column widths of the user", () => {
    it("are saved and restored as fixed", () => {
        const columns = [
            { id: "col1", width: 150, baseWidth: 150, fittedWidth: 150, fitFixed: true },
            { id: "col2", width: 90, baseWidth: 200, fittedWidth: 90 }
        ];
        const settings = getCurrentSettings({
            filterStore: null, flags: { columnWidths: true }, includeDeletedToggle: null, quickFiltersDiv: null,
            sleekGrid: mockSleekGrid(columns), toolbarNode: null, uniqueName: "TestGrid"
        });
        expect(settings.columns.map(x => [x.width, x.fixed])).toEqual([[150, true], [200, undefined]]);

        const restored: any[] = [{ id: "col1", width: 80 }, { id: "col2", width: 80, fitFixed: true }];
        const sleekGrid = mockSleekGrid(restored);
        restoreSettingsFrom({
            filterStore: null, flags: { columnWidths: true }, includeDeletedToggle: null, quickFiltersDiv: null,
            settings: { columns: settings.columns }, sleekGrid, toolbarNode: null, uniqueName: "TestGrid",
            view: { sortBy: [] } as any
        });
        expect(restored.map(x => [x.width, x.fitFixed])).toEqual([[150, true], [200, false]]);
    });

    it("are restored within the limits that the columns have now", () => {
        const restored: any[] = [{ id: "col1", width: 80, maxWidth: 100 }, { id: "col2", width: 80, minWidth: 70 }];
        restoreSettingsFrom({
            filterStore: null, flags: { columnWidths: true }, includeDeletedToggle: null, quickFiltersDiv: null,
            settings: { columns: [{ id: "col1", width: 180, fixed: true }, { id: "col2", width: 50 }] },
            sleekGrid: mockSleekGrid(restored), toolbarNode: null, uniqueName: "TestGrid", view: { sortBy: [] } as any
        });
        expect(restored.map(x => [x.width, x.fitFixed])).toEqual([[100, true], [70, false]]);
    });
});

describe("fit columns setting", () => {
    function fitGrid(options: { forceFitColumns?: boolean, forceFitLimits?: object | "none" }) {
        const grid = mockSleekGrid([{ id: "col1" }]) as any;
        grid.getOptions = vi.fn(() => options);
        grid.setOptions = vi.fn((args: any) => Object.assign(options, args));
        return grid as ISleekGrid;
    }

    function current(grid: ISleekGrid, flags = {}) {
        return getCurrentSettings({
            filterStore: null, flags, includeDeletedToggle: null, quickFiltersDiv: null,
            sleekGrid: grid, toolbarNode: null, uniqueName: "TestGrid"
        });
    }

    it("is saved only for a grid with forceFitLimits, unless its flag is false", () => {
        expect(current(fitGrid({ forceFitColumns: true, forceFitLimits: {} })).fitColumns).toBe(true);
        expect(current(fitGrid({ forceFitLimits: {} })).fitColumns).toBe(false);
        expect(current(fitGrid({ forceFitColumns: true })).fitColumns).toBeUndefined();
        expect(current(fitGrid({ forceFitColumns: true, forceFitLimits: "none" })).fitColumns).toBeUndefined();
        expect(current(fitGrid({ forceFitColumns: true, forceFitLimits: {} }), { fitColumns: false }).fitColumns).toBeUndefined();
    });

    it("is restored only to a grid with forceFitLimits", () => {
        const limited = fitGrid({ forceFitLimits: {} });
        restoreSettingsFrom(restoreSettingsArgs({ sleekGrid: limited, flags: {}, settings: { fitColumns: true } }));
        expect(limited.setOptions).toHaveBeenCalledWith({ forceFitColumns: true });

        const classic = fitGrid({ forceFitColumns: true });
        restoreSettingsFrom(restoreSettingsArgs({ sleekGrid: classic, flags: {}, settings: { fitColumns: false } }));
        expect(classic.setOptions).not.toHaveBeenCalled();

        const same = fitGrid({ forceFitColumns: true, forceFitLimits: {} });
        restoreSettingsFrom(restoreSettingsArgs({ sleekGrid: same, flags: {}, settings: { fitColumns: true } }));
        expect(same.setOptions).not.toHaveBeenCalled();
    });
});

describe("restoreSettingsFrom", () => {
    it("does not fail when persisted flags are null and restore flags includes sort", () => {
        const columns = [
            { id: "col1" },
            { id: "col2" },
            { id: "col3" }
        ];
        const grid = mockSleekGrid(columns);
        restoreSettingsFrom(restoreSettingsArgs({
            sleekGrid: grid,
            flags: {
                ...omitAllGridPersistenceFlags,
                sortColumns: true
            },
            settings: {
                columns: [],
                flags: null
            }
        }));
    });

    it("restores column pinning when flag is true", () => {
        const columns: Column[] = [
            { id: "col1" },
            { id: "col2" },
            { id: "col3" }
        ];
        const grid = mockSleekGrid(columns);
        restoreSettingsFrom(restoreSettingsArgs({
            sleekGrid: grid,
            flags: { ...omitAllGridPersistenceFlags, columnPinning: true },
            settings: {
                columns: [
                    { id: "col1", pin: "start" },
                    { id: "col2", pin: false },
                    { id: "col3", pin: "end" }
                ]
            }
        }));

        expect(columns[0].frozen).toBe("start");
        expect(columns[1].frozen).toBe(null);
        expect(columns[2].frozen).toBe("end");
    });

    it("does not restore column pinning when flag is false", () => {
        const columns: Column[] = [
            { id: "col1" },
            { id: "col2" }
        ];
        const grid = mockSleekGrid(columns);
        restoreSettingsFrom(restoreSettingsArgs({
            sleekGrid: grid,
            flags: { ...omitAllGridPersistenceFlags, columnPinning: false },
            settings: {
                columns: [
                    { id: "col1", pin: "start" },
                    { id: "col2", pin: "end" }
                ]
            }
        }));

        expect(columns[0].frozen).toBeUndefined();
        expect(columns[1].frozen).toBeUndefined();
    });

    it("restores column widths when flag is true", () => {
        const columns: Column[] = [
            { id: "col1" },
            { id: "col2" }
        ];
        const grid = mockSleekGrid(columns);
        restoreSettingsFrom(restoreSettingsArgs({
            sleekGrid: grid,
            flags: { ...omitAllGridPersistenceFlags, columnWidths: true },
            settings: {
                columns: [
                    { id: "col1", width: 100 },
                    { id: "col2", width: 200 }
                ]
            }
        }));

        expect(columns[0].width).toBe(100);
        expect(columns[1].width).toBe(200);
    });

    it("does not restore column widths when flag is false", () => {
        const columns: Column[] = [
            { id: "col1" },
            { id: "col2" }
        ];
        const grid = mockSleekGrid(columns);
        restoreSettingsFrom(restoreSettingsArgs({
            sleekGrid: grid,
            flags: { ...omitAllGridPersistenceFlags, columnWidths: false },
            settings: {
                columns: [
                    { id: "col1", width: 100 },
                    { id: "col2", width: 200 }
                ]
            }
        }));

        expect(columns[0].width).toBeUndefined();
        expect(columns[1].width).toBeUndefined();
    });

    it("restores sort columns when flag is true", () => {
        const columns: Column[] = [
            { id: "col1" },
            { id: "col2" },
            { id: "col3" }
        ];
        const grid = mockSleekGrid(columns);
        const view = { sortBy: [] } as any;
        restoreSettingsFrom(restoreSettingsArgs({
            sleekGrid: grid,
            view,
            flags: { ...omitAllGridPersistenceFlags, sortColumns: true },
            settings: {
                columns: [
                    { id: "col1", sort: -2 },
                    { id: "col2", sort: 1 },
                    { id: "col3" }
                ]
            }
        }));

        expect(grid.setSortColumns).toHaveBeenCalledWith([
            { columnId: "col2", sortAsc: true },
            { columnId: "col1", sortAsc: false }
        ]);
        expect(view.sortBy).toEqual(["col2", "col1 DESC"]);
    });

    it("does not restore sort columns when flag is false", () => {
        const columns: Column[] = [
            { id: "col1" },
            { id: "col2" }
        ];
        const grid = mockSleekGrid(columns);
        const view = { sortBy: [] } as any;
        restoreSettingsFrom(restoreSettingsArgs({
            sleekGrid: grid,
            view,
            flags: { ...omitAllGridPersistenceFlags, sortColumns: false },
            settings: {
                columns: [
                    { id: "col1", sort: 1 },
                    { id: "col2", sort: -1 }
                ]
            }
        }));

        expect(grid.setSortColumns).not.toHaveBeenCalled();
        expect(view.sortBy).toEqual([]);
    });

    it("restores column visibility when flag is true", () => {
        const columns: Column[] = [
            { id: "col1" },
            { id: "col2" },
            { id: "col3" }
        ];
        const grid = mockSleekGrid(columns);
        restoreSettingsFrom(restoreSettingsArgs({
            sleekGrid: grid,
            flags: { ...omitAllGridPersistenceFlags, columnVisibility: true },
            settings: {
                columns: [
                    { id: "col1", visible: true },
                    { id: "col2", visible: false },
                    { id: "col3", visible: true }
                ]
            }
        }));

        expect(grid.setVisibleColumns).toHaveBeenCalledWith(["col1", "col3"], { notify: false });
    });

    it("does not restore column visibility when flag is false", () => {
        const columns = [
            { id: "col1" },
            { id: "col2" }
        ];
        const grid = mockSleekGrid(columns);
        restoreSettingsFrom(restoreSettingsArgs({
            sleekGrid: grid,
            flags: { ...omitAllGridPersistenceFlags, columnVisibility: false },
            settings: {
                columns: [
                    { id: "col1", visible: true },
                    { id: "col2", visible: false }
                ]
            }
        }));

        expect(grid.setVisibleColumns).not.toHaveBeenCalled();
        expect(grid.invalidateColumns).toHaveBeenCalled();
        expect(grid.invalidate).toHaveBeenCalled();
    });

    it("merges newly added columns into their default positions", () => {
        const columns = [
            { id: "col1" },
            { id: "col2" },
            { id: "col3" }
        ];
        const grid = mockSleekGrid(columns);
        restoreSettingsFrom(restoreSettingsArgs({
            sleekGrid: grid,
            flags: { ...omitAllGridPersistenceFlags, columnVisibility: true, restoreOptions: { newVisibleColumns: true } },
            settings: {
                flags: { columnVisibility: true },
                columns: [
                    { id: "col1", visible: true },
                    { id: "col3", visible: true }
                ]
            }
        }));

        expect(grid.setVisibleColumns).toHaveBeenCalledWith(["col1", "col2", "col3"], { notify: false });
    });

    it.each([
        [{ newVisibleColumns: true }, ["col1", "col2"]],
        [{ newVisibleColumns: false }, ["col1"]],
        [{ newVisibleColumns: null }, ["col1"]],
        [{}, ["col1"]]
    ])("resolves visibility restore options %o", (restoreOptions, expected) => {
        const grid = mockSleekGrid([{ id: "col1" }, { id: "col2" }]);
        restoreSettingsFrom(restoreSettingsArgs({
            sleekGrid: grid,
            flags: { ...omitAllGridPersistenceFlags, columnVisibility: true, restoreOptions },
            settings: { flags: { columnVisibility: true }, columns: [{ id: "col1", visible: true }] }
        }));

        expect(grid.setVisibleColumns).toHaveBeenCalledWith(expected, { notify: false });
    });

    it("preserves the persisted order of existing columns while merging additions", () => {
        const columns = [
            { id: "col1" },
            { id: "col2" },
            { id: "col3" },
            { id: "col4" }
        ];
        const grid = mockSleekGrid(columns);
        restoreSettingsFrom(restoreSettingsArgs({
            sleekGrid: grid,
            flags: { ...omitAllGridPersistenceFlags, columnVisibility: true, restoreOptions: { newVisibleColumns: true } },
            settings: {
                flags: { columnVisibility: true },
                columns: [
                    { id: "col3", visible: true },
                    { id: "col1", visible: true },
                    { id: "col4", visible: true }
                ]
            }
        }));

        expect(grid.setVisibleColumns).toHaveBeenCalledWith(["col3", "col1", "col2", "col4"], { notify: false });
    });

    it("does not merge newly added columns that are hidden by default", () => {
        const columns = [
            { id: "col1" },
            { id: "col2", visible: false },
            { id: "col3" }
        ];
        const grid = mockSleekGrid(columns);
        restoreSettingsFrom(restoreSettingsArgs({
            sleekGrid: grid,
            flags: { ...omitAllGridPersistenceFlags, columnVisibility: true, restoreOptions: { newVisibleColumns: true } },
            settings: {
                flags: { columnVisibility: true },
                columns: [
                    { id: "col1", visible: true },
                    { id: "col3", visible: true }
                ]
            }
        }));

        expect(grid.setVisibleColumns).toHaveBeenCalledWith(["col1", "col3"], { notify: false });
    });

    it("merges new columns using initial visibility while honoring restrictions", () => {
        const grid = mockSleekGrid([
            { id: "col1", visible: true },
            { id: "col2", visible: false },
            { id: "col3", visible: true },
            { id: "col4", visible: false }
        ]);
        restoreSettingsFrom(restoreSettingsArgs({
            sleekGrid: grid,
            canShowColumn: column => column.id !== "col4",
            initialColumns: [
                { id: "col1", visible: true },
                { id: "col2", visible: true },
                { id: "col3", visible: false },
                { id: "col4", visible: true }
            ],
            flags: { ...omitAllGridPersistenceFlags, columnVisibility: true, restoreOptions: { newVisibleColumns: true } },
            settings: {
                flags: { columnVisibility: true },
                columns: [{ id: "col1", visible: true }]
            }
        }));

        expect(grid.setVisibleColumns).toHaveBeenCalledWith(["col1", "col2"], { notify: false });
    });

    it("does not merge newly added columns with snapshot policy", () => {
        const columns = [
            { id: "col1" },
            { id: "col2" },
            { id: "col3" }
        ];
        const grid = mockSleekGrid(columns);
        restoreSettingsFrom(restoreSettingsArgs({
            sleekGrid: grid,
            flags: { ...omitAllGridPersistenceFlags, columnVisibility: true, restoreOptions: { newVisibleColumns: false } },
            settings: {
                flags: { columnVisibility: true },
                columns: [
                    { id: "col1", visible: true },
                    { id: "col3", visible: true }
                ]
            }
        }));

        expect(grid.setVisibleColumns).toHaveBeenCalledWith(["col1", "col3"], { notify: false });
    });

    it("merges snapshots that contain persisted flags", () => {
        const columns = [
            { id: "col1" },
            { id: "col2" },
            { id: "col3" }
        ];
        const grid = mockSleekGrid(columns);
        restoreSettingsFrom(restoreSettingsArgs({
            sleekGrid: grid,
            flags: { ...omitAllGridPersistenceFlags, columnVisibility: true, restoreOptions: { newVisibleColumns: true } },
            settings: {
                flags: { columnVisibility: true },
                columns: [
                    { id: "col1", visible: true },
                    { id: "col3", visible: true }
                ]
            }
        }));

        expect(grid.setVisibleColumns).toHaveBeenCalledWith(["col1", "col2", "col3"], { notify: false });
    });

    it("does not merge unflagged snapshots even if they contain hidden columns", () => {
        const columns = [
            { id: "col1" },
            { id: "col2" },
            { id: "col3" }
        ];
        const grid = mockSleekGrid(columns);
        restoreSettingsFrom(restoreSettingsArgs({
            sleekGrid: grid,
            flags: { ...omitAllGridPersistenceFlags, columnVisibility: true, restoreOptions: { newVisibleColumns: true } },
            settings: {
                columns: [
                    { id: "col1", visible: true },
                    { id: "col3", visible: false }
                ]
            }
        }));

        expect(grid.setVisibleColumns).toHaveBeenCalledWith(["col1"], { notify: false });
    });

    it("does not merge columns from an unflagged legacy snapshot", () => {
        const columns = [
            { id: "col1" },
            { id: "col2" },
            { id: "col3" }
        ];
        const grid = mockSleekGrid(columns);
        restoreSettingsFrom(restoreSettingsArgs({
            sleekGrid: grid,
            flags: { ...omitAllGridPersistenceFlags, columnVisibility: true, restoreOptions: { newVisibleColumns: true } },
            settings: {
                columns: [
                    { id: "col1", visible: true },
                    { id: "col3", visible: true }
                ]
            }
        }));

        expect(grid.setVisibleColumns).toHaveBeenCalledWith(["col1", "col3"], { notify: false });
    });

    it("resets column layout on revision mismatch when onRevisionMismatch is reset", () => {
        const columns = [
            { id: "col1", width: 100, frozen: null as any },
            { id: "col2", width: 120 }
        ];
        const grid = mockSleekGrid(columns);
        const filterStore = mockFilterStore([]);
        restoreSettingsFrom(restoreSettingsArgs({
            columnsRevision: 2,
            filterStore,
            sleekGrid: grid,
            flags: {
                ...omitAllGridPersistenceFlags,
                columnVisibility: true,
                columnWidths: true,
                columnPinning: true,
                filterItems: true,
                restoreOptions: { newVisibleColumns: true, onRevisionMismatch: "reset" }
            },
            settings: {
                columnsRevision: 1,
                flags: { columnVisibility: true, columnWidths: true, columnPinning: true, filterItems: true },
                columns: [
                    { id: "col1", visible: false, width: 250, pin: "start" }
                ],
                filterItems: [{ field: "col1", operator: "eq", criteria: ["x"] }]
            }
        }));

        expect(grid.setVisibleColumns).not.toHaveBeenCalled();
        expect(columns[0].width).toBe(100);
        expect(columns[0].frozen).toBeNull();
        expect(filterStore.get_items()).toHaveLength(1);
    });

    it("resets enabled layout fields without showing restricted columns", () => {
        const columns = [
            { id: "B", width: 240, frozen: "end", visible: true },
            { id: "A", width: 220, frozen: null, visible: false },
            { id: "C", width: 260, visible: false },
            { id: "D", width: 180, visible: true }
        ];
        const grid = mockSleekGrid(columns);
        restoreSettingsFrom(restoreSettingsArgs({
            columnsRevision: 2,
            sleekGrid: grid,
            canShowColumn: column => column.id !== "C",
            initialColumns: [
                { id: "A", width: 100, pin: "start", visible: true },
                { id: "B", width: 120, pin: false, visible: false },
                { id: "C", width: 140, pin: false, visible: true }
            ],
            flags: {
                ...omitAllGridPersistenceFlags,
                columnVisibility: true,
                columnWidths: true,
                columnPinning: false,
                restoreOptions: { onRevisionMismatch: "reset" }
            },
            settings: { columnsRevision: 1, columns: [{ id: "B", visible: true, width: 300 }] }
        }));

        expect(grid.reorderColumns).toHaveBeenCalledWith(["A", "B", "C", "D"], {
            notify: false, setVisible: ["A", "D"]
        });
        expect(columns.map(column => column.width)).toEqual([120, 100, 140, 180]);
        expect(columns[0].frozen).toBe("end");
    });

    it("merges column layout on revision mismatch when onRevisionMismatch is merge", () => {
        const columns = [
            { id: "col1", width: 100 },
            { id: "col2", width: 120 }
        ];
        const grid = mockSleekGrid(columns);
        restoreSettingsFrom(restoreSettingsArgs({
            columnsRevision: 2,
            sleekGrid: grid,
            flags: {
                ...omitAllGridPersistenceFlags,
                columnVisibility: true,
                columnWidths: true,
                restoreOptions: { newVisibleColumns: true, onRevisionMismatch: "merge" }
            },
            settings: {
                columnsRevision: 1,
                flags: { columnVisibility: true, columnWidths: true },
                columns: [{ id: "col1", visible: true, width: 250 }]
            }
        }));

        expect(grid.setVisibleColumns).toHaveBeenCalledWith(["col1", "col2"], { notify: false });
        expect(columns[0].width).toBe(250);
    });

    it("treats 0 and null/undefined columnsRevision as matching", () => {
        const grid = mockSleekGrid([{ id: "col1" }, { id: "col2" }]);
        restoreSettingsFrom(restoreSettingsArgs({
            columnsRevision: 0,
            sleekGrid: grid,
            flags: { ...omitAllGridPersistenceFlags, columnVisibility: true, restoreOptions: { newVisibleColumns: true } },
            settings: {
                flags: { columnVisibility: true },
                columns: [{ id: "col1", visible: true }]
            }
        }));

        expect(grid.setVisibleColumns).toHaveBeenCalledWith(["col1", "col2"], { notify: false });
    });

    it.each([undefined, 0, 2])("keeps saved layout when current revision %s is disabled or matches", columnsRevision => {
        const columns = [{ id: "col1", width: 100 }, { id: "col2", width: 120 }];
        const grid = mockSleekGrid(columns);
        restoreSettingsFrom(restoreSettingsArgs({
            columnsRevision,
            sleekGrid: grid,
            flags: { ...omitAllGridPersistenceFlags, columnVisibility: true, columnWidths: true, restoreOptions: { newVisibleColumns: true, onRevisionMismatch: "reset" } },
            settings: {
                columnsRevision: 2,
                flags: { columnVisibility: true, columnWidths: true },
                columns: [{ id: "col1", visible: true, width: 250 }]
            }
        }));

        expect(grid.setVisibleColumns).toHaveBeenCalledWith(["col1", "col2"], { notify: false });
        expect(columns[0].width).toBe(250);
    });

    it.each([1, 3])("resets saved layout when current revision %s differs", columnsRevision => {
        const columns = [{ id: "col1", width: 100 }, { id: "col2", width: 120 }];
        const grid = mockSleekGrid(columns);
        restoreSettingsFrom(restoreSettingsArgs({
            columnsRevision,
            sleekGrid: grid,
            flags: { ...omitAllGridPersistenceFlags, columnVisibility: true, columnWidths: true, restoreOptions: { newVisibleColumns: true, onRevisionMismatch: "reset" } },
            settings: {
                columnsRevision: 2,
                flags: { columnVisibility: true, columnWidths: true },
                columns: [{ id: "col1", visible: true, width: 250 }]
            }
        }));

        expect(grid.setVisibleColumns).not.toHaveBeenCalled();
        expect(columns[0].width).toBe(100);
    });

    it("resets saved layout when a revision is introduced", () => {
        const columns = [{ id: "col1", width: 100 }, { id: "col2", width: 120 }];
        const grid = mockSleekGrid(columns);
        restoreSettingsFrom(restoreSettingsArgs({
            columnsRevision: 1,
            sleekGrid: grid,
            flags: { ...omitAllGridPersistenceFlags, columnVisibility: true, columnWidths: true, restoreOptions: { newVisibleColumns: true, onRevisionMismatch: "reset" } },
            settings: {
                flags: { columnVisibility: true, columnWidths: true },
                columns: [{ id: "col1", visible: true, width: 250 }]
            }
        }));

        expect(grid.setVisibleColumns).not.toHaveBeenCalled();
        expect(columns[0].width).toBe(100);
    });

    it("does not reset column layout on revision mismatch for a direct restore by default", () => {
        const grid = mockSleekGrid([{ id: "col1" }, { id: "col2" }]);
        restoreSettingsFrom(restoreSettingsArgs({
            columnsRevision: 2,
            sleekGrid: grid,
            flags: { ...omitAllGridPersistenceFlags, columnVisibility: true },
            settings: {
                columnsRevision: 1,
                flags: { columnVisibility: true },
                columns: [{ id: "col1", visible: true }]
            }
        }));

        expect(grid.setVisibleColumns).toHaveBeenCalledWith(["col1"], { notify: false });
    });

    it.each([
        [undefined, false],
        [null, false],
        ["merge", false],
        ["reset", true]
    ] as const)("resets the layout only when onRevisionMismatch is reset (%s)", (onRevisionMismatch, resetLayout) => {
        const columns = [{ id: "col1", width: 100 }];
        const grid = mockSleekGrid(columns);
        restoreSettingsFrom(restoreSettingsArgs({
            columnsRevision: 2,
            sleekGrid: grid,
            flags: {
                ...omitAllGridPersistenceFlags,
                columnWidths: true,
                restoreOptions: { onRevisionMismatch }
            },
            settings: {
                columnsRevision: 1,
                flags: { columnWidths: true },
                columns: [{ id: "col1", width: 250 }]
            }
        }));

        expect(columns[0].width).toBe(resetLayout ? 100 : 250);
    });

    it("restores filter items when flag is true", () => {
        const filterItems: FilterLine[] = [
            { field: "field1", operator: "eq", criteria: ["value1"] }
        ];
        const filterStore = mockFilterStore([]);
        restoreSettingsFrom(restoreSettingsArgs({
            filterStore,
            flags: { ...omitAllGridPersistenceFlags, filterItems: true },
            settings: {
                filterItems
            }
        }));

        expect(filterStore.get_items()).toEqual(filterItems);
        expect(filterStore.raiseChanged).toHaveBeenCalled();
    });

    it("does not restore filter items when flag is false", () => {
        const filterItems: FilterLine[] = [
            { field: "field1", operator: "eq", criteria: ["value1"] }
        ];
        const filterStore = mockFilterStore([]);
        restoreSettingsFrom(restoreSettingsArgs({
            filterStore,
            flags: { ...omitAllGridPersistenceFlags, filterItems: false },
            settings: {
                filterItems
            }
        }));

        expect(filterStore.get_items()).toEqual([]);
        expect(filterStore.raiseChanged).not.toHaveBeenCalled();
    });

    it("restores include deleted when flag is true", () => {
        const includeDeletedToggle = document.createElement("div");
        const link = document.createElement("a");
        includeDeletedToggle.appendChild(link);

        restoreSettingsFrom(restoreSettingsArgs({
            includeDeletedToggle,
            flags: { ...omitAllGridPersistenceFlags, includeDeleted: true },
            settings: {
                includeDeleted: true
            }
        }));

        expect(Fluent.trigger).toHaveBeenCalledWith(link, "click");
    });

    it("does not restore include deleted when flag is false", () => {
        vi.clearAllMocks();
        const includeDeletedToggle = document.createElement("div");
        const link = document.createElement("a");
        includeDeletedToggle.appendChild(link);

        restoreSettingsFrom(restoreSettingsArgs({
            includeDeletedToggle,
            flags: { ...omitAllGridPersistenceFlags, includeDeleted: false },
            settings: {
                includeDeleted: true
            }
        }));

        expect(Fluent.trigger).not.toHaveBeenCalled();
    });

    it("restores quick filters when flag is true", () => {
        const quickFiltersDiv = document.createElement("div");
        const filterItem = document.createElement("div");
        filterItem.className = "quick-filter-item";
        filterItem.setAttribute("data-qffield", "field1");
        quickFiltersDiv.appendChild(filterItem);

        const widget = {};
        vi.mocked(tryGetWidget).mockReturnValue(widget as any);
        vi.mocked(QuickFilterBar.getItemData).mockReturnValue({
            loadState: vi.fn()
        });

        restoreSettingsFrom(restoreSettingsArgs({
            quickFiltersDiv,
            flags: { ...omitAllGridPersistenceFlags, quickFilters: true },
            settings: {
                quickFilters: { field1: "value1" }
            }
        }));

        expect(tryGetWidget).toHaveBeenCalledWith('#TestGrid_QuickFilter_field1');
        expect(QuickFilterBar.getItemData).toHaveBeenCalledWith(filterItem);
    });

    it("does not restore quick filters when flag is false", () => {
        const quickFiltersDiv = document.createElement("div");
        const filterItem = document.createElement("div");
        filterItem.className = "quick-filter-item";
        filterItem.setAttribute("data-qffield", "field1");
        quickFiltersDiv.appendChild(filterItem);

        restoreSettingsFrom(restoreSettingsArgs({
            quickFiltersDiv: quickFiltersDiv,
            flags: { ...omitAllGridPersistenceFlags, quickFilters: false },
            settings: {
                quickFilters: { field1: "value1" }
            }
        }));

        expect(QuickFilterBar.getItemData).not.toHaveBeenCalled();
    });

    it("restores quick search when flag is true", () => {
        const toolbarNode = document.createElement("div");
        const qsInput = document.createElement("input");
        qsInput.className = "s-QuickSearchInput";
        toolbarNode.appendChild(qsInput);

        const qsWidget = {
            restoreState: vi.fn()
        };
        vi.mocked(tryGetWidget).mockReturnValue(qsWidget as any);

        restoreSettingsFrom(restoreSettingsArgs({
            toolbarNode,
            flags: { ...omitAllGridPersistenceFlags, quickSearch: true },
            settings: {
                quickSearchText: "search text",
                quickSearchField: { name: "field1", title: "Field 1" }
            }
        }));

        expect(qsWidget.restoreState).toHaveBeenCalledWith("search text", { name: "field1", title: "Field 1" });
    });

    it("does not restore quick search when flag is false", () => {
        const toolbarNode = document.createElement("div");
        const qsInput = document.createElement("input");
        qsInput.className = "s-QuickSearchInput";
        toolbarNode.appendChild(qsInput);

        const qsWidget = {
            restoreState: vi.fn()
        };
        vi.mocked(tryGetWidget).mockReturnValue(qsWidget as any);

        restoreSettingsFrom(restoreSettingsArgs({
            toolbarNode,
            flags: { ...omitAllGridPersistenceFlags, quickSearch: false },
            settings: {
                quickSearchText: "search text",
                quickSearchField: { name: "field1", title: "Field 1" }
            }
        }));

        expect(qsWidget.restoreState).not.toHaveBeenCalled();
    });
});

describe("getCurrentSettings edge cases", () => {
    it("captures quick filter text for active filters with displayText", () => {
        const quickFiltersDiv = document.createElement("div");
        const filterItem = document.createElement("div");
        filterItem.className = "quick-filter-item quick-filter-active";
        filterItem.setAttribute("data-qffield", "field1");
        const label = document.createElement("div");
        label.className = "quick-filter-label";
        label.textContent = "Field 1";
        filterItem.appendChild(label);
        quickFiltersDiv.appendChild(filterItem);

        vi.mocked(tryGetWidget).mockReturnValue({} as any);
        vi.mocked(QuickFilterBar.getItemData).mockReturnValue({
            saveState: vi.fn(() => "v"),
            displayText: vi.fn((_w: any, l: string) => l + " = v")
        });

        const grid = mockSleekGrid();
        const settings = getCurrentSettings({
            filterStore: null,
            flags: { ...omitAllGridPersistenceFlags, quickFilters: true, quickFilterText: true },
            includeDeletedToggle: document.createElement("div"),
            quickFiltersDiv,
            sleekGrid: grid,
            toolbarNode: null,
            uniqueName: "TestGrid"
        });

        expect(settings.quickFilterText).toContain("Field 1 = v");
        expect(settings.quickFilters).toEqual({ field1: "v" });
    });

    it("skips quick filter items without a field", () => {
        const quickFiltersDiv = document.createElement("div");
        const filterItem = document.createElement("div");
        filterItem.className = "quick-filter-item";
        quickFiltersDiv.appendChild(filterItem);
        vi.mocked(tryGetWidget).mockReturnValue({} as any);

        const grid = mockSleekGrid();
        const settings = getCurrentSettings({
            filterStore: null,
            flags: { ...omitAllGridPersistenceFlags, quickFilters: true },
            includeDeletedToggle: document.createElement("div"),
            quickFiltersDiv,
            sleekGrid: grid,
            toolbarNode: null,
            uniqueName: "TestGrid"
        });
        expect(settings.quickFilters).toEqual({});
    });

    it("skips quick filter when widget not found", () => {
        const quickFiltersDiv = document.createElement("div");
        const filterItem = document.createElement("div");
        filterItem.className = "quick-filter-item";
        filterItem.setAttribute("data-qffield", "field1");
        quickFiltersDiv.appendChild(filterItem);
        vi.mocked(tryGetWidget).mockReturnValue(null);

        const grid = mockSleekGrid();
        const settings = getCurrentSettings({
            filterStore: null,
            flags: { ...omitAllGridPersistenceFlags, quickFilters: true },
            includeDeletedToggle: document.createElement("div"),
            quickFiltersDiv,
            sleekGrid: grid,
            toolbarNode: null,
            uniqueName: "TestGrid"
        });
        expect(settings.quickFilters).toEqual({});
    });

    it("uses EditorUtils.getValue when no saveState", () => {
        const quickFiltersDiv = document.createElement("div");
        const filterItem = document.createElement("div");
        filterItem.className = "quick-filter-item";
        filterItem.setAttribute("data-qffield", "field1");
        quickFiltersDiv.appendChild(filterItem);
        vi.mocked(tryGetWidget).mockReturnValue({} as any);
        vi.mocked(QuickFilterBar.getItemData).mockReturnValue({});

        const grid = mockSleekGrid();
        const settings = getCurrentSettings({
            filterStore: null,
            flags: { ...omitAllGridPersistenceFlags, quickFilters: true },
            includeDeletedToggle: document.createElement("div"),
            quickFiltersDiv,
            sleekGrid: grid,
            toolbarNode: null,
            uniqueName: "TestGrid"
        });
        expect(settings.quickFilters).toHaveProperty("field1");
    });

    it("skips quick search when widget not found", () => {
        const toolbarNode = document.createElement("div");
        const qsInput = document.createElement("input");
        qsInput.className = "s-QuickSearchInput";
        toolbarNode.appendChild(qsInput);
        vi.mocked(tryGetWidget).mockReturnValue(null);

        const grid = mockSleekGrid();
        const settings = getCurrentSettings({
            filterStore: null,
            flags: { ...omitAllGridPersistenceFlags, quickSearch: true },
            includeDeletedToggle: document.createElement("div"),
            quickFiltersDiv: document.createElement("div"),
            sleekGrid: grid,
            toolbarNode,
            uniqueName: "TestGrid"
        });
        expect(settings.quickSearchField).toBeUndefined();
    });
});

describe("restoreSettingsFrom edge cases", () => {
    it("restores quick filters via EditorUtils when no loadState", () => {
        const quickFiltersDiv = document.createElement("div");
        const filterItem = document.createElement("div");
        filterItem.className = "quick-filter-item";
        filterItem.setAttribute("data-qffield", "field1");
        quickFiltersDiv.appendChild(filterItem);
        vi.mocked(tryGetWidget).mockReturnValue({} as any);
        vi.mocked(QuickFilterBar.getItemData).mockReturnValue({});

        restoreSettingsFrom(restoreSettingsArgs({
            quickFiltersDiv,
            flags: { ...omitAllGridPersistenceFlags, quickFilters: true },
            settings: { quickFilters: { field1: "v" } }
        }));
        expect(tryGetWidget).toHaveBeenCalled();
    });

    it("restores quick filters skipping when widget not found", () => {
        const quickFiltersDiv = document.createElement("div");
        const filterItem = document.createElement("div");
        filterItem.className = "quick-filter-item";
        filterItem.setAttribute("data-qffield", "field1");
        quickFiltersDiv.appendChild(filterItem);
        vi.mocked(tryGetWidget).mockReturnValue(null);

        restoreSettingsFrom(restoreSettingsArgs({
            quickFiltersDiv,
            flags: { ...omitAllGridPersistenceFlags, quickFilters: true },
            settings: { quickFilters: { field1: "v" } }
        }));
        expect(tryGetWidget).toHaveBeenCalled();
    });

    it("restores quick filters skipping items without a field", () => {
        const quickFiltersDiv = document.createElement("div");
        const filterItem = document.createElement("div");
        filterItem.className = "quick-filter-item";
        quickFiltersDiv.appendChild(filterItem);
        vi.mocked(tryGetWidget).mockReturnValue({} as any);

        restoreSettingsFrom(restoreSettingsArgs({
            quickFiltersDiv,
            flags: { ...omitAllGridPersistenceFlags, quickFilters: true },
            settings: { quickFilters: { field1: "v" } }
        }));
        expect(tryGetWidget).not.toHaveBeenCalled();
    });

    it("restores quick search when settings.flags.quickSearch is true", () => {
        const toolbarNode = document.createElement("div");
        const qsInput = document.createElement("input");
        qsInput.className = "s-QuickSearchInput";
        toolbarNode.appendChild(qsInput);
        const qsWidget = { restoreState: vi.fn() };
        vi.mocked(tryGetWidget).mockReturnValue(qsWidget as any);

        restoreSettingsFrom(restoreSettingsArgs({
            toolbarNode,
            flags: { ...omitAllGridPersistenceFlags, quickSearch: true },
            settings: {
                flags: { quickSearch: true } as any,
                quickSearchText: "text",
                quickSearchField: { name: "field1", title: "Field 1" }
            }
        }));
        expect(qsWidget.restoreState).toHaveBeenCalled();
    });
});