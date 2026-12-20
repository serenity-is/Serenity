import * as corelib from "@serenity-is/corelib";
import { ProductColumns, ProductRow, ProductService } from "@serenity-is/demo.northwind";
import { EntityDialogWrapper, mockAdmin, mockFetch, mockGridSize, unmockFetch } from "test-utils";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import initPage, { CloneableEntityDialog, CloneableEntityGrid } from "../../../Modules/Dialogs/DialogButtons/CloneableEntityDialog/CloneableEntityDialogPage";
import { mockSampleGrid } from "../../mock-sample-grid";

beforeAll(() => {
    mockAdmin();
    mockGridSize();
    mockFetch({ "*": () => ({ Entities: [], TotalCount: 0 }) });
});

afterAll(() => {
    unmockFetch();
});

afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
});

describe("CloneableEntityDialogPage", () => {
    it("initializes the grid page and opens the first record", () => {
        const grid = mockSampleGrid();
        const init = vi.spyOn(corelib, "gridPageInit").mockReturnValue(grid as any);
        initPage();
        expect(init).toHaveBeenCalledWith(CloneableEntityGrid);
        expect(grid.openDialogsAsPanel).toBe(true);
        expect(grid.editItem).toHaveBeenCalledWith(1);
    });
});

describe("CloneableEntityGrid", () => {
    it("wires up columns, dialog, row and service", () => {
        const grid = new CloneableEntityGrid({});
        expect(grid["getColumnsKey"]()).toBe(ProductColumns.columnsKey);
        expect(grid["getDialogType"]()).toBe(CloneableEntityDialog);
        expect(grid["getRowDefinition"]()).toBe(ProductRow);
        expect(grid["getService"]()).toBe(ProductService.baseUrl);
        grid.destroy();
    });
});

describe("CloneableEntityDialog", () => {
    it("clones with a suffix and clears non cloned fields", async () => {
        const wrapper = await new EntityDialogWrapper(new CloneableEntityDialog()).initAsync();
        wrapper.actual.loadEntityAndOpenDialog({
            ProductName: "Chai",
            ProductImage: "chai.jpg",
            UnitsInStock: 5,
            UnitsOnOrder: 2
        });

        const clone = wrapper.actual["getCloningEntity"]();
        expect(clone.ProductName).toBe("Chai (Clone)");
        expect(clone.ProductImage).toBeNull();
        expect(clone.UnitsInStock).toBe(0);
        expect(clone.UnitsOnOrder).toBe(0);
        wrapper.actual.destroy();
    });

    it("does not duplicate an existing clone suffix", async () => {
        const wrapper = await new EntityDialogWrapper(new CloneableEntityDialog()).initAsync();
        wrapper.actual.loadEntityAndOpenDialog({ ProductName: "Chai (Clone)" });
        expect(wrapper.actual["getCloningEntity"]().ProductName).toBe("Chai (Clone)");
        wrapper.actual.destroy();
    });

    it("adds the clone suffix when the name is missing", () => {
        const wrapper = new EntityDialogWrapper(new CloneableEntityDialog());
        wrapper.actual.loadEntityAndOpenDialog({ ProductID: 1 });
        expect(wrapper.actual["getCloningEntity"]().ProductName).toBe(" (Clone)");
        wrapper.actual.destroy();
    });

    it("shows the clone button in edit mode", async () => {
        const wrapper = await new EntityDialogWrapper(new CloneableEntityDialog()).initAsync();
        wrapper.actual.loadEntityAndOpenDialog({ ProductID: 1, ProductName: "Chai" });
        wrapper.actual["updateInterface"]();
        expect(wrapper.actual["toolbar"].isActionHidden("clone")).toBe(false);
        expect(wrapper.actual["cloneButton"].getNode().hidden).toBe(false);
        wrapper.actual.destroy();
    });

    it("has the clone button out of the actions menu", async () => {
        corelib.EntityDialog.defaultOptions.buttonPlacement = true;
        try {
            const dialog = (await new EntityDialogWrapper(new CloneableEntityDialog()).initAsync()).actual;
            expect(dialog["getToolbarButtons"]().find(x => x.action === "clone").inActionsMenu).toBe(false);
            expect(dialog["cloneButton"].getNode().closest(".actions-menu-button")).toBeNull();
            dialog.destroy();
        }
        finally {
            corelib.EntityDialog.defaultOptions.buttonPlacement = null;
        }
    });

    it("hides the clone button in new mode", () => {
        const wrapper = new EntityDialogWrapper(new CloneableEntityDialog());
        wrapper.actual.loadNewAndOpenDialog();
        wrapper.actual["updateInterface"]();
        expect(wrapper.actual["toolbar"].isActionHidden("clone")).toBe(true);
        expect(wrapper.actual["cloneButton"].getNode().hidden).toBe(true);
        wrapper.actual.destroy();
    });
});
