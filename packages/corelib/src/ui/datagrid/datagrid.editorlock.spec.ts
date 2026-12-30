import { EditorLock, GlobalEditorLock, TextCellEdit, type ISleekGrid } from "@serenity-is/sleekgrid";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DataGrid } from "./datagrid";

class EditGrid extends DataGrid<any, any> {
    protected override getColumns() { return [{ id: "name", field: "name", name: "Name", editor: TextCellEdit }] as any; }
    protected override getIdProperty() { return "id"; }
    protected override getSlickOptions() {
        const opt = super.getSlickOptions();
        opt.editable = true;
        opt.enableCellNavigation = true;
        opt.renderAllRows = opt.renderAllCells = true;
        return opt;
    }
}

class SharedLockGrid extends EditGrid {
    protected override getSlickOptions() { return { ...super.getSlickOptions(), editorLock: GlobalEditorLock }; }
}

let grids: DataGrid<any, any>[];

async function create(type: typeof EditGrid = EditGrid, parent: HTMLElement = document.body) {
    const grid = await new type({ element: parent.appendChild(document.createElement("div")) }).initAsync();
    grid.view.setItems([{ id: 1, name: "One" }, { id: 2, name: "Two" }], "id");
    grids.push(grid);
    return grid.sleekGrid;
}

async function edit(type?: typeof EditGrid, parent?: HTMLElement) {
    const grid = await create(type, parent);
    grid.setActiveCell(0, 0);
    grid.editActiveCell();
    grid.getCellNode(0, 0).querySelector("input").value = "typed";
    return grid;
}

const clickCell = (grid: ISleekGrid) =>
    grid.getCellNode(1, 0).dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));

beforeEach(() => { grids = []; });

afterEach(() => {
    DataGrid.defaultOptions.editorLock = null;
    grids.forEach(x => x.destroy());
    document.body.innerHTML = "";
});

describe("the editor lock of a DataGrid", () => {
    it("is its own, so a click in another grid leaves the edit open", async () => {
        const first = await edit(), second = await create();
        expect(first.getEditorLock()).not.toBe(second.getEditorLock());
        expect(first.getEditorLock()).not.toBe(GlobalEditorLock);
        clickCell(second);
        expect(second.getActiveCell()?.row).toBe(1);
        expect(first.getCellEditor()).toBeTruthy();

        expect(first.getEditorLock().commitCurrentEdit()).toBe(true);
        expect(first.getDataItem(0).name).toBe("typed");
    });

    it("still ends the edit for a click in the same grid", async () => {
        const grid = await edit();
        clickCell(grid);
        expect(grid.getDataItem(0).name).toBe("typed");
    });

    it("can be the global one for a grid", async () => {
        const first = await edit(SharedLockGrid), second = await create(SharedLockGrid);
        clickCell(second);
        expect(first.getCellEditor()).toBeFalsy();
        expect(first.getDataItem(0).name).toBe("typed");
    });

    it("can be the global one for all the grids", async () => {
        DataGrid.defaultOptions.editorLock = () => GlobalEditorLock;
        const first = await edit(), second = await create();
        clickCell(second);
        expect(first.getCellEditor()).toBeFalsy();
        expect(first.getDataItem(0).name).toBe("typed");
    });

    it("can be shared by the grids of a dialog", async () => {
        const locks = new Map<Element, EditorLock>();
        DataGrid.defaultOptions.editorLock = grid => {
            const dialog = grid.domNode.closest(".modal");
            if (dialog && !locks.has(dialog))
                locks.set(dialog, new EditorLock());
            return locks.get(dialog);
        };
        const dialog = document.body.appendChild(document.createElement("div"));
        dialog.className = "modal";
        const first = await edit(EditGrid, dialog), second = await create(EditGrid, dialog), outside = await create();

        clickCell(outside);
        expect(first.getCellEditor()).toBeTruthy();
        clickCell(second);
        expect(first.getCellEditor()).toBeFalsy();
        expect(first.getDataItem(0).name).toBe("typed");
    });
});
