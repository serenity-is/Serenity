import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockFetch } from "../../test/mocks";
import type { ToolButton } from "../widgets/toolbar";
import { DataGrid, type ToolButtonCheck } from "./datagrid";
import { dataGridDefaults } from "./datagrid-defaults";
import { EntityGrid } from "./entitygrid";

beforeEach(() => {
    mockFetch({ "*": () => ({}) });
});

afterEach(() => {
    dataGridDefaults.hideRedundantButtons = null;
});

class TestGrid extends EntityGrid<any, any> {
    public get toolbarNode() { return this.toolbar.domNode; }
}

class NoPagerGrid extends TestGrid {
    protected override usePager() { return false; }
}

class NoReloadGrid extends TestGrid {
    protected override getPagerOptions() {
        return { ...super.getPagerOptions(), showReload: false };
    }
}

function isHidden(grid: TestGrid, cls: string): boolean {
    return !!grid.toolbarNode.querySelector<HTMLElement>(".tool-button." + cls).hidden;
}

describe("DataGrid redundant and unavailable toolbar buttons", () => {
    it("tells no button redundant by default, and hides none", async () => {
        const grid = await new TestGrid({}).initAsync();
        expect(grid.isToolButtonRedundant("refresh")).toBe(false);
        expect(grid.isToolButtonRedundant("column-picker")).toBe(false);
        expect(isHidden(grid, "refresh-button")).toBe(false);
        expect(isHidden(grid, "column-picker-button")).toBe(false);
    });

    it("hides the refresh button of a grid whose pager has a reload button, with the default", async () => {
        dataGridDefaults.hideRedundantButtons = true;
        const grid = await new TestGrid({}).initAsync();
        expect(grid.domNode.querySelector(".slick-pg-reload")).not.toBeNull();
        expect(grid.isToolButtonRedundant("refresh")).toBe(true);
        expect(isHidden(grid, "refresh-button")).toBe(true);
        expect(isHidden(grid, "add-button")).toBe(false);
    });

    it("hides it with the option of the grid, and the option wins over the default", async () => {
        const on = await new TestGrid({ hideRedundantButtons: true }).initAsync();
        expect(isHidden(on, "refresh-button")).toBe(true);

        dataGridDefaults.hideRedundantButtons = true;
        const off = await new TestGrid({ hideRedundantButtons: false }).initAsync();
        expect(off.isToolButtonRedundant("refresh")).toBe(false);
        expect(isHidden(off, "refresh-button")).toBe(false);
    });

    it("keeps the refresh button of a grid without a pager, or whose pager has no reload button", async () => {
        dataGridDefaults.hideRedundantButtons = true;
        const noPager = await new NoPagerGrid({}).initAsync();
        expect(isHidden(noPager, "refresh-button")).toBe(false);

        const noReload = await new NoReloadGrid({}).initAsync();
        expect(noReload.domNode.querySelector(".slick-pg-reload")).toBeNull();
        expect(noReload.isToolButtonRedundant("refresh")).toBe(false);
        expect(isHidden(noReload, "refresh-button")).toBe(false);
    });

    it("hides the refresh button from the start, before the grid is initialized", async () => {
        // when the toolbar is just created, before the grid has its property items, columns and pager
        class EarlyGrid extends TestGrid {
            declare public early: Record<string, boolean>;

            protected override createSlickContainer() {
                this.early = {
                    initialized: !!this.sleekGrid,
                    refresh: isHidden(this, "refresh-button"),
                    columnPicker: isHidden(this, "column-picker-button"),
                    add: isHidden(this, "add-button")
                };
                return super.createSlickContainer();
            }
        }

        dataGridDefaults.hideRedundantButtons = true;
        const grid = await new EarlyGrid({}).initAsync();
        // the column picker has no columns to pick yet
        expect(grid.early).toEqual({ initialized: false, refresh: true, columnPicker: true, add: false });
    });

    it("shows the column picker button once the grid has its columns, if nothing else offers it", async () => {
        dataGridDefaults.hideRedundantButtons = true;
        const grid = await new TestGrid({}).initAsync();
        expect(grid.isToolButtonRedundant("column-picker")).toBe(false);
        expect(isHidden(grid, "column-picker-button")).toBe(false);
    });

    it("hides the buttons the checks tell redundant, and shows them again when the buttons are updated", async () => {
        dataGridDefaults.hideRedundantButtons = true;
        const grid = await new NoPagerGrid({}).initAsync();
        let redundant = true;
        const check = vi.fn<ToolButtonCheck>(action => action === "column-picker" && redundant ? "redundant" : null);
        grid.addToolButtonCheck(check);
        grid.addToolButtonCheck(check);
        expect(isHidden(grid, "column-picker-button")).toBe(false);

        grid.updateToolButtons();
        expect(grid.isToolButtonRedundant("column-picker")).toBe(true);
        expect(grid.isToolButtonUnavailable("column-picker")).toBe(false);
        expect(isHidden(grid, "column-picker-button")).toBe(true);
        expect(isHidden(grid, "refresh-button")).toBe(false);

        redundant = false;
        grid.updateInterface();
        expect(isHidden(grid, "column-picker-button")).toBe(false);

        redundant = true;
        grid.removeToolButtonCheck(check);
        grid.updateToolButtons();
        expect(isHidden(grid, "column-picker-button")).toBe(false);
    });

    it("keeps the buttons the checks tell redundant unless the grid hides its redundant buttons", async () => {
        const grid = await new TestGrid({}).initAsync();
        grid.addToolButtonCheck(() => "redundant");
        grid.updateToolButtons();
        expect(grid.isToolButtonRedundant("column-picker")).toBe(false);
        expect(isHidden(grid, "column-picker-button")).toBe(false);
        expect(isHidden(grid, "refresh-button")).toBe(false);
    });

    it("always hides the buttons the checks tell unavailable, whether the grid hides its redundant buttons or not", async () => {
        for (const hideRedundantButtons of [false, true]) {
            const grid = await new NoPagerGrid({ hideRedundantButtons }).initAsync();
            let unavailable = true;
            const check: ToolButtonCheck = action => action === "column-picker" && unavailable ? "unavailable" : null;
            grid.addToolButtonCheck(check);
            grid.updateToolButtons();
            expect(grid.isToolButtonUnavailable("column-picker")).toBe(true);
            expect(grid.isToolButtonRedundant("column-picker")).toBe(false);
            expect(isHidden(grid, "column-picker-button")).toBe(true);
            expect(isHidden(grid, "refresh-button")).toBe(false);

            unavailable = false;
            grid.updateToolButtons();
            expect(isHidden(grid, "column-picker-button")).toBe(false);

            unavailable = true;
            grid.updateToolButtons();
            grid.removeToolButtonCheck(check);
            grid.updateToolButtons();
            expect(isHidden(grid, "column-picker-button")).toBe(false);
        }
    });

    it("updateToolButtons does not call updateInterface, which a grid may override, and works without a toolbar", async () => {
        const updateInterface = vi.fn();

        class OverridingGrid extends TestGrid {
            public override updateInterface() {
                updateInterface();
                super.updateInterface();
            }
        }

        const grid = await new OverridingGrid({}).initAsync();
        updateInterface.mockClear();
        grid.updateToolButtons();
        expect(updateInterface).not.toHaveBeenCalled();

        class NoToolbarGrid extends DataGrid<any, any> {
            protected override getButtons(): ToolButton[] { return null; }
        }

        const noToolbar = await new NoToolbarGrid({}).initAsync();
        expect(() => noToolbar.updateToolButtons()).not.toThrow();

        grid.destroy();
        expect(() => grid.updateToolButtons()).not.toThrow();
    });

    it("does not show a button that something else hides, e.g. the code of a page", async () => {
        // like the grid editors, which hide their refresh button themselves
        const grid = await new NoPagerGrid({ hideRedundantButtons: true }).initAsync();
        const refresh = grid.toolbarNode.querySelector<HTMLElement>(".refresh-button");
        refresh.hidden = true;

        let redundant = true;
        grid.addToolButtonCheck(action => action === "refresh" && redundant ? "redundant" : null);
        grid.updateInterface();
        expect(refresh.hidden).toBe(true);

        redundant = false;
        grid.updateInterface();
        grid.updateToolButtons();
        expect(refresh.hidden).toBe(true);

        // and one the grid has nothing to tell about is not touched
        const add = grid.toolbarNode.querySelector<HTMLElement>(".add-button");
        add.hidden = true;
        grid.updateInterface();
        expect(add.hidden).toBe(true);
    });

    it("lets a grid keep a button by overriding it", async () => {
        class KeepRefreshGrid extends TestGrid {
            public override isToolButtonRedundant(action: string) {
                return action !== "refresh" && super.isToolButtonRedundant(action);
            }
        }

        dataGridDefaults.hideRedundantButtons = true;
        const grid = await new KeepRefreshGrid({}).initAsync();
        expect(isHidden(grid, "refresh-button")).toBe(false);
    });

    it("works for a button with an action of its own, and keeps the visible function of the button", async () => {
        let visible = true;
        let redundant = false;

        class CustomGrid extends DataGrid<any, any> {
            public get toolbarNode() { return this.toolbar.domNode; }

            protected override getButtons(): ToolButton[] {
                return [
                    { title: "Export", action: "export", cssClass: "export-button", visible: () => visible },
                    { title: "Never", action: "never", cssClass: "never-button", visible: false },
                    { title: "No Action", cssClass: "no-action-button" }
                ];
            }

            public override isToolButtonRedundant(action: string) {
                return (action === "export" && redundant) || super.isToolButtonRedundant(action);
            }
        }

        const grid = await new CustomGrid({ hideRedundantButtons: true }).initAsync();
        const hidden = (cls: string) => !!grid.toolbarNode.querySelector<HTMLElement>(".tool-button." + cls).hidden;
        expect(hidden("export-button")).toBe(false);
        expect(hidden("never-button")).toBe(true);
        expect(hidden("no-action-button")).toBe(false);

        redundant = true;
        grid.updateInterface();
        expect(hidden("export-button")).toBe(true);
        expect(hidden("never-button")).toBe(true);

        redundant = false;
        visible = false;
        grid.updateInterface();
        expect(hidden("export-button")).toBe(true);

        visible = true;
        grid.updateInterface();
        expect(hidden("export-button")).toBe(false);
    });

    it("does not call the visible function of a button before the grid is initialized", async () => {
        const visible = vi.fn(() => true);

        class EarlyGrid extends DataGrid<any, any> {
            declare public earlyCalls: number;

            protected override getButtons(): ToolButton[] {
                return [{ title: "Export", action: "export", cssClass: "export-button", visible }];
            }

            protected override createSlickContainer() {
                this.earlyCalls = visible.mock.calls.length;
                return super.createSlickContainer();
            }
        }

        const grid = await new EarlyGrid({ hideRedundantButtons: true }).initAsync();
        expect(grid.earlyCalls).toBe(0);
        expect(visible).toHaveBeenCalled();
    });

    it("hides a button that the buttonElement option placed outside the toolbar", async () => {
        const header = document.createElement("div");
        const grid = await new TestGrid({
            hideRedundantButtons: true,
            buttonElement: (button: HTMLElement, tb: ToolButton) => { tb.action === "refresh" && header.append(button); }
        }).initAsync();
        expect(header.querySelector<HTMLElement>(".refresh-button").hidden).toBe(true);
        expect(grid.toolbarNode.querySelector(".refresh-button")).toBeNull();
    });
});
