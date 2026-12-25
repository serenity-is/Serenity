import { afterEach, describe, expect, it, vi } from "vitest";
import { Fluent } from "../../base";
import { RemoteView } from "../../slick";
import { SlickHelper } from "../helpers/slickhelper";
import { ColumnPickerDialog } from "./columnpickerdialog";
import { SlickPager } from "./slickpager";

afterEach(() => {
    Fluent(document.body).empty();
    delete (globalThis as any).Sortable;
});

describe("ColumnPickerDialog", () => {
    const open = (columns = [{ id: "A", name: "A" }, { id: "it's", name: "B" }]) => {
        const reorderColumns = vi.fn(() => true);
        const dialog = new ColumnPickerDialog({ columns, reorderColumns, onChange: () => Promise.resolve() });
        dialog.dialogOpen();
        return { dialog, reorderColumns, box: (id: string) => dialog.element.findAll("li").find(x => x.dataset.key === id).querySelector("input") };
    };

    it("removes the drag helper with the dialog, and doesn't reorder for a drop at the same place", () => {
        let onEnd: (e: any) => void;
        const destroy = vi.fn();
        (globalThis as any).Sortable = { create: vi.fn((_, options) => { onEnd = options.onEnd; return { destroy }; }) };
        const { dialog, reorderColumns } = open();
        onEnd({ oldIndex: 1, newIndex: 1 });
        expect(reorderColumns).not.toHaveBeenCalled();
        onEnd({ oldIndex: 1, newIndex: 0 });
        expect(reorderColumns).toHaveBeenCalledTimes(1);
        expect(destroy).not.toHaveBeenCalled();
        dialog.destroy();
        expect(destroy).toHaveBeenCalledTimes(1);
    });

    it("accepts a column ID with a quote", async () => {
        const { dialog, box } = open();
        box("it's").click();
        await Promise.resolve();
        expect(box("it's").checked).toBe(false);
        dialog["handleRestoreDefaults"]();
        expect(box("it's").checked).toBe(true);
    });

    it("doesn't check all when a search finds no column", () => {
        const { dialog } = open();
        const all = dialog.domNode.querySelector<HTMLInputElement>(".toggle-all");
        expect(all.checked).toBe(true);
        dialog["handleSearch"]({ query: "xyz", done: () => { } });
        expect(all.checked).toBe(false);
    });
});

describe("SlickPager", () => {
    it("lists the page size of the view when it is not one of the options", () => {
        const pager = new SlickPager({ view: new RemoteView({ rowsPerPage: 50 }) as any, rowsPerPageOptions: [20, 100] });
        const select = pager.domNode.querySelector("select");
        expect(select.value).toBe("50");
        expect(Array.from(select.options).map(x => x.value)).toEqual(["20", "50", "100"]);
        pager.destroy();
    });
});

describe("SlickHelper.setDefaults", () => {
    it("makes only the columns that have a field sortable", () => {
        const columns = SlickHelper.setDefaults([{ id: "Actions" }, { id: "Name", field: "Name" }, { id: "Own", sortable: true }]);
        expect(columns.map((x: any) => x.sortable)).toEqual([false, true, true]);
    });
});
