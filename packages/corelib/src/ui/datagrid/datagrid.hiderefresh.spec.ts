import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mockFetch } from "../../test/mocks";
import { dataGridDefaults } from "./datagrid-defaults";
import { EntityGrid } from "./entitygrid";

beforeEach(() => {
    mockFetch({ "*": () => ({}) });
});

afterEach(() => {
    dataGridDefaults.hideRefreshWithPager = null;
});

class TestGrid extends EntityGrid<any, any> {
    public get bar() { return this.toolbar; }
}

class NoPagerGrid extends TestGrid {
    protected override usePager() { return false; }
}

function isHidden(grid: TestGrid, cls: string): boolean {
    return !!grid.bar.findButton(cls).getNode().hidden;
}

describe("DataGrid hideRefreshWithPager", () => {
    it("keeps the refresh button by default", async () => {
        const grid = await new TestGrid({}).initAsync();
        expect(isHidden(grid, "refresh-button")).toBe(false);
        expect(grid.bar.isActionHidden("refresh")).toBe(false);
    });

    it("hides the refresh button of a grid with a pager, with the default", async () => {
        dataGridDefaults.hideRefreshWithPager = true;
        const grid = await new TestGrid({}).initAsync();
        expect(isHidden(grid, "refresh-button")).toBe(true);
        expect(isHidden(grid, "add-button")).toBe(false);
        expect(grid.bar.isActionHidden("refresh", "pager")).toBe(true);

        // it stays hidden when the interface is updated
        grid.updateInterface();
        expect(isHidden(grid, "refresh-button")).toBe(true);
    });

    it("hides it with the option of the grid, and the option wins over the default", async () => {
        const on = await new TestGrid({ hideRefreshWithPager: true }).initAsync();
        expect(isHidden(on, "refresh-button")).toBe(true);

        dataGridDefaults.hideRefreshWithPager = true;
        const off = await new TestGrid({ hideRefreshWithPager: false }).initAsync();
        expect(isHidden(off, "refresh-button")).toBe(false);
    });

    it("keeps the refresh button of a grid without a pager", async () => {
        dataGridDefaults.hideRefreshWithPager = true;
        const grid = await new NoPagerGrid({}).initAsync();
        expect(isHidden(grid, "refresh-button")).toBe(false);
    });

    it("shows the refresh button again when the pager turns out to have no reload button", async () => {
        dataGridDefaults.hideRefreshWithPager = true;
        class NoReloadGrid extends TestGrid {
            protected override getPagerOptions() {
                return { ...super.getPagerOptions(), showReload: false };
            }
        }
        const grid = await new NoReloadGrid({}).initAsync();
        expect(grid.domNode.querySelector(".slick-pg")).not.toBeNull();
        expect(grid.domNode.querySelector(".slick-pg-reload")).toBeNull();
        expect(grid.bar.isActionHidden("refresh")).toBe(false);
        expect(isHidden(grid, "refresh-button")).toBe(false);
    });

    it("a grid can keep it by overriding hideRefreshWithPager", async () => {
        dataGridDefaults.hideRefreshWithPager = true;
        class KeepGrid extends TestGrid {
            protected override hideRefreshWithPager() { return false; }
        }
        const grid = await new KeepGrid({}).initAsync();
        expect(isHidden(grid, "refresh-button")).toBe(false);
    });
});
