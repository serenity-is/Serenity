import { describe, expect, it, vi } from "vitest";
import { CommonActionKeys } from "../widgets/toolbar";
import { DataGrid } from "./datagrid";

class TestRow {
    static readonly isActiveProperty = "IsActive";
}

class RowGrid extends DataGrid<any, any> {
    getRowDefinition() { return TestRow; }
    // an entity grid creates it here
    protected override createToolbarExtensions() {
        super.createToolbarExtensions();
        this.createIncludeDeletedButton();
    }
    get tb() { return this.toolbar; }
    get vw() { return this.view; }
    toggle() { return this["getIncludeDeletedToggle"](); }
}

describe("DataGrid include deleted toggle", () => {
    it("is a toggle button of the toolbar with the class the older toggle has", async () => {
        const grid = await new RowGrid({}).initAsync();
        const toggle = grid.toggle();
        expect(toggle.classList.contains("tool-button")).toBe(true);
        expect(toggle.classList.contains("toggle-tool-button")).toBe(true);
        expect(toggle.classList.contains("s-IncludeDeletedToggle")).toBe(true);
        expect(toggle.dataset.action).toBe(CommonActionKeys.IncludeDeleted);
        expect(toggle.getAttribute("aria-pressed")).toBe("false");
        expect(grid.tb.domNode.querySelector(".s-ToggleButton")).toBeNull();
        grid.destroy();
    });

    it("sends IncludeDeleted with the requests, and loads the first page again when toggled", async () => {
        const grid = await new RowGrid({}).initAsync();
        const populate = vi.spyOn(grid.vw, "populate").mockImplementation(() => true as any);
        const params = () => { const v: any = { params: {} }; grid.vw.onSubmit(v); return v.params.IncludeDeleted; };
        expect(params()).toBe(false);

        grid.vw.seekToPage = 3;
        grid.toggle().click();
        expect(grid.toggle().classList.contains("pressed")).toBe(true);
        expect(grid.tb.isActionPressed(CommonActionKeys.IncludeDeleted)).toBe(true);
        expect(params()).toBe(true);
        expect(grid.vw.seekToPage).toBe(1);
        expect(populate).toHaveBeenCalledTimes(1);

        grid.toggle().click();
        expect(params()).toBe(false);
        grid.destroy();
    });

    it("is saved with the settings and restored from them", async () => {
        const grid = await new RowGrid({}).initAsync();
        vi.spyOn(grid.vw, "populate").mockImplementation(() => true as any);
        const flags = { includeDeleted: true };
        expect(grid["getCurrentSettings"](flags).includeDeleted).toBe(false);
        grid.toggle().click();
        expect(grid["getCurrentSettings"](flags).includeDeleted).toBe(true);

        grid["restoreSettingsFrom"]({ includeDeleted: false }, flags);
        expect(grid.toggle().classList.contains("pressed")).toBe(false);
        grid["restoreSettingsFrom"]({ includeDeleted: true }, flags);
        expect(grid.toggle().classList.contains("pressed")).toBe(true);
        grid.destroy();
    });

    it("can be hidden by its action", async () => {
        const grid = await new RowGrid({}).initAsync();
        grid.tb.setActionHidden(CommonActionKeys.IncludeDeleted, true);
        expect(grid.toggle().hidden).toBe(true);
        grid.destroy();
    });
});
